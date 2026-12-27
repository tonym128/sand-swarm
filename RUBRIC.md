# Sand Swarm — Judging Rubric

Each round, all three competing entries (`v1`, `v2`, `v3`) are reviewed and then scored side-by-side by the Judge.

## 1. Hard Gates (Pass / Fail Checklist)

Before ranking, Reviewers verify each entry against these non-negotiable requirements:

- [ ] **WASM Core:** Core sand physics and combat simulation genuinely execute in WebAssembly (not a stub or JS-only fallback).
- [ ] **No Particle Pathfinding:** Sand particles pull directly toward their player's cursor and physically collide/pile/slide against barriers without pathfinding AI.
- [ ] **Encirclement Mechanic:** Direct contact kills enemy sand, and encircling/surrounding enemy sand consumes it noticeably faster.
- [ ] **Modes:** Supports 1v1, 3-player FFA, 4-player FFA, and team battles.
- [ ] **Single-Player Loop:** Playable end-to-end vs AI (setup → match → end screen → rematch/progression).
- [ ] **Multiplayer Loop:** Playable end-to-end human-vs-human (setup → match → end screen → rematch).
- [ ] **Clean Build & Serve:** `./build.sh` succeeds cleanly and `v{N}/index.html` loads and plays over `./serve.sh` without fatal console errors.

Entries failing a hard gate can still be scored, but reviewers and judges must flag the failure prominently and penalize the affected categories until fixed.

## 2. Scoring Categories (1–10 each, 70 points max)

| Category | Key (`leaderboard.json`) | What It Measures |
|---|---|---|
| **Fun** | `fun` | Immediate tactile joy, satisfaction of moving/funneling/crushing sand, moment-to-moment engagement. |
| **Gameplay** | `gameplay` | Control responsiveness, authentic non-pathfinding obstacle physics, encirclement combat clarity & balance, AI flanking skill, mode balance. |
| **Game Loop** | `gameLoop` | Completeness and polish of both **Single-Player** and **Multiplayer** loops—menus, onboarding, HUD clarity, match pacing, victory/defeat flow, progression/rematch. |
| **Replayability** | `replayability` | Map/obstacle variety, tactical depth across 1v1 / 3P / 4P / Teams, AI variety, emergent moments that make every match play differently. |
| **Graphics** | `graphics` | Visual identity, readability of factions/barriers/encirclement telegraphing, juice/particles/effects, lighting/feedback, smooth framerate. |
| **Fun Factor** | `funFactor` | The X-factor: standout hook, memorable "whoa" moments, personality, and "one more match" pull. |
| **Change Over Time** | `changeOverTime` | How dramatically and meaningfully the entry improves round-over-round in response to reviews, judge critique, and rival innovations. *(Round 1 establishes baseline & architectural momentum.)* |

### Score Anchor Guide
- **1–3:** Broken, missing, or unplayable.
- **4–5:** Functional prototype; meets basics but rough or flat.
- **6–7:** Solid, genuinely playable and enjoyable; clear strengths with room to sharpen.
- **8–9:** Standout craft; feels great, looks sharp, hard to put down.
- **10:** Exceptional benchmark that beats expectations across the board.

## 3. Standard Artifact Templates

### Review Template (`rounds/round-XX/review-vN.md`)
```markdown
# Round XX Review — vN

## Hard Gates
- WASM Core: PASS/FAIL
- No Particle Pathfinding: PASS/FAIL
- Encirclement Mechanic: PASS/FAIL
- Modes (1v1 / 3P / 4P / Teams): PASS/FAIL
- Single-Player Loop: PASS/FAIL
- Multiplayer Loop: PASS/FAIL
- Clean Build & Serve: PASS/FAIL

## Strengths
- ...

## Bugs & Issues (Prioritized)
1. **[Critical/Major/Minor]** ...

## Performance & Feel Notes
- ...

## Actionable Recommendations for Next Round
- ...
```

### Judge Template (`rounds/round-XX/judge.md`)
```markdown
# Round XX Judging Report

## Standings
| Rank | Entry | Fun | Gameplay | Game Loop | Replayability | Graphics | Fun Factor | Change Over Time | Total (/70) | Delta |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | v? | | | | | | | | | |
| 2 | v? | | | | | | | | | |
| 3 | v? | | | | | | | | | |

## Head-to-Head Comparison
- ...

## Per-Entry Feedback & Next-Round Targets
### v1
- **What worked:** ...
- **What held it back:** ...
- **To climb / stay #1 next round:** ...

### v2
- ...

### v3
- ...
```
