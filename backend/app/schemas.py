"""Request and response bodies: the API contract.

Field names are snake_case in Python and camelCase on the wire, matching
frontend/src/outages/types.ts. Later the frontend types can be generated from
the OpenAPI schema FastAPI builds from these models.
"""

from collections.abc import Iterable
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator
from pydantic.alias_generators import to_camel

from app.config import MAX_NOTE_LENGTH

Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# --- Outages (responses) ---


class OutageBase(CamelModel):
    id: UUID
    lat: Latitude
    lng: Longitude
    source: Literal["official", "community"]
    area_label: str
    started_at: datetime
    last_updated_at: datetime
    # Community reports linked to this outage: the original report (for
    # community outages) plus every "I'm affected too" confirmation.
    report_count: int = Field(ge=0)


class OngoingOutage(OutageBase):
    status: Literal["ongoing"] = "ongoing"
    estimated_restore_at: datetime | None = None


class RestoredOutage(OutageBase):
    status: Literal["restored"] = "restored"
    restored_at: datetime


Outage = Annotated[OngoingOutage | RestoredOutage, Field(discriminator="status")]

_outage_list = TypeAdapter(list[Outage])


def outages_to_json(outages: list[Outage]) -> bytes:
    """A JSON list, exactly as the API sends it."""
    return _outage_list.dump_json(outages, by_alias=True)


def join_json_lists(lists: Iterable[bytes]) -> bytes:
    """Joins lists made by outages_to_json into one, without unpacking them."""
    # Drop each list's own brackets, and skip the empty ones.
    return b"[" + b",".join(items[1:-1] for items in lists if items != b"[]") + b"]"


# --- Reports (requests) ---


class ConfirmationIn(CamelModel):
    """Body of POST /outages/{id}/confirmations: where the user is."""

    # Made by the client, and sent again if it retries, so a report whose response
    # got lost is only saved once. Without one, every request is a new report.
    id: UUID = Field(default_factory=uuid4)
    lat: Latitude
    lng: Longitude
    location_method: Literal["map", "device"]


class ReportIn(ConfirmationIn):
    """Body of POST /reports: a new outage at the user's location."""

    note: str | None = None

    @field_validator("note")
    @classmethod
    def normalise_note(cls, note: str | None) -> str | None:
        # Same rule as the frontend: trim, and treat blank as no note.
        if note is None:
            return None
        # Postgres text columns can't store NUL characters.
        note = note.replace("\x00", "").strip()
        if len(note) > MAX_NOTE_LENGTH:
            raise ValueError(f"Note must be {MAX_NOTE_LENGTH} characters or fewer")
        return note or None


# --- Map area (query) ---


class BoundingBox(BaseModel):
    """The visible map area: ?bbox=minLng,minLat,maxLng,maxLat"""

    min_lng: Longitude
    min_lat: Latitude
    max_lng: Longitude
    max_lat: Latitude

    def contains(self, lat: float, lng: float) -> bool:
        return self.min_lat <= lat <= self.max_lat and self.min_lng <= lng <= self.max_lng
