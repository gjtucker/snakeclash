# Snake Clash: working notes

Spec: `docs/PRD.md` (never edit). State: `docs/PROGRESS.md`. Choices: `docs/DECISIONS.md`. Interfaces: `docs/ARCHITECTURE.md`. Look: `docs/ART.md`.

## Commands
- `npm run dev` client (5173) + server (8787). `npm run build`, `npm run build:single` -> `dist/snake-clash.html`.
- `npm run verify` types, lint, unit tests, determinism, economy, skins, riddles (parallel, about a minute).
- `npm run playtest` real rounds in Chrome, screenshots to `artifacts/`.
- `npm run shots -- <name...>` single screenshots through the test hooks (see `tools/shots.ts`).
- One test file: `npx vitest run packages/sim/test/contact.test.ts`.

## Architecture rules
- `packages/sim` is pure: no DOM, no Date, no Math.random, no Math.sin/cos/atan2/pow in the step path (use `dmath.ts`). Same seed + inputs = same hash. ESLint enforces this.
- `packages/content` is data only. Every tunable number lives in `packages/content/src/balance.ts`.
- `content` imports nothing; `sim` imports `content`; apps import both. Never the other way round.
- The sim works in *relative* size (World 1 units). Shown size = relative x `arenaScale(world)`.
- Renderer reads `Snake`/`Round` objects and never changes them. Offline and online play feed the same renderer.
- Sim events are pooled and cleared every step: copy what you keep.
- No allocations in per-frame code: reuse vectors, arrays and strings.
- The title is `GAME_TITLE` in `packages/content/src/title.ts` and nowhere else.
- No outside requests, no assets from the web, no emoji as art (fonts differ per device); icons are inline SVG.

## Testing rules
- Run only the tests for what changed; the full suite once at the end of a milestone.
- After visual changes take screenshots at phone (390x844) and desktop (1280x720) and look at them.
- Never skip a test to get green. Never claim fps from this machine (software GL).

## Conventions
- TypeScript strict, 2 spaces, single quotes, small modules, comments only for the why.
- Bots are always marked as bots. No text that pressures, shames or mimics other games.
- Commit small, push at the end of each milestone.
