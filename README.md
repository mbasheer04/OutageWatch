# OutageWatch

Map of power outages from official utility data and community reports.

## Layout

| Folder | What's in it |
|---|---|
| `frontend/` | React + TypeScript + Vite web app (Leaflet map) |
| `backend/` | FastAPI app server (see `backend/README.md`) |
| `docker-compose.yml` | Local PostgreSQL/PostGIS database |
| `dev.ps1` | Starts everything for local development |

Planned: Redis for the backend, `infra/` (AWS) later.

## Running locally

First time only: follow the setup in `backend/README.md`, and run `npm install` in `frontend/`.

After that, from this folder in PowerShell:

```powershell
.\dev.ps1
```

It starts the database, the backend (in its own window) and the frontend.
Stop the backend and frontend with Ctrl+C in each window, and the database with
`docker compose stop`.
