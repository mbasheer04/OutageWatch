# OutageWatch Backend

FastAPI app server on PostgreSQL + PostGIS, with Redis for rate limiting. Python 3.12+.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/outages?bbox=minLng,minLat,maxLng,maxLat` | Outages in the map area (all if `bbox` is omitted) |
| POST | `/reports` | New community outage at the user's location |
| POST | `/outages/{id}/confirmations` | "I'm affected too" on an existing outage |
| GET | `/health` | Checks the app can reach the database (503 if not), and shows whether Redis is up |

The two POST endpoints share a limit of 5 requests in any 10 minutes per IP address.
Over that, they return 429 with a `Retry-After` header.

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
  db/              Engine, sessions and table models
  redis_client.py  Redis connection
  seed.py          Development data
alembic/           Database migrations
tests/             Unit tests
```

Requests flow `api -> services -> repositories`. Each layer only knows the one below it.

## Setup

Needs a `.env` in the repo root (copy `.env.example`).

```sh
docker compose up -d
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

The frontend expects the API at `http://127.0.0.1:8000`. To change that, see
`frontend/.env.example`.
