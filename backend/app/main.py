"""App entry point: builds the FastAPI app that Uvicorn serves."""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import outages, reports
from app.config import CORS_ORIGINS
from app.errors import DomainError


def create_app() -> FastAPI:
    app = FastAPI(title="OutageWatch API", version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(DomainError)
    async def handle_domain_error(_: Request, exc: DomainError) -> JSONResponse:
        # Same {"detail": ...} shape FastAPI uses for its own errors.
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    @app.get("/health", tags=["health"])
    async def health() -> dict[str, str]:
        # Step 3+: also ping Postgres and Redis.
        return {"status": "ok"}

    app.include_router(outages.router)
    app.include_router(reports.router)
    return app


app = create_app()
