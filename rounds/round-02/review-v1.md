# Round 02 Review — v1 (Dune Tactics R2)

## Hard Gates
- WASM Core: **PASS** — Pure Rust (`wasm32-unknown-unknown`, zero crates) compiling cleanly to `v1/dune_tactics.wasm` (247,263 bytes). All spatial-hash physics, 2-substep collision/piling, encirclement combat, AI, pre-baked sunlit dune & shadow map, and 2.5D bevel-lit sand bead framebuffer rendering run in WASM.
- No Particle Pathfinding: **PASS** — Audited `v1/src/physics.rs` (`step_physics_and_combat`): grains pull strictly toward `(cx, cy)` with zero pathfinding or obstacle steering. New **Tactical Focus Pinch** (`focus_mask`) purely scales direct cursor acceleration by `1.32×` with a tighter arrival taper (`16px`). Visually verified in `v1-2v2.png` (gold splitting organically around upper-left pillar) and `v1-combat.png` (crimson wrapping around right pillar of *The Twin Caldera*).
- Encirclement Mechanic: **PASS** — Audited `v1/src/physics.rs`: 8-directional outer-ring sampling now enforces a true **`1.4×` enemy dominance margin** (`enemy_sum * 10 >= friendly_sum * 14`), preventing mutual central scrums from falsely triggering simultaneous encirclements while rewarding genuine surrounds and wall-pins with `110–225 DPS` (~4.5–5× melt), inward squeeze pressure, incandescent glow, and vortex chevrons. **100% kill attribution verified** (`1481` lost = `1304` direct + `177` encircle; `1358` lost = `830` direct + `528` encircle — zero dropped kills!).
- Modes (1v1 / 3P / 4P / Teams): **PASS** — All 4 modes verified playable across 6 desert arenas (including new *The Twin Caldera*) and 3 match timers (`1:30 Blitz`, `2:00 Std`, `3:00 Epic`).
- Single-Player Loop: **PASS** — Complete SP setup with persistent `localStorage` progression (`★` cleared arena stars, total wins, streak/best streak) → Live HUD (zero-clip, honest FPS) → End screen with fixed Victory/Defeat/Team colors → Rematch / Next Arena.
- Multiplayer Loop: **PASS** — Local MP (2–4 humans + AI fill; Mouse, WASD, Arrows, IJKL + Gamepads + Shift Focus Pinch) with live match and persistent MP session scoreboard.
- Clean Build & Serve: **PASS** — `v1/build.sh` exited 0 with 0 warnings; `v1/index.html` loaded and ran all SP/MP/2v2/Map-6 flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Massive Round 2 Visual & Performance Leap:** Going from flat 3×3 dots at `19.5 FPS` in Round 1 to chunky **5×5 bevel-lit 2.5D sand beads**, pre-baked sunlit wind-rippled desert dunes, and 3-tap soft analytical monolith shadows at **`30.5 avg FPS`** (`20.0 p10 FPS`, `15.0 min FPS`) under headless SwiftShader is a masterclass in software/WASM engineering! `v1` is now both genuinely handsome AND the undisputed framerate champion.
- **Every Single Round 1 Review Issue Crushed:** Confirmed `scrollHeight === innerHeight === 720` (`overflow: false`) on both title and live match; mutual head-on scrums no longer cause 4-second wipeouts (`1431 vs 1490` at 6s in `v1-combat.png`); inner encirclement kills are now 100% credited via `enc_owner_votes`; HUD DOM updates are throttled cleanly (~10Hz); SP progression and MP session scoreboard are live.
- **Tactile Focus Pinch Mechanic:** Holding Left-Click / Shift for a `1.32×` direct pull boost adds genuine micro-skill expression (whipping flanks around pillars or collapsing a ring tightly) while staying 100% faithful to direct-pull physics.

## Bugs & Issues (Prioritized)
1. **[Minor] Empty Crush Ticker Capsule Visible at Top-Center of Arena (`v1-combat.png`):** When no crush ticker message is active, an empty translucent rounded border outline (`~24×10px`) remains faintly visible at the top-center of the arena stage. Setting `opacity: 0; border-color: transparent` (or hiding via `display: none`) when empty will clean up the canvas cleanly.
2. **[Minor] Direct Clash TTK Still Fairly Brisk (~12–16s Full 1v1 Wipeout):** In our 1v1 test on *The Twin Caldera*, swarms went from `1500 vs 1500` to `19 vs 142` in `12.5s` (with `830` / `1304` direct kills vs `528` / `177` encircle kills). Slightly dialing down head-on direct clash DPS (`~14 + 4*c` instead of `19 + 5.5*c`) would make frontal stalemates hold longer and make flanking/encirclement feel even more decisive and strategic!
3. **[Minor] Focus Pinch Lacks Visual Cursor Feedback & Resource/Tradeoff:** Holding Focus Pinch (`1.32×` pull) has no stamina/heat bar or tradeoff, meaning optimal play is simply holding Left-Click permanently (making it a passive speed buff rather than a tactical burst decision), and the cursor reticle could glow/pulse brighter while pinching.
4. **[Minor] Canvas Side Margins Inside 1280×720 (`960×600` Stage):** Because the stage is `16:10`, there are dark margins on the left/right of the arena at `16:9` `1280×720`. Minor, though framing or subtle desert bezel accents could make full-screen feel even richer.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** **`30.5 avg FPS`**, **`20.0 p10 FPS`**, **`15.0 min FPS`** (396 samples; 306 raw screencast frames in 10.6s) — **+56% faster than Round 1** despite dramatically richer 2.5D graphics!
- **Feel:** Snappy, responsive, zero-lag control with genuinely chunky sand physics and unmistakable encirclement rings.

## Actionable Recommendations for Next Round (Round 3 Finale)
- **Make Focus Pinch a True Risk-Reward Tactical Burst:** Give Focus Pinch a regenerating energy/momentum ring around the player's cursor (e.g., 2.5s surge burst with 4s recharge, plus a dramatic golden pull-vortex trail on the cursor) so timing your pinch to snap shut an encirclement feels heroic instead of holding mouse-down all match.
- **Widen the Clash-vs-Encirclement Tactical Gap:** Trim direct head-on clash DPS ~25% so frontal duels create tense, prolonged pushing matches where pulling off a flank or monolith wall-pin delivers an unmistakable, match-winning swing.
- **Hide Empty Crush Ticker & Polish Final-Round Presentation:** Remove the faint empty pill border when `#crush-ticker` is idle; add subtle victory-moment slow-mo or final shockwave burst + richer desert dust ambiance / wind motes on the arena floor for Grand Finale broadcast sheen!

## Captured Media (`media/round-02/captures/`)
- `v1-title.png`, `v1-mp-setup.png`, `v1-mp-live.png`, `v1-combat.png`, `v1-hud-action.png`, `v1-2v2.png`, `v1-gameplay.mp4` (10.63s, 1280×720, 30fps H.264 `yuv420p`), `v1-report.json`.
