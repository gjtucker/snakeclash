# Snake Clash

A 3D snake game for phones and desktops. Eat, grow, take the crown, then face a boss that is bigger than you. Climb from World 1 to World 1,000,000,000, alone and offline or in 12-player Crown Arena rounds. No ads, no payments, no tracking.

"Snake Clash" is a working title. Change it in one place: `packages/content/src/title.ts`.

## Play
- **One file:** `npm run build:single`, then double-click `dist/snake-clash.html`. The whole single-player game, no server needed.
- **Everything:** `npm install`, `npm run dev`, open http://localhost:5173.

| | Phone | Desktop | Gamepad |
|---|---|---|---|
| Steer | Slide your thumb | Move the mouse, or arrows / WASD | Left stick |
| Dash | Hold the bolt | Hold the mouse button or Space | A or right trigger |
| Pause | Pause button | Esc | Start |

Eat what is smaller. Bite tails of what is bigger. Dash in a circle around a bigger snake to trap it.

## Commands
| Command | Does |
|---|---|
| `npm run dev` | Client and server together |
| `npm run build`, `npm start` | Production build, then serve game and online play on port 8787 |
| `npm run build:single` | `dist/snake-clash.html` |
| `npm run verify` | Types, lint, unit tests, determinism, economy targets, skins |
| `npm run playtest` | Plays real rounds in Chrome and checks every screen. Needs `npm run build:single` first for the one-file part |

## On a tablet or phone at home
Run `npm install`, `npm run build` and `npm start` on a computer in the same Wi-Fi, then open the address it prints (like `http://192.168.1.23:8787`) on the tablet. The computer must stay on. Progress is saved in the tablet's browser, for that address.

## Solo play on GitHub Pages
Once: in the repository, Settings, Pages, set Source to "GitHub Actions". Then, now and for every update: Actions, "Publish solo game", Run workflow. The page has no server, so Crown Arena is played with bots and leaderboards show this device only. Progress is saved in the browser, for that address.

## Brushing gifts from BrushQuest
[BrushQuest](https://github.com/gjtucker/brushquest) can hand out gifts here: coins, gems, cakes, boosters and free upgrades, for finished brushings, up to two a day. It is off until a parent turns on "Snake Clash gifts" in BrushQuest's parent dashboard; until then this game shows nothing about it. Open gifts under Daily. There are no codes: both games are on the same site and share browser storage. Home-screen apps on an iPad or iPhone each have their own storage, so BrushQuest's button to this game also carries the gift count in its link. On those devices start this game with that button, not from an icon of its own. A toothbrush button on the home map leads back. It does not work with `npm start` or the one-file version. Rewards are `BRUSH_GIFTS` in `balance.ts`.

## Hosting online play
`docker build -t snake-clash . && docker run -p 8787:8787 -v snake-data:/data snake-clash`, or `npm run build && npm start` on any machine with Node 22. One process serves the page, the WebSocket and the leaderboards. Put HTTPS in front of it. Settings: `PORT`, `HOST`, `DATA_DIR`, `ALLOWED_ORIGINS`, `MAX_CLIENTS`.

## Where things are
`packages/sim` game rules, no browser code · `packages/content` all data and balance numbers · `apps/client` the game you see · `apps/server` online rooms · `tools` checks and measuring · `docs` plan, decisions, release notes.
