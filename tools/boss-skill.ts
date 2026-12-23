/** Does skill pay in a hard boss fight? npx tsx tools/boss-skill.ts [fights per cell] */
import { Round } from '../packages/sim/src/index.ts';
import { bossRelative } from '../packages/sim/src/formulas.ts';
const N = Number(process.argv[2] ?? 60);
for (const q of [0.5, 0.65]) for (const skill of [0.1, 0.35, 0.6, 0.88, 1]) { let w = 0, hits = 0, bites = 0; for (let i = 0; i < N; i++) { const world = 1 + (i % 6), r = new Round({ seed: 900 + i, world, mode: 'solo', bossAt: q * bossRelative(world), players: [{ name: 'P', skin: '', pilot: skill }] }); while (r.phase !== 'over') r.step([null]); if (r.outcome!.win) w++; hits += r.hits; bites += r.bites; } console.log(`q ${q} skill ${skill}: wins ${((100 * w) / N).toFixed(0)}%, hits ${(hits / N).toFixed(1)}, bites ${(bites / N).toFixed(1)}`); }
