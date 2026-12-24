# Load Testing

Measures how the system behaves under load, to find what breaks first and to
compare versions (v1, v2...).

## Targets

A load level passes if p95 latency is under 200 ms and under 1% of requests fail.
Capacity is the highest load that still passes.

## Test environment

`docker-compose.yml` runs a separate copy of the system with its own data.

| Service | Address | CPU | Memory |
|---|---|---|---|
| API | `http://127.0.0.1:8100` | 1 | 512 MB |
| PostGIS | `127.0.0.1:5434` | 2 | 1 GB |
| Redis | not exposed | 1 | 256 MB |

From this folder, in PowerShell:

```powershell
docker compose up -d --build --wait    # start
docker compose down                    # stop, keeping the data
docker compose down -v                 # stop and delete the data
```

To compare with the read cache off:

```powershell
$env:OUTAGE_CACHE_ENABLED = 'false'; docker compose up -d --wait
Remove-Item Env:OUTAGE_CACHE_ENABLED   # back to normal, then run `up` again
```

## Test data

`seed.py` replaces everything in the load-test database with generated outages,
clustered around the UK cities in `cities.json`. With the environment running, from
this folder:

```powershell
..\..\backend\.venv\Scripts\python.exe seed.py 10000
```

Use 1000, 10000 and 100000 to see how the system copes as the data grows. About 20%
of outages are ongoing and the rest were restored in the last 30 days. Seed again
before each test that writes, so every run starts from the same data.

## Reading the results

Everything runs on one machine, so use the numbers to compare versions, not to
predict how many real users the system can handle. For a fair comparison, close
other programs, stop the development servers, and don't change the limits above.
