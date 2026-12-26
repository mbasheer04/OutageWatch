"""App entry point: builds the FastAPI app that Uvicorn serves."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api import outages, reports
from app.api.deps import Session
from app.config import CORS_ORIGINS
from app.db.session import engine
from app.errors import DomainError
from app.redis_client import redis_client

# Show our own info messages (e.g. cache hit rates), but only warnings from libraries.
logging.basicConfig(format="%(levelname)s:     %(message)s")
logging.getLogger("app").setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    # Close pooled connections on shutdown.
    await redis_client.aclose()
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="OutageWatch API", version="0.1.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(DomainError)
    async def handle_domain_error(_: Request, exc: DomainError) -> JSONResponse:
        # Same {"detail": ...} shape FastAPI uses for its own errors.
        return JSONResponse(
            status_code=exc.status_code, content={"detail": exc.message}, headers=exc.headers
        )

    @app.get("/health/live", tags=["health"])
    async def live() -> dict[str, str]:
        # For the load balancer. Leaves out the database on purpose: if that goes
        # down, every server would be taken out of use, and cached areas with them.
        return {"status": "ok"}

    @app.get("/health", tags=["health"])
    async def health(session: Session) -> dict[str, str]:
        try:
            await session.execute(text("SELECT 1"))
        except (SQLAlchemyError, OSError):
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, "Database unavailable"
            ) from None
        # The API still works without Redis, so report it without failing.
        try:
            await redis_client.ping()
            redis = "ok"
        except (RedisError, OSError):
            redis = "unavailable"
        return {"status": "ok", "redis": redis}

    app.include_router(outages.router)
    app.include_router(reports.router)
    return app


app = create_app()
