"""Business rules for outages and reports.

Routes call this; this calls the repository. No HTTP, no SQL here.
"""

from collections.abc import Callable
from datetime import UTC, datetime

from app.config import NEARBY_RADIUS_M
from app.errors import OutageAlreadyRestored, OutageNotFound, TooFarFromOutage
from app.geo import distance_m
from app.repositories.outage_repository import OutageRepository
from app.schemas import BoundingBox, ConfirmationIn, Outage, ReportIn


def utc_now() -> datetime:
    return datetime.now(UTC)


class OutageService:
    def __init__(
        self, repository: OutageRepository, clock: Callable[[], datetime] = utc_now
    ) -> None:
        self._repository = repository
        self._clock = clock

    async def list_outages(self, bbox: BoundingBox | None) -> list[Outage]:
        # Step 6: Redis cache-aside goes here, keyed by map tile.
        return await self._repository.list_outages(bbox)

    async def submit_report(self, report: ReportIn) -> Outage:
        # Step 5: the Redis rate limit runs before this (as a route dependency).
        # BACKEND (later): a per-submitter duplicate check (100 m / 10 min,
        # matching the frontend cooldown) and, possibly, auto-attaching the
        # report to an ongoing outage that's very close.
        return await self._repository.create_community_outage(report, self._clock())

    async def confirm_outage(self, outage_id: str, confirmation: ConfirmationIn) -> Outage:
        outage = await self._repository.get_outage(outage_id)
        if outage is None:
            raise OutageNotFound(f"Outage {outage_id} not found")
        if outage.status != "ongoing":
            raise OutageAlreadyRestored(f"Outage {outage_id} has already been restored")
        # Stops people confirming outages they aren't anywhere near.
        # Step 3 moves this into the query (ST_DWithin).
        if distance_m(confirmation.lat, confirmation.lng, outage.lat, outage.lng) > NEARBY_RADIUS_M:
            raise TooFarFromOutage("You're too far from this outage to confirm it")
        # Step 3: the check above and this write should share one transaction,
        # so the outage can't be restored in between.
        return await self._repository.add_confirmation(outage_id, confirmation, self._clock())
