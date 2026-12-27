# Round 01 Review — v2 (PRISM SANDS)

## Hard Gates
- WASM Core: **PASS** — C++17 compiled via Emscripten (`em++ -O3`) to `v2/prism_sands.wasm` (20,848 bytes) + `prism_sands.js`, using zero-copy `HEAPF32` transfer to WebGL2. All spatial-hash physics (`64×40` grid), rounded-OBB/circle collisions, 8-sector encirclement combat, sparks, hotspots, AI, and win conditions execute inside WASM.
- No Particle Pathfinding: **PASS** — Audited `v2/src/sim.cpp` (`step_sim`): grains pull strictly toward `(owner.cx, owner.cy)` with zero pathfinding or steering. Physical barrier collision (`resolveObstacleCollision`) projects along exact geometric normals with tangential sliding friction (`0.96f`). Visually confirmed in `v2-hud-action.png` where crimson sand visibly splits and trails around a circular crystal pillar.
- Encirclement Mechanic: **PASS** — Audited `v2/src/sim.cpp`: each grain computes an 8-sector angular enemy bitmask (`sectorMask`) plus `+1` sector for wall-pinning (`hitWall`), escalating damage from `1.0×` (direct clash) to `2.1×` (3 sectors), `4.0×` (4), `6.5×` (5), up to `9.5×` (6+ sectors), heating trapped grains incandescent white-hot with pulsing overload rings, white plasma sparks, and an unobtrusive `⚡ ENCIRCLEMENT CRUSH ⚡` banner.
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified `1v1 Duel`, `3P FFA`, `4P FFA`, and `2v2 Teams` across 5 arenas (`Prism Split`, `Hourglass Gorge`, `Citadel Ring`, `Twin Pillars`, `Shattered Labyrinth`).
- Single-Player Loop: **PASS** — Full SP menu (mode, arena, 3 AI difficulties: `Chill`/`Tactical`/`Apex`, `localStorage` win streak & arena star progression) → Live HUD → Pause/Restart/Mute → Victory/Defeat stats (`Encirclement %`, streak) → Rematch / Next Arena.
- Multiplayer Loop: **PASS** — Local Multiplayer tab (2P–4P Human/AI toggles; Mouse, Arrows, WASD, IJKL, Gamepads + boost keys) → Live Match with player tags → Persistent session win scoreboard (`mpScores`) → Rematch.
- Clean Build & Serve: **PASS** — `v2/build.sh` exited 0 cleanly; `v2/index.html` loaded `prism_sands.wasm` (`instantiateStreaming`, HTTP 200) and ran all tested SP/MP/2v2 flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Best-in-Class 2.5D Visual Polish:** Visually gorgeous at `1280×720`. Lit spherical crystal sand beads with dynamic Z-height piling, grounded drop shadows, beveled obsidian monoliths casting analytical soft directional shadows, glowing persistent sand trails, and incandescent encirclement overload rings (`v2-combat.png`, `v2-hud-action.png`) look like a commercial indie title.
- **Zero-Clip Broadcast-Ready UI & HUD:** Fits cleanly inside `1280×720` with zero scrollbars; the top dominance bar, crisp player badges, and `⚡ ENCIRCLEMENT CRUSH ⚡` alert positioned below the HUD never obstruct central combat.
- **Complete Progression & Session Features:** Already ships with both SP progression (`wins`, `streak`, `clearedArenas` stars in `localStorage`) and persistent MP session win counts (`mpScores`) on the end scoreboard.
- **Wall-Pin Encirclement Bonus:** Counting wall/monolith contact as an extra entrapment sector rewards pinning enemies against prism obstacles.

## Bugs & Issues (Prioritized)
1. **[Critical] Severe Software-WebGL2 Frame Rate Bottleneck (`v2/js/renderer.js`):** Measured real FPS in headless Chromium SwiftShader at `1280×720` was only **`2.5–2.6 avg FPS` (`1.6–1.7 p10 FPS`, `1.4 min FPS`)** — nearly 8× slower than `v1` and 4× slower than `v3`. Root cause: `FLOOR_FS` and `OBSTACLES_FS` execute full-screen per-pixel SDF ray/shadow loops over up to `32` obstacles on *every single frame* (~17M+ SDF evals/frame at `1152×720`), even though arena floors, obstacle shadows, and monoliths are 100% static during a match! On laptops/integrated GPUs or software WebGL, this makes gameplay sluggish and slows real-time simulation progress (due to `dt <= 0.033` clamp).
2. **[Major] Misleading HUD FPS Counter Clamped at 20 FPS Floor (`v2/js/main.js:693-699`):** `_loop()` clamps `rawDt = Math.min(0.05, ...)` *before* computing `this.fpsAccum += 1 / rawDt`. As a result, when real frame rate drops to `2.5 FPS`, the HUD falsely displays **`20 FPS` / `21 FPS`** (`v2-combat.png`), masking performance issues from players and testers.
3. **[Minor] Wrong Winner Title Color in 2v2 Team Battle (`v2/js/main.js:646`):** In `2v2` mode, `winner === 1` represents **Team 2 (Amber & Violet, players 2 & 3)**, but `this.goTitle.style.color = FACTION_COLORS[winner].hex` colors "TEAM 2 VICTORY" in **Crimson (`FACTION_COLORS[1]`, which belongs to Team 1!)** instead of Amber (`FACTION_COLORS[2]`).
4. **[Minor] 2v2 HUD Bar Interleaves Team Members Only Visually Fine, No Aggregate Team Total:** In `2v2`, individual player cards (`P1 [T1]`, `AI2 [T1]`, `AI3 [T2]`, `AI4 [T2]`) are nicely grouped left-vs-right, but showing combined Team 1 vs Team 2 totals alongside individual counts would make team standings faster to read at a glance.
5. **[Minor] Letterboxed Canvas Side Margins (`1152×720` inside `1280×720`):** Because the arena aspect ratio is `16:10` (`1280×800`), `16:9` displays have `64px` dark bars on left/right. Minor, though adapting world aspect or framing those edges cleanly could maximize screen real estate.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** `2.6 avg FPS` (`1.6 p10 FPS`, `1.4 min FPS`) during initial 1v1 test; `2.5 avg FPS` during active combat (`v2-report.json`).
- **Tactile Feel:** Once swarms collide (`v2-combat.png`, `v2-hud-action.png`), the physics, barrier splitting, glowing sand trails, and incandescent encirclement rings feel *incredible* — fixing the static floor/monolith shader bottleneck is the single highest-leverage change in the entire competition and will immediately unlock `v2`'s full 60 FPS potential.

## Actionable Recommendations for Next Round
- **Pre-Bake Static Floor, Shadows & Monoliths into Offscreen FBOs (Top Priority!):** Render `FLOOR_FS` (minus dynamic trail/border glow) and `OBSTACLES_FS` *once* when an arena loads (or resizes) into cached WebGL2 textures, then blit them cheaply each frame. This will eliminate >90% of per-frame fragment shader cost and push `v2` from ~2.5 FPS to 25–60 FPS even on software/integrated GPUs!
- **Fix HUD FPS Calculation:** Measure `fps` from the unclamped `(now - this.lastFrameTime) / 1000` delta while keeping `simDt` clamped to `0.033`.
- **Fix 2v2 Team 2 Victory Title Color:** Map `winner === 1` in `2v2` to Team 2's color (`#ffc43d` Amber or a Team 2 gradient) instead of `FACTION_COLORS[1]` (Crimson).
- **Add Live Match Juice & Tactical Feedback:** Consider adding subtle on-canvas crush multiplier callouts (`×4`, `×9` at hotspots) or a brief camera zoom/pulse on elimination, plus combined Team 1 vs Team 2 sand totals in `2v2` HUD.
- **Optional Dynamic Lighting / Quality Toggle:** Expose a `High / Fast` graphics toggle (e.g., half-res trail FBO + baked floor) so even low-power devices stay locked at 60 FPS.

## Captured Media (`media/round-01/captures/`)
- `v2-title.png`, `v2-mp-setup.png`, `v2-mp-live.png`, `v2-combat.png`, `v2-hud-action.png`, `v2-2v2-citadel.png`, `v2-gameplay.mp4` (15.57s, 1280×720, 30fps H.264 `yuv420p`), `v2-report.json`.
