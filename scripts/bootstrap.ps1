$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
& mvn -f services/java/pom.xml dependency:go-offline
Push-Location frontend
npm ci
Pop-Location
Push-Location services/ai-service
uv sync --locked
Pop-Location
