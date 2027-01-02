# Decisions

| # | Decision | Why |
|---|---|---|
| 1 | The sim runs in World 1 units ("relative size"); display multiplies by `arenaScale(N)` | Identical maths at World 1 and World 1,000,000,000, no precision trouble |
| 2 | Own `dsin/dcos/datan2` built from + - x / and sqrt | `Math.sin` may differ between browsers; those operations may not |
| 3 | Thickness and length follow log10 of relative size | Growth is visible early and levels off, so no snake fills the screen |
| 4 | Coil is detected by winding angle: 260 degrees of your body around a head closes the loop | A loop can never close exactly, because the victim's own neck passes through it |
| 5 | While a coil holds, the coiler circles by itself; Dash lets go | Holding a circle with a thumb drag is miserable; letting go must stay a choice |
| 6 | The trapped snake cannot bite the loop; it breaks out by dashing, at once at the marked thin point, after about 1.6 s elsewhere | Otherwise every big snake would just bite through and the signature move would never work |
| 7 | Boss "below 40%" means 40% of the size that must be bitten away before it can be devoured | Counting total size, most bosses are devoured before 40% and players would never see the rage phase |
| 8 | Any head contact devours the boss once it is smaller than you | Generous and clear: "now eat it" |
| 9 | Fonts Bagel Fat One and Figtree (OFL), bundled | Distinctive, readable, not a default |
| 10 | Bodies are one instanced tube mesh, bent in the vertex shader from a spine texture | Smooth lacquered bodies for every snake in a single draw call |

## Boss fights
- Weak points stay open until bitten or until rage, so a missed bite is not a lost turn.
- A bite is always exactly 10% of your size. Skill pays in time instead: after an attack that did not touch you, the boss rests 3.4 seconds longer and every spot you bite glows once more. From half the boss's size, simulated players win 88% of fights without a hit and 10% with the usual four.
- Bosses rest for different lengths (`rest` in `bosses.ts`) to even out attacks that are harder to read. A thorned boss pricks for 2% instead of 8%, or its fights were lost before they began.
- A closed coil around the boss's head stuns it and opens every weak point. It has a long cooldown.
- The first boss is gentler than the rest.
- Lava pools are wider than the boss's own body, otherwise nobody would ever see them.

## Growth and economy
- Two bots per solo round grow with the boss; the rest grow much slower. Without rivals, high worlds had nobody left to fear.
- Food gets leaner in high worlds (neededPower ^ -0.28). Without it, players snowballed and the last world came after 20 hours.
- The economy simulation uses odds measured from thousands of real rounds (`tools/economy/calibrate.ts`), not guesses. After changing sim balance, run it again.

## Online
- The server cannot check a player's solo climb, so the online board shows Arena wins in place of highest world. Highest world stays on the device board.
- The server file holds only: random id, hash of the delete secret, picked name, avatar, scores. The hash is what lets only you delete your record.
- Cosmetics and level go to people in the same room for the inspect card and are not stored.

## Presentation
- Entrances, poses, devour effects and crowns only change drawing. The sim never knows, so nothing can be bought that helps.
- Toasts for achievements won in a round became cards on the results page, because they covered the coins.

## After the reviews
- Bots leave people alone for the first 11 seconds of a solo round, bigger snakes start out of sight, and two small ones start in plain view.
- Crown Arena keeps itself close: growth slows far above the room's middle size and speeds up below it, a heavy King drops food, and people come back near the middle size. Before this, one snake wore the crown for 70% to 99% of a round.
- In solo rounds two rivals grow faster while a person is King, the more the further they are behind. What they gain that way is no food for whoever eats them; without that rule strong players feasted on them and skipped far ahead. They do not chase a bot King, or they grow into giants that eat the player.
- In solo rounds the King pulls food from further away, but a bot King grows slower, so the crown keeps moving.
- A coil closes earlier in solo rounds than online. The server decides when a coil closes, so on a slow line each one is a jolt; the easier coil more than doubled those.
- Skins from 40 gems ask before they are bought.

## Riddles removed
- The product owner asked for this: Riddle Waves were in the plan by mistake. `docs/PRD.md` stays as delivered; this entry overrules it.
- Golden fruit takes over as the source of cakes: the first one eaten in a solo round holds one. Somebody who caught both every round and got two cakes would rush past several economy targets.
- Without riddle snakes biting and distracting, people met the boss about 11% bigger, and strong players had an Epic skin before the first hour. Pellets and clusters feed 6% less to bring the tested difficulty back.

## Brushing gifts
- The product owner asked for rewards from BrushQuest, their tooth-brushing game on the same site. BrushQuest writes a counter (`brushquest-gifts-v1`: a random id and how many gifts it gave); this game only reads it and saves how many it opened. One writer each, so two open tabs cannot undo each other, and no codes or server are needed.
- Nothing shows unless that counter exists.
- On an iPad every home-screen icon has its own storage, so two icons may never see each other. BrushQuest therefore opens this game in its own window, with the counter in the link, and one icon holds both. The counter is a running total, so a link can be opened twice, or skipped, without losing or doubling a gift.
- A toothbrush button leads back to BrushQuest, because a home-screen app has no back button. The plan rules out links to outside sites; this one stays on the same site and only shows for families who use both.
- Gifts are small on purpose, about the size of a daily gift. They sit outside the economy model, which has no brushing in it.
- The counter is plain browser storage and can be edited. That is fine for a family; gifts never reach the online server.

## Updates while the game is open
- Screens load their code when first opened. After an update the browser removed the files of the build before, and a page still open from that build had dead buttons until it was reopened. The service worker now keeps one older build, and if a screen's code is missing anyway, the game saves and restarts itself, or says so when there is no connection. `npm run playtest -- update` checks both.

## Difficulty
- One choice of three, Relaxed, Normal and Hard, replaces the relaxed switch. It sits on the page before a round and in the settings. All numbers are in `DIFFICULTY` (`balance.ts`). Normal is what the sim uses when nothing is said, and what the economy is measured on.
- Relaxed has to be easy for a weak player: slower rounds, gentle snakes, 38% more growth, light hits, stronger bites, 90 seconds for the boss. It pays the same as Normal. Saves that had the relaxed switch on stay on Relaxed; all others start on Normal.
- Hard keeps the old hits and warnings and pays 5 more coins for a win. The plan's 10 coins for a win hold for the other two.
- Mainspring was the hardest boss by far: its three clock hands swept the rim 45% faster than a snake swims. It now has two hands that a snake can always outswim, and slower, narrower pistons, on every difficulty.
- Attack clocks follow the speed of the round. Before, relaxed rounds slowed the player but not the attacks.
- The online arena has no bosses and no difficulty.

## Pausing when the player is gone
- A solo round pauses when the page is hidden, loses focus or is frozen, when the page stood still for 3 seconds by the wall clock, and when somebody who plays by touch has not touched the screen for 8 seconds. The last two need no report from the device: a tablet's screen time notice or its sleep does not always send one.
- It never goes on by itself; the player taps Keep playing. The online arena waits for nobody, so there nothing changes.
- A tablet may throw the page away during a long break. The running round is therefore stored in the browser on every pause and every 5 seconds: its settings, the player's moves and a checksum of where it stood, a few kilobytes at most. A round is fully decided by its seed and the moves, so on opening the game plays them again without picture or sound, compares the checksum and shows the round paused. If an update changed the rules in between, the checksum differs and the round is let go, with a word about it.
- Finishing or leaving a round removes the stored copy; save codes do not contain it.
- When a brushing gift and a stored round are both waiting, the round comes first and the gift stays under Daily.

## Who can be coiled
- Only snakes you cannot eat: bigger ones and those within 5% of your size. A player's idea. Before, 24 of 26 coils in simulated rounds were around smaller snakes, where eating is better and the coil only took the steering away. One that shrinks below you during the squeeze stays caught. Bots follow the same rule, so a clearly bigger snake cannot trap you any more, only eat you. This narrows the plan's "a snake of any size".
- A bigger snake swims as fast as you, so a loop needs a dash, and the hint says so. In solo rounds a bot hesitates as soon as somebody starts to circle it. A clumsy simulated player who tries on purpose catches a bigger snake about 55 times in 100 on Normal and 70 on Relaxed, and is eaten about 27 and 15 times.
