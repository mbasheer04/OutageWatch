"""Redis connection, shared by the whole process. Only holds data we can afford to lose."""

from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff

from app.config import get_settings

# Creating the client doesn't connect; the first command does.
# Short timeouts and no retries: if Redis is down, find out fast and carry on
# rather than holding up the request. A retry could also count someone twice.
redis_client = Redis(
    host=get_settings().redis_host,
    port=get_settings().redis_port,
    socket_connect_timeout=0.5,
    socket_timeout=0.5,
    retry=Retry(NoBackoff(), 0),
)
