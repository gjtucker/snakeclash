/** Simulates whole careers with the real progression code (game/progress.ts) and odds measured from real rounds (model.json). */
import { readFileSync } from 'node:fs';
import { PACKS, SKINS, TIERS, vipSkin, type Outcome } from './deps.ts';
import { applyRound, buyMonument, buyPack, buySkin, claimDaily, modsFor, monumentPrice, newProgress, newTally, spendCakes, bestTier, type Progress } from '../../apps/client/src/game/progress.ts';
import { Rng, arenaScale, bossRelative, neededPower, packCost } from '../../packages/sim/src/index.ts';

interface Cell { reach: number; lq: number[]; death: number; frac: number[]; /** average per round, at most one */ cakes: number }
interface Model { skills: number[]; worlds: number[]; ratios: number[]; qs: number[]; parts: { arena: Cell[][]; boss: { win: number; sec: number }[] }[] }
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url), 'utf8')) as Model;
const MENU = 14, HOURS_PER_DAY = 1;

function spot(xs: number[], x: number): [number, number] { if (x <= xs[0]!) return [0, 0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]!) return [i - 1, (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)]; return [xs.length - 2, 1]; }
const LW = M.worlds.map((w) => Math.log(neededPower(w) + 0.001)), LR = M.ratios.map(Math.log);
function play(g: Rng, k: number, p: Progress): { o: Outcome; cakes: number } {
  const w = p.picked, need = neededPower(w), m = modsFor(p), power = m.food! * m.all!, part = M.parts[k]!, B = bossRelative(w);
  const [i, a] = spot(LW, Math.log(need + 0.001)), [j, b] = spot(LR, Math.log(power / need));
  // Draw from one of the measured cells around this point, then shift for the part between them.
  const wi = g.next() < a ? i + 1 : i, rj = g.next() < b ? j + 1 : j, c = part.arena[wi]![rj]!, beyond = Math.max(0, Math.log(power / need) - LR[LR.length - 1]!) + Math.min(0, Math.log(power / need) - LR[0]!);
  const cakes = g.next() < c.cakes ? 1 : 0, base = { bossStart: B, crownSeconds: 8, kills: 2, coils: 0.5, goldens: 0, bites: 5, hits: 2, by: 0 };
  if (g.next() > c.reach || !c.lq.length) { const f = (c.frac.length ? g.pick(c.frac) : 0.2) * Math.exp(beyond), sec = c.death; return { cakes, o: { ...base, win: false, reason: 'devoured', q: 0, gateSize: 0, bossLeft: B, peak: f * B, arenaSeconds: sec, seconds: sec } }; }
  const q = Math.exp(g.pick(c.lq) + beyond), [qi, t] = spot(M.qs, q), wa = part.boss[qi]!, wb = part.boss[qi + 1]!, win = g.next() < wa.win + (wb.win - wa.win) * t, sec = 90 + wa.sec + (wb.sec - wa.sec) * t;
  return { cakes, o: { ...base, win, reason: win ? 'won' : 'timeout', q, gateSize: q * B, bossLeft: win ? 0 : B * 0.7, peak: q * B, arenaSeconds: 90, seconds: sec } };
}
function spend(p: Progress): void {
  // Coins: whichever pack gives the most growth per coin. Gems: always the next skin tier, monuments once tiers are done.
  for (let n = 0; n < 200; n++) {
    let best = null, value = 0;
    for (const d of PACKS.slice(0, 2)) { const l = p.packs[d.id]; if (l >= d.max) continue; const f = d.id === 'appetite' ? 1.05 : 1.01, gain = d.id === 'appetite' ? 0.05 / (1 + 0.05 * l) : (f - 1) / (1 + 0.01 * l), v = gain / packCost(d.id, l); if (v > value) { value = v; best = d.id; } }
    if (!best || !buyPack(p, best)) break;
  }
  const have = TIERS.findIndex((t) => t.id === bestTier(p).id), next = TIERS[have + 1];
  if (next) { const s = [...SKINS, vipSkin(0)].filter((x) => x.tier === next.id).sort((x, y) => x.price - y.price)[0]!; buySkin(p, s); } else for (let b = 0; b < 6; b++) { const c = monumentPrice(p, b); if (c !== null && p.gems >= c) buyMonument(p, b); }
}
export interface Career { firstWin: number; pack: number; easy: number; epic: number; legendary: number; impossible: number; m: number; b: number; rate: number; hours: number }
export function career(k: number, seed: number, maxHours = 400): Career {
  const g = new Rng(seed), p = newProgress(), c: Career = { firstWin: 0, pack: 0, easy: 0, epic: 0, legendary: 0, impossible: 0, m: 0, b: 0, rate: 0, hours: 0 };
  let sec = 0, rounds = 0, late = 0, lateWins = 0, day = 0;
  while (sec < maxHours * 3600 && !c.b) {
    if (sec / 3600 >= day * HOURS_PER_DAY) { claimDaily(p, 'day' + day); day++; }
    const w = p.picked, { o, cakes } = play(g, k, p), r = applyRound(p, w, o, cakes, newTally(), arenaScale(w), 'd');
    // Four losses in a row send a sensible player to an easier world for a while.
    if (!o.win && p.grit >= 4 && p.picked > 10) p.picked = Math.max(1, Math.floor(p.picked * 0.5));
    rounds++; sec += o.seconds + MENU;
    if (sec > 3600) { late++; if (o.win) lateWins++; }
    if (p.cakes > 0 && o.win) spendCakes(p, r.coins.beforeCakes, 3);
    spend(p);
    const h = sec / 3600, t = bestTier(p).id;
    if (o.win && !c.firstWin) c.firstWin = rounds;
    if (!c.pack && p.packs.appetite + p.packs.scales > 0) c.pack = rounds;
    if (t !== 'starter' && !c.easy) c.easy = h; if (['epic', 'legendary', 'impossible'].includes(t) && !c.epic) c.epic = h; if (['legendary', 'impossible'].includes(t) && !c.legendary) c.legendary = h; if (t === 'impossible' && !c.impossible) c.impossible = h;
    if (!c.m && p.world >= 1e6) c.m = h; if (!c.b && p.world >= 1e9) c.b = h;
  }
  c.rate = lateWins / Math.max(1, late); c.hours = sec / 3600; return c;
}
const TARGETS: { key: keyof Career; name: string; lo: number; hi: number; unit: string }[] = [
  { key: 'firstWin', name: 'First boss win', lo: 1, hi: 3, unit: 'round' }, { key: 'pack', name: 'First upgrade pack', lo: 1, hi: 3, unit: 'round' }, { key: 'easy', name: 'First Easy skin', lo: 0, hi: 1 / 3, unit: 'h' },
  { key: 'epic', name: 'First Epic skin', lo: 1, hi: 2, unit: 'h' }, { key: 'legendary', name: 'First Legendary skin', lo: 3, hi: 6, unit: 'h' }, { key: 'impossible', name: 'First Impossible skin', lo: 10, hi: 20, unit: 'h' },
  { key: 'm', name: 'World 1,000,000', lo: 6, hi: 15, unit: 'h' }, { key: 'b', name: 'World 1,000,000,000', lo: 40, hi: 150, unit: 'h' }, { key: 'rate', name: 'Long-run win rate', lo: 0.45, hi: 0.65, unit: '' },
];
const med = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1]!;
const n = Number(process.argv[2] ?? 40), all = M.skills.map((_, k) => Array.from({ length: n }, (_x, i) => career(k, 11 + i * 101)));
let bad = 0;
console.log('Median of', n, 'careers per skill'.padEnd(20), M.skills.map((s) => `skill ${s}`.padStart(11)).join(''), '     target');
for (const t of TARGETS) {
  const v = all.map((list) => med(list.map((c) => c[t.key] || Infinity))), ok = v.map((x) => x >= t.lo - 1e-9 && x <= t.hi + 1e-9);
  bad += ok.filter((x) => !x).length;
  console.log(t.name.padEnd(28), v.map((x, i) => ((t.unit === 'h' && x < 1 ? `${(x * 60).toFixed(0)}min` : x.toFixed(t.unit === 'round' ? 0 : 2)) + (ok[i] ? ' ' : '!')).padStart(11)).join(''), `   ${t.key === 'easy' ? '< 20 min' : `${t.lo} to ${t.hi} ${t.unit}`}`);
}
console.log(bad ? `${bad} values outside the target` : 'All economy targets met');
if (process.argv.includes('--strict') && bad) process.exit(1);
