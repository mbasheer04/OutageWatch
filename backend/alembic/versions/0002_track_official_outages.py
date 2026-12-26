"""Track where official outages came from and when the feed last had them

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("outages", sa.Column("source_ref", sa.Text()))
    op.add_column("outages", sa.Column("last_seen_at", sa.DateTime(timezone=True)))
    op.add_column("outages", sa.Column("withdrawn_at", sa.DateTime(timezone=True)))
    op.create_unique_constraint("uq_outages_source_ref", "outages", ["source_ref"])


def downgrade() -> None:
    op.drop_constraint("uq_outages_source_ref", "outages", type_="unique")
    op.drop_column("outages", "withdrawn_at")
    op.drop_column("outages", "last_seen_at")
    op.drop_column("outages", "source_ref")
