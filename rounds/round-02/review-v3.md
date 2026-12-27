# Round 02 Review — v3 (SANDSTORM 3D R2)

## Hard Gates
- WASM Core: **PASS** — Pure Rust (`wasm32-unknown-unknown`, zero crates) compiling cleanly to `v3/sandstorm.wasm` (230,662 bytes). All spatial-hash 3D granular physics, dune mounding, monolith/wall normal tracking, octant & wall-pin encirclement combat, floor trails/scorch decals, 3D sparks, shockwaves, AI, and win conditions execute in WASM.
- No Particle Pathfinding: **PASS** — Audited `v3/src/lib.rs` (`step`): every particle pulls straight toward `(PLAYERS[owner].cursor_x, PLAYERS[owner].cursor_z)` with zero pathfinding AI or obstacle steering. Grains physically bank up into 3D dunes against sandstone/obsidian monoliths and spill around edges via separation pressure.
- Encirclement Mechanic: **PASS** — Audited `v3/src/lib.rs`: Round 2 adds **True Monolith & Wall-Pinning Encirclement** — when `p.wall_pile > 0.22`, the barrier normal contributes 3 blocked escape octants to `blocked_octants`, unlocking `⚡ MONOLITH ANVIL CRUSH! ×6 ⚡` (`1.15×` bonus, ~6.5× DPS, dedicated `wall_pin_kills` counter, 3D vortex halos, shockwaves, and fiery scorch decals). Verified live in `v3-combat.png` and `v3-hud-action.png`!
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified all 4 modes across 6 3D diorama arenas (including new *Obsidian Spire*) and 3 timer presets (`2:00 Blitz`, `3:00 Standard`, `Unlimited`).
- Single-Player Loop: **PASS** — Complete SP loop with `localStorage` win count, current streak, best streak, and `0/6 Arenas Cleared` stars → Live 3D Match with orbit/zoom/3 camera presets (`V`) → Detailed post-match table → Rematch / Next Arena.
- Multiplayer Loop: **PASS** — Local MP (2–4 humans + AI fill; Mouse 3D floor raycast + camera-yaw-aligned Arrows/WASD/IJKL) with persistent MP Session Scoreboard & Reset Session support.
- Clean Build & Serve: **PASS** — `v3/build.sh` exited 0 with 0 warnings; `v3/index.html` loaded and ran all tested SP/MP/2v2/camera/Obsidian Spire flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Every Major Round 1 Critique Addressed Boldly:**
  - **Docked Crush Banner (`v3-combat.png`, `v3-hud-action.png`):** `⚡ MONOLITH ANVIL CRUSH! ×6 ⚡` now sits cleanly below the top HUD bar, leaving the entire centerpiece 3D battle unobstructed!
  - **Grouped 2v2 Team HUD (`v3-2v2.png`):** `TEAM SUN · 2200 (50%)` (Gold + Pink left) vs `TEAM OASIS · 2200 (50%)` (Blue + Green right) is immediately readable at a glance, with zero-churn in-place DOM updates.
  - **Always-Visible 3D Cursor Light Spires (`v3-2v2.png`, `v3-hud-action.png`):** Tall glowing vertical beacon spires + depth-independent X-ray rings make aiming behind tall monoliths effortless.
  - **Real 3D FPS Boost:** Streamlined 4-tri sand gems + 2-tri soft radial contact shadow quads lifted SwiftShader performance to **`10.8 avg FPS`, `8.6 p10 FPS` (+43%), `4.0 min FPS` (+54%)**, peaking at `14–25 FPS`!
- **Warmer Sunlit Diorama + Luminous Floor Trails & Ember Scorch Marks:** The 6th arena (*Obsidian Spire*) with warm sunlit sandstone, glowing sand-wake trails, and fiery crush scorch rings looks richer and more tactile than Round 1.

## Bugs & Issues (Prioritized)
1. **[Major] Mutual Monolith Anvil Over-Lethality Around Central Obstacles (`v3/src/lib.rs:1165-1195`, `v3-combat.png` → `v3-hud-action.png`):** In our 1v1 match on *Obsidian Spire*, sand dropped from `1387 vs 1341` at `02:58` to `218 vs 286` at `02:55` (**~2,200 grains vaporized in 3 seconds!**). Root cause: when *both* swarms fight around the central diamond monolith, grains from *both* sides have `p.wall_pile > 0.22` simultaneously, awarding both sides 3 blocked wall octants and triggering mutual `MONOLITH ANVIL CRUSH ×6` (~370 DPS = 0.27s TTK) even when neither side has truly pinned the other! Wall-pinning should verify that enemies are pushing **into** the wall (opposing `wall_nx, wall_nz`) rather than merely fighting alongside the same wall, and anvil DPS should be tuned slightly gentler (~160–220 DPS) for more readable crushes.
2. **[Major] Title Menu Card Overflow & Scrollbar at 1280×720 (`v3-title.png`):** Adding the 6th arena (*Obsidian Spire*) inside a 5-column `.arena-grid` pushed it onto a lonely second row, causing `.card` to overflow `720px` vertically with an awkward right-hand scrollbar inside the menu modal. Changing `.arena-grid` to `repeat(3, 1fr)` (two clean rows of 3) and trimming vertical margins will make the entire menu fit crisply at `1280×720` with zero scrollbar!
3. **[Minor] Additive White Spark Blowout on Heavy Crushes (`v3-combat.png`):** When dozens of encirclement sparks erupt simultaneously in one spot, additive blending blows out into a solid flat white cloud behind the central monolith, briefly obscuring the grains underneath. Clamping spark alpha/overdraw or giving sparks warm gold/orange ember cores with shorter peak size will preserve readability during huge crushes.
4. **[Minor] Grain Silhouette Still Slightly Chunky/Pyramidal Up Close:** The 4-tri faceted sand gems boosted FPS nicely, though from `Cam: Low` they read slightly more like floating pyramid shards than granular sand beads; softening specular shading or slightly tightening grain spacing/variation would make dunes feel even more cohesive.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** **`10.8 avg FPS`**, **`8.6 p10 FPS`**, **`4.0 min FPS`** (163 samples; honest HUD readout matching `10–16 FPS` live). A solid +43% p10 FPS gain over Round 1 even while adding floor trails, scorch decals, cursor spires, and 3D vortex halos!
- **Feel:** The 3D camera presets, orbit, dune mounding, and monolith shadows remain uniquely thrilling — tightening the mutual wall-pin check and menu card layout will make `v3` feel rock-solid for Round 3.

## Actionable Recommendations for Next Round (Round 3 Finale)
- **Fix Mutual Wall-Pin Anvil Trigger (`v3/src/lib.rs`):** Only set `is_wall_pinned = true` when enemy grains occupy octants **opposite** the wall (pushing the victim *into* the monolith normal `dot(to_enemy, wall_normal) > 0.25`) AND require true local outnumbered dominance (`enemy_count > friendly_count * 1.25`), plus moderate max anvil DPS so crushes look dramatic over 0.8–1.2s rather than evaporating both armies in 3 seconds!
- **Fix 6-Arena Menu Grid Layout (Zero Scrollbar at 1280×720):** Switch `.arena-grid` to `grid-template-columns: repeat(3, 1fr)` with compact padding so all 6 arenas, SP record, difficulty, timer, and Launch button fit cleanly with zero modal scrollbar.
- **Refine Crush Spark Overdraw & 3D Atmosphere:** Replace blown-out pure-white spark blobs with layered golden-amber/cyan plasma embers (lower additive alpha + varied sizes), add subtle desert wind/dust motes drifting across the 3D diorama, and add a **tactical surge / cursor pulse mechanic** (or camera celebration zoom on match victory) for peak Round 3 Fun Factor!

## Captured Media (`media/round-02/captures/`)
- `v3-title.png`, `v3-mp-setup.png`, `v3-mp-live.png`, `v3-combat.png`, `v3-hud-action.png`, `v3-cam-dramatic.png`, `v3-2v2.png`, `v3-gameplay.mp4` (11.27s, 1280×720, 30fps H.264 `yuv420p`), `v3-report.json`.
