#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "[v3] Building SANDSTORM 3D Rust WASM simulation core..."
rustc \
  --edition=2021 \
  --target wasm32-unknown-unknown \
  --crate-type=cdylib \
  -C opt-level=3 \
  -C lto=fat \
  -C codegen-units=1 \
  -C panic=abort \
  src/lib.rs \
  -o sandstorm.wasm

if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -O3 sandstorm.wasm -o sandstorm.wasm
fi

ls -lh sandstorm.wasm
echo "[v3] Build complete: $SCRIPT_DIR/sandstorm.wasm"
