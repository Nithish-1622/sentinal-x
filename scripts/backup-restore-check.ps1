param(
    [string]$TemporaryRoot = (Join-Path $env:TEMP "sentinelx-backup-restore-check")
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repositoryRoot

function Invoke-Docker([string[]]$Arguments) {
    $output = @(& docker @Arguments)
    if ($LASTEXITCODE -ne 0) {
        throw "docker $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
    return $output
}

function Get-DatabaseTableCounts([string]$Database, [string]$User) {
    $tables = @(
        Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "psql", "-U", $User, "-d", $Database, "-Atc",
            "SELECT table_schema || '.' || table_name FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1"
        )
    )
    $counts = @{}
    foreach ($table in $tables) {
        $parts = $table.Split('.', 2)
        if ($parts.Count -ne 2) {
            throw "Unexpected table name returned from PostgreSQL: $table"
        }
        $schema = $parts[0].Replace('"', '""')
        $name = $parts[1].Replace('"', '""')
        $query = 'SELECT count(*) FROM "' + $schema + '"."' + $name + '"'
        $count = @(
            Invoke-Docker -Arguments @(
                "compose", "exec", "-T", "postgres", "psql", "-U", $User, "-d", $Database, "-Atc", $query
            )
        )
        if ($count.Count -ne 1) {
            throw "Could not read the row count for $Database.$table"
        }
        $counts[$table] = [long]$count[0]
    }
    return $counts
}

function Get-VolumeFileHashes([string]$Volume, [string]$Image) {
    $lines = @(
        Invoke-Docker -Arguments @(
            "run", "--rm", "--network", "none", "--user", "0", "--volume", "${Volume}:/restore:ro",
            "--entrypoint", "/bin/sh", $Image, "-c", "find /restore -type f -exec sha256sum {} +"
        )
    )
    $hashes = @{}
    foreach ($line in $lines) {
        if ($line -notmatch '^([0-9a-f]{64})\s+/restore/(.+)$') {
            throw "Unexpected restored-volume hash output: $line"
        }
        $hashes[$Matches[2]] = "sha256:$($Matches[1])"
    }
    return $hashes
}

function Assert-HashSetsEqual($Expected, $Actual, [string]$Description) {
    if ($Expected.Count -ne $Actual.Count) {
        throw "$Description file count differs (expected $($Expected.Count), got $($Actual.Count))"
    }
    foreach ($path in $Expected.Keys) {
        if (-not $Actual.ContainsKey($path) -or $Actual[$path] -ne $Expected[$path]) {
            throw "$Description file hash differs: $path"
        }
    }
}

$TemporaryRoot = [System.IO.Path]::GetFullPath($TemporaryRoot)
New-Item -ItemType Directory -Force -Path $TemporaryRoot | Out-Null
$containerSettings = @(
    Invoke-Docker -Arguments @(
        "compose", "exec", "-T", "postgres", "printenv", "POSTGRES_USER", "WORKSPACE_DB_USER", "REASONING_DB_USER"
    )
)
if ($containerSettings.Count -ne 3) {
    throw "PostgreSQL Compose configuration is incomplete"
}
$postgresUser = $containerSettings[0]
$runRoot = Join-Path $TemporaryRoot ("run-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runRoot | Out-Null
$restore = $null
$checkSucceeded = $false

try {
    $backupDirectory = & (Join-Path $PSScriptRoot "backup.ps1") -OutputDirectory $runRoot
    if (-not $backupDirectory -or -not (Test-Path -LiteralPath $backupDirectory -PathType Container)) {
        throw "Backup script did not return a usable backup directory"
    }
    $manifest = Get-Content -LiteralPath (Join-Path $backupDirectory "manifest.json") -Raw | ConvertFrom-Json

    $restore = & (Join-Path $PSScriptRoot "restore.ps1") -BackupDirectory $backupDirectory
    if (-not $restore.WorkspaceDatabase -or -not $restore.ReasoningDatabase) {
        throw "Restore script did not return isolated database names"
    }

    $databasePairs = @(
        @{
            Source = $manifest.databases.workspace
            Restored = $restore.WorkspaceDatabase
            User = $containerSettings[1]
        },
        @{
            Source = $manifest.databases.reasoning
            Restored = $restore.ReasoningDatabase
            User = $containerSettings[2]
        }
    )
    foreach ($pair in $databasePairs) {
        $sourceCounts = Get-DatabaseTableCounts -Database $pair.Source -User $pair.User
        $restoredCounts = Get-DatabaseTableCounts -Database $pair.Restored -User $pair.User
        if ($sourceCounts.Count -ne $restoredCounts.Count) {
            throw "Restored database table count differs for $($pair.Source)"
        }
        foreach ($table in $sourceCounts.Keys) {
            if (-not $restoredCounts.ContainsKey($table) -or $sourceCounts[$table] -ne $restoredCounts[$table]) {
                throw "Restored row count differs for $($pair.Source).$table"
            }
        }
    }

    $artifactImage = @(
        Invoke-Docker -Arguments @("compose", "images", "-q", "artifact-service") |
            Where-Object { -not [string]::IsNullOrWhiteSpace($_) } |
            Select-Object -First 1
    )
    if (-not $artifactImage) {
        throw "Artifact service image is unavailable for volume integrity checks"
    }
    foreach ($volumePair in @(
            @{ BackupPrefix = "artifact-store/"; Volume = $restore.ArtifactVolume },
            @{ BackupPrefix = "validation-store/"; Volume = $restore.ValidationVolume }
        )) {
        $expectedHashes = @{}
        foreach ($entry in $manifest.entries) {
            if ($entry.path.StartsWith($volumePair.BackupPrefix, [System.StringComparison]::Ordinal)) {
                $relativePath = $entry.path.Substring($volumePair.BackupPrefix.Length)
                $expectedHashes[$relativePath] = $entry.sha256
            }
        }
        $actualHashes = Get-VolumeFileHashes -Volume $volumePair.Volume -Image $artifactImage
        Assert-HashSetsEqual -Expected $expectedHashes -Actual $actualHashes -Description $volumePair.Volume
    }

    $tamperedDirectory = Join-Path $runRoot "tampered"
    Copy-Item -LiteralPath $backupDirectory -Destination $tamperedDirectory -Recurse
    $tamperedDump = Join-Path $tamperedDirectory "workspace.dump"
    $bytes = [System.IO.File]::ReadAllBytes($tamperedDump)
    if ($bytes.Length -eq 0) {
        throw "Workspace dump is empty; tamper-rejection check cannot run"
    }
    $bytes[0] = $bytes[0] -bxor 1
    [System.IO.File]::WriteAllBytes($tamperedDump, $bytes)
    $tamperRejected = $false
    try {
        $null = & (Join-Path $PSScriptRoot "restore.ps1") -BackupDirectory $tamperedDirectory
    } catch {
        if ($_.Exception.Message -notlike "*digest does not match manifest*") {
            throw
        }
        $tamperRejected = $true
    }
    if (-not $tamperRejected) {
        throw "Restore accepted a backup whose dump was modified"
    }

    $checkSucceeded = $true
} finally {
    if ($restore) {
        Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "dropdb", "--if-exists", "-U", $postgresUser,
            $restore.WorkspaceDatabase
        ) | Out-Null
        Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "dropdb", "--if-exists", "-U", $postgresUser,
            $restore.ReasoningDatabase
        ) | Out-Null
        Invoke-Docker -Arguments @("volume", "rm", $restore.ArtifactVolume, $restore.ValidationVolume) | Out-Null
    }
    if (Test-Path -LiteralPath $runRoot) {
        Remove-Item -LiteralPath $runRoot -Recurse -Force
    }
    if (-not $checkSucceeded) {
        Write-Host "BACKUP_RESTORE_CHECK_FAILED"
    }
}

Write-Host "BACKUP_RESTORE_CHECK_PASSED"
Write-Host "Database table row counts and restored volume file hashes match."
Write-Host "Tampered dump was rejected before restore resources were created."
