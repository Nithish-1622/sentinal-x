$ErrorActionPreference = "Stop"
try {
    & "$PSScriptRoot\test.ps1"
    & "$PSScriptRoot\build.ps1"
    & docker compose config -q
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose config -q failed with exit code $LASTEXITCODE"
    }
} catch {
    Write-Error $_
    exit 1
}
Write-Host "VERIFICATION_PASSED"
