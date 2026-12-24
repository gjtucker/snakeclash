import {
  ARENA, BIOMES, BOOSTER, BOT, BOSS, BOSSES, COIL, CONTACT, CROWN, DT, FOOD, RELAXED, RIDDLE, SNAKE, WORLD,
  type BiomeDef, type BossDef, type BossId, type ModifierId,
} from '@snake/content';
import { PI, Rng, TAU, clamp, datan2, dcos, dsin, wrap } from './dmath.ts';
import { EventList } from './events.ts';
import { Food, FoodKind } from './food.ts';
import { arenaScale, biomeIndex, bossOf, bossRelative, botPower, clampWorld, modifierOf, neededPower } from './formulas.ts';
import { Grid } from './grid.ts';
import { Snake, moveHead, plainMods, type BrainKind, type Mods, type MoveEnv, type Vec } from './snake.ts';
import { BossBrain, HazardPool } from './boss.ts';
import { think } from './ai.ts';
import type { Zone } from './zones.ts';

export type Mode = 'solo' | 'crown';
export type Phase = 'countdown' | 'arena' | 'gate' | 'boss' | 'over';
export interface PlayerInput { angle: number; dash: boolean }
export interface PlayerSetup {
  name: string; skin: string; mods?: Partial<Mods>;
  headStart?: boolean; frenzy?: boolean; lure?: boolean;
  /** 0..1: let the built-in pilot play this seat */
  pilot?: number;
}
export interface RoundConfig {
  seed: number; world: number; mode: Mode; players: PlayerSetup[];
  bots?: number; botNames?: readonly string[]; botSkins?: readonly string[];
  biome?: number; boss?: BossId; modifier?: ModifierId;
  /** answers are numbered 0..choices-1 */
  riddle?: { choices: number; correct: number } | null;
  relaxed?: boolean;
  /** first ever round: fewer, gentler snakes and staged situations */
  intro?: boolean;
  /** skip the arena and fight at this relative size (rematch, tests) */
  bossAt?: number;
  arenaSeconds?: number;
}
export type EndReason = 'won' | 'devoured' | 'beaten' | 'timeout' | 'finish';
export type RiddleResult = 'none' | 'right' | 'wrong' | 'ignored';
export interface Outcome {
  win: boolean; reason: EndReason; by: number;
  /** size at the gate / boss size; 0 if the boss was never met */
  q: number; gateSize: number; bossStart: number; bossLeft: number;
  peak: number; arenaSeconds: number; seconds: number; crownSeconds: number;
  kills: number; coils: number; riddle: RiddleResult; goldens: number; bites: number; hits: number;
}

const MAX_SEG = 4096;
const tmp: Vec = { x: 0, y: 0 };
export const WAVE_SLOTS = 4;
export const MINION_SLOTS = 4;

export class Round {
  readonly cfg: RoundConfig;
  readonly rng: Rng;
  readonly events = new EventList();
  readonly snakes: Snake[] = [];
  /** counts respawns per slot so viewers can tell a new snake from the old one */
  readonly gen: number[] = [];
  readonly food: Food;
  readonly zones: Zone[] = [];
  readonly hazards = new HazardPool();
  readonly biome: BiomeDef; readonly biomeIndex: number;
  readonly bossDef: BossDef; readonly modifier: ModifierId;
  readonly world: number; readonly scale: number; readonly bossRel: number;
  readonly speed: number;
  boss: BossBrain | null = null;

  phase: Phase = 'countdown';
  tick = 0;
  /** seconds in the current phase */
  clock = 0;
  /** seconds of real play so far (without the countdown) */
  played = 0;
  edge: number = ARENA.radius;
  kingId = -1;
  outcome: Outcome | null = null;
  gateSize = 0;
  arenaSeconds: number;

  riddleAt = -1;
  riddleState: 'idle' | 'reading' | 'wave' | 'hostile' | 'done' = 'idle';
  riddleClock = 0;
  riddleResult: RiddleResult = 'none';
  goldens = 0;
  bites = 0; hits = 0;
  /** cakes earned this round, per player */
  readonly cakes: number[] = [];

  readonly bodyGrid: Grid;
  readonly segSnake = new Int16Array(MAX_SEG);
  readonly segDist = new Float32Array(MAX_SEG);
  segN = 0;

  readonly waveBase: number; readonly minionBase: number; readonly bossSlot: number;
  private goldenNext = 0;
  private clusterTimer = 0;
  private introStep = 0;
  private readonly botGrowth: number;
  /** food is a little leaner in high worlds */
  private readonly thin: number;
  private readonly env: MoveEnv = { speed: 1, turn: 1, driftX: 0, driftY: 0, edge: ARENA.radius };

  constructor(cfg: RoundConfig) {
    this.cfg = cfg;
    this.rng = new Rng(cfg.seed);
    this.world = clampWorld(cfg.world);
    this.scale = arenaScale(this.world);
    this.bossRel = bossRelative(this.world);
    this.biomeIndex = cfg.biome ?? biomeIndex(this.world);
    this.biome = BIOMES[this.biomeIndex]!;
    this.bossDef = cfg.boss ? BOSSES.find((b) => b.id === cfg.boss)! : bossOf(this.world);
    this.modifier = cfg.modifier ?? modifierOf(this.world);
    this.speed = cfg.relaxed ? RELAXED.speed : 1;
    this.arenaSeconds = cfg.arenaSeconds ?? (cfg.mode === 'crown' ? ARENA.crownSeconds : ARENA.seconds);
    this.food = new Food(ARENA.radius + 4);
    this.bodyGrid = new Grid(ARENA.radius + 4, 4, MAX_SEG);
    this.botGrowth = botPower(this.world); this.thin = Math.pow(neededPower(this.world), -WORLD.thinFood);

    const bots = cfg.bots ?? (cfg.mode === 'crown' ? Math.max(0, ARENA.crownRoom - cfg.players.length) : cfg.intro ? 11 : ARENA.bots);
    const total = cfg.players.length + bots;
    for (let i = 0; i < total; i++) this.addSlot(i < cfg.players.length ? 'player' : 'bot');
    this.waveBase = this.snakes.length;
    for (let i = 0; i < WAVE_SLOTS; i++) this.addSlot('wave');
    this.minionBase = this.snakes.length;
    for (let i = 0; i < MINION_SLOTS; i++) this.addSlot('minion');
    this.bossSlot = this.snakes.length;
    this.addSlot('boss');

    const spin = this.rng.range(0, TAU);
    for (let i = 0; i < total; i++) {
      const s = this.snakes[i]!;
      const a = spin + (TAU * i) / Math.max(1, total);
      const r = cfg.mode === 'crown' ? ARENA.radius * (i % 2 ? 0.8 : 0.5) : i === 0 ? ARENA.radius * 0.45 : ARENA.radius * this.rng.range(0.3, 0.92);
      if (i < cfg.players.length) { this.spawnPlayer(s, a, r); continue; }
      this.spawnBot(s, a, r, true);
      // Nobody starts in the player's lap.
      const p = this.snakes[0]!;
      for (let t = 0; t < 30 && cfg.mode === 'solo' && (s.x - p.x) ** 2 + (s.y - p.y) ** 2 < (s.size > p.size ? BOT.startGapBig : BOT.startGap) ** 2; t++) {
        const b = this.rng.range(0, TAU), q = ARENA.radius * this.rng.range(0.3, 0.92);
        s.place(dcos(b) * q, dsin(b) * q, wrap(b + PI));
      }
    }
    this.makeZones();
    if (cfg.bossAt === undefined) {
      // Two small neighbours in plain sight: somebody to look at during the countdown, and a first bite to go for.
      const p = this.snakes[0]!;
      for (let i = 0; i < 2 && cfg.mode === 'solo' && total > BOT.rivals + 3; i++) {
        const s = this.snakes[1 + BOT.rivals + i]!, a = p.heading + (i ? -1 : 1) * this.rng.range(0.3, 0.65), d = 9 + i * 4;
        s.setSize(p.size * this.rng.range(0.5, 0.72), true); s.startSize = s.peak = s.size; s.brain = 'grazer'; s.place(p.x + dcos(a) * d, p.y + dsin(a) * d, wrap(p.heading + (i ? 1.2 : -1.2)));
      }
      for (let i = 0; i < FOOD.pellets; i++) this.scatterPellet();
      for (let i = 0; i < FOOD.clusters; i++) this.spawnCluster();
      if (cfg.intro) this.introTrail();
    } else {
      for (let i = cfg.players.length; i < total; i++) this.snakes[i]!.alive = false;
      const p = this.snakes[0]!;
      p.setSize(cfg.bossAt, true); p.startSize = p.peak = cfg.bossAt; p.place(-14, 0, 0);
      this.gateSize = cfg.bossAt; this.edge = ARENA.bossRadius; this.setPhase('gate');
      this.clock = ARENA.gateSeconds - 2.2;
    }
    if (cfg.riddle && cfg.mode === 'solo') this.riddleAt = this.rng.range(RIDDLE.windowStart, RIDDLE.windowEnd);
    this.food.rebuild();
    this.rebuildBodies();
    this.updateCrown();
  }

  private addSlot(kind: Snake['kind']): void {
    const s = new Snake();
    s.id = this.snakes.length; s.kind = kind; s.alive = false;
    this.snakes.push(s); this.gen.push(0);
  }

  // ---------------------------------------------------------------- spawning

  private spawnPlayer(s: Snake, angle: number, r: number): void {
    const i = s.id, p = this.cfg.players[i]!;
    s.player = i; s.name = p.name; s.skin = p.skin; s.alive = true; s.presence = 1;
    s.mods = { ...plainMods(), ...p.mods };
    if (p.frenzy) s.mods.frenzyUntil = BOOSTER.frenzySeconds;
    if (p.lure) s.mods.lureUntil = BOOSTER.lureSeconds;
    if (p.pilot !== undefined) { s.brain = 'pilot'; s.skill = p.pilot; }
    const size = this.cfg.mode === 'crown' ? this.comeback() : SNAKE.startSize * (p.headStart ? BOOSTER.headStart : 1);
    s.setSize(size, true); s.startSize = size; s.peak = size;
    s.place(dcos(angle) * r, dsin(angle) * r, wrap(angle + PI));
    s.spawnProtect = CONTACT.startProtect; s.combo = 0; s.coilTarget = s.coiledBy = -1; s.dashLatch = false;
    if (this.cakes[i] === undefined) this.cakes[i] = 0;
  }

  private spawnBot(s: Snake, angle: number, r: number, first: boolean): void {
    const rng = this.rng, c = this.cfg;
    this.gen[s.id]!++;
    s.kind = 'bot'; s.player = -1; s.alive = true; s.leaving = false; s.presence = first ? 1 : 0;
    s.name = c.botNames?.length ? c.botNames[(s.id * 7 + this.gen[s.id]! * 13 + (c.seed % 97)) % c.botNames.length]! : 'Bot ' + s.id;
    s.skin = c.botSkins?.length ? rng.pick(c.botSkins) : '';
    // Nobody but you wears your skin.
    for (let t = 0; t < 8 && c.players.some((q) => q.skin === s.skin); t++) s.skin = c.botSkins?.length ? rng.pick(c.botSkins) : 'none';
    const roll = rng.next();
    s.brain = c.intro ? 'grazer' : this.pickBrain(roll);
    s.skill = c.relaxed || c.intro ? RELAXED.botSkill * rng.range(0.5, 1.2) : clamp(rng.range(0.25, 0.8) + Math.min(0.15, this.world * 0.004), 0, 0.95);
    let size: number;
    if (c.mode === 'crown') size = this.comeback();
    else if (first) size = SNAKE.startSize * (c.intro ? rng.range(0.55, 1.45) : 0.55 + 1.7 * rng.next() * rng.next() + rng.range(0, 0.3));
    else size = SNAKE.startSize * (BOT.respawnBase + (this.played / 60) * BOT.respawnGrow * rng.range(0.2, 1.6) * (c.intro ? 0.35 : 1));
    const rival = s.id - c.players.length < BOT.rivals;
    s.mods = plainMods(); s.mods.all = c.mode === 'crown' ? 1 : (rival ? Math.pow(neededPower(this.world), BOT.rivalExponent) : this.botGrowth) * BOT.growth;
    s.speedMul = 1; s.turnMul = 1;
    s.setSize(size, true); s.startSize = s.peak = size; s.puff = 0; s.kills = 0; s.crownTime = c.mode === 'crown' ? s.crownTime : 0;
    s.place(dcos(angle) * r, dsin(angle) * r, wrap(angle + PI + rng.range(-1, 1)));
    s.spawnProtect = CONTACT.spawnProtect; s.combo = 0; s.coilTarget = s.coiledBy = -1; s.thinkAt = (this.tick + s.id) % 9;
    s.goalId = -1; s.lapse = 0; s.dashHold = 0;
    if (!first) this.events.add('spawn', s.id, -1, s.x, s.y, size);
  }

  private pickBrain(roll: number): BrainKind {
    const kinds: BrainKind[] = ['grazer', 'hunter', 'coward', 'crown'];
    for (let i = 0; i < 4; i++) { roll -= BOT.mix[i]!; if (roll < 0) return kinds[i]!; }
    return 'coiler';
  }

  private quietSpot(minGap: number): void {
    // Best of a few tries: far from every player's head.
    let best = -1;
    for (let k = 0; k < 6; k++) {
      const a = this.rng.range(0, TAU), r = this.edge * 0.95 * Math.sqrt(this.rng.next());
      const x = dcos(a) * r, y = dsin(a) * r;
      let near = 1e9;
      for (let i = 0; i < this.cfg.players.length; i++) {
        const p = this.snakes[i]!; if (!p.alive) continue;
        near = Math.min(near, Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y)));
      }
      if (near > best) { best = near; tmp.x = x; tmp.y = y; }
      if (near > minGap) return;
    }
  }

  private scatterPellet(): void {
    const a = this.rng.range(0, TAU), r = (this.edge - 1.5) * Math.sqrt(this.rng.next());
    this.food.add(dcos(a) * r, dsin(a) * r, FOOD.pelletValue * this.thin, FoodKind.pellet, this.rng.int(256));
  }

  private spawnCluster(): void {
    // Rich food sits where trouble is: the middle of the map, or right beside the King.
    const rng = this.rng, king = this.kingId >= 0 ? this.snakes[this.kingId]! : null;
    const a = rng.range(0, TAU);
    let x: number, y: number;
    if (king && rng.chance(0.4)) { x = king.x + dcos(a) * 9; y = king.y + dsin(a) * 9; }
    else { const r = this.edge * (rng.chance(0.6) ? rng.range(0, 0.35) : rng.range(0.5, 0.9)); x = dcos(a) * r; y = dsin(a) * r; }
    const d = Math.sqrt(x * x + y * y), lim = this.edge - 4;
    if (d > lim) { x *= lim / d; y *= lim / d; }
    const tint = rng.int(256);
    for (let i = 0; i < FOOD.clusterCount; i++) {
      const b = i * 2.399963, q = 0.75 * Math.sqrt(i);
      this.food.add(x + dcos(b) * q, y + dsin(b) * q, FOOD.clusterValue * this.thin, FoodKind.cluster, tint);
    }
  }

  /** Splits `total` size into food laid along part of a snake's body. */
  spill(s: Snake, from: number, to: number, total: number, tint: number): void {
    const n = clamp(Math.ceil(total / 7), 3, FOOD.remainsMax);
    const each = total / n;
    for (let i = 0; i < n; i++) {
      s.at(from + ((to - from) * (i + 0.5)) / n, tmp);
      const a = this.rng.range(0, TAU), q = this.rng.range(0, 1.2);
      this.food.add(tmp.x + dcos(a) * q, tmp.y + dsin(a) * q, each, FoodKind.remains, tint);
    }
  }
  burstFood(x: number, y: number, n: number, value: number, spread: number, kind: number): void {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n + this.rng.range(-0.3, 0.3), q = spread * this.rng.range(0.55, 1);
      this.food.add(x + dcos(a) * q, y + dsin(a) * q, value, kind, this.rng.int(256));
    }
  }

  private makeZones(): void {
    const b = this.biome, rng = this.rng;
    if (this.cfg.bossAt !== undefined) return;
    for (let i = 0; i < b.zoneCount; i++) {
      const r = rng.range(b.zoneRadius[0], b.zoneRadius[1]);
      let x = 0, y = 0;
      for (let t = 0; t < 14; t++) {
        const a = rng.range(0, TAU), q = (ARENA.radius - r - 3) * Math.sqrt(rng.next());
        x = dcos(a) * q; y = dsin(a) * q;
        if (this.zones.every((z) => (z.x - x) ** 2 + (z.y - y) ** 2 > (z.r + r + 5) ** 2)) break;
      }
      this.zones.push({ kind: b.zone, x, y, r, angle: rng.range(-PI, PI), timer: rng.range(2, 9), life: -1 });
    }
  }

  private introTrail(): void {
    const p = this.snakes[0]!, c = dcos(p.heading), s = dsin(p.heading);
    for (let i = 0; i < 16; i++) {
      const d = 5 + i * 1.7, w = dsin(i * 0.45) * 2.6;
      this.food.add(p.x + c * d - s * w, p.y + s * d + c * w, FOOD.clusterValue, FoodKind.cluster, 40);
    }
    for (let i = 1; i < 12; i++) {
      const b = this.snakes[i]; if (!b || b.kind !== 'bot') continue;
      const dx = b.x - p.x, dy = b.y - p.y;
      if (dx * dx + dy * dy < 22 * 22) b.place(-p.x + dx * 0.5, -p.y + dy * 0.5, b.heading);
    }
  }

  /** First round: a small snake, then a big one, then a dozing giant that invites a coil. */
  private stepIntro(): void {
    const p = this.snakes[0]!, slot = this.cfg.players.length;
    const stage = (i: number, at: number, size: number, brain: BrainKind, name: string, gap: number, speed: number): void => {
      if (this.introStep !== i || this.played < at) return;
      this.introStep++;
      const b = this.snakes[slot + i]!;
      if (b.alive && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < 400) return;
      this.spawnBot(b, 0, 0, false);
      let a = p.heading, x = p.x + dcos(a) * gap, y = p.y + dsin(a) * gap;
      if (x * x + y * y > (this.edge - 8) ** 2) { a = datan2(-p.y, -p.x); x = p.x + dcos(a) * gap; y = p.y + dsin(a) * gap; }
      b.place(x, y, wrap(a + PI * 0.55));
      b.setSize(size, true); b.brain = brain; b.speedMul = speed; b.name = name; b.skill = 0.1; b.spawnProtect = 1;
    };
    stage(0, 9, p.size * 0.5, 'grazer', 'Tiny Pip', 17, 0.7);
    stage(1, 24, p.size * 1.9, 'grazer', 'Big Bertil', 19, 0.8);
    stage(2, 42, p.size * 1.6, 'sleepy', 'Dozy Dot', 18, 0.42);
  }

  // ---------------------------------------------------------------- the step

  step(inputs: readonly (PlayerInput | null | undefined)[]): void {
    this.events.clear();
    this.tick++;
    this.clock += DT;
    if (this.phase === 'arena' || this.phase === 'gate' || this.phase === 'boss') this.played += DT;
    this.stepPhase();

    const n = this.snakes.length;
    for (let i = 0; i < n; i++) {
      const s = this.snakes[i]!;
      if (!s.alive) { this.stepRespawn(s); continue; }
      this.tickTimers(s);
      if (s.brain !== 'none') { if (this.tick >= s.thinkAt) think(this, s); }
      else if (s.player >= 0) {
        const inp = inputs[s.player];
        if (inp) { if (!Number.isNaN(inp.angle)) s.desired = inp.angle; s.wantDash = inp.dash; } else s.wantDash = false;
      }
    }
    if (this.boss) this.boss.step(this);
    for (let i = 0; i < n; i++) { const s = this.snakes[i]!; if (s.alive) this.moveSnake(s); }

    this.rebuildBodies();
    this.stepCoils();
    for (let i = 0; i < n; i++) { const s = this.snakes[i]!; if (s.alive && !s.hidden && !s.leaving && s.kind !== 'boss' && s.presence > 0.6) this.stepContact(s); }
    if (this.phase !== 'over') this.hazards.step(this);
    this.stepFood();
    this.stepZones();
    if (this.phase === 'arena') {
      this.stepSpawns();
      if (this.riddleAt >= 0) this.stepRiddle();
      if (this.cfg.intro) this.stepIntro();
    }
    this.updateCrown();
  }

  private tickTimers(s: Snake): void {
    if (s.spawnProtect > 0 && this.phase !== 'countdown') s.spawnProtect -= DT;
    if (s.bumpProtect > 0) s.bumpProtect -= DT;
    if (s.biteProtect > 0) s.biteProtect -= DT;
    if (s.coilCooldown > 0) s.coilCooldown -= DT;
    if (s.nearCooldown > 0) s.nearCooldown -= DT;
    if (s.stun > 0) s.stun -= DT;
    if (s.snare > 0) s.snare -= DT;
    if (s.hurtFlash > 0) s.hurtFlash -= DT;
    if (s.comboTimer > 0) { s.comboTimer -= DT; if (s.comboTimer <= 0) s.combo = 0; }
    if (s.leaving) { s.presence -= DT / 1.1; if (s.presence <= 0) { s.alive = false; s.presence = 0; s.leaving = false; s.respawn = -1; } }
    else if (s.presence < 1) s.presence = Math.min(1, s.presence + DT / 0.7);
  }

  private stepRespawn(s: Snake): void {
    if (s.respawn <= 0 || this.phase !== 'arena') return;
    s.respawn -= DT;
    if (s.respawn > 0) return;
    this.quietSpot(30);
    const a = datan2(tmp.y, tmp.x), r = Math.sqrt(tmp.x * tmp.x + tmp.y * tmp.y);
    if (s.kind === 'player') { this.gen[s.id]!++; this.spawnPlayer(s, a, r); this.events.add('spawn', s.id, -1, s.x, s.y, s.size); }
    else this.spawnBot(s, a, r, false);
  }

  /** Online: hands a running slot to a person (fresh start in a quiet spot), or with null gives it back to a bot where it is. */
  seat(id: number, p: PlayerSetup | null): void {
    const s = this.snakes[id]!;
    s.crownTime = 0; s.kills = 0; s.coils = 0; s.eaten = 0;
    if (!p) {
      s.kind = 'bot'; s.player = -1; s.name = 'Bot ' + id; s.brain = this.pickBrain(this.rng.next()); s.skill = this.rng.range(0.25, 0.8); s.thinkAt = this.tick;
      return;
    }
    this.releaseCoil(s, 'none');
    if (s.coiledBy >= 0) this.releaseCoil(this.snakes[s.coiledBy]!, 'none');
    this.cfg.players[id] = p;
    s.kind = 'player'; s.brain = 'none'; s.speedMul = 1; s.leaving = false; s.wantDash = s.dashing = false; s.respawn = 0;
    s.stun = s.hurtFlash = s.bumpProtect = s.biteProtect = s.coilCooldown = 0;
    this.gen[id]!++;
    this.quietSpot(30);
    this.spawnPlayer(s, datan2(tmp.y, tmp.x), Math.sqrt(tmp.x * tmp.x + tmp.y * tmp.y));
  }

  private setPhase(p: Phase): void { this.phase = p; this.clock = 0; this.events.add('phase'); }

  private stepPhase(): void {
    switch (this.phase) {
      case 'countdown': if (this.clock >= ARENA.countdown) this.setPhase('arena'); break;
      case 'arena': if (this.clock >= this.arenaSeconds) { if (this.cfg.mode === 'crown') this.finishCrown(); else this.openGate(); } break;
      case 'gate': {
        const t = clamp(this.clock / (ARENA.gateSeconds - 1), 0, 1);
        this.edge = Math.min(this.edge, ARENA.radius + (ARENA.bossRadius - ARENA.radius) * t);
        if (this.clock >= ARENA.gateSeconds) { this.edge = ARENA.bossRadius; this.startBoss(); }
        break;
      }
      case 'boss': {
        const p = this.snakes[0]!;
        if (this.clock >= ARENA.bossSeconds) this.end(false, 'timeout', this.bossSlot);
        else if (p.size < this.gateSize * BOSS.loseShare) { this.killSnake(p, null); this.end(false, 'beaten', this.bossSlot); }
        break;
      }
      case 'over': break;
    }
  }

  private openGate(): void {
    this.gateSize = this.snakes[0]!.size;
    for (let i = this.cfg.players.length; i < this.snakes.length; i++) { const s = this.snakes[i]!; if (s.alive) s.leaving = true; s.respawn = -1; }
    if (this.riddleState === 'reading' || this.riddleState === 'wave') this.riddleResult = 'ignored';
    this.riddleState = 'done';
    for (let i = 0; i < this.food.cap; i++) if (this.food.alive[i] && this.food.pull[i] !== 0) this.food.remove(i);
    this.zones.length = 0;
    for (const s of this.snakes) this.releaseCoil(s, 'coilEnd');
    this.setPhase('gate');
  }

  private startBoss(): void {
    const p = this.snakes[0]!, b = this.snakes[this.bossSlot]!;
    this.gen[b.id]!++;
    b.kind = 'boss'; b.fixedBody = true; b.alive = true; b.presence = 0; b.leaving = false; b.name = this.bossDef.name; b.skin = 'boss-' + this.bossDef.id;
    b.radius = this.bossDef.radius; b.length = b.targetLength = this.bossDef.length;
    b.size = b.startSize = b.peak = this.bossRel;
    // Straight above or below the player, whichever has more room: that way both heads fit on a phone held upright.
    const up = p.y > 0 ? -1 : 1, bx = p.x * 0.7, by = clamp(p.y + up * BOSS.entranceGap, -ARENA.bossRadius * 0.8, ARENA.bossRadius * 0.8);
    b.place(bx, by, wrap(datan2(p.y - by, p.x - bx)));
    this.boss = new BossBrain(this, b);
    this.setPhase('boss');
    this.events.add('bossEnter', b.id, p.id, b.x, b.y, b.size);
  }

  private finishCrown(): void {
    let best = 0;
    for (let i = 1; i < this.waveBase; i++) if (this.snakes[i]!.crownTime > this.snakes[best]!.crownTime) best = i;
    this.end(best === 0, 'finish', best);
  }

  end(win: boolean, reason: EndReason, by: number): void {
    if (this.phase === 'over') return;
    const p = this.snakes[0]!, met = this.gateSize > 0;
    this.outcome = {
      win, reason, by, q: met ? this.gateSize / this.bossRel : 0, gateSize: this.gateSize, bossStart: this.bossRel,
      bossLeft: win ? 0 : this.boss ? this.boss.snake.size : this.bossRel, peak: p.peak,
      arenaSeconds: Math.min(this.played, this.arenaSeconds), seconds: this.played, crownSeconds: p.crownTime,
      kills: p.kills, coils: p.coils, riddle: this.riddleResult, goldens: this.goldens, bites: this.bites, hits: this.hits,
    };
    for (const s of this.snakes) this.releaseCoil(s, 'coilEnd');
    this.hazards.clear();
    this.setPhase('over');
    this.events.add(reason === 'finish' ? 'finish' : win ? 'win' : 'lose', p.id, by, p.x, p.y, p.size);
  }

  // ---------------------------------------------------------------- movement

  private moveSnake(s: Snake): void {
    if (s.kind === 'boss') { s.moved = 0; if (this.boss) this.boss.move(this); return; }
    const e = this.env;
    e.speed = this.speed; e.turn = 1; e.driftX = 0; e.driftY = 0; e.edge = this.edge;
    if (this.phase === 'countdown') e.speed *= 0.7;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i]!, dx = s.x - z.x, dy = s.y - z.y;
      if (dx * dx + dy * dy > z.r * z.r) continue;
      if (z.kind === 'vent') e.speed *= 1.5;
      else if (z.kind === 'ice') { e.turn *= 0.5; e.speed *= 1.06; }
      else if (z.kind === 'current') { e.driftX += dcos(z.angle) * 4.2; e.driftY += dsin(z.angle) * 4.2; }
    }
    if (this.boss && this.phase === 'boss' && s.player >= 0) { e.driftX += this.boss.pullX; e.driftY += this.boss.pullY; }

    const can = s.size >= SNAKE.dashMinSize * (s.startSize < 80 ? 0.4 : 1) && s.coilTarget < 0 && s.coiledBy < 0 && s.stun <= 0;
    const was = s.dashing;
    s.dashing = s.wantDash && can && s.kind !== 'wave';
    if (s.dashing) {
      if (!was) this.events.add('dash', s.id, -1, s.x, s.y, s.size);
      if (this.phase === 'arena' || this.phase === 'boss') {
        const burn = s.size * SNAKE.dashBurnPerSecond * s.mods.burn * DT;
        s.setSize(s.size - burn);
        s.eaten -= burn;
        // Dropped behind as food, about four crumbs a second.
        if (this.phase === 'arena' && (this.tick + s.id) % 8 === 0) { s.at(s.length, tmp); this.food.add(tmp.x, tmp.y, burn * 8, FoodKind.remains, s.id * 37 & 255); }
      }
    }
    if (s.coilTarget >= 0) this.steerCoil(s);
    else s.turnMul = 1;
    if (s.coiledBy >= 0) e.speed *= 0.4;
    moveHead(s, DT, e);
    if (s.coiledBy >= 0) {
      const c = this.snakes[s.coiledBy]!, dx = s.x - c.coilCx, dy = s.y - c.coilCy, d = Math.sqrt(dx * dx + dy * dy), lim = COIL.gap;
      if (d > lim) { s.x = c.coilCx + (dx / d) * lim; s.y = c.coilCy + (dy / d) * lim; }
    }
    const diff = s.targetLength - s.length, g = SNAKE.lengthGrowRate * DT;
    s.length += diff > g ? g : diff < -g * 1.6 ? -g * 1.6 : diff;
  }

  private rebuildBodies(): void {
    const g = this.bodyGrid; g.clear();
    let n = 0;
    for (let i = 0; i < this.snakes.length; i++) {
      const s = this.snakes[i]!;
      if (!s.alive || s.hidden || s.presence < 0.6) continue;
      this.segSnake[n] = i; this.segDist[n] = 0; g.put(n, s.x, s.y); n++;
      const step = Math.max(0.55, s.radius * 0.85);
      for (let d = s.radius * 1.2; d < s.length && n < MAX_SEG; d += step) {
        s.at(d, tmp);
        this.segSnake[n] = i; this.segDist[n] = d; g.put(n, tmp.x, tmp.y); n++;
      }
    }
    this.segN = n;
  }

  // ---------------------------------------------------------------- contact rules

  private meets(a: Snake, b: Snake): boolean {
    if (a.coilTarget === b.id || b.coilTarget === a.id || b.leaving) return false;
    if (a.kind === 'wave' || b.kind === 'wave') return (a.kind === 'player' || b.kind === 'player') && this.phase === 'arena';
    if (b.kind === 'minion' || a.kind === 'minion') return a.kind === 'player' || b.kind === 'player';
    return true;
  }

  private stepContact(h: Snake): void {
    const g = this.bodyGrid, reach = h.radius + 2.8;
    const c0 = g.col(h.x - reach), c1 = g.col(h.x + reach), r0 = g.col(h.y - reach), r1 = g.col(h.y + reach);
    let head = -1, body = -1, bodyDist = 0, bodyOver = 0, bx = 0, by = 0;
    let near = -1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      for (let j = g.first[c + r * g.size]!; j >= 0; j = g.next[j]!) {
        const o = this.segSnake[j]!;
        if (o === h.id) continue;
        const s = this.snakes[o]!, d0 = this.segDist[j]!;
        const dx = h.x - g.gx[j]!, dy = h.y - g.gy[j]!, d2 = dx * dx + dy * dy;
        const rr = h.radius * 0.82 + s.radiusAt(d0) * 0.88;
        if (d2 >= rr * rr) {
          if (d0 === 0 && h.kind === 'player' && s.size > h.size * CONTACT.devourRatio && d2 < (rr + 1.3) * (rr + 1.3) && s.kind === 'bot') near = o;
          continue;
        }
        if (!this.meets(h, s)) continue;
        if (d0 === 0) { head = o; continue; }
        const over = rr - Math.sqrt(d2);
        if (over > bodyOver) { bodyOver = over; body = o; bodyDist = d0; bx = g.gx[j]!; by = g.gy[j]!; }
      }
    }
    if (head >= 0) { this.headToHead(h, this.snakes[head]!); return; }
    if (body >= 0) { this.headToBody(h, this.snakes[body]!, bodyDist, bx, by, bodyOver); return; }
    if (near >= 0 && h.nearCooldown <= 0 && h.spawnProtect <= 0) { h.nearCooldown = 2.5; this.events.add('near', h.id, near, h.x, h.y); }
  }

  private headToHead(a: Snake, b: Snake): void {
    if (b.kind === 'boss') { this.boss?.touch(this, a, 0, b.x, b.y); return; }
    if (this.phase === 'countdown' || this.phase === 'over') return;
    if (this.eatWave(a, b) || this.eatWave(b, a)) return;
    if (a.kind === 'wave') { this.nip(a, b); return; }
    if (b.kind === 'wave') { this.nip(b, a); return; }
    if (a.spawnProtect > 0 || b.spawnProtect > 0) { this.pushApart(a, b); return; }
    const big = a.size >= b.size ? a : b, small = big === a ? b : a;
    if (big.size >= small.size * CONTACT.devourRatio) { this.devour(big, small); return; }
    this.pushApart(a, b);
    if (a.bumpProtect > 0 && b.bumpProtect > 0) return;
    for (const s of [a, b]) {
      this.shrink(s, CONTACT.bounceLoss); s.bumpProtect = CONTACT.bumpProtect * 0.6; s.hurtFlash = 0.4;
    }
    this.events.add('clash', a.id, b.id, (a.x + b.x) / 2, (a.y + b.y) / 2, a.size);
  }

  private pushApart(a: Snake, b: Snake): void {
    let dx = a.x - b.x, dy = a.y - b.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= d; dy /= d;
    this.knock(a, dx, dy, CONTACT.knockSpeed); this.knock(b, -dx, -dy, CONTACT.knockSpeed);
  }
  /** Bounce away along a unit normal and turn the head off the surface. */
  knock(s: Snake, nx: number, ny: number, speed: number): void {
    s.kx = nx * speed; s.ky = ny * speed;
    const c = dcos(s.heading), sn = dsin(s.heading), dot = c * nx + sn * ny;
    if (dot < 0) { s.heading = datan2(sn - 1.7 * dot * ny, c - 1.7 * dot * nx); if (s.brain !== 'none') s.desired = s.heading; }
  }
  shrink(s: Snake, share: number): void { s.setSize(Math.max(SNAKE.minSize, s.size * (1 - share))); }

  private headToBody(h: Snake, b: Snake, dist: number, bx: number, by: number, over: number): void {
    if (b.kind === 'boss') { this.boss?.touch(this, h, dist, bx, by); return; }
    if (this.phase === 'countdown' || this.phase === 'over') return;
    if (this.eatWave(h, b)) return;
    if (b.kind === 'minion') { this.devour(h, b); return; }
    if (h.kind === 'minion' || h.kind === 'wave') { this.nip(h, b); return; }
    let nx = h.x - bx, ny = h.y - by; const d = Math.sqrt(nx * nx + ny * ny) || 1; nx /= d; ny /= d;
    if (h.size > b.size && b.spawnProtect <= 0) {
      if (b.biteProtect > 0) return;
      this.bite(h, b, dist);
      return;
    }
    // Smaller into larger: blocked. The first hit costs size, then a short protection.
    h.x += nx * Math.min(over, 0.35); h.y += ny * Math.min(over, 0.35);
    if (h.bumpProtect > 0 || h.spawnProtect > 0) {
      const c = dcos(h.heading), sn = dsin(h.heading), dot = c * nx + sn * ny;
      if (dot < 0) h.heading = datan2(sn - dot * ny * 1.05, c - dot * nx * 1.05);
      return;
    }
    this.knock(h, nx, ny, CONTACT.knockSpeed);
    this.shrink(h, CONTACT.bumpLoss);
    h.bumpProtect = CONTACT.bumpProtect; h.hurtFlash = 0.4;
    this.events.add('bump', h.id, b.id, bx, by, h.size);
  }

  /** Angry little ones (boss helpers, a fooled riddle wave) take one bite and are gone. They never end a round. */
  private nip(h: Snake, b: Snake): void {
    const share = h.kind === 'wave' ? 0.1 : 0.03;
    if (b.bumpProtect <= 0 && b.spawnProtect <= 0) {
      this.shrink(b, share); b.hurtFlash = 0.4; b.bumpProtect = 0.8;
      if (h.kind === 'minion') this.hits++;
      this.events.add('bossHit', h.id, b.id, h.x, h.y, b.size * share, 9);
    }
    if (h.kind === 'wave') { h.leaving = true; h.hostile = false; } else this.killSnake(h, null);
  }

  private bite(h: Snake, b: Snake, dist: number): void {
    const keep = clamp(dist / b.length, 0.12, 0.985);
    const lost = b.size * (1 - keep) * CONTACT.tailShare;
    this.spill(b, dist, b.length, lost * (1 - b.puff) * CONTACT.severedFood, b.id * 37 & 255);
    b.setSize(Math.max(SNAKE.minSize * 0.6, b.size - lost));
    b.length = Math.max(b.radius * 3, dist);
    b.biteProtect = CONTACT.biteProtect; b.hurtFlash = 0.5;
    this.releaseCoil(b, 'coilEnd');
    this.events.add('bite', h.id, b.id, h.x, h.y, lost);
  }

  /** Growth from devouring (food = false) or eating (food = true). */
  grow(s: Snake, amount: number, food: boolean): number {
    const m = s.mods;
    let g = amount * m.all * (food ? m.food : 1);
    if (this.played < m.frenzyUntil) g *= BOOSTER.frenzyFactor;
    let extra = 0;
    if (this.cfg.mode === 'solo' && this.phase === 'arena') {
      if (s.kind === 'bot') {
        const king = this.kingId >= 0 ? this.snakes[this.kingId]! : null;
        if (king === s) g *= CROWN.botKing;
        else if (king && king.kind === 'player' && s.id >= 1 && s.id <= BOT.rivals) { const k = king.size / s.size, more = g * clamp(k * Math.sqrt(k) * BOT.chase, 1, BOT.chaseMax); extra = more - g; g = more; }
      } else if (food && s.size < SNAKE.startSize) g *= BOT.regrow;
    }
    if (this.cfg.mode === 'crown') g *= clamp((CROWN.par * this.middle) / s.size, CROWN.slowest, CROWN.fastest);
    if (extra > 0 || s.puff > 0) s.puff = (s.puff * s.size + extra) / (s.size + g);
    s.setSize(s.size + g); s.eaten += g;
    return g;
  }

  private devour(big: Snake, small: Snake): void {
    if (small.mods.shield > 0) {
      small.mods.shield--; this.shrink(small, BOOSTER.shieldLoss); small.spawnProtect = 1.8; small.hurtFlash = 0.5;
      this.pushApart(big, small);
      this.events.add('shield', small.id, big.id, small.x, small.y, small.size);
      return;
    }
    const size = small.size;
    this.events.add('devour', big.id, small.id, small.x, small.y, size);
    const gain = small.kind === 'minion' ? size * 0.05 : size * (1 - small.puff) * CONTACT.devourGain;
    this.grow(big, gain, false);
    big.kills++;
    this.killSnake(small, big);
  }

  /** Removes a snake; what the devourer did not take scatters as food. */
  killSnake(s: Snake, by: Snake | null): void {
    this.releaseCoil(s, 'coilEnd');
    if (s.coiledBy >= 0) this.releaseCoil(this.snakes[s.coiledBy]!, 'coilEnd');
    if (s.kind !== 'minion' && this.phase === 'arena') this.spill(s, 0, s.length, s.size * (1 - s.puff) * (by ? 1 - CONTACT.devourGain : 0.6), s.id * 37 & 255);
    s.alive = false; s.dashing = false;
    if (s.kind === 'bot') s.respawn = this.cfg.mode === 'crown' ? ARENA.crownRespawn : ARENA.botRespawnSeconds;
    else if (s.kind === 'player') {
      if (this.cfg.mode === 'crown') s.respawn = ARENA.crownRespawn;
      else if (this.phase === 'arena') this.end(false, 'devoured', by ? by.id : -1);
      else if (this.phase === 'boss') this.end(false, 'beaten', by ? by.id : this.bossSlot);
    } else s.respawn = -1;
  }

  // ---------------------------------------------------------------- coil

  /** Signed angle (radians) that `a`'s body sweeps around a point, walking from head to tail. */
  windingAround(a: Snake, x: number, y: number, reach: number): number {
    let sum = 0, prev = 0, first = true;
    for (let d = 0; d < a.length; d += 0.9) {
      a.at(d, tmp);
      const dx = tmp.x - x, dy = tmp.y - y;
      if (dx * dx + dy * dy > reach * reach) break;
      const ang = datan2(dy, dx);
      if (!first) sum += wrap(ang - prev);
      prev = ang; first = false;
    }
    return sum;
  }

  private stepCoils(): void {
    const active = this.phase === 'arena' || this.phase === 'boss';
    for (let i = 0; i < this.snakes.length; i++) {
      const a = this.snakes[i]!;
      if (!a.alive) continue;
      if (a.coilTarget >= 0) { if (active) this.holdCoil(a); else this.releaseCoil(a, 'coilEnd'); continue; }
      if (!active || (a.kind !== 'player' && a.kind !== 'bot') || a.length < COIL.minLength || a.coilCooldown > 0 || a.coiledBy >= 0) { a.winding = 0; a.windingTarget = -1; continue; }
      if ((this.tick + i) % 3 !== 0) continue;
      this.lookForLoop(a);
    }
  }

  private lookForLoop(a: Snake): void {
    const g = this.bodyGrid, reach = COIL.reach + 1;
    const c0 = g.col(a.x - reach), c1 = g.col(a.x + reach), r0 = g.col(a.y - reach), r1 = g.col(a.y + reach);
    let best = 0, who = -1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      for (let j = g.first[c + r * g.size]!; j >= 0; j = g.next[j]!) {
        if (this.segDist[j] !== 0) continue;
        const o = this.segSnake[j]!, b = this.snakes[o]!;
        if (o === a.id || b.kind === 'wave' || b.kind === 'minion' || b.coiledBy >= 0 || b.coilTarget === a.id || b.leaving || b.spawnProtect > 0) continue;
        if (b.kind === 'boss' && a.kind !== 'player') continue;
        const w = this.windingAround(a, b.x, b.y, COIL.reach + b.radius);
        if (Math.abs(w) > Math.abs(best)) { best = w; who = o; }
      }
    }
    const m = Math.abs(best);
    const crown = this.cfg.mode === 'crown', shut = crown ? COIL.windingToCloseArena : COIL.windingToClose, show = crown ? COIL.windingToShowArena : COIL.windingToShow;
    a.winding = clamp((m - show) / (shut - show), 0, 1);
    a.windingTarget = a.winding > 0 ? who : -1;
    if (!crown && who >= 0 && a.kind === 'player' && a.winding > COIL.snareFrom && this.snakes[who]!.kind === 'bot') this.snakes[who]!.snare = 0.3;
    if (m < shut || who < 0) return;
    const b = this.snakes[who]!;
    this.releaseCoil(b, 'coilEnd');
    a.coilTarget = who; b.coiledBy = a.id; b.strain = 0;
    a.coilTime = 0; a.coilDir = best > 0 ? -1 : 1; a.coilCx = b.x; a.coilCy = b.y;
    a.coilThin = wrap(b.heading + PI); a.dashLatch = a.wantDash; a.winding = 1; a.windingTarget = who;
    this.events.add('coilStart', a.id, who, b.x, b.y, a.size);
  }

  private steerCoil(a: Snake): void {
    const b = this.snakes[a.coilTarget]!;
    const goal = b.radius + a.radius + COIL.gap;
    a.coilR = goal;
    const dx = a.x - a.coilCx, dy = a.y - a.coilCy, d = Math.sqrt(dx * dx + dy * dy);
    const phi = datan2(dy, dx), err = clamp((d - goal) * 0.55, -0.8, 1.1);
    a.desired = wrap(phi + a.coilDir * (PI / 2 + err));
    a.turnMul = 2.4;
  }

  private holdCoil(a: Snake): void {
    const b = this.snakes[a.coilTarget]!;
    const dx = a.x - a.coilCx, dy = a.y - a.coilCy;
    if (!b.alive || b.hidden || dx * dx + dy * dy > (COIL.reach + b.radius + 3) ** 2) { this.releaseCoil(a, 'coilEnd'); return; }
    if (!a.wantDash) a.dashLatch = false;
    else if (!a.dashLatch) { this.releaseCoil(a, 'coilEnd'); return; }
    const before = a.coilTime;
    a.coilTime += DT;
    a.coilThin = wrap(a.coilThin + a.coilDir * 0.5 * DT);
    if (before < COIL.chargeSeconds && a.coilTime >= COIL.chargeSeconds) {
      a.coils++;
      this.events.add('coilClose', a.id, b.id, b.x, b.y, b.size);
      if (b.kind === 'boss') { this.boss?.stunned(this, a); this.releaseCoil(a, 'coilEnd'); a.coilCooldown = BOSS.coilCooldown; return; }
    }
    if (a.coilTime >= COIL.chargeSeconds) {
      const loss = b.size * COIL.drainPerSecond * DT;
      b.setSize(b.size - loss);
      this.grow(a, loss, false);
      if (this.tick % 7 === 0) this.events.add('coilDrain', a.id, b.id, b.x, b.y, loss * 7);
      if (b.size < SNAKE.minSize) { this.releaseCoil(a, 'coilEnd'); return; }
    }
    if (b.wantDash && b.kind !== 'boss') {
      b.strain += DT;
      const off = Math.abs(wrap(b.heading - a.coilThin));
      if (off < COIL.thinHalfAngle || b.strain >= COIL.dashBreakSeconds) {
        const h = b.heading;
        this.events.add('coilBreak', b.id, a.id, b.x, b.y, a.size);
        this.releaseCoil(a, 'none');
        b.kx = dcos(h) * 20; b.ky = dsin(h) * 20; b.bumpProtect = 1; b.spawnProtect = Math.max(b.spawnProtect, 0.5); a.stun = 0.35;
        return;
      }
    } else if (b.strain > 0) b.strain = Math.max(0, b.strain - DT * 0.5);
    if (a.coilTime >= COIL.maxSeconds) this.releaseCoil(a, 'coilEnd');
  }

  releaseCoil(a: Snake, why: 'coilEnd' | 'none'): void {
    if (a.coilTarget < 0) return;
    const b = this.snakes[a.coilTarget]!;
    b.coiledBy = -1; b.strain = 0;
    a.coilTarget = -1; a.coilTime = 0; a.turnMul = 1; a.winding = 0; a.windingTarget = -1;
    a.coilCooldown = COIL.cooldown;
    // Both walk away: neither can be eaten in the same breath.
    a.spawnProtect = Math.max(a.spawnProtect, COIL.releaseProtect);
    b.biteProtect = Math.max(b.biteProtect, 0.4);
    if (why === 'coilEnd') this.events.add('coilEnd', a.id, b.id, b.x, b.y, a.size);
  }

  // ---------------------------------------------------------------- food

  private stepFood(): void {
    const f = this.food;
    f.ox.set(f.x); f.oy.set(f.y);
    for (let i = 0; i < f.cap; i++) if (f.alive[i]) f.age[i]! += DT;
    f.rebuild();
    if (this.phase === 'arena' || this.phase === 'gate') {
      for (let i = 0; i < this.waveBase; i++) { const s = this.snakes[i]!; if (s.alive && s.presence > 0.8 && !s.leaving) this.reachFood(s); }
    }
    for (let i = 0; i < f.cap; i++) {
      const p = f.pull[i]!;
      if (!f.alive[i] || p < 0) continue;
      const s = this.snakes[p]!;
      if (!s.alive) { f.pull[i] = -1; continue; }
      const dx = s.x - f.x[i]!, dy = s.y - f.y[i]!, d = Math.sqrt(dx * dx + dy * dy), v = (SNAKE.foodPullSpeed + (s.dashing ? 8 : 0)) * DT;
      if (d <= v + s.radius * 0.5) { this.eat(s, i); continue; }
      f.x[i]! += (dx / d) * v; f.y[i]! += (dy / d) * v;
    }
  }

  private reachFood(s: Snake): void {
    const f = this.food, g = f.grid, lure = this.played < s.mods.lureUntil;
    const take = s.radius + SNAKE.pickup + s.mods.magnet * SNAKE.magnetPerLevel + (s.id === this.kingId && this.cfg.mode === 'solo' ? CROWN.pull : 0);
    const reach = lure ? Math.max(take, BOOSTER.lureRange) : take;
    const c0 = g.col(s.x - reach), c1 = g.col(s.x + reach), r0 = g.col(s.y - reach), r1 = g.col(s.y + reach);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      for (let j = g.first[c + r * g.size]!; j >= 0; j = g.next[j]!) {
        if (!f.alive[j] || f.pull[j]! >= 0 || (f.kind[j] === FoodKind.remains && f.age[j]! < 0.22)) continue;
        const dx = s.x - f.x[j]!, dy = s.y - f.y[j]!, d2 = dx * dx + dy * dy;
        if (d2 < take * take) f.pull[j] = s.id;
        else if (lure && d2 < reach * reach) { const d = Math.sqrt(d2), v = BOOSTER.lureSpeed * DT; f.x[j]! += (dx / d) * v; f.y[j]! += (dy / d) * v; }
      }
    }
  }

  private eat(s: Snake, i: number): void {
    const f = this.food, golden = f.kind[i] === FoodKind.golden;
    s.combo++; s.comboTimer = FOOD.comboWindow;
    const g = this.grow(s, f.value[i]! * (1 + Math.min(FOOD.comboMaxBonus, s.combo * FOOD.comboStep)), true);
    if (golden) {
      if (s.player === 0) this.goldens++;
      this.events.add('golden', s.id, -1, f.x[i]!, f.y[i]!, g);
      if (s.player >= 0 && !this.cfg.riddle && this.cfg.mode === 'solo') { this.cakes[s.player]!++; this.events.add('cake', s.id, -1, s.x, s.y, 1); }
    } else this.events.add('eat', s.id, f.kind[i]!, f.x[i]!, f.y[i]!, g, s.combo);
    f.remove(i);
  }

  private stepSpawns(): void {
    const f = this.food;
    if (f.count < FOOD.pellets) for (let k = 0; k < 3; k++) this.scatterPellet();
    this.clusterTimer += DT;
    if (this.clusterTimer > 5) { this.clusterTimer = 0; if (f.count < FOOD.max - 120) this.spawnCluster(); }
    const times = FOOD.goldenTimes, cycle = this.cfg.mode === 'crown' ? 45 : 1e9;
    const at = this.goldenNext < times.length ? times[this.goldenNext]! : times[times.length - 1]! + (this.goldenNext - times.length + 1) * cycle;
    if (this.clock >= at) {
      this.goldenNext++;
      const a = this.rng.range(0, TAU), r = this.rng.range(6, 26), x = dcos(a) * r, y = dsin(a) * r;
      f.add(x, y, FOOD.goldenValue, FoodKind.golden, 0);
      this.events.add('goldenSpawn', -1, -1, x, y, FOOD.goldenValue);
    }
  }

  private stepZones(): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]!;
      if (z.life > 0) { z.life -= DT; if (z.life <= 0) { this.zones.splice(i, 1); continue; } }
      if (z.timer > 0) z.timer -= DT;
      if (z.kind === 'geyser' && z.timer <= 0 && this.phase === 'arena') {
        z.timer = 11; this.burstFood(z.x, z.y, 9, FOOD.clusterValue, z.r + 1.5, FoodKind.hot);
        this.events.add('geyser', -1, -1, z.x, z.y, z.r);
      } else if (z.kind === 'puff' && z.timer <= 0) {
        for (let k = 0; k < this.waveBase; k++) {
          const s = this.snakes[k]!; if (!s.alive) continue;
          const dx = s.x - z.x, dy = s.y - z.y, rr = z.r * 0.7 + s.radius;
          if (dx * dx + dy * dy < rr * rr) { z.timer = 13; this.burstFood(z.x, z.y, 9, FOOD.clusterValue, z.r + 1.4, FoodKind.hot); this.events.add('puff', s.id, -1, z.x, z.y, z.r); break; }
        }
      } else if (z.kind === 'vent') {
        for (let k = 0; k < this.cfg.players.length; k++) {
          const s = this.snakes[k]!, dx = s.x - z.x, dy = s.y - z.y;
          if (s.alive && z.timer <= 0 && dx * dx + dy * dy < z.r * z.r) { z.timer = 1.2; this.events.add('vent', s.id, -1, z.x, z.y); }
        }
      }
    }
  }
  /** Small snakes in tall grass cannot be seen by bots. */
  concealed(s: Snake): boolean {
    if (this.biome.zone !== 'grass' || s.radius > 0.95) return false;
    for (let i = 0; i < this.zones.length; i++) { const z = this.zones[i]!; if (z.kind === 'grass' && (s.x - z.x) ** 2 + (s.y - z.y) ** 2 < z.r * z.r) return true; }
    return false;
  }

  // ---------------------------------------------------------------- crown

  /** Size of the snake in the middle of the ranking: the yardstick that keeps a Crown Arena close. */
  private middle: number = SNAKE.startSize;
  private readonly sizes: number[] = [];
  private comeback(): number { return Math.max(SNAKE.startSize, this.middle * CROWN.comeback); }
  private balanceArena(): void {
    if (this.tick % 15 !== 0) return;
    let n = 0;
    for (let i = 0; i < this.waveBase; i++) {
      const s = this.snakes[i]!; if (!s.alive || s.leaving) continue;
      let j = n++; while (j > 0 && this.sizes[j - 1]! > s.size) { this.sizes[j] = this.sizes[j - 1]!; j--; }
      this.sizes[j] = s.size;
    }
    if (n) this.middle = this.sizes[n >> 1]!;
    const k = this.kingId >= 0 ? this.snakes[this.kingId]! : null;
    if (!k || !k.alive || k.size < this.middle * CROWN.heavyFrom) return;
    const lost = k.size * CROWN.leak * 15 * DT;
    k.setSize(k.size - lost); k.at(k.length, tmp);
    // Crumbs fly well clear of the tail: food for the hunters, not a second helping for the King.
    const a = this.rng.range(0, TAU), q = this.rng.range(7, 16), x = tmp.x + dcos(a) * q, y = tmp.y + dsin(a) * q;
    if (x * x + y * y < (this.edge - 2) ** 2) this.food.add(x, y, lost * 0.8, FoodKind.remains, 45);
  }

  private updateCrown(): void {
    if (this.cfg.mode === 'crown' && this.phase === 'arena') this.balanceArena();
    let king = this.kingId >= 0 ? this.snakes[this.kingId]! : null;
    if (king && (!king.alive || king.leaving)) { king = null; this.kingId = -1; }
    let top: Snake | null = null;
    for (let i = 0; i < this.waveBase; i++) { const s = this.snakes[i]!; if (s.alive && !s.leaving && (!top || s.size > top.size)) top = s; }
    if (top && top !== king && (!king || top.size >= king.size * CROWN.takeRatio)) {
      const old = this.kingId;
      this.kingId = top.id;
      if (this.tick > 0) this.events.add('crown', top.id, old, top.x, top.y, top.size);
    }
    if (this.kingId >= 0 && this.phase === 'arena') this.snakes[this.kingId]!.crownTime += DT;
  }

  // ---------------------------------------------------------------- riddle waves

  private stepRiddle(): void {
    const r = this.cfg.riddle!, p = this.snakes[0]!;
    if (this.riddleState === 'done') return;
    this.riddleClock += DT;
    switch (this.riddleState) {
      case 'idle':
        if (this.clock < this.riddleAt) return;
        this.riddleState = 'reading'; this.riddleClock = 0; this.events.add('riddle'); break;
      case 'reading':
        if (this.riddleClock < RIDDLE.readSeconds * 0.45) return;
        this.riddleState = 'wave';
        for (let i = 0; i < r.choices; i++) {
          const s = this.snakes[this.waveBase + i]!;
          const a = p.heading + ((i + 0.5) / r.choices - 0.5) * 3.4;
          let x = p.x + dcos(a) * 21, y = p.y + dsin(a) * 21;
          const d = Math.sqrt(x * x + y * y), lim = this.edge - 5;
          if (d > lim) { x *= lim / d; y *= lim / d; }
          this.gen[s.id]!++;
          s.kind = 'wave'; s.alive = true; s.presence = 0; s.leaving = false; s.brain = 'wave'; s.hostile = false; s.answer = i;
          s.name = ''; s.skin = 'wave'; s.mods = plainMods(); s.speedMul = 0.5; s.skill = 0.5; s.thinkAt = 0; s.hidden = false;
          s.setSize(150, true); s.place(x, y, wrap(a + PI)); s.spawnProtect = 0;
        }
        this.events.add('riddleWave'); break;
      case 'wave':
        if (this.riddleClock > RIDDLE.readSeconds * 0.45 + RIDDLE.waveSeconds) { this.riddleResult = 'ignored'; this.leaveWave(); this.events.add('riddleGone'); }
        break;
      case 'hostile': if (this.riddleClock > RIDDLE.hostileSeconds) this.leaveWave(); break;
    }
  }
  private leaveWave(): void {
    this.riddleState = 'done';
    for (let i = 0; i < WAVE_SLOTS; i++) { const s = this.snakes[this.waveBase + i]!; if (s.alive) s.leaving = true; }
  }
  /** Any touch by the player's head picks that answer. */
  private eatWave(h: Snake, w: Snake): boolean {
    if (w.kind !== 'wave' || w.hostile) return false;
    if (this.riddleState !== 'wave') return true;
    if (h.player !== 0) return true;
    const right = w.answer === this.cfg.riddle!.correct;
    this.riddleResult = right ? 'right' : 'wrong';
    if (right) {
      for (let i = 0; i < WAVE_SLOTS; i++) {
        const s = this.snakes[this.waveBase + i]!; if (!s.alive) continue;
        this.spill(s, 0, s.length, 42, 90 + i * 30); s.alive = false; s.respawn = -1;
      }
      this.cakes[0]!++;
      this.riddleState = 'done';
      this.events.add('riddleRight', h.id, w.id, w.x, w.y, 1);
      this.events.add('cake', h.id, -1, h.x, h.y, 1);
    } else {
      w.alive = false; w.respawn = -1;
      for (let i = 0; i < WAVE_SLOTS; i++) {
        const s = this.snakes[this.waveBase + i]!; if (!s.alive) continue;
        s.hostile = true; s.skin = 'wave-angry'; s.speedMul = 0.86; s.setSize(h.size * 1.15); s.spawnProtect = 0.8;
      }
      this.riddleState = 'hostile'; this.riddleClock = 0;
      this.events.add('riddleWrong', h.id, w.id, w.x, w.y);
    }
    return true;
  }
}
