param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\backups")
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repositoryRoot

function Invoke-Docker([string[]]$Arguments) {
    & docker @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "docker $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

$runningServices = @(Invoke-Docker -Arguments @("compose", "ps", "--status", "running", "--services"))
foreach ($requiredService in @("postgres", "artifact-service", "validation-service")) {
    if ($runningServices -notcontains $requiredService) {
        throw "Compose service '$requiredService' must be running to create a complete backup"
    }
}

$containerSettings = @(Invoke-Docker -Arguments @(
        "compose", "exec", "-T", "postgres", "printenv",
        "POSTGRES_USER", "WORKSPACE_DB", "WORKSPACE_DB_USER", "REASONING_DB", "REASONING_DB_USER"
    ))
if ($containerSettings.Count -ne 5) {
    throw "PostgreSQL Compose configuration is incomplete"
}
foreach ($setting in $containerSettings) {
    if ([string]::IsNullOrWhiteSpace($setting)) {
        throw "PostgreSQL Compose configuration is incomplete"
    }
}
$postgresUser = $containerSettings[0]
$workspaceDatabase = $containerSettings[1]
$workspaceUser = $containerSettings[2]
$reasoningDatabase = $containerSettings[3]
$reasoningUser = $containerSettings[4]

$null = Invoke-Docker -Arguments @("compose", "exec", "-T", "postgres", "pg_isready", "-U", $postgresUser)
$OutputDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $OutputDirectory "sentinelx-$timestamp"
if (Test-Path -LiteralPath $backup) {
    throw "Backup destination already exists: $backup"
}
New-Item -ItemType Directory -Path $backup | Out-Null

$containerDumps = @(
    @{ Database = $workspaceDatabase; Name = "workspace.dump" },
    @{ Database = $reasoningDatabase; Name = "reasoning.dump" }
)
$backupSucceeded = $false

try {
    foreach ($dump in $containerDumps) {
        $containerPath = "/tmp/sentinelx-$timestamp-$($dump.Name)"
        $null = Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "pg_dump",
            "-U", $postgresUser, "--format=custom", "--no-owner", "--no-acl",
            "--dbname=$($dump.Database)", "--file=$containerPath"
        )
        $null = Invoke-Docker -Arguments @(
            "compose", "cp", "postgres:$containerPath", (Join-Path $backup $dump.Name)
        )
        $null = Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "rm", "-f", "--", $containerPath
        )
    }

    $artifactDirectory = Join-Path $backup "artifact-store"
    $validationDirectory = Join-Path $backup "validation-store"
    New-Item -ItemType Directory -Path $artifactDirectory, $validationDirectory | Out-Null
    $null = Invoke-Docker -Arguments @(
        "compose", "cp", "artifact-service:/var/lib/sentinelx/artifacts/.", $artifactDirectory
    )
    $null = Invoke-Docker -Arguments @(
        "compose", "cp", "validation-service:/var/lib/sentinelx/validation/.", $validationDirectory
    )

    $relativeRoot = $backup.TrimEnd([char[]]@('\', '/')) + [System.IO.Path]::DirectorySeparatorChar
    $entries = @(
        Get-ChildItem -LiteralPath $backup -File -Recurse |
            Sort-Object FullName |
            ForEach-Object {
                $relativePath = $_.FullName.Substring($relativeRoot.Length).Replace('\', '/')
                [ordered]@{
                    path = $relativePath
                    sha256 = "sha256:" + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
                    bytes = $_.Length
                }
            }
    )
    foreach ($requiredFile in @("workspace.dump", "reasoning.dump")) {
        if ($entries.path -notcontains $requiredFile) {
            throw "Required database dump is missing: $requiredFile"
        }
    }

    $manifest = [ordered]@{
        backup_version = "2.0"
        created_at = (Get-Date).ToUniversalTime().ToString("o")
        source = "docker-compose"
        databases = [ordered]@{
            workspace = $workspaceDatabase
            reasoning = $reasoningDatabase
        }
        entries = $entries
    }
    $manifestPath = Join-Path $backup "manifest.json"
    $manifestJson = $manifest | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText(
        $manifestPath,
        $manifestJson,
        [System.Text.UTF8Encoding]::new($false))
    $manifestHash = Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256
    Write-Host "BACKUP_CREATED $backup"
    Write-Host "BACKUP_MANIFEST_SHA256 sha256:$($manifestHash.Hash.ToLowerInvariant())"
    $backupSucceeded = $true
    return $backup
} finally {
    foreach ($dump in $containerDumps) {
        $containerPath = "/tmp/sentinelx-$timestamp-$($dump.Name)"
        & docker compose exec -T postgres rm -f -- $containerPath *> $null
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Could not remove temporary PostgreSQL dump file: $containerPath"
        }
    }
    if (-not $backupSucceeded -and (Test-Path -LiteralPath $backup)) {
        Remove-Item -LiteralPath $backup -Recurse -Force
    }
}
