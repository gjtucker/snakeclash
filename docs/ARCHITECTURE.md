# Architecture

```
packages/content  data only      balance, title, biomes, bosses, skins, riddles, achievements, trails, blades
packages/sim      pure rules     Round (step/inputs/events), Snake, boss brains, bots, economy formulas
apps/client       browser        app flow, render/, audio/, ui/, input/, save/, net/
apps/server       node + ws      rooms, authoritative Round, leaderboards
tools             scripts        verify, economy, playtest, screenshots, contact sheets
```

## Sim
`new Round(config)` then `round.step(inputs)` 30 times a second. `inputs[i]` belongs to `config.players[i]`.
Read `round.snakes`, `round.food`, `round.hazards`, `round.phase`, `round.kingId`, and `round.events` (pooled, valid until the next step).

## Rendering
`GameView.render(round, alpha, dt)` draws any Round-shaped object. Offline it is the live Round; online it is a `NetRound` that fills the same fields from snapshots.

## Client seams (used for parallel work)
- `audio/index.ts`: `class GameAudio` (see its file header for the contract).
- `ui/`: screens are functions returning an element; shared helpers in `ui/dom.ts`.
- `save/`: `SaveStore` is the only code touching localStorage.

## Who owns what
| Part | Files |
|---|---|
| Patterns, heads, catalog, VIP generator, trails, blades | `content/src/skins/`, `content/src/cosmetics.ts`, `client/src/render/{patterns,silhouettes,trails,blades}.ts` |
| Biomes, zones, home map and monuments | `client/src/render/biome*/`, `client/src/render/home-scene.ts` |
| Boss bodies and attack visuals | `client/src/render/{boss-view,boss-heads,hazards}.ts` |
| Online | `apps/server/`, `client/src/net/` |
| Audio | `client/src/audio/` |
| App flow, menus, saves, economy, sim | everything else |

A skin is data only: `SkinDef` = silhouette index + pattern index + palette + finish + cosmetic ids. `packSkin(id)` turns it into 16 floats in the row texture read by the shared shader. Heads are built by `HeadBuilder` from simple solids tagged with a `Part` code; eyes are painted in the shader.

`FxContext` + `playEvent` turn sim events into effects. `window.__game` (dev only) exposes `s` (Session), `view`, `advance(n)`.
