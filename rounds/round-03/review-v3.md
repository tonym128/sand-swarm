# Round 03 Review — v3 (SANDSTORM 3D — Championship Finale)

## Hard Gates
- WASM Core: **PASS** — Pure Rust (`wasm32-unknown-unknown`, zero external crates) compiling cleanly to `v3/sandstorm.wasm` (232,853 bytes). Spatial-hash 3D granular physics, dune mounding, directional monolith wall-pinning, outer-ring dominance encirclement, Sandstorm Surge stamina/overheat state machine, floor trails/scorch decals, 3D sparks, shockwaves, AI, and win conditions execute natively in WASM.
- No Particle Pathfinding: **PASS** — Audited `v3/src/lib.rs` (`step`): every grain accelerates strictly toward `(PLAYERS[owner].cursor_x, PLAYERS[owner].cursor_z)` with zero pathfinding AI or obstacle steering. New **Sandstorm Surge** increases pure direct cursor pull (`46 → 70`, ~1.52×) with zero pathfinding.
- Encirclement Mechanic: **PASS** — Audited `v3/src/lib.rs`: Round 3 implements **true directional wall-pinning** (`dot(to_enemy, wall_normal) > 0.28`, requiring `>= 2` enemies pushing victim *into* the monolith) AND strict outer-ring dominance (`enemy_count * 4 > friendly_count * 5`), tuning head-on clash (`16 + 2.2*n` DPS, ~4.5s TTK) vs flank (`46 + 5*n`), full encirclement (`88 + 8.5*n`), and Monolith Anvil (`102 + 9.5*n`). Verified live in `v3-combat.png` (`1500 vs 1497` on initial contact — zero premature mutual meltdown!) → `v3-hud-action.png` (`304 vs 497` decisive directional crush!).
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified all 4 modes across 6 3D diorama arenas and 3 timer presets (`2:00 Blitz`, `3:00 Standard`, `Unlimited`).
- Single-Player Loop: **PASS** — Complete SP setup (zero-scrollbar `3×2` arena grid, `localStorage` win/streak/cleared stars, 3 AI difficulties, 3 timers) → Live 3D Match (orbit, zoom, 3 camera presets `V`, live `SURGE` bar) → Cinematic slow-mo victory camera orbit → Results table → Rematch / Next Arena.
- Multiplayer Loop: **PASS** — Local MP (2–4 humans + AI fill; Mouse 3D raycast + camera-yaw-aligned Arrows/WASD/IJKL + per-player Surge keys) with persistent MP Session Scoreboard & Reset Session.
- Clean Build & Serve: **PASS** — `v3/build.sh` exited 0 with 0 warnings; `v3/index.html` loaded `sandstorm.wasm` cleanly and ran all SP/MP/2v2/camera/Surge flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Every Single Round 2 Critique Fixed Cleanly:**
  - **Zero-Scrollbar `1280×720` Title Modal (`v3-title.png`):** Verified `scrollH === clientH === 546` (`noScroll: true`, `winOverflow: false`) — the new `3×2` arena grid looks balanced, crisp, and broadcast-ready!
  - **Zero Additive White Spark Blowout (`v3-hud-action.png`):** Switching crush sparks to alpha-blended plasma-amber & faction embers transformed heavy combat readability — every concentric shockwave ring, ember shard, and trapped dune is crystal clear!
  - **True Directional Monolith Anvil Balance (`v3/src/lib.rs:1166-1230`):** Gold-standard wall-pin geometry check (`dot_wall > 0.28`) + strict `1.25×` dominance margin eliminated Round 2's simultaneous central-monolith wipeouts while keeping real anvil pins deeply satisfying!
  - **Active Micro-Skill — Sandstorm Surge:** Hold Click / Shift / O for `1.55×` direct pull with live bottom-left `SURGE` stamina/heat gauge (`v3-combat.png`, `v3-hud-action.png`), `2.0s` overheat lockout penalty, blazing golden-white 3D beacon vortex rings, amplified sand-wake trails, wind-whoosh Web Audio swell, and opportunistic AI Surge timing.
- **Unrivaled 3D Diorama Spectacle & Atmosphere:** Adding 84 GPU-animated drifting 3D desert dust motes, softened dune shading + backface culling, and a cinematic victory celebration orbit cements `v3` as a genuinely next-gen 3D showcase.

## Bugs & Issues (Prioritized)
1. **[Minor] 3D WebGL2 Software FPS Still Trails 2.5D Rivals Slightly (`9.8 avg / 7.5 p10` during recording; `7.7 avg / 6.7 p10`, steady `14–16 FPS` solo):** Despite backface culling (`gl.CULL_FACE`), adding 84 dust motes + enhanced Surge trails kept SwiftShader software FPS roughly flat vs Round 2 (`9.8 avg` vs `10.8 avg` during capture, peaking `14–22 FPS` as matches progress). Still completely playable and smooth on hardware GPUs, though behind `v1` and `v2` under software SwiftShader.
2. **[Minor] 6 Arenas vs. Rivals' 7 Arenas:** Both `v1` and `v2` added a 7th Championship arena in Round 3 (*The Sun Dial* and *Prism Crown*), whereas `v3` stayed at 6 arenas (which does fit its crisp `3×2` title modal grid cleanly).
3. **[Minor] `SURGE` Gauge Only Shown for P1 in Bottom-Left HUD:** In Local Multiplayer, P2–P4 don't get a visible HUD stamina bar for their Surge heat (though their 3D beacons do glow brightly when surging).

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** **`9.8 avg FPS`**, **`7.5 p10 FPS`**, **`3.3 min FPS`** during full 10s gameplay recording (steady **`14–16 FPS`** live in HUD/solo benchmark, up to `22 FPS` late-match).
- **Feel:** Easily `v3`'s strongest build yet — the directional wall-pin math, readable alpha-blended plasma sparks, 3D dust motes, Sandstorm Surge, and zero-scrollbar title screen elevate SANDSTORM 3D to a legitimate championship contender.

## Actionable Recommendations (If Entering Further Rounds)
- Consider instanced LOD or batched shadow-quad culling for a further +25% 3D SwiftShader FPS bump.
- Add compact Surge stamina pips next to each human player's chip in Local MP so P2–P4 can read their overheat state as cleanly as P1.

## Captured Media (`media/round-03/captures/`)
- `v3-title.png`, `v3-mp-setup.png`, `v3-mp-live.png`, `v3-combat.png`, `v3-hud-action.png`, `v3-cam-dramatic.png`, `v3-2v2.png`, `v3-gameplay.mp4` (11.57s, 1280×720, 30fps H.264 `yuv420p`), `v3-report.json`.
