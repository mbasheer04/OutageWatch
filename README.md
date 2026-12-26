# OutageWatch

Map of power outages from official utility data and community reports.

## Layout

| Folder | What's in it |
|---|---|
| `frontend/` | React + TypeScript + Vite web app (Leaflet map) |
| `backend/` | FastAPI app server (see `backend/README.md`) |
| `infra/haproxy/` | Load balancer settings, shared by the app and the load tests |
| `utilities/loadtest/` | Load tests for comparing versions |
| `docker-compose.yml` | Local PostgreSQL/PostGIS database and Redis |
| `docker-compose.app.yml` | Load balancer, two API servers and migrations, on top of the file above |
| `dev.ps1` | Starts everything for local development |

Planned: AWS setup in `infra/`.

## Running locally

First time only: copy `.env.example` to `.env` and set a password, and run `npm install` in `frontend/`.

After that, from this folder in PowerShell:

```powershell
.\dev.ps1
```

It starts the database, Redis, two API servers behind the load balancer, and the frontend.
Migrations run first. The API servers restart by themselves when you change the code in
`backend/app/`.

The frontend runs in that window (Ctrl+C stops it), and the rest runs in Docker:

```powershell
# Follow the API logs
docker compose -f docker-compose.yml -f docker-compose.app.yml logs -f api1 api2

# Add the example outages, or bring their dates up to date
docker compose -f docker-compose.yml -f docker-compose.app.yml exec api1 python -m app.seed

# Stop everything in Docker
docker compose -f docker-compose.yml -f docker-compose.app.yml stop
```
