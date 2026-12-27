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
| `docker-compose.app.yml` | Load balancer, two API servers, importer and migrations, on top of the file above |
| `dev.ps1` | Starts everything for local development |

Planned: AWS setup in `infra/`.

## Official data

The importer copies [UK Power Networks' live faults](https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/)
into the database every 5 minutes. It covers London, the East and the South East of England.
The licence ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) requires the credit
shown on the map.

## Running locally

First time only: copy `.env.example` to `.env` and set a password, and run `npm install` in `frontend/`.

After that, from this folder in PowerShell:

```powershell
.\dev.ps1
```

It starts the database, Redis, two API servers behind the load balancer, the importer, and
the frontend. Migrations run first. The API servers restart by themselves when you change
the code in `backend/app/`. For the importer, run `dev.ps1` again.

The map shows only real outages and reports. To add made-up examples too, or bring their
dates up to date, run `.\dev.ps1 --seed`.

The frontend runs in that window, and the rest runs in Docker. Ctrl+C stops the frontend and
removes the API servers and importer. The database, Redis and load balancer keep running, so
the next start is quicker. Closing the window instead leaves everything in Docker running.

```powershell
# Follow the API logs
docker compose -f docker-compose.yml -f docker-compose.app.yml logs -f api1 api2

# See what the importer last fetched
docker compose -f docker-compose.yml -f docker-compose.app.yml logs --tail 20 importer

# Stop everything else in Docker
docker compose -f docker-compose.yml -f docker-compose.app.yml stop
```
