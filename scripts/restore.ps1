param(
    [Parameter(Mandatory = $true)]
    [string]$BackupDirectory
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path $BackupDirectory -PathType Container)) {
    throw "Backup directory not found: $BackupDirectory"
}
$manifestPath = Join-Path $BackupDirectory "manifest.json"
if (-not (Test-Path $manifestPath -PathType Leaf)) {
    throw "Backup manifest not found: $manifestPath"
}

$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
foreach ($entry in $manifest.entries) {
    $source = Join-Path $BackupDirectory $entry.name
    if (-not (Test-Path $source)) {
        continue
    }
    $destination = switch ($entry.name) {
        "workspace-h2" { "/tmp/sentinelx-workspace.mv.db" }
        "reasoning-h2" { "services/reasoning-service/data/reasoning.mv.db" }
        "artifact-store" { "services/artifact-service/data" }
        "validation-ledger" { "services/validation-service/data/validation/runs.jsonl" }
        default { $null }
    }
    if ($null -ne $destination) {
        New-Item -ItemType Directory -Force -Path (Split-Path $destination -Parent) -ErrorAction SilentlyContinue | Out-Null
        if ((Get-Item $source).PSIsContainer) {
            Copy-Item "$source\*" $destination -Recurse -Force
        } else {
            Copy-Item $source $destination -Force
        }
    }
}
Write-Host "BACKUP_RESTORED $BackupDirectory"
