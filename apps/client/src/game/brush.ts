import { BRUSH_GIFTS, ECONOMY, PACKS, type PackId } from '@snake/content';
import { packCost } from '@snake/sim';
import { bestTier, type Progress } from './progress.ts';

/**
 * BrushQuest, a tooth-brushing game on the same site, counts the gifts it gave out under this key: {"id": "...", "earned": 7}.
 * Browsers share storage between pages of one site, so no code or server is needed. Only BrushQuest writes the counter
 * and only this game writes how many were opened: two open tabs can never overwrite each other.
 *
 * An icon on an iPad's home screen has storage of its own. For that case BrushQuest's button to this game carries the
 * same counter in its link. The stored counter wins when there is one.
 */
export const BRUSH_KEY = 'brushquest-gifts-v1';
export interface BrushCounter { id: string; earned: number }
export function parseBrush(raw: string | null): BrushCounter | null {
  try {
    const d = JSON.parse(raw ?? 'null') as Partial<BrushCounter> | null;
    return d && typeof d.id === 'string' && d.id !== '' && Number.isSafeInteger(d.earned) && d.earned! >= 0 ? { id: d.id, earned: d.earned! } : null;
  } catch { return null; }
}
/** Next to this game on the same site. */
export const BRUSH_URL = '../brushquest/';
const stored = (): BrushCounter | null => { try { return parseBrush(localStorage.getItem(BRUSH_KEY)); } catch { return null; } };
export function readBrush(p: Progress, box = stored()): BrushCounter | null { return box ?? parseBrush(JSON.stringify(p.brush.link)); }
/** Takes the counter out of a link such as #brush=k3x9.7. An older link never lowers it. True when it was such a link. */
export function takeBrushLink(p: Progress, hash: string): boolean {
  const m = /^#brush=([a-z0-9]{1,40})\.(\d{1,6})$/.exec(hash); if (!m) return false;
  const l = p.brush.link, earned = Number(m[2]); p.brush.link = { id: m[1]!, earned: l.id === m[1] ? Math.max(l.earned, earned) : earned }; return true;
}
/** A counter with another id is a new one, so its gifts count from the first. */
export function brushWaiting(p: Progress, c = readBrush(p)): number { return c ? Math.max(0, c.earned - (c.id === p.brush.id ? p.brush.opened : 0)) : 0; }

export interface OpenedGift { coins: number; gems: number; cakes: number; boosters: number; pack: PackId | null }
export function openBrushGift(p: Progress, c = readBrush(p)): OpenedGift | null {
  if (!c || brushWaiting(p, c) < 1) return null;
  if (c.id !== p.brush.id) p.brush = { ...p.brush, id: c.id, opened: 0 };
  const g = BRUSH_GIFTS[p.brush.opened % BRUSH_GIFTS.length]!, mult = bestTier(p).mult;
  const pack = g.level ? cheapestPack(p) : null;
  // Every upgrade is full: coins instead.
  const coins = (g.level && !pack ? BRUSH_GIFTS[0]!.coins : g.coins) * mult;
  p.brush.opened++; p.coins += coins; p.gems += g.gems; p.cakes = Math.min(ECONOMY.cakeMax, p.cakes + g.cakes); p.boosters += g.boosters;
  if (pack) p.packs[pack] = Math.min(PACKS.find((x) => x.id === pack)!.max, p.packs[pack] + g.level);
  return { coins, gems: g.gems, cakes: g.cakes, boosters: g.boosters, pack };
}
function cheapestPack(p: Progress): PackId | null {
  let best: PackId | null = null, least = Infinity;
  for (const d of PACKS) { const l = p.packs[d.id], c = packCost(d.id, l); if (l < d.max && c < least) { least = c; best = d.id; } }
  return best;
}
