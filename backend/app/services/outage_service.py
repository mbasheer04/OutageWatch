"""Business rules for outages and reports.

Routes call this; this calls the repository and the cache. No HTTP, no SQL here.
"""

from collections.abc import Callable
from datetime import UTC, datetime
from uuid import UUID

from app.cache.outage_cache import OutageCache
from app.cache.tiles import Tile, area_of, tile_at, tiles_covering
from app.config import SAME_SPOT_RADIUS_M, SHOW_RESTORED_FOR, SHOW_UNRESTORED_REPORTS_FOR
from app.errors import OutageAlreadyRestored, OutageNotFound, TooFarFromOutage
from app.repositories.outage_repository import OutageRepository
from app.schemas import (
    BoundingBox,
    ConfirmationIn,
    Outage,
    ReportIn,
    join_json_lists,
    outages_to_json,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


class OutageService:
    def __init__(
        self,
        repository: OutageRepository,
        cache: OutageCache,
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._repository = repository
        self._cache = cache
        self._clock = clock

    async def list_outages(self, bbox: BoundingBox | None) -> bytes:
        """A JSON list of outages, in no particular order.

        Covers whole tiles, so it includes some outages just outside the box. That
        way cached tiles are sent as they are, without Python having to unpack them.
        """
        if bbox is None:
            return outages_to_json(await self._read_outages(None))

        # Cache-aside: use the tiles Redis has, and read the rest from Postgres.
        tiles = tiles_covering(bbox)
        by_tile = await self._cache.get(tiles)
        missing = [tile for tile in tiles if tile not in by_tile]
        if missing:
            # One query for all of them. It can also return outages from tiles
            # we already have, which are skipped.
            loaded: dict[Tile, list[Outage]] = {tile: [] for tile in missing}
            for outage in await self._read_outages(area_of(missing)):
                tile = tile_at(outage.lat, outage.lng, missing[0].z)
                if tile in loaded:
                    loaded[tile].append(outage)
            as_json = {tile: outages_to_json(outages) for tile, outages in loaded.items()}
            await self._cache.put(as_json)
            by_tile |= as_json
        return join_json_lists(by_tile.values())

    async def _read_outages(self, bbox: BoundingBox | None) -> list[Outage]:
        """The outages still recent enough to show, from the database."""
        now = self._clock()
        return await self._repository.list_outages(
            bbox,
            restored_since=now - SHOW_RESTORED_FOR,
            reported_since=now - SHOW_UNRESTORED_REPORTS_FOR,
        )

    async def submit_report(self, report: ReportIn) -> Outage:
        # The rate limit has already run by now (limit_submissions in api/deps.py).
        # Later: a per-submitter duplicate check (25 m / 10 min, matching the
        # frontend cooldown) and, possibly, auto-attaching the report to an
        # ongoing outage that's very close.
        async with self._repository.transaction():
            # Already saved if this is a retry: return that outage, don't add another.
            outage = await self._repository.get_outage_for_report(report.id)
            if outage is None:
                outage = await self._repository.create_community_outage(report, self._clock())
        # Only once it's committed, or a reader could cache the old data again. Retries
        # do it too: the first server may have died before it got this far.
        await self._cache.clear_around(outage.lat, outage.lng)
        return outage

    async def confirm_outage(self, outage_id: UUID, confirmation: ConfirmationIn) -> Outage:
        # The checks and the write share one transaction with the outage locked,
        # so it can't be restored in between and no confirmation is lost.
        async with self._repository.transaction():
            # Already counted if this is a retry. This comes before the checks, because
            # the outage may have been restored since.
            updated = await self._repository.get_outage_for_report(confirmation.id)
            if updated is None:
                updated = await self._add_confirmation(outage_id, confirmation)
        # The outage's own position: that's the tile it's cached in.
        await self._cache.clear_around(updated.lat, updated.lng)
        return updated

    async def _add_confirmation(self, outage_id: UUID, confirmation: ConfirmationIn) -> Outage:
        outage = await self._repository.get_outage_for_update(outage_id)
        if outage is None:
            raise OutageNotFound("This outage no longer exists")
        if outage.status != "ongoing":
            raise OutageAlreadyRestored("This outage has already been restored")
        # Stops people confirming outages they aren't anywhere near.
        if not await self._repository.is_within(
            outage_id, confirmation.lat, confirmation.lng, SAME_SPOT_RADIUS_M
        ):
            raise TooFarFromOutage("You're too far from this outage to confirm it")
        return await self._repository.add_confirmation(outage_id, confirmation, self._clock())
