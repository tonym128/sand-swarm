# v1 — Dune Tactics (Championship Edition)

**Tagline:** Full-bleed 16:9 sunlit Rust WASM granular warfare — pure direct-pull physics, zero particle pathfinding, risk-reward Tactical Surge bursts, and devastating 6×–7× encirclement crushes at blistering speed.

## Concept & Mechanics
- **Authentic Granular Physics (No Pathfinding AI):** Every grain streams directly toward its player's cursor with subtle per-grain mass variance. Grains physically collide with carved sandstone monoliths and angled barriers, pile up under granular repulsion, and spill organically around obstacle edges.
- **Risk-Reward Tactical Surge:** Hold **Left-Click** (P1) or **Shift** (keyboard players / Gamepad A) to burn your cursor's **radial energy arc** for a `1.55×` direct cursor pull burst (`2.4s` full burn with a `1.2s` overheat lockout if emptied, regenerating when released) — pure direct-pull acceleration with glowing vortex feedback and sonic whoosh SFX!
- **Direct Clash vs. Encirclement Crush (×6–7):**
  - Head-on contact holds tense, deliberate frontal ground (`~18–30 DPS`, ~3.3–5.5s TTK).
  - Surrounding enemy sand on 5+ compass sectors with a true `1.4×` outer-ring dominance margin (or pinning them against stone walls in an anvil-and-hammer squeeze) triggers **Encirclement Crush**: surrounded grains glow incandescent white-amber, experience inward pressure compression, emit expanding shockwaves + `CRUSH ×6` vortex chevrons, and melt **6×–7× faster** (`115–230 DPS`) with 100% kill attribution.

## Modes & Arenas
- **Modes:** `1v1 Duel` (3,000 grains), `3P FFA` (3,450 grains), `4P FFA` (3,800 grains), `2v2 Teams` (Team Sun vs. Team Tide, 3,800 grains).
- **Match Timers:** `1:30 Blitz`, `2:00 Standard`, `3:00 Epic`.
- **7 Distinct 16:9 Tactical Desert Arenas:**
  1. *Pillars of Arrakis* — Symmetrical monoliths & central ring.
  2. *The Twin Gates* — Canyon divider with dual choke passes.
  3. *Spiral Citadel* — Pinwheel dune walls for sweeping arcs.
  4. *Crossfire Canyon* — Diagonal barrier ribs for wall-pin crushes.
  5. *Broken Monoliths* — Asymmetric desert ruins.
  6. *The Twin Caldera* — Dual stone crater basins built for anvil traps.
  7. *The Sun Dial* — Championship radial spokes & sunlit central amphitheater.

## Controls
- **Single-Player:** Move cursor with **Mouse** (or Touch / optional WASD). Hold **Left-Click** for Tactical Surge.
- **Phones & tablets (portrait or landscape):** Drag a finger on the arena to steer; hold the on-screen **SURGE** button for Tactical Surge. Pause and Sound are in the top bar.
- **Local Multiplayer (2–4 Humans + optional AI fill):**
  - **P1:** Mouse / Touch (`Hold Click` = Tactical Surge)
  - **P2:** `W A S D` (`Shift` = Dash & Tactical Surge)
  - **P3:** `Arrow Keys` (`Shift` = Dash & Tactical Surge)
  - **P4:** `I J K L` (`Shift` = Dash & Tactical Surge)
  - **Gamepads:** Automatically mapped to human slots (`A` button = Tactical Surge).
- **Shortcuts:** `Space` / `Esc` Pause · `R` Restart · `M` Mute procedural Web Audio SFX.

## Tech Stack & Build
- **Core Simulation & 2.5D Renderer:** Pure Rust (`wasm32-unknown-unknown`, zero external crates) compiling to `dune_tactics.wasm`.
- **Frontend:** Lightweight ES module JS glue (`game.js`), full-bleed `1120×630` 16:9 Canvas2D overlays, and procedural Web Audio synthesizer (`audio.js`). Zero external CDN dependencies.
- **Build:**
  ```bash
  cd v1 && chmod +x build.sh && ./build.sh
  ```

## Round 3 Championship Changelog
- **True Risk-Reward Tactical Surge:** Replaced infinite Focus Pinch with a WASM-simulated regenerating **Surge Energy & Overheat system** (`1.55×` direct pull burst for 2.4s, 1.2s overheat lockout if emptied), complete with a live **radial energy arc** around every human cursor, golden spinning pull-vortex glow, sonic whoosh SFX, and smart AI Surge bursts.
- **Full-Bleed 16:9 Widescreen Arena (`1120×630`):** Eliminated all left/right dark margins inside `1280×720` while maintaining zero vertical overflow (`scrollHeight === innerHeight === 720`) and blazing framerate.
- **Widened Clash-vs-Encirclement Tactical Gap:** Trimmed head-on direct clash DPS ~25% (`14 + 4*c`) so frontal pushes hold tense ground while flanks & monolith wall-pins (`115–230 DPS`, ~6×–7× faster) create dramatic, match-winning swings.
- **Grand Finale Visual & UX Polish:** Completely hid `#hud-ticker` when idle (`display: none`, zero ghost capsule), added drifting **sunlit desert wind motes**, live **Dominance Tug-of-War strip** in the top HUD, **Cinematic Victory Slow-Mo & Final Shockwave Climax**, and **7th Championship Arena (*The Sun Dial*)** in a clean single-row 7-map selector.

## Round 2 Changelog
- Zero-clip `1280×720` layout, pre-baked sunlit desert dunes + 3-tap analytical soft monolith shadows, chunky 5×5 bevel-lit 2.5D sand beads with dynamic dune-height lighting, `1.4×` outer-ring encirclement dominance, 100% encirclement kill attribution, SP progression stars/streaks, MP session scoreboard, honest unclamped FPS, and throttled HUD updates.

## Round 1 Notes
- Initial Rust WASM spatial-hash physics core, 8-directional encirclement crush detector with wall-pin support, RGBA32 framebuffer renderer, all 4 modes, 5 arenas, complete SP & MP loops, procedural Web Audio SFX, and `window.__SAND_SWARM__` test hook.
