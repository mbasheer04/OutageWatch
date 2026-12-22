import asyncio

import pytest
from redis.exceptions import ConnectionError as RedisConnectionError

from app.errors import RateLimited
from app.services.rate_limiter import RateLimiter, client_id


class FakeRedis:
    """Stands in for Redis and the script: allows `limit` calls per key, or fails if `down`.

    It doesn't run the Lua script, so the sliding itself isn't covered here.
    """

    def __init__(self, wait_ms: int = 480_000, down: bool = False) -> None:
        self.counts: dict[str, int] = {}
        self.wait_ms = wait_ms
        self.down = down

    def register_script(self, _script: str):
        async def run(keys: list[str], args: list[int]) -> int:
            if self.down:
                raise RedisConnectionError("down")
            limit, _window_ms = args
            count = self.counts.get(keys[0], 0)
            if count >= limit:
                return self.wait_ms
            self.counts[keys[0]] = count + 1
            return 0

        return run


def limiter(redis: FakeRedis) -> RateLimiter:
    return RateLimiter(redis, "test", limit=2, window_s=600)


def test_blocks_only_after_the_limit():
    async def scenario():
        limit = limiter(FakeRedis(wait_ms=60_001))
        await limit.check("a")
        await limit.check("a")
        with pytest.raises(RateLimited) as caught:
            await limit.check("a")
        assert caught.value.headers == {"Retry-After": "61"}
        assert "2 minutes" in caught.value.message

    asyncio.run(scenario())


def test_counts_each_client_separately():
    async def scenario():
        limit = limiter(FakeRedis())
        for client in ("a", "a", "b", "b"):
            await limit.check(client)

    asyncio.run(scenario())


def test_allows_requests_when_redis_is_down():
    async def scenario():
        limit = limiter(FakeRedis(down=True))
        for _ in range(5):
            await limit.check("a")

    asyncio.run(scenario())


@pytest.mark.parametrize(
    ("host", "expected"),
    [
        ("203.0.113.7", "203.0.113.7"),
        ("::ffff:203.0.113.7", "203.0.113.7"),
        ("2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"),
        ("unknown", "unknown"),
    ],
)
def test_client_id(host: str, expected: str):
    assert client_id(host) == expected
