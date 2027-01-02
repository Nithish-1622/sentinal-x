$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
. "$PSScriptRoot\set-rustup-home.ps1"

function Test-TcpEndpoint([int]$Port) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(500, $false)) {
            $client.Close()
            return $false
        }
        $client.EndConnect($async)
        $client.Close()
        return $true
    } catch {
        return $false
    }
}

$dockerReady = $false
try {
    docker info --format '{{.ServerVersion}}' *> $null
    $dockerReady = $LASTEXITCODE -eq 0
} catch {
    $dockerReady = $false
}

if ($dockerReady) {
    docker compose up --build -d
    Start-Sleep -Seconds 12
} else {
    if (-not (Test-TcpEndpoint 8081)) {
        $env:SENTINELX_LOCAL_DEMO = "true"
        Start-Process -FilePath "mvn.cmd" -ArgumentList "-f","services/workspace-service/pom.xml","spring-boot:run" -WorkingDirectory $PSScriptRoot/.. -WindowStyle Hidden | Out-Null
    }
    if (-not (Test-TcpEndpoint 8082)) {
        Start-Process -FilePath "mvn.cmd" -ArgumentList "-f","services/reasoning-service/pom.xml","spring-boot:run" -WorkingDirectory $PSScriptRoot/.. -WindowStyle Hidden | Out-Null
    }
    if (-not (Test-TcpEndpoint 8083)) {
        $vcvars = "D:\Tools\VS2022\VC\Auxiliary\Build\vcvars64.bat"
        $cmd = "call `"$vcvars`" && set RUSTUP_HOME=$env:RUSTUP_HOME&& set CARGO_HOME=$env:USERPROFILE\.cargo&& set RUSTUP_TOOLCHAIN=1.101.0-x86_64-pc-windows-msvc&& cargo run --locked -p artifact-service"
        Start-Process -FilePath $env:ComSpec -ArgumentList "/d","/c",$cmd -WorkingDirectory $PSScriptRoot/.. -WindowStyle Hidden | Out-Null
    }
    if (-not (Test-TcpEndpoint 8084)) {
        $vcvars = "D:\Tools\VS2022\VC\Auxiliary\Build\vcvars64.bat"
        $cmd = "call `"$vcvars`" && set RUSTUP_HOME=$env:RUSTUP_HOME&& set CARGO_HOME=$env:USERPROFILE\.cargo&& set RUSTUP_TOOLCHAIN=1.101.0-x86_64-pc-windows-msvc&& set WORKSPACE_SERVICE_URL=http://127.0.0.1:8081&& cargo run --locked -p validation-service"
        Start-Process -FilePath $env:ComSpec -ArgumentList "/d","/c",$cmd -WorkingDirectory $PSScriptRoot/.. -WindowStyle Hidden | Out-Null
    }
    if (-not (Test-TcpEndpoint 8085)) {
        $uv = Join-Path $env:APPDATA "Python\Python313\Scripts\uv.exe"
        $env:PYTHONPATH = "src"
        $env:SENTINELX_AI_PROVIDER = "fixture"
        $env:SENTINELX_EXTERNAL_EGRESS_ENABLED = "false"
        Start-Process -FilePath $uv -ArgumentList "run","--locked","uvicorn","sentinelx_ai.main:app","--host","127.0.0.1","--port","8085" -WorkingDirectory (Resolve-Path "$PSScriptRoot/../services/ai-service") -WindowStyle Hidden | Out-Null
    }
    if (-not (Test-TcpEndpoint 5173)) {
        Start-Process -FilePath "npm.cmd" -ArgumentList "run","dev" -WorkingDirectory "$PSScriptRoot/../frontend" -WindowStyle Hidden | Out-Null
    }
    for ($i = 0; $i -lt 60; $i++) {
        $portsReady = @("8081","8082","8083","8084","8085","5173") | ForEach-Object { Test-TcpEndpoint ([int]$_) }
        if (-not ($portsReady -contains $false)) { break }
        Start-Sleep -Seconds 1
    }
}
$checks = @(
  "http://localhost:8081/api/v1/projects",
  "http://localhost:8082/api/v1/projects/demo-project/findings",
  "http://localhost:8083/health/live",
  "http://localhost:8084/health/live",
  "http://localhost:8085/health/live",
  "http://localhost:5173/"
)
foreach ($url in $checks) {
  $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 10
  Write-Host "DEMO_OK $url $($response.StatusCode)"
}
