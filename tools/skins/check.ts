/** npx tsx tools/skins/check.ts : proves the collection is complete, unique, priced right and readable. The same checks run in packages/content/test/skins.test.ts. */
import {
  ACHIEVEMENTS, BIOMES, BLADES, CROWNS, DEVOURS, ENTRANCES, PATTERN_NAMES, POSES, SILHOUETTE_NAMES, SKINS, TIERS, TRAILS, VIP, VIP_PALETTES, VIP_PATTERN_NAMES, skinForId, vipNumber, vipParts, vipPrice, vipSkin,
  type Palette, type SkinDef, type UnlockRule,
} from '../../packages/content/src/index.ts';

type Lab = [number, number, number];
function oklab(hex: number): Lab {
  const f = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const r = f(hex >> 16), g = f((hex >> 8) & 255), b = f(hex & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
const gap = (a: number, b: number): number => { const p = oklab(a), q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** Smallest distance between the three colors, in OKLab (0.2 is clearly different at a glance). */
export const contrast = (p: Palette): { ab: number; ac: number; bc: number; light: number } => ({ ab: gap(p.a, p.b), ac: gap(p.a, p.c), bc: gap(p.b, p.c), light: Math.max(Math.abs(oklab(p.a)[0] - oklab(p.b)[0]), Math.abs(oklab(p.a)[0] - oklab(p.c)[0])) });

/** Every problem found, as text. Empty = the collection is fine. */
export function checkSkins(): string[] {
  const bad: string[] = [], must = (ok: boolean, text: string): void => { if (!ok) bad.push(text); };
  const has = (defs: readonly { id: string }[], id: string | undefined): boolean => id !== undefined && defs.some((d) => d.id === id);
  const extras = (s: SkinDef): void => {
    const rank = TIERS.findIndex((t) => t.id === s.tier);
    must(s.silhouette >= 0 && s.silhouette < SILHOUETTE_NAMES.length, `${s.id}: no silhouette ${s.silhouette}`); must(s.pattern >= 0 && s.pattern < PATTERN_NAMES.length, `${s.id}: no pattern ${s.pattern}`);
    must(rank < 3 ? s.trail === undefined : has(TRAILS, s.trail), `${s.id}: trail ${s.trail}`); must(s.blade === undefined ? rank < 3 || s.vip !== undefined : has(BLADES, s.blade), `${s.id}: blade ${s.blade}`);
    must(rank < 4 ? s.devour === undefined : has(DEVOURS, s.devour), `${s.id}: devour ${s.devour}`);
    for (const [defs, id] of [[ENTRANCES, s.entrance], [POSES, s.pose], [CROWNS, s.crown]] as const) must(rank < 5 ? id === undefined : has(defs, id), `${s.id}: ${id}`);
  };
  // handmade
  for (const t of TIERS) {
    const own = SKINS.filter((s) => s.tier === t.id); must(own.length === t.count, `${t.id}: ${own.length} skins, expected ${t.count}`);
    for (const s of own) must(Number.isInteger(s.price) && s.price >= t.min && s.price <= t.max, `${s.id}: price ${s.price} outside ${t.min}-${t.max}`);
  }
  const lines = new Set(SKINS.map((s) => s.line)); must(lines.size === SKINS.length, 'a joke is used twice');
  for (const s of SKINS) { extras(s); must(s.line.length > 5 && s.name.length > 1, `${s.id}: name or line missing`); const c = contrast(s.palette); must(Math.min(c.ab, c.ac, c.bc) > 0.1 && c.light > 0.2, `${s.id}: weak contrast ${JSON.stringify(c)}`); }
  for (const id of ['pip', 'moss', 'inky']) must(skinForId(id)?.tier === 'starter', `starter ${id} missing`);
  // the numbered collection
  must(VIP_PALETTES.length === VIP.palettes && VIP_PATTERN_NAMES.length === VIP.patterns && VIP.silhouettes * VIP.patterns * VIP.palettes === VIP.count, 'VIP parts do not multiply to the count');
  for (const p of VIP_PALETTES) { const c = contrast(p); must(Math.min(c.ab, c.ac, c.bc) > 0.18 && c.light > 0.25, `palette ${p.name}: weak contrast ${JSON.stringify(c)}`); }
  const combos = new Set<number>(), ids = new Set(SKINS.map((s) => s.id)), names = new Set(SKINS.map((s) => s.name)); let last = 0;
  must(ids.size === SKINS.length && names.size === SKINS.length, 'handmade ids or names repeat');
  for (let n = 0; n < VIP.count; n++) {
    const s = vipSkin(n), k = vipParts(n); combos.add(k.silhouette * 10000 + k.pattern * 100 + k.palette); ids.add(s.id); names.add(s.name);
    must(k.silhouette < VIP.silhouettes && k.pattern < VIP.patterns && k.palette < VIP.palettes && vipNumber(k.silhouette, k.pattern, k.palette) === n, `vip ${n}: parts out of range`);
    must(s.price === VIP.priceMin + Math.floor((n * 230) / 20000) && s.price === vipPrice(n) && s.price >= 371 && s.price <= 600 && s.price >= last, `vip ${n}: price ${s.price}`); last = s.price;
    if (n % 97 === 0) { extras(s); must(JSON.stringify(skinForId(s.id)) === JSON.stringify(s), `vip ${n}: not the same twice`); }
  }
  must(combos.size === VIP.count, `${combos.size} unique combinations`); must(ids.size === VIP.count + SKINS.length, 'ids repeat'); must(names.size === VIP.count + SKINS.length, 'names repeat');
  must(vipPrice(0) === 371 && vipPrice(VIP.count - 1) === 600, 'VIP prices do not span 371-600');
  must(skinForId('vip-20000') === undefined && skinForId('vip-1') === undefined && skinForId('nope') === undefined, 'unknown ids must give undefined');
  for (const s of SKINS) must(s.price < 17 || s.price > 39, `${s.id}: price ${s.price} is in the gap 17-39`);
  // cosmetics
  const rule = (id: string, u: UnlockRule): void => { if (u.kind === 'achievement') must(has(ACHIEVEMENTS, u.id), `${id}: no achievement ${u.id}`); if (u.kind === 'monument') must(BIOMES.some((b) => b.id === u.biome) && u.stage >= 1 && u.stage <= 3, `${id}: no monument`); };
  for (const d of [...TRAILS, ...BLADES]) rule(d.id, d.unlock);
  must(TRAILS.length >= 14 && BLADES.length >= 10, 'too few trails or blades');
  must(TRAILS.filter((t) => t.unlock.kind === 'free').length === 2 && BLADES.filter((t) => t.unlock.kind === 'free').length === 1, 'free trails or blades');
  for (const b of BIOMES) must([...TRAILS, ...BLADES].some((d) => d.unlock.kind === 'monument' && d.unlock.biome === b.id && d.unlock.stage === 3), `no reward for the ${b.id} monument`);
  for (const list of [TRAILS, BLADES, DEVOURS, ENTRANCES, POSES, CROWNS]) must(new Set(list.map((d) => d.id)).size === list.length, 'a cosmetic id repeats');
  return bad;
}
if (process.argv[1]?.endsWith('check.ts')) {
  const bad = checkSkins(); for (const b of bad) console.log('FAIL', b);
  console.log(bad.length ? `skins: ${bad.length} problems` : `skins: ok, ${SKINS.length} handmade + ${VIP.count.toLocaleString('en')} numbered, ${TRAILS.length} trails, ${BLADES.length} blades`);
  process.exit(bad.length ? 1 : 0);
}
