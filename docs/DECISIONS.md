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
- Biting without being hit builds a clean streak: each bite counts 12% more, up to five. Average play is close to a coin flip at q 0.65 and strong play can win from q 0.5.
- A closed coil around the boss's head stuns it and opens every weak point. It has a long cooldown.
- The first boss is gentler than the rest.
- Lava pools are wider than the boss's own body, otherwise nobody would ever see them.

## Growth and economy
- Two bots per solo round grow with the boss; the rest grow much slower. Without rivals, high worlds had nobody left to fear.
- Food gets leaner in high worlds (neededPower ^ -0.33). Without it, players snowballed and the last world came after 20 hours.
- The economy simulation uses odds measured from thousands of real rounds (`tools/economy/calibrate.ts`), not guesses. After changing sim balance, run it again.

## Online
- The server cannot check a player's solo climb, so the online board shows Arena wins in place of highest world. Highest world stays on the device board.
- The server file holds only: random id, hash of the delete secret, picked name, avatar, scores. The hash is what lets only you delete your record.
- Cosmetics and level go to people in the same room for the inspect card and are not stored.

## Presentation
- Entrances, poses, devour effects and crowns only change drawing. The sim never knows, so nothing can be bought that helps.
- Toasts for achievements won in a round became cards on the results page, because they covered the coins.
