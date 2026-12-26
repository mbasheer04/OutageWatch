"""Fetches official outages every few minutes, for as long as it runs.

Separate from the API servers, so there's one copy however many of those there are,
and a slow or broken feed can't affect anyone using the app.
"""

import asyncio
import logging
from datetime import UTC, datetime

import httpx

from app.db.session import SessionFactory
from app.importer.ukpn import FEED_URL, parse_feed
from app.repositories.official_outage_repository import OfficialOutageRepository

logger = logging.getLogger("app.importer")

# The feed allows 10,000 requests a day without a key. This uses 288.
FETCH_EVERY_S = 5 * 60
TIMEOUT_S = 30


async def import_once(client: httpx.AsyncClient) -> None:
    response = await client.get(FEED_URL)
    response.raise_for_status()
    outages = parse_feed(response.json())
    if not outages:
        # Much more likely to be a fault in the feed than no power cuts anywhere.
        logger.warning("The feed had nothing usable, so leaving the database as it is")
        return
    # All or nothing: if anything fails, the last good data stays.
    async with SessionFactory.begin() as session:
        await OfficialOutageRepository(session).save_all(outages, datetime.now(UTC))


async def main() -> None:
    async with httpx.AsyncClient(timeout=TIMEOUT_S) as client:
        while True:
            try:
                await import_once(client)
            except Exception:
                # Whatever went wrong, the next try may work.
                logger.exception("Import failed. Trying again in %d s", FETCH_EVERY_S)
            await asyncio.sleep(FETCH_EVERY_S)


if __name__ == "__main__":
    logging.basicConfig(format="%(levelname)s:     %(message)s")
    logging.getLogger("app").setLevel(logging.INFO)
    asyncio.run(main())
