export type MusicMood = 'home' | 'calm' | 'hunted' | 'king' | 'gate' | 'boss' | 'rage' | 'victory' | 'defeat' | 'none';

export const SFX_IDS = [
  'eat', 'golden', 'goldenSpawn', 'cluster', 'devour', 'devoured', 'bite', 'bitten', 'bump', 'clash', 'near', 'dashStart',
  'crown', 'crownLost', 'coilCharge', 'coilClose', 'coilDrain', 'coilBreak', 'shield', 'puff', 'geyser', 'vent',
  'riddle', 'riddleRight', 'riddleWrong', 'cake', 'cakeSmash',
  'bossRoar', 'bossWarn', 'bossAttack', 'bossOpen', 'bossBite', 'bossCrack', 'bossHit', 'bossRage', 'bossStun', 'bossReady', 'bossDevour',
  'hazardThunder', 'hazardShard', 'hazardSlam', 'hazardFire',
  'gem', 'coin', 'countTick', 'countDone', 'countdown', 'go', 'tap', 'back', 'open', 'buy', 'deny', 'equip', 'unlock',
  'warp', 'monument', 'spawn',
] as const;

export type SfxId = (typeof SFX_IDS)[number];

export interface SfxOptions {
  volume?: number;
  /** -1 left .. 1 right */
  pan?: number;
  /** combo count for 'eat' (also 'coin', 'countTick', 'gem'): pitch climbs a musical scale */
  step?: number;
  /** 0..1 how big the snake is: bigger = deeper and heavier */
  size?: number;
  /** boss index 0-5 for boss sounds, each boss has its own voice */
  voice?: number;
}

export type Random = () => number;
