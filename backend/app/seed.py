"""Starting data: the same five London outages as frontend/src/outages/mock.ts.

Covers official vs community, ongoing vs restored, with and without an ETA.
Step 3 turns this into a seed script for the database.
"""

from datetime import datetime

from app.schemas import OngoingOutage, Outage, RestoredOutage


def _t(iso: str) -> datetime:
    return datetime.fromisoformat(iso)


def seed_outages() -> list[Outage]:
    return [
        OngoingOutage(
            id="lon-southwark",
            lat=51.503,
            lng=-0.087,
            source="community",
            area_label="Southwark, London",
            started_at=_t("2026-11-30T16:40:00Z"),
            estimated_restore_at=None,
            last_updated_at=_t("2026-11-30T17:10:00Z"),
            report_count=3,
        ),
        OngoingOutage(
            id="lon-camden",
            lat=51.539,
            lng=-0.1426,
            source="official",
            area_label="Camden Town, London",
            started_at=_t("2026-11-30T14:20:00Z"),
            estimated_restore_at=_t("2026-11-30T22:00:00Z"),
            last_updated_at=_t("2026-11-30T18:05:00Z"),
            report_count=2,
        ),
        OngoingOutage(
            id="lon-canary-wharf",
            lat=51.5054,
            lng=-0.0235,
            source="official",
            area_label="Canary Wharf, London",
            started_at=_t("2026-11-30T19:05:00Z"),
            estimated_restore_at=None,
            last_updated_at=_t("2026-11-30T19:30:00Z"),
            report_count=0,
        ),
        RestoredOutage(
            id="lon-brixton",
            lat=51.4613,
            lng=-0.1156,
            source="official",
            area_label="Brixton, London",
            started_at=_t("2026-11-29T02:00:00Z"),
            restored_at=_t("2026-11-29T08:32:00Z"),
            last_updated_at=_t("2026-11-29T08:45:00Z"),
            report_count=0,
        ),
        RestoredOutage(
            id="lon-hackney",
            lat=51.545,
            lng=-0.0553,
            source="community",
            area_label="Hackney, London",
            started_at=_t("2026-11-28T20:00:00Z"),
            restored_at=_t("2026-11-29T03:12:00Z"),
            last_updated_at=_t("2026-11-29T03:20:00Z"),
            report_count=5,
        ),
    ]
