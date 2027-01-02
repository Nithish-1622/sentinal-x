$rustupHome = $env:SENTINELX_RUSTUP_HOME
if ([string]::IsNullOrWhiteSpace($rustupHome)) {
    if ($env:OS -eq "Windows_NT" -and (Test-Path -LiteralPath "E:\rust-toolchains\rustup" -PathType Container)) {
        $rustupHome = "E:\rust-toolchains\rustup"
    }
}
if ([string]::IsNullOrWhiteSpace($rustupHome)) {
    $rustupHome = $env:RUSTUP_HOME
}
if ([string]::IsNullOrWhiteSpace($rustupHome)) {
    return
}
if (-not (Test-Path -LiteralPath $rustupHome -PathType Container)) {
    throw "Configured Rustup home does not exist: $rustupHome"
}
$env:RUSTUP_HOME = $rustupHome
