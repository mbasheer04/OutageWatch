"""Breaks one part of the system while it's in use, then brings it back.

    python chaos.py api --version v1
    python chaos.py db --version v1 --freeze

Shows what stops working, how long it takes to recover, and whether any
reports the API said it had saved were lost.

Run it with the backend's virtual environment, with Docker running.
"""

import argparse
import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from random import Random
from typing import Any

import asyncpg
import httpx

import run
import seed

API_URL = "http://127.0.0.1:8100"
OUTAGES = 1_000

BEFORE_S = 15
AFTER_S = 40
# Light traffic: this is about surviving a failure, not about load.
CHECKS_PER_S = 4
TIMEOUT_S = 5

# Which container to break. For the API, that's one of the two servers.
CONTAINERS = {"api": "api1", "redis": "redis", "db": "db"}

# Three things users do, each depending on different parts of the system.
CACHED_MAP = "Busy map area"
NEW_MAP = "New map area"
REPORT = "Send a report"

rng = Random()


@dataclass
class Check:
    kind: str
    started: float
    ended: float
    ok: bool


def percentile_95(values: list[float]) -> float:
    ordered = sorted(values)
    return ordered[min(int(len(ordered) * 0.95), len(ordered) - 1)]


# ---------- The checks ----------


def small_box(lat: float, lng: float) -> dict[str, str]:
    return {"bbox": f"{lng - 0.03},{lat - 0.02},{lng + 0.03},{lat + 0.02}"}


async def view_cached_map(client: httpx.AsyncClient) -> httpx.Response:
    """Always the same place, so it's normally answered from Redis."""
    return await client.get("/outages", params=small_box(52.4862, -1.8904))


async def view_new_map(client: httpx.AsyncClient) -> httpx.Response:
    """A different place each time, so it nearly always needs Postgres."""
    return await client.get("/outages", params=small_box(rng.uniform(50, 57), rng.uniform(-5, 1)))


async def send_report(client: httpx.AsyncClient) -> httpx.Response:
    # A new address each time, so the rate limit doesn't get in the way. Kept away
    # from the busy map area, because a report there would clear its cache.
    address = ".".join(str(rng.randint(1, 254)) for _ in range(4))
    body = {
        "lat": rng.uniform(51.4, 51.6),
        "lng": rng.uniform(-0.3, 0.1),
        "locationMethod": "map",
        "note": "Failure test",
    }
    return await client.post("/reports", json=body, headers={"X-Forwarded-For": address})


CHECKS: dict[str, Callable[[httpx.AsyncClient], Awaitable[httpx.Response]]] = {
    CACHED_MAP: view_cached_map,
    NEW_MAP: view_new_map,
    REPORT: send_report,
}


class Traffic:
    """Sends every check at a steady rate, whether or not earlier ones have finished."""

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client
        self.checks: list[Check] = []
        self.saved_ids: list[str] = []

    async def _send(self, kind: str) -> None:
        started = time.monotonic()
        try:
            response = await CHECKS[kind](self._client)
            ok = response.is_success
            if ok and kind == REPORT:
                self.saved_ids.append(response.json()["id"])
        except httpx.HTTPError:
            ok = False
        self.checks.append(Check(kind, started, time.monotonic(), ok))

    async def run_until(self, stop: asyncio.Event) -> None:
        start = time.monotonic()
        sent = 0
        async with asyncio.TaskGroup() as tasks:
            while not stop.is_set():
                for kind in CHECKS:
                    tasks.create_task(self._send(kind))
                sent += 1
                # Work from the start time, so small delays don't add up.
                await asyncio.sleep(max(start + sent / CHECKS_PER_S - time.monotonic(), 0))


# ---------- Making sense of it ----------


def summarise(checks: list[Check], broken_at: float, restoring_at: float) -> dict[str, dict]:
    """Per check: success rate and speed in each phase, and time to recover."""
    result = {}
    for kind in CHECKS:
        mine = sorted((c for c in checks if c.kind == kind), key=lambda c: c.started)
        phases = {
            "before": [c for c in mine if c.ended < broken_at],
            # Includes requests that were under way when it broke.
            "broken": [c for c in mine if c.ended >= broken_at and c.started < restoring_at],
            "after": [c for c in mine if c.started >= restoring_at],
        }
        summary: dict[str, Any] = {}
        for phase, during in phases.items():
            worked = [(c.ended - c.started) * 1000 for c in during if c.ok]
            summary[phase] = {
                "success": round(len(worked) / len(during), 3) if during else None,
                "p95_ms": round(percentile_95(worked), 1) if worked else None,
            }

        after = phases["after"]
        failed = [i for i, c in enumerate(after) if not c.ok]
        if not failed:
            summary["recovery_s"] = 0
        elif failed[-1] == len(after) - 1:
            summary["recovery_s"] = None  # Still failing at the end.
        else:
            summary["recovery_s"] = round(after[failed[-1] + 1].started - restoring_at, 1)
        result[kind] = summary
    return result


async def check_saved_reports(saved_ids: list[str]) -> dict[str, int]:
    """Compares what the API said it saved with what's in the database."""
    connection = await asyncpg.connect(**seed.DATABASE, timeout=10)
    try:
        kept = await connection.fetchval(
            "SELECT count(*) FROM outages WHERE id = ANY($1::uuid[])", saved_ids
        )
        # Generated outages are labelled "<city> Area", so these are all ours.
        stored = await connection.fetchval(
            "SELECT count(*) FROM outages WHERE area_label LIKE 'Reported Location%'"
        )
    finally:
        await connection.close()
    return {
        "confirmed": len(saved_ids),
        "lost": len(saved_ids) - kept,
        # The user saw an error, so they may send it again and create a duplicate.
        "saved_but_reported_failed": stored - kept,
    }


def print_report(result: dict) -> None:
    how = "frozen" if result["frozen"] else "killed"
    print(f"\n{result['target']} {how} for {result['down_s']:.0f} s | {result['version']}\n")
    print(f"{'':16}{'Before':>17}{'While broken':>17}{'After':>17}{'Recovered in':>15}")
    for kind, summary in result["checks"].items():
        cells = []
        for phase in ("before", "broken", "after"):
            success, p95 = summary[phase]["success"], summary[phase]["p95_ms"]
            text = "-" if success is None else f"{success:.0%}"
            cells.append(text + (f" ({p95:.0f} ms)" if p95 is not None else ""))
        recovery = summary["recovery_s"]
        cells.append("never" if recovery is None else f"{recovery} s")
        print(f"{kind:16}{cells[0]:>17}{cells[1]:>17}{cells[2]:>17}{cells[3]:>15}")
    print("\nEach cell is the share of requests that worked, and their p95 time.")

    reports = result["reports"]
    if reports is None:
        print("Couldn't check the saved reports: the database didn't come back.")
        return
    print(f"Reports the API confirmed: {reports['confirmed']}. Lost: {reports['lost']}.")
    if reports["saved_but_reported_failed"]:
        print(f"Saved, but the user saw an error: {reports['saved_but_reported_failed']}.")


async def break_and_restore(target: str, freeze: bool, down_s: float) -> tuple[Traffic, float, float]:
    """Runs traffic throughout. Returns it, with the times things broke and began to return."""
    break_command = "pause" if freeze else "kill"
    # --no-deps brings back only this container, without running migrations again.
    container = CONTAINERS[target]
    restore_command = ["unpause"] if freeze else ["up", "-d", "--no-deps", "--no-recreate"]
    broken = False
    limits = httpx.Limits(max_connections=None)
    async with httpx.AsyncClient(base_url=API_URL, timeout=TIMEOUT_S, limits=limits) as client:
        traffic = Traffic(client)
        stop = asyncio.Event()
        running = asyncio.create_task(traffic.run_until(stop))
        try:
            print(f"Normal traffic for {BEFORE_S} s...")
            await asyncio.sleep(BEFORE_S)

            print(f"{'Freezing' if freeze else 'Killing'} {container} for {down_s:.0f} s...")
            broken_at = time.monotonic()
            broken = True
            await asyncio.to_thread(run.compose, break_command, container)
            await asyncio.sleep(down_s)

            print(f"Bringing {container} back, then watching for {AFTER_S} s...")
            restoring_at = time.monotonic()
            await asyncio.to_thread(run.compose, *restore_command, container)
            broken = False
            await asyncio.sleep(AFTER_S)
        finally:
            stop.set()
            if broken:
                run.compose(*restore_command, container, check=False)
            await running
    return traffic, broken_at, restoring_at


async def test_failure(target: str, version: str, freeze: bool, down_s: float) -> dict:
    traffic, broken_at, restoring_at = await break_and_restore(target, freeze, down_s)
    try:
        reports = await check_saved_reports(traffic.saved_ids)
    except (OSError, TimeoutError, asyncpg.PostgresError):
        reports = None
    return {
        "test": "failure",
        "target": target,
        "frozen": freeze,
        "down_s": down_s,
        "version": version,
        "ran_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "checks": summarise(traffic.checks, broken_at, restoring_at),
        "reports": reports,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Break part of the system while it's in use.")
    parser.add_argument("target", choices=CONTAINERS)
    parser.add_argument("--version", required=True, help="label for the results, e.g. v1")
    parser.add_argument(
        "--freeze", action="store_true", help="make it hang instead of crash, which can be worse"
    )
    parser.add_argument("--down", type=seed.positive, default=20, help="seconds to leave it broken")
    args = parser.parse_args()

    with run.environment(OUTAGES):
        result = asyncio.run(test_failure(args.target, args.version, args.freeze, args.down))
    print_report(result)
    run.save_result(
        f"{args.version}-failure-{args.target}-{'frozen' if args.freeze else 'killed'}", result
    )


if __name__ == "__main__":
    main()
