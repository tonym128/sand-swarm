#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "[v1] Building Dune Tactics WASM core..."
cargo build --release --target wasm32-unknown-unknown

WASM_SRC="target/wasm32-unknown-unknown/release/dune_tactics.wasm"
WASM_DST="dune_tactics.wasm"

if [[ ! -f "$WASM_SRC" ]]; then
  echo "[v1] ERROR: Expected WASM output not found at $WASM_SRC" >&2
  exit 1
fi

cp "$WASM_SRC" "$WASM_DST"
SIZE=$(wc -c < "$WASM_DST")
echo "[v1] Built $WASM_DST (${SIZE} bytes)"
