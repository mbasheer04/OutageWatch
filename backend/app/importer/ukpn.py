"""Turns UK Power Networks' live faults feed into our outages. No network, no database.

The feed: https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/
"""

import logging
from collections.abc import Iterable
from datetime import datetime
from typing import Annotated, Any
from zoneinfo import ZoneInfo

from pydantic import AfterValidator, BaseModel, ValidationError

from app.repositories.official_outage_repository import OfficialOutage
from app.schemas import Latitude, Longitude

logger = logging.getLogger(__name__)

FEED_URL = (
    "https://ukpowernetworks.opendatasoft.com/api/explore/v2.1"
    "/catalog/datasets/ukpn-live-faults/exports/json"
)

MAX_POSTCODES_IN_LABEL = 3


def _uk_time(value: datetime) -> datetime:
    # The feed doesn't give a timezone, so this assumes UK clock time.
    return value.replace(tzinfo=ZoneInfo("Europe/London")) if value.tzinfo is None else value


UkTime = Annotated[datetime, AfterValidator(_uk_time)]


class _Point(BaseModel):
    lat: Latitude
    lon: Longitude


class _Fault(BaseModel):
    """One power cut."""

    incidentreference: str
    powercuttype: str
    creationdatetime: UkTime
    receiveddate: UkTime | None = None
    estimatedrestorationdate: UkTime | None = None
    restoreddatetime: UkTime | None = None
    postcodesaffected: str | None = None
    geopoint: _Point | None = None


class _Group(BaseModel):
    """Several nearby power cuts drawn as one on their map ("Multiple").

    Each of them is also in the feed by itself, so a group isn't an outage of its own.
    """

    geopoint: _Point | None = None
    restoredincidents: str | None = None
    unplannedincidents: str | None = None
    plannedincidents: str | None = None


def _split(text: str | None) -> list[str]:
    return [part.strip() for part in (text or "").split(";") if part.strip()]


def _group_points(records: Iterable[dict[str, Any]]) -> dict[str, _Point]:
    """Where each grouped power cut's group is. Most cuts with no point are in a group."""
    points: dict[str, _Point] = {}
    for record in records:
        try:
            group = _Group.model_validate(record)
        except ValidationError:
            continue
        if group.geopoint is None:
            continue
        for incidents in (
            group.restoredincidents,
            group.unplannedincidents,
            group.plannedincidents,
        ):
            for reference in _split(incidents):
                # Some are in several groups. Always pick the same one, so they don't move.
                points[reference] = min(
                    points.get(reference, group.geopoint),
                    group.geopoint,
                    key=lambda point: (point.lat, point.lon),
                )
    return points


def _area_label(postcodes: str | None) -> str:
    areas = _split(postcodes)
    if not areas:
        return "UK Power Networks Area"
    label = ", ".join(areas[:MAX_POSTCODES_IN_LABEL])
    extra = len(areas) - MAX_POSTCODES_IN_LABEL
    return f"{label} and {extra} more" if extra > 0 else label


def _to_outage(fault: _Fault, group_point: _Point | None) -> OfficialOutage | None:
    point = fault.geopoint or group_point
    if point is None:
        return None
    if fault.powercuttype == "Unplanned":
        restored_at = None
    elif fault.powercuttype == "Restored" and fault.restoreddatetime is not None:
        restored_at = fault.restoreddatetime
    else:
        # Later: planned work. It needs care, as it may be listed before it starts.
        return None
    return OfficialOutage(
        source_ref=fault.incidentreference,
        lat=point.lat,
        lng=point.lon,
        status="ongoing" if restored_at is None else "restored",
        area_label=_area_label(fault.postcodesaffected),
        # Either can come first, so use the earliest sign of trouble.
        started_at=min(fault.creationdatetime, fault.receiveddate or fault.creationdatetime),
        estimated_restore_at=fault.estimatedrestorationdate,
        restored_at=restored_at,
    )


def parse_feed(records: list[dict[str, Any]]) -> list[OfficialOutage]:
    """The power cuts we can show. One bad record doesn't stop the rest."""
    groups = [record for record in records if record.get("powercuttype") == "Multiple"]
    group_points = _group_points(groups)
    # Keyed by reference, in case the feed ever lists one twice.
    outages: dict[str, OfficialOutage] = {}
    skipped = 0
    for record in records:
        if record.get("powercuttype") == "Multiple":
            continue
        try:
            fault = _Fault.model_validate(record)
        except ValidationError as error:
            logger.warning(
                "Skipping an unreadable fault: %s", error.errors(include_input=False)
            )
            skipped += 1
            continue
        outage = _to_outage(fault, group_points.get(fault.incidentreference))
        if outage is None:
            skipped += 1
        else:
            outages[outage.source_ref] = outage
    logger.info("Read %d outages from the feed, skipped %d", len(outages), skipped)
    return list(outages.values())
