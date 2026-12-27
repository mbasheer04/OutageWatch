# OutageWatch Backend

FastAPI app server on PostgreSQL + PostGIS, with Redis for rate limiting and caching. Python 3.12+.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/outages?bbox=minLng,minLat,maxLng,maxLat` | Outages in the map area (everywhere if `bbox` is omitted) |
| POST | `/reports` | New community outage at the user's location |
| POST | `/outages/{id}/confirmations` | "I'm affected too" on an existing outage |
| GET | `/health` | Checks the app can reach the database (503 if not), and shows whether Redis is up |
| GET | `/health/live` | Checks only that this server is running. For the load balancer |

The two POST endpoints share a limit of 5 requests in any 10 minutes per IP address.
Over that, they return 429 with a `Retry-After` header.

Both also take an optional `id`, a UUID made by the client. Sending the same `id` again
returns the outage it was already saved to instead of saving it twice, so retrying is safe.

`GET /outages` leaves out outages restored more than 24 hours ago, and ongoing community
outages with no new report for 7 days. They stay in the database.

`GET /outages` with a `bbox` is cached in Redis by map tile for up to 60 seconds. Tiles are
stored as JSON and sent whole, so the response can include outages just outside the `bbox`,
and they're in no particular order. A new
report or confirmation clears the tiles around it straight away. The server log shows
the hit rate.

Interactive docs are served at `/docs`.

## Layout

```
app/
  main.py          App setup: CORS, error handling, routers
  config.py        Business constants, and settings from the repo's .env
  schemas.py       Request/response models (the API contract)
  errors.py        Domain errors -> HTTP status codes
  api/             Routes (HTTP only) and dependency wiring
  services/        Business rules
  repositories/    Data access: an interface and its PostGIS implementation
  cache/           Map tile grid and the Redis outage cache
  importer/        Fetches official outages. Runs on its own: python -m app.importer
  db/              Engine, sessions and table models
  redis_client.py  Redis connection
  seed.py          Made-up example outages. Only runs with --seed
alembic/           Database migrations
tests/             Unit tests
```

Requests flow `api -> services -> repositories` (and `cache`). Each layer only knows the one below it.

## Setup

To run the whole app, use `dev.ps1` (see the main README). It doesn't need any of this.

This is for running the tests, or one API server without Docker. It uses the same port as
`dev.ps1`, so don't run both at once. Needs a `.env` in the repo root (copy `.env.example`).

```powershell
.\dev.ps1 --db   # Only Postgres and Redis
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head
python -m app.seed --seed   # Optional: made-up example outages
uvicorn app.main:app --reload
```

The server never runs migrations itself, because several servers starting together would
all try at once. `dev.ps1` runs them first, in a container of their own. Without it, run
`alembic upgrade head` once before starting a new version.

The frontend expects the API at `http://127.0.0.1:8000`. To change that, see
`frontend/.env.example`.
