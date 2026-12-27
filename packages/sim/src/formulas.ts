/** Pure game formulas shared by the arena, the interface, the server and the economy simulation. */
import {
  APPETITE_PER_LEVEL, BIOMES, BOSSES, ECONOMY, MODIFIERS, MONUMENT, PACKS, SCALES_PER_LEVEL, SNAKE, WORLD,
  type BiomeDef, type BossDef, type ModifierId, type PackId,
} from '@snake/content';
import { clamp, dlog10 } from './dmath.ts';

export function clampWorld(n: number): number { return clamp(Math.floor(n) || 1, 1, WORLD.cap); }
export function bossSize(n: number): number { return WORLD.bossBase + WORLD.bossPerWorld * (n - 1); }
export function arenaScale(n: number): number { return Math.pow(bossSize(n) / WORLD.bossBase, WORLD.arenaExponent); }
/** Boss size in the sim's relative units. */
export function bossRelative(n: number): number { return bossSize(n) / arenaScale(n); }
/** How much stronger than World 1 a player must be for the same fight. */
export function neededPower(n: number): number { return Math.pow(bossSize(n) / WORLD.bossBase, 1 - WORLD.arenaExponent); }
export function botPower(n: number): number { return Math.pow(neededPower(n), WORLD.botPowerExponent); }

export function radiusOf(rel: number): number { return SNAKE.radiusBase + SNAKE.radiusLog * dlog10(1 + rel / SNAKE.logRef); }
export function lengthOf(rel: number): number {
  const l = SNAKE.lengthBase + SNAKE.lengthLog * dlog10(1 + rel / SNAKE.logRef);
  return l > SNAKE.maxLength ? SNAKE.maxLength : l;
}
export function turnRateOf(rel: number): number {
  const t = clamp(dlog10(rel / SNAKE.startSize) / dlog10(SNAKE.turnBigSize / SNAKE.startSize), 0, 1);
  return SNAKE.turnSmall + (SNAKE.turnBig - SNAKE.turnSmall) * t;
}

/** World Warp: how many worlds a win advances. `q` = your size at the gate / boss size. */
export function warpSteps(n: number, q: number): number {
  if (q < 1) return 1;
  return clamp(Math.floor(n * (q - 1) * WORLD.warpFactor), 1, WORLD.warpMaxPerWorld * n);
}
export function nextWorld(n: number, q: number): number { return Math.min(WORLD.cap, n + warpSteps(n, q)); }

export function packCost(id: PackId, level: number): number {
  const p = PACKS.find((x) => x.id === id)!;
  // The tiny subtraction keeps exact products such as 50 x 2^3 from rounding up.
  return Math.ceil(p.base * Math.pow(p.growth, level) - 1e-9);
}
export function appetiteFactor(level: number): number { return 1 + APPETITE_PER_LEVEL * level; }
export function scalesFactor(level: number): number { return 1 + SCALES_PER_LEVEL * level; }
export function gritBonus(losses: number): number { return Math.min(ECONOMY.gritMax, ECONOMY.gritStep * losses); }

export interface CoinInput {
  win: boolean; seconds: number; minSeconds: number;
  /** best size reached / boss size */
  reached: number;
  tierMult: number; monumentStages: number; cakes: number;
  /** what the difficulty adds to a win */
  extra?: number;
}
export interface CoinResult { base: number; bonus: number; tierMult: number; monumentMult: number; cakeMult: number; beforeCakes: number; total: number }
export function monumentMultiplier(stages: number): number { return 1 + MONUMENT.coinBonus * stages; }
export function coinsFor(i: CoinInput): CoinResult {
  const paid = i.win || i.seconds >= i.minSeconds;
  const base = !paid ? 0 : i.win ? ECONOMY.winCoins + (i.extra ?? 0) : ECONOMY.lossCoins;
  const bonus = !paid || i.win ? 0 : clamp(Math.floor(i.reached / ECONOMY.lossBonusStep + 1e-9), 0, ECONOMY.lossBonusMax);
  const monumentMult = monumentMultiplier(i.monumentStages);
  const cakeMult = 1 + clamp(Math.floor(i.cakes), 0, ECONOMY.cakesPerRound);
  const beforeCakes = Math.round((base + bonus) * i.tierMult * monumentMult);
  return { base, bonus, tierMult: i.tierMult, monumentMult, cakeMult, beforeCakes, total: beforeCakes * cakeMult };
}
export function gemsForWin(from: number, to: number): number {
  const block = (n: number): number => Math.floor((n - 1) / ECONOMY.blockSize);
  return ECONOMY.bossGems + (block(to) > block(from) ? ECONOMY.blockGems : 0);
}

export function biomeIndex(world: number): number { return Math.floor((world - 1) / WORLD.worldsPerBiome) % BIOMES.length; }
export function biomeOf(world: number): BiomeDef { return BIOMES[biomeIndex(world)]!; }
/** 0 on the first visit to a biome, then counts up: used to vary light, weather and layout. */
export function biomeVisit(world: number): number { return Math.floor((world - 1) / (WORLD.worldsPerBiome * BIOMES.length)); }
export function bossOf(world: number): BossDef { return BOSSES[(world - 1) % BOSSES.length]!; }
export function modifierOf(world: number): ModifierId {
  if (world <= BOSSES.length) return 'none';
  // 9 modifiers against 6 bosses: step by one every world after the first tour, so all pairs appear.
  const k = world - BOSSES.length - 1;
  return MODIFIERS[(k + Math.floor(k / 18)) % MODIFIERS.length]!.id;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T'];
/** 950, 1.2K, 3.4M, 200B */
export function shortNumber(v: number): string {
  if (v < 999.5) return String(Math.round(v));
  let i = 0;
  while (v >= 999.5 && i < SUFFIX.length - 1) { v /= 1000; i++; }
  const s = v < 9.95 ? v.toFixed(1) : String(Math.round(v));
  return (s.endsWith('.0') ? s.slice(0, -2) : s) + SUFFIX[i];
}
