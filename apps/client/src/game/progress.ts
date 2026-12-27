/** The player's progress as plain data plus the pure rules that change it. No DOM: the economy simulation runs this same code. */
import {
  ACHIEVEMENTS, ARENA, BIOMES, BOOSTER_PACKS, DAILY, ECONOMY, MONUMENT, PACKS, SKINS, TIERS, WORLD, skinForId,
  type BoosterId, type PackId, type SkinDef, type TierId, type UnlockRule,
} from '@snake/content';
import { appetiteFactor, biomeIndex, bossOf, coinsFor, gemsForWin, gritBonus, nextWorld, packCost, scalesFactor, type CoinResult, type Mods, type Outcome } from '@snake/sim';
import { WIND_PER_LEVEL } from '@snake/content';

export interface PlayerStats {
  rounds: number; wins: number; bossKinds: number; cleanWins: number; underdogWins: number; giantWins: number; bossStuns: number; streak: number; bestStreak: number;
  coils: number; bigCoils: number; escapes: number; kills: number; bestKills: number; crowns: number; bestCrown: number; crownTime: number; bestCombo: number; nears: number;
  bestWorld: number; capWins: number; biomeKinds: number; monumentStages: number; goldens: number; skins: number; vips: number;
  arenaRounds: number; arenaTop3: number; devoured: number; fastLosses: number; bumps: number; dashes: number; cakesUsed: number; bestGrit: number; outfits: number; boops: number; bestSize: number; seconds: number;
}
export const NEW_STATS: PlayerStats = {
  rounds: 0, wins: 0, bossKinds: 0, cleanWins: 0, underdogWins: 0, giantWins: 0, bossStuns: 0, streak: 0, bestStreak: 0, coils: 0, bigCoils: 0, escapes: 0, kills: 0, bestKills: 0, crowns: 0, bestCrown: 0, crownTime: 0, bestCombo: 0, nears: 0,
  bestWorld: 1, capWins: 0, biomeKinds: 0, monumentStages: 0, goldens: 0, skins: 3, vips: 0, arenaRounds: 0, arenaTop3: 0, devoured: 0, fastLosses: 0, bumps: 0, dashes: 0, cakesUsed: 0, bestGrit: 0, outfits: 0, boops: 0, bestSize: 0, seconds: 0,
};
export interface RecordRow { value: number; world: number; day: string }
export interface Progress {
  coins: number; gems: number; cakes: number; boosters: number;
  packs: Record<PackId, number>;
  /** highest world open, and the one picked for the next round */
  world: number; picked: number;
  skins: string[]; favorites: string[]; skin: string; trail: string; blade: string;
  monuments: number[]; grit: number;
  daily: { next: number; last: string };
  /** how many gifts of which BrushQuest counter were opened here, and the newest counter that came in a link */
  brush: { id: string; opened: number; link: { id: string; earned: number } };
  stats: PlayerStats; achievements: string[]; bossMask: number; biomeMask: number; finished: boolean;
  records: { world: RecordRow[]; size: RecordRow[]; crown: RecordRow[] };
  introDone: boolean;
}
export function newProgress(): Progress {
  return {
    coins: 0, gems: 0, cakes: 0, boosters: 0, packs: { appetite: 0, scales: 0, magnet: 0, wind: 0 }, world: 1, picked: 1,
    skins: SKINS.filter((s) => s.tier === 'starter').map((s) => s.id), favorites: [], skin: 'pip', trail: 'skin', blade: 'skin',
    monuments: BIOMES.map(() => 0), grit: 0, daily: { next: 0, last: '' }, brush: { id: '', opened: 0, link: { id: '', earned: 0 } }, stats: { ...NEW_STATS }, achievements: [], bossMask: 0, biomeMask: 0, finished: false,
    records: { world: [], size: [], crown: [] }, introDone: false,
  };
}

const rank = (t: TierId): number => TIERS.findIndex((x) => x.id === t);
export function bestTier(p: Progress): (typeof TIERS)[number] {
  let k = 0; for (const id of p.skins) { const s = skinForId(id); if (s) k = Math.max(k, rank(s.tier)); } return TIERS[k]!;
}
export const stages = (p: Progress): number => p.monuments.reduce((a, b) => a + b, 0);
export const playerLevel = (p: Progress): number => 1 + Math.floor(Math.sqrt((p.stats.rounds + p.stats.wins * 3 + p.stats.arenaRounds) / 2));

export function modsFor(p: Progress): Partial<Mods> {
  return { food: appetiteFactor(p.packs.appetite), all: scalesFactor(p.packs.scales) * (1 + gritBonus(p.grit)), magnet: p.packs.magnet, burn: 1 - WIND_PER_LEVEL * p.packs.wind };
}

/** Counters the client collects while a round runs. */
export interface RoundTally { crowns: number; bigCoils: number; escapes: number; nears: number; bumps: number; dashes: number; bestCombo: number; bossStuns: number }
export const newTally = (): RoundTally => ({ crowns: 0, bigCoils: 0, escapes: 0, nears: 0, bumps: 0, dashes: 0, bestCombo: 0, bossStuns: 0 });

export interface RoundResult {
  world: number; outcome: Outcome; coins: CoinResult; gems: number; worldFrom: number; worldTo: number; gritBefore: number; gritAfter: number; cakesEarned: number; newAchievements: string[]; reached: number; rematch: boolean; ending: boolean; firstWin: boolean; scale: number;
}
function pushRecord(list: RecordRow[], row: RecordRow): void { list.push(row); list.sort((a, b) => b.value - a.value); if (list.length > 10) list.length = 10; }

export function applyRound(p: Progress, world: number, o: Outcome, cakes: number, tally: RoundTally, scale: number, day: string, rematch = false, extra = 0): RoundResult {
  const s = p.stats, reached = Math.max(o.peak, o.gateSize) / o.bossStart;
  const coins = coinsFor({ win: o.win, seconds: rematch ? 0 : o.seconds, minSeconds: ARENA.minPaySeconds, reached, tierMult: bestTier(p).mult, monumentStages: stages(p), cakes: 0, extra });
  const to = o.win ? nextWorld(world, o.q) : world, gems = o.win ? gemsForWin(world, to) : 0, before = p.grit, firstWin = o.win && s.wins === 0;
  p.coins += coins.total; p.gems += gems; p.cakes = Math.min(ECONOMY.cakeMax, p.cakes + cakes);
  if (o.win) { p.grit = 0; if (to > p.world) p.world = to; p.picked = to; s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else if (!rematch) { p.grit = Math.min(6, p.grit + 1); s.streak = 0; }
  const ending = o.win && world === WORLD.cap && !p.finished;
  if (o.win) {
    p.bossMask |= 1 << (['dunehorn', 'vitrelle', 'briar', 'mainspring', 'galehusk', 'cindermaw'].indexOf(bossOf(world).id));
    if (o.hits === 0) s.cleanWins++; if (o.q <= 0.5) s.underdogWins++; if (o.q >= 1) s.giantWins++; if (world === WORLD.cap) { s.capWins++; p.finished = true; }
  } else { if (o.reason === 'devoured') { s.devoured++; if (o.seconds < 10) s.fastLosses++; } }
  p.biomeMask |= 1 << biomeIndex(world);
  if (!rematch) { s.rounds++; s.kills += o.kills; s.bestKills = Math.max(s.bestKills, o.kills); s.coils += o.coils; s.crownTime += o.crownSeconds; s.bestCrown = Math.max(s.bestCrown, o.crownSeconds); s.goldens += o.goldens; }
  s.seconds += o.seconds; s.bestGrit = Math.max(s.bestGrit, p.grit); s.bestWorld = Math.max(s.bestWorld, p.world); s.bestSize = Math.max(s.bestSize, o.peak * scale);
  s.crowns += tally.crowns; s.bigCoils += tally.bigCoils; s.escapes += tally.escapes; s.nears += tally.nears; s.bumps += tally.bumps; s.dashes += tally.dashes; s.bestCombo = Math.max(s.bestCombo, tally.bestCombo); s.bossStuns += tally.bossStuns;
  if (o.win) pushRecord(p.records.world, { value: to, world, day }); pushRecord(p.records.size, { value: o.peak * scale, world, day }); if (o.crownSeconds >= 1) pushRecord(p.records.crown, { value: Math.round(o.crownSeconds), world, day });
  p.introDone = true;
  return { world, outcome: o, coins, gems, worldFrom: world, worldTo: to, gritBefore: before, gritAfter: p.grit, cakesEarned: cakes, newAchievements: checkAchievements(p), reached, rematch, ending, firstWin, scale };
}
/** The base payout is already in the purse; cakes add the difference. */
export function spendCakes(p: Progress, before: number, n: number): number {
  n = Math.max(0, Math.min(ECONOMY.cakesPerRound, p.cakes, Math.floor(n)));
  p.cakes -= n; p.coins += before * n; p.stats.cakesUsed += n;
  return before * (1 + n);
}

export function checkAchievements(p: Progress): string[] {
  const s = p.stats, bits = (m: number): number => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  s.bossKinds = bits(p.bossMask); s.biomeKinds = bits(p.biomeMask); s.monumentStages = stages(p); s.skins = p.skins.length; s.vips = p.skins.filter((x) => x.startsWith('vip-')).length;
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) if (!p.achievements.includes(a.id) && (s[a.stat as keyof PlayerStats] ?? 0) >= a.goal) { p.achievements.push(a.id); fresh.push(a.id); }
  return fresh;
}

export function buyPack(p: Progress, id: PackId): boolean {
  const d = PACKS.find((x) => x.id === id)!, l = p.packs[id], c = packCost(id, l);
  if (l >= d.max || p.coins < c) return false;
  p.coins -= c; p.packs[id]++; return true;
}
export function buySkin(p: Progress, s: SkinDef): boolean {
  if (p.skins.includes(s.id) || p.gems < s.price) return false;
  p.gems -= s.price; p.skins.push(s.id); return true;
}
export function buyBoosters(p: Progress, i: number): boolean {
  const b = BOOSTER_PACKS[i]; if (!b || p.gems < b.gems) return false;
  p.gems -= b.gems; p.boosters += b.count; p.cakes = Math.min(ECONOMY.cakeMax, p.cakes + b.cakes); return true;
}
export function monumentPrice(p: Progress, biome: number): number | null { return MONUMENT.prices[p.monuments[biome]!] ?? null; }
export function buyMonument(p: Progress, biome: number): boolean { const c = monumentPrice(p, biome); if (c === null || p.gems < c) return false; p.gems -= c; p.monuments[biome]!++; return true; }

export const dailyReady = (p: Progress, today: string): boolean => p.daily.last !== today;
export function claimDaily(p: Progress, today: string): { day: number; coins: number; gems: number; cakes: number; boosters: number } | null {
  if (!dailyReady(p, today)) return null;
  const day = p.daily.next, r = DAILY[day]!, coins = r.coins * bestTier(p).mult;
  p.coins += coins; p.gems += r.gems; p.cakes = Math.min(ECONOMY.cakeMax, p.cakes + r.cakes); p.boosters += r.boosters;
  // A missed day only pauses the track: the next reward waits.
  p.daily = { next: (day + 1) % DAILY.length, last: today };
  return { day, coins, gems: r.gems, cakes: r.cakes, boosters: r.boosters };
}
export function unlocked(p: Progress, u: UnlockRule): boolean {
  switch (u.kind) {
    case 'free': return true;
    case 'achievement': return p.achievements.includes(u.id);
    case 'monument': return p.monuments[BIOMES.findIndex((b) => b.id === u.biome)]! >= u.stage;
    case 'tier': return rank(bestTier(p).id) >= rank(u.tier);
  }
}
export function unlockText(u: UnlockRule): string {
  switch (u.kind) {
    case 'free': return 'Free';
    case 'achievement': return `Achievement: ${ACHIEVEMENTS.find((a) => a.id === u.id)?.line ?? u.id}`;
    case 'monument': return `Finish the ${BIOMES.find((b) => b.id === u.biome)!.name} monument`;
    case 'tier': return `Own ${u.tier === 'epic' || u.tier === 'easy' || u.tier === 'impossible' ? 'an' : 'a'} ${TIERS.find((t) => t.id === u.tier)!.name} skin`;
  }
}
/** Something worth pointing at: the cheapest upgrade the player can pay for. */
export function affordablePack(p: Progress): PackId | null {
  let best: PackId | null = null, cost = Infinity;
  for (const d of PACKS) { const c = packCost(d.id, p.packs[d.id]); if (p.packs[d.id] < d.max && c <= p.coins && c < cost) { best = d.id; cost = c; } }
  return best;
}
export type BoosterChoice = Partial<Record<BoosterId, boolean>>;
