# Progress

Stopped at the 80-turn limit. The game is playable from start to finish, but **the release is not finished**: see `RELEASE.md` for every shortfall.

## Milestones
| | State |
|---|---|
| M0 Foundations | Built |
| M1 The toy | Built. Its critic review was skipped |
| M2 The round | Built. The 100-round unattended loop was not run |
| M3 The climb | Built. Economy check fails on 1 of 9 targets. Its critic review was skipped |
| M4 The collection | Built, data checks pass |
| M5 The show | Built. Its critic review was skipped |
| M6 Together | Built. 12-client soak passed when the server was written |
| M7 Polish and release | Started: one partial polish pass, one critic round. Not done |

## Do next, in this order
0. **The critic's open problems** in `RELEASE.md`, first of all the deaths in the opening seconds (longer `CONTACT.spawnProtect`, no large snakes near the start) and the missing riddle wave.
1. **Economy:** long-run win rate is 0.43 for two of three skill levels (needs 0.45). `WORLD.thinFood` in `balance.ts` is the lever: 0.26 made the last world too fast, 0.28 leaves wins a little rare. World 1e9 has plenty of room (71 to 99 h, needs 40 to 150), so try 0.27. Then `N=44 npx tsx tools/economy/calibrate.ts` (about 3 minutes on an idle machine) and `npm run verify`.
2. **Playtest:** `npm run build:single && npm run playtest`. Every part has run, but never all of them green in one go. The online part was last cut off by a time limit while opening the online leaderboard.
3. **Budgets:** `npx tsx tools/measure.ts 10` has been written and never run. Boss fights on desktop were over the triangle limit when last measured.
4. **Reviews:** fix what the first critic found, then up to two more rounds. `npx tsx tools/snapshot.ts <dir>` makes a frozen build for a reviewer.
5. **Second polish pass**, then verify and playtest on a fresh clone.
