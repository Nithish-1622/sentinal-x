$ErrorActionPreference = "Stop"
. "$PSScriptRoot\set-rustup-home.ps1"
$checks = @("git", "java", "mvn", "node", "npm", "python", "uv", "docker")
foreach ($tool in $checks) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    Write-Error "Missing required tool: $tool"
  }
  Write-Host "OK $tool"
}
foreach ($tool in @("rustc", "cargo")) {
  $command = Get-Command $tool -ErrorAction SilentlyContinue
  if ($null -ne $command) {
    $toolPath = $command.Source
  } else {
    $toolPath = Join-Path $env:USERPROFILE ".cargo\bin\$tool.exe"
  }

  if (-not (Test-Path $toolPath -PathType Leaf)) {
    Write-Host "BLOCKED $tool (not found on PATH or in $env:USERPROFILE\.cargo\bin)"
    continue
  }

  $version = & $toolPath --version
  if ($LASTEXITCODE -ne 0) {
    Write-Error "$tool --version failed with exit code $LASTEXITCODE"
  }
  Write-Host "OK $version"
}
