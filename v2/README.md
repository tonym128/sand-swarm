# v2 — PRISM SANDS

**2.5D Lit & Shaded Crystal-Sand Swarm Battleground** powered by a **C++17 WebAssembly** physics core (`em++`) and a custom **WebGL2** multi-pass shader renderer.

## Concept & Creative Identity

- **2.5D Lit & Shaded Visuals:** Every sand grain is rendered as an instanced 2.5D elevated crystal bead with spherical normal shading, directional specular highlights, grounded drop shadows, and dynamic Z-height piling when pressed against barriers.
- **Analytical Prism Shadows & Monoliths:** Arena obstacles are rendered as 2.5D extruded obsidian crystal monoliths casting real-time analytical soft shadows onto the arena floor, paired with persistent glowing sand trails.
- **Authentic Direct-Pull Physics (Zero Particle Pathfinding):** Sand grains accelerate strictly toward their player's cursor with zero pathfinding or obstacle-avoidance steering. Crowded grains physically push, pile up, and spill around monolith corners.
- **Outside-In Encirclement Crushing:** Each grain tracks enemy contact across 8 angular sectors (plus wall-pinning). Direct clashes deal steady damage, while surrounding enemy clusters from 3+ angles ramps damage up to **9.5×**, heating trapped grains incandescent white-hot with pulsing overload rings and plasma burst sparks.
- **Procedural Web Audio:** Zero-asset Web Audio synthesizer for crystalline clash pops, rising encirclement harmonic hum, and match fanfare.

## Modes & Arenas

- **Modes:** `1v1 Duel`, `3P FFA`, `4P FFA`, and `2v2 Teams`
- **Arenas:** *Prism Split*, *Hourglass Gorge*, *Citadel Ring*, *Twin Pillars*, and *Shattered Labyrinth*
- **Single-Player Loop:** Mode, Arena, & AI Difficulty (`Chill`, `Tactical`, `Apex`) -> Live HUD -> Victory/Defeat stats (with Encirclement % and local win streak / arena progression) -> Rematch / Next Arena.
- **Multiplayer Loop (Local 2P–4P):** Toggle any slot between Human & AI, live shared-screen combat, session win scoreboard, and instant Rematch.

## Controls

| Slot | Controls |
|---|---|
| **P1 (Cyan)** | **Mouse** cursor (or `W A S D` in Single-Player / 1v1) |
| **P2 (Crimson)** | **Arrow Keys** (`↑ ↓ ← →`) + `Right Shift` boost |
| **P3 (Amber)** | `W A S D` + `Left Shift` boost |
| **P4 (Violet)** | `I J K L` + `Space` boost |
| **Gamepads** | Left analog stick + A button boost (mapped by controller index) |
| **Shortcuts** | `P` / `Esc` Pause · `R` Restart · `M` Mute |

## Tech Stack & Build

- **Simulation Core:** `src/sim.cpp` compiled via Emscripten (`em++ -O3 -std=c++17`) to `prism_sands.wasm` + `prism_sands.js` (zero-copy `HEAPF32` transfer to WebGL2).
- **Renderer:** `js/renderer.js` (WebGL2 instanced rendering, trail FBOs, analytical SDF monoliths & shadows).
- **Audio:** `js/audio.js` (procedural Web Audio API).
- **Build:** Run `./build.sh` inside `v2/`.
- **Offline Ready:** Zero external CDN dependencies.

## Round 1 Notes

- Implemented complete C++17 WASM simulation core with spatial-hash O(N) grain physics, 8-sector encirclement + wall-pinning multiplier, cursor-level tactical flanking AI, and 5 distinct obstacle arenas.
- Built 5-pass WebGL2 2.5D lit & shaded renderer with analytical obstacle shadows, persistent sand trails, encirclement hotspot rings, and plasma sparks.
- Built complete Single-Player and Local Multiplayer game loops, procedural Web Audio SFX, and `window.__SAND_SWARM__` automation hook.
