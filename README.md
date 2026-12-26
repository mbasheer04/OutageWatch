# OutageWatch

Map of power outages from official utility data and community reports.

## Layout

| Folder | What's in it |
|---|---|
| `frontend/` | React + TypeScript + Vite web app (Leaflet map) |
| `backend/` | FastAPI app server (see `backend/README.md`) |
| `infra/haproxy/` | Load balancer settings. Only the load tests use it so far |
| `utilities/loadtest/` | Load tests for comparing versions |
| `docker-compose.yml` | Local PostgreSQL/PostGIS database and Redis |
| `dev.ps1` | Starts everything for local development |

Planned: AWS setup in `infra/`.

## Running locally

First time only: follow the setup in `backend/README.md`, and run `npm install` in `frontend/`.

After that, from this folder in PowerShell:

```powershell
.\dev.ps1
```

It starts the database, Redis, the backend (in its own window) and the frontend.
Stop the backend and frontend with Ctrl+C in each window, and the
database and Redis with `docker compose stop`.
