#!/usr/bin/env sh
# Builds the Rust simulation core to WebAssembly and copies it into web/.
# Usage: ./build.sh [serve] [lan]
set -e
cd "$(dirname "$0")"
rustup target add wasm32-unknown-unknown >/dev/null
cargo build -p fishing_core --target wasm32-unknown-unknown --release
cp "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/fishing_core.wasm" web/core.wasm
if command -v wasm-opt >/dev/null 2>&1; then wasm-opt -Oz web/core.wasm -o web/core.wasm; fi
echo "web/core.wasm: $(wc -c < web/core.wasm) bytes"
if [ "$1" = "serve" ]; then
  if [ "$2" = "lan" ]; then cargo run -p dev_server --release -- --lan; else cargo run -p dev_server --release; fi
fi
