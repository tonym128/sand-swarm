# Sand Swarm Arena — 4-Way WASM + WebGL Game Show

Four independent WebAssembly sand-physics games—built in **Rust**, **C++17**, and the brand-new **Blood** systems language—battled across 4 rounds of builds, headless QA playtests, and 70-point judging.

- **Live Competition Hub:** [https://tonym128.github.io/sand-swarm/](https://tonym128.github.io/sand-swarm/)
- **Watch the Full Game Show & Replay Site (Episodes 01–04 + Grand Finale):** [https://tonym128.github.io/sand-swarm/show/](https://tonym128.github.io/sand-swarm/show/)

---

## Season 1 Final Standings

| Rank | Entry | Title & Tech Stack | Final Score | Play Live |
|---:|---|---|---:|---|
| 1 | **v4** | **BLOODFORGE: Crucible Ascended** *(Blood `0.0.24` WASM + WebGL2 2.5D — Wildcard Champion!)* | **66 / 70** | [Play v4](https://tonym128.github.io/sand-swarm/v4/) |
| 2 | **v2** | **PRISM SANDS** *(C++17 Emscripten WASM + WebGL2 2.5D — Best Graphics 10/10)* | **65 / 70** | [Play v2](https://tonym128.github.io/sand-swarm/v2/) |
| 3 | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D Diorama — Best 3D Spectacle)* | **62 / 70** | [Play v3](https://tonym128.github.io/sand-swarm/v3/) |
| 4 | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D 2.5D — Speed Demon & +21 Most Improved)* | **61 / 70** | [Play v1](https://tonym128.github.io/sand-swarm/v1/) |

---

## Shared Rules (All 4 Entries Passed 7/7 Hard Gates)

- **Genuine WASM Simulation Core:** All particle physics, obstacle collisions, and encirclement combat run in WebAssembly (`.wasm`) with zero external CDN dependencies.
- **Direct Cursor Pull Only (Zero Particle Pathfinding AI):** Sand grains swarm directly toward your cursor and physically pile, slide, and spill around arena barriers.
- **Encirclement & Monolith Anvil Crushes:** Surrounding enemy sand or pinning it against monoliths melts trapped grains dramatically faster than head-on clashes.
- **Complete SP & Local MP Loops:** 1v1, 3P FFA, 4P FFA, and 2v2 Team Battles across 6–7 arenas with active risk-reward Cursor Surge mechanics.

---

## Run Locally

```bash
./serve.sh
# Open http://localhost:8080/ or http://localhost:8080/show/
```
