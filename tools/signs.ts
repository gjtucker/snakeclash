/** Watches the riddle signs in real rounds, frame by frame: covered, far from their snake, jumping, hidden. npx tsx tools/signs.ts */
import { launch, serve } from './browser.ts';
const s = await serve(), b = await launch();
const views = [['phone', 390, 844, 1], ['phone large text', 390, 844, 1.3], ['sideways', 844, 390, 1], ['sideways large text', 844, 390, 1.3], ['tablet', 1180, 820, 1], ['desktop', 1280, 720, 1]] as const;
const watch = async ([name, width, height, text]: (typeof views)[number]): Promise<void> => {
  const sum = { frames: 0, shown: 0, hidden: 0, cover: 0, far: 0, wrong: 0, jump: 0, moves: 0 };
  for (const seed of [5, 9, 14, 21, 33]) {
    const page = await b.newPage({ viewport: { width, height }, hasTouch: width < 1200, isMobile: width < 1200, deviceScaleFactor: 1 });
    await page.goto(`${s.url}?state=round&seed=${seed}&world=${seed + 3}&text=${text}&quality=low&freeze&autoplay=0.6`); await page.waitForFunction('window.__game', null, { timeout: 60000 });
    const got = await page.evaluate(`(async () => {
      const g = window.__game, o = { frames: 0, shown: 0, hidden: 0, cover: 0, far: 0, wrong: 0, jump: 0, moves: 0 }, f = g.app.hud.signs, last = {};
      for (let i = 0; i < 3000 && g.s.round.riddleState !== 'wave'; i++) g.advance(1);
      for (let k = 0; k < 150 && g.s.round.riddleState === 'wave' && g.s.round.phase === 'arena'; k++) {
        g.advance(1); await new Promise((r) => requestAnimationFrame(() => r())); o.frames++; const at = [];
        for (let a = 0; a < 6; a++) { if (!f.active(a)) { delete last[a]; continue; } if (!f.on[a]) { const x = f.ax[a], y = f.ay[a] + f.h / 2, w = f.walls; let clear = x > 20 && y > 20 && x < innerWidth - 20 && y < innerHeight - 20; for (let q = 0; q < f.wallCount * 4; q += 4) if (x > w[q] - 10 && x < w[q + 2] + 10 && y > w[q + 1] - 10 && y < w[q + 3] + 10) clear = false; if (clear) o.hidden++; delete last[a]; continue; } o.shown++; at.push([a, f.x[a], f.y[a]]);
          if (last[a]) { o.moves++; const own = Math.hypot(f.x[a] - last[a][0], f.y[a] - last[a][1]), snake = Math.hypot(f.ax[a] - last[a][2], f.ay[a] - last[a][3]); if (own > 30 + snake) o.jump++; } last[a] = [f.x[a], f.y[a], f.ax[a], f.ay[a]]; }
        const heads = {}, p = { x: 0, y: 0, ok: false }; for (const s of g.s.round.snakes) if (s.kind === 'wave' && s.alive) { g.view.project(s.x, 1, s.y, p); heads[s.answer] = [p.x, p.y]; }
        for (const [a, x, y] of at) { const d = heads[a] ? Math.hypot(heads[a][0] - x, heads[a][1] - y) : 0; if (d > 170) o.far++; if (Object.entries(heads).some(([q, h]) => Number(q) !== a && Math.hypot(h[0] - x, h[1] - y) < d - 1)) o.wrong++; for (const [c, u, v] of at) if (c < a && f.w - Math.abs(x - u) > 6 && f.h - Math.abs(y - v) > 6) o.cover++; }
      }
      return o; })()`) as typeof sum;
    for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += got[k]; await page.close();
  }
  const pc = (n: number, d: number): string => `${((100 * n) / Math.max(1, d)).toFixed(1)}%`;
  console.log(`${name.padEnd(20)} ${sum.frames} frames, ${sum.shown} signs: covered ${sum.cover}, over 170 px from its snake ${pc(sum.far, sum.shown)}, nearer another snake ${pc(sum.wrong, sum.shown)}, jumps of its own ${pc(sum.jump, sum.moves)}, missing though its snake is in clear view ${pc(sum.hidden, sum.shown + sum.hidden)}`);
};
const todo = [...views]; await Promise.all([0, 1].map(async () => { for (let v = todo.shift(); v; v = todo.shift()) await watch(v); }));
await b.close(); s.stop(); process.exit(0);
