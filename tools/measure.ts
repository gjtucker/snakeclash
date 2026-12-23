/** Measures the budgets of PRD Part 3. npx tsx tools/measure.ts [minutes of play for the memory part, default 10] */
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Round } from '../packages/sim/src/index.ts';
import { launch, serve } from './browser.ts';
const minutes = Number(process.argv[2] ?? 10), row = (a: string, b: string, limit: string): void => console.log(`| ${a} | ${b} | ${limit} |`);
console.log('| Measure | Result | Limit |\n|---|---|---|');
{ // sim
  const t: number[] = []; for (let s = 0; s < 6; s++) { const r = new Round({ seed: 300 + s, world: 1, mode: 'crown', bots: 23, players: [{ name: 'A', skin: '', pilot: 0.7 }] }); for (let i = 0; i < 3000 && r.phase !== 'over'; i++) { const a = performance.now(); r.step([]); if (i > 200) t.push(performance.now() - a); } }
  t.sort((a, b) => a - b); row('Simulation step, 24 snakes, p95', `${t[Math.floor(t.length * 0.95)]!.toFixed(2)} ms (p99 ${t[Math.floor(t.length * 0.99)]!.toFixed(2)})`, '3 ms');
}
{ // download
  execSync('npx vite build --config apps/client/vite.config.ts', { stdio: 'ignore' }); let all = 0; const walk = (d: string): void => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else all += /woff|png/.test(f) ? statSync(p).size : gzipSync(readFileSync(p)).length; } }; walk('dist/client'); row('First download, compressed, every file', `${(all / 1e6).toFixed(2)} MB`, '3 MB');
}
const s = await serve(), b = await launch();
for (const [name, size] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 720 }]] as const) {
  const p = await b.newPage({ viewport: size });
  for (const [what, q] of [['arena', 'state=round&autoplay=0.7&seed=4&world=1&freeze'], ['Crown Arena', 'state=arena&autoplay=0.7&seed=4&freeze'], ...['dunehorn', 'vitrelle', 'briar', 'mainspring', 'galehusk', 'cindermaw'].map((x) => [x, `state=boss&autoplay=0.7&q=0.6&seed=3&boss=${x}&freeze`])] as [string, string][]) {
    await p.goto(`${s.url}?rich&quality=medium&${q}`); await p.waitForFunction('window.__game && window.__game.r');
    const m = (await p.evaluate(`(() => { const g = window.__game, i = g.view.renderer.info; let c = 0, t = 0, ms = []; for (let k = 0; k < 14; k++) { g.advance(50); const a = performance.now(); g.view.render(1, 0.016); ms.push(performance.now() - a); c = Math.max(c, i.render.calls); t = Math.max(t, i.render.triangles); } ms.sort((a, b) => a - b); return [c, t, ms[7]]; })()`)) as number[];
    row(`${what}, ${name}, medium: worst of 14 moments`, `${m[0]} draw calls, ${(m[1]! / 1000).toFixed(0)}k triangles`, '100 calls, 300k');
  }
  await p.close();
}
{ // memory: whole rounds back to back, with the picture drawn, heap read after a forced collection
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), c = await p.context().newCDPSession(p); await p.goto(`${s.url}?rich&quality=low&state=round&autoplay=0.7&seed=4&world=1&freeze`); await p.waitForFunction('window.__game && window.__game.r');
  const heap = async (): Promise<number[]> => { await c.send('HeapProfiler.collectGarbage'); const h = await c.send('Runtime.getHeapUsage'); const i = (await p.evaluate('[window.__game.view.renderer.info.memory.geometries, window.__game.view.renderer.info.memory.textures]')) as number[]; return [h.usedSize / 1e6, ...i]; };
  const play = (rounds: number, from: number): Promise<number> => p.evaluate(`(() => { const g = window.__game; let t = 0; for (let k = 0; k < ${rounds}; k++) { g.app.play({ world: 1 + (${from} + k) % 40, seed: ${from} + k, pilot: 0.8 }); const r = g.s.round; for (let i = 0; i < 6000 && r.phase !== 'over'; i++) { g.advance(1); if (i % 12 === 0) g.view.render(1, 0.2); } t += r.tick / 30; } return t; })()`);
  await play(6, 0); const list = [await heap()]; let t = 0, k = 6; while (t < minutes * 60) { t += await play(3, k); k += 3; list.push(await heap()); }
  const f = (x: number[]): string => `${x[0]!.toFixed(1)} MB, ${x[1]} geometries, ${x[2]} textures`, mid = list[Math.floor(list.length / 2)]!;
  row(`Memory over ${(t / 60).toFixed(0)} minutes of play, ${k - 6} rounds`, `start ${f(list[0]!)}; middle ${f(mid)}; end ${f(list.at(-1)!)}`, 'no steady growth');
}
await b.close(); s.stop();
