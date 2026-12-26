"""App-wide settings: fixed business rules, plus values from the environment."""

from datetime import timedelta
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

# These two must match the frontend's reporting/config.ts.
# How close someone must be to an outage to confirm it.
SAME_SPOT_RADIUS_M = 25
MAX_NOTE_LENGTH = 280

# How long an outage stays on the map after it's restored. Without a limit, map
# responses would keep growing forever.
SHOW_RESTORED_FOR = timedelta(hours=24)

# Nothing tells us when a community outage is over, so take it off the map this long
# after its last report. The frontend shows it as "possibly ongoing" before that
# (outages/displayStatus.ts).
SHOW_UNRESTORED_REPORTS_FOR = timedelta(days=7)

# Reports and confirmations share this limit, counted per IP address.
SUBMISSION_LIMIT = 5
SUBMISSION_WINDOW_S = 10 * 60

# Origins allowed to call the API from a browser (the Vite dev server).
CORS_ORIGINS = ["http://localhost:5173"]

# The same .env that Docker Compose reads, so the password lives in one place.
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Read from environment variables first, then from the repo's .env."""

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    postgres_user: str
    postgres_password: str
    postgres_db: str
    postgres_host: str = "127.0.0.1"
    postgres_port: int = 5433

    redis_host: str = "127.0.0.1"
    redis_port: int = 6379

    # Turned off only by load tests, to measure what the cache is worth.
    outage_cache_enabled: bool = True

    @property
    def database_url(self) -> URL:
        # URL.create escapes special characters in the password.
        return URL.create(
            "postgresql+asyncpg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
