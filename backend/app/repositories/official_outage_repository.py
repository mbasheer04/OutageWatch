"""Saves outages from official feeds. Only the importer uses this, never the API."""

from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from typing import Literal
from uuid import uuid4

from sqlalchemy import case, null, or_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import OutageRow

# Feeds can drop an ongoing outage without saying it was restored. Hide it after this
# long, rather than straight away in case it was only missing briefly.
WITHDRAW_AFTER = timedelta(hours=1)


@dataclass(frozen=True)
class OfficialOutage:
    # The provider's own ID, e.g. INCD-84928-N.
    source_ref: str
    lat: float
    lng: float
    status: Literal["ongoing", "restored"]
    area_label: str
    started_at: datetime
    estimated_restore_at: datetime | None
    restored_at: datetime | None


class OfficialOutageRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def save_all(self, outages: Sequence[OfficialOutage], now: datetime) -> None:
        """Adds new outages and updates known ones. `outages` is the whole feed."""
        table = OutageRow.__table__
        statement = insert(table)
        new = statement.excluded
        details = (
            "lat",
            "lng",
            "status",
            "area_label",
            "started_at",
            "estimated_restore_at",
            "restored_at",
        )
        changed = or_(*(table.c[name].is_distinct_from(new[name]) for name in details))
        # Leaves out report_count, which counts our own users' confirmations.
        statement = statement.on_conflict_do_update(
            index_elements=["source_ref"],
            set_={name: new[name] for name in details}
            | {
                "last_updated_at": case(
                    (changed, new.last_updated_at), else_=table.c.last_updated_at
                ),
                "last_seen_at": new.last_seen_at,
                "withdrawn_at": null(),
            },
        )
        await self._session.execute(
            statement,
            [
                asdict(outage)
                | {
                    "id": uuid4(),
                    "source": "official",
                    "report_count": 0,
                    "last_updated_at": now,
                    "last_seen_at": now,
                }
                for outage in outages
            ],
        )
        await self._session.execute(
            update(table)
            .where(
                table.c.status == "ongoing",
                table.c.last_seen_at < now - WITHDRAW_AFTER,
                table.c.withdrawn_at.is_(None),
            )
            .values(withdrawn_at=now)
        )
