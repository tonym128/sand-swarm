# Round 04 & 4-Way Grand Finale Judging Report — THE WILDCARD UPSET OF THE CENTURY!

> *"Three battle-hardened veterans spent three brutal rounds forging masterpieces in Rust and C++—and then a brand-new programming language walked through the furnace doors, rewrote its own granular physics in a single Catch-Up Round, and stole the Season Championship by ONE SINGLE POINT!"*

## Hard Gates Verification — All 4 Finalists
- **v4 (BLOODFORGE: Crucible Ascended):** **7/7 PASS** — 100% genuine **Blood `0.0.24` → `39 KB` zero-import WASM**, zero particle pathfinding, unbiased simultaneous deferred combat + directional wall-pinning (`dot_w > 0.28`) + Blood Siphon combo, all 4 modes, 7 arenas, SP & MP loops, 0 errors at **`15.3 avg / 10.0 p10` FPS** (17–20 FPS live!).
- **v2 (PRISM SANDS):** **7/7 PASS** — C++17 Emscripten WASM (`35 KB`), zero particle pathfinding, 4-tier dominance encirclement + Prism Surge, all 4 modes, 7 arenas, SP & MP loops, 0 errors at steady `15 FPS` WebGL2.
- **v3 (SANDSTORM 3D):** **7/7 PASS** — Pure Rust WASM (`232 KB`), zero particle pathfinding, directional monolith anvil pinning (`dot_w > 0.28`) + Sandstorm Surge, all 4 modes, 6 3D arenas, SP & MP loops, 0 errors.
- **v1 (Dune Tactics):** **7/7 PASS** — Pure Rust WASM (`279 KB`), zero particle pathfinding, `1.4×` dominance encirclement + 100% kill attribution + Tactical Surge, all 4 modes, 7 full-bleed 16:9 arenas, SP & MP loops, 0 errors at #1 solo speed.

---

## 🏆 FINAL 4-WAY SEASON STANDINGS

| Final Rank | Entry | Title & Tech Stack | Fun | Gameplay | Game Loop | Replayability | Graphics | Fun Factor | Change Over Time | Final Total (/70) | Full Season Arc |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 🏆 **1** | **v4** | **BLOODFORGE: Crucible Ascended** *(Blood WASM + WebGL2 2.5D)* | 9 | **10** | 9 | 9 | 9 | **10** | **10** | **66** | **57 → 66 (+9 Catch-Up!)** |
| 🥈 **2** | **v2** | **PRISM SANDS** *(C++17 WASM + WebGL2 2.5D)* | 9 | 9 | 9 | 9 | **10** | **10** | 9 | **65** | **47 → 58 → 65 (+18)** |
| 🥉 **3** | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D)* | 9 | 9 | 9 | 8 | 9 | 9 | 9 | **62** | **50 → 54 → 62 (+12)** |
| 🏅 **4** | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D 2.5D)* | 9 | 9 | 9 | 9 | 8 | 8 | 9 | **61** | **40 → 54 → 61 (+21!)** |

---

## 🏆 OVERALL SEASON CHAMPION: `v4` — **BLOODFORGE: Crucible Ascended** (`66 / 70`)

### How the Shock Wildcard Stole the Crown by ONE Point!
Entering Round 4 trailing `v2` (`65/70`) by **8 full points** after its `57/70` debut, **v4 (`BLOODFORGE`)** needed nothing short of a miracle—and `builder-v4` delivered the single sharpest Catch-Up Round of the season!

1. **Night-and-Day Granular Physics Transformation (`Gameplay: 8 → 10`):**
   We called out `v4`'s Round 3B over-compressed walnut knots and 1-grain pillar necklaces ruthlessly. In Round 4, raising `SEP_RADIUS` (`9.0 → 13.4`), `cap_visit` (`12 → 22`), and quadratic close-core repulsion (`760/880`) completely transformed the physical feel—just look at `media/round-04/captures/v4-2v2.png` and `v4-mp-live.png`! Four colossal, billowing molten rivers now part organically around obsidian pillars and bank wide against diagonal bastions. Combine that with **simultaneous deferred death resolution** (zero P0/P1 traversal bias), **directional dot-product wall-pinning (`dot_w > 0.28`)**, **100% kill attribution**, balanced `1027 vs 1073` pacing, **#1 WebGL2 speed (`15.3 avg / 10.0 p10`, 17–20 FPS live!)**, AND the new **Blood Siphon** energy-recharge combat loop—and `v4` earns our sole **10/10 Gameplay** score!
2. **An Unmistakable BLOODFORGE Alchemical Identity (`Fun Factor: 8 → 10`, `Graphics: 8 → 9`):**
   We told `v4` it couldn't beat `v2` by playing `v2`'s game in a darker palette. So `v4` forged a volcanic-alchemy identity nobody else has: every `ANVIL PIN ×4.5!` and `BLOOD CRUSH ×6.0!` burns **persistent glowing molten magma scorch cracks** into the basalt floor, **Blood Siphon** visibly refills your Blood Surge cursor arc while escalating harmonic forge-bell chimes and `SIPHON CHAIN` callouts (`v4-hud-action.png`), **64 drifting volcanic forge embers** rise through the crucible, monolith magma veins pulse hotter with Crucible Heat, and directional Surge chevrons race along pull tethers!
3. **Zero-Excuses Veteran Parity & Historic Blood Engineering (`Replayability: 8 → 9`, `Change Over Time: 8 → 10`):**
   Shipped the **7th arena (*Heart of the Forge*)** in a zero-overflow `4+3` grid (`v4-title.png`), brightened the live attract-mode furnace battle, fixed `startQuickMatch(mode, arenaId)`, and proved that a brand-new systems language (**Blood `0.0.24` → `39 KB` zero-import WASM**) can not only survive a 4-way WebGL2 shootout—it can **win the whole championship!**

---

## Head-to-Head Finale Breakdown — Why Only 5 Points Separate All 4 Titans!

- **The 1-Point Classic: `v4` (`66`) vs. `v2` (`65`)**
  This is the closest championship finish imaginable. **v2 (`PRISM SANDS`)** remains our **sole 10/10 Graphics Champion**—its jewel-bright spherical crystal refraction, luminous cyan/crimson trails, and razor-clean recessed HUD rail (`v2-combat.png`, `v2-2v2.png`) are pure art, and its Round 2 6× WebGL2 FBO rescue (`2.6 → 13.8+ FPS`) was legendary. What broke the tie by a single point in `v4`'s favor? `v4`'s **10/10 Gameplay** (true directional dot-product wall-pinning + simultaneous deferred combat + Blood Siphon Surge-recharge loop + faster live WebGL2 FPS at `15.3 avg / 17–20 live`) and its astonishing **10/10 Catch-Up Evolution** in a brand-new language!
- **The 3D Spectacle King: `v3` (`SANDSTORM 3D` — 62/70, 🥉 3rd Place)**
  Our Round 1 leader never stopped elevating its craft—from pioneering true 3D dune mounding and orbitable cameras, to crafting the cleanest geometric wall-pin math (`dot_wall > 0.28`), eliminating white spark blowout with alpha-blended plasma embers, and adding 84 drifting 3D desert dust motes + victory orbit. Only staying at 6 arenas (vs. 7) and slightly lower SwiftShader FPS kept `v3` 4 points off the crown.
- **The Ultimate Underdog Arc: `v1` (`Dune Tactics` — 61/70, 🏅 4th Place)**
  Don't let 4th place fool you—**v1 pulled off a legendary +21-point climb from Round 1 (`40 → 54 → 61`)!** Starting as clipped 3×3 dots with 4-second mutual meltdowns, `v1` transformed into a full-bleed `16:9` sunlit 2.5D desert brawler with pre-baked soft monolith shadows, the cleanest combat pacing (`189` encircle vs `125` direct kills with 100% kill attribution), overheat-gated Tactical Surge, 7 arenas, and #1 solo framerate (`17.1 avg`, peaking `30.5 FPS` in R2)!

---

## 🏅 OFFICIAL SEASON CATEGORY AWARDS

| Award | Winner | Why They Won It |
|---|---|---|
| 🏆 **Overall Season Champion** | **v4 — BLOODFORGE** *(66/70)* | Shock Wildcard compiled from Blood `0.0.24` → 39 KB WASM; vaulted +9 in Round 4 to edge `v2` by 1 point with 10/10 Gameplay, Fun Factor & Evolution! |
| 🎨 **Best Graphics & Art Direction** | **v2 — PRISM SANDS** *(10/10 Graphics)* | Unmatched commercial-grade 2.5D crystal refraction, analytical soft shadows, glowing prism trails, and broadcast-clean HUD safe rail. |
| ⚙️ **Best Physics & Gameplay Feel** | **v4 — BLOODFORGE** *(10/10 Gameplay)* | Lush voluminous molten rivers, simultaneous unbiased deferred deaths, directional dot-product anvil pins, Blood Siphon loop, and #1 WebGL2 speed (`15.3 avg / 17–20 live FPS`). |
| 🏔️ **Best 3D Spectacle & Camera Craft** | **v3 — SANDSTORM 3D** | The only true 3D diorama—vertical dune mounding against sunlit monoliths, orbit/zoom/3 camera presets, camera-yaw MP controls, and victory celebration orbit. |
| 🚀 **Speed Demon Award** | **v1 — Dune Tactics** | Pure Rust WASM + Canvas2D blazing at `30.5 avg FPS` in R2 and #1 solo speed (`17.1 avg`, steady `14–21 FPS`) in full-bleed `1120×630` widescreen! |
| 📈 **Season Most Improved (Veteran Arc)** | **v1 — Dune Tactics** *(+21 pts!)* | Skyrocketed from `40/70` in Round 1 to `61/70` in Round 3—fixing every bug, overhauling into 2.5D sunlit dunes, and pioneering Tactical Surge. |
| ⚡ **Greatest Engineering Rescue** | **v2 — PRISM SANDS** *(6× FPS Leap)* | Turned a `2.5 FPS` slideshow in Round 1 into a silky `15 FPS` pre-baked WebGL2 FBO powerhouse that led Rounds 2 & 3! |
| 🔥 **Crowd Favorite / Plot Twist MVP** | **v4 — BLOODFORGE** *(Blood → WASM)* | Proved an experimental systems language (`blood 0.0.24`) can walk in late, outrun C++17 & Rust WebGL2 engines, and burn magma cracks straight to the trophy! |

---

## Judge's Closing Sign-Off
Four completely different visions—**Rust + Canvas2D (`v1`)**, **C++17 Emscripten + WebGL2 2.5D (`v2`)**, **Rust + WebGL2 3D Diorama (`v3`)**, and **Blood `0.0.24` + WebGL2 Obsidian Alchemy (`v4`)**—all passing **7/7 Hard Gates** with **zero console errors**, **zero particle pathfinding cheats**, and finishing between **61 and 66 out of 70**. That is what a legendary WASM Game Show looks like!

*Take it away, Producer—roll **Episode 04** and cue the fireworks for **`media/finale-winner.mp4`**!*
