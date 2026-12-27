"""Runs a load test against a fresh copy of the system and reports what it found.

    python run.py baseline --version v1
    python run.py ramp --version v1 --outages 100000 --no-cache
    python run.py spike --version v1 --crowd 500

Run it with the backend's virtual environment, with Docker running.
"""

import argparse
import json
import os
import subprocess
import sys
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import seed

HERE = Path(__file__).resolve().parent
RESULTS = HERE / "results"
RAW_RESULT = RESULTS / ".raw.json"
PROJECT = "outagewatch-loadtest"

# CPU limits in docker-compose.yml, to show usage as a share of what's allowed.
CPU_LIMITS = {"lb": 1, "api1": 1, "api2": 1, "db": 2, "redis": 1, "k6": 3}

# These must match scenario.js.
WARMUP_S = 10
GAP_S = 5
MAX_P95_MS = 200
MAX_FAILED = 0.01
MAX_DROPPED = 0.01

RAMP = [2, 5, 10, 25, 50, 75, 100, 150, 200, 400]
TESTS = {
    "baseline": {"rates": [2], "seconds": 120, "write_share": 0},
    "ramp": {"rates": RAMP, "seconds": 30, "write_share": 0},
    "mixed": {"rates": RAMP, "seconds": 30, "write_share": 0.05},
}

# The spike test: normal traffic throughout, and a crowd that arrives part-way.
SPIKE = {
    "NORMAL_RATE": 10,
    "CROWD_AT_SECONDS": 20,
    "ARRIVE_WITHIN_SECONDS": 5,
    "SPIKE_SECONDS": 90,
    "WINDOW_SECONDS": 5,
}


def compose(*args: str, env: dict[str, str] | None = None, check: bool = True, **kwargs: Any):
    return subprocess.run(
        ["docker", "compose", *args], cwd=HERE, env={**os.environ, **(env or {})}, check=check, **kwargs
    )


def start_environment(outages: int, cache: bool = True) -> None:
    """Recreates every container and loads new data, so runs don't affect each other."""
    print("Starting a fresh environment...")
    try:
        compose(
            "up", "-d", "--build", "--force-recreate", "--remove-orphans", "--wait",
            env={"OUTAGE_CACHE_ENABLED": str(cache).lower()},
        )
        seed.fill(outages)
        compose("exec", "-T", "redis", "redis-cli", "CONFIG", "RESETSTAT", stdout=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        # Show why now, because the containers are about to be removed.
        compose("logs", "--tail", "30", check=False)
        sys.exit("The environment didn't start. Is Docker running?")


@contextmanager
def environment(outages: int, cache: bool = True) -> Iterator[None]:
    """Runs the environment for one test, then removes it, even if the test fails."""
    try:
        start_environment(outages, cache)
        yield
    finally:
        print("\nRemoving the test containers, their data and images...")
        # "local" means only images built here. Downloaded ones, like Postgres, are kept:
        # the app uses most of them too, and the rest would be downloaded every time.
        compose("down", "--volumes", "--remove-orphans", "--rmi", "local", check=False)


def save_result(name: str, result: dict) -> None:
    RESULTS.mkdir(exist_ok=True)
    path = RESULTS / f"{name}-{datetime.now(UTC):%Y%m%d-%H%M%S}.json"
    path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Saved to {path.relative_to(HERE)}")


class CpuMonitor(threading.Thread):
    """Records each container's CPU use every couple of seconds."""

    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.samples: list[tuple[float, dict[str, float]]] = []
        self._stopping = threading.Event()

    def run(self) -> None:
        while not self._stopping.is_set():
            # Takes a second or two, which also sets how often we sample.
            output = subprocess.run(
                ["docker", "stats", "--no-stream", "--format", "{{json .}}"],
                capture_output=True,
                text=True,
            ).stdout
            usage: dict[str, float] = {}
            for line in output.splitlines():
                container = json.loads(line)
                name = container["Name"]
                if not name.startswith(f"{PROJECT}-"):
                    continue
                service = name.removeprefix(f"{PROJECT}-").split("-")[0]
                try:
                    percent = float(container["CPUPerc"].rstrip("%"))
                except ValueError:  # "--" while a container starts or stops
                    continue
                if service in CPU_LIMITS:
                    usage[service] = percent / CPU_LIMITS[service]
            self.samples.append((time.time(), usage))
            self._stopping.wait(0.5)

    def stop(self) -> None:
        self._stopping.set()
        self.join()

    def average(self, start: float, end: float) -> dict[str, float]:
        """Average use of each service between two times, as a % of its limit."""
        during = [usage for at, usage in self.samples if start <= at <= end]
        averages = {}
        for service in CPU_LIMITS:
            values = [usage[service] for usage in during if service in usage]
            if values:
                averages[service] = round(sum(values) / len(values))
        return averages


def cache_hit_rate() -> float | None:
    """Share of Redis lookups that found something, since the counters were reset."""
    output = compose(
        "exec", "-T", "redis", "redis-cli", "INFO", "stats", capture_output=True, text=True
    ).stdout
    stats = dict(line.split(":", 1) for line in output.splitlines() if ":" in line)
    hits, misses = int(stats["keyspace_hits"]), int(stats["keyspace_misses"])
    return hits / (hits + misses) if hits + misses else None


def run_k6(settings: dict[str, object]) -> tuple[dict, CpuMonitor]:
    """Runs scenario.js, and returns k6's raw results and the CPU readings."""
    RAW_RESULT.unlink(missing_ok=True)
    options = [arg for key, value in settings.items() for arg in ("-e", f"{key}={value}")]
    cpu = CpuMonitor()
    cpu.start()
    try:
        k6 = compose("run", "--rm", *options, "k6", check=False)
    finally:
        cpu.stop()
    # 99 means a target was missed, which is a result rather than an error.
    if k6.returncode not in (0, 99) or not RAW_RESULT.exists():
        sys.exit(f"k6 failed (exit code {k6.returncode}).")
    raw = json.loads(RAW_RESULT.read_text("utf-8"))
    RAW_RESULT.unlink()
    return raw, cpu


def read_steps(raw: dict, rates: list[int], seconds: int, cpu: CpuMonitor) -> list[dict]:
    """One summary per load level that actually ran."""
    metrics = raw["metrics"]
    started_at = raw["setup_data"]["startedAt"] / 1000

    def values(metric: str, step: str, kind: str = "") -> dict[str, float]:
        tags = f"scenario:{step}" + (f",kind:{kind}" if kind else "")
        return metrics.get(f"{metric}{{{tags}}}", {}).get("values", {})

    steps = []
    for i, rate in enumerate(rates):
        name = f"rate_{rate}"
        done = values("iterations", name).get("count", 0)
        dropped = values("dropped_iterations", name).get("count", 0)
        if done + dropped == 0:
            break  # The test gave up before this step.
        start = started_at + WARMUP_S + GAP_S + i * (seconds + GAP_S)
        reads = values("http_req_duration", name, "read")
        writes = values("http_req_duration", name, "write")
        failed = values("http_req_failed", name).get("rate", 0)
        size = values("response_kb", name)
        dropped_share = dropped / (done + dropped)
        steps.append(
            {
                "rate": rate,
                "requests": values("http_reqs", name).get("count", 0),
                "read_ms": {key: round(reads.get(key, 0), 1) for key in ("med", "p(95)", "p(99)")},
                "write_ms": {key: round(writes.get(key, 0), 1) for key in ("med", "p(95)", "p(99)")},
                "failed": round(failed, 4),
                "dropped": round(dropped_share, 4),
                "response_kb": {key: round(size.get(key, 0), 1) for key in ("med", "p(95)")},
                # Skip the first seconds: each reading covers a little time before it.
                "cpu_percent": cpu.average(start + 3, start + seconds),
                "passed": reads.get("p(95)", 0) < MAX_P95_MS
                and writes.get("p(95)", 0) < MAX_P95_MS
                and failed < MAX_FAILED
                and dropped_share < MAX_DROPPED,
            }
        )
    return steps


def capacity(steps: list[dict]) -> int:
    """The highest load that passed, with every lower one passing too."""
    best = 0
    for step in steps:
        if not step["passed"]:
            break
        best = step["rate"]
    return best


def print_report(result: dict) -> None:
    steps = result["steps"]
    print(f"\n{result['test']} | {result['version']} | {result['outages']:,} outages | "
          f"cache {'on' if result['cache'] else 'off'}\n")
    header = ("Actions/s", "Read p50", "p95", "p99", "Write p95", "Failed", "Dropped",
              "KB p50", "LB", "API 1", "API 2", "DB", "Redis", "Result")
    rows = [header]
    for step in steps:
        cpu = step["cpu_percent"]
        read = step["read_ms"]
        rows.append((
            str(step["rate"]),
            *(f"{read[key]:.0f} ms" for key in ("med", "p(95)", "p(99)")),
            f"{step['write_ms']['p(95)']:.0f} ms" if result["write_share"] else "-",
            f"{step['failed']:.1%}",
            f"{step['dropped']:.1%}",
            f"{step['response_kb']['med']:.0f}",
            *(f"{cpu[name]}%" if name in cpu else "-" for name in ("lb", "api1", "api2", "db", "redis")),
            "pass" if step["passed"] else "FAIL",
        ))
    widths = [max(len(row[i]) for row in rows) for i in range(len(header))]
    for row in rows:
        print("  ".join(cell.rjust(width) for cell, width in zip(row, widths, strict=True)))
    print("\nLB (load balancer), API 1, API 2, DB and Redis are CPU use, as a share of each container's limit.")

    if result["cache"] and result["redis_hit_rate"] is not None:
        print(f"Redis hit rate: {result['redis_hit_rate']:.0%}")
    if len(steps) > 1:
        best = result["capacity"]
        if all(step["passed"] for step in steps):
            print(f"Capacity: at least {best} actions/s. Nothing failed, so test higher.")
        else:
            print(f"Capacity: {best} actions/s")
    if any(step["cpu_percent"].get("k6", 0) > 85 for step in steps):
        print("WARNING: k6 was short of CPU, so the slowest steps may be k6's fault.")


def read_spike(raw: dict, cpu: CpuMonitor) -> dict:
    """What the crowd and everyone else saw, and how long recovery took."""
    metrics = raw["metrics"]
    crowd_at, length = SPIKE["CROWD_AT_SECONDS"], SPIKE["WINDOW_SECONDS"]
    start = raw["setup_data"]["startedAt"] / 1000 + WARMUP_S + GAP_S

    def values(metric: str, group: str) -> dict[str, float]:
        return metrics.get(f"{metric}{{{group}}}", {}).get("values", {})

    def summary(group: str) -> dict:
        times = values("http_req_duration", group)
        failed = values("http_req_failed", group).get("rate", 0)
        return {
            "requests": values("http_reqs", group).get("count", 0),
            "read_ms": {key: round(times.get(key, 0), 1) for key in ("med", "p(95)", "p(99)")},
            "failed": round(failed, 4),
            "passed": times.get("p(95)", 0) < MAX_P95_MS and failed < MAX_FAILED,
        }

    windows = []
    for i in range(SPIKE["SPIKE_SECONDS"] // length):
        at = i * length
        usage = cpu.average(start + at, start + at + length)
        windows.append({"at": at - crowd_at, **summary(f"window:{i}"), "cpu_percent": usage})

    # Recovered once every later window is within the targets too.
    slow = [w["at"] + length for w in windows if w["at"] >= 0 and not w["passed"]]
    recovered_after = max(slow, default=0)
    done = values("iterations", "scenario:normal").get("count", 0)
    dropped = values("dropped_iterations", "scenario:normal").get("count", 0)
    return {
        "crowd": summary("scenario:crowd"),
        "normal": {
            **summary("scenario:normal"),
            "dropped": round(dropped / (done + dropped), 4) if done + dropped else 0,
        },
        "recovered_after_s": recovered_after if windows[-1]["passed"] else None,
        "windows": windows,
    }


def print_spike(result: dict) -> None:
    print(f"\nspike | {result['version']} | {result['crowd_size']:,} people arriving within "
          f"{SPIKE['ARRIVE_WITHIN_SECONDS']} s | {result['outages']:,} outages | "
          f"cache {'on' if result['cache'] else 'off'}\n")
    rows = [("Time", "Requests", "p50", "p95", "Failed", "LB", "API 1", "API 2", "DB", "Redis", "Result")]
    for window in result["windows"]:
        cpu, read = window["cpu_percent"], window["read_ms"]
        rows.append((
            f"{window['at']:+d} s",
            f"{window['requests']:.0f}",
            f"{read['med']:.0f} ms",
            f"{read['p(95)']:.0f} ms",
            f"{window['failed']:.1%}",
            *(f"{cpu[name]}%" if name in cpu else "-" for name in ("lb", "api1", "api2", "db", "redis")),
            "pass" if window["passed"] else "FAIL",
        ))
    widths = [max(len(row[i]) for row in rows) for i in range(len(rows[0]))]
    for row in rows:
        print("  ".join(cell.rjust(width) for cell, width in zip(row, widths, strict=True)))
    print("\nThe crowd starts arriving at +0 s.")

    for name, label in (("crowd", "The crowd"), ("normal", "Everyone else")):
        group = result[name]
        print(f"{label}: p95 {group['read_ms']['p(95)']:.0f} ms, {group['failed']:.1%} failed")
    if result["normal"]["dropped"]:
        print(f"{result['normal']['dropped']:.1%} of normal traffic was never sent, "
              "because too many requests were already waiting.")
    recovered = result["recovered_after_s"]
    if recovered is None:
        print("Recovery: still missing the targets when the test ended")
    elif recovered == 0:
        print("Recovery: not needed, it stayed within the targets")
    else:
        print(f"Recovery: back within the targets {recovered} s after the crowd arrived")
    if any(not w["passed"] for w in result["windows"] if w["at"] < 0):
        print("WARNING: it missed the targets before the crowd arrived, so don't trust this run.")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run a load test.")
    parser.add_argument("test", choices=[*TESTS, "spike"])
    parser.add_argument("--version", required=True, help="label for the results, e.g. v1")
    parser.add_argument("--outages", type=seed.positive, default=10_000)
    parser.add_argument("--no-cache", action="store_true", help="turn off the Redis read cache")
    parser.add_argument(
        "--crowd", type=seed.positive, default=200, help="spike only: how many people arrive"
    )
    return parser.parse_args()


def run_test(args: argparse.Namespace) -> None:
    """Runs the chosen test, then prints and saves the results."""
    cache = not args.no_cache
    name = f"{args.version}-{args.test}-{args.outages}-{'cache' if cache else 'nocache'}"

    result = {
        "test": args.test,
        "version": args.version,
        "ran_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "outages": args.outages,
        "cache": cache,
    }

    if args.test == "spike":
        raw, cpu = run_k6({"CROWD": args.crowd, "STEP_SECONDS": 0, "WRITE_SHARE": 0, **SPIKE})
        result |= {
            "crowd_size": args.crowd,
            "redis_hit_rate": cache_hit_rate(),
            **read_spike(raw, cpu),
        }
        print_spike(result)
        save_result(f"{name}-crowd{args.crowd}", result)
        return

    test = TESTS[args.test]
    raw, cpu = run_k6({
        "RATES": ",".join(map(str, test["rates"])),
        "STEP_SECONDS": test["seconds"],
        "WRITE_SHARE": test["write_share"],
    })
    steps = read_steps(raw, test["rates"], test["seconds"], cpu)
    result |= {
        "write_share": test["write_share"],
        "step_seconds": test["seconds"],
        "capacity": capacity(steps),
        "redis_hit_rate": cache_hit_rate(),
        "steps": steps,
    }
    print_report(result)
    save_result(name, result)


def main() -> None:
    args = parse_args()
    with environment(args.outages, cache=not args.no_cache):
        run_test(args)


if __name__ == "__main__":
    main()
