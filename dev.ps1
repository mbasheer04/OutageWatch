# Starts everything for local development: database, Redis, backend and frontend.
# The backend opens in its own window; the frontend runs in this one.

$ErrorActionPreference = 'Stop'

$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    throw 'backend\.venv is missing. Follow the setup in backend\README.md first.'
}

# Does nothing if the containers are already running. --wait holds until they're healthy.
docker compose --project-directory $PSScriptRoot up -d --wait
if ($LASTEXITCODE -ne 0) {
    throw 'The database or Redis did not start. If Docker is not running, start it with: docker desktop start'
}

# Uses the virtual environment's Python directly, so there's no need to activate it.
# -NoExit keeps the window open if the server crashes, so the error stays readable.
Start-Process powershell -WorkingDirectory $backend -ArgumentList @(
    '-NoExit', '-Command', '.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload'
)

npm.cmd --prefix $frontend run dev
