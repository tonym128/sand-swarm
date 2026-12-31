# SANDSTORM 3D (`v3`)

> **Sculpt 3D dunes. Pin rivals against monoliths. Encircle & crush from the outside.**

## Concept
**SANDSTORM 3D** is an angled 3D diorama sand-swarm arena powered by a pure **Rust WebAssembly** simulation core and a zero-dependency **WebGL2** instanced 3D renderer.

Every grain of sand pulls **directly toward its player's 3D beacon** with **zero pathfinding AI** (no A*, flow fields, or obstacle-avoidance steering). Grains physically collide with 3D sandstone monoliths and basalt pillars, bank up in height (`y`) into sunlit 3D dunes with projected ground contact shadows, and slide/spill around corners purely via granular pressure. Direct head-on clashes chip away enemy sand, while **encircling** enemy clusters from multiple directions multiplies damage **5×–7×** and erupts with 3D spark fountains, expanding shockwave rings, screen shake, and procedural Web Audio bass/shatter SFX.

## Tech Stack
- **Simulation Core:** Rust (`src/lib.rs`) compiled to `sandstorm.wasm` (`wasm32-unknown-unknown`, zero external crates, zero-copy linear memory render buffers).
- **3D Renderer:** Pure self-contained WebGL2 (`renderer.js`) — custom mat4 math, ray-plane cursor picking, directional sun + hemisphere lighting, obstacle shadow projections, instanced 3D faceted sand grains with ground contact shadows, 3D cursor beacons, 3D sparks, and shockwave rings.
- **Audio:** Procedural Web Audio synthesizer (`audio.js`) — velocity-modulated desert sand flow, clash crackle, encirclement bass/chime bursts, and victory stingers.
- **Zero External CDN Dependencies:** Works 100% offline over static HTTP (`./serve.sh`).

## Controls

### Single Player (vs Tactical AI)
- **Move Beacon:** Mouse cursor (3D raycast onto the desert arena floor)
- **Camera Orbit:** Right-Click Drag or `Q` / `E`
- **Camera Zoom:** Mouse Wheel
- **Cycle Camera Preset:** `V` (*Isometric 3D* → *Low Dramatic* → *Tactical High*)
- **Pause / Resume:** `Esc` or `Space`
- **Quick Restart:** `R`
- **Phones & tablets:** Drag one finger to steer the beacon, two fingers to orbit and pinch-zoom the camera, and hold the on-screen **SURGE** button for Sandstorm Surge.
- **Mute SFX:** `M`

### Local Multiplayer (2–4 Players Shared Screen)
Toggle any slot between **Human** and **AI** in the **Local Multiplayer** setup tab across `1v1`, `3P FFA`, `4P FFA`, and `2v2 Team Battle`:
- **P1 (Solar Gold):** Mouse Cursor
- **P2 (Cerulean):** Arrow Keys (`↑ ↓ ← →`)
- **P3 (Crimson):** `W A S D`
- **P4 (Jade):** `I J K L`

## Build & Run
```bash
cd v3
chmod +x build.sh
./build.sh
```
Then serve the repo root via `./serve.sh` and open `/v3/index.html`.

## Round 3 Championship Changelog (Grand Finale)
- **Directional Monolith Wall-Pinning & Rebalanced Combat Pacing (`src/lib.rs`):**
  - Fixed mutual central-monolith meltdowns: wall-pinning now verifies directional pressure (`dot(to_enemy, wall_normal) > 0.28`) AND strict outer-ring outnumbered dominance (`> 1.25×` enemy ratio).
  - Tuned head-on clash (~4.5s TTK) vs. flank (~1.5s) vs. full encirclement (~0.8s) vs. Monolith Anvil crush (~0.65s) so battles breathe and flanking plays feel decisive and readable.
- **Active Micro-Skill: Sandstorm Surge (`src/lib.rs`, `main.js`, `renderer.js`, `audio.js`):**
  - Hold **Left-Click** (P1), **Right-Shift** (P2), **Left-Shift** (P3), or **O** (P4) to ignite **Sandstorm Surge** (`1.55×` direct cursor pull — strictly zero pathfinding!) with a real risk-reward **heat/stamina gauge** and `2.0s` overheat cooldown if drained.
  - Features blazing golden-white 3D beacon vortex rings, amplified sand-wake trails, wind-whoosh Web Audio swell, and opportunistic AI Surge timing on Tactical/Ruthless difficulties.
- **Zero-Scrollbar 1280×720 Title Modal (`style.css`):** Switched `.arena-grid` to a clean `3×2` grid with refined spacing so all 6 arenas, SP record, difficulty, timer, and Launch button fit cleanly at `1280×720` with zero scrollbar.
- **3D Visual Clarity, Atmosphere & Performance (`renderer.js`):**
  - Eliminated additive white spark blowout by switching sparks to crisp alpha-blended plasma-amber & faction embers.
  - Enabled **GPU backface culling (`gl.CULL_FACE`)** on 3D sand crystals and softened grain profile + wrap-diffuse shading for lush, cohesive sunlit dunes and higher FPS.
  - Added **84 GPU-animated drifting 3D desert wind dust motes** and a **cinematic slow-mo victory celebration camera orbit**.

## Round 2 Changelog (The Escalation)
- **True Monolith & Wall-Pinning Encirclement (`src/lib.rs`):** Barrier collision normals now contribute 3 blocked escape octants when enemy grains are pressed against 3D monoliths or arena parapets, triggering **Monolith Anvil Crush** (~6.5× DPS) with dedicated wall-pin kill tracking and `⚡ MONOLITH ANVIL CRUSH! ×6 ⚡` HUD callouts.
- **Outer-Ring Encirclement Balance:** Added local outnumbered dominance checks so equal head-on scrums stay tactical while true flanks, surrounds, and wall-pins melt trapped clusters decisively.
- **3D Rendering Optimization & Visual Overhaul (`renderer.js`):**
  - Replaced 8-triangle contact shadow discs with 2-triangle soft-feathered radial shadow quads and streamlined 3D sand crystals to 4-triangle faceted gems (~60% vertex reduction for a major WebGL2/SwiftShader FPS jump + softer shadows).
  - Upgraded the desert basin to a warmer sunlit sandstone diorama with luminous **3D sand-flow floor trails** and **encirclement ember scorch decals**.
  - Added **tall translucent vertical beacon spires + depth-independent X-ray cursor rings** so human cursors never vanish behind tall 3D monoliths.
  - Added **3D Encirclement Danger Vortex Halos** pulsing directly around trapped enemy dunes in world space.
- **HUD & Game Loop Polish (`index.html`, `style.css`, `main.js`):**
  - Docked `#encircle-banner` cleanly beneath the top HUD bar so it never obstructs center combat.
  - Grouped `2v2` dominance bar & chips by team (`TEAM SUN [P1+P3]` left vs `TEAM OASIS [P2+P4]` right) with live combined team totals and zero-churn in-place DOM updates.
  - Added 6th 3D arena (**Obsidian Spire** — diamond citadel + 4 anvil wing walls), persistent **SP Win Streak & Total Wins** (`localStorage`), and a live **MP Session Scoreboard** across rematches.

## Round 1 Notes
- Implemented full Rust WASM spatial-hash granular physics with 3D mounding height against oriented box monoliths and cylindrical pillars.
- Implemented octant-based encirclement detection (direct clash vs partial flank vs full encirclement crush at 5×–7× DPS) with 3D spark eruptions and shockwave rings.
- Implemented 3-tier tactical AI (`Casual`, `Tactical`, `Ruthless`) with flanking/orbiting and 2v2 teammate pincer coordination — controlling only its cursor.
- Built 5 distinct 3D obstacle arenas (*Twin Monoliths*, *The Citadel*, *Pillar Field*, *Shattered Bridge*, *Sun Crucible*) with Single-Player progression tracking and complete SP & Local MP game loops.
- Exposed `window.__SAND_SWARM__` debug/test hook for automated playtesting and video capture.
