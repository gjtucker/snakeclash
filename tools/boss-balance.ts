/** Is any boss out of line? npx tsx tools/boss-balance.ts [fights per cell] */
import { Round } from '../packages/sim/src/index.ts';
import { bossOf, bossRelative } from '../packages/sim/src/formulas.ts';
const N = Number(process.argv[2] ?? 60);
for (let world = 1; world <= 6; world++) { const out: string[] = []; for (const q of [0.5, 0.65, 0.8]) for (const k of [0.3, 0.9]) { let won = 0, hits = 0, bites = 0; for (let i = 0; i < N; i++) { const r = new Round({ seed: 70 + i, world, mode: 'solo', modifier: 'none', bossAt: q * bossRelative(world), players: [{ name: 'P', skin: '', pilot: k }] }); while (r.phase !== 'over') r.step([null]); if (r.outcome!.win) won++; hits += r.hits; bites += r.bites; } out.push(`${q}/${k}: ${((100 * won) / N).toFixed(0).padStart(3)}% ${(hits / N).toFixed(1)}h ${(bites / N).toFixed(1)}b`); } console.log(bossOf(world).id.padEnd(11), out.join('  ')); }
