# Load Testing

Measures how the system behaves under load, to find what breaks first and to
compare versions (v1, v2...).

What we've learned so far is in [FINDINGS.md](FINDINGS.md).

## Targets

A load level passes if p95 latency is under 200 ms and under 1% of requests fail.
Capacity is the highest load that still passes.

## Running a test

With Docker running, from this folder in PowerShell:

```powershell
$py = '..\..\backend\.venv\Scripts\python.exe'
& $py run.py baseline --version v1
& $py run.py ramp --version v1
& $py run.py mixed --version v1
& $py run.py spike --version v1
```

| Test | What it does | Takes about |
|---|---|---|
| `baseline` | 2 map moves a second for 2 minutes | 2.5 minutes |
| `ramp` | Map moves, from 2 to 400 a second in steps | 6 minutes, less if it fails early |
| `mixed` | Like `ramp`, but 5% of actions report or confirm an outage | 6 minutes, less if it fails early |
| `spike` | 10 map moves a second, then 200 people open the app within 5 seconds | 2 minutes |

Options:

- `--outages 100000`: how much data to test with (default 10,000)
- `--no-cache`: turn off the Redis read cache
- `--crowd 500`: how many people arrive in `spike` (default 200)

Each run starts fresh containers, loads new data, runs k6, prints a table and saves
it in `results/`. A test stops early once p95 passes 1 second, except `spike`, which
keeps going to show how long recovery takes.

## Failure tests

`chaos.py` sends light traffic, breaks one container for 20 seconds, then brings it
back. Each run takes about 2 minutes:

```powershell
& $py chaos.py api --version v1
& $py chaos.py redis --version v1
& $py chaos.py db --version v1
```

`api` breaks one of the two API servers. In v1 there was only one.

It shows how many requests still worked, how long recovery took, and whether any
confirmed reports were lost. Options:

- `--freeze`: make the container hang instead of crash. Nothing refuses the connection,
  so requests wait for a timeout
- `--down 90`: stay broken for longer. Cached map areas expire after 60 seconds, so
  they outlast a short database failure but not a long one

## How it works

- `docker-compose.yml`: a separate copy of the system, with its own data and fixed limits
- `seed.py`: generates outages around the UK cities in `cities.json`. About 20% are
  ongoing and the rest were restored in the last 30 days
- `scenario.js`: the simulated users. They open the app on London, jump to a city and
  pan around, asking for the same areas the real frontend would
- `run.py`: runs all of it, and records CPU use to show the bottleneck
- `chaos.py`: the failure tests

| Service | Address | CPU | Memory |
|---|---|---|---|
| Load balancer | `http://127.0.0.1:8100` | 1 | 128 MB |
| API, two servers | not exposed | 1 each | 512 MB each |
| PostGIS | `127.0.0.1:5434` | 2 | 1 GB |
| Redis | not exposed | 1 | 256 MB |
| k6 | not exposed | 3 | no limit |

The containers, their data and the images built for them are removed after every test, even
if it fails or you stop it with Ctrl+C. Downloaded images, like k6, are kept.

If you close the window mid-test, clean up yourself:

```powershell
docker compose down -v --remove-orphans --rmi local
```

## Reading the results

Everything runs on one machine, so use the numbers to compare versions, not to
predict how many real users the system can handle. For a fair comparison, close
other programs, stop the development servers, and don't change the limits above.
