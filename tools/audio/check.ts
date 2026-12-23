/** Measures every sound of the game without ears: `npx tsx tools/audio/check.ts` (add `--fast` to skip most music). */
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { SCORES, THEME_A, THEME_B, type Harmony, type Phrase } from '../../apps/client/src/audio/score.ts';
import { SFX_IDS, type MusicMood, type SfxId, type SfxOptions } from '../../apps/client/src/audio/types.ts';
import type { Extras, Measure } from './harness.ts';
import { BIOMES, GROUPS } from './targets.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../artifacts/audio');
const fast = process.argv.includes('--fast');
const started = Date.now();
const failures: string[] = [];
const lines: string[] = [];
const say = (s = ''): void => { lines.push(s); };
const fail = (s: string): void => { failures.push(s); };

/** longest sensible duration in seconds */
const LONGEST: Partial<Record<SfxId, number>> = {
  bossDevour: 4.5, bossRoar: 3, bossRage: 2.8, warp: 3.4, crown: 3, monument: 3, unlock: 2.4, golden: 2, goldenSpawn: 2.3, riddle: 2.2,
  riddleRight: 2.2, bossReady: 2.2, devoured: 2.6, cakeSmash: 2.2, countDone: 2, go: 2, shield: 2.2, bossOpen: 2.2, bossStun: 2.4, buy: 1.6,
  geyser: 1.6, hazardThunder: 1.9, crownLost: 2, spawn: 1.8,
};
const MOODS: readonly MusicMood[] = ['home', 'calm', 'hunted', 'king', 'gate', 'boss', 'rage', 'victory', 'defeat'];
const PICTURES: readonly string[] = ['bossRoar@1', 'eat', 'devour', 'crown', 'coilClose', 'bossRoar', 'bossDevour', 'cakeSmash', 'warp'];
const WAVS: readonly string[] = ['eat', 'golden', 'devour', 'crown', 'coilClose', 'coilBreak', 'bossRoar', 'bossRage', 'bossDevour', 'cakeSmash', 'coin', 'warp', 'unlock', 'riddle', 'near', 'monument'];

/** Theme notes on a beat that lie a half step above a chord tone sound like mistakes, except in passing. */
function checkHarmony(): void {
  const clash = (h: Harmony, chords: readonly number[], theme: readonly Phrase[], name: string): void => {
    theme.forEach((phrase, bar) => {
      let at = 0;
      for (const [deg, len] of phrase) {
        if (deg !== null && (at % 8 === 0 || len >= 6)) {
          const pc = (d: number): number => ((h.scale[((d % 7) + 7) % 7] ?? 0));
          const root = chords[bar] ?? 0;
          for (const tone of [0, 2, 4]) if ((pc(deg) - pc(root + tone) + 12) % 12 === 1) fail(`harmony: ${name} bar ${bar + 1} beat ${at / 4 + 1} rubs against the chord`);
        }
        at += len;
      }
      if (at !== 16) fail(`score: ${name} bar ${bar + 1} has ${at} sixteenths`);
    });
  };
  SCORES.forEach((s, i) => {
    for (const [mode, h] of [['day', s.day], ['dark', s.dark]] as const) {
      clash(h, h.a, THEME_A, `${BIOMES[i]} ${mode} A`);
      clash(h, h.b, THEME_B, `${BIOMES[i]} ${mode} B`);
    }
    for (const p of [...s.comp.patterns, s.bass.pattern, ...[...s.light, ...s.hunt, ...s.king, ...s.boss].map((l) => l.pattern)]) {
      if (p.length !== 16) fail(`score: pattern "${p}" of ${BIOMES[i]} has ${p.length} steps`);
    }
  });
}

const spent: Record<string, number> = {};
interface Row { name: string; group: string; m: Measure }
const rows: Row[] = [];
const f1 = (x: number): string => x.toFixed(1).padStart(7);
const median = (x: readonly number[]): number => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)] ?? 0;

function keep(name: string, m: Measure): void {
  if (m.wav) writeFileSync(join(out, `${name}.wav`), Buffer.from(m.wav, 'base64'));
  if (m.image) writeFileSync(join(out, `${name}.png`), Buffer.from(m.image, 'base64'));
  delete m.wav;
  delete m.image;
}

function basics(name: string, m: Measure): void {
  if (!(m.loud > -45)) fail(`${name}: silent (${m.loud.toFixed(1)} LUFS)`);
  if (!(m.peak <= 1)) fail(`${name}: clips, peak ${m.peak.toFixed(2)}`);
  // The biggest snake (#201) and slow drums may lean on the bass more than a sound that has to be noticed.
  const bass = name.startsWith('music-gate') ? 15 : /#201|heart|^music/.test(name) ? 12 : 9;
  if (m.phone > bass) fail(`${name}: loses ${m.phone.toFixed(1)} dB on a phone speaker`);
  if (m.dc > 0.004) fail(`${name}: DC offset ${m.dc.toFixed(4)}`);
}

function groupCheck(names: readonly Row[], label: string, value: (m: Measure) => number, tolerance: number): number {
  const mid = median(names.map((r) => value(r.m)));
  for (const r of names) {
    const d = value(r.m) - mid;
    if (Math.abs(d) > tolerance) fail(`${r.name}: ${d > 0 ? '+' : ''}${d.toFixed(1)} dB against the median of ${label}`);
  }
  return mid;
}

checkHarmony();
mkdirSync(out, { recursive: true });
const bundle = await build({ entryPoints: [join(here, 'harness.ts')], bundle: true, write: false, format: 'iife', target: 'es2022' });
const code = bundle.outputFiles[0]?.text ?? '';
const browser = await chromium.launch();
const jobs: ((p: Page) => Promise<void>)[] = [];

const row = async (p: Page, name: string, group: string, run: (p: Page) => Promise<Measure>): Promise<void> => {
  const t0 = Date.now();
  const m = await run(p);
  spent[group] = (spent[group] ?? 0) + Date.now() - t0;
  keep(name, m);
  rows.push({ name, group, m });
};
const extras = (name: string): Extras => ({ wav: WAVS.includes(name), image: PICTURES.includes(name), dry: !name.includes('#') });

const sfxJob = (name: string, id: SfxId, group: string, o: SfxOptions, seed: number): void => {
  const seconds = (LONGEST[id] ?? 1.5) + (name.includes('#') ? 0.2 : 0.8);
  jobs.push((p) => row(p, name, group, () => p.evaluate(([i, opts, s, n, x]) => window.audioCheck.sfx(i, opts, s, n, x), [id, o, seconds, seed, extras(name)] as const)));
};

if (!fast) for (const b of [5]) jobs.push((p) => row(p, `session-${BIOMES[b]}`, 'session', () => p.evaluate(([i, x]) => window.audioCheck.session(i, 5, x), [b, { wav: true, image: true }] as const)));
for (const mood of MOODS) {
  BIOMES.forEach((name, b) => {
    if (fast && b > 0) return;
    const x: Extras = { wav: b === 0 || mood === 'calm' || mood === 'boss', image: b === 0 };
    jobs.push((p) => row(p, `music-${mood}-${name}`, 'music', () => p.evaluate(([m, i, e]) => window.audioCheck.music(m, i, 20, 100 + i, e), [mood, b, x] as const)));
  });
}
SFX_IDS.forEach((id, i) => {
  const group = Object.keys(GROUPS).find((g) => GROUPS[g]?.includes(id));
  if (!group) fail(`${id} is in no loudness group`);
  sfxJob(id, id, group ?? 'play', {}, i + 1);
  // Three more throws of the dice: variation must never leave the balance.
  for (const seed of [201, 302]) sfxJob(`${id}#${seed}`, id, 'again', { size: seed === 201 ? 1 : 0.5, step: 7, pan: 0.6 }, seed + i);
});
for (const id of ['bossRoar', 'bossRage', 'bossWarn', 'bossAttack'] as const) for (let v = 1; v < 6; v++) sfxJob(`${id}@${v}`, id, 'voices', { voice: v }, 40 + v);
for (const kind of ['dash', 'coil', 'heart'] as const) jobs.push((p) => row(p, `loop-${kind}`, 'loops', () => p.evaluate(([k, x]) => window.audioCheck.loop(k, 9, x), [kind, { wav: true, image: kind === 'coil' }] as const)));

let pitches: number[] = [];
jobs.push(async (p) => { pitches = await p.evaluate(() => window.audioCheck.eatPitches(24)); });
let tuning: Record<string, number> = {};
jobs.push(async (p) => { tuning = await p.evaluate(() => window.audioCheck.tuning(['uke', 'oud', 'nylon', 'marimba', 'kalimba', 'glass', 'musicbox', 'pan', 'glock', 'bass'])); });
jobs.push(async (p) => { for (const problem of await p.evaluate(() => window.audioCheck.lifecycle())) fail(`lifecycle: ${problem}`); });

try {
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => fail(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') fail(`console: ${m.text()}`); });
    await page.evaluate(code);
    // One gesture, as in the game, so the live context may start.
    await page.mouse.click(5, 5);
    for (let job = jobs.shift(); job; job = jobs.shift()) await job(page);
  }));
} finally {
  await browser.close();
}

rows.sort((a, b) => a.name.localeCompare(b.name));
const pick = (group: string): Row[] => rows.filter((r) => r.group === group);
const table = (title: string, list: readonly Row[]): void => {
  say();
  say(title);
  say('name                       peak   loud   mean    rms     dc  length  dryEnd    cut centroid phone');
  for (const { name, m } of list) say(`${name.padEnd(24)}${m.peak.toFixed(2).padStart(7)}${f1(m.loud)}${f1(m.mean)}${f1(m.rms)} ${m.dc.toFixed(4)}${f1(m.duration)}${f1(m.dryEnd)}${f1(m.cut)}${m.centroid.toFixed(0).padStart(7)}${f1(m.phone)}`);
};

for (const { name, m } of rows) basics(name, m);
const levels: Record<string, number> = {};
for (const group of Object.keys(GROUPS)) {
  const list = pick(group);
  levels[group] = groupCheck(list, group, (m) => m.loud, 2.5);
  table(`${group}: median ${levels[group]?.toFixed(1)} LUFS (loudest 200 ms)`, list);
}
for (const r of rows) {
  const id = r.name.split(/[#@]/)[0] as SfxId;
  if (!SFX_IDS.includes(id)) continue;
  const limit = LONGEST[id] ?? 1.5;
  if (r.m.duration > limit) fail(`${r.name}: rings for ${r.m.duration.toFixed(2)} s, limit ${limit}`);
  if (r.m.cut > -50) fail(`${r.name}: stops at ${r.m.cut.toFixed(0)} dBFS, that is a click`);
  const first = rows.find((x) => x.name === id);
  if (first && Math.abs(first.m.loud - r.m.loud) > (r.group === 'voices' ? 2.5 : 5)) fail(`${r.name}: ${(r.m.loud - first.m.loud).toFixed(1)} dB away from ${id}`);
}
table('other bosses', pick('voices'));
table('loops', pick('loops'));
table('variations (size, step, pan, dice)', pick('again'));
const order = ['small', 'play', 'event', 'big', 'huge'];
order.forEach((g, i) => {
  const below = order[i - 1];
  if (below && (levels[g] ?? 0) <= (levels[below] ?? 0) + 0.5) fail(`${g} effects are not louder than ${below} ones`);
});

const music = pick('music');
for (const mood of MOODS) {
  const list = music.filter((r) => r.name.startsWith(`music-${mood}-`));
  const mid = groupCheck(list, `${mood} music`, (m) => m.mean, 2);
  table(`music ${mood}: median ${mid.toFixed(1)} LUFS`, list);
}
for (const r of music) {
  for (const key of ['eat', 'devour', 'crown', 'coilClose', 'cakeSmash'] as const) {
    const e = rows.find((x) => x.name === key);
    if (e && r.m.mean > e.m.loud - (key === 'eat' ? 1.5 : 6)) fail(`${r.name}: covers ${key} (${r.m.mean.toFixed(1)} against ${e.m.loud.toFixed(1)})`);
  }
}
table('whole rounds', pick('session'));

say();
say(`eat, strongest frequency by combo step: ${pitches.map((p) => p.toFixed(0)).join(' ')}`);
for (let i = 1; i <= 12; i++) if (!((pitches[i] ?? 0) > (pitches[i - 1] ?? 0) * 1.04)) fail(`eat: step ${i} does not rise (${pitches[i - 1]?.toFixed(0)} to ${pitches[i]?.toFixed(0)} Hz)`);
for (let i = 13; i < pitches.length; i++) if (Math.abs(Math.log2((pitches[i] ?? 1) / (pitches[i - 1] ?? 1))) > 0.35) fail(`eat: jump at step ${i}`);
say(`tuning, worst error in cents: ${Object.entries(tuning).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
for (const [id, cents] of Object.entries(tuning)) if (Math.abs(cents) > 8) fail(`${id} is ${cents.toFixed(1)} cents out of tune`);

say();
say(`seconds spent: ${Object.entries(spent).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}`);
say(failures.length ? `${failures.length} problems:` : 'All sounds pass.');
for (const x of failures) say(`  ${x}`);
writeFileSync(join(out, 'report.txt'), `${lines.join('\n')}\n`);
console.log(failures.length ? `${failures.join('\n')}\n${failures.length} problems` : `audio: ${rows.length} renders pass`);
console.log(`${((Date.now() - started) / 1000).toFixed(1)} s, table in artifacts/audio/report.txt`);
process.exitCode = failures.length ? 1 : 0;
