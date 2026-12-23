import type { TierId } from './balance.ts';

export type BiomeId = 'clover' | 'dunes' | 'floe' | 'hollow' | 'tidepool' | 'ember';
export type ZoneKind = 'grass' | 'vent' | 'ice' | 'puff' | 'current' | 'geyser';
export interface BiomeDef {
  id: BiomeId; name: string; line: string; zone: ZoneKind; zoneCount: number; zoneRadius: [number, number]; feature: string;
}

export type BossId = 'dunehorn' | 'vitrelle' | 'briar' | 'mainspring' | 'galehusk' | 'cindermaw';
export type ModifierId = 'none' | 'splitting' | 'armored' | 'frost' | 'mirrored' | 'swift' | 'magnetic' | 'thorned' | 'eclipse';
export type AttackId =
  | 'charge' | 'burrow' | 'shards' | 'beam' | 'vines' | 'mortar' | 'gears' | 'pistons' | 'lightning' | 'gust' | 'lava' | 'meteors';
export interface BossDef { id: BossId; name: string; title: string; line: string; attacks: [AttackId, AttackId]; radius: number; length: number; speed: number; /** how long it rests after an attack, relative to the others: evens out attacks that are harder to read */ rest: number }
export interface ModifierDef { id: ModifierId; name: string; line: string }

/** All colors are 0xRRGGBB numbers in sRGB. */
export interface Palette { name: string; a: number; b: number; c: number; glow: number; eye: number }
/** rough/metal 0..1, glow = how strongly the pattern's third color shines, sheen = rim light */
export interface Finish { rough: number; metal: number; glow: number; sheen: number }
export interface SkinDef {
  /** handmade: slug; VIP: 'vip-04217' */
  id: string;
  name: string;
  tier: TierId;
  price: number;
  /** index into SILHOUETTES */
  silhouette: number;
  /** index into PATTERNS */
  pattern: number;
  /** pattern tiling multiplier, 1 = default */
  scale: number;
  palette: Palette;
  finish: Finish;
  trail?: string;
  blade?: string;
  devour?: string;
  entrance?: string;
  pose?: string;
  crown?: string;
  line: string;
  vip?: number;
}
export interface TrailDef { id: string; name: string; line: string; unlock: UnlockRule }
export interface BladeDef { id: string; name: string; line: string; unlock: UnlockRule }
export type UnlockRule =
  | { kind: 'free' }
  | { kind: 'achievement'; id: string }
  | { kind: 'monument'; biome: BiomeId; stage: number }
  | { kind: 'tier'; tier: TierId };

export type RiddleLevel = 1 | 2 | 3;
/** `answers[0]` is always the correct one in the data; the game shuffles. Each answer is an icon id from ANSWER_ICONS. */
export interface RiddleDef { id: string; level: RiddleLevel; text: string; answers: string[] }
/** `svg` is the inside of a 48x48 viewBox drawing, flat colors, no text elements. */
export interface AnswerIcon { id: string; word: string; svg: string }

export interface AchievementDef { id: string; name: string; line: string; group: 'skill' | 'explore' | 'silly'; stat: string; goal: number }
