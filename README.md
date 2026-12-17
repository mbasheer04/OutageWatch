# OutageWatch

Map of power outages from official utility data and community reports.

## Layout

| Folder | What's in it |
|---|---|
| `frontend/` | React + TypeScript + Vite web app (Leaflet map) |
| `backend/` | FastAPI app server (see `backend/README.md`) |

Planned: PostgreSQL/PostGIS and Redis for the backend, `infra/` (AWS) later.

## Running the frontend

```sh
cd frontend
npm install
npm run dev
```
