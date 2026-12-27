#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.blood/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIM_DIR="$SCRIPT_DIR/blood_sim"
OUT_WASM="$SCRIPT_DIR/bloodforge.wasm"

if ! command -v blood >/dev/null 2>&1; then
  echo "ERROR: blood compiler not found in PATH or $HOME/.blood/bin" >&2
  exit 1
fi

echo "Building BLOODFORGE WASM core with $(blood --version)..."
cd "$SIM_DIR"
blood build bloodforge \
  --target wasm32-unknown-unknown \
  --emit cdylib \
  --opt 3 \
  -o "$OUT_WASM"

ls -lh "$OUT_WASM"
echo "Build complete: $OUT_WASM"
