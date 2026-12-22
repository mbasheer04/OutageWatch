"""Limits how many times each client can do something in a period."""

import logging
from ipaddress import IPv6Address, ip_address, ip_network
from math import ceil

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.errors import RateLimited

logger = logging.getLogger(__name__)

# Adds one to the client's counter and returns {count, seconds until it resets}.
# The first request starts the clock. As a script, Redis runs it in one go, so
# a counter can never be left without an expiry (which would block someone forever).
_COUNT_REQUEST = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return {count, redis.call('TTL', KEYS[1])}
"""


def client_id(host: str) -> str:
    """What to count an address as.

    IPv4 addresses count individually. An IPv6 connection usually gets a whole
    /64 block to itself, so the block counts as one client. Otherwise someone
    could dodge the limit by switching between their own addresses.
    """
    try:
        address = ip_address(host)
    except ValueError:
        return host
    if isinstance(address, IPv6Address):
        if address.ipv4_mapped is not None:
            return str(address.ipv4_mapped)
        return str(ip_network((int(address), 64), strict=False))
    return str(address)


class RateLimiter:
    """A fixed-window limit. All app servers share the count, because it's in Redis."""

    def __init__(self, redis: Redis, name: str, limit: int, window_s: int) -> None:
        self._count_request = redis.register_script(_COUNT_REQUEST)
        self._name = name
        self._limit = limit
        self._window_s = window_s

    async def check(self, client: str) -> None:
        """Counts a request, and raises RateLimited if the client is over the limit."""
        try:
            count, ttl_s = await self._count_request(
                keys=[f"ratelimit:{self._name}:{client}"], args=[self._window_s]
            )
        except (RedisError, OSError):
            # Fail open: losing the limit for a while is better than turning
            # away people reporting power cuts.
            logger.warning("Redis unavailable, so the %s limit is off", self._name, exc_info=True)
            return
        if count > self._limit:
            retry_after_s = max(ttl_s, 1)
            minutes = ceil(retry_after_s / 60)
            raise RateLimited(
                "You've sent too many reports. Try again in "
                f"{minutes} {'minute' if minutes == 1 else 'minutes'}.",
                retry_after_s,
            )
