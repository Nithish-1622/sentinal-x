param(
    [Parameter(Mandatory = $true)]
    [string]$BackupDirectory
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

function Invoke-Docker([string[]]$Arguments) {
    & docker @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "docker $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

if (-not (Test-Path -LiteralPath $BackupDirectory -PathType Container)) {
    throw "Backup directory not found: $BackupDirectory"
}
$BackupDirectory = (Resolve-Path -LiteralPath $BackupDirectory).Path
$manifestPath = Join-Path $BackupDirectory "manifest.json"
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
    throw "Backup manifest not found: $manifestPath"
}

try {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
} catch {
    throw "Backup manifest is not valid JSON: $($_.Exception.Message)"
}
if ($manifest.backup_version -ne "2.0" -or $manifest.source -ne "docker-compose") {
    throw "Unsupported backup format; expected Docker Compose backup version 2.0"
}
if ([string]::IsNullOrWhiteSpace($manifest.databases.workspace) -or
        [string]::IsNullOrWhiteSpace($manifest.databases.reasoning) -or
        $manifest.entries.Count -eq 0) {
    throw "Backup manifest must identify both service-owned databases"
}

$backupRoot = $BackupDirectory.TrimEnd([char[]]@('\', '/')) + [System.IO.Path]::DirectorySeparatorChar
$manifestPaths = @()
foreach ($entry in $manifest.entries) {
    if ($entry.path -notmatch '^[A-Za-z0-9._/-]+$' -or
            $entry.path.StartsWith("/") -or
            $entry.path -match '(^|/)\.\.(/|$)' -or
            $entry.sha256 -notmatch '^sha256:[0-9a-f]{64}$') {
        throw "Backup manifest contains an unsafe path or invalid digest"
    }
    $relativePath = $entry.path.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
    $filePath = [System.IO.Path]::GetFullPath((Join-Path $BackupDirectory $relativePath))
    if (-not $filePath.StartsWith($backupRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Backup entry escapes its root directory"
    }
    if (-not (Test-Path -LiteralPath $filePath -PathType Leaf)) {
        throw "Backup file is missing: $($entry.path)"
    }
    $file = Get-Item -LiteralPath $filePath
    if ($entry.bytes -ne $file.Length) {
        throw "Backup file length does not match manifest: $($entry.path)"
    }
    $actualDigest = "sha256:" + (Get-FileHash -LiteralPath $filePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualDigest -ne $entry.sha256) {
        throw "Backup file digest does not match manifest: $($entry.path)"
    }
    $manifestPaths += $entry.path
}
if (@($manifestPaths | Select-Object -Unique).Count -ne $manifestPaths.Count) {
    throw "Backup manifest contains duplicate file paths"
}
$actualPaths = @(
    Get-ChildItem -LiteralPath $BackupDirectory -File -Recurse |
        Where-Object { $_.Name -ne "manifest.json" } |
        ForEach-Object { $_.FullName.Substring($backupRoot.Length).Replace('\', '/') } |
        Sort-Object
)
if ((Compare-Object @($manifestPaths | Sort-Object) $actualPaths).Count -gt 0) {
    throw "Backup files do not match the manifest"
}

foreach ($requiredPath in @("workspace.dump", "reasoning.dump")) {
    if ($manifest.entries.path -notcontains $requiredPath) {
        throw "Backup manifest does not contain $requiredPath"
    }
}
foreach ($requiredDirectory in @("artifact-store", "validation-store")) {
    if (-not (Test-Path -LiteralPath (Join-Path $BackupDirectory $requiredDirectory) -PathType Container)) {
        throw "Backup directory is missing: $requiredDirectory"
    }
}

$runningServices = @(Invoke-Docker -Arguments @("compose", "ps", "--status", "running", "--services"))
if ($runningServices -notcontains "postgres") {
    throw "Compose PostgreSQL must be running to restore into isolated databases"
}
$containerSettings = @(Invoke-Docker -Arguments @(
        "compose", "exec", "-T", "postgres", "printenv",
        "POSTGRES_USER", "WORKSPACE_DB_USER", "REASONING_DB_USER"
    ))
if ($containerSettings.Count -ne 3) {
    throw "PostgreSQL Compose configuration is incomplete"
}
foreach ($setting in $containerSettings) {
    if ([string]::IsNullOrWhiteSpace($setting)) {
        throw "PostgreSQL Compose configuration is incomplete"
    }
}
$postgresUser = $containerSettings[0]
$workspaceUser = $containerSettings[1]
$reasoningUser = $containerSettings[2]

$token = [Guid]::NewGuid().ToString("N").Substring(0, 10)
$workspaceRestoreDb = "sentinelx_workspace_restore_$token"
$reasoningRestoreDb = "sentinelx_reasoning_restore_$token"
$artifactVolume = "sentinalx_restore_${token}_artifact"
$validationVolume = "sentinalx_restore_${token}_validation"
$temporaryDumpPaths = @(
    "/tmp/sentinelx-restore-$token-workspace.dump",
    "/tmp/sentinelx-restore-$token-reasoning.dump"
)
$createdDatabases = @()
$createdVolumes = @()
$helperContainers = @()
$restoreSucceeded = $false

try {
    $null = Invoke-Docker -Arguments @(
        "compose", "exec", "-T", "postgres", "createdb",
        "-U", $postgresUser, "--owner", $workspaceUser, "--template", "template0", $workspaceRestoreDb
    )
    $createdDatabases += $workspaceRestoreDb
    $null = Invoke-Docker -Arguments @(
        "compose", "exec", "-T", "postgres", "createdb",
        "-U", $postgresUser, "--owner", $reasoningUser, "--template", "template0", $reasoningRestoreDb
    )
    $createdDatabases += $reasoningRestoreDb

    for ($index = 0; $index -lt 2; $index++) {
        $dumpName = @("workspace.dump", "reasoning.dump")[$index]
        $database = @($workspaceRestoreDb, $reasoningRestoreDb)[$index]
        $databaseUser = @($workspaceUser, $reasoningUser)[$index]
        $containerPath = $temporaryDumpPaths[$index]
        $null = Invoke-Docker -Arguments @(
            "compose", "cp", (Join-Path $BackupDirectory $dumpName), "postgres:$containerPath"
        )
        $null = Invoke-Docker -Arguments @(
            "compose", "exec", "-T", "postgres", "pg_restore",
            "-U", $databaseUser, "--no-owner", "--no-acl", "--exit-on-error",
            "--dbname=$database", $containerPath
        )
    }

    $artifactImage = @(Invoke-Docker -Arguments @("compose", "images", "-q", "artifact-service")) |
        Where-Object { -not [string]::IsNullOrWhiteSpace($_) } |
        Select-Object -First 1
    if (-not $artifactImage) {
        throw "Artifact service image is unavailable for safely restoring its volume"
    }

    foreach ($volumeSpec in @(
            @{ Name = $artifactVolume; Source = "artifact-store"; Uid = 10003; Helper = "artifact" },
            @{ Name = $validationVolume; Source = "validation-store"; Uid = 10004; Helper = "validation" }
        )) {
        $null = Invoke-Docker -Arguments @("volume", "create", $volumeSpec.Name)
        $createdVolumes += $volumeSpec.Name
        $helperName = "sentinelx-restore-$token-$($volumeSpec.Helper)"
        $helperContainers += $helperName
        $null = Invoke-Docker -Arguments @(
            "create", "--name", $helperName, "--network", "none", "--user", "0",
            "--volume", "$($volumeSpec.Name):/restore",
            "--entrypoint", "/bin/sh", $artifactImage, "-c",
            "chown -R $($volumeSpec.Uid):$($volumeSpec.Uid) /restore"
        )
        $sourceDirectory = Join-Path $BackupDirectory $volumeSpec.Source
        $null = Invoke-Docker -Arguments @(
            "cp", (Join-Path $sourceDirectory "."), "${helperName}:/restore/"
        )
        $null = Invoke-Docker -Arguments @("start", "-a", $helperName)
        $null = Invoke-Docker -Arguments @("rm", $helperName)
        $helperContainers = @($helperContainers | Where-Object { $_ -ne $helperName })
    }

    $restoreSucceeded = $true
    Write-Host "RESTORE_CREATED_DATABASES $workspaceRestoreDb $reasoningRestoreDb"
    Write-Host "RESTORE_CREATED_VOLUMES $artifactVolume $validationVolume"
    Write-Host "Existing Compose databases and volumes were not overwritten."
    return [pscustomobject]@{
        WorkspaceDatabase = $workspaceRestoreDb
        ReasoningDatabase = $reasoningRestoreDb
        ArtifactVolume = $artifactVolume
        ValidationVolume = $validationVolume
    }
} finally {
    foreach ($helperName in $helperContainers) {
        & docker rm -f $helperName *> $null
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Could not remove temporary restore helper container: $helperName"
        }
    }
    foreach ($containerPath in $temporaryDumpPaths) {
        & docker compose exec -T postgres rm -f -- $containerPath *> $null
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Could not remove temporary PostgreSQL restore file: $containerPath"
        }
    }
    if (-not $restoreSucceeded) {
        foreach ($database in $createdDatabases) {
            & docker compose exec -T postgres dropdb --if-exists -U $postgresUser $database *> $null
            if ($LASTEXITCODE -ne 0) {
                Write-Warning "Could not remove partially restored database: $database"
            }
        }
        if ($createdVolumes.Count -gt 0) {
            & docker volume rm @createdVolumes *> $null
            if ($LASTEXITCODE -ne 0) {
                Write-Warning "Could not remove partially restored Docker volumes: $($createdVolumes -join ', ')"
            }
        }
    }
}
