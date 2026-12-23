/** Same seed and same inputs must give the same game, tick by tick. Prints one short code for the whole set. */
import { Round, hashRound, type RoundConfig } from '../packages/sim/src/index.ts';
const CASES: RoundConfig[] = [
  { seed: 11, world: 1, mode: 'solo', players: [{ name: 'A', skin: '', pilot: 0.7 }], riddle: { choices: 4, correct: 2 } }, { seed: 12, world: 1_000_000_000, mode: 'solo', players: [{ name: 'A', skin: '', pilot: 0.6, mods: { food: 10, all: 2 } }] },
  { seed: 13, world: 1, mode: 'crown', arenaSeconds: 60, players: [{ name: 'A', skin: '', pilot: 0.9 }, { name: 'B', skin: '' }] }, ...[1, 8, 15, 22, 29, 36, 43, 50].map((world): RoundConfig => ({ seed: world, world, mode: 'solo', players: [{ name: 'A', skin: '', pilot: 0.8 }], bossAt: 900 })),
];
export function trail(cfg: RoundConfig): string { const r = new Round(cfg), out: string[] = [], inputs = [{ angle: 0, dash: false }, { angle: 0, dash: false }]; for (let i = 0; i < 4800 && r.phase !== 'over'; i++) { inputs[1]!.angle = Math.round(Math.sin(i / 40) * 300) / 100; inputs[1]!.dash = i % 90 < 20; r.step(inputs); if (i % 150 === 0) out.push(hashRound(r).toString(36)); } out.push(hashRound(r).toString(36)); return out.join('.'); }
let bad = 0, all = 0;
for (const c of CASES) { const a = trail(c), b = trail(c); if (a !== b) { bad++; console.log('DIFFERENT', JSON.stringify(c).slice(0, 90)); } for (const ch of a) all = (Math.imul(all, 31) + ch.charCodeAt(0)) >>> 0; }
console.log(`${CASES.length} rounds played twice, ${bad ? bad + ' differ' : 'all identical'}, code ${all.toString(36)}`); process.exit(bad ? 1 : 0);
