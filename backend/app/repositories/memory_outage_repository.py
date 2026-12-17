"""TEMPORARY in-memory store, replaced by PostGIS in step 3.

Data lives in this process only: it resets on restart and isn't shared
between app servers, which is exactly why v2 (2 app servers) needs the
database first.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import uuid4

from app.schemas import BoundingBox, ConfirmationIn, OngoingOutage, Outage, ReportIn
from app.seed import seed_outages


@dataclass(frozen=True)
class StoredReport:
    """One row of the future `reports` table."""

    id: str
    outage_id: str
    lat: float
    lng: float
    location_method: str
    note: str | None
    created_at: datetime


class MemoryOutageRepository:
    def __init__(self, outages: list[Outage] | None = None) -> None:
        initial = seed_outages() if outages is None else outages
        self._outages: dict[str, Outage] = {o.id: o for o in initial}
        self._reports: list[StoredReport] = []

    async def list_outages(self, bbox: BoundingBox | None) -> list[Outage]:
        outages = list(self._outages.values())
        if bbox is None:
            return outages
        return [o for o in outages if bbox.contains(o.lat, o.lng)]

    async def get_outage(self, outage_id: str) -> Outage | None:
        return self._outages.get(outage_id)

    async def create_community_outage(self, report: ReportIn, now: datetime) -> Outage:
        outage = OngoingOutage(
            id=str(uuid4()),
            lat=report.lat,
            lng=report.lng,
            source="community",
            # BACKEND: reverse-geocode a real area name (or match the point to
            # a utility's service area) instead of showing coordinates.
            area_label=f"Reported Location ({report.lat:.4f}, {report.lng:.4f})",
            started_at=now,
            last_updated_at=now,
            estimated_restore_at=None,
            report_count=1,
        )
        self._outages[outage.id] = outage
        self._store_report(outage.id, report, report.note, now)
        return outage

    async def add_confirmation(
        self, outage_id: str, confirmation: ConfirmationIn, now: datetime
    ) -> Outage:
        outage = self._outages[outage_id]
        updated = outage.model_copy(
            update={"report_count": outage.report_count + 1, "last_updated_at": now}
        )
        self._outages[outage_id] = updated
        self._store_report(outage_id, confirmation, None, now)
        return updated

    def _store_report(
        self, outage_id: str, location: ConfirmationIn, note: str | None, now: datetime
    ) -> None:
        self._reports.append(
            StoredReport(
                id=str(uuid4()),
                outage_id=outage_id,
                lat=location.lat,
                lng=location.lng,
                location_method=location.location_method,
                note=note,
                created_at=now,
            )
        )
