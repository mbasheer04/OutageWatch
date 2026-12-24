"""Caches the outages in each map tile in Redis.

If Redis is down or the cache is turned off, this acts like an empty cache, so reads fall
through to Postgres.
"""

import logging

from pydantic import TypeAdapter, ValidationError
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.cache.tiles import MAX_ZOOM, Tile, tile_at
from app.schemas import Outage

logger = logging.getLogger(__name__)

# Writes clear the affected tiles, so this is a safety net: the longest a
# change can stay hidden if a clear fails, or if something else edits the data.
TILE_TTL_S = 60

# How long a cleared tile refuses to be filled. Must outlast a database read.
CLEARED_TTL_S = 5
_CLEARED = b""

_outages = TypeAdapter(list[Outage])


def _key(tile: Tile) -> str:
    # Raise the version if the Outage schema changes, so old entries are ignored.
    return f"outages:v1:{tile.z}:{tile.x}:{tile.y}"


class OutageCache:
    """One per process, so the hit rate it logs covers every request."""

    def __init__(self, redis: Redis, enabled: bool = True) -> None:
        self._redis = redis
        self._enabled = enabled
        self._hits = 0
        self._lookups = 0

    async def get(self, tiles: list[Tile]) -> dict[Tile, list[Outage]]:
        """The tiles that are cached. A tile known to be empty is included as []."""
        if not self._enabled:
            return {}
        try:
            values = await self._redis.mget([_key(tile) for tile in tiles])
        except (RedisError, OSError):
            logger.warning("Couldn't read the outage cache", exc_info=True)
            return {}
        found: dict[Tile, list[Outage]] = {}
        for tile, value in zip(tiles, values, strict=True):
            if value is None or value == _CLEARED:
                continue
            try:
                found[tile] = _outages.validate_json(value)
            except ValidationError:
                logger.warning("Ignoring an unreadable cache entry: %s", _key(tile))
        self._log_hit_rate(tiles[0].z, len(found), len(tiles))
        return found

    async def put(self, tiles: dict[Tile, list[Outage]]) -> None:
        if not self._enabled:
            return
        try:
            async with self._redis.pipeline(transaction=False) as pipe:
                for tile, outages in tiles.items():
                    # nx: only if the key doesn't exist. See clear_around.
                    pipe.set(_key(tile), _outages.dump_json(outages), ex=TILE_TTL_S, nx=True)
                await pipe.execute()
        except (RedisError, OSError):
            logger.warning("Couldn't fill the outage cache", exc_info=True)

    async def clear_around(self, lat: float, lng: float) -> None:
        """Clears the tile containing a point at every zoom level. Call after committing.

        This leaves a short-lived marker instead of deleting the key. Otherwise a
        request that read the database just before the commit could store its old
        result just after the delete, and hide the change until it expired.
        """
        if not self._enabled:
            return
        try:
            async with self._redis.pipeline(transaction=False) as pipe:
                for z in range(MAX_ZOOM + 1):
                    pipe.set(_key(tile_at(lat, lng, z)), _CLEARED, ex=CLEARED_TTL_S)
                await pipe.execute()
        except (RedisError, OSError):
            logger.warning("Couldn't clear the outage cache", exc_info=True)

    def _log_hit_rate(self, zoom: int, hits: int, lookups: int) -> None:
        self._hits += hits
        self._lookups += lookups
        logger.info(
            "Outage cache: %d of %d tiles hit at zoom %d (%.0f%% since start)",
            hits,
            lookups,
            zoom,
            100 * self._hits / self._lookups,
        )
