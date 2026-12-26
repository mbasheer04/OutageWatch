"""How OutageService uses the cache, with in-memory stand-ins for Redis and Postgres."""

import asyncio
import json
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from redis.exceptions import ConnectionError as RedisConnectionError

from app.cache.outage_cache import OutageCache
from app.schemas import BoundingBox, OngoingOutage, ReportIn, outages_to_json
from app.services.outage_service import OutageService

NOW = datetime(2026, 12, 1, 12, tzinfo=UTC)
LONDON = BoundingBox(min_lng=-0.5, min_lat=51.3, max_lng=0.2, max_lat=51.7)


def outage(lat: float, lng: float) -> OngoingOutage:
    return OngoingOutage(
        id=uuid4(),
        lat=lat,
        lng=lng,
        source="community",
        area_label="Test",
        started_at=NOW,
        last_updated_at=NOW,
        report_count=1,
    )


class FakePipeline:
    def __init__(self, redis: "FakeRedis") -> None:
        self._redis = redis

    async def __aenter__(self) -> "FakePipeline":
        return self

    async def __aexit__(self, *_: object) -> None:
        pass

    def set(self, key: str, value: bytes, ex: int, nx: bool = False) -> None:
        if not (nx and key in self._redis.data):
            self._redis.data[key] = value

    async def execute(self) -> None:
        self._redis.check()


class FakeRedis:
    """Just enough of Redis for OutageCache. Nothing expires."""

    def __init__(self, down: bool = False) -> None:
        self.data: dict[str, bytes] = {}
        self.down = down

    def check(self) -> None:
        if self.down:
            raise RedisConnectionError("down")

    async def mget(self, keys: list[str]) -> list[bytes | None]:
        self.check()
        return [self.data.get(key) for key in keys]

    def pipeline(self, transaction: bool) -> FakePipeline:
        return FakePipeline(self)


class FakeRepository:
    def __init__(self, outages: list[OngoingOutage]) -> None:
        self.outages = outages
        self.reads = 0
        self.restored_since: datetime | None = None
        self.reported_since: datetime | None = None

    @asynccontextmanager
    async def transaction(self):
        yield

    async def list_outages(
        self, bbox: BoundingBox | None, restored_since: datetime, reported_since: datetime
    ) -> list[OngoingOutage]:
        self.reads += 1
        self.restored_since = restored_since
        self.reported_since = reported_since
        return [o for o in self.outages if bbox is None or bbox.contains(o.lat, o.lng)]

    async def get_outage_for_report(self, report_id: UUID) -> OngoingOutage | None:
        return None

    async def create_community_outage(self, report: ReportIn, now: datetime) -> OngoingOutage:
        created = outage(report.lat, report.lng)
        self.outages.append(created)
        return created


def setup(*outages: OngoingOutage, down: bool = False) -> tuple[OutageService, FakeRepository]:
    repository = FakeRepository(list(outages))
    return OutageService(repository, OutageCache(FakeRedis(down)), lambda: NOW), repository


def test_second_read_comes_from_the_cache():
    async def scenario():
        inside = outage(51.5, -0.1)
        service, repository = setup(inside)
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert repository.reads == 1

    asyncio.run(scenario())


def test_joins_tiles_into_one_list_in_the_api_format():
    async def scenario():
        # Far apart, so in different tiles, with empty ones between.
        places = [outage(51.35, -0.45), outage(51.5, -0.1), outage(51.65, 0.15)]
        service, repository = setup(*places)
        expected = sorted(json.loads(outages_to_json(places)), key=lambda o: o["id"])
        assert "areaLabel" in expected[0]
        # From the database, then from the cache.
        for _ in range(2):
            sent = json.loads(await service.list_outages(LONDON))
            assert sorted(sent, key=lambda o: o["id"]) == expected
        assert repository.reads == 1

    asyncio.run(scenario())


def test_includes_outages_just_outside_the_box():
    async def scenario():
        just_outside = outage(51.5, 0.2001)
        service, _ = setup(just_outside)
        assert await service.list_outages(LONDON) == outages_to_json([just_outside])

    asyncio.run(scenario())


def test_asks_only_for_outages_recent_enough_to_show():
    async def scenario():
        for bbox in (LONDON, None):
            service, repository = setup()
            await service.list_outages(bbox)
            assert repository.restored_since == NOW - timedelta(hours=24)
            assert repository.reported_since == NOW - timedelta(days=7)

    asyncio.run(scenario())


def test_a_new_report_shows_up_straight_away():
    async def scenario():
        service, _ = setup()
        assert await service.list_outages(LONDON) == b"[]"
        created = await service.submit_report(
            ReportIn(lat=51.5, lng=-0.1, location_method="map")
        )
        assert await service.list_outages(LONDON) == outages_to_json([created])
        # The cleared tile isn't refilled yet, so this must still be right.
        assert await service.list_outages(LONDON) == outages_to_json([created])

    asyncio.run(scenario())


def test_reads_the_database_every_time_when_turned_off():
    async def scenario():
        inside = outage(51.5, -0.1)
        repository = FakeRepository([inside])
        cache = OutageCache(FakeRedis(), enabled=False)
        service = OutageService(repository, cache, lambda: NOW)
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert repository.reads == 2

    asyncio.run(scenario())


def test_still_works_when_redis_is_down():
    async def scenario():
        inside = outage(51.5, -0.1)
        service, repository = setup(inside, down=True)
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert await service.list_outages(LONDON) == outages_to_json([inside])
        assert repository.reads == 2

    asyncio.run(scenario())
