/**
 * Contact sheets of the bosses: npx tsx tools/boss-shots.ts [desk|phone|close] [boss,boss] [state,state] [modifier] -> artifacts/shots/boss-<size>-<boss>.png
 * It drives a real Round and the real GameView on an empty page, so it does not depend on menus or the HUD.
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { BOSSES, MODIFIERS } from '@snake/content';
import { base, root } from '../apps/client/vite.shared.ts';
import { launch, serveFolder } from './browser.ts';

const [size = 'desk', only = 'all', states = 'all', modifier = 'none'] = process.argv.slice(2);
const VIEW = { desk: [640, 380], phone: [300, 560], close: [560, 420] }[size] ?? [640, 380];
/** What to wait for. `R` is the round, `B` its boss brain, `t` how far into its state it is. */
const STATES: Record<string, string> = {
  enter: `B.state === 'enter' && t > 0.75`, enter2: `B.state === 'enter' && t > 1.35`,
  warnA: `B.state === 'warn' && t > 0.78 && B.attacksDone === 0`, attackA: `B.state === 'attack' && t > LATE && B.attacksDone === 0`,
  open: `B.state === 'recover' && t > 0.7`, late: `B.state === 'recover' && t > 2.4`,
  warnB: `B.state === 'warn' && t > 0.78 && B.attacksDone === 1`, attackB: `B.state === 'attack' && t > LATE && B.attacksDone === 1`,
  rage: `B.raging && B.state === 'attack' && t > LATE`, stun: `B.state === 'stun' && t > 0.8`, ready: `B.state === 'dazed' && t > 0.8`,
  // Only on request: the helpers of Splitting, and the moment the boss is swallowed.
  split: `R.snakes.some((s) => s.kind === 'minion' && s.alive && s.presence > 0.95)`, gone: `!B.snake.alive && ++window.after > 9`,
};
/** The most telling moment of each attack, seconds since the warning began. */
const LATE: Record<string, number> = { charge: 1.45, burrow: 1.9, shards: 1.7, beam: 2.3, vines: 1.75, mortar: 2.35, gears: 2.6, pistons: 1.12, lightning: 1.1, gust: 2.3, lava: 3, meteors: 1.95 };
const wanted = states === 'all' ? ['enter', 'enter2', 'warnA', 'attackA', 'open', 'warnB', 'attackB', 'rage', 'stun', 'ready'] : states.split(',');
const bosses = BOSSES.filter((b) => only === 'all' || only.split(',').includes(b.id));
/** `each` gives every boss another modifier, which shows six of them in one run. */
const EACH = ['armored', 'frost', 'thorned', 'magnetic', 'swift', 'mirrored'] as const;
const modOf = (i: number): string => (modifier === 'each' ? EACH[i]! : MODIFIERS.some((m) => m.id === modifier) ? modifier : 'none');

mkdirSync('artifacts/shots', { recursive: true });
/** A private build of just the renderer and the sim: no menus, and no dev server to share with other tools. */
async function stage(): Promise<Awaited<ReturnType<typeof serveFolder>>> {
  const dir = mkdtempSync(join(tmpdir(), 'snake-boss-')), src = `export { GameView } from './src/render/view.ts'; export * as sim from '../../packages/sim/src/index.ts';`;
  await build({
    ...base(true), configFile: false, logLevel: 'error', publicDir: false,
    plugins: [{ name: 'stage', resolveId: (id) => (id.endsWith('virtual:stage') ? join(root, 'stage.ts') : null), load: (id) => (id === join(root, 'stage.ts') ? src : null) }],
    build: { target: 'es2022', outDir: dir, emptyOutDir: true, minify: false, lib: { entry: 'virtual:stage', formats: ['es'], fileName: 'stage' } },
  });
  const file = readdirSync(dir).find((f) => /^stage\.m?js$/.test(f))!;
  writeFileSync(join(dir, 'index.html'), `<!doctype html><link rel="icon" href="data:,"><body style="margin:0;background:#222"><canvas id="c"></canvas><script type="module">import * as stage from './${file}'; window.stage = stage;</script></body>`);
  const s = await serveFolder(dir); return { url: s.url, stop: () => { s.stop(); rmSync(dir, { recursive: true, force: true }); } };
}
const s = await stage(), b = await launch();
const work = bosses.map((boss) => async (): Promise<void> => {
  const page = await b.newPage({ viewport: { width: VIEW[0]!, height: VIEW[1]! }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('ReadPixels'))) console.log(boss.id, m.text().slice(0, 700)); });
  page.on('pageerror', (e) => console.log(boss.id, 'PAGEERROR', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')));
  await page.goto(s.url); await page.waitForFunction('window.stage');
  // Passed as text on purpose: this code belongs to the page, not to this script.
  await page.evaluate(`(async () => {
    const { GameView, sim } = window.stage;
    const view = new GameView(document.querySelector('#c'), 'medium'); view.resize(${VIEW[0]}, ${VIEW[1]});
    const start = () => { const r = new sim.Round({ seed: 11, world: ${BOSSES.indexOf(boss) + 1}, mode: 'solo', boss: '${boss.id}', modifier: '${modOf(BOSSES.indexOf(boss))}', players: [{ name: 'You', skin: 'pip', pilot: 0.6 }], botSkins: ['moss'], bossAt: 760 }); view.load(r, 11); return r; };
    const LATES = ${JSON.stringify(LATE)}; let R = start();
    window.shoot = (name, test) => {
      const hit = new Function('R', 'B', 't', 'LATE', 'return ' + test); let prep = false; window.after = 0;
      if (name === 'enter' || R.phase === 'over') R = start();
      const draw = view.renderer.render; view.renderer.render = () => {};
      const need = () => R.boss && (R.phase === 'boss' || name === 'gone') && hit(R, R.boss, R.boss.clock, LATES[R.boss.attack]);
      for (let i = 0; i < 3000 && !need(); i++) {
        if (R.phase === 'over' && name !== 'gone') { R = start(); prep = false; }
        const B = R.boss, live = B && (R.phase === 'boss' || (name === 'gone' && !B.snake.alive));
        if (live && !prep && B.state === 'roam') {
          if (name === 'rage' && B.attacksDone > 0) { B.snake.size = R.snakes[0].size + 60; prep = true; }
          if ((name === 'ready' || name === 'gone') && B.attacksDone > 0) { B.snake.size = R.snakes[0].size * 0.8; prep = true; }
          if (name === 'split') { B.snake.size = R.snakes[0].size + (B.snake.size - R.snakes[0].size) * 0.6; prep = true; }
          if (name === 'stun') { B.stunned(R, R.snakes[0]); prep = true; }
        }
        R.step([{ angle: NaN, dash: false }]);
        // Hold the player back, or the pilot swallows the dazed boss before the photo.
        if (name !== 'gone' && live && (B.state === 'dazed' || B.state === 'stun')) { const h = B.snake, d = Math.hypot(h.x, h.y) || 1; R.snakes[0].place(h.x - h.x / d * 13, h.y - h.y / d * 13, Math.atan2(h.y, h.x)); }
        if (live) { R.snakes[0].setSize(Math.max(R.snakes[0].size, 640)); }
        // Poses, particles and echoes need every frame, but only the last one has to reach the screen.
        if (live) view.render(1, 1 / 30);
      }
      view.renderer.render = draw;
      // Particles born while nothing was drawn still have to be uploaded.
      view.fx.from = 0; view.fx.to = view.fx.a.array.length;
      const close = ${size === 'close'}; view.focusId = close && R.boss ? R.boss.snake.id : 0; view.camera.fov = close ? 21 : 36; view.camera.updateProjectionMatrix();
      if (close) view.ready = false;
      view.render(1, 1 / 30); view.render(1, 1 / 30);
      const info = view.renderer.info.render, all = [info.calls, info.triangles];
      const url = view.renderer.domElement.toDataURL('image/jpeg', 0.9);
      view.bosses.group.visible = view.hazards.group.visible = false; view.renderer.info.reset(); view.renderer.render(view.scene, view.camera);
      const rest = [info.calls, info.triangles]; view.bosses.group.visible = view.hazards.group.visible = true; view.focusId = 0;
      return { url, all, rest, state: R.boss ? R.boss.state + ' ' + R.boss.attack + ' ' + R.boss.clock.toFixed(2) : R.phase };
    };
  })()`);
  const cells: string[] = [];
  for (const name of wanted) {
    const o = await page.evaluate(`window.shoot(${JSON.stringify(name)}, ${JSON.stringify(STATES[name])})`) as { url: string; all: number[]; rest: number[]; state: string };
    console.log(boss.id.padEnd(11), name.padEnd(8), o.state.padEnd(24), `calls ${o.all[0]} (without boss parts ${o.rest[0]}), triangles ${o.all[1]} (${o.rest[1]})`);
    cells.push(`<figure><img src="${o.url}"><figcaption>${name} · ${o.state}</figcaption></figure>`);
  }
  await page.close();
  const cols = size === 'phone' ? 5 : 3, sheet = await b.newPage({ viewport: { width: cols * (VIEW[0]! + 6), height: 400 } });
  await sheet.setContent(`<style>body{margin:0;background:#222;display:flex;flex-wrap:wrap;gap:4px}figure{margin:0;position:relative}img{display:block}figcaption{position:absolute;left:6px;top:4px;font:600 13px sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 3px #000}</style>${cells.join('')}`);
  await sheet.waitForTimeout(150); await sheet.screenshot({ path: `artifacts/shots/boss-${size}-${boss.id}${modifier === 'none' ? '' : '-' + modifier}.png`, fullPage: true }); await sheet.close();
});
await Promise.all([0, 1].map(async () => { for (let w = work.shift(); w; w = work.shift()) await w(); }));
await b.close(); s.stop(); process.exit(0);
