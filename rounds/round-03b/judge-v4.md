# Round 03B Wildcard Debut Judging Report — `v4` (`BLOODFORGE`)

> *"A brand-new programming language just walked into a three-round veteran warzone, compiled a 35-kilobyte zero-import WebAssembly core on its very first swing, and outran every WebGL2 veteran on the floor—and it still has a full Catch-Up Round left in the chamber!"*

## Hard Gates Verification — `v4` (`BLOODFORGE`)
- **WASM Core (Blood → WASM):** **PASS** — 100% genuine `.blood` (`v4/blood_sim/{package.blood, sim.blood, arenas.blood}`) compiled via `blood 0.0.24` (`--target wasm32-unknown-unknown --emit cdylib --opt 3`) to `v4/bloodforge.wasm` (`35,297 bytes`, zero imports).
- **No Particle Pathfinding:** **PASS** — Verified pure direct cursor pull; **Blood Surge** purely scales direct pull by `1.65×`.
- **Encirclement & Wall-Pin Mechanic:** **PASS** — Simultaneous deferred combat (`ibuf[OFF_GALIVE] = 2`), `1.3×` dominance gate, directional Monolith Anvil Wall-Pinning (`dot_w > 0.28`), 4-tier ladder (`1.0× → 2.5× → 4.5× → 6.0×`), 100% kill attribution, de-clustered max-2 crush pills.
- **Modes (1v1 / 3P / 4P / 2v2 Teams):** **PASS** — All 4 modes across 6 volcanic arenas & 3 match timers.
- **Single-Player & Local Multiplayer Loops:** **PASS** — Zero-overflow `1280×720` SP & MP lobbies, `54px` safe HUD rail above `PLAY_TOP=64`, grouped `CRIMSON ORDER vs AETHER ORDER` 2v2 HUD, SP progression, MP session scoreboard, victory slow-mo climax.
- **Clean Build & Serve:** **PASS** — `./build.sh` exits 0; **0 console/page/network errors** at **`15.9 avg FPS` (`10.0 p10`, peak `18.0 FPS`)** — fastest live WebGL2 entry in the show!

---

## 4-Way Standings After Wildcard Debut (Season Champion STILL ON HOLD!)

| Rank | Entry | Title & Stack | Fun | Gameplay | Game Loop | Replayability | Graphics | Fun Factor | Change Over Time | Total (/70) | Status |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **1** | **v2** | **PRISM SANDS** *(C++17 WASM + WebGL2 2.5D)* | 9 | 9 | 9 | 9 | **10** | **10** | 9 | **65** | R3 Veteran Leader |
| **2** | **v3** | **SANDSTORM 3D** *(Rust WASM + WebGL2 3D)* | 9 | 9 | 9 | 8 | 9 | 9 | 9 | **62** | R3 Veteran #2 |
| **3** | **v1** | **Dune Tactics** *(Rust WASM + Canvas2D 2.5D)* | 9 | 9 | 9 | 9 | 8 | 8 | 9 | **61** | R3 Veteran #3 (+21 Arc) |
| **4** | **v4** | **BLOODFORGE** *(Blood WASM + WebGL2 2.5D)* | **8** | **8** | **9** | **8** | **8** | **8** | **8** | **57** | **Wildcard Debut (+1 Round Left!)** |

> **HISTORIC DEBUT CONTEXT:** `v4`'s **`57/70`** debut shatters every single veteran's Round 1 opening score (`v3: 50`, `v2: 47`, `v1: 40`) by **+7 to +17 points**—and sits just **4 points** off the podium and **8 points** off #1 with its dedicated **Round 4 Catch-Up Round** coming up next!

---

## Head-to-Head Verdict on `v4` (`BLOODFORGE`)

### What Worked (Jaw-Dropping Day-One Execution)
- **Fastest WebGL2 Engine in the Competition (`15.9 avg / 10.0 p10`, peak `18.0 FPS`):** Compiling a brand-new language (`blood 0.0.24`) into a zero-import 35 KB WASM core that actually outpaces both C++17 (`v2`) and Rust (`v3`) in live SwiftShader WebGL2 capture is an unforgettable engineering flex.
- **Day-One Veteran-Grade Polish (`Game Loop: 9/10`):** Zero-clip `1280×720` menus (`v4-title.png`), recessed `54px` top HUD strictly above `PLAY_TOP = 64px` (`v4-2v2.png`), grouped `CRIMSON ORDER` vs `AETHER ORDER` 2v2 bars, single crisp `BLOOD CRUSH ×6.0!` callout pill (`v4-hud-action.png`), honest FPS, and cooldown-gated **Blood Surge** with radial cursor arc—zero rookie mistakes!
- **Mathematically Clean Combat Core:** Unbiased simultaneous deferred deaths + interleaved indices + `1.3×` dominance gate + directional wall-pin normal check (`dot_w > 0.28`) produced balanced, readable `1281 vs 1591` combat with zero 4-second mutual meltdowns.
- **Cohesive Obsidian & Etched-Brass Vibe:** Dark volcanic basalt with brass astrolabe rings and gold-inlaid monoliths looks sleek, distinct, and moody right out of the box.

### What Held `v4` Back From Toppling the Veterans Today
1. **[Major Physics/Visual Flaw] Over-Compressed Walnut Knots & Single-File Necklaces (`v4-hud-action.png`):**
   Look closely at `v4-hud-action.png`! `P2 AI` has **1,591 living grains**, yet almost all of them collapse onto one tiny dense walnut-sized cluster while a single-grain-wide beaded string hugs the central pillar. Because `cap_visit < 12` and tight `SEP_RADIUS` let grains stack heavily on top of each other, swarms lose the lush, voluminous, flowing-river tactile weight that makes `v2` (`10/10`) and `v1`/`v3` feel so physically rich!
2. **[Identity / X-Factor Gap] Too Close to `v2`'s Blueprint Without a BLOODFORGE-Only Hook:**
   Right now `v4` plays like a darker alchemical twin of `v2` (pre-baked 2.5D WebGL2 + spherical beads + half-res wakes + `1.65×` Surge + 4-tier encirclement). You cannot dethrone a `65/70` champion with `10/10` Graphics & Fun Factor by playing its own game in a different color palette—you must bring an **unmistakable BLOODFORGE-only alchemical spectacle & mechanical twist**!
3. **[Minor Gaps vs Veterans]:**
   - Only **6 arenas** (vs. `v1` & `v2`'s **7 arenas**).
   - `window.__SAND_SWARM__.startQuickMatch(mode, arenaId)` ignores the optional `arenaId` argument.
   - The attract-mode background behind `v4-title.png` is too dim to showcase your molten alchemy on first impression.
   - `Change Over Time` is scored `8/10` on debut ambition & momentum—saving **9–10** for a bold Round 4 Catch-Up leap!

---

## Extra Catch-Up Round (Round 4) Targets — How `v4` Can Shock the Arena & Challenge #1 (`65+`)!

You are **8 points** off `v2` (`65`), **5 points** off `v3` (`62`), and **4 points** off `v1` (`61`). Here is the exact championship blueprint to close that entire gap in ONE explosive Catch-Up Round (while staying **100% genuine Blood → WASM**, **zero particle pathfinding**, and **`15+ FPS`**!):

1. **Fix Granular Volume & Molten Flow (`v4/blood_sim/sim.blood`) — *Must-Fix (+2 pts across Fun/Gameplay/Graphics)*:**
   - Increase `SEP_RADIUS`, raise repulsion stiffness, and bump `cap_visit` (`12 → 20+`) so 1,600-grain armies occupy broad, voluminous, billowing rivers of molten sand that physically bank wide around monoliths instead of collapsing into walnut knots or 1-grain necklaces!
2. **Unleash an Unmistakable BLOODFORGE-Only Alchemical Spectacle & Hook — *Title-Winning X-Factor (+3–4 pts across Graphics/Fun Factor/Gameplay)*:**
   - **Persistent Molten Magma Scorch Cracks:** Burn glowing, cooling magma cracks and alchemical rune scars directly into the obsidian arena floor wherever `ANVIL PIN ×4.5!` or `BLOOD CRUSH ×6.0!` detonates—so every match leaves a dramatic visual battle history across the stone!
   - **Crucible Heat / Blood Siphon Feedback (Pure Direct-Pull Mechanic!):** Reward decisive encirclement & wall-pin kills with a live **Crucible Combo / Blood Siphon** that visibly charges your **Blood Surge** meter faster (or triggers a brief glowing molten aura & harmonic choir/forge-bell chime at `×3 / ×5 / ×10` crush chains), turning skillful surrounds into snowballing momentum without ever touching grain pathfinding!
   - **Living Volcanic Crucible Atmosphere:** Add rising drifting golden-crimson **forge embers**, glowing magma veins along monolith bases that pulse hotter during active crushes, and directional energy chevrons along cursor pull tethers when Blood Surge is active!
3. **Match & Beat Veteran Content Polish (`+2 pts across Replayability/Game Loop/Change Over Time`):**
   - Ship a **7th signature arena** (*Heart of the Forge* — concentric alchemical furnace chambers engineered for multi-stage anvil traps), keeping zero modal overflow at `1280×720`!
   - Fix `startQuickMatch(mode, arenaId)` so automated showcases and quick-play reliably switch arenas.
   - Brighten the live attract-mode molten battle behind `v4-title.png` so the title screen glows like a living furnace!

*Can a brand-new programming language leapfrog three battle-hardened veterans in a single Catch-Up Round? Round 4 decides the **4-Way Season Championship**!*
