# Sand Swarm Arena — 4-Way WASM + WebGL Game Show

Four independent WebAssembly sand-physics games—built in **Rust**, **C++17**, and the brand-new **Blood** systems language—battled across 4 rounds of builds, headless QA playtests, and 70-point judging.

- **Live Competition Hub:** [https://tonym128.github.io/sand-swarm/](https://tonym128.github.io/sand-swarm/)
- **Watch the Full Game Show & Replay Site (Episodes 01–04 + Grand Finale):** [https://tonym128.github.io/sand-swarm/show/](https://tonym128.github.io/sand-swarm/show/)

---

## Season 1 Final Standings

| Rank | Entry | Title & Tech Stack | Final Score | Play Live |
|---:|---|---|---:|---|
| 1st | **v4** | **BLOODFORGE: Crucible Ascended** *(Blood `0.0.24` WASM + WebGL2 2.5D — Wildcard Champion!)* | **66 / 70** | [Play v4](https://tonym128.github.io/sand-swarm/v4/) |
| 2nd | **v2** | **PRISM SANDS** *(C++17 Emscripten WASM + WebGL2 2.5D — Best Graphics 10/10)* | **65 / 70** | [Play v2](https://tonym128.github.io/sand-swarm/v2/) |
| 3rd | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D Diorama — Best 3D Spectacle)* | **62 / 70** | [Play v3](https://tonym128.github.io/sand-swarm/v3/) |
| 4th | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D 2.5D — Speed Demon & +21 Most Improved)* | **61 / 70** | [Play v1](https://tonym128.github.io/sand-swarm/v1/) |

---

## Final Scores by Area (1st – 4th Assigned)

| Rubric Area | V4 — BLOODFORGE | V2 — PRISM SANDS | V3 — SANDSTORM 3D | V1 — Dune Tactics |
|---|---|---|---|---|
| **Fun** | **1st†** `9/10` | **2nd†** `9/10` | **3rd†** `9/10` | **4th†** `9/10` |
| **Gameplay** | **1st** `10/10` *(Sole 10/10)* | **3rd†** `9/10` | **4th†** `9/10` | **2nd†** `9/10` *(100% kill attr.)* |
| **Game Loop** | **2nd†** `9/10` | **1st†** `9/10` *(Loop benchmark)* | **4th†** `9/10` | **3rd†** `9/10` |
| **Replayability** | **1st†** `9/10` *(7 arenas + Siphon)* | **2nd†** `9/10` *(7 arenas)* | **4th** `8/10` *(6 arenas)* | **3rd†** `9/10` *(7 arenas)* |
| **Graphics** | **2nd†** `9/10` | **1st** `10/10` *(Sole 10/10)* | **3rd†** `9/10` *(3D diorama)* | **4th** `8/10` |
| **Fun Factor** | **1st†** `10/10` *(Siphon MVP)* | **2nd†** `10/10` *(Prism Shatters)* | **3rd** `9/10` | **4th** `8/10` |
| **Change Over Time** | **1st** `10/10` *(+9 Catch-Up)* | **3rd†** `9/10` *(+18 / 6× FBO)* | **4th†** `9/10` *(+12)* | **2nd†** `9/10` *(+21 Most Improved)* |
| **Overall Total (/70)** | **1st — 66/70** | **2nd — 65/70** | **3rd — 62/70** | **4th — 61/70** |
| **Season Trajectory** | **1st:** `57 → 66 (+9)` | **2nd:** `47 → 58 → 65 (+18)` | **3rd:** `50 → 54 → 62 (+12)` | **4th:** `40 → 54 → 61 (+21!)` |

*† Tied numeric score; explicit 1st–4th placement assigned using Judge awards, review benchmarks, and overall tie-break from `rounds/round-04/judge.md`.*

---

## Head-to-Head Feature Matrix (1st – 4th Assigned per Feature)

| Feature Dimension | V4 — BLOODFORGE | V2 — PRISM SANDS | V3 — SANDSTORM 3D | V1 — Dune Tactics |
|---|---|---|---|---|
| **Core Stack & WASM Binary** | **1st:** Genuine `blood 0.0.24` → 39 KB zero-import WASM | **2nd:** C++17 Emscripten → 35 KB WASM + `HEAPF32` | **3rd:** Pure Rust (0 crates) → 233 KB WASM | **4th:** Pure Rust (0 crates) → 279 KB WASM |
| **Rendering Engine & Style** | **3rd:** WebGL2 2.5D obsidian FBO + molten trails | **1st:** WebGL2 2.5D FBOs + crystal refraction | **2nd:** Full WebGL2 3D sunlit diorama + orbit | **4th:** CPU-blitted 1120×630 Canvas2D 2.5D |
| **Live SwiftShader FPS** | **2nd:** `15.3 avg` / `10.0 p10` (#1 WebGL2!) | **3rd:** `15 FPS` steady solo / `10.0 p10` (6× rescue) | **4th:** `9.8 avg` / `7.5 p10` (`14–16` live 3D) | **1st:** `17.1 avg` solo (`30.5 avg` in R2) |
| **Sand Physics & Feel** | **1st:** Voluminous molten rivers (`SEP_RADIUS 13.4`), deferred deaths | **4th:** OBB/circle crystal sliding & Z-piling | **2nd:** True 3D vertical dune mounding | **3rd:** Snappy 2-substep spatial-hash piling |
| **Encirclement & Wall-Pin** | **1st:** 1.3× dom + `dot>0.28` anvil (`6×`) + Siphon | **4th:** 4-tier dom (`1×→6×`), max-2 pills (scalar pin) | **3rd:** Directional anvil (`dot>0.28`, 1.25× dom) | **2nd:** 1.4× dom + `6×–7×` gap + 100% kill attr. |
| **Active Cursor Micro-Skill** | **1st:** Blood Surge (`1.65×`) + Blood Siphon recharge | **2nd:** Prism Surge (`1.65×`) + radial arc + overheat | **4th:** Sandstorm Surge (`1.55×`) + 3D beacons | **3rd:** Tactical Surge (`1.55×`, 2.4s) + radial arc |
| **Signature Visual FX** | **2nd:** Persistent magma scorch cracks, 64 embers, pulsing veins | **1st:** Jewel wakes, prism shatters, safe HUD rail | **3rd:** Alpha plasma embers, 84 3D dust motes, X-ray spires | **4th:** Chevron crush rings, 42 wind motes, Tug-of-War |
| **Arenas & Modes** | **1st:** 7 volcanic arenas (*Heart of the Forge*), 4 modes, 3 timers | **2nd:** 7 prism arenas (*Prism Crown*), 4 modes, 3 timers | **4th:** 6 3D arenas (*Obsidian Spire*), 4 modes, 3 timers | **3rd:** 7 desert arenas (*The Sun Dial*), 4 modes, 3 timers |
| **SP & MP Game Loops** | **2nd:** Live furnace lobby, SP stars, 2–4P MP + Gamepads + FX | **1st:** 3 AI tiers + 2v2 pincer AI, SP stars, 2–4P MP + Gamepads + FX | **4th:** SP streaks, yaw-aligned 2–4P MP + 2v2 (no Gamepad) | **3rd:** SP stars/streaks, 2–4P MP + Gamepads + Team Sun/Tide |
| **Audio & Victory Climax** | **1st:** Web Audio + forge-bell `SIPHON CHAIN` + slow-mo | **3rd:** Web Audio + Surge shimmer + `0.22×` Prism Shatter | **2nd:** Web Audio + wind swell + 3D victory camera orbit | **4th:** Web Audio + Surge whoosh + `0.28×` shockwave |

---

## Run Locally

```bash
./serve.sh
# Open http://localhost:8080/ or http://localhost:8080/show/
```
