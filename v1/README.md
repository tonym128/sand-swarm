# v1 — Dune Tactics

**Tagline:** 2.5D sunlit Rust WASM granular warfare — pure direct-pull sand physics, zero particle pathfinding, pre-baked monolith shadows, and incandescent encirclement crushes.

## Concept & Mechanics
- **Authentic Granular Physics (No Pathfinding AI):** Every grain streams directly toward its player's cursor with subtle per-grain mass variance. Grains physically collide with carved sandstone monoliths and angled barriers, pile up under granular repulsion, and spill organically around obstacle edges.
- **Tactical Focus Pinch:** Hold **Left-Click** (P1) or **Shift** (keyboard players / Gamepad A) to tighten your direct cursor pull (`1.32×` acceleration) for rapid flank collapses and whip-arounds.
- **Direct Clash vs. Encirclement Crush (×5):**
  - Head-on contact grinds down enemy grains at a steady, readable tactical pace (`~24–42 DPS`).
  - Surrounding enemy sand on 5+ compass sectors with a true `1.4×` outer-ring dominance margin (or pinning them against stone walls in an anvil-and-hammer squeeze) triggers **Encirclement Crush**: surrounded grains glow incandescent white-amber, experience inward pressure compression, emit expanding shockwave rings + `CRUSH ×5` vortex chevrons, and evaporate **4.5×–5× faster** than head-on clashes.

## Modes & Arenas
- **Modes:** `1v1 Duel` (3,000 grains), `3P FFA` (3,450 grains), `4P FFA` (3,800 grains), `2v2 Teams` (Team Sun vs. Team Tide, 3,800 grains).
- **Match Timers:** `1:30 Blitz`, `2:00 Standard`, `3:00 Epic`.
- **6 Distinct Tactical Desert Arenas:**
  1. *Pillars of Arrakis* — Symmetrical monoliths & central ring.
  2. *The Twin Gates* — Canyon divider with dual choke passes.
  3. *Spiral Citadel* — Pinwheel dune walls for sweeping arcs.
  4. *Crossfire Canyon* — Diagonal barrier ribs for wall-pin crushes.
  5. *Broken Monoliths* — Asymmetric desert ruins.
  6. *The Twin Caldera* — Dual stone crater basins built for devastating anvil traps!

## Controls
- **Single-Player:** Move cursor with **Mouse** (or Touch / optional WASD). Hold **Left-Click** for Focus Pinch.
- **Local Multiplayer (2–4 Humans + optional AI fill):**
  - **P1:** Mouse / Touch (`Hold Click` = Focus Pinch)
  - **P2:** `W A S D` (`Shift` = Dash & Focus Pinch)
  - **P3:** `Arrow Keys` (`Shift` = Dash & Focus Pinch)
  - **P4:** `I J K L` (`Shift` = Dash & Focus Pinch)
  - **Gamepads:** Automatically mapped to human slots (`A` button = Focus Pinch).
- **Shortcuts:** `Space` / `Esc` Pause · `R` Restart · `M` Mute procedural Web Audio SFX.

## Tech Stack & Build
- **Core Simulation & 2.5D Renderer:** Pure Rust (`wasm32-unknown-unknown`, zero external crates) compiling to `dune_tactics.wasm`.
- **Frontend:** Lightweight ES module JS glue (`game.js`), Canvas2D carved sandstone & vortex overlays, and procedural Web Audio synthesizer (`audio.js`). Zero external CDN dependencies.
- **Build:**
  ```bash
  cd v1 && chmod +x build.sh && ./build.sh
  ```

## Round 2 Changelog ("The Escalation")
- **Zero-Clip `1280×720` Layout:** Re-architected `index.html` with a locked `100vh` flex stage and compact HUD — zero vertical scrollbars and zero arena clipping at `1280×720`.
- **2.5D Sunlit Desert Visual Overhaul (Zero Per-Frame Shadow Cost!):** Pre-baked sunlit wind-rippled desert dunes and 3-tap analytical soft directional monolith shadows in Rust WASM on map load; upgraded sand grains from flat 3×3 dots to chunky **5×5 bevel-lit 2.5D sand beads** with **dynamic dune-height elevation lighting** (piled-up dunes gleam in the desert sun), richer luminous sand-wake trails, carved sunlit sandstone monoliths, and expanding shockwave rings on encirclements & eliminations.
- **Rebalanced Encirclement Combat & 100% Kill Attribution:** Required a genuine `1.4×` outer-ring enemy dominance margin so mutual central scrums don't vaporize both armies in 4 seconds; added `cell_owner_count` tracking so **all** inner encirclement kills credit the surrounding player's `⚡` crush stats.
- **Fun Factor & Progression Upgrades:** Added **Tactical Focus Pinch** (`Hold Click / Shift`), **6th Arena (*The Twin Caldera*)**, **Match Timer Presets** (`1:30`/`2:00`/`3:00`), non-blocking top-edge **Tactical Crush Ticker**, persistent **SP Progression** (`★` cleared arena stars + win streaks in `localStorage`), **Local MP Session Scoreboard**, fixed distinct `#end-title` Victory/Defeat/Team colors, honest unclamped HUD FPS counter, and throttled in-place HUD DOM updates (~10Hz).

## Round 1 Notes
- Built pure Rust WASM spatial-hash physics core, 8-directional encirclement crush detector with wall-pin support, RGBA32 framebuffer renderer, all 4 modes, 5 arenas, complete SP & MP loops, procedural Web Audio SFX, and `window.__SAND_SWARM__` test hook.
