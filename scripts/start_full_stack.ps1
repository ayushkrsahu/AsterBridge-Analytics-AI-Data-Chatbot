$ErrorActionPreference = "Stop"

Write-Host "Starting AsterBridge Analytics Postgres..."
docker compose up -d postgres

Write-Host "Waiting for Postgres health check..."
for ($i = 0; $i -lt 60; $i++) {
  $health = docker inspect -f "{{.State.Health.Status}}" asterbridge-postgres 2>$null
  if ($health -eq "healthy") {
    break
  }
  Start-Sleep -Seconds 2
}

if ((docker inspect -f "{{.State.Health.Status}}" asterbridge-postgres) -ne "healthy") {
  throw "Postgres did not become healthy."
}

Write-Host "Loading AsterBridge Analytics sample orders..."
.\database\load_sample_orders.ps1 -Database asterbridge -User postgres -Password postgres -HostName 127.0.0.1 -Port 55432

Write-Host "Starting Cube..."
docker compose up -d cube

Write-Host "Waiting for Cube REST API..."
for ($i = 0; $i -lt 90; $i++) {
  try {
    $response = Invoke-WebRequest `
      -Uri "http://localhost:4000/cubejs-api/v1/meta" `
      -Headers @{ Authorization = "Bearer mysecretkey123" } `
      -UseBasicParsing `
      -TimeoutSec 5

    if ($response.StatusCode -eq 200) {
      Write-Host "Cube is ready."
      exit 0
    }
  } catch {
    Start-Sleep -Seconds 2
  }
}

docker logs asterbridge-cube --tail 80
throw "Cube did not become ready on http://localhost:4000."
