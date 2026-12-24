"""Wires routes to their dependencies (FastAPI's Depends).

This is the one place that picks concrete implementations.
"""

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache.outage_cache import OutageCache
from app.config import SUBMISSION_LIMIT, SUBMISSION_WINDOW_S, get_settings
from app.db.session import get_session
from app.redis_client import redis_client
from app.repositories.sql_outage_repository import SqlOutageRepository
from app.services.outage_service import OutageService
from app.services.rate_limiter import RateLimiter, client_id

Session = Annotated[AsyncSession, Depends(get_session)]

outage_cache = OutageCache(redis_client, enabled=get_settings().outage_cache_enabled)


def get_outage_service(session: Session) -> OutageService:
    # Built per request, because each request gets its own database session.
    return OutageService(SqlOutageRepository(session), outage_cache)


submission_limiter = RateLimiter(
    redis_client, "submissions", limit=SUBMISSION_LIMIT, window_s=SUBMISSION_WINDOW_S
)


async def limit_submissions(request: Request) -> None:
    """Add to a route that reports or confirms. Runs before any database work."""
    # v2: behind a load balancer this is the balancer's address, so everyone
    # would share one limit. Uvicorn's --forwarded-allow-ips must then name the
    # balancer, so that the real address is read from X-Forwarded-For.
    host = request.client.host if request.client else "unknown"
    await submission_limiter.check(client_id(host))
