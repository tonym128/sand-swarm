# Round 01 Review — v3 (SANDSTORM 3D)

## Hard Gates
- WASM Core: **PASS** — Pure Rust (`wasm32-unknown-unknown`, zero external crates) compiling to `v3/sandstorm.wasm` (217,561 bytes). All spatial-hash granular physics (`54×36` grid), 3D dune height mounding, oriented sandstone monolith & cylinder collisions, octant-based encirclement combat, 3D sparks, shockwave rings, tactical AI, and win conditions execute natively in WASM with zero-copy linear memory export buffers.
- No Particle Pathfinding: **PASS** — Audited `v3/src/lib.rs` (`step`): every particle pulls strictly toward `(PLAYERS[owner].cursor_x, PLAYERS[owner].cursor_z)` with zero pathfinding or obstacle steering. Grains physically bank up in 3D height (`p.y` rising up to `6.2m`) against monolith walls and slide/spill around corners purely from granular separation pressure (`v3-combat.png`, `v3-mp-live.png`).
- Encirclement Mechanic: **PASS** — Audited `v3/src/lib.rs`: fast 8-octant enemy bitmask (`octant_from_vec`) distinguishes direct clash (`20 + 3.5*n` DPS), partial flank/opposite pinch (`68 + 9*n` DPS, ~3.5×), and full encirclement (`130 + 16*n` DPS, ~6×), erupting with 3D diamond spark fountains, expanding shockwave rings, screen shake, and `⚡ ENCIRCLEMENT CRUSH! ⚡` banner (`v3-cam-dramatic.png`).
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified `1v1 Duel`, `3P Free-For-All`, `4P Free-For-All`, and `2v2 Team Battle` (`Team Sun` vs `Team Oasis`) across 5 3D diorama arenas and 3 match timer presets (`2:00 Blitz`, `3:00 Standard`, `Unlimited`).
- Single-Player Loop: **PASS** — Complete Title/Setup (mode, 5 3D arenas with `localStorage` cleared stars, 3 AI difficulties, timer options) → Live 3D Match with orbit/zoom/3 camera presets (`V`) → Results table (Control, Sand Left, Encircle Kills, Clash Kills, Peak Dune height!) → Rematch / Next Arena / Setup.
- Multiplayer Loop: **PASS** — Local Multiplayer tab (2–4P Human/AI toggles; Mouse 3D floor raycast, Arrows, WASD, IJKL — keyboard vectors rotated cleanly by `renderer.camYaw`!) → Live Match → Results → Rematch.
- Clean Build & Serve: **PASS** — `v3/build.sh` exited 0 with 0 warnings; `v3/index.html` loaded `sandstorm.wasm` cleanly and ran all tested SP/MP/2v2/camera flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Unmistakable 3D Diorama "Whoa!" Factor:** Only true 3D entry in the competition — angled sunlit diorama with smooth orbit (`Right-Drag`/`Q`/`E`), zoom, and 3 camera presets (`Iso`, `Low`, `High`). Watching faceted sand physically mound into tall 3D dunes against sandstone monoliths and erupt with white-hot 3D spark fountains during encirclements (`v3-cam-dramatic.png`) is genuinely thrilling!
- **Camera-Aligned Local Multiplayer Controls:** Keyboard cursor inputs (`Arrows`/`WASD`/`IJKL`) automatically transform by `renderer.camYaw` (`v3/main.js:244`), so controls stay intuitive even after orbiting the 3D camera.
- **Solid WebGL2 Software Performance:** Averaged **`10.0 FPS`** (`6.0 p10 FPS`, `12–17 FPS` peak) under headless SwiftShader — **4× faster than `v2`** while rendering a full 3D lit scene with shadows, sparks, and rings!
- **Great Match Customization & Stats:** Includes Blitz / Standard / Unlimited (Annihilation) match timers and tracks fun 3D-specific stats like `Peak Dune` height on the post-match table.

## Bugs & Issues (Prioritized)
1. **[Major] Encirclement Banner Obstructs Center-Screen Combat (`v3/style.css`, `v3-cam-dramatic.png`):** `#encircle-banner` (`⚡ ENCIRCLEMENT CRUSH! ⚡`) pops up dead-center right on top of the main 3D battle where the player is trying to aim and watch the crush unfold. Moving it upward directly beneath the top HUD bar (like `v2`) will immediately keep the 3D diorama clear.
2. **[Major] 2v2 HUD Sand Bar & Chips Interleave Teams (`v3/main.js:158-174`, `v3-2v2.png`):** In `2v2`, player indices are `P0 (Sun), P1 (Oasis), P2 (Sun), P3 (Oasis)`, so the dominance bar renders `[Gold | Blue | Pink | Green]` interleaved instead of grouping Team Sun (`P0+P2`) on the left and Team Oasis (`P1+P3`) on the right. Makes it very hard to read who is winning a team battle at a glance!
3. **[Major] No Wall-Pinning Encirclement Bonus (`v3/src/lib.rs:1060-1085`):** Unlike `v1` and `v2`, `v3`'s octant encirclement detector does not count monolith/wall contact (`wall_hit`) as blocking an escape sector — even though `v3`'s tagline explicitly says *"Pin rivals against monoliths. Encircle & crush from the outside."* Adding wall/monolith normal sectors into `enemy_octants` will make pinning enemies against 3D monoliths pay off mechanically as advertised!
4. **[Minor] No Persistent MP Session Scoreboard or SP Win Streak:** `v3` persists cleared arenas (`sandstorm3d_cleared`), but lacks an MP session win tally across rematches and SP win-streak tracking.
5. **[Minor] P1 Cursor Beacon Can Occlude Behind Tall Monoliths (`v3-combat.png`):** At angled 3D perspective, when the player moves their beacon right behind a tall monolith (`height = 10.5`), the flat floor ring gets hidden behind the wall, making it briefly hard to see where P1's cursor is pulling. Rendering a subtle X-ray/silhouette beacon ring or taller light-beam spire when behind obstacles would improve aim clarity.
6. **[Minor] HUD Rebuilds `innerHTML` Every 80ms (`v3/main.js:158-174`):** Minor DOM churn; updating bar widths and text nodes in place is cleaner.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** `10.0 avg FPS`, `6.0 p10 FPS`, `2.6 min FPS` (139 samples; HUD accurately reflects `9–17 FPS` with no misleading clamp!).
- **Tactile Feel & Readability:** 3D dune mounding against monoliths feels uniquely physical and fun. One subtle visual opportunity: the faceted sand grains look slightly chunky/triangular at close range (`v3-cam-dramatic.png`) and the desert floor is quite dark brown-gray — warmer sunlit desert lighting, richer sandstone texture/detail on monolith tops, and glowing sand wake trails on the floor would make the 3D diorama pop even harder!

## Actionable Recommendations for Next Round
- **Implement Real Monolith Wall-Pin Encirclement:** In `v3/src/lib.rs`, when `wall_hit` is true (or near an obstacle normal), set the corresponding blocked octant(s) in `enemy_octants` (or add `+2` virtual blocked octants when enemy contact exists) so pinning rivals against monoliths genuinely triggers `ENCIRCLEMENT CRUSH`!
- **Move `#encircle-banner` Out of Center-Screen:** Dock it cleanly beneath the top HUD bar so it celebrates crushes without covering the centerpiece 3D battle.
- **Group 2v2 Teams in HUD Dominance Bar:** Sort `2v2` segments and chips by team (`Team Sun [P1+P3]` on the left vs `Team Oasis [P2+P4]` on the right) with combined team totals.
- **Add Cursor Visibility Through Tall Monoliths:** Add a translucent vertical beacon beam or depth-independent cursor outline so players never lose track of their pull target behind tall walls.
- **Elevate 3D Desert Lighting, Trails & MP Session Scoreboard:** Add subtle sand-flow trails on the arena floor, warmer sunlit sandstone contrast / rim lighting on monoliths, a subtle floating encirclement danger glow directly on trapped dunes, and a persistent MP session win scoreboard + SP win streak.

## Captured Media (`media/round-01/captures/`)
- `v3-title.png`, `v3-mp-setup.png`, `v3-mp-live.png`, `v3-combat.png`, `v3-hud-action.png`, `v3-cam-dramatic.png`, `v3-2v2.png`, `v3-gameplay.mp4` (10.97s, 1280×720, 30fps H.264 `yuv420p`), `v3-report.json`.
