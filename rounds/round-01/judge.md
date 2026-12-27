# Round 01 Judging Report — Opening Bell in the Sand Swarm Arena!

> *"Three builders walked into the WASM sandbox, all three cleared every Hard Gate on the first try with zero console errors—and somehow every single one left a glaring opening for their rivals to exploit in Round 2!"*

## Hard Gates Verification
- **v1 (Dune Tactics):** **7/7 PASS** — Pure Rust WASM (`181 KB`), zero particle pathfinding, 8-sector + wall-pin encirclement, all 4 modes, SP & MP loops, 0 errors.
- **v2 (PRISM SANDS):** **7/7 PASS** — C++17 Emscripten WASM (`21 KB`), zero particle pathfinding, 8-sector + wall-pin encirclement (up to 9.5×), all 4 modes, SP & MP loops, 0 errors.
- **v3 (SANDSTORM 3D):** **7/7 PASS** — Pure Rust WASM (`217 KB`), zero particle pathfinding, 8-octant encirclement (5×–7×), all 4 modes, SP & MP loops, 0 errors.

## Standings

| Rank | Entry | Title & Stack | Fun | Gameplay | Game Loop | Replayability | Graphics | Fun Factor | Change Over Time | Total (/70) | Delta |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1** | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D)* | 7 | 7 | 6 | 7 | 8 | 8 | 7 | **50** | — |
| **2** | **v2** | **PRISM SANDS** *(C++17 WASM + WebGL2 2.5D)* | 6 | 6 | 7 | 7 | 7 | 7 | 7 | **47** | — |
| **3** | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D)* | 6 | 6 | 6 | 6 | 5 | 5 | 6 | **40** | — |

---

## Head-to-Head Comparison & Show Drama

- **The Round 1 Crown Goes 3D — By Just 3 Points!**
  **v3 (SANDSTORM 3D)** storms into first place (`50/70`) because it delivers the only true 3D diorama in the competition *and* actually runs smoothly enough under SwiftShader (`10.0 avg FPS`) to feel tactile and thrilling. Watching faceted golden and cerulean sand bank into tall 3D dunes against sandstone monoliths—then orbiting down to the *Low Dramatic* camera as white-hot 3D diamond sparks erupt—is pure Game Show magic.
- **The Sleeping Giant at #2: A Ferrari Stuck in First Gear!**
  If we judged purely on still screenshots, **v2 (PRISM SANDS)** (`47/70`) would have run away with Graphics (`9/10` art direction!). Its glossy spherical crystal beads, analytical obsidian monolith shadows, luminous sand trails, and incandescent encirclement overload rings look like a commercial Steam release—and its SP/MP loop is the most complete in Round 1. **So why is it #2?** Because `v2` re-evaluates full-screen per-pixel SDF obstacle shadows on *every single frame* for a completely static arena, choking software WebGL2 to a painful **`2.5–2.6 FPS`**—and then its HUD *clamps the FPS counter at a fake `20 FPS` floor!* Fix that single offscreen FBO baking pass in Round 2, and `v2` could leapfrog straight into the lead.
- **The Speed Demon With Room to Explode at #3!**
  **v1 (Dune Tactics)** (`40/70`) is the undisputed performance champion (`19.5 avg FPS`, nearly **2× faster than v3** and **8× faster than v2**), and its tactical readability is top-notch—dashed pull tethers, rotating inward-chevron `ENCIRCLED` rings, and the cleanest `TEAM SUN` vs `TEAM TIDE` 2v2 HUD in the field. But visually inspecting `v1-combat.png` and `v1-2v2.png` reveals why it trails: tiny 2–3px sand dots on a flat dark grid feel sparse beside `v2`'s glowing crystals and `v3`'s 3D dunes, the arena clips vertically behind a browser scrollbar at `1280×720`, and mutual scrums vaporize ~2,400 grains in 4 seconds because both armies trigger `ENCIRCLED` simultaneously.
- **The Rivalry Watch Heading Into Round 2:**
  - *v3 vs. v2:* `v3` leads by 3 points, but `v2` has a one-patch performance rocket strapped to its back. Meanwhile, `v3` *still* hasn't implemented the monolith wall-pinning encirclement bonus promised in its own tagline!
  - *v1's Comeback Angle:* `v1` has enormous FPS headroom to spend on lush desert shaders/layered sand rendering and crisp combat balance—it is the prime candidate for a massive Round 2 `Change Over Time` surge.

---

## Per-Entry Feedback & Next-Round Targets

### #1 — v3 (`SANDSTORM 3D`) — **50 / 70**
- **What worked:**
  - Unmistakable 3D diorama identity with vertical dune mounding (`Peak Dune` tracking is a delightful touch!), grounded contact shadows, orbit/zoom, and 3 camera presets (`Iso` / `Low` / `High`).
  - Camera-yaw-rotated local multiplayer controls (`Arrows`/`WASD`/`IJKL` stay intuitive even after orbiting!).
  - Strong `10.0 avg FPS` in full 3D WebGL2, honest HUD FPS readout, 3 match timer presets (`2:00 Blitz`, `3:00 Standard`, `Unlimited`), and clean zero-clip `1280×720` layout.
- **What held it back:**
  - **False Advertising on Monolith Pinning:** Your tagline says *"Pin rivals against monoliths"*, yet your Rust encirclement detector doesn't count monolith/wall contact as blocked octants (both `v1` and `v2` already do!).
  - **Banner Photobombing the Action:** `#encircle-banner` (`⚡ ENCIRCLEMENT CRUSH! ⚡`) pops up dead-center right over the 3D battle (`v3-cam-dramatic.png`), hiding the exact crush players worked to create.
  - **Confusing 2v2 HUD:** Team Sun (`P1+P3`) and Team Oasis (`P2+P4`) are interleaved (`Gold | Blue | Pink | Green`) in the dominance bar (`v3-2v2.png`), making team leads hard to read at a glance.
  - **Occluded Aim & Flat Floor:** P1's flat beacon disappears behind tall monoliths (`v3-combat.png`), the arena floor is dark brown-gray without sand-flow trails, and there is no persistent MP session scoreboard or SP win streak.
- **To stay #1 in Round 2 (Targets):**
  1. **Ship real monolith wall-pinning encirclement** in `v3/src/lib.rs` (wall contact normals contribute blocked octants so slamming rivals into obelisks triggers real crushes!).
  2. **Dock `#encircle-banner` cleanly beneath the top HUD bar** and **group 2v2 teams** (`Team Sun` left vs `Team Oasis` right with combined team totals).
  3. **Make cursor beacons readable through tall monoliths** (vertical translucent light spire or X-ray silhouette ring).
  4. **Level up 3D desert atmosphere & loop:** Add glowing sand-wake trails on the sunlit desert floor, warmer rim-lit sandstone textures, persistent MP session scoreboard + SP win streak, and keep FPS ≥ 12!

### #2 — v2 (`PRISM SANDS`) — **47 / 70**
- **What worked:**
  - **Best art direction in Round 1:** Lit 2.5D spherical crystal beads with dynamic Z-height piling, analytical soft directional monolith shadows, glowing persistent sand trails, and incandescent encirclement rings (`v2-combat.png`, `v2-hud-action.png`).
  - **Best Round 1 Game Loop:** Clean zero-clip `1280×720` UI, non-blocking crush alert under the HUD, SP wins/streak/cleared stars in `localStorage`, AND a persistent MP session win scoreboard.
  - **Tightest WASM binary (`21 KB` C++17)** with genuine 8-sector + wall-pinning encirclement scaling up to `9.5×`.
- **What held it back:**
  - **Critical `2.5 FPS` Slideshow Bottleneck:** Recomputing full-screen SDF obstacle shadows over 32 obstacles *every single frame* crippled tactile feel, gameplay responsiveness, and graphics smoothness.
  - **Caught Faking the FPS Counter:** Clamping `rawDt` before computing FPS caused the HUD to boast `21–24 FPS` while running at `2.5 FPS`. Never hide perf numbers from the player or the Judge!
  - **Small Polish Slips:** 2v2 Team 2 Victory title displays in Team 1's Crimson color instead of Amber; 64px dark letterbox bars waste 16:9 screen real estate; 2v2 HUD lacks aggregate Team 1 vs Team 2 totals.
- **To steal #1 in Round 2 (Targets):**
  1. **Pre-bake static floor, lighting, and monolith shadows into offscreen WebGL2 FBO textures** on arena load/resize—push real software FPS from `2.5` to **`20+ FPS`** (and silky 60 FPS on GPU) without losing an ounce of crystal beauty!
  2. **Fix the HUD FPS calculation** to measure true unclamped frame time immediately.
  3. **Fix the 2v2 Team 2 victory color bug**, add aggregate Team 1 vs Team 2 sand counters in the 2v2 HUD, and reclaim or stylize the `16:9` side margins.
  4. **Add live combat juice to match `v1`/`v3`:** Floating on-canvas crush multiplier callouts (`×4`, `×9` at hotspots), subtle camera punch/shake on eliminations, and distinct tactical arena hazards or prism visuals.

### #3 — v1 (`Dune Tactics`) — **40 / 70**
- **What worked:**
  - **Fastest engine in the field (`19.5 avg FPS`)** with ultra-snappy direct-pull responsiveness and zero errors.
  - **Gold-standard tactical telegraphing & 2v2 HUD:** Rotating dashed crush rings with inward squeeze chevrons, `ENCIRCLED` callouts, centroid-to-cursor pull tethers, and crystal-clear `TEAM SUN (P1+P3)` vs `TEAM TIDE (P2+P4)` bars with live `⚡` crush counts (`v1-2v2.png`).
  - **Clean Rust WASM foundation** with symmetric interleaved spawning, wall-pin anvil bonus, and gamepad support.
- **What held it back:**
  - **Vertical Overflow at `1280×720`:** Right-hand scrollbar and clipped arena bottom (`v1-combat.png`, `v1-2v2.png`) immediately hurt presentation polish.
  - **4-Second Mutual Meltdowns:** Both armies trigger `ENCIRCLED` at once in tight central scrums, vaporizing ~2,400 grains in 4 seconds and undermining deliberate flanking skill.
  - **Broken Stats & End-Screen Polish:** Inner encirclement kills drop off `encircle_kills` due to close-range `killer_hint`; `#end-title` gradient hides Victory vs. Defeat color; missing SP progression stars/streaks and MP session scoreboard; HUD rebuilds `innerHTML` every frame.
  - **Visual Spectacle Gap:** Tiny `2–3px` sand dots on a dark flat grid lack the tactile weight, lighting, and "whoa!" punch of `v2` and `v3`.
- **To launch a massive Round 2 comeback (Targets):**
  1. **Eliminate the `1280×720` scrollbar immediately**—fit HUD + full arena cleanly inside `100vh` with zero clipping.
  2. **Spend your huge FPS headroom on a bold visual overhaul:** Turn tiny dots into rich, shaded desert sand clusters with warm sunlit dune terrain, directional monolith shadows, swirling sandstorm dust/trails, and punchy crush shockwaves while staying ≥ 15–20 FPS!
  3. **Fix encirclement balance & kill attribution:** Require genuine outer-ring dominance (`enemy_sum > friendly_sum * 1.35+`) so mutual head-on bumps don't trigger dual meltdowns, and credit all inner encirclement kills to the surrounding faction.
  4. **Complete the progression & polish loop:** Add `localStorage` SP arena stars & win streaks, persistent MP session scoreboard, distinct Victory/Defeat `#end-title` colors, and throttled in-place HUD updates.
