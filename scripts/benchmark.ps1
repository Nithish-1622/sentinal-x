$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
Write-Host "Synthetic benchmark is defined in datasets/synthetic-vehicle/manifest.json"
$manifestPath = Join-Path $PSScriptRoot "..\datasets\synthetic-vehicle\manifest.json"
if (-not (Test-Path $manifestPath -PathType Leaf)) {
    throw "Synthetic benchmark manifest was not found: $manifestPath"
}
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
Write-Host "BENCHMARK_MANIFEST ecus=$($manifest.ecu_count) variants=$($manifest.variants.Count)"
