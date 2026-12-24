# Progress

All milestones are built, and the three review rounds the plan allows are used up. The last scores are below five of the six marks: see `RELEASE.md`. Problems found in round 3 were worked on afterwards, but no critic has seen the result.

## Milestones
| | State |
|---|---|
| M0 Foundations | Done |
| M1 The toy | Built. Its own critic review was skipped |
| M2 The round | Done, including 100 unattended rounds |
| M3 The climb | Done, all economy targets met. Its own critic review was skipped |
| M4 The collection | Done |
| M5 The show | Built. Its own critic review was skipped |
| M6 Together | Done, 12-client test passes |
| M7 Polish and release | Two polish passes and three reviews done; the review marks were not reached |

## Useful checks beyond `verify` and `playtest`
- `npx tsx tools/loop.ts 100` rounds back to back, with memory.
- `npx tsx tools/measure.ts 0.1` budgets. `npx tsx tools/flashes.ts` flashing.
- `npx tsx tools/net/soak.ts --full --lag=150 --loss=0.02` a full online round with 12 clients on a bad line.
- `npx tsx tools/{boss-balance,modifiers,openings,arena-stats}.ts` balance. After any change to it: `N=96 npx tsx tools/economy/calibrate.ts` (about 11 minutes), then `npm run verify`.

## Do next
1. Play it with real people on real phones. Every balance number comes from a simulated pilot.
2. A fresh review of the current build.
3. The open points in `RELEASE.md`.
