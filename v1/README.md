# v1 — Dune Tactics

**Tagline:** High-density Rust WASM granular warfare — pure direct-pull sand physics, zero particle pathfinding, and incandescent encirclement crushes.

## Concept & Mechanics
- **Authentic Granular Physics (No Pathfinding AI):** Every grain streams directly toward its player's cursor with subtle per-grain mass variance. Grains physically collide with sandstone monoliths and angled barriers, pile up under granular repulsion, and spill organically around obstacle edges.
- **Direct Clash vs. Encirclement Crush (×5):**
  - Head-on contact grinds down enemy grains at a steady attrition rate.
  - Surrounding enemy sand on 4+ compass sectors (or pinning them against stone walls in an anvil-and-hammer squeeze) triggers **Encirclement Crush**: surrounded grains glow incandescent white-amber, experience inward pressure compression, display pulsing `CRUSH ×5` vortex rings, and evaporate up to **5× faster** than head-on clashes.
- **Smart Flanking AI:** Three difficulty tiers (`Scout`, `Tactician`, `Warlord`) that move only their cursor—sweeping around flanks, consolidating scattered sand, sliding around obstacles, and collapsing inward to encircle opponents.

## Modes & Arenas
- **Modes:** `1v1 Duel` (3,000 grains), `3P FFA` (3,450 grains), `4P FFA` (3,800 grains), `2v2 Teams` (Team Sun vs. Team Tide, 3,800 grains).
- **5 Distinct Tactical Maps:**
  1. *Pillars of Arrakis* — Symmetrical monoliths & central ring.
  2. *The Twin Gates* — Canyon divider with dual choke passes.
  3. *Spiral Citadel* — Pinwheel dune walls for sweeping arcs.
  4. *Crossfire Canyon* — Diagonal barrier ribs for wall-pin crushes.
  5. *Broken Monoliths* — Asymmetric desert ruins.

## Controls
- **Single-Player:** Move cursor with **Mouse** (or Touch / optional WASD).
- **Local Multiplayer (2–4 Humans + optional AI fill):**
  - **P1:** Mouse / Touch
  - **P2:** `W A S D` (hold `Shift` for cursor dash)
  - **P3:** `Arrow Keys`
  - **P4:** `I J K L`
  - **Gamepads:** Automatically mapped to human slots when connected.
- **Shortcuts:** `Space` / `Esc` Pause · `R` Restart · `M` Mute procedural Web Audio SFX.

## Tech Stack & Build
- **Core Simulation & Pixel Renderer:** Rust (`wasm32-unknown-unknown`, zero external crates) compiling to `dune_tactics.wasm` (~180 KB).
- **Frontend:** Lightweight ES module JS glue (`game.js`), Canvas2D beveled obstacle & encirclement vortex overlays, and procedural Web Audio synthesizer (`audio.js`). Zero external CDN dependencies.
- **Build:**
  ```bash
  cd v1 && chmod +x build.sh && ./build.sh
  ```

## Round 1 Notes
- Built complete Rust WASM spatial-hash physics core (`96×60` grid, 2 physics substeps/frame), 8-directional cell-density encirclement crush detector with wall-pin support, and WASM RGBA32 framebuffer renderer with sand motion trails and crush sparks.
- Implemented full Single-Player (with 5-map arena progression) and Local Multiplayer (2–4 humans + AI fill) loops, live attract-mode background battle, procedural Web Audio SFX, and `window.__SAND_SWARM__` test hook.
