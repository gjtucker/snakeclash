import type { MusicMood, SfxId } from './types.ts';

/**
 * Final balance in decibels, found by measuring (tools/audio/calibrate.ts prints these tables), not by ear.
 * Recipes describe how something sounds; this file alone decides how loud it is.
 */
const SFX_DB: Record<SfxId, number> = {
  tap: -5, back: -7, countTick: -4, open: -5, deny: -12, coin: -6.5, coilDrain: -8, puff: -9,
  eat: -6.5, cluster: -7.5, bump: -13, near: -3, dashStart: -3, vent: -3, gem: -3, cake: -8.5, equip: -6.5, buy: -7, spawn: -10,
  countdown: -7.5, geyser: -8, hazardFire: -2.5, hazardShard: -6, shield: -7.5, crownLost: -8, riddle: -10, riddleWrong: -10.5,
  bossOpen: -9, goldenSpawn: -6,
  golden: -5, bite: -2, bitten: -4, clash: -5, coilCharge: -5.5, coilBreak: -7, riddleRight: -6.5, countDone: -6.5, go: -7,
  unlock: -6, monument: -8.5, bossWarn: -6.5, bossAttack: -12.5, bossStun: -9, devoured: -17.5, hazardThunder: -11.5,
  hazardSlam: -12.5,
  devour: -15, crown: -6, coilClose: -11, cakeSmash: -11, warp: -8.5, bossBite: -10.5, bossCrack: -3, bossHit: -10.5, bossReady: -5.5,
  bossRoar: -9, bossRage: -10, bossDevour: -11,
};
/** added to the boss effects, one number per boss */
const BOSS_DB: readonly number[] = [0, -1, -1, 0, -0.5, -0.5];
/** one number per biome */
const MUSIC_DB: Record<Exclude<MusicMood, 'none'>, readonly number[]> = {
  home: [-5, -5, -5, -5, -5, -4],
  calm: [-5.5, -6, -6, -6, -6, -7],
  hunted: [-7, -8, -6.5, -7, -7.5, -8],
  king: [-8.5, -8.5, -8, -8.5, -9, -9.5],
  gate: [-18, -18, -18, -18, -18.5, -17],
  boss: [-9.5, -9.5, -8.5, -9, -9.5, -10],
  rage: [-11.5, -11.5, -11, -11.5, -12.5, -12],
  victory: [-6, -6, -5.5, -5.5, -5.5, -5.5],
  defeat: [-9.5, -8.5, -9, -9, -9, -9],
};

const lin = (db: number): number => 10 ** (db / 20);

/** `voice` is the boss index, or -1 for sounds that have nothing to do with a boss */
export function sfxTrim(id: SfxId, voice: number): number {
  return lin(SFX_DB[id] + (voice >= 0 ? (BOSS_DB[voice] ?? 0) : 0));
}

export function musicTrim(biome: number, mood: Exclude<MusicMood, 'none'>): number {
  return lin(MUSIC_DB[mood][biome] ?? 0);
}
