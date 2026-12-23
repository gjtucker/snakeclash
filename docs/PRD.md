# Build Snake Clash: full build prompt and PRD

You are the whole studio for this game: design, engineering, art, audio, QA and release. Build the complete game described here, from an empty repository to a polished, playable release, and keep going until it meets the Definition of Done in Part 5.

The bar is a game people would believe came from a top studio. You have no art team or asset store, so win on feel, coherence, craft and stability rather than on photorealism or volume of content. A smaller game where every second feels great beats a big one with rough edges.

**How this document works**

- Part 1: how to work
- Part 2: the PRD, which says what to build
- Part 3: technical requirements
- Part 4: build order and quality gates
- Part 5: Definition of Done
- Appendix: decisions already made on open questions

"Must" items are requirements. Everything else is a strong default: if you find something better, use it and log the reason in `docs/DECISIONS.md`. How you implement things is up to you.

---

# Part 1. How to work

**Start here.** Before writing game code:

1. Save this entire document, unchanged, as `docs/PRD.md`, unless it is already in the repository. Re-read the relevant section at the start of each milestone, because earlier conversation may have been summarized.
2. Create `CLAUDE.md` with the commands, architecture rules, testing rules and conventions below, kept under 150 lines.
3. Create `docs/PROGRESS.md` (milestone checklist, current state, next step, known issues) and `docs/DECISIONS.md`.
4. Tell me your plan in a few sentences, then start. Don't wait for approval.

**Autonomy.** I may be away for hours. Don't stop to ask about design, naming, libraries or scope. Choose, log the choice, and continue. Stop only if you need a credential, a payment, or something that can't be undone outside this repository. If one task is blocked, note it and move on to the next.

**Protect the work.** This runs on a cloud machine that can pause or be replaced. Commit small and often, push at least at the end of every milestone, and keep `docs/PROGRESS.md` accurate enough that a fresh session could continue from it alone.

**Always playable.** From milestone 1 on, the main branch must build and run. Never leave it broken at the end of a work session.

**Parallel work.** Use subagents only where the parts are truly independent, such as audio, skin shaders, menus, the server and boss patterns. First write the shared types and interfaces in `docs/ARCHITECTURE.md`, give each agent its own folders, and integrate yourself. Treat other agents' comments as input to check, not as orders.

**Testing discipline.** While working, run only the tests for what you changed. Run the full suite once at the end of each milestone. Don't re-run passing tests without a reason. Keep each check script under about a minute and run independent checks in parallel.

**Look at the game.** Passing tests do not mean it looks or feels right. After every visual or gameplay change that matters, run the game in the installed Chrome, take screenshots at phone and desktop sizes, look at them, and fix what looks weak. For motion, capture a short series of frames.

**Be honest about what you can't check.** Say so plainly in `docs/PROGRESS.md` rather than claiming success:

- You can't hear. Check audio by rendering it offline and measuring peaks, loudness and silence, and list it for a human listen.
- The cloud machine probably has no real GPU, so its frame rate says little about a phone. Judge rendering cost by draw calls, triangles and CPU time per frame, and list real-device testing as a human step.
- Never write "done", "tested" or "60 fps" unless you ran something that shows it.

**Updates.** Send a short update when you start a milestone, change the plan, or start something slow.

---

# Part 2. Product requirements

## 2.1 Vision

**One line:** Eat, grow, take the crown, then face a boss that is bigger than you.

**The fantasy:** You start small in an arena full of snakes. Ninety seconds later you are the biggest thing on the map, wearing the crown, and the ground shakes because the boss has arrived.

**Audience:** Everyone from about age 7 up, including parents playing beside their kids. Readable by a child in ten seconds, deep enough for an adult to chase mastery.

**Platform:** Web browser, on phones first and desktop equally supported. Installable as a PWA. Single-player works fully offline.

**Session:** One round takes 2 to 3 minutes. "One more round" should be the natural reaction to both winning and losing.

**Design pillars.** Use these to settle any argument:

1. **Growth you can feel.** Size changes how the snake looks, moves, sounds and is treated by others.
2. **Small can beat big.** Skill always offers a way out. The coil move (2.3) is the heart of this.
3. **Every loss pays.** A defeat always gives something and shows how close you were.
4. **Instantly readable.** At any moment a player knows who is dangerous, who is food, and who is winning.
5. **Generous and honest.** No real money, no ads, no random boxes, no guilt.

**Originality (must).** "Snake Clash" is a working title; a published mobile game already uses that name. Keep the title in one config constant so it can be changed in one edit. Don't imitate that game's art, interface, logo, characters, skin names or text, or any other game's. No skin, boss or name may resemble an existing character or brand.

## 2.2 Core loop

```
Home -> Loadout (skin, boosters) -> Arena (90 s) -> Boss Gate (5 s) -> Boss (up to 60 s) -> Results -> Upgrade -> next round
```

- **Moment to moment:** steer, eat, dash, hunt smaller snakes, avoid bigger ones, coil.
- **Round:** grow as large as possible before the boss arrives, then beat it.
- **Session:** clear worlds, spend coins on upgrade packs and gems on skins, boosters and monuments.
- **Long term:** climb toward World 1,000,000,000, build all monuments, and chase the 20,000 VIP skins.

Being eaten in the arena ends the round as a loss and goes to Results. From tapping Play Again to moving again must take under 3 seconds.

## 2.3 Core gameplay

**Controls.** One thumb must be enough.

| Device | Steer | Dash |
|---|---|---|
| Touch | Drag anywhere; the snake turns toward the drag direction | Second finger or on-screen button (left or right side option) |
| Mouse | Snake follows the pointer | Hold left button or Space |
| Keyboard | Arrow keys or WASD | Space or Shift |
| Gamepad | Left stick | A button or right trigger |

**Movement.** Constant forward motion with a limited turn rate. Bigger snakes turn a little wider and look heavier, but never feel sluggish. Dash is about 1.8x speed and burns 1% of size per second, dropped behind as food. It is unavailable below a small minimum size.

**Size.** Size is the one number that matters and floats above every snake's head. Use short forms: 950, 1.2K, 3.4M, 200B. On-screen thickness and length follow size relative to the current world, so the game always reads well, from World 1 to World 1,000,000,000. Growth in thickness must level off so no snake fills the screen, and the camera pulls back smoothly as you grow.

**Contact rules (must):**

| Contact | Result |
|---|---|
| Head to head, one snake at least 5% larger | The larger devours the smaller and gains 60% of its size; the rest scatters as food |
| Head to head, within 5% | Both bounce, lose 3%, and flash |
| Larger snake's head hits smaller snake's body | Bites the tail off at that point; the severed part becomes food |
| Smaller snake's head hits larger snake's body | The smaller bounces off and loses 5%; brief protection so it can't happen twice in a row |
| Head hits own body | Passes through |
| Arena edge | Soft wall: slide along it, no death |

**Danger colors.** Other snakes' size labels show whether you can eat them: edible, even, or dangerous. Always pair color with an icon or shape.

**Coil (signature move).** Close a loop of your own body around another snake's head and keep it closed for 1 second to constrict it. A constricted snake of *any* size loses 10% of its size per second to you as food until it breaks out or the loop opens. Dashing at the loop's thinnest point breaks out. This is how small beats big. It needs a clear build-up visual, a satisfying squeeze and its own sound.

**Food.** Common pellets, richer clusters in risky places, a rare golden fruit announced to everyone, and the remains of defeated snakes. Eating quickly builds a combo that raises the pitch of the eating sound and adds up to +25% growth.

**King Crown (must).** The largest snake in the arena always wears a visible crown, also shown on the minimap and leaderboard. To avoid flicker, the crown changes hands only when a challenger is at least 2% larger. Taking it triggers a short fanfare and a banner. Time spent as King is tracked in the profile.

**Riddle Waves (must).** Once per round, at a random moment in the middle 40 seconds:

1. A riddle appears at the top of the screen for 6 seconds.
2. A wave of 3 or 4 slow snakes enters, each carrying one possible answer as an icon plus a word.
3. Eat the correct one: the whole wave bursts into food and you earn 1 Multiplier Cake.
4. Eat a wrong one: the wave turns hostile for 8 seconds, and the right answer is shown on the Results screen.
5. Ignore it: the wave leaves. No penalty.

Write at least 150 original riddles in three difficulty levels, suitable for ages 7 and up, each with exactly one defensible answer. No copied riddles. Don't repeat one until the pool for that difficulty is used up. Riddles can be turned off in settings, in which case cakes come from golden fruit.

**Bots.** The arena holds about 24 snakes. Bots have distinct personalities: grazer, hunter, coward, crown chaser and coiler. They obey the same rules, turn rates and vision limits as players, and they make human mistakes. Bots are always marked as bots. Never present them as real people.

## 2.4 Bosses and world progression

**Boss size (must).** For World *N*:

```
bossSize(N) = 1,200 + 200 x (N - 1)
```

| World | Boss size |
|---|---|
| 1 | 1,200 |
| 2 | 1,400 |
| 10 | 3,000 |
| 100 | 21,000 |
| 1,000 | 201,000 |
| 1,000,000,000 (cap) | 200,000,001,000 |

"Level" and "World" mean the same thing. World 1,000,000,000 is the final world. Beating it shows a true ending and unlocks endless replay at the cap. All of these fit safely in a JavaScript number.

**Arena scale.** Everything that gives size in the arena (food, bots, start size) is multiplied by:

```
arenaScale(N) = (bossSize(N) / 1,200) ^ 0.84
```

Because this grows slightly slower than the boss, players need permanent upgrades to keep up, but never an impossible amount: about 21x total growth power at the cap. World 1 start size is 100.

**Boss fight.** The boss's size is also its health.

- Let `q = your size at the boss gate / boss size`.
- Each bite on a glowing weak point removes 10% of *your* current size from the boss.
- When the boss's remaining size drops below yours, the next head bite devours it. That is the win, so make it spectacular.
- If you arrive already larger than the boss, it still gets one full attack pattern before it can be devoured, so there is always a fight.
- Each boss hit costs you 8% of your size. Falling below 20% of your starting fight size, or 60 seconds passing, is a loss.
- A skilled player should be able to win from about q = 0.5. At q = 0.65 the fight should be close to a coin flip for an average player.
- Tune food and bots so that, in World 1 with no upgrades, a beginner usually reaches the boss at q of 0.45 to 0.6, and an experienced player at 0.65 to 0.95.

**Boss roster.** Six boss types, each with a unique silhouette, entrance, two attack patterns, an enraged phase below 40% and a clear warning before every attack. Rotate them by world and combine them with eight modifiers (for example splitting, armored, frost trail, mirrored) so long climbs stay fresh. Suggested starting points, all original designs: a horned sand serpent, a glass eel, a two-headed vine snake, a clockwork snake, a storm wyrm and a volcanic python.

**World Warp.** Winning advances one world. Winning with `q >= 1` advances further:

```
steps = clamp( floor( N x (q - 1) x 2 ), 1, 2 x N )
```

This is what makes the billion-world cap truly reachable. Show it as an exciting jump through worlds, not just a number changing.

**Grit.** Each loss in a row adds +5% growth in the next round, up to +30%. It resets on a win. Show it as a badge of honor, never as pity.

**World select.** Players can replay any cleared world.

**Biomes.** Six visually distinct biomes, changing every 5 worlds and repeating with variations in time of day, weather and layout. Each has its own palette, props, ambient life, music variation and one light gameplay feature, such as speed vents, tall grass that hides small snakes, or ice that widens turns.

## 2.5 Economy

All currency is earned by playing. There are no real-money purchases anywhere, and no code prepared for them.

**Currencies**

| Currency | Earned from | Spent on |
|---|---|---|
| Coins | Every round, daily rewards | Upgrade packs |
| Gems | Boss wins, daily rewards | Skins, boosters, monuments, rematches |
| Multiplier Cakes | Riddle Waves, daily rewards | Multiplying a round's coins on the Results screen |
| Boosters | Bought with gems, daily rewards | Advantages at the start of a round |

**Coins per round**

- Loss: **1 coin** base, plus 1 bonus coin for each 20% of the boss's size you reached, up to +4. The round must last at least 15 seconds to pay.
- Win: 10 coins.
- Then multiply by the skin tier multiplier (2.6), the monument bonus, and any cakes used.
- Show the calculation on the Results screen step by step, with satisfying counting.

**Gems**

- 1 gem per boss win, plus 5 whenever a win crosses into a new block of ten worlds.

**Multiplier Cakes (must).** After the round ends, the player may spend 0 to 3 cakes: 1 cake is x2, 2 cakes x3, 3 cakes x4 on that round's coins. They can be used after a death or a win. Show the exact result before confirming. Hold up to 99.

**Upgrade packs (coins)**

| Pack | Effect per level | Max level | Cost of the next level (current level *L*) |
|---|---|---|---|
| Appetite | +5% growth from all food | 200 | `ceil(8 x 1.06^L)` |
| Thick Scales | +1% to all size gained | 100 | `ceil(12 x 1.0812^L)` |
| Magnet | Wider pickup range | 10 | `50 x 2^L` |
| Second Wind | Dash burns less size | 10 | `50 x 2^L` |

Appetite and Thick Scales multiply each other. Show the exact before and after values on each pack.

**Boosters (gems)**

| Pack | Price |
|---|---|
| 1 booster | 12 gems |
| 10 boosters | 100 gems |
| 20 boosters | 200 gems, plus 3 Multiplier Cakes |

At loadout, choose up to three different effects, one booster each: **Head Start** (+50% starting size), **Shield** (survive being devoured once, losing 30% instead), **Frenzy** (double growth for the first 15 seconds), **Lure** (food drifts toward you for the first 30 seconds).

**Monuments (gems).** Each biome has a monument on the home map, built in three stages for 10, 25 and 50 gems. Each stage permanently adds +3% coins and visibly transforms that part of the map. This is how gems build worlds.

**Rematch (gems).** Once per round, after losing to a boss, pay 3 gems to fight it again at once with the size you brought.

**Daily rewards.** A seven-day track. Missing a day pauses it and never resets it.

| Day | Reward |
|---|---|
| 1 | 10 coins x your tier multiplier |
| 2 | 1 booster |
| 3 | 5 gems |
| 4 | 20 coins x your tier multiplier, 1 cake |
| 5 | 2 boosters |
| 6 | 5 gems |
| 7 | 10 gems, 3 cakes |

**Balance targets.** These come from a simple simulation of three skill levels that spent every gem on the next skin tier. Rebuild the simulation in `tools/economy` using the real game formulas, check it against bots playing the real game, and tune constants until the results land in these ranges:

| Milestone | Target |
|---|---|
| First boss win | Round 1 to 3 |
| First upgrade pack | By round 3 |
| First Easy skin | Within 20 minutes |
| First Epic skin | 1 to 2 hours |
| First Legendary skin | 3 to 6 hours |
| First Impossible skin | 10 to 20 hours |
| World 1,000,000 | 6 to 15 hours |
| World 1,000,000,000 | 40 to 150 hours |
| Long-run win rate | 45% to 65% |

Don't change the boss size formula, the 1-coin loss base, the skin price ranges, the 30x multiplier or the 100 and 200 gem booster packs. Tune anything else, and keep every constant in one data file.

## 2.6 Skins

**Tiers (must)**

| Tier | Price in gems | Coin multiplier | Handmade skins | Look |
|---|---|---|---|---|
| Starter | Free | 1x | 3 | Clean and charming |
| Easy | 2 to 4 | 2x | 12 | Original heroes and simple snakes |
| Rare | 5 to 16 | 3x | 14 | Distinct patterns and head shapes |
| Epic | 40 to 180 | 6x | 14 | Animated patterns, custom trail |
| Legendary | 181 to 370 | 12x | 10 | Custom silhouette, trail and devour effect |
| Impossible (VIP) | 371 to 600 | 30x | 10 | Everything above, plus a unique entrance, victory pose and crown |

- The multiplier comes from the best tier you own, not the skin you wear, so players can wear what they love. Multipliers don't stack.
- No skin is priced from 17 to 39 gems. That gap is intentional.
- Skins never change size, speed or hitboxes.

**The 20,000 VIP collection (must).** On top of the 10 handmade Impossible skins, there are exactly **20,000 numbered VIP skins**, generated by code:

```
20 silhouettes x 25 animated patterns x 40 palettes = 20,000
price(id) = 371 + floor(id x 230 / 20,000)      for id 0 to 19,999, giving 371 to 600
```

- The same id always produces the same skin on every device.
- Every combination must look good. Build the palettes and patterns to work together, view contact sheets of random samples, and fix weak ones.
- A test must prove there are 20,000 unique combinations with prices in range.
- Players browse by silhouette, pattern, color and price, search by number, save favorites, and preview any skin in motion before buying. They always see exactly what they are buying. Nothing is random.
- Each has a generated name and its number, for example "Ember Lattice No. 04,217".

**Trails and blades (must).** Trails are effects that follow the snake. Blades are cosmetic fins, ribbons or edges attached along the body. At least 12 trails and 8 blades, unlocked through achievements, monuments and Epic or higher skins. They must never hide danger or make hitboxes unclear.

## 2.7 Social and identity

**Profile.** Editable avatar (built from parts: snake head, background, frame, badge), editable display name, level, best size, bosses beaten, time as King, favorite skin, and achievements.

**Inspect other players (must).** Tap or click any snake during countdown or on Results, or any name on a leaderboard, to see a card with their level, skin, best size and crown time. Works for bots too, which are clearly marked.

**Crown Arena (online mode).** Three-minute rounds for up to 12 people, with bots filling the room to 20.

- Everyone starts at the same size, and upgrades and boosters don't apply. Skins, trails and names do. Skill decides.
- The winner is whoever holds the crown longest, so the lead matters all round long.
- Pays coins like a normal round: top three earn the win amount, others the loss amount.
- Join by quick play or a short room code to play with friends.
- If the server can't be reached, say so in friendly words and offer the same mode with bots.

**Leaderboards.** Highest world, biggest size and longest crown time. Local ones always work; online ones appear when the server is available.

**Achievements.** At least 40, mixing skill, exploration and silliness.

## 2.8 Player safety

Children will play this, so these are musts:

- No ads, payments, chat, links to outside sites, analytics or tracking.
- No accounts, emails or personal information. The save lives on the device, with an export and import code.
- Online names come from a word-combination picker. Custom typed names show only on the player's own device.
- The server stores only a random player id, picked name, avatar and scores, with a way to delete them from settings.
- No pressure tactics: no fake countdowns, no streaks lost, no misleading buttons.
- A gentle optional break reminder.
- No blood or cruelty. Defeated snakes burst into colorful food.
- No more than three bright flashes per second, ever.

## 2.9 Look, sound and feel

**Art direction.** Stylized 3D seen from a high angled camera: glossy, tactile, toy-like snakes in warm miniature dioramas with soft shadows and rich light. Snakes are the most saturated things on screen, and environments stay quieter so gameplay reads. Write a one-page art bible in `docs/ART.md` before making content, with palette, light, shape language, materials, type and interface style, and hold everything to it. Avoid the generic look: no purple gradient menus, no default fonts, no floating neon grid.

**Snakes must feel alive.** Heads look at food and threats, eyes blink and widen, tongues flick, bodies ripple when they swallow, and faces react to fear, triumph and being King.

**Game feel.** Give every important action a layered response:

| Moment | Response |
|---|---|
| Eat a pellet | Small head pop, sparkle, rising note |
| Devour a snake | 60 to 90 ms freeze, camera punch, burst, bulge travelling down the body, deep gulp |
| Take the crown | Crown drops in with a bounce, light sweep, fanfare |
| Coil closes | Loop glows and tightens, tense rising sound, then a pop |
| Near miss with a bigger snake | Quick whoosh, slight vignette |
| Boss arrival | Music drops out, ground shakes, shadow, name card, roar |
| Boss devoured | Slow motion, huge burst, gems fly to the counter |
| Results | Numbers count up in rhythm, cakes stack and smash into the total |

**Interface.** Clear type at phone size, tap targets at least 44 px, safe areas respected, portrait and landscape. Transitions fast and purposeful. In play, show only: size, timer, boss target bar, top five, minimap and dash. The home screen shows your snake alive on the world map with monuments, not a wall of buttons.

**Audio.** All generated in code with Web Audio. Music has layers that respond to play: calm, hunted, King, boss, victory. Each biome varies the theme. Sounds shift slightly each time so they don't grate. Separate volume sliders for music and effects, and nothing plays before the first tap.

**First-time experience.** No text tutorial. The first round teaches by situation: food ahead, then a smaller snake, then a bigger one, then a chance to coil, with a short hint only if the player hasn't done it. A new player should be moving within 10 seconds of opening the game.

**Accessibility.** Color-blind-safe danger markers, reduced motion, screen shake slider, larger text, high contrast, remappable keys, one-handed play, vibration toggle, and a relaxed mode with slower speed and gentler bots.

## 2.10 Not in this version

Real-money purchases, ads, chat, clans, user accounts, native app store builds, user-made content, and seasonal events. Don't build foundations for them.

---

# Part 3. Technical requirements

**Stack.** TypeScript in strict mode, Vite, Three.js on WebGL 2, HTML and CSS for menus and HUD, Node with WebSockets for the server, Vitest for tests, and the installed Chrome driven by Playwright or Puppeteer for play tests. Keep other dependencies few. Check current documentation for library versions rather than relying on memory.

**No outside assets.** The machine may only reach package registries, and the game must work offline. Make all models, textures, icons, music and effects in code. Fonts must be installed from a package with an open license and bundled. The game makes no outside requests except to its own server.

**Structure.**

```
packages/sim       Pure game rules. No DOM, no rendering, no clock, seeded randomness only.
packages/content   All data: balance constants, skins, bosses, biomes, riddles, achievements.
apps/client        Rendering, input, audio, interface, saves.
apps/server        Rooms, authoritative simulation, leaderboards.
tools              Economy simulation, skin checks, bot play tests, screenshots.
```

The most important rule: the same `packages/sim` runs in the browser, on the server and in tests. The same seed and inputs must always give the same result.

**Simulation.**

- Fixed 30 steps per second everywhere, with rendering interpolated to the display rate. Cap catch-up steps so a slow moment doesn't make snakes teleport.
- Simulate only each snake's head. Record its path and place body segments by looking up points along that path, filling gaps at high speed.
- Use a spatial grid for collisions and food. No all-against-all checks.
- Bots think less often than the simulation steps, staggered, with turn rates limited like players.

**Rendering.**

- Draw snake bodies, food and props with instancing.
- Use one skin shader driven by per-instance data (pattern, palette, finish), so all 20,000 VIP skins share a material.
- Create display objects only for snakes near the view and release them soon after they leave.
- Three automatic quality levels, adjustable in settings.

**Online.**

- The server decides everything. Clients send only input.
- Send snapshots about 15 to 20 times per second, only for what is near each player.
- Predict the local snake with the same shared code, correct small errors smoothly and snap only on large ones. Interpolate everyone else.
- Validate and rate-limit all messages, and never trust sizes, coins or scores from the client.
- Handle reconnects within 15 seconds.
- Test with simulated delay (150 ms) and packet loss (2%).

**Saves.** Versioned, with migrations. Recover from damaged data by falling back to the last good copy. Never lose progress on update. Because saves are on the device and can be edited, online leaderboards accept only results the server produced itself; single-player records stay local.

**Budgets**

| Measure | Limit |
|---|---|
| Simulation step, 24 snakes, on this machine | 3 ms at the 95th percentile |
| Draw calls in a busy arena | Under 100 on medium quality |
| Triangles in view | Under 300,000 on medium quality |
| First download, compressed | Under 3 MB |
| New memory per frame during play | Near zero, with no steady growth over 10 minutes |
| Target on a mid-range phone | 60 fps (needs a human check) |

**Test hooks (development builds only).** Support URL options for seed, world, skin, biome, boss, state, autoplay, speed and freeze, plus a small `window.__game` interface to read state and send inputs. Use these to reach any screen in seconds, including World 1,000,000,000 and every boss.

**Commands (must)**

| Command | Does |
|---|---|
| `npm run dev` | Runs client and server together |
| `npm run build` | Production build |
| `npm run build:single` | One self-contained HTML file of the full single-player game at `dist/snake-clash.html` |
| `npm run verify` | Types, lint, unit tests, determinism, economy targets, skin catalog and riddle checks |
| `npm run playtest` | Plays full rounds in Chrome, checks for errors, and saves screenshots to `artifacts/` |

Also provide a Dockerfile for the server, a GitHub Actions workflow that runs `verify`, and a README that lets a non-expert run and host the game.

---

# Part 4. Build order and quality gates

Work in this order. Each milestone ends with: `verify` passing, a look at real screenshots, updated progress notes, a commit and a push.

**M0. Foundations.** Project setup, architecture and interfaces, art bible, balance data, commands, test hooks.

**M1. The toy.** One arena, one snake, food, bots, contact rules, dash, coil, crown, camera, core effects and sounds. *Gate: 90 seconds of play is fun with no rewards at all. If it isn't, stay here and fix it. Nothing later can rescue a dull core.*

**M2. The round.** Boss gate, first two bosses, Results, coins, cakes, Grit, World Warp, quick restart. *Gate: bots of three skill levels can play the complete loop unattended for 100 rounds with no errors or stuck states.*

**M3. The climb.** Upgrade packs, gems, boosters, monuments, rematch, daily rewards, saves, Riddle Waves, economy simulation. *Gate: all balance targets met.*

**M4. The collection.** Skin shader, all handmade skins, the 20,000 VIP skins, trails, blades, shop and browser, profile and avatar. *Gate: contact sheets of every handmade skin and 200 random VIP skins look good.*

**M5. The show.** All six biomes, all six bosses and eight modifiers, adaptive music, home map, first-time experience, accessibility, achievements.

**M6. Together.** Server, Crown Arena, room codes, inspect cards, leaderboards, reconnect. *Gate: 12 simulated clients play full rounds under delay and packet loss, and a cheating client gains nothing.*

**M7. Polish and release.** Independent reviews, fixes, performance, docs, release builds.

**If you run short of time or budget,** finish the current milestone properly, then go straight to M7 for what exists. Cut content amounts before quality, and list every cut in `docs/PROGRESS.md`. Never leave a feature half-working or a button that does nothing.

## Independent review

Builders judge their own work too kindly. At the end of M1, M3, M5 and M7, start a fresh subagent as a demanding critic. Give it only the running build, the test hooks, Part 2 and this rubric, not your own opinion of the work. It must play the game in Chrome, capture evidence, and score each line from 1 to 10 with specific problems and how to reproduce them.

| Criterion | What an 8 means | Needed |
|---|---|---|
| Feel | Every action is responsive and satisfying; losing feels fair | 8 |
| Visual quality | Coherent, distinctive, polished in every screenshot; nothing looks like a placeholder or template | 8 |
| Clarity | A new player understands danger, goal and reward without help | 8 |
| Depth | Real decisions each round; coil, crown and boss reward skill | 7 |
| Completeness | Everything claimed works from start to finish | 9 |
| Stability | No errors, stuck states, overlapping text or lost saves | 9 |

Any score below the mark fails the review. Fix the biggest problems first, then review again with a new critic, up to three rounds per milestone. If something still falls short, record it honestly and move on.

**Final polish pass (M7).** Go through every screen and every moment in the game-feel table and ask what would make a player show it to a friend. Make the visuals look better: light, materials, composition, animation timing, type and spacing. Do two full passes with new screenshots each time.

---

# Part 5. Definition of Done

All of these are true, and you have shown the output that proves it:

1. `npm run verify` and `npm run playtest` exit successfully on a fresh clone.
2. A new player can go from first open to a first boss win, a first upgrade and a first skin without help.
3. Boss sizes match the table in 2.4 exactly, including World 1,000,000,000, and the game plays correctly at the cap.
4. A loss with no bonuses or multipliers pays exactly 1 coin.
5. Every tier's prices and multipliers match 2.6, and the 20,000 VIP skins pass the uniqueness and price test.
6. Boosters cost 12, 100 and 200 gems, and all four effects work.
7. Multiplier Cakes work after a death, with the maths shown correctly.
8. The crown is always on the largest snake, subject to the 2% rule, in single-player and online.
9. Riddle Waves, trails, blades, avatars, name editing, inspect cards, daily rewards, monuments and leaderboards all work.
10. Crown Arena passes the 12-client test, and single-player works fully offline.
11. The economy simulation meets the balance targets.
12. All budgets that can be measured on this machine are met, with numbers recorded.
13. The final independent review passes the rubric, or three rounds are done and every remaining shortfall is recorded.
14. `dist/snake-clash.html` opens and plays by itself.
15. No placeholder art, unfinished text, dead buttons, console errors or outside requests.

Finish with a short release report in `docs/RELEASE.md` and in your last message: what was built, how to play it, measured results, review scores, everything cut or imperfect, and what a human still needs to do. That last list must include listening to the audio, playing on real phones, hosting the server, choosing a final name, and getting legal advice on children's privacy before any public launch.

---

# Appendix. Decisions made on the original draft

These settle gaps in the first draft. The owner may change any of them, so keep each one easy to change in the data files.

| Open question | Decision | Why |
|---|---|---|
| What are the 20,000 VIP skins? | The exact size of a numbered, code-generated VIP catalog | Real, testable and collectible, without 20,000 hand-made pieces |
| What do Multiplier Cakes do? | x2, x3 or x4 on the round's coins for 1, 2 or 3 cakes | Makes a loss exciting and suits a 1-coin base |
| 10 boosters: 100 or 20 gems? | 100 | Matches 20 for 200; at 20 gems a booster would cost 2, less than a good boss win earns |
| Price of a single booster? | 12 gems | Makes the 10-pack a small saving |
| 20 boosters has no discount over 10 | Price kept at 200, with 3 cakes added | Gives a reason to buy it |
| What does the one billion cap mean? | The highest world, with a boss of 200,000,001,000 | Follows the +200 per world rule exactly |
| How could anyone reach it? | World Warp on strong wins | One world per win would take thousands of years |
| Is the 1-coin loss too slow? | Kept as the base, with a bonus for how close you got | Multipliers up to 30x and cakes do the rest |
| How do gems build worlds? | Monuments, plus boss rematches | Gives gems a visible, lasting use |
| Prices between 17 and 39 gems | Left empty | The draft jumps from Rare (16) to Epic (40) |
| Multiplier from worn or owned skin? | Best tier owned | Players shouldn't have to choose between style and coins |
| Real money? | None | Suits a young audience and keeps the design honest |
