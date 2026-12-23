/** Rounds back to back without anybody touching it: every one must end, without an error, and memory must settle. npx tsx tools/loop.ts [rounds, default 100] */
import { launch, serve } from './browser.ts';
const N = Number(process.argv[2] ?? 100), s = await serve(), b = await launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors: string[] = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
const c = await p.context().newCDPSession(p); await p.goto(`${s.url}?rich&quality=low&state=round&autoplay=0.7&seed=4&world=1&freeze`); await p.waitForFunction('window.__game && window.__game.r');
const ends: Record<string, number> = {}; let stuck = 0, time = 0, bosses = 0;
for (let k = 0; k < N; k++) {
  const world = k % 25 === 24 ? 1e9 : 1 + ((k * 7) % 60);
  const r = (await p.evaluate(`(() => { const g = window.__game; g.app.play({ world: ${world}, seed: ${k + 1}, pilot: ${0.4 + (k % 6) / 10} }); const r = g.s.round; for (let i = 0; i < 7000 && r.phase !== 'over'; i++) { g.advance(1); if (i % 90 === 0) g.view.render(1, 0.2); } return [r.phase, r.outcome ? r.outcome.reason + (r.outcome.win ? ' (won)' : '') : '', r.tick / 30, r.gateSize > 0 ? 1 : 0]; })()`)) as [string, string, number, number];
  if (r[0] !== 'over') stuck++; ends[r[1]] = (ends[r[1]] ?? 0) + 1; time += r[2]; bosses += r[3];
  if (k % 10 === 9) { await c.send('HeapProfiler.collectGarbage'); const h = await c.send('Runtime.getHeapUsage'); const g = (await p.evaluate('[window.__game.view.renderer.info.memory.geometries, window.__game.view.renderer.info.memory.textures]')) as number[]; console.log(`round ${String(k + 1).padStart(3)}: ${(h.usedSize / 1e6).toFixed(1)} MB, ${g[0]} geometries, ${g[1]} textures`); }
}
console.log(`${N} rounds, ${(time / 60).toFixed(0)} minutes of game time, ${bosses} boss fights, ${stuck} stuck, ${errors.length} errors`, ends); for (const e of new Set(errors)) console.log('!!', e.slice(0, 300));
await b.close(); s.stop(); process.exit(stuck || errors.length ? 1 : 0);
