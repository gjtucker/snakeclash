/** Plays thousands of real rounds with the pilot and stores what happened, so the economy simulation can use real odds. npx tsx tools/economy/calibrate.ts */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { Round, bossRelative, neededPower } from '../../packages/sim/src/index.ts';

export const SKILLS = [0.35, 0.6, 0.88];
export const WORLDS = [1, 1e3, 1e6, 1e9];
export const RATIOS = [0.4, 0.6, 0.8, 1, 1.3, 1.8, 2.6];
export const QS = [0.35, 0.5, 0.65, 0.8, 1, 1.4];
export function split(power: number): { food: number; all: number } { const all = Math.min(2, Math.pow(power, 0.22)); return { food: power / all, all }; }

function arena(skill: number, world: number, ratio: number, n: number): { reach: number; lq: number[]; death: number; frac: number[]; riddle: number } {
  const lq: number[] = [], frac: number[] = []; let death = 0, dead = 0, right = 0;
  for (let i = 0; i < n; i++) {
    const r = new Round({ seed: 7000 + i * 13 + Math.round(ratio * 100), world, mode: 'solo', players: [{ name: 'P', skin: '', pilot: skill, mods: split(Math.max(1, neededPower(world)) * ratio) }], riddle: { choices: 4, correct: i % 4 } });
    while (r.phase === 'countdown' || r.phase === 'arena') r.step([]);
    if (r.riddleResult === 'right') right++;
    if (r.phase === 'gate') lq.push(Math.log(r.gateSize / r.bossRel)); else { dead++; death += r.outcome!.seconds; frac.push(r.outcome!.peak / r.bossRel); }
  }
  return { reach: lq.length / n, lq, death: dead ? death / dead : 45, frac, riddle: right / n };
}
function boss(skill: number, q: number, n: number): { win: number; sec: number } {
  let w = 0, s = 0;
  for (let i = 0; i < n; i++) {
    const world = 1 + (i % 54), r = new Round({ seed: 90 + i * 17, world, mode: 'solo', players: [{ name: 'P', skin: '', pilot: skill }], bossAt: q * bossRelative(world) });
    while (!r.outcome && r.tick < 4000) r.step([]);
    if (r.outcome?.win) w++; s += (r.outcome?.seconds ?? 60);
  }
  return { win: w / n, sec: s / n };
}
const [mode, a] = process.argv.slice(2);
if (mode === 'part') {
  const k = Number(a), n = Number(process.env.N ?? 36);
  console.log(JSON.stringify({ arena: WORLDS.map((w) => RATIOS.map((r) => arena(SKILLS[k]!, w, r, n))), boss: QS.map((q) => boss(SKILLS[k]!, q, n * 3)) }));
} else if (process.argv[1]!.endsWith('calibrate.ts')) {
  const parts = await Promise.all(SKILLS.map((_, k) => new Promise<unknown>((ok, no) => { let out = ''; const p = spawn('npx', ['tsx', process.argv[1]!, 'part', String(k)], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { out += d; }); p.on('exit', (c) => (c === 0 ? ok(JSON.parse(out)) : no(new Error('part failed')))); })));
  writeFileSync('tools/economy/model.json', JSON.stringify({ skills: SKILLS, worlds: WORLDS, ratios: RATIOS, qs: QS, parts }, (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
  for (const [k, p] of (parts as { arena: { reach: number; lq: number[]; riddle: number }[][]; boss: { win: number }[] }[]).entries()) {
    console.log('skill', SKILLS[k], 'boss win by q', p.boss.map((b, i) => `${QS[i]}:${b.win.toFixed(2)}`).join(' '));
    p.arena.forEach((row, i) => console.log('  world', WORLDS[i], row.map((c, j) => `x${RATIOS[j]}: ${(c.reach * 100).toFixed(0)}% q${Math.exp([...c.lq].sort((x, y) => x - y)[c.lq.length >> 1] ?? 0).toFixed(2)}`).join('  ')));
  }
}
