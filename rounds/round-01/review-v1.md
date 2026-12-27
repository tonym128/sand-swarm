# Round 01 Review — v1 (Dune Tactics)

## Hard Gates
- WASM Core: **PASS** — Pure Rust (`wasm32-unknown-unknown`, zero external crates) compiling to `v1/dune_tactics.wasm` (181,591 bytes). Core spatial-hash granular physics (`96×60` grid, 2 substeps/frame), obstacle collisions, 8-directional encirclement combat, AI cursor control, and RGBA32 particle/trail framebuffer rendering all run natively in WASM.
- No Particle Pathfinding: **PASS** — Audited `v1/src/physics.rs` (`step_physics_and_combat`): every grain accelerates directly toward its player's cursor `(cx, cy)` with zero A*, flow field, or obstacle-avoidance steering. Grains physically pile and slide tangentially around sandstone obstacles (`obs.collide`). Confirmed visually in `v1-2v2.png` (gold sand cleanly splitting around the upper-left pillar).
- Encirclement Mechanic: **PASS** — Audited `v1/src/physics.rs`: direct contact deals `24 + 9*c` DPS (`~33–60 DPS`), while surrounding on 5+ compass sectors (or 4+ sectors + wall-pin anvil bonus) triggers inward compression pressure, incandescent white-amber glow, pulsing dashed vortex rings with inward chevrons + `ENCIRCLED` / `CRUSH ×5` callouts, and `110–245 DPS` (~4.5–5× melt rate).
- Modes (1v1 / 3P / 4P / Teams): **PASS** — Verified all 4 modes (`1v1 Duel`, `3P FFA`, `4P FFA`, `2v2 Teams`) selectable and playable (`Team Sun` P1+P3 vs `Team Tide` P2+P4 cleanly grouped in the HUD).
- Single-Player Loop: **PASS** — Complete Title/Setup (mode, 5 maps, 3 AI tiers: `Scout`/`Tactician`/`Warlord`) → Live Match (HUD, timer, pause/restart/mute) → End-of-Match scoreboard (direct kills & encircle crushes) → Rematch / Next Arena / Setup Menu.
- Multiplayer Loop: **PASS** — Local Multiplayer tab supports 2–4 humans + AI fill (P1 Mouse/Touch, P2 WASD, P3 Arrows, P4 IJKL + Gamepads + Shift dash) with complete live match and scoreboard rematch flow.
- Clean Build & Serve: **PASS** — `v1/build.sh` exited 0 with 0 warnings; `v1/index.html` loaded and ran all tested SP/MP/2v2 flows with **0 console errors, 0 page errors, and 0 network errors**.

## Strengths
- **Best Performance Under Software Rendering:** Fastest entry in Round 1 under headless Chromium SwiftShader/CPU (`19.5 avg FPS`, `15.0 p10 FPS`, `8.6 min FPS`; ~209 raw screencast frames in 10s), giving crisp, responsive cursor control and smooth motion.
- **Super Clear Encirclement Visual Telegraphing:** The Canvas2D tactical overlay (rotating dashed crush ring, animated inward squeeze chevrons, and floating `ENCIRCLED` / `CRUSH ×5` callout badges) plus direct-pull centroid-to-cursor dashed tethers make the rules immediately legible.
- **Clean Team HUD Grouping:** In `2v2 Teams`, `v1` aggregates Team Sun (`P1+P3`) vs Team Tide (`P2+P4`) into two clean opposing bars with live `⚡` encirclement kill counters.
- **Symmetric Interleaved Spawning:** Interleaving particle indices across factions in `init_match` prevents spatial-hash traversal bias in head-on clashes.

## Bugs & Issues (Prioritized)
1. **[Major] Viewport Vertical Overflow & Scrollbar at 1280×720 (`v1/index.html`):** `.shell` (`width: min(1000px, 98vw)`, `.stage` aspect ratio `960/600` = `625px` tall) plus `#hud` (~95px) and `.footer-note` exceeds `720px`, forcing a vertical scrollbar and clipping the bottom edge of the arena at standard `1280×720` (`v1-combat.png`, `v1-2v2.png`).
2. **[Major] Mutual Scrum Over-Melting / Too-Fast Pacing (`v1/src/physics.rs:345-395`):** Because encirclement samples `enemy_sum >= 2 && enemy_sum >= friendly_sum` at 20–30px radius, when two full swarms collide tightly around a central pillar, *both* sides trigger `ENCIRCLED` simultaneously and take `110–245 DPS`. In our 1v1 playtest, sand dropped from `1415 vs 1469` at `1:55` to `452 vs 66` by `1:51` (~2,400 grains vaporized in 4 seconds), making matches feel chaotic rather than rewarding deliberate one-sided surrounds.
3. **[Major] Uncredited Encirclement Kills (`v1/src/physics.rs:400`):** `killer_hint[i]` is only set when an enemy grain is within `combat_dist` (`~8.5px`). Inner grains killed purely by the `20–30px` encirclement ring have `killer_hint[i] == 255` and are silently dropped from `encircle_kills` stats.
4. **[Minor] End-Screen Title Color Override Broken (`v1/game.js:774`, `v1/index.html:214`):** `.title` uses `-webkit-text-fill-color: transparent` with a gold `background-clip: text` gradient, so `titleEl.style.color = accent` on `#end-title` has no visible effect (`DEFEAT` renders in the same gold gradient as `VICTORY`).
5. **[Minor] Per-Frame HUD `innerHTML` Rebuild (`v1/game.js:500`):** `this.updateHUD(st)` runs every animation frame (60Hz) and rewrites `barsEl.innerHTML` from scratch instead of throttling (~10Hz) or updating DOM node widths/text in place.
6. **[Minor] Missing Persistent Progression & MP Session Scoreboard:** Unlike rivals `v2` and `v3`, `v1` does not persist cleared arenas / SP win streaks (`localStorage`) or track multi-match MP win tallies across rematches.

## Performance & Feel Notes
- **Measured FPS (1280×720 headless SwiftShader):** `19.5 avg FPS`, `15.0 p10 FPS`, `8.6 min FPS` (238 samples). Fastest of the three entries in software rendering because the WASM RGBA32 framebuffer + Canvas2D composite avoids heavy per-pixel WebGL2 fragment loops.
- **Visual Readability vs. Rivals:** While the HUD and tactical rings are clean, individual sand grains (`~2–3px` dots) look noticeably tiny and sparse against the dark `#17151c` arena floor compared to `v2`'s chunky 2.5D shaded crystal beads and `v3`'s sunlit 3D faceted dunes.

## Actionable Recommendations for Next Round
- **Fit 100% Inside 1280×720 Without Scrollbars:** Constrain `.shell` / `.stage` to `max-height: calc(100vh - ...)` with `overflow: hidden` so the entire HUD + arena + footer sit cleanly on screen with zero clipping.
- **Upgrade Sand & Arena Visual Craft:** Increase grain visual presence (larger shaded/layered sand kernels, denser warm desert floor texture, subtle dune height/density shading, directional barrier drop shadows, and richer sand trails) so `v1` closes the visual spectacle gap with `v2` and `v3` while keeping its high-FPS edge.
- **Tighten Encirclement Balance & Fix Kill Attribution:** Require a true enemy dominance margin (e.g., `enemy_sum > friendly_sum * 1.35` or clear outer-ring wrap) and slightly lower encirclement DPS so head-on scrums don't vaporize both armies in 4 seconds; track the dominant surrounding enemy owner during the 8-dir scan so inner encirclement kills always credit `encircle_kills`.
- **Add SP Progression & MP Session Scoreboard:** Track cleared maps / win streaks in `localStorage` with star badges on map cards, add a persistent MP session win tally, and fix `#end-title` styling so Victory/Defeat/Team colors pop unmistakably.
- **Throttle HUD Updates:** Update DOM counters in-place at ~10Hz instead of rebuilding `innerHTML` every frame.

## Captured Media (`media/round-01/captures/`)
- `v1-title.png`, `v1-mp-setup.png`, `v1-mp-live.png`, `v1-combat.png`, `v1-hud-action.png`, `v1-2v2.png`, `v1-gameplay.mp4` (10.07s, 1280×720, 30fps H.264 `yuv420p`), `v1-report.json`.
