# Round 02 Judging Report — The Escalation & The Lead Change!

> *"The Ferrari broke out of first gear, the Speed Demon grew a whole new 2.5D desert skin, and the defending 3D Champ fought off a two-front ambush—leaving a razor-thin 4-point sprint into the Grand Finale!"*

## Hard Gates Verification
- **v1 (Dune Tactics):** **7/7 PASS** — Pure Rust WASM (`247 KB`), zero particle pathfinding, `1.4×` outer-ring encirclement + 100% verified kill attribution, all 4 modes, 6 arenas, SP & MP loops, 0 errors.
- **v2 (PRISM SANDS):** **7/7 PASS** — C++17 Emscripten WASM (`23 KB`), zero particle pathfinding, 8-sector + wall-pin encirclement + pre-baked WebGL2 FBOs, all 4 modes, 6 arenas, SP & MP loops, 0 errors.
- **v3 (SANDSTORM 3D):** **7/7 PASS** — Pure Rust WASM (`230 KB`), zero particle pathfinding, new Monolith Anvil Wall-Pin encirclement (`×6`), all 4 modes, 6 arenas, SP & MP loops, 0 errors.

## Standings

| Rank | Entry | Title & Stack | Fun | Gameplay | Game Loop | Replayability | Graphics | Fun Factor | Change Over Time | Total (/70) | Delta |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1** | **v2** | **PRISM SANDS** *(C++17 WASM + WebGL2 2.5D)* | 8 | 7 | 8 | 8 | 9 | 9 | 9 | **58** | **+11** |
| **T-2** | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D 2.5D)* | 8 | 8 | 8 | 7 | 7 | 7 | 9 | **54** | **+14** |
| **T-2** | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D)* | 8 | 7 | 7 | 8 | 8 | 8 | 8 | **54** | **+4** |

---

## Head-to-Head Comparison & Show Drama

- **NEW LEADER — THE FERRARI IS UNLEASHED! (`v2: 47 → 58`, +11)**
  We challenged **v2 (PRISM SANDS)** to bake its static arena floor and 32-obstacle analytical shadows into offscreen WebGL2 FBOs—and it delivered the engineering comeback of the season! Real SwiftShader FPS catapulted **5.3×–6.2×** (`2.6 avg / 1.6 p10` → **`13.8 avg / 10.0 p10`**, peaking at `18.8 FPS`, overtaking `v3`!), the fake `20 FPS` HUD clamp is gone for good, the arena expanded to glorious full-bleed `16:9`, and *Prism Crucible* (`v2-combat.png`) looks like an award-winning indie trailer. **Why isn't `v2` running away with the trophy already?** Because `9.5×` crush scaling without local dominance still melts ~2,440 grains in 4 seconds, 4 `×9.5 CRUSH!` pills pile on top of each other, and top-edge sand sneaks under the floating HUD bar.
- **BIGGEST COMEBACK OF THE SEASON! (`v1: 40 → 54`, +14)**
  Take a bow, **v1 (Dune Tactics)**! Dead last after Round 1, `v1` fixed **every single Round 1 bug** (zero-clip `720===720` layout, 100% verified encirclement kill attribution, and the **only** Round 2 contender that solved mutual-scrum over-melting via its `1.4×` dominance check!), transformed flat 3×3 dots into chunky bevel-lit 2.5D sunlit desert sand with pre-baked soft monolith shadows, invented **Tactical Focus Pinch**, AND somehow got **56% faster (`30.5 avg FPS`)**! That +14 point explosion rockets `v1` straight into a **tie for #2**—and makes it our Round 2 **Gameplay & Evolution leader!**
- **THE DEFENDING CHAMP STILL LURKS JUST 4 POINTS BACK! (`v3: 50 → 54`, +4)**
  **v3 (SANDSTORM 3D)** answered every Round 1 callout: real **Monolith Anvil Crush (`×6`)**, unobstructed docked crush banner, crisp grouped `TEAM SUN vs TEAM OASIS` 2v2 HUD, tall X-ray cursor spires you never lose behind monoliths, luminous floor trails + scorch decals, and a +43% p10 FPS lift (`10.8 avg / 8.6 p10`). What cost `v3` the #1 spot? Two self-inflicted wounds: central monolith brawls award wall-pin bonuses to *both* sides simultaneously (~2,200 grains vaporized in 3 seconds!), adding a 6th arena into a 5-column grid introduced a bright vertical scrollbar on the title modal (`v3-title.png`), and additive white spark blobs briefly blind the center of big crushes (`v3-combat.png`).
- **THE ROUND 3 GRAND FINALE SETUP:**
  Only **4 points** separate 1st from a deadlocked 2nd! Every single entry can still win the Season Championship—`v2` holds the visual throne, `v1` holds the Gameplay & 30-FPS speed crown, and `v3` holds the incomparable 3D diorama spectacle. Round 3 will be decided by **combat pacing mastery, signature active micro-skill, zero visual clutter, and Grand Finale polish!**

---

## Per-Entry Feedback & Round 3 Grand Finale Targets

### #1 — v2 (`PRISM SANDS`) — **58 / 70 (+11)**
- **What worked:**
  - **5.3×–6.2× FPS Breakthrough:** Pre-baked static WebGL2 FBOs + single-pass crystal bead shading unlocked `13.8 avg / 10.0 p10` SwiftShader FPS (peaking `18.8 FPS`) while looking *even better* in full-bleed `16:9` (`v2-combat.png`, `v2-2v2.png`).
  - **100% Honest Telemetry & Clean Loop:** Fake 20-FPS floor removed, Team 2 Amber victory color fixed, aggregate `TEAM 1 2000` vs `TEAM 2 2000` 2v2 HUD added, 6th arena (*Prism Crucible*) & 3 timers live, and `FX: Ultra / Fast` toggle shipped.
  - **Unmatched 2.5D Visual Polish (`9/10`):** Glowing crystal wakes, spherical normal-lit beads, analytical shadows, prism shatter shockwaves, and camera zoom punches deliver the highest Graphics & Fun Factor in Round 2.
- **What held it back:**
  - **4-Second `9.5×` Scrum Meltdowns:** `~805 DPS` (`0.12s TTK`) without checking local enemy dominance (`enemyNear > friendlyNear`) causes tight wraps to vaporize ~2,440 grains in 4 seconds (`v2-combat.png` → `v2-hud-action.png`).
  - **Cluttered Overlapping Callout Pills:** Four `×9.5 CRUSH!` pills stack right on top of each other in `v2-combat.png`.
  - **HUD Safe-Zone Overlap:** Top-edge grains drift behind the floating top HUD bar (`v2-2v2.png`).
  - **No Active Cursor Micro-Skill:** Unlike `v1`'s Focus Pinch, cursor play has no cooldown-gated active burst decision yet.
- **To win the Season Championship in Round 3 (Targets):**
  1. **Master Encirclement Pacing (`v2/src/sim.cpp`):** Require local outnumbered dominance before escalating past `3×`, cap peak crush around `5.5×–6.5×`, and visually tier `FLANK ×2.5` / `WALL PIN ×4.5` / `CRUSH ×6!` so big surrounds last an exhilarating 1–2 seconds.
  2. **De-cluster hotspot pills** (merge within `110px`, max 2 crisp badges on screen) and **enforce top HUD safe margin (`y >= 62`)** so no grains ever hide behind the scoreboard.
  3. **Ship a signature Round 3 active cursor skill** (e.g., cooldown-gated **Prism Focus / Gravity Surge** with a glowing radial ring around the cursor — pure direct-pull multiplier, zero pathfinding) + **Grand Finale victory slow-mo / prism shatter climax** to push Graphics & Fun Factor toward 10!

### T-#2 — v1 (`Dune Tactics`) — **54 / 70 (+14 — Round 2 Most Improved!)**
- **What worked:**
  - **Best Gameplay Balance & Attribution in Round 2 (`8/10`):** `1.4×` outer-ring enemy dominance cleanly eliminated mutual 4-second meltdowns (`1431 vs 1490` at 6s in `v1-combat.png`), and `cell_owner_count` achieved 100% verified kill attribution (zero dropped kills!).
  - **Insane Rust WASM Engineering (`30.5 avg FPS`):** Upgraded from flat 3×3 dots to chunky 5×5 bevel-lit 2.5D sand beads, pre-baked sunlit wind-rippled desert dunes, and soft directional monolith shadows while jumping **+56% faster**!
  - **Clean Sweep of Every R1 Bug:** Zero-clip `1280×720` (`720===720`), SP stars/streaks, MP session scoreboard, 6th arena (*The Twin Caldera*), 3 timers, honest FPS, throttled HUD, fixed Victory/Defeat colors, and new **Focus Pinch** mechanic.
- **What held it back:**
  - **Passive Focus Pinch:** Holding Left-Click/Shift for `1.32×` pull has no stamina/cooldown tradeoff or dramatic glowing cursor feedback, so optimal play is just holding click constantly.
  - **Brisk Frontal Direct Clash TTK:** Head-on clashes still chew through swarms in ~12–14s; trimming direct clash DPS ~25% will make flanking and encirclement feel even more decisive.
  - **Minor Visual Ceilings vs `v2`/`v3`:** Faint empty pill outline at top-center of `v1-combat.png` when crush ticker is idle; dark `16:10` side margins inside `1280×720`; needs one unforgettable "whoa!" desert spectacle layer to threaten `v2` & `v3` in Graphics/Fun Factor.
- **To pull off the Ultimate Underdog Championship in Round 3 (Targets):**
  1. **Turn Focus Pinch into a true risk-reward Tactical Surge:** Add a regenerating stamina/momentum arc right around the player's cursor (e.g., 2.5s high-intensity pull burst + glowing golden vortex trail + sonic whoosh, zero pathfinding) so timing the snap-shut crush feels heroic!
  2. **Widen the Clash-vs-Encirclement Gap:** Trim direct head-on clash DPS ~25% so frontal battles hold tension while flanks & wall-pins create dramatic swings.
  3. **Deliver Grand Finale Desert Polish:** Hide the empty crush ticker cleanly when idle, expand to full-bleed `16:9` (or richly framed carved sandstone borders), add drifting desert wind dust motes + victory slow-mo shockwave burst, and keep your untouchable **25–30+ FPS** crown!

### T-#2 — v3 (`SANDSTORM 3D`) — **54 / 70 (+4)**
- **What worked:**
  - **Real Monolith Anvil Crushes + Unobstructed 3D Combat:** Barrier normals now trigger `⚡ MONOLITH ANVIL CRUSH! ×6 ⚡`, the crush banner sits cleanly under the top HUD, and 2v2 teams (`TEAM SUN` vs `TEAM OASIS`) are clearly grouped with combined totals (`v3-2v2.png`).
  - **Awesome 3D UX Upgrades:** Tall glowing X-ray cursor spires solve tall-monolith occlusion cleanly, luminous floor trails + ember scorch decals add rich spatial storytelling, and 4-tri gems + 2-tri radial shadows lifted p10 FPS by **+43% (`10.8 avg / 8.6 p10`)**.
  - **Complete Loop Additions:** 6th 3D arena (*Obsidian Spire*), SP streak/wins, and persistent MP session scoreboard are all live.
- **What held it back:**
  - **Mutual Wall-Pin Meltdowns (`~2,200` grains in 3s!):** Any grain touching the central monolith (`wall_pile > 0.22`) gets 3 blocked octants even when both armies fight side-by-side along the same wall, triggering mutual `×6` meltdowns (`v3-combat.png` → `v3-hud-action.png`).
  - **Title Modal Scrollbar Regression (`v3-title.png`):** Dropping the 6th arena into a 5-column grid created a lonely row 2 and forced a bright white scrollbar inside the title modal!
  - **Additive White Spark Blowout (`v3-combat.png`):** Stacked white sparks wash out into a flat white blob obscuring combat behind the central monolith, and close-up triangular shards still look slightly jagged.
- **To reclaim the Crown in Round 3 (Targets):**
  1. **Fix Directional Monolith Wall-Pinning (`v3/src/lib.rs`):** Only trigger wall-pin anvil bonus when enemies actively push **into** the monolith normal (`dot(to_enemy, wall_normal) > 0.25`) AND hold local outnumbered dominance (`enemy_count > friendly_count * 1.25`), toning peak anvil DPS to a crisp, readable ~0.8–1.2s crush!
  2. **Eliminate the Title Modal Scrollbar:** Change `.arena-grid` to `repeat(3, 1fr)` (two balanced rows of 3) with tight spacing so the entire menu fits cleanly at `1280×720`.
  3. **Fix Spark Overdraw & Elevate 3D Finale Magic:** Replace pure-white additive spark clouds with layered gold/amber/cyan embers, soften grain shading so dunes look lush from `Cam: Low`, add drifting 3D desert wind motes + a cooldown-gated **Sandstorm Surge / Beacon Pull Burst** (pure direct pull, zero pathfinding) + dramatic **victory camera orbit/slow-mo**, and push SwiftShader FPS toward `14+`!
