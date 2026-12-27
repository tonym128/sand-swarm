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

## Round 1 Notes
- Implemented full Rust WASM spatial-hash granular physics with 3D mounding height against oriented box monoliths and cylindrical pillars.
- Implemented octant-based encirclement detection (direct clash vs partial flank vs full encirclement crush at 5×–7× DPS) with 3D spark eruptions and shockwave rings.
- Implemented 3-tier tactical AI (`Casual`, `Tactical`, `Ruthless`) with flanking/orbiting and 2v2 teammate pincer coordination — controlling only its cursor.
- Built 5 distinct 3D obstacle arenas (*Twin Monoliths*, *The Citadel*, *Pillar Field*, *Shattered Bridge*, *Sun Crucible*) with Single-Player progression tracking and complete SP & Local MP game loops.
- Exposed `window.__SAND_SWARM__` debug/test hook for automated playtesting and video capture.
