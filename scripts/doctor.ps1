$ErrorActionPreference = "Stop"
$checks = @("git", "java", "mvn", "node", "npm", "python", "uv", "docker")
foreach ($tool in $checks) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    Write-Error "Missing required tool: $tool"
  }
  Write-Host "OK $tool"
}
if (-not (Get-Command rustc -ErrorAction SilentlyContinue)) {
  Write-Host "BLOCKED rustc (not in PATH); Rust toolchain evidence: rust-toolchain.toml"
}
