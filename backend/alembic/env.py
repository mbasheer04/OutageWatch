"""Runs migrations against the database configured in app.config."""

import asyncio
from logging.config import fileConfig

from sqlalchemy import Connection
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from alembic import context
from app.config import get_settings
from app.db.models import Base

if context.config.config_file_name is not None:
    fileConfig(context.config.config_file_name)


def include_object(obj, name, type_, reflected, compare_to) -> bool:
    # PostGIS owns this table; stop autogenerate from trying to drop it.
    return not (type_ == "table" and name == "spatial_ref_sys")


def run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    engine = create_async_engine(get_settings().database_url, poolclass=NullPool)
    async with engine.connect() as connection:
        await connection.run_sync(run_migrations)
    await engine.dispose()


if context.is_offline_mode():
    raise SystemExit("Offline mode (--sql) isn't set up; run against a database.")

asyncio.run(run_online())
