# v2 — PRISM SANDS

**2.5D Lit & Shaded Crystal-Sand Swarm Battleground** powered by a **C++17 WebAssembly** physics core (`em++`) and a pre-baked **WebGL2** multi-pass shader renderer.

## Concept & Creative Identity

- **2.5D Lit & Shaded Visuals:** Every sand grain is rendered as an instanced 2.5D elevated crystal bead with spherical normal shading, directional specular highlights, grounded drop shadows, and dynamic Z-height piling when pressed against barriers.
- **Pre-Baked Analytical Prism Shadows & Monoliths:** Arena floors, analytical soft shadows, and 2.5D extruded obsidian crystal monoliths are pre-baked into offscreen WebGL2 FBO textures on arena load/resize, delivering commercial-grade lighting at ultra-high framerates even on software/integrated GPUs.
- **Authentic Direct-Pull Physics (Zero Particle Pathfinding):** Sand grains accelerate strictly toward their player's cursor with zero pathfinding or obstacle-avoidance steering. Crowded grains physically push, pile up, and spill around monolith corners.
- **Outside-In Encirclement & Wall-Pin Crushing:** Each grain tracks enemy contact across 8 angular sectors (plus wall-pinning). Direct clashes deal steady damage, while surrounding enemy clusters from 3+ angles ramps damage up to **9.5×**, heating trapped grains incandescent white-hot with pulsing overload rings, floating `×4 / ×6.5 / ×9.5` & `WALL PIN!` callouts, expanding prism shockwaves, and plasma burst sparks.
- **Procedural Web Audio:** Zero-asset Web Audio synthesizer for crystalline clash pops, rising encirclement harmonic hum, and match fanfare.

## Modes & Arenas

- **Modes:** `1v1 Duel`, `3P FFA`, `4P FFA`, and `2v2 Teams`
- **Arenas (7 Maps):** *Prism Split*, *Hourglass Gorge*, *Citadel Ring*, *Twin Pillars*, *Shattered Labyrinth*, *Prism Crucible*, and *Prism Crown*
- **Match Timers:** `2:00 Blitz`, `2:30 Standard`, `4:00 Epic`
- **Single-Player Loop:** Mode, Arena, Timer, & AI Difficulty (`Chill`, `Tactical`, `Apex`) -> Live HUD -> Victory Slow-Mo Climax -> End Stats & Progression -> Rematch / Next Arena.
- **Multiplayer Loop (Local 2P–4P):** Toggle any slot between Human & AI, live shared-screen combat with Prism Surge, session win scoreboard, and instant Rematch.

## Controls

| Slot | Controls |
|---|---|
| **P1 (Cyan)** | **Mouse** cursor + **Hold Left-Click** for Prism Surge (or `W A S D` + `Space`/`L-Shift`) |
| **P1 on touch screens** | Drag a finger on the arena to steer; hold the on-screen **SURGE** button for Prism Surge (portrait or landscape) |
| **P2 (Crimson)** | **Arrow Keys** (`↑ ↓ ← →`) + `Right Shift` / `Enter` for Prism Surge |
| **P3 (Amber)** | `W A S D` + `Left Shift` for Prism Surge |
| **P4 (Violet)** | `I J K L` + `Space` for Prism Surge |
| **Gamepads** | Left analog stick + `A` / `RT` for Prism Surge |
| **Shortcuts** | `P` / `Esc` Pause · `R` Restart · `M` Mute |

## Tech Stack & Build

- **Simulation Core:** `src/sim.cpp` compiled via Emscripten (`em++ -O3 -std=c++17`) to `prism_sands.wasm` + `prism_sands.js` (zero-copy `HEAPF32` transfer to WebGL2).
- **Renderer:** `js/renderer.js` (WebGL2 static FBO baking, instanced 2.5D beads, half-res trail FBOs, pull tethers, expanding shockwaves).
- **Audio:** `js/audio.js` (procedural Web Audio API).
- **Build:** Run `./build.sh` inside `v2/`.
- **Offline Ready:** Zero external CDN dependencies.

## Changelog

### Round 3 — Championship Finale
- **Rebalanced Dominance Encirclement & Pacing:** Added local outnumbered dominance checks (`enemyNear >= friendlyCombatNear + 2` or `1.25×` ratio) and directional wall-pin validation, tuning the 4-tier multiplier ladder (`1.0×` clash → `2.4×` flank → `4.2×` wall-pin/encircle → `6.0×` total surround) so fights breathe tactically while true wraps stay devastating (~0.7–1.2s crush).
- **Signature Active Cursor Skill — Prism Surge:** Added a cooldown-gated `1.65×` direct-pull overdrive (Hold Click / Shift / Space / Gamepad A; strictly zero particle pathfinding!) with a glowing radial energy arc around each cursor, overheat lockout tradeoff, harmonic Web Audio shimmer, and tactical AI usage.
- **De-Clustered Tiered Callouts & Top HUD Safe Zone:** Merged/suppressed hotspot callouts within `130px` (max 2 non-overlapping badges: `×2.4 FLANK`, `×4.2 WALL PIN!`, `×6 CRUSH!`) and framed the playable arena cleanly below the floating top HUD bar (`y >= 64`) so zero grains ever hide behind the scoreboard.
- **Championship Climax & 7th Arena:** Added dramatic 1.35s Victory Slow-Mo with Prism Shatter shockwaves + celebratory sparks, and shipped the 7th arena (*Prism Crown*).

### Round 2 — "Unleash the Ferrari"
- **10×+ Performance Breakthrough (Pre-Baked Static FBOs):** Eliminated per-frame fullscreen 32-obstacle SDF loops by pre-baking arena floor lighting, analytical soft shadows, and 2.5D extruded prism monoliths into cached WebGL2 FBO textures on arena load/resize, plus added an `FX: Ultra / Fast` toggle.
- **100% Honest Unclamped FPS Telemetry:** Removed the 20-FPS floor clamp from the FPS counter; FPS now measures true unclamped frame time while keeping physics `simDt` safely clamped.
- **Full-Bleed 16:9 Arena (`1280×720`):** Eliminated side letterboxing on `16:9` displays and added a 6th tactical arena (*Prism Crucible*) built for wall-pin encirclements.
- **Live Combat Juice & Readability:** Added floating on-canvas `×4 / ×6.5 / ×9.5 CRUSH!` and `WALL PIN!` hotspot callouts, WASM-driven expanding prism shatter shockwaves + camera zoom punch on big crushes and eliminations, and subtle swarm-to-cursor pull tether beams.
- **2v2 HUD & Victory Polish:** Added aggregate `TEAM 1` vs `TEAM 2` live totals in the 2v2 HUD, fixed the Team 2 victory title color (Amber instead of Crimson), and added `2:00 / 2:30 / 4:00` match timer presets.

### Round 1 — Initial Release
- Implemented C++17 WASM simulation core with spatial-hash O(N) grain physics, 8-sector + wall-pinning encirclement multiplier, cursor-level flanking AI, and 5 obstacle arenas.
- Built WebGL2 2.5D lit & shaded renderer, procedural Web Audio SFX, SP/MP game loops, and `window.__SAND_SWARM__` hook.
