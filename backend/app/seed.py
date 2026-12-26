"""Development data: six London outages.

Covers official vs community, every status the map shows, with and without an ETA.
These are made up, and show among the real outages on the map. So nothing runs this by
default: use dev.ps1 --seed, or python -m app.seed --seed.

Dates are relative to now, so run it again when the examples get too old to show. That
only moves their dates: your own reports are left alone.
"""

import argparse
import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy.dialects.postgresql import insert

from app.db.models import OutageRow, ReportRow
from app.db.session import SessionFactory, engine


def _id(name: str) -> UUID:
    """The same name always gives the same id, which is what makes re-runs safe."""
    return uuid5(NAMESPACE_URL, f"outagewatch/seed/{name}")


NOW = datetime.now(UTC)


def _ago(hours: float) -> datetime:
    return NOW - timedelta(hours=hours)


OUTAGES: list[dict[str, Any]] = [
    {
        "id": _id("lon-southwark"),
        "lat": 51.503,
        "lng": -0.087,
        "source": "community",
        "status": "ongoing",
        "area_label": "Southwark, London",
        "started_at": _ago(3),
        "last_updated_at": _ago(1),
        "estimated_restore_at": None,
        "restored_at": None,
        "report_count": 3,
    },
    {
        # No reports for over a day, so the map shows it as possibly ongoing.
        "id": _id("lon-greenwich"),
        "lat": 51.4826,
        "lng": -0.0077,
        "source": "community",
        "status": "ongoing",
        "area_label": "Greenwich, London",
        "started_at": _ago(52),
        "last_updated_at": _ago(48),
        "estimated_restore_at": None,
        "restored_at": None,
        "report_count": 2,
    },
    {
        "id": _id("lon-camden"),
        "lat": 51.539,
        "lng": -0.1426,
        "source": "official",
        "status": "ongoing",
        "area_label": "Camden Town, London",
        "started_at": _ago(5),
        "last_updated_at": _ago(1.5),
        "estimated_restore_at": NOW + timedelta(hours=3),
        "restored_at": None,
        "report_count": 2,
    },
    {
        "id": _id("lon-canary-wharf"),
        "lat": 51.5054,
        "lng": -0.0235,
        "source": "official",
        "status": "ongoing",
        "area_label": "Canary Wharf, London",
        "started_at": _ago(2),
        "last_updated_at": _ago(0.5),
        "estimated_restore_at": None,
        "restored_at": None,
        "report_count": 0,
    },
    {
        "id": _id("lon-brixton"),
        "lat": 51.4613,
        "lng": -0.1156,
        "source": "official",
        "status": "restored",
        "area_label": "Brixton, London",
        "started_at": _ago(10),
        "last_updated_at": _ago(3.5),
        "estimated_restore_at": None,
        "restored_at": _ago(4),
        "report_count": 0,
    },
    {
        "id": _id("lon-hackney"),
        "lat": 51.545,
        "lng": -0.0553,
        "source": "community",
        "status": "restored",
        "area_label": "Hackney, London",
        "started_at": _ago(14),
        "last_updated_at": _ago(6.5),
        "estimated_restore_at": None,
        "restored_at": _ago(7),
        "report_count": 5,
    },
]

# One report row per counted report, so report_count matches the table.
REPORTS: list[dict[str, Any]] = [
    {
        "id": _id(f"{outage['id']}/report/{n}"),
        "outage_id": outage["id"],
        "lat": outage["lat"],
        "lng": outage["lng"],
        "location_method": "map",
        "note": None,
        "created_at": outage["started_at"],
    }
    for outage in OUTAGES
    for n in range(outage["report_count"])
]


async def seed() -> None:
    outages = insert(OutageRow).values(OUTAGES)
    reports = insert(ReportRow).values(REPORTS)
    # Leave report_count as it is: it includes any confirmations you've added.
    dates = ("started_at", "last_updated_at", "estimated_restore_at", "restored_at")
    async with SessionFactory.begin() as session:
        await session.execute(
            outages.on_conflict_do_update(
                index_elements=["id"], set_={name: outages.excluded[name] for name in dates}
            )
        )
        await session.execute(
            reports.on_conflict_do_update(
                index_elements=["id"], set_={"created_at": reports.excluded.created_at}
            )
        )
    await engine.dispose()
    print(f"Seeded {len(OUTAGES)} outages and {len(REPORTS)} reports, dated relative to now.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Add made-up outages for development.")
    parser.add_argument("--seed", action="store_true", help="confirm that you want them")
    if not parser.parse_args().seed:
        parser.error("nothing was added. To add made-up outages, run it with --seed")
    asyncio.run(seed())
