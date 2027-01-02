$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
. "$PSScriptRoot\set-rustup-home.ps1"

function Invoke-CheckedCommand([string]$File, [string[]]$Arguments) {
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

Invoke-CheckedCommand "mvn" @("-f", "services/java/pom.xml", "test")
$cargo = Get-Command "cargo" -ErrorAction SilentlyContinue
if ($null -eq $cargo) {
    $cargo = Join-Path $env:USERPROFILE ".cargo\bin\cargo.exe"
    if (-not (Test-Path $cargo -PathType Leaf)) {
        throw "Cargo was not found on PATH or at $cargo"
    }
} else {
    $cargo = $cargo.Source
}
Invoke-CheckedCommand $cargo @("test", "--workspace", "--locked")

Push-Location frontend
try {
    Invoke-CheckedCommand "npm" @("test")
    Invoke-CheckedCommand "npm" @("run", "build")
} finally {
    Pop-Location
}

Push-Location services/ai-service
try {
    $env:PYTHONPATH = "src"
    Invoke-CheckedCommand "uv" @("run", "pytest", "-q")
} finally {
    Pop-Location
}
