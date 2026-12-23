/** Prints the decibels that bring every sound to its target; paste the tables into levels.ts. `--stems` shows the layers of the music. */
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import type { Layer } from '../../apps/client/src/audio/music.ts';
import { musicTrim, sfxTrim } from '../../apps/client/src/audio/levels.ts';
import type { MusicMood, SfxId } from '../../apps/client/src/audio/types.ts';
import { BIOMES, EFFECT_TARGETS, GROUPS, MOOD_TARGETS } from './targets.ts';

const here = dirname(fileURLToPath(import.meta.url));
const bundle = await build({ entryPoints: [join(here, 'harness.ts')], bundle: true, write: false, format: 'iife', target: 'es2022' });
const browser = await chromium.launch();
const jobs: ((p: Page) => Promise<void>)[] = [];
const raw = (p: Page, kind: 'sfx' | 'music', id: string, n: number, solo?: Layer): Promise<number> =>
  p.evaluate(([k, i, v, s]) => window.audioCheck.raw(k, i, v, s), [kind, id, n, solo] as const);
const db = (x: number): number => 20 * Math.log10(x);
const round = (x: number): number => Math.round(x * 2) / 2;
const sfx: Record<string, number> = {};
const bosses: number[][] = [];
const music: Partial<Record<MusicMood, number[]>> = {};
const stems: string[] = [];

if (process.argv.includes('--stems')) {
  BIOMES.forEach((name, b) => {
    const row: string[] = [];
    stems.push('');
    const at = stems.length - 1;
    const list = [['pad', 'king'], ['comp', 'king'], ['bass', 'king'], ['lead', 'king'], ['counter', 'king'], ['light', 'king'], ['heavy', 'king'], ['heavy', 'hunted'], ['heavy', 'boss'], ['tension', 'hunted'], ['tension', 'boss'], ['lead', 'boss']] as const;
    list.forEach(([layer, mood], i) => jobs.push(async (p) => {
      row[i] = `${layer}/${mood} ${((await raw(p, 'music', mood, b, layer)) - db(musicTrim(b, mood))).toFixed(1)}`;
      stems[at] = `${name.padEnd(9)} ${row.join('  ')}`;
    }));
  });
} else {
  for (const [group, ids] of Object.entries(GROUPS)) {
    for (const id of ids) {
      jobs.push(async (p) => { sfx[id] = round((EFFECT_TARGETS[group] ?? -20) - (await raw(p, 'sfx', id, 0)) + db(sfxTrim(id, -1))); });
    }
  }
  (['bossRoar', 'bossRage'] as const).forEach((id: SfxId, i) => {
    for (let v = 0; v < 6; v++) jobs.push(async (p) => { (bosses[i] ??= [])[v] = (await raw(p, 'sfx', id, v)) - db(sfxTrim(id, v)); });
  });
  for (const mood of Object.keys(MOOD_TARGETS) as (keyof typeof MOOD_TARGETS)[]) {
    BIOMES.forEach((_, b) => jobs.push(async (p) => { (music[mood] ??= [])[b] = MOOD_TARGETS[mood] - (await raw(p, 'music', mood, b)) + db(musicTrim(b, mood)); }));
  }
}

await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage();
  await page.evaluate(bundle.outputFiles[0]?.text ?? '');
  for (let job = jobs.shift(); job; job = jobs.shift()) await job(page);
}));
await browser.close();

if (stems.length) console.log(stems.join('\n'));
else {
  console.log(`const SFX_DB: Record<SfxId, number> = {\n${Object.values(GROUPS).map((ids) => `  ${ids.map((id) => `${id}: ${sfx[id]}`).join(', ')},`).join('\n')}\n};`);
  console.log(`const BOSS_DB: readonly number[] = [${Array.from({ length: 6 }, (_, v) => round(-bosses.reduce((s, b) => s + (b[v] ?? 0) - (b[0] ?? 0), 0) / bosses.length)).join(', ')}];`);
  console.log(`const MUSIC_DB: Record<Exclude<MusicMood, 'none'>, readonly number[]> = {\n${Object.entries(music).map(([m, v]) => `  ${m}: [${v.map(round).join(', ')}],`).join('\n')}\n};`);
}
