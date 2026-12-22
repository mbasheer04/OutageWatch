"""Limits how many times each client can do something in a period."""

import logging
from ipaddress import IPv6Address, ip_address, ip_network
from math import ceil

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.errors import RateLimited

logger = logging.getLogger(__name__)

# Keeps the time of each allowed request in a sorted set, one set per client.
# Returns 0 if this request is allowed, otherwise how many ms until one will be.
#
# As a script, Redis runs it in one go, so two requests at once can't both take
# the last slot. It uses Redis's clock, so app servers don't need to agree on
# the time. Refused requests aren't stored: retrying doesn't extend the wait.
_TAKE_SLOT = """
local limit = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local time = redis.call('TIME')
local now_ms = time[1] * 1000 + math.floor(time[2] / 1000)

redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now_ms - window_ms)
local count = redis.call('ZCARD', KEYS[1])

if count < limit then
    -- The count keeps entries distinct if two arrive in the same millisecond.
    redis.call('ZADD', KEYS[1], now_ms, now_ms .. ':' .. count)
    redis.call('PEXPIRE', KEYS[1], window_ms)
    return 0
end

-- A slot frees up when the oldest request leaves the window.
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
return tonumber(oldest[2]) + window_ms - now_ms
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
    """A sliding-window limit: at most `limit` requests in any `window_s` seconds.

    All app servers share it, because the state is in Redis. Memory grows with
    the limit (one entry per request), so it suits small limits like ours.
    """

    def __init__(self, redis: Redis, name: str, limit: int, window_s: int) -> None:
        self._take_slot = redis.register_script(_TAKE_SLOT)
        self._name = name
        self._limit = limit
        self._window_s = window_s

    async def check(self, client: str) -> None:
        """Counts a request, and raises RateLimited if the client is over the limit."""
        try:
            wait_ms = await self._take_slot(
                keys=[f"ratelimit:{self._name}:{client}"],
                args=[self._limit, self._window_s * 1000],
            )
        except (RedisError, OSError):
            # Fail open: losing the limit for a while is better than turning
            # away people reporting power cuts.
            logger.warning("Couldn't check the %s limit, so allowing it", self._name, exc_info=True)
            return
        if wait_ms > 0:
            retry_after_s = ceil(wait_ms / 1000)
            minutes = ceil(retry_after_s / 60)
            raise RateLimited(
                "You've sent too many reports. Try again in "
                f"{minutes} {'minute' if minutes == 1 else 'minutes'}.",
                retry_after_s,
            )
