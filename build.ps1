# Builds the Rust simulation core to WebAssembly and copies it into web/.
# Usage:  ./build.ps1          (build only)
#         ./build.ps1 -Serve   (build, then serve on http://localhost:8080)
#         ./build.ps1 -Serve -Lan  (also reachable from phones/iPads on your Wi-Fi)
param([switch]$Serve, [switch]$Lan)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

rustup target add wasm32-unknown-unknown | Out-Null
cargo build -p fishing_core --target wasm32-unknown-unknown --release
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'target' }
Copy-Item "$target/wasm32-unknown-unknown/release/fishing_core.wasm" web/core.wasm -Force
if (Get-Command wasm-opt -ErrorAction SilentlyContinue) { wasm-opt -Oz web/core.wasm -o web/core.wasm }
Write-Host ("web/core.wasm: {0:N0} bytes" -f (Get-Item web/core.wasm).Length)

if ($Serve) {
  $serverArgs = @('run', '-p', 'dev_server', '--release', '--')
  if ($Lan) { $serverArgs += '--lan' }
  cargo @serverArgs
}
