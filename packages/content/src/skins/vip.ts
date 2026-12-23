import { VIP } from '../balance.ts';
import type { SkinDef } from '../types.ts';
import { FINISHES } from './finishes.ts';
import { VIP_PATTERN_NAMES } from './names.ts';
import { VIP_PALETTES } from './palettes.ts';

/** Extras follow from the parts, so the same number is the same skin everywhere. Index = pattern. */
const TRAIL = ['gilt', 'confetti', 'comet', 'comet', 'confetti', 'stardust', 'bubbles', 'crumbs', 'stardust', 'hearts', 'sparks', 'cinders', 'silk', 'feathers', 'dust', 'confetti', 'silk', 'sparks', 'petals', 'bubbles', 'aurora', 'raindrops', 'cinders', 'stardust', 'sparks'] as const;
/** Index = silhouette. Heads with a wide outline go without a blade: one big shape is enough. */
const BLADE = [undefined, 'leaflets', 'sharkfins', undefined, undefined, 'studs', undefined, 'frills', 'caps', 'pennants', 'bows', undefined, undefined, 'sunshards', 'ridge', 'paddles', undefined, 'gossamer', 'quills', undefined] as const;
const DEVOUR = ['confetti', 'swirl', 'stars', 'bubbles', 'petals', 'sparks', 'coins', 'ink'] as const;
const ENTRANCE = ['parachute', 'sprout', 'cannon', 'curtain', 'comet', 'giftbox'] as const;
const POSE = ['bow', 'spiral', 'heart', 'encore', 'nap', 'flex'] as const;
const CROWN = ['classic', 'laurel', 'candles', 'icicle', 'gears', 'halo', 'tophat', 'coral'] as const;

export const vipPrice = (n: number): number => VIP.priceMin + Math.floor((n * VIP.priceSpan) / VIP.count);
export const vipParts = (n: number): { silhouette: number; palette: number; pattern: number } => ({
  silhouette: n % VIP.silhouettes, palette: Math.floor(n / VIP.silhouettes) % VIP.palettes, pattern: Math.floor(n / (VIP.silhouettes * VIP.palettes)),
});
/** The number for a combination; the inverse of vipParts. */
export const vipNumber = (silhouette: number, pattern: number, palette: number): number => silhouette + VIP.silhouettes * (palette + VIP.palettes * pattern);
export const vipId = (n: number): string => 'vip-' + String(n).padStart(5, '0');
export const vipLabel = (n: number): string => { const s = String(n).padStart(5, '0'); return `${s.slice(0, 2)},${s.slice(2)}`; };

/** Skin number n (0-19,999) of the numbered collection. */
export function vipSkin(n: number): SkinDef {
  if (!Number.isInteger(n) || n < 0 || n >= VIP.count) throw new RangeError(`No VIP skin number ${n}`);
  const k = vipParts(n), q = VIP_PALETTES[k.palette]!, f = FINISHES[q.finish];
  return {
    id: vipId(n), name: `${q.name} ${VIP_PATTERN_NAMES[k.pattern]!} No. ${vipLabel(n)}`, tier: 'impossible', price: vipPrice(n),
    silhouette: k.silhouette, pattern: k.pattern, scale: 1,
    palette: { name: q.name, a: q.a, b: q.b, c: q.c, glow: q.glow, eye: q.eye }, finish: { ...f, glow: q.shine },
    trail: TRAIL[k.pattern]!, blade: BLADE[k.silhouette], devour: DEVOUR[(k.pattern + k.palette) % DEVOUR.length]!,
    entrance: ENTRANCE[(k.silhouette + k.pattern) % ENTRANCE.length]!, pose: POSE[(k.silhouette + k.palette) % POSE.length]!, crown: CROWN[(k.silhouette * 3 + k.pattern) % CROWN.length]!,
    line: 'One of twenty thousand. The only one with this number.', vip: n,
  };
}
export function vipFromId(id: string): SkinDef | undefined {
  const m = /^vip-(\d{5})$/.exec(id), n = m ? Number(m[1]) : -1;
  return n >= 0 && n < VIP.count ? vipSkin(n) : undefined;
}
