import type { MusicMood, SfxId } from '../../apps/client/src/audio/types.ts';

export const BIOMES = ['clover', 'dunes', 'floe', 'hollow', 'tidepool', 'ember'] as const;

/** Effects of equal importance should be equally loud. */
export const GROUPS: Record<string, readonly SfxId[]> = {
  small: ['tap', 'back', 'countTick', 'open', 'deny', 'coin', 'coilDrain', 'puff'],
  play: [
    'eat', 'cluster', 'bump', 'near', 'dashStart', 'vent', 'gem', 'cake', 'equip', 'buy', 'spawn', 'countdown', 'geyser',
    'hazardFire', 'hazardShard', 'shield', 'crownLost', 'riddle', 'riddleWrong', 'bossOpen', 'goldenSpawn',
  ],
  event: [
    'golden', 'bite', 'bitten', 'clash', 'coilCharge', 'coilBreak', 'riddleRight', 'countDone', 'go', 'unlock', 'monument',
    'bossWarn', 'bossAttack', 'bossStun', 'devoured', 'hazardThunder', 'hazardSlam',
  ],
  big: ['devour', 'crown', 'coilClose', 'cakeSmash', 'warp', 'bossBite', 'bossCrack', 'bossHit', 'bossReady'],
  huge: ['bossRoar', 'bossRage', 'bossDevour'],
};

/** LUFS of the loudest 200 ms */
export const EFFECT_TARGETS: Record<string, number> = { small: -26, play: -21.5, event: -19, big: -16, huge: -13.5 };

/** LUFS, average over the piece */
export const MOOD_TARGETS: Record<Exclude<MusicMood, 'none'>, number> = {
  home: -26, calm: -27, hunted: -26, king: -25.5, gate: -28, boss: -25, rage: -24.5, victory: -26, defeat: -27,
};
