"""Wires routes to their dependencies (FastAPI's Depends).

This is the one place that picks concrete implementations. Step 3 swaps the
in-memory repository for a SQLAlchemy one with a per-request DB session.
"""

from functools import lru_cache

from app.repositories.memory_outage_repository import MemoryOutageRepository
from app.services.outage_service import OutageService


@lru_cache
def get_outage_service() -> OutageService:
    # One shared instance, so the in-memory data lives as long as the process.
    return OutageService(MemoryOutageRepository())
