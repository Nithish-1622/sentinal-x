$ErrorActionPreference = "Stop"
try {
    docker compose config -q
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose config -q failed"
    }
    & "$PSScriptRoot\test.ps1"
    & "$PSScriptRoot\build.ps1"
} catch {
    Write-Error $_
    exit 1
}
Write-Host "VERIFICATION_PASSED"
