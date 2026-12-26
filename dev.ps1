# Starts the whole app: database, Redis, migrations, two API servers behind the load
# balancer, the official outage importer, and the frontend. The frontend runs in this
# window, the rest in Docker.
#
#   .\dev.ps1          Only real outages
#   .\dev.ps1 --seed   Also adds made-up example outages, or updates their dates

$ErrorActionPreference = 'Stop'

# Read from $args because PowerShell's own parameters only take one dash.
$seed = $false
foreach ($arg in $args) {
    if ($arg -in '--seed', '-seed') { $seed = $true }
    else { throw "Unknown option: $arg. The only one is --seed." }
}

$frontend = Join-Path $PSScriptRoot 'frontend'
$composeArgs = @(
    '--project-directory', $PSScriptRoot
    '-f', (Join-Path $PSScriptRoot 'docker-compose.yml')
    '-f', (Join-Path $PSScriptRoot 'docker-compose.app.yml')
)

# --build picks up new Python packages and migrations, and is quick if nothing changed.
# --remove-orphans clears out containers this setup no longer uses.
# --wait holds until everything is healthy.
docker compose @composeArgs up -d --build --remove-orphans --wait
if ($LASTEXITCODE -ne 0) {
    # Show why, e.g. a failed migration or an error in the code.
    docker compose @composeArgs logs --tail 30 migrate api1 api2 importer lb
    throw 'The backend did not start. If Docker is not running, start it with: docker desktop start'
}

if ($seed) {
    docker compose @composeArgs exec -T api1 python -m app.seed --seed
    if ($LASTEXITCODE -ne 0) { throw 'The example outages could not be added.' }
}

npm.cmd --prefix $frontend run dev
