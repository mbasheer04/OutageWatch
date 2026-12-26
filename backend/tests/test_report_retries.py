"""Sending the same report twice saves it once, with in-memory stand-ins for storage."""

import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.schemas import ConfirmationIn, OngoingOutage, Outage, ReportIn, RestoredOutage
from app.services.outage_service import OutageService

NOW = datetime(2026, 12, 1, 12, tzinfo=UTC)


class FakeCache:
    def __init__(self) -> None:
        self.clears = 0

    async def clear_around(self, lat: float, lng: float) -> None:
        self.clears += 1


class FakeRepository:
    def __init__(self) -> None:
        self.outages: dict[UUID, Outage] = {}
        self.outage_of_report: dict[UUID, UUID] = {}

    @asynccontextmanager
    async def transaction(self):
        yield

    async def get_outage_for_report(self, report_id: UUID) -> Outage | None:
        outage_id = self.outage_of_report.get(report_id)
        return None if outage_id is None else self.outages[outage_id]

    async def get_outage_for_update(self, outage_id: UUID) -> Outage | None:
        return self.outages.get(outage_id)

    async def is_within(self, *_: object) -> bool:
        return True

    async def create_community_outage(self, report: ReportIn, now: datetime) -> Outage:
        created = OngoingOutage(
            id=uuid4(),
            lat=report.lat,
            lng=report.lng,
            source="community",
            area_label="Test",
            started_at=now,
            last_updated_at=now,
            report_count=1,
        )
        self.outages[created.id] = created
        self.outage_of_report[report.id] = created.id
        return created

    async def add_confirmation(
        self, outage_id: UUID, confirmation: ConfirmationIn, now: datetime
    ) -> Outage:
        outage = self.outages[outage_id]
        updated = outage.model_copy(update={"report_count": outage.report_count + 1})
        self.outages[outage_id] = updated
        self.outage_of_report[confirmation.id] = outage_id
        return updated

    def restore(self, outage_id: UUID) -> None:
        fields = self.outages[outage_id].model_dump(exclude={"status", "estimated_restore_at"})
        self.outages[outage_id] = RestoredOutage(**fields, restored_at=NOW)


def setup() -> tuple[OutageService, FakeRepository, FakeCache]:
    repository, cache = FakeRepository(), FakeCache()
    return OutageService(repository, cache, lambda: NOW), repository, cache


def new_report() -> ReportIn:
    return ReportIn(lat=51.5, lng=-0.1, location_method="map")


def test_a_retried_report_returns_the_first_outage():
    async def scenario():
        service, repository, cache = setup()
        report = new_report()
        first = await service.submit_report(report)
        assert await service.submit_report(report) == first
        assert len(repository.outages) == 1
        # Both times: the first server may have died before clearing it.
        assert cache.clears == 2

    asyncio.run(scenario())


def test_reports_sent_without_an_id_are_all_separate():
    async def scenario():
        service, repository, _ = setup()
        await service.submit_report(new_report())
        await service.submit_report(new_report())
        assert len(repository.outages) == 2

    asyncio.run(scenario())


def test_a_retried_confirmation_counts_once_even_if_since_restored():
    async def scenario():
        service, repository, _ = setup()
        outage = await service.submit_report(new_report())
        confirmation = ConfirmationIn(lat=51.5, lng=-0.1, location_method="map")
        assert (await service.confirm_outage(outage.id, confirmation)).report_count == 2
        assert (await service.confirm_outage(outage.id, confirmation)).report_count == 2

        repository.restore(outage.id)
        again = await service.confirm_outage(outage.id, confirmation)
        assert again.status == "restored"
        assert again.report_count == 2

    asyncio.run(scenario())
