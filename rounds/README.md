# Competition Rounds

This directory tracks every review, judging report, and the live leaderboard across competition rounds.

## Layout

```text
rounds/
├── README.md
├── leaderboard.json        # Machine-readable scores loaded by root index.html
├── round-01/
│   ├── review-v1.md        # Reviewer report for v1
│   ├── review-v2.md        # Reviewer report for v2
│   ├── review-v3.md        # Reviewer report for v3
│   └── judge.md            # Comparative judging report & next-round targets
└── round-02/
    └── ...
```

## Updating `leaderboard.json`

After each round, the Judge updates `rounds/leaderboard.json`:
1. Increment `currentRound`.
2. Update each entry's `name`, `tagline`, and `stack` once known.
3. Append a round object to each entry's `rounds` array:
   ```json
   {
     "round": 1,
     "scores": {
       "fun": 7,
       "gameplay": 7,
       "gameLoop": 6,
       "replayability": 6,
       "graphics": 7,
       "funFactor": 7,
       "changeOverTime": 6
     },
     "total": 46,
     "rank": 1,
     "summary": "Brief judge highlight for this round."
   }
   ```
