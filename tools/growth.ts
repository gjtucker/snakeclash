/** Where does size come from and go to? npx tsx tools/growth.ts [rounds] [skill] */
import { Round } from '../packages/sim/src/index.ts';
import * as C from '../packages/content/src/index.ts';
for (const [k, v] of Object.entries(JSON.parse(process.env.SC ?? '{}') as Record<string, object>)) Object.assign((C as unknown as Record<string, object>)[k]!, v);
const n = Number(process.argv[2] ?? 30), skill = Number(process.argv[3] ?? 0.6);
const g: Record<string, number> = {}, c: Record<string, number> = {}; const curve = new Array(10).fill(0), cnt = new Array(10).fill(0);
const add = (k: string, v: number): void => { g[k] = (g[k] ?? 0) + v; c[k] = (c[k] ?? 0) + 1; };
const names = ['pellet', 'cluster', 'golden', 'remains', 'hot'];
for (let i = 0; i < n; i++) {
  const r = new Round({ seed: 50 + i, world: 1, mode: 'solo', players: [{ name: 'P', skin: '', pilot: skill }] });
  const p = r.snakes[0]!;
  while (r.phase === 'countdown' || r.phase === 'arena') {
    const before = p.size; r.step([]);
    if (r.tick % 300 === 0) { const k = r.tick / 300; curve[k] += p.size; cnt[k]++; }
    for (let j = 0; j < r.events.count; j++) {
      const e = r.events.items[j]!;
      if (e.type === 'eat' && e.a === 0) add(names[e.b]!, e.v);
      if (e.type === 'golden' && e.a === 0) add('golden', e.v);
      if (e.type === 'devour' && e.a === 0) add('devour', e.v * 0.6);
      if (e.type === 'coilDrain' && e.a === 0) add('coil+', e.v); if (e.type === 'coilDrain' && e.b === 0) add('coil-', -e.v);
      if (e.type === 'bite' && e.b === 0) add('bitten', -e.v); if (e.type === 'bite' && e.a === 0) add('biting', 0);
      if (e.type === 'bump' && e.a === 0) add('bump', p.size - before); if (e.type === 'clash' && (e.a === 0 || e.b === 0)) add('clash', p.size - before);
      if (e.type === 'dash' && e.a === 0) add('dash', 0);
      if (e.type === 'devour' && e.b === 0) add('died by ' + r.snakes[e.a]!.brain, -p.size);
    }
  }
}
for (const k of Object.keys(g).sort((a, b) => g[b]! - g[a]!)) console.log(k.padEnd(18), (g[k]! / n).toFixed(0).padStart(6), 'per round, times', (c[k]! / n).toFixed(1));
console.log('size every 10 s:', curve.map((v, i) => (cnt[i] ? Math.round(v / cnt[i]) : 0)).join(' '));
