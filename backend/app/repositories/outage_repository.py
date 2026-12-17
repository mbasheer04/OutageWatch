"""The data-access seam, same idea as the frontend's ReportService.

Services depend on this Protocol, not on a concrete store, so step 3 can add
a SQLAlchemy + PostGIS implementation without touching services or routes.
Methods are async because the database version will be.
"""

from datetime import datetime
from typing import Protocol

from app.schemas import BoundingBox, ConfirmationIn, Outage, ReportIn


class OutageRepository(Protocol):
    async def list_outages(self, bbox: BoundingBox | None) -> list[Outage]:
        """Outages inside the box, or all of them when bbox is None."""
        ...

    async def get_outage(self, outage_id: str) -> Outage | None: ...

    async def create_community_outage(self, report: ReportIn, now: datetime) -> Outage:
        """Stores the report and a new community outage at its location."""
        ...

    async def add_confirmation(
        self, outage_id: str, confirmation: ConfirmationIn, now: datetime
    ) -> Outage:
        """Stores the confirmation as a report on the outage and bumps its count."""
        ...
