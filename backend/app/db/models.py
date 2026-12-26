"""ORM table definitions.

These describe how data is stored; schemas.py describes what the API sends.
Change a table here and add an Alembic migration to match.
"""

from datetime import datetime
from uuid import UUID, uuid4

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import (
    CheckConstraint,
    Computed,
    DateTime,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, declared_attr, mapped_column


class Base(DeclarativeBase):
    type_annotation_map = {str: Text, datetime: DateTime(timezone=True)}


class LocatedMixin:
    """lat/lng plus a PostGIS point that Postgres derives from them.

    Python reads and writes plain numbers; spatial queries use `location`.
    Because it's a generated column, the two can never disagree.
    """

    lat: Mapped[float]
    lng: Mapped[float]

    @declared_attr
    def location(cls) -> Mapped[WKBElement]:
        return mapped_column(
            Geometry("POINT", srid=4326, spatial_index=False),
            Computed("ST_SetSRID(ST_MakePoint(lng, lat), 4326)", persisted=True),
            # Only used inside queries, so don't load it with every row.
            deferred=True,
        )

    # Don't fetch the generated column back after each insert either.
    __mapper_args__ = {"eager_defaults": False}


class OutageRow(LocatedMixin, Base):
    __tablename__ = "outages"
    __table_args__ = (
        CheckConstraint("source IN ('official', 'community')", name="ck_outages_source"),
        CheckConstraint("status IN ('ongoing', 'restored')", name="ck_outages_status"),
        CheckConstraint(
            "(status = 'restored') = (restored_at IS NOT NULL)", name="ck_outages_restored_at"
        ),
        CheckConstraint("report_count >= 0", name="ck_outages_report_count"),
        UniqueConstraint("source_ref", name="uq_outages_source_ref"),
        Index("ix_outages_location", "location", postgresql_using="gist"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    source: Mapped[str]
    status: Mapped[str]
    area_label: Mapped[str]
    started_at: Mapped[datetime]
    last_updated_at: Mapped[datetime]
    estimated_restore_at: Mapped[datetime | None]
    restored_at: Mapped[datetime | None]
    # Stored rather than counted on every read. Always updated in the same
    # transaction as the matching insert into `reports`.
    report_count: Mapped[int]

    # Only for outages from an official feed (see app/importer).
    # The provider's own ID, so importing again updates the same row.
    source_ref: Mapped[str | None]
    # When the feed last included it.
    last_seen_at: Mapped[datetime | None]
    # Set once it's been missing from the feed for a while. Hides it from the map.
    withdrawn_at: Mapped[datetime | None]


class ReportRow(LocatedMixin, Base):
    """One person's report: the original one, or an "I'm affected too"."""

    __tablename__ = "reports"
    __table_args__ = (
        CheckConstraint("location_method IN ('map', 'device')", name="ck_reports_location_method"),
        Index("ix_reports_location", "location", postgresql_using="gist"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    outage_id: Mapped[UUID] = mapped_column(
        ForeignKey("outages.id", ondelete="CASCADE"), index=True
    )
    location_method: Mapped[str]
    note: Mapped[str | None]
    created_at: Mapped[datetime]
