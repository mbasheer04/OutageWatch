"""Database connection: one engine (connection pool) per process, one session per request."""

from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings

# Creating the engine doesn't connect; the first query does.
# pool_pre_ping replaces connections that died, e.g. after a database restart.
engine = create_async_engine(get_settings().database_url, pool_pre_ping=True)

# expire_on_commit=False keeps objects readable after commit. Otherwise SQLAlchemy
# would try to reload them implicitly, which async sessions don't allow.
SessionFactory = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency. Closing the session rolls back anything uncommitted."""
    async with SessionFactory() as session:
        yield session
