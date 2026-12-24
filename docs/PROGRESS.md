# Progress

All milestones are built. The three review rounds the plan allows ended below five of six marks; two extra reviews followed, and riddles were removed on request, and after rechecks by the last critic all six lines are at their mark. See `RELEASE.md`.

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
| M7 Polish and release | Two polish passes and five reviews done; all marks reached only in the extra ones |

## Useful checks beyond `verify` and `playtest`
- `npx tsx tools/loop.ts 100` rounds back to back, with memory.
- `npx tsx tools/measure.ts 0.1` budgets. `npx tsx tools/flashes.ts` flashing.
- `npx tsx tools/net/soak.ts --full --lag=150 --loss=0.02` a full online round with 12 clients on a bad line.
- `npx tsx tools/{boss-balance,modifiers,openings,arena-stats}.ts` balance. After any change to it: `N=96 npx tsx tools/economy/calibrate.ts` (about 11 minutes), then `npm run verify`.

## Do next
1. Play it with real people on real phones. Every balance number comes from a simulated pilot.
2. The open points in `RELEASE.md`.
