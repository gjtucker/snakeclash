/** Every tunable number in the game. Sizes are in World 1 units unless a comment says otherwise. */
export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;

export const WORLD = {
  cap: 1_000_000_000,
  bossBase: 1200,
  bossPerWorld: 200,
  /** arenaScale(N) = (bossSize(N) / bossBase) ^ exponent */
  arenaExponent: 0.84,
  /** How much of the boss's extra growth ordinary bots keep up with. 0 = none, 1 = all. */
  botPowerExponent: 0.1,
  /** food is worth neededPower(N) ^ -thinFood of its plain value: 52% less at the last world, nothing at the first */
  thinFood: 0.245,
  worldsPerBiome: 5,
  warpFactor: 2,
  warpMaxPerWorld: 2,
} as const;

export const SNAKE = {
  startSize: 100,
  minSize: 20,
  /** radius = radiusBase + radiusLog * log10(1 + size / logRef) */
  radiusBase: 0.24,
  radiusLog: 0.66,
  lengthBase: 2,
  lengthLog: 24,
  logRef: 40,
  maxLength: 74,
  speed: 9,
  dashFactor: 1.8,
  dashBurnPerSecond: 0.01,
  dashMinSize: 60,
  turnSmall: 4.3,
  turnBig: 3.0,
  /** size at which turnBig is reached */
  turnBigSize: 6000,
  pickup: 0.95,
  magnetPerLevel: 0.28,
  foodPullSpeed: 24,
  lengthGrowRate: 9,
} as const;

export const CONTACT = {
  devourRatio: 1.05,
  devourGain: 0.6,
  bounceLoss: 0.03,
  bumpLoss: 0.05,
  bumpProtect: 1.3,
  biteProtect: 0.8,
  /** the tail holds this share of a snake's size, so a bite near the neck hurts but is not the end */
  tailShare: 0.6,
  /** share of a severed tail that becomes food */
  severedFood: 0.35,
  knockSpeed: 13,
  spawnProtect: 3,
  /** safe seconds at the start of a round, counted from "go" */
  startProtect: 5,
} as const;

export const COIL = {
  windingToClose: 3.7,
  windingToShow: 1.7,
  /** Crown Arena asks for a fuller loop: the server decides when it closes, and on a slow line every coil is a jolt on somebody's screen */
  windingToCloseArena: 4.3, windingToShowArena: 2.1,
  /** solo: a bot that somebody circles hesitates and slows to this, or nobody could get around a bigger snake, which swims as fast as they do */
  snareFrom: 0.05, snareSpeed: 0.45,
  reach: 8.5,
  minLength: 11,
  chargeSeconds: 1,
  drainPerSecond: 0.1,
  maxSeconds: 5,
  thinHalfAngle: 0.75,
  dashBreakSeconds: 1.6,
  cooldown: 2.5,
  releaseProtect: 1.1,
  gap: 0.35,
} as const;

export const CROWN = {
  takeRatio: 1.02,
  /** in solo rounds food comes to the King from this much further away */
  pull: 0.9,
  /** in solo rounds a bot grows this much slower while it is King, so the crown keeps moving */
  botKing: 0.4,
  /** Crown Arena: growth is normal at this many times the room's middle size, slower above it, faster below it */
  par: 1.7, slowest: 0.08, fastest: 2.2,
  /** Crown Arena: the King drops this share of its size per second once it is `heavyFrom` times the middle size, as food for everybody */
  leak: 0.012, heavyFrom: 1.8,
  /** Crown Arena: people and bots come back at this share of the middle size, never below the starting size */
  comeback: 0.8,
} as const;

export const FOOD = {
  max: 900,
  pellets: 430,
  pelletValue: 1.15,
  clusters: 7,
  clusterCount: 9,
  clusterValue: 4.06,
  goldenValue: 70,
  goldenTimes: [28, 62],
  remainsMax: 26,
  comboWindow: 1.1,
  comboStep: 0.0125,
  comboMaxBonus: 0.25,
} as const;

export const ARENA = {
  radius: 60,
  bossRadius: 33,
  countdown: 1.6,
  seconds: 90,
  gateSeconds: 5,
  bots: 23,
  botRespawnSeconds: 4,
  crownSeconds: 180,
  crownRoom: 20,
  crownPeople: 12,
  crownRespawn: 3,
  minPaySeconds: 15,
} as const;

export const BOT = {
  /** ordinary bots grow slower than a player from the same food, so a round has room at the top */
  growth: 0.3,
  /** a person bitten below the starting size grows this much faster until back at it */
  regrow: 3,
  /** this many bots keep up with the boss's extra growth, so high worlds still have someone to fear */
  rivals: 2, rivalExponent: 0.85,
  /** solo: while a person is King, a rival grows faster the further it is behind: this times the size ratio to the power 1.5, at most chaseMax */
  chase: 3, chaseMax: 10,
  /** scales how readily bots chase smaller snakes */
  greed: 0.35,
  /** share of each brain: grazer, hunter, coward, crown chaser; the rest are coilers */
  mix: [0.36, 0.14, 0.16, 0.14],
  /** bots do not hunt a person this early in a solo round (seconds) */
  truce: 11,
  /** respawn size grows with time: startSize x (respawnBase + minutes x respawnGrow x random) */
  /** nobody starts closer to the player than this; bigger snakes start out of sight */
  startGap: 19, startGapBig: 34,
  respawnBase: 0.6,
  respawnGrow: 1,
} as const;

export const BOSS = {
  /** how far from the player the boss breaks through the ground */
  entranceGap: 21,
  /** what brushing against a thorned boss costs: a prick, not a blow */
  thornShare: 0.02,
  /** armored bosses rest longer, since every spot needs two bites; mirrored ones warn longer, since there is twice as much to read */
  armoredRest: 1.6, mirroredWarn: 1.22,
  loseShare: 0.2,
  enrageAt: 0.4,
  hitProtect: 1.25,
  weakPoints: 3,
  recoverSeconds: 2.2,
  /** a dodged attack leaves the boss open for this much longer */
  cleanSeconds: 3.4,
  /** ... and every spot bitten in that opening glows once more after this long */
  againSeconds: 1,
  warnSeconds: 1.05,
  enragedWarnSeconds: 0.9,
  roamSeconds: 0.6,
  stunSeconds: 3.6,
  coilStunShare: 0.05,
  coilCooldown: 22,
} as const;

export const ECONOMY = {
  lossCoins: 1,
  lossBonusStep: 0.2,
  lossBonusMax: 4,
  winCoins: 10,
  bossGems: 1,
  blockGems: 5,
  blockSize: 10,
  cakeMax: 99,
  cakesPerRound: 3,
  gritStep: 0.05,
  gritMax: 0.3,
  rematchGems: 3,
  /** cakes one solo round can give: the first golden fruit you eat holds it */
  roundCakes: 1,
} as const;

export type PackId = 'appetite' | 'scales' | 'magnet' | 'wind';
export interface PackDef { id: PackId; name: string; line: string; max: number; base: number; growth: number }
export const PACKS: readonly PackDef[] = [
  { id: 'appetite', name: 'Appetite', line: 'More growth from all food', max: 200, base: 8, growth: 1.06 },
  { id: 'scales', name: 'Thick Scales', line: 'More from every size gain', max: 100, base: 12, growth: 1.0812 },
  { id: 'magnet', name: 'Magnet', line: 'Food jumps to you from further away', max: 10, base: 50, growth: 2 },
  { id: 'wind', name: 'Second Wind', line: 'Dashing burns less size', max: 10, base: 50, growth: 2 },
];
export const APPETITE_PER_LEVEL = 0.05;
export const SCALES_PER_LEVEL = 0.01;
/** Dash burn is multiplied by 1 - windPerLevel * level */
export const WIND_PER_LEVEL = 0.07;

export type BoosterId = 'head' | 'shield' | 'frenzy' | 'lure';
export interface BoosterDef { id: BoosterId; name: string; line: string }
export const BOOSTERS: readonly BoosterDef[] = [
  { id: 'head', name: 'Head Start', line: 'Begin 50% bigger' },
  { id: 'shield', name: 'Shield', line: 'Survive being devoured once, losing 30%' },
  { id: 'frenzy', name: 'Frenzy', line: 'Double growth for the first 15 seconds' },
  { id: 'lure', name: 'Lure', line: 'Food drifts to you for the first 30 seconds' },
];
export const BOOSTER = {
  headStart: 1.5, shieldLoss: 0.3, frenzyFactor: 2, frenzySeconds: 15, lureSeconds: 30, lureRange: 15, lureSpeed: 5, slots: 3,
} as const;
export const BOOSTER_PACKS = [
  { count: 1, gems: 12, cakes: 0 },
  { count: 10, gems: 100, cakes: 0 },
  { count: 20, gems: 200, cakes: 3 },
] as const;

export const MONUMENT = { prices: [10, 25, 50], coinBonus: 0.03 } as const;

export interface DailyReward { coins: number; gems: number; cakes: number; boosters: number }
/** coins are multiplied by the player's tier multiplier */
export const DAILY: readonly DailyReward[] = [
  { coins: 10, gems: 0, cakes: 0, boosters: 0 },
  { coins: 0, gems: 0, cakes: 0, boosters: 1 },
  { coins: 0, gems: 5, cakes: 0, boosters: 0 },
  { coins: 20, gems: 0, cakes: 1, boosters: 0 },
  { coins: 0, gems: 0, cakes: 0, boosters: 2 },
  { coins: 0, gems: 5, cakes: 0, boosters: 0 },
  { coins: 0, gems: 10, cakes: 3, boosters: 0 },
];

/**
 * Gifts for brushing teeth in BrushQuest, opened in this order, round and round. Coins are multiplied like daily coins.
 * `level` raises the cheapest upgrade by one; BrushQuest hands out two gifts a day at most.
 */
export interface BrushGift extends DailyReward { level: number }
export const BRUSH_GIFTS: readonly BrushGift[] = [
  { coins: 20, gems: 0, cakes: 0, boosters: 0, level: 0 },
  { coins: 0, gems: 0, cakes: 1, boosters: 2, level: 0 },
  { coins: 0, gems: 5, cakes: 0, boosters: 0, level: 0 },
  { coins: 0, gems: 0, cakes: 0, boosters: 0, level: 1 },
];

export type TierId = 'starter' | 'easy' | 'rare' | 'epic' | 'legendary' | 'impossible';
export interface TierDef { id: TierId; name: string; min: number; max: number; mult: number; count: number }
export const TIERS: readonly TierDef[] = [
  { id: 'starter', name: 'Starter', min: 0, max: 0, mult: 1, count: 3 },
  { id: 'easy', name: 'Easy', min: 2, max: 4, mult: 2, count: 12 },
  { id: 'rare', name: 'Rare', min: 5, max: 16, mult: 3, count: 14 },
  { id: 'epic', name: 'Epic', min: 40, max: 180, mult: 6, count: 14 },
  { id: 'legendary', name: 'Legendary', min: 181, max: 370, mult: 12, count: 10 },
  { id: 'impossible', name: 'Impossible', min: 371, max: 600, mult: 30, count: 10 },
];
export const VIP = { silhouettes: 20, patterns: 25, palettes: 40, count: 20000, priceMin: 371, priceSpan: 230 } as const;

export type DifficultyId = 'relaxed' | 'normal' | 'hard';
/**
 * speed: of the whole round. gentle: bots of the lowest skill. growth: of the player. bossWarn: warning time before attacks.
 * bossRest: how long the boss stays open after one. hitShare: size lost per hit.
 * biteShare: of your size, what a bite takes off the boss. bossSeconds: time for the fight. winCoins: on top of the usual win.
 */
export interface DifficultyDef { id: DifficultyId; name: string; line: string; speed: number; gentle: boolean; growth: number; bossWarn: number; bossRest: number; hitShare: number; biteShare: number; bossSeconds: number; winCoins: number }
export const DIFFICULTY: Record<DifficultyId, DifficultyDef> = {
  relaxed: { id: 'relaxed', name: 'Relaxed', line: 'Slower, with gentle snakes and bosses', speed: 0.82, gentle: true, growth: 1.38, bossWarn: 1.6, bossRest: 1.3, hitShare: 0.02, biteShare: 0.13, bossSeconds: 90, winCoins: 0 },
  normal: { id: 'normal', name: 'Normal', line: 'A fair fight', speed: 1, gentle: false, growth: 1, bossWarn: 1.15, bossRest: 1, hitShare: 0.06, biteShare: 0.1, bossSeconds: 60, winCoins: 0 },
  hard: { id: 'hard', name: 'Hard', line: 'Bosses hit harder and warn later. A win pays 5 more coins', speed: 1, gentle: false, growth: 1, bossWarn: 1, bossRest: 1, hitShare: 0.08, biteShare: 0.1, bossSeconds: 60, winCoins: 5 },
};
/** Skill of the gentle snakes in Relaxed and in the very first round. */
export const GENTLE_SKILL = 0.35;

/** When a solo round pauses by itself. gapSeconds: the page stood still this long. idleSeconds: a touch player has not touched the screen for this long.
 * keepSeconds: how often a running round is stored, in case the device closes the page. */
export const AWAY = { gapSeconds: 3, idleSeconds: 8, keepSeconds: 5 } as const;
