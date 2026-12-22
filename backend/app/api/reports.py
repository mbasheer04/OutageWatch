from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.api.deps import get_outage_service, limit_submissions
from app.schemas import Outage, ReportIn
from app.services.outage_service import OutageService

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post(
    "",
    response_model=Outage,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_submissions)],
)
async def submit_report(
    report: ReportIn,
    service: Annotated[OutageService, Depends(get_outage_service)],
) -> Outage:
    """Reports a new power cut. Creates a community outage and returns it."""
    return await service.submit_report(report)
