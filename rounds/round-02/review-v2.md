# Round 02 Review — v2 (PRISM SANDS R2)

## Hard Gates
- WASM Core: **PASS** — C++17 compiled cleanly via Emscripten (`em++ -O3`) to `v2/prism_sands.wasm` (23 KB) + `prism_sands.js`, with zero-copy `HEAPF32` transfer. All spatial-hash physics (`64×36` grid for full-bleed 16:9), rounded-OBB/circle collisions, 8-sector + wall-pin encirclement, shockwaves, sparks, hotspots, AI, and win conditions execute inside WASM.
- No Particle Pathfinding: **PASS** — Audited `v2/src/sim.cpp` (`step_sim`): grains accelerate strictly toward `(owner.cx, owner.cy)` with zero pathfinding or obstacle-avoidance steering. Physical barrier collision (`resolveObstacleCollision`) resolves along exact geometric normals with tangential sliding. Verified visually in `v2-combat.png`, `v2-hud-action.png`, and `v2-2v2.png`.
- Encirclement Mechanic: **PASS** — Audited `v2/src/sim.cpp`: 8-sector angular enemy bitmask (`sectorMask`) plus `+1` sector for wall-pinning (`hitWall`), scaling damage from `1.0×` to `2.1×`, `4.0×`, `6.5×`, and `9.5×`, now paired with floating on-canvas `×4 / ×6.5 / ×9.5 CRUSH!` & `WALL PIN!` badges, expanding prism shatter shockwaves, camera zoom punch, incandescent white-hot beads, and overload rings (`v2-combat.png`).
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified `1v1 Duel`, `3P FFA`, `4P FFA`, and `2v2 Teams` across 6 arenas (including new *Prism Crucible*) and 3 duration presets (`2:00 Blitz`, `2:30 Standard`, `4:00 Epic`).
- Single-Player Loop: **PASS** — Full SP lobby (modes, 6 arenas with `★` clear progression, 3 AI difficulties, 3 timers, persistent `wins`/`streak`) → Live full-bleed HUD → Pause/Restart/FX/Mute → End scoreboard → Rematch / Next Arena.
- Multiplayer Loop: **PASS** — Local MP (2P–4P Human/AI toggles; Mouse, Arrows, WASD, IJKL, Gamepads + boost keys) → Live shared-screen combat → Persistent MP session win scoreboard → Rematch.
- Clean Build & Serve: **PASS** — `v2/build.sh` exited 0 cleanly; `v2/index.html` loaded `prism_sands.wasm` (`instantiateStreaming`, HTTP 200) and ran all SP/MP/2v2/Prism Crucible flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Ferrari Fully Unleashed (~5.3×–6.2× Real SwiftShader FPS Jump!):** Replacing per-frame 32-obstacle fullscreen SDF loops with pre-baked static WebGL2 FBO textures (floor + analytical shadows + 2.5D monoliths) plus a single-pass bead shader and 320×180 strided trail FBO rocketed headless SwiftShader FPS from **`2.6 avg / 1.6 p10 / 1.4 min` → `13.8 avg / 10.0 p10 / 6.7 min` (peaking at `18.8 FPS`)** — overtaking `v3` (`10.8 avg`) while keeping commercial-grade 2.5D crystal lighting!
- **Every Single Round 1 Bug Fixed Cleanly:**
  - **100% Honest Unclamped FPS Counter:** Removed the 20-FPS floor clamp (`v2/js/main.js:777`); HUD now truthfully reports `12–15 FPS` matching our independent rAF telemetry (`13.8 avg`).
  - **Full-Bleed 16:9 (`1280×720`):** Eliminated side letterbox bars — `v2-combat.png` and `v2-2v2.png` fill every pixel of the screen gorgeously.
  - **2v2 HUD & Team 2 Color Fix:** Added aggregate `TEAM 1 2000` vs `TEAM 2 2000` live totals cleanly flanking the individual cards (`v2-2v2.png`), and fixed `winner === 1` victory title color to Amber (`FACTION_COLORS[2]`).
- **Broadcast-Worthy Visual Spectacle:** `v2-combat.png` (cyan & crimson crystal swarms spiraling in a Yin-Yang wrap inside *Prism Crucible* with glowing wakes, analytical shadows, shockwave rings, and `×9.5 CRUSH!` badges) and `v2-2v2.png` (all 4 factions pouring into *Citadel Ring*) are jaw-dropping.

## Bugs & Issues (Prioritized)
1. **[Major] 9.5× Crush Multiplier Melts Dense Scrums Too Abruptly (`v2/src/sim.cpp:870-878`, `v2-combat.png` → `v2-hud-action.png`):** When dense swarms wrap inside *Prism Crucible*, `baseDps = 20 + 9*7.2` (~85 DPS) × `9.5` = **~805 DPS (~0.12s TTK)**, causing counts to plunge from `1401 vs 1394` (`2:27`) to `346 vs 7` (`2:23`) — **~2,440 grains vaporized in 4 seconds!** Furthermore, `sectors` counts any enemy in 3+ sectors without verifying outnumbered dominance (`enemyNear > friendlyNear`), so tight mutual wraps can trigger high multipliers on both sides simultaneously. Capping peak multiplier around `5.5×–6.5×` and adding a local dominance check will make encirclements feel both devastating and readable.
2. **[Minor] Overlapping On-Canvas Crush Callout Badges (`v2-combat.png`):** Multiple adjacent hotspot grid cells can each spawn a `×9.5 CRUSH!` pill right next to each other (4 overlapping pills visible in `v2-combat.png`). Merging hotspots within ~110px or limiting callouts to the top 2 well-spaced clusters will keep the action crisp and uncluttered.
3. **[Minor] Top-Edge Sand Drifts Slightly Under Floating Top HUD Bar (`v2-2v2.png`):** Because the full-bleed `1280×720` arena extends all the way to `y = 0` beneath the floating ~60px top HUD bar, top-corner spawns (e.g., Amber `AI3` in `v2-2v2.png`) partially overlap behind the top bar. Adding a top arena wall margin (`y >= 62`) or shifting upper spawns down slightly will keep 100% of grains in unobstructed view.
4. **[Minor] No Active Player Cursor Mechanic Yet:** While direct-pull feels super responsive, adding an active risk-reward cursor ability (e.g. a cooldown-gated **Prism Pulse / Gravity Focus** burst — purely scaling direct cursor pull with zero pathfinding) would add another layer of micro-skill for Round 3.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** **`13.8 avg FPS`**, **`10.0 p10 FPS`**, **`6.7 min FPS`** (208 samples; 156 raw screencast frames in 11.3s; `FX: Ultra` default). A monumental **5.3× avg / 6.2× p10** speedup over Round 1 with zero loss of visual richness!
- **Feel:** Silky, punchy, and hyper-legible — the pre-baked FBO breakthrough completely transformed `v2` from a slideshow under SwiftShader into a bona fide front-runner.

## Actionable Recommendations for Next Round (Round 3 Finale)
- **Refine Encirclement Dominance & Pacing (`v2/src/sim.cpp`):** Require local enemy pressure/dominance before escalating past `3×` and tune peak multiplier to `~5.5×–6.5×` (with clearer visual distinction between `FLANK ×2.5`, `WALL PIN ×4.5`, and `ENCIRCLE CRUSH ×6!`) so decisive surrounds last 1–2 exhilarating seconds instead of vanishing in 0.12s.
- **De-Cluster Hotspot Callout Pills:** Merge hotspots within `110px` in WASM/JS so at most 2 crisp, non-overlapping callout badges appear at once.
- **Respect Top HUD Safe Zone:** Clamp playable top arena boundary to `y >= 62` (below the floating HUD bar) so no grains ever hide behind the top scoreboard.
- **Add a Signature Round 3 Tactical Skill & Finale Polish:** Introduce a cooldown-gated **Prism Focus / Vortex Surge** (hold Click / Boost to temporarily intensify direct cursor pull with a radial energy ring around the cursor, zero pathfinding) plus a brief dramatic victory slow-mo & prism shatter burst on match win!

## Captured Media (`media/round-02/captures/`)
- `v2-title.png`, `v2-mp-setup.png`, `v2-mp-live.png`, `v2-combat.png`, `v2-hud-action.png`, `v2-2v2.png`, `v2-gameplay.mp4` (11.30s, 1280×720, 30fps H.264 `yuv420p`), `v2-report.json`.
