#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

EMPP="${EMPP:-/usr/lib/emscripten/em++}"
if ! command -v "$EMPP" >/dev/null 2>&1; then
  EMPP="$(command -v em++ || true)"
fi

if [ -z "$EMPP" ]; then
  echo "Error: em++ (Emscripten) not found." >&2
  exit 1
fi

echo "[v2 PRISM SANDS] Building C++17 WASM simulation core..."
"$EMPP" src/sim.cpp \
  -O3 \
  -std=c++17 \
  -fno-exceptions \
  -fno-rtti \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sEXPORT_NAME=createPrismSands \
  -sENVIRONMENT=web \
  -sALLOW_MEMORY_GROWTH=0 \
  -sINITIAL_MEMORY=16777216 \
  -sEXPORTED_RUNTIME_METHODS='["HEAPF32"]' \
  -o prism_sands.js

ls -lh prism_sands.js prism_sands.wasm
echo "[v2 PRISM SANDS] Build succeeded!"
