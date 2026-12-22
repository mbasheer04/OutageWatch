"""Wires routes to their dependencies (FastAPI's Depends).

This is the one place that picks concrete implementations.
"""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_session
from app.repositories.sql_outage_repository import SqlOutageRepository
from app.services.outage_service import OutageService

Session = Annotated[AsyncSession, Depends(get_session)]


def get_outage_service(session: Session) -> OutageService:
    # Built per request, because each request gets its own database session.
    return OutageService(SqlOutageRepository(session))
