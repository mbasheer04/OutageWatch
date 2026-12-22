"""Development data: the same five London outages as frontend/src/outages/mock.ts.

Covers official vs community, ongoing vs restored, with and without an ETA.
A script (python -m app.seed). Safe to repeat: existing rows are left alone.
"""

import asyncio
from datetime import datetime
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy.dialects.postgresql import insert

from app.db.models import OutageRow, ReportRow
from app.db.session import SessionFactory, engine


def _id(name: str) -> UUID:
    """The same name always gives the same id, which is what makes re-runs safe."""
    return uuid5(NAMESPACE_URL, f"outagewatch/seed/{name}")


def _t(iso: str) -> datetime:
    return datetime.fromisoformat(iso)


OUTAGES: list[dict[str, Any]] = [
    {
        "id": _id("lon-southwark"),
        "lat": 51.503,
        "lng": -0.087,
        "source": "community",
        "status": "ongoing",
        "area_label": "Southwark, London",
        "started_at": _t("2026-11-30T16:40:00Z"),
        "last_updated_at": _t("2026-11-30T17:10:00Z"),
        "estimated_restore_at": None,
        "restored_at": None,
        "report_count": 3,
    },
    {
        "id": _id("lon-camden"),
        "lat": 51.539,
        "lng": -0.1426,
        "source": "official",
        "status": "ongoing",
        "area_label": "Camden Town, London",
        "started_at": _t("2026-11-30T14:20:00Z"),
        "last_updated_at": _t("2026-11-30T18:05:00Z"),
        "estimated_restore_at": _t("2026-11-30T22:00:00Z"),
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
        "started_at": _t("2026-11-30T19:05:00Z"),
        "last_updated_at": _t("2026-11-30T19:30:00Z"),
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
        "started_at": _t("2026-11-29T02:00:00Z"),
        "last_updated_at": _t("2026-11-29T08:45:00Z"),
        "estimated_restore_at": None,
        "restored_at": _t("2026-11-29T08:32:00Z"),
        "report_count": 0,
    },
    {
        "id": _id("lon-hackney"),
        "lat": 51.545,
        "lng": -0.0553,
        "source": "community",
        "status": "restored",
        "area_label": "Hackney, London",
        "started_at": _t("2026-11-28T20:00:00Z"),
        "last_updated_at": _t("2026-11-29T03:20:00Z"),
        "estimated_restore_at": None,
        "restored_at": _t("2026-11-29T03:12:00Z"),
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
    async with SessionFactory.begin() as session:
        await session.execute(insert(OutageRow).values(OUTAGES).on_conflict_do_nothing())
        await session.execute(insert(ReportRow).values(REPORTS).on_conflict_do_nothing())
    await engine.dispose()
    print(f"Seeded {len(OUTAGES)} outages and {len(REPORTS)} reports (existing rows kept).")


if __name__ == "__main__":
    asyncio.run(seed())
