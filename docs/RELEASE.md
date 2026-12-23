# Release notes

**Status: not ready for release.** Work stopped at the agreed 80-turn limit. The whole game exists and can be played, but several points of the Definition of Done are unproven or not met. They are listed here.

## What is built
- **Solo:** arena rounds with bots, crown, coils, combos, golden fruit, riddle waves, then one of six bosses with 12 attacks and 8 modifiers. Worlds 1 to 1,000,000,000, warp, Grit, rematch, an ending.
- **Economy:** coins, gems, cakes, boosters, four upgrades, daily gifts, six monuments in three stages.
- **Collection:** 63 handmade skins, 20,000 numbered VIP skins, 20 trails, 14 blades, devour effects, entrances, victory poses, crowns.
- **Online:** Crown Arena for 12 with private rooms, quick play, reconnecting and leaderboards. The same mode works offline with bots.
- **Around it:** profile, avatar and name editing, 51 achievements, leaderboards, settings, save codes, installable offline build, one-file build, Dockerfile.

## How to play
Open `dist/snake-clash.html` after `npm run build:single`, or `npm install && npm run dev`. Controls are in the README.

## Definition of Done
| # | Point | State |
|---|---|---|
| 1 | Verify and playtest pass on a fresh clone | **Not met.** Verify fails (economy). The playtest never passed as a whole. No fresh clone was tried |
| 2 | New player: open, boss win, upgrade, skin | Worked by taps in the playtest |
| 3 | Boss sizes exact, World 1e9 playable | Checked in the running game for 10 worlds up to 1e9 |
| 4 | Plain loss pays exactly 1 coin | Unit test passes |
| 5 | Tier prices, multipliers, 20,000 VIPs | Tests pass |
| 6 | Boosters 12, 100, 200 gems, four effects | Unit tests pass |
| 7 | Cakes after a death, with shown sum | Unit test passes, and worked by taps in the playtest (71 became 213) |
| 8 | Crown always on the largest | Unit tests; online soak found 0 wrong kings in 13,112 checks |
| 9 | Riddles, trails, blades, avatars, names, inspect, daily, monuments, boards | All pages open and no dead buttons were found on phone. Online leaderboard page not confirmed by the playtest |
| 10 | 12-client test; solo works offline | Soak passed when the server was written, not repeated on the final code. The one-file build plays from disk. The service worker's offline mode was **not tested** |
| 11 | Economy targets | **Not met:** 8 of 9 pass, see below |
| 12 | Budgets | **Not proven**, see below |
| 13 | Final review passes, or three rounds done | **Not met:** one round, cut short, below the needed scores |
| 14 | `dist/snake-clash.html` plays alone | Yes, checked in Chrome from `file://` |
| 15 | No placeholders, dead buttons, console errors, outside requests | None found in the screens and rounds the playtest covered, apart from test-server errors since fixed. Not checked on the final code as a whole |

## Measured
**Verify, last run:** types, lint, unit tests, determinism, skins and riddles pass. Economy fails.

| Economy, median of 40 simulated careers | Weak | Average | Strong | Target |
|---|---|---|---|---|
| First boss win, round | 3 | 2 | 2 | 1 to 3 |
| First upgrade, round | 1 | 1 | 1 | 1 to 3 |
| First Easy skin | 11 min | 8 min | 8 min | under 20 min |
| First Epic skin | 1.29 h | 1.18 h | 1.13 h | 1 to 2 h |
| First Legendary skin | 4.81 h | 4.69 h | 4.82 h | 3 to 6 h |
| First Impossible skin | 14.5 h | 15.0 h | 14.4 h | 10 to 20 h |
| World 1,000,000 | 14.2 h | 11.7 h | 10.5 h | 6 to 15 h |
| World 1,000,000,000 | 99 h | 93 h | 71 h | 40 to 150 h |
| Long-run win rate | **0.43** | **0.43** | 0.48 | 0.45 to 0.65 |

These are simulated players using odds from real rounds played by a pilot, not people.

**Boss balance:** at q 0.65 the average pilot wins 39%, below the coin flip asked for. At q 0.5 the strong pilot wins only 4%; a pilot allowed a single hit wins 7 of 12.

| Budget | Last known | Limit |
|---|---|---|
| Simulation step, p95 | 0.10 to 0.14 ms, measured early | 3 ms |
| Arena, medium | 32 to 39 draw calls, 154k to 218k triangles, one frame each | 100, 300k |
| Boss fight, medium, phone | up to 51 draw calls, 306k triangles, before detail was lowered | 100, 300k |
| Boss fight, medium, desktop | up to 60 draw calls, about 440k triangles, before detail was lowered. **Over the limit**, not measured again | 100, 300k |
| Download | about 0.5 MB compressed, from the build output | 3 MB |
| Memory over 10 minutes | **Not measured** | no growth |
| 60 fps on a phone | **Not measured.** This machine has no GPU | 60 fps |

## Reviews
The reviews due after M1, M3 and M5 were skipped. One independent review ran, on a build from shortly before the end. It was cut short at about a third of its plan because of the turn limit, so half its scores are missing.

| Line | Score | Needed |
|---|---|---|
| Feel | **5**, provisional | 8 |
| Visual quality | **7**, only for the screens seen | 8 |
| Clarity | **7**, provisional | 8 |
| Depth | not enough evidence | 7 |
| Completeness | not enough evidence | 9 |
| Stability | not enough evidence; no errors seen | 9 |

**Open problems it found, worst first. None is fixed yet.**
1. You can be eaten almost at once: 7 of 14 rounds without steering ended within about 8 seconds of the start.
2. A bot can wear exactly your skin.
3. In World 1 you start larger than every rival and are crowned within a second, instead of starting small.
4. "World 3" breaks in the middle of the word on the desktop home screen.
5. The one first round it followed to the end had no riddle wave. The plan asks for one every round.
6. On a phone the boss enters partly off screen, and your own head is cut off at the winning bite.
7. "Now eat it!" stays up after the boss is gone.
8. The loadout does not fit 1280x720: a row of boosters sits behind the Go! bar.
9. Boss portraits are flat drawings beside 3D snakes.
10. Seven medals after the first win push the round's numbers off the page.
11. The ranking and the minimap cover snakes near the top on a phone.

## Cuts and known limits
- No second polish pass, and the first was partial. The last visual fixes (debris between fights, riddle layout, landscape ending) were not looked at again.
- No unattended 100-round loop.
- The online board shows Arena wins instead of highest world, because the server cannot check a solo climb.
- Besides the four things the plan allows, the server file holds a hash of the delete secret. Without it, anyone could delete anyone's record.
- People can still team up online with fresh ids. Stopping that needs per-address limits in front of the server.
- One server process, rooms in memory: a restart ends running rounds.
- The Docker image was never built, because there is no Docker here.
- Menus cannot be steered with a gamepad, only rounds can.
- Starting took 6 to 20 seconds here, almost all of it drawing and compiling shaders without a GPU. Unknown on real devices.

## For a person to do
1. Listen to all music and sounds. Nobody has heard them; only levels were measured.
2. Play on real phones: frame rate, heat, touch feel, vibration.
3. Host the server behind HTTPS.
4. Choose the final name. A published game is already called Snake Clash. It is one constant in `packages/content/src/title.ts`.
5. Get legal advice on children's privacy before opening online play.
