import type { MusicMood, SfxId } from './types.ts';

/**
 * Final balance in decibels, found by measuring (tools/audio/calibrate.ts prints these tables), not by ear.
 * Recipes describe how something sounds; this file alone decides how loud it is.
 */
const SFX_DB: Record<SfxId, number> = {
  tap: -5, back: -7, countTick: -4, open: -5, deny: -12, coin: -6, coilDrain: -8, puff: -8.5,
  eat: -6, cluster: -7, bump: -7, near: -3, dashStart: -2.5, vent: -3, gem: -3, cake: -8.5, equip: -6, buy: -6.5, spawn: -9,
  countdown: -7, geyser: -8, hazardFire: -6, hazardShard: -6.5, shield: -7.5, crownLost: -8, riddle: -10, riddleWrong: -10,
  bossOpen: -9, goldenSpawn: -6,
  golden: -5, bite: -2, bitten: -3.5, clash: -4.5, coilCharge: -5.5, coilBreak: -7, riddleRight: -6.5, countDone: -6.5, go: -7,
  unlock: -6, monument: -8, bossWarn: -6.5, bossAttack: -7, bossStun: -9, devoured: -15, hazardThunder: -8.5, hazardSlam: -10,
  devour: -11.5, crown: -6, coilClose: -7.5, cakeSmash: -7, warp: -8.5, bossBite: -5, bossCrack: -3, bossHit: -7.5, bossReady: -5.5,
  bossRoar: -4.5, bossRage: -5.5, bossDevour: -8.5,
};
/** added to the boss effects, one number per boss */
const BOSS_DB: readonly number[] = [0, -1.5, -1.5, 0, -1, -1.5];
/** one number per biome */
const MUSIC_DB: Record<Exclude<MusicMood, 'none'>, readonly number[]> = {
  home: [-5, -4.5, -4.5, -5, -5, -4],
  calm: [-5.5, -6, -5.5, -6, -6, -6.5],
  hunted: [-7, -7.5, -6.5, -7, -7.5, -8],
  king: [-8.5, -8.5, -8, -8.5, -9, -9.5],
  gate: [-17, -17.5, -17.5, -17.5, -16.5, -16.5],
  boss: [-9.5, -9.5, -8.5, -9, -10, -10],
  rage: [-11.5, -11.5, -11, -11.5, -12.5, -12],
  victory: [-5.5, -5.5, -5.5, -5.5, -5.5, -5.5],
  defeat: [-9, -8.5, -8.5, -9, -8.5, -8.5],
};

const lin = (db: number): number => 10 ** (db / 20);

/** `voice` is the boss index, or -1 for sounds that have nothing to do with a boss */
export function sfxTrim(id: SfxId, voice: number): number {
  return lin(SFX_DB[id] + (voice >= 0 ? (BOSS_DB[voice] ?? 0) : 0));
}

export function musicTrim(biome: number, mood: Exclude<MusicMood, 'none'>): number {
  return lin(MUSIC_DB[mood][biome] ?? 0);
}
