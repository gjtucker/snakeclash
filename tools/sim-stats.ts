/** Plays many pilot rounds without a browser. npx tsx tools/sim-stats.ts [rounds] [world] [powerFood] [powerAll] [bossAtQ] */
import { Round, bossRelative, type EndReason } from '../packages/sim/src/index.ts';
import * as C from '../packages/content/src/index.ts';
// SC='{"FOOD":{"pelletValue":3}}' overrides balance numbers for an experiment.
for (const [k, v] of Object.entries(JSON.parse(process.env.SC ?? '{}') as Record<string, object>)) Object.assign((C as unknown as Record<string, object>)[k]!, v);
const [n = 40, world = 1, food = 1, all = 1, q = 0] = process.argv.slice(2).map(Number);
for (const skill of [0.35, 0.6, 0.88]) {
  const qs: number[] = [], ends: Record<string, number> = {}; let wins = 0, met = 0, bites = 0, hits = 0, coils = 0, kills = 0, ms = 0, ticks = 0; const steps: number[] = [];
  let life = 0, top = 0; let peak = 0, fightSec = 0, right = 0;
  for (let i = 0; i < n; i++) {
    const r = new Round({ seed: 1000 + i, world, mode: 'solo', players: [{ name: 'P', skin: '', pilot: skill, mods: { food, all } }], riddle: { choices: 4, correct: i % 4 }, bossAt: q ? q * bossRelative(world) : undefined });
    while (r.phase !== 'over' && r.tick < 6000) { const t = performance.now(); r.step([]); const e = performance.now() - t; ms += e; steps.push(e); ticks++; }
    const o = r.outcome; if (!o) { console.log('STUCK', i, r.phase); continue; }
    ends[o.reason as EndReason] = (ends[o.reason] ?? 0) + 1; if (o.win) wins++;
    if (o.gateSize > 0) { met++; qs.push(o.q); bites += o.bites; hits += o.hits; fightSec += o.seconds - (q ? 0 : 90) - 5; }
    life += o.arenaSeconds; let m = 0; for (const s of r.snakes) if (s.kind === 'bot') m = Math.max(m, s.size); top += m; coils += o.coils; kills += o.kills; peak += o.peak; if (o.riddle === 'right') right++;
  }
  qs.sort((a, b) => a - b); steps.sort((a, b) => a - b);
  const pc = (p: number): string => (qs[Math.floor(qs.length * p)] ?? 0).toFixed(2);
  console.log(`skill ${skill}: win ${wins}/${n} met ${met} q p10/50/90 ${pc(0.1)}/${pc(0.5)}/${pc(0.9)} bites ${(bites / met).toFixed(1)} hits ${(hits / met).toFixed(1)} fight ${(fightSec / met).toFixed(0)}s coils ${(coils / n).toFixed(1)} kills ${(kills / n).toFixed(1)} peak ${(peak / n).toFixed(0)} riddles ${right} life ${(life / n).toFixed(0)}s topbot ${(top / n).toFixed(0)} ends ${JSON.stringify(ends)} | step avg ${(ms / ticks).toFixed(3)}ms p95 ${steps[Math.floor(steps.length * 0.95)]!.toFixed(3)}ms`);
}
