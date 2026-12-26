# Starts the whole app: database, Redis, migrations, two API servers behind the load
# balancer, and the frontend. The frontend runs in this window, the rest in Docker.

$ErrorActionPreference = 'Stop'

$frontend = Join-Path $PSScriptRoot 'frontend'
$composeArgs = @(
    '--project-directory', $PSScriptRoot
    '-f', (Join-Path $PSScriptRoot 'docker-compose.yml')
    '-f', (Join-Path $PSScriptRoot 'docker-compose.app.yml')
)

# --build picks up new Python packages and migrations, and is quick if nothing changed.
# --wait holds until everything is healthy.
docker compose @composeArgs up -d --build --wait
if ($LASTEXITCODE -ne 0) {
    # Show why, e.g. a failed migration or an error in the code.
    docker compose @composeArgs logs --tail 30 migrate api1 api2 lb
    throw 'The backend did not start. If Docker is not running, start it with: docker desktop start'
}

npm.cmd --prefix $frontend run dev
