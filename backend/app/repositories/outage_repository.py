"""The data-access seam, same idea as the frontend's ReportService.

Services depend on this Protocol, not on SQLAlchemy, so business rules can be
tested with a fake and never contain SQL.
"""

from contextlib import AbstractAsyncContextManager
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from app.schemas import BoundingBox, ConfirmationIn, Outage, ReportIn


class OutageRepository(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[Any]:
        """Everything inside commits together, or rolls back if anything raises."""
        ...

    async def list_outages(
        self, bbox: BoundingBox | None, restored_since: datetime, reported_since: datetime
    ) -> list[Outage]:
        """Outages inside the box, or everywhere when bbox is None.

        Leaves out outages restored before restored_since, ongoing community outages
        last reported before reported_since, and ones withdrawn by their official feed.
        """
        ...

    async def get_outage_for_update(self, outage_id: UUID) -> Outage | None:
        """Reads an outage and locks it until the transaction ends."""
        ...

    async def get_outage_for_report(self, report_id: UUID) -> Outage | None:
        """The outage a report was saved to, or None if the report isn't saved yet.

        Other requests with the same report ID wait here until the transaction ends,
        so two copies arriving together can't both be told None.
        """
        ...

    async def is_within(self, outage_id: UUID, lat: float, lng: float, radius_m: float) -> bool:
        """Whether the point is within radius_m metres of the outage."""
        ...

    async def create_community_outage(self, report: ReportIn, now: datetime) -> Outage:
        """Stores a new community outage and the report that created it."""
        ...

    async def add_confirmation(
        self, outage_id: UUID, confirmation: ConfirmationIn, now: datetime
    ) -> Outage:
        """Stores the confirmation as a report and bumps the outage's count.

        Lock the outage with get_outage_for_update first, in the same transaction.
        """
        ...
