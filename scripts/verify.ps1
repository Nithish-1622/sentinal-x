$ErrorActionPreference = "Continue"
$failed = $false
& "$PSScriptRoot\test.ps1"
if ($LASTEXITCODE -ne 0) { $failed = $true }
& "$PSScriptRoot\build.ps1"
if ($LASTEXITCODE -ne 0) { $failed = $true }
if ($failed) { exit 1 }
Write-Host "VERIFICATION_PASSED"
