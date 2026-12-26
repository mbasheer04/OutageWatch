"""OutageRepository backed by PostgreSQL + PostGIS."""

from datetime import datetime
from uuid import UUID, uuid4

from geoalchemy2 import Geography
from sqlalchemy import and_, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession, AsyncSessionTransaction

from app.db.models import OutageRow, ReportRow
from app.schemas import (
    BoundingBox,
    ConfirmationIn,
    OngoingOutage,
    Outage,
    ReportIn,
    RestoredOutage,
)

WGS84 = 4326  # The coordinate system of GPS latitude/longitude.

# Geometry measures in degrees; casting to geography makes distances metres.
GEOGRAPHY_POINT = Geography("POINT", srid=WGS84)


def to_schema(row: OutageRow) -> Outage:
    common = {
        "id": row.id,
        "lat": row.lat,
        "lng": row.lng,
        "source": row.source,
        "area_label": row.area_label,
        "started_at": row.started_at,
        "last_updated_at": row.last_updated_at,
        "report_count": row.report_count,
    }
    if row.status == "restored":
        return RestoredOutage(**common, restored_at=row.restored_at)
    return OngoingOutage(**common, estimated_restore_at=row.estimated_restore_at)


class SqlOutageRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    def transaction(self) -> AsyncSessionTransaction:
        return self._session.begin()

    async def list_outages(
        self, bbox: BoundingBox | None, restored_since: datetime, reported_since: datetime
    ) -> list[Outage]:
        still_shown = or_(
            and_(OutageRow.status == "restored", OutageRow.restored_at >= restored_since),
            and_(
                OutageRow.status == "ongoing",
                OutageRow.withdrawn_at.is_(None),
                # Every report or confirmation updates last_updated_at.
                or_(OutageRow.source == "official", OutageRow.last_updated_at >= reported_since),
            ),
        )
        query = select(OutageRow).where(still_shown).order_by(OutageRow.started_at.desc())
        if bbox is not None:
            area = func.ST_MakeEnvelope(
                bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat, WGS84
            )
            # Uses the GiST index, so only nearby rows are examined.
            query = query.where(func.ST_Intersects(OutageRow.location, area))
        rows = await self._session.scalars(query)
        return [to_schema(row) for row in rows]

    async def get_outage_for_update(self, outage_id: UUID) -> Outage | None:
        row = await self._session.get(OutageRow, outage_id, with_for_update=True)
        return None if row is None else to_schema(row)

    async def get_outage_for_report(self, report_id: UUID) -> Outage | None:
        # There may be no row to lock yet, so lock the ID itself. Postgres releases
        # it when the transaction ends, or if this server dies.
        key = func.hashtextextended(str(report_id), 0)
        await self._session.execute(select(func.pg_advisory_xact_lock(key)))
        # Separate from the lock, so it sees what the previous holder committed.
        row = await self._session.scalar(
            select(OutageRow)
            .join(ReportRow, ReportRow.outage_id == OutageRow.id)
            .where(ReportRow.id == report_id)
        )
        return None if row is None else to_schema(row)

    async def is_within(self, outage_id: UUID, lat: float, lng: float, radius_m: float) -> bool:
        point = func.ST_SetSRID(func.ST_MakePoint(lng, lat), WGS84)
        within = await self._session.scalar(
            select(
                func.ST_DWithin(
                    cast(OutageRow.location, GEOGRAPHY_POINT),
                    cast(point, GEOGRAPHY_POINT),
                    float(radius_m),
                )
            ).where(OutageRow.id == outage_id)
        )
        return bool(within)

    async def create_community_outage(self, report: ReportIn, now: datetime) -> Outage:
        outage = OutageRow(
            id=uuid4(),
            lat=report.lat,
            lng=report.lng,
            source="community",
            status="ongoing",
            # Later: reverse-geocode a real area name (or match the point to a
            # utility's service area) instead of showing coordinates.
            area_label=f"Reported Location ({report.lat:.4f}, {report.lng:.4f})",
            started_at=now,
            last_updated_at=now,
            estimated_restore_at=None,
            restored_at=None,
            report_count=1,
        )
        self._session.add(outage)
        # Insert the outage first: the report's foreign key points at it.
        await self._session.flush()
        self._add_report(outage.id, report, report.note, now)
        await self._session.flush()
        return to_schema(outage)

    async def add_confirmation(
        self, outage_id: UUID, confirmation: ConfirmationIn, now: datetime
    ) -> Outage:
        # Already locked by get_outage_for_update, so two confirmations can't
        # both read the same count and overwrite each other.
        outage = await self._session.get_one(OutageRow, outage_id)
        outage.report_count += 1
        outage.last_updated_at = now
        self._add_report(outage_id, confirmation, None, now)
        await self._session.flush()
        return to_schema(outage)

    def _add_report(
        self, outage_id: UUID, report: ConfirmationIn, note: str | None, now: datetime
    ) -> None:
        self._session.add(
            ReportRow(
                id=report.id,
                outage_id=outage_id,
                lat=report.lat,
                lng=report.lng,
                location_method=report.location_method,
                note=note,
                created_at=now,
            )
        )
