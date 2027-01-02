$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
docker compose up --build -d
Start-Sleep -Seconds 12
$checks = @(
  "http://localhost:8081/api/v1/projects",
  "http://localhost:8082/api/v1/projects/demo-project/findings",
  "http://localhost:8083/health/live",
  "http://localhost:8084/health/live",
  "http://localhost:8085/health/live",
  "http://localhost:5173/"
)
foreach ($url in $checks) {
  $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 10
  Write-Host "DEMO_OK $url $($response.StatusCode)"
}
