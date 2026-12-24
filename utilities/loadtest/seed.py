"""Fills the load-test database with generated outages, replacing what's there.

    python seed.py 10000

Outages cluster around UK cities, bigger cities getting more. The same count
always gives the same places and ids, so runs can be compared.

Run it with the backend's virtual environment. It can only reach the load-test
database (port 5434), never the development one.
"""

import argparse
import asyncio
import json
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from math import cos, radians
from pathlib import Path
from random import Random
from typing import Any
from uuid import UUID

import asyncpg

HERE = Path(__file__).resolve().parent

# Fixed on purpose: this script deletes everything in the database it connects to.
# The values match docker-compose.yml in this folder.
DATABASE = {
    "host": "127.0.0.1",
    "port": 5434,
    "user": "loadtest",
    "password": "loadtest",
    "database": "loadtest",
}

# Rough guesses at a realistic mix.
ONGOING_SHARE = 0.2
OFFICIAL_SHARE = 0.3
HISTORY_DAYS = 30
AVERAGE_EXTRA_REPORTS = 2
REPORT_SPREAD_KM = 0.01

KM_PER_DEGREE = 111.2

OUTAGE_COLUMNS = [
    "id",
    "lat",
    "lng",
    "source",
    "status",
    "area_label",
    "started_at",
    "last_updated_at",
    "estimated_restore_at",
    "restored_at",
    "report_count",
]
REPORT_COLUMNS = ["id", "outage_id", "lat", "lng", "location_method", "note", "created_at"]


def scatter(rng: Random, lat: float, lng: float, spread_km: float) -> tuple[float, float]:
    """A point near (lat, lng). Most land close by, with fewer further out."""
    return (
        lat + rng.gauss(0, spread_km) / KM_PER_DEGREE,
        lng + rng.gauss(0, spread_km) / (KM_PER_DEGREE * cos(radians(lat))),
    )


def random_id(rng: Random) -> UUID:
    return UUID(int=rng.getrandbits(128), version=4)


def generate(count: int, now: datetime) -> tuple[list[tuple], list[tuple]]:
    """Rows for the outages and reports tables, in the column order above."""
    rng = Random(count)
    cities: list[dict[str, Any]] = json.loads((HERE / "cities.json").read_text("utf-8"))
    weights = [city["weight"] for city in cities]
    outages: list[tuple] = []
    reports: list[tuple] = []

    for city in rng.choices(cities, weights, k=count):
        outage_id = random_id(rng)
        lat, lng = scatter(rng, city["lat"], city["lng"], city["spreadKm"])
        official = rng.random() < OFFICIAL_SHARE
        ongoing = rng.random() < ONGOING_SHARE
        duration = timedelta(hours=rng.uniform(0.5, 12))

        if ongoing:
            # Started recently enough that it could still be going on.
            started = now - duration
            restored = None
            updated = now - duration * rng.random()
        else:
            started = now - duration - timedelta(days=rng.uniform(0, HISTORY_DAYS))
            restored = started + duration
            updated = restored

        # A community outage always has the report that created it.
        report_count = int(rng.expovariate(1 / AVERAGE_EXTRA_REPORTS)) + (0 if official else 1)
        outages.append(
            (
                outage_id,
                lat,
                lng,
                "official" if official else "community",
                "ongoing" if ongoing else "restored",
                f"{city['name']} Area",
                started,
                updated,
                now + timedelta(hours=rng.uniform(1, 8)) if ongoing and official else None,
                restored,
                report_count,
            )
        )
        for _ in range(report_count):
            report_lat, report_lng = scatter(rng, lat, lng, REPORT_SPREAD_KM)
            reports.append(
                (
                    random_id(rng),
                    outage_id,
                    report_lat,
                    report_lng,
                    rng.choice(["map", "device"]),
                    None,
                    started + (updated - started) * rng.random(),
                )
            )
    return outages, reports


async def replace_data(outages: list[tuple], reports: list[tuple]) -> None:
    connection = await asyncpg.connect(**DATABASE)
    try:
        async with connection.transaction():
            await connection.execute("TRUNCATE outages, reports")
            await connection.copy_records_to_table(
                "outages", records=outages, columns=OUTAGE_COLUMNS
            )
            await connection.copy_records_to_table(
                "reports", records=reports, columns=REPORT_COLUMNS
            )
        # Tell Postgres how the data looks now, or it may plan queries badly.
        await connection.execute("VACUUM ANALYZE outages")
        await connection.execute("VACUUM ANALYZE reports")
    finally:
        await connection.close()


def clear_redis() -> None:
    """Drops cached tiles and rate limits left over from the previous data."""
    compose_file = str(HERE / "docker-compose.yml")
    subprocess.run(
        ["docker", "compose", "-f", compose_file, "exec", "-T", "redis", "redis-cli", "FLUSHALL"],
        check=True,
        stdout=subprocess.DEVNULL,
    )


def positive(value: str) -> int:
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("must be at least 1")
    return number


def fill(count: int) -> None:
    """Replaces the load-test data, or exits with a message if it can't."""
    print(f"Generating {count:,} outages...")
    outages, reports = generate(count, datetime.now(UTC))
    try:
        asyncio.run(replace_data(outages, reports))
        clear_redis()
    except (OSError, asyncpg.CannotConnectNowError, asyncpg.UndefinedTableError) as error:
        sys.exit(f"The load-test environment isn't ready. Start it first (see README.md).\n{error}")
    except subprocess.CalledProcessError:
        sys.exit("The data was loaded, but Redis couldn't be cleared. Wait a minute before testing.")
    print(f"Done: {len(outages):,} outages and {len(reports):,} reports.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fill the load-test database.")
    parser.add_argument("count", type=positive, help="how many outages, e.g. 1000, 10000, 100000")
    fill(parser.parse_args().count)


if __name__ == "__main__":
    main()
