from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import ValidationError

from app.api.deps import get_outage_service, limit_submissions
from app.schemas import BoundingBox, ConfirmationIn, Outage
from app.services.outage_service import OutageService

router = APIRouter(prefix="/outages", tags=["outages"])

Service = Annotated[OutageService, Depends(get_outage_service)]


def parse_bbox(
    bbox: Annotated[
        str | None,
        Query(
            description=(
                "Visible map area as minLng,minLat,maxLng,maxLat. Can also return outages "
                "just outside it. Omit for everywhere."
            ),
            examples=["-0.2,51.45,0.0,51.56"],
        ),
    ] = None,
) -> BoundingBox | None:
    if bbox is None:
        return None
    try:
        min_lng, min_lat, max_lng, max_lat = (float(part) for part in bbox.split(","))
        box = BoundingBox(min_lng=min_lng, min_lat=min_lat, max_lng=max_lng, max_lat=max_lat)
    except (ValueError, ValidationError):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "bbox must be four numbers: minLng,minLat,maxLng,maxLat",
        ) from None
    if box.min_lng > box.max_lng or box.min_lat > box.max_lat:
        # BACKEND (later): boxes crossing the antimeridian (min_lng > max_lng).
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bbox min must not exceed max")
    return box


@router.get("", response_model=list[Outage])
async def list_outages(
    service: Service,
    bbox: Annotated[BoundingBox | None, Depends(parse_bbox)],
) -> Response:
    # Already JSON. Returning a Response skips FastAPI's own conversion, so
    # response_model above is only for the docs.
    return Response(await service.list_outages(bbox), media_type="application/json")


@router.post(
    "/{outage_id}/confirmations",
    response_model=Outage,
    status_code=status.HTTP_201_CREATED,
    summary="I'm affected too",
    dependencies=[Depends(limit_submissions)],
)
async def confirm_outage(
    outage_id: UUID, confirmation: ConfirmationIn, service: Service
) -> Outage:
    """Adds a report to an existing ongoing outage and returns the updated outage."""
    return await service.confirm_outage(outage_id, confirmation)
