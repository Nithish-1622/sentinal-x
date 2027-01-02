param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\backups")
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $OutputDirectory "sentinelx-$timestamp"
New-Item -ItemType Directory -Force -Path $backup | Out-Null

$sources = @(
    @{ Name = "workspace-h2"; Path = "/tmp/sentinelx-workspace.mv.db" },
    @{ Name = "reasoning-h2"; Path = "services/reasoning-service/data/reasoning.mv.db" },
    @{ Name = "artifact-store"; Path = "services/artifact-service/data" },
    @{ Name = "validation-ledger"; Path = "services/validation-service/data/validation/runs.jsonl" }
)

$manifest = [ordered]@{
    backup_version = "1.0"
    created_at = (Get-Date).ToUniversalTime().ToString("o")
    entries = @()
}

foreach ($source in $sources) {
    $path = $source.Path
    if (Test-Path $path) {
        $target = Join-Path $backup $source.Name
        if ((Get-Item $path).PSIsContainer) {
            Copy-Item $path $target -Recurse -Force
        } else {
            New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
            Copy-Item $path $target -Force
        }
        $hash = Get-FileHash $target -Algorithm SHA256 -ErrorAction SilentlyContinue
        $manifest.entries += [ordered]@{
            name = $source.Name
            sha256 = if ($hash) { "sha256:" + $hash.Hash.ToLower() } else { $null }
        }
    } else {
        $manifest.entries += [ordered]@{
            name = $source.Name
            sha256 = $null
            status = "source_missing"
        }
    }
}

$manifestPath = Join-Path $backup "manifest.json"
$manifest | ConvertTo-Json -Depth 6 | Set-Content $manifestPath -Encoding UTF8
$manifestHash = Get-FileHash $manifestPath -Algorithm SHA256
Write-Host "BACKUP_CREATED $backup"
Write-Host "BACKUP_MANIFEST_SHA256 sha256:$($manifestHash.Hash.ToLower())"
