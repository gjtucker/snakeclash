/** Win rate and hits per boss, attack and modifier. npx tsx tools/boss-stats.ts [q] [skill] [n] */
import { Round, bossRelative } from '../packages/sim/src/index.ts';
import { BOSSES, MODIFIERS } from '../packages/content/src/index.ts';
import * as C from '../packages/content/src/index.ts';
for (const [k, v] of Object.entries(JSON.parse(process.env.SC ?? '{}') as Record<string, object>)) Object.assign((C as unknown as Record<string, object>)[k]!, v);
const [q = 0.65, skill = 0.6, n = 25] = process.argv.slice(2).map(Number);
const play = (boss: (typeof BOSSES)[number]['id'], modifier: (typeof MODIFIERS)[number]['id']): string => {
  let w = 0, h = 0, b = 0, t = 0;
  for (let i = 0; i < n; i++) {
    const r = new Round({ seed: 9 + i * 31, world: 1, mode: 'solo', players: [{ name: 'P', skin: '', pilot: skill }], boss, modifier, bossAt: q * bossRelative(1) });
    while (!r.outcome && r.tick < 3000) r.step([]);
    if (r.outcome!.win) w++; h += r.outcome!.hits; b += r.outcome!.bites; t += r.outcome!.seconds - 2;
  }
  return `win ${((100 * w) / n).toFixed(0).padStart(3)}% hits ${(h / n).toFixed(1)} bites ${(b / n).toFixed(1)} ${(t / n).toFixed(0)}s`;
};
for (const b of BOSSES) console.log(b.id.padEnd(12), play(b.id, 'none'));
for (const m of MODIFIERS.slice(1)) console.log(('+' + m.id).padEnd(12), play('dunehorn', m.id));
