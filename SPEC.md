# Sand Swarm — Shared Game Specification

Three competing implementations (`v1/`, `v2/`, `v3/`) are built in parallel and iteratively improved across competition rounds.

## 1. Core Gameplay

- **Perspective:** 2D or 3D (each entry chooses its own visual style and camera).
- **Sand Swarming:** Each player starts a match with a **fixed amount of sand** (particles/grains) in an arena filled with **obstacles/barriers**.
- **Direct Cursor Pull (No Pathfinding AI):** Each player controls a cursor. Their sand particles swarm **directly toward the cursor** with **no pathfinding AI** (no A*, flow fields, or obstacle-avoidance steering). Particles physically collide with barriers, pile up, and slide/spill around obstacles purely through direct attraction and physical particle/barrier forces.
- **Combat & Encirclement:**
  - **Direct Clash:** Pushing sand directly into enemy sand damages/kills enemy grains on contact.
  - **Encirclement Bonus:** Surrounding enemy sand clusters and pressing in from the outside **consumes/kills enemy sand significantly faster** than head-on clashes.
  - **Opponents:** AI opponents (and human rivals) actively try both direct pushes and flanking/encirclement maneuvers.
- **Win Condition:** Eliminate enemy sand (or control the arena until only one player/team remains, or hold the most sand when a match timer expires—clearly communicated in the HUD).

## 2. Match Modes

Every entry should support:
- **1v1** (2 players)
- **3-Player Free-For-All**
- **4-Player Free-For-All**
- **Team Battles** (e.g., 2v2)

## 3. Game Loops (Both Required)

### Single-Player Game Loop
- Play against AI opponents across the supported modes (1v1, 3P FFA, 4P FFA, Team 2v2).
- Complete loop: **Title / Mode & Map Select → Live Match (with HUD, sand counts, pause/restart) → Victory / Defeat Summary → Rematch / Next Arena / Progression**.
- AI opponents should feel distinct and actively attempt flanking/encirclement, not just park their cursor on the player.

### Multiplayer Game Loop
- Human-vs-human play supporting at least 2 human players (up to 4 where feasible).
- Complete loop: **MP Setup (player count, controls/team assignment, map) → Live Match → Match Results / Scoreboard → Rematch / Swap Setup**.
- Local shared-screen input (e.g., Mouse + WASD/Arrow keys/Gamepad/dual-cursor) is strongly recommended as an always-playable baseline; optional networked/WebRTC/WebSocket play is welcome as a bonus.

## 4. Technical Requirements

- **WASM Simulation Core:** The core particle physics, barrier collisions, and encirclement combat simulation **must run in WebAssembly (`.wasm`)**.
- **Pre-installed Local Toolchains:**
  - **Rust:** `rustc` / `cargo` with `wasm32-unknown-unknown` target installed (use raw `wasm32-unknown-unknown` + lightweight JS glue; `wasm-pack` is not installed).
  - **C / C++:** Emscripten (`emcc`) and `clang` installed.
- **HTML Frontend:** Driven by an HTML page at `v{1,2,3}/index.html` that loads the compiled `.wasm` cleanly over static HTTP (`./serve.sh`, i.e. `python3 -m http.server`). Avoid external CDN dependencies so everything runs offline.

## 5. Entry Contract & Directory Layout

Each competing entry lives strictly inside its own directory (`v1/`, `v2/`, or `v3/`):

```text
v1/
├── index.html      # Playable HTML entry point (loads local WASM)
├── build.sh        # Executable script that rebuilds the WASM binary cleanly
├── README.md       # Concept, SP & MP controls, tech stack, round changelog
└── ...             # Source files, compiled .wasm, JS glue, assets
```

- `build.sh` must be executable (`chmod +x build.sh`) and succeed from within `v{N}/` (or repo root) without interactive prompts.
- Do not modify files outside your assigned `v{N}/` directory (shared files like `rounds/` and root `index.html` are managed by the Coordinator/Judge).

## 6. Competition Loop

1. **Build:** Three builders independently build and iterate on `v1/`, `v2/`, and `v3/`.
2. **Review:** Reviewers test each entry's build, runtime stability, performance, controls, and spec compliance, writing `rounds/round-XX/review-v{1,2,3}.md`.
3. **Judge:** Judge evaluates and compares all 3 entries against `RUBRIC.md`, writing `rounds/round-XX/judge.md` and updating `rounds/leaderboard.json`.
4. **Feedback & Iterate:** Reviews and judge rankings are fed back to the builders for the next round so entries compete and evolve over time.
