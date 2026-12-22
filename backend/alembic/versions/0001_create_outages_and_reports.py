"""Create the outages and reports tables

Revision ID: 0001
Revises:
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def add_location_column(table: str) -> None:
    """A PostGIS point generated from lat/lng, with a GiST index for map queries."""
    op.execute(
        f"ALTER TABLE {table} ADD COLUMN location geometry(Point, 4326) NOT NULL "
        "GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)) STORED"
    )
    op.create_index(f"ix_{table}_location", table, ["location"], postgresql_using="gist")


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "outages",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("area_label", sa.Text(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("estimated_restore_at", sa.DateTime(timezone=True)),
        sa.Column("restored_at", sa.DateTime(timezone=True)),
        sa.Column("report_count", sa.Integer(), nullable=False),
        sa.CheckConstraint("source IN ('official', 'community')", name="ck_outages_source"),
        sa.CheckConstraint("status IN ('ongoing', 'restored')", name="ck_outages_status"),
        sa.CheckConstraint(
            "(status = 'restored') = (restored_at IS NOT NULL)", name="ck_outages_restored_at"
        ),
        sa.CheckConstraint("report_count >= 0", name="ck_outages_report_count"),
    )
    add_location_column("outages")

    op.create_table(
        "reports",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "outage_id",
            sa.Uuid(),
            sa.ForeignKey("outages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("location_method", sa.Text(), nullable=False),
        sa.Column("note", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "location_method IN ('map', 'device')", name="ck_reports_location_method"
        ),
    )
    op.create_index("ix_reports_outage_id", "reports", ["outage_id"])
    add_location_column("reports")


def downgrade() -> None:
    # Leaves the postgis extension in place: other things may use it.
    op.drop_table("reports")
    op.drop_table("outages")
