/** Is any boss modifier out of line? npx tsx tools/modifiers.ts [fights per cell] */
import { Round } from '../packages/sim/src/index.ts';
import { bossRelative, modifierOf } from '../packages/sim/src/formulas.ts';
const N = Number(process.argv[2] ?? 60), worlds = new Map<string, number[]>();
for (let w = 1; w < 400; w++) { const m = modifierOf(w), l = worlds.get(m) ?? []; l.push(w); worlds.set(m, l); }
for (const [m, l] of worlds) { const out: string[] = []; for (const q of [0.65, 0.8, 1]) { let won = 0, hits = 0; for (let i = 0; i < N; i++) { const world = l[(i * 7) % l.length]!, r = new Round({ seed: 70 + i, world, mode: 'solo', bossAt: q * bossRelative(world), players: [{ name: 'P', skin: '', pilot: 0.7 }] }); while (r.phase !== 'over') r.step([null]); if (r.outcome!.win) won++; hits += r.hits; } out.push(`q ${q}: ${((100 * won) / N).toFixed(0).padStart(3)}% (${(hits / N).toFixed(1)} hits)`); } console.log(m.padEnd(11), out.join('   ')); }
