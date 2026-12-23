/**
 * Dev page: any list of skins on a neutral mat. Not part of the game build.
 * ?ids=pip,moss | ?tier=epic | ?all | ?vip=1,2,3 | ?random=200&seed=5 | ?heads | ?patterns   plus  &cols=6&size=230&framing=head&bg=c9bda6&blade=quills&trail=sparks&live&from=0&count=40&time=1.7
 */
import { BLADES, PATTERN_NAMES, SILHOUETTE_NAMES, SKINS, TRAILS, VIP, VIP_PALETTES, skinForId, vipId, type SkinDef } from '@snake/content';
import { SkinPreview, renderSkinThumb, type Dress, type StillOptions } from './skin-preview.ts';
import { registerSkin } from './skins.ts';

const q = new URLSearchParams(location.search), num = (k: string, d: number): number => Number(q.get(k) ?? d), list = (k: string): string[] => (q.get(k) ?? '').split(',').filter(Boolean);
interface Cell extends Dress { id: string; label: string }
const label = (s: SkinDef): string => `${s.name} · ${s.price}`;
function wanted(): Cell[] {
  const known = (ids: string[]): Cell[] => ids.map((id) => skinForId(id)).filter((s) => s !== undefined).map((s) => ({ id: s.id, label: label(s) }));
  if (q.has('ids')) return known(list('ids'));
  if (q.has('vip')) return known(list('vip').map((n) => vipId(Number(n))));
  if (q.has('tier')) return known(SKINS.filter((s) => s.tier === q.get('tier')).map((s) => s.id));
  if (q.has('random')) { let x = num('seed', 1) >>> 0; const next = (): number => { x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; return known(Array.from({ length: num('random', 60) }, () => vipId(Math.floor(next() * VIP.count)))); }
  const base = skinForId(q.get('base') ?? 'pip')!, pal = q.has('pal') ? VIP_PALETTES[num('pal', 0)]! : base.palette;
  const made = (id: string, d: Partial<SkinDef>): string => { registerSkin({ ...base, tier: 'epic', trail: undefined, blade: undefined, palette: pal, ...d, id }); return id; };
  if (q.has('heads')) return SILHOUETTE_NAMES.map((n, i) => ({ id: made(`lab-h${i}`, { silhouette: i }), label: `${i} ${n}` }));
  if (q.has('patterns')) return PATTERN_NAMES.map((n, i) => ({ id: made(`lab-p${i}`, { pattern: i, palette: q.has('pal') ? pal : VIP_PALETTES[(i * 7) % 40]! }), label: `${i} ${n}` }));
  if (q.has('palettes')) return VIP_PALETTES.map((p, i) => ({ id: made(`lab-c${i}`, { palette: p, pattern: num('palettes', 7) }), label: `${i} ${p.name}` }));
  if (q.has('blades')) return BLADES.map((b) => ({ id: base.id, label: b.name, blade: b.id, trail: null }));
  if (q.has('trails')) return TRAILS.map((t) => ({ id: base.id, label: t.name, trail: t.id, blade: null }));
  return known(SKINS.map((s) => s.id));
}
const all = wanted(), cells = all.slice(num('from', 0), num('from', 0) + num('count', all.length)), size = num('size', 230), bg = parseInt(q.get('bg') ?? 'c9bda6', 16);
const cols = num('cols', 6), grid = document.querySelector<HTMLElement>('#grid')!;
grid.style.gridTemplateColumns = `repeat(${cols}, ${size}px)`;
for (const c of cells) {
  const box = document.createElement('figure'), cap = document.createElement('figcaption'), cv = document.createElement('canvas'); cv.width = cv.height = size; cap.textContent = c.label; box.append(cv, cap); grid.append(box);
  const dress: Dress = { trail: q.get('trail') ?? c.trail, blade: q.has('blade') ? q.get('blade') || null : c.blade };
  if (q.has('live') || q.has('trails')) { const p = new SkinPreview({ canvas: cv, width: size, height: size, pixelRatio: 1, backdrop: bg }); p.setSkin(c.id, dress); if (q.has('live')) p.start(); else for (let i = 0; i < 26; i++) p.frame(0.05); }
  else renderSkinThumb(cv, c.id, { ...dress, backdrop: bg, framing: (q.get('framing') as StillOptions['framing']) ?? 'full', time: num('time', 1.7) });
}
document.body.dataset.ready = '1';
