# Starts the whole app: database, Redis, migrations, two API servers behind the load
# balancer, the official outage importer, and the frontend. The frontend runs in this
# window, the rest in Docker. Ctrl+C stops the frontend, API servers and importer.
#
#   .\dev.ps1          Only real outages
#   .\dev.ps1 --seed   Also adds made-up example outages, or updates their dates
#   .\dev.ps1 --db     Only starts Postgres and Redis, then exits

$ErrorActionPreference = 'Stop'

# Read from $args because PowerShell's own parameters only take one dash.
$seed = $false
$dbOnly = $false
foreach ($arg in $args) {
    if ($arg -in '--seed', '-seed') { $seed = $true }
    elseif ($arg -in '--db', '-db') { $dbOnly = $true }
    else { throw "Unknown option: $arg. Use --seed or --db." }
}
if ($seed -and $dbOnly) { throw 'Use --seed or --db, not both.' }

$frontend = Join-Path $PSScriptRoot 'frontend'
$vite = Join-Path $frontend 'node_modules\vite\bin\vite.js'
if (-not $dbOnly -and -not (Test-Path $vite)) {
    throw 'The frontend packages are missing. Run "npm install" in the frontend folder first.'
}

$composeArgs = '-f', (Join-Path $PSScriptRoot 'docker-compose.yml')

# Start with a new load balancer. One left running without any API servers is marked
# unhealthy, and --wait below gives up as soon as it sees that. This also picks up
# changes to haproxy.cfg.
docker compose @composeArgs rm --stop --force lb

if ($dbOnly) {
    docker compose @composeArgs up -d --wait db redis
    if ($LASTEXITCODE -ne 0) {
        throw 'Postgres and Redis did not start. If Docker is not running, start it with: docker desktop start'
    }
    exit
}

# --build picks up new Python packages and migrations, and is quick if nothing changed.
# --remove-orphans clears out containers this setup no longer uses.
# --wait holds until everything is healthy.
docker compose @composeArgs up -d --build --remove-orphans --wait
if ($LASTEXITCODE -ne 0) {
    # Show why, e.g. a failed migration or an error in the code.
    docker compose @composeArgs logs --tail 30 migrate api1 api2 importer lb
    throw 'The backend did not start. If Docker is not running, start it with: docker desktop start'
}

# Each rebuild leaves the previous image behind with no name. This removes only this
# project's, and only those nothing uses.
docker image prune --force --filter 'label=com.docker.compose.project=outagewatch' | Out-Null

try {
    if ($seed) {
        docker compose @composeArgs exec -T api1 python -m app.seed --seed
        if ($LASTEXITCODE -ne 0) { throw 'The example outages could not be added.' }
    }

    # The same as "npm run dev", but npm is a batch file on Windows, so Ctrl+C would ask
    # "Terminate batch job (Y/N)?" every time.
    node $vite $frontend
}
finally {
    # Also runs on Ctrl+C. Removes the containers running our own code, and leaves
    # Postgres, Redis and the load balancer running. Images stay, for a quick next start.
    Write-Host 'Removing the API servers and importer...'
    docker compose @composeArgs rm --stop --force api1 api2 importer migrate
}
