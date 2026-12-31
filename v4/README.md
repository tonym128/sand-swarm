# v4 — BLOODFORGE *(Shock Wildcard Entry)*

**Alchemical Obsidian & Molten Sand Swarm Warfare** — powered by a genuine **Blood → WebAssembly** simulation core (`blood 0.0.24`, zero imports, ~35 KB `.wasm`) and a pre-baked **WebGL2** 2.5D shader renderer.

## Concept & Creative Identity

- **Genuine Blood → WASM Core (`blood_sim/`):** The entire 3,200-grain spatial-hash physics engine, OBB/circle monolith collisions, outside-in 8-sector dominance encirclement, directional monolith anvil wall-pinning, Blood Surge stamina/overheat state machine, flanking cursor AI, and zero-copy WebGL2 render-packing run in native WebAssembly compiled directly from `.blood` source code by `blood build --target wasm32-unknown-unknown --emit cdylib --opt 3`.
- **Volcanic Obsidian Crucible (WebGL2 Pre-Baked FBOs):** Static volcanic basalt floors, etched brass alchemical rings, analytical soft monolith drop shadows, and 2.5D beveled gold-inlaid obsidian monoliths are pre-baked into an offscreen WebGL2 FBO once per arena load—keeping framerates high even on software WebGL2 (SwiftShader).
- **2.5D Instanced Molten Sand Beads:** All live grains render in a single WebGL2 instanced draw call directly from WASM linear memory (`Float32Array` zero-copy upload) with grounded drop shadows, dynamic piling elevation (`z`), spherical normal lighting, half-res molten wake trails (`FX: Ultra / Fast`), and thermal incandescence when encircled.
- **Strict Zero Particle Pathfinding:** Every grain accelerates strictly along the direct vector toward its player's cursor. Piling, sliding, and spilling around monolith corners emerge purely from physical barrier pushout and grain-grain repulsion.
- **Balanced Dominance Encirclement & Directional Monolith Anvil Pins:** Uses exact 3×3 spatial-cell owner counts + interleaved grain indices for 100% unbiased, symmetrical combat and 100% verified kill attribution. Outnumbered dominance gates prevent mutual scrum meltdowns while rewarding tactical wraps (`FLANK ×2.5`), directional wall-pins (`ANVIL PIN ×4.5!`), and full surrounds (`BLOOD CRUSH ×6.0!`) with expanding alchemical shockwaves and de-clustered callout badges.
- **Active Cursor Micro-Skill — Blood Surge:** Cooldown-gated `1.65×` direct-pull overdrive with a live radial stamina arc around each cursor and an overheat lockout tradeoff if burned dry.

## Modes & Arenas

- **Modes:** `1v1 Duel`, `3P FFA`, `4P FFA`, `2v2 Teams` (*Order of Crimson* vs *Order of Aether*)
- **Arenas (7 Crucibles):** *Crucible Split*, *The Bloodgate*, *Alchemist's Ring*, *Anvil Bastions*, *Shattered Foundry*, *Obsidian Crown*, and *Heart of the Forge*
- **Match Timers:** `2:00 Blitz`, `2:30 Standard`, `4:00 Epic`
- **Single-Player Loop:** Mode, Arena, Timer & AI Intensity (`Novice`, `Alchemist`, `Overlord`) → Live HUD → Victory Slow-Mo Climax → Match Stats & Persistent Crucible Progression (`localStorage`) → Rematch / Next Arena.
- **Multiplayer Loop (Local 2P–4P):** Mix Human & AI across 2–4 slots with persistent session scoreboard and instant Rematch.

## Controls

| Slot | Controls |
|---|---|
| **P1 (Crimson)** | **Mouse** cursor + **Hold Left-Click** for Blood Surge (or `W A S D` + `L-Shift`/`Space` when P3 is AI) |
| **P1 on touch screens** | Drag a finger on the arena to steer; hold the on-screen **SURGE** button for Blood Surge (portrait or landscape) |
| **P2 (Aureate)** | **Arrow Keys** (`↑ ↓ ← →`) + `R-Shift` / `Enter` for Blood Surge |
| **P3 (Aether)** | `W A S D` + `L-Shift` for Blood Surge |
| **P4 (Amethyst)** | `I J K L` + `Space` for Blood Surge |
| **Gamepads** | Left analog stick + `A` / `RT` for Blood Surge |
| **Shortcuts** | `P` / `Esc` Pause · `R` Restart · `M` Mute |

## Tech Stack & Build

- **Simulation Core:** `v4/blood_sim/{package.blood, sim.blood, arenas.blood}` compiled by `blood 0.0.24` (`--target wasm32-unknown-unknown --emit cdylib --opt 3`) to `v4/bloodforge.wasm`.
- **Renderer:** `v4/js/renderer.js` (WebGL2 pre-baked arena FBO, persistent magma scorch crack decals, 64 rising forge embers, pulsing monolith magma veins, half-res molten trails, instanced 2.5D beads, directional surge chevrons, shockwaves, sigil cursors).
- **Audio:** `v4/js/audio.js` (procedural Web Audio API synthesizer with escalating Blood Siphon chain forge-bells).
- **Build:** Run `cd v4 && ./build.sh` (automatically prepends `$HOME/.blood/bin` to `PATH`).
- **Offline Ready:** Zero external CDN dependencies.

## Changelog

### Round 4 — Catch-Up Iteration (*Crucible Ascended*)
- **Voluminous Molten River Physics (`v4/blood_sim/sim.blood`):** Eliminated tight walnut-knot compression & 1-grain pillar necklaces by raising `SEP_RADIUS` (`9.0 → 13.4`), `cap_visit` (`12 → 22`), and quadratic close-core repulsion (`760/880`), turning 1,600-grain armies into wide, billowing, physically banking rivers of molten sand.
- **Persistent Molten Magma Scorch Cracks (`OFF_SCORCHES` + `progScorch`):** Every `ANVIL PIN ×4.5!` and `BLOOD CRUSH ×6.0!` burns jagged glowing magma fracture cracks & rune scars directly into the obsidian floor that cool from white-hot to persistent volcanic embers—leaving a dramatic battle history across the stone.
- **Blood Siphon & Crucible Heat Combo System (Zero Pathfinding):** Encirclement & anvil kills visibly siphon Surge energy back into the killer's cursor gauge, trigger glowing molten Siphon cursor auras, build Crucible Heat (pulsing monolith magma veins + faster rising forge embers), and fire escalating harmonic forge-bell chimes & HUD chain banners.
- **Living Furnace Atmosphere & 7th Arena:** Added 64 rising volcanic forge embers, directional Blood Surge pull-tether chevrons, 7th signature arena (*Heart of the Forge*) with a zero-overflow 4+3 featured grid, brighter live attract-mode battle behind the title modal, and fixed `startQuickMatch(mode, arenaId)` numeric parameter handling.

### Round 3B — Wildcard Debut
- Shipped complete **Blood → WASM** + **WebGL2 2.5D** game passing all 7 Hard Gates on debut at #1 WebGL2 speed (`15.9 avg FPS`).
