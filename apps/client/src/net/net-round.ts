/**
 * A Crown Arena round as the renderer and the HUD like it, fed by snapshots instead of a simulation.
 * Your own snake runs ahead: the same movement rule is applied at once and corrected when the server answers.
 * Everybody else is shown a little in the past, between two known positions.
 */
import { ARENA, BIOMES, DT, FOOD, SNAKE, TICK_RATE, type BossDef, type ModifierId, DIFFICULTY } from '@snake/content';
import {
  BODY_STEP, ByteWriter, EventList, Flag, Food, FoodKind, HazardPool, NET, PATH_STEP, PHASES, Snake, blankInput, blankSnapshot, bossOf, bossRelative, clamp,
  datan2, dcos, dsin, moveHead, packAngle, readOps, readSnapshot, unpackAngle, wordName, wrap, writeInput,
  type EventType, type MoveEnv, type OpSink, type OwnState, type Participant, type Phase, type PlayerInput, type Round, type RoundConfig, type StartMessage, type Zone,
} from '@snake/sim';

/** Others are drawn this many steps behind the newest news: about 110 ms. */
const BEHIND = 3.4;
/** Inputs should reach the server this many steps before they are needed. */
const EARLY = 2;
/** Corrections beyond this distance are not smoothed. */
const SNAP = 7;
const SAMPLES = 32, RING = 64, PI = Math.PI;
/** A piece of food we thought we ate comes back if the server never says so. */
const DOUBT = 1.3;
/** what the client believes about a piece: nothing special, eaten by guess, confirmed on its way, guess was wrong */
const Bite = { none: 0, guess: 1, sure: 2, wrong: 3 } as const;

class Track {
  readonly tick = new Float64Array(SAMPLES).fill(-1); readonly gen = new Uint8Array(SAMPLES); readonly flags = new Uint8Array(SAMPLES);
  readonly x = new Float32Array(SAMPLES); readonly y = new Float32Array(SAMPLES); readonly a = new Float32Array(SAMPLES); readonly size = new Float32Array(SAMPLES); readonly len = new Float32Array(SAMPLES);
  readonly rise = new Float32Array(SAMPLES); readonly prey = new Int8Array(SAMPLES); readonly squeeze = new Float32Array(SAMPLES); readonly thin = new Float32Array(SAMPLES);
  at = 0;
  push(tick: number): number { this.at = (this.at + 1) % SAMPLES; this.tick[this.at] = tick; return this.at; }
}
interface Later { tick: number; kind: 'enter' | 'leave' | 'event'; id: number; gen: number; dead: boolean; heading: number; size: number; length: number; xs: Float32Array; ys: Float32Array; n: number; type: EventType; b: number; x: number; y: number; v: number; k: number }

export interface NetStats {
  snapshots: number; gaps: number; bytesIn: number; bytesOut: number; snaps: number;
  /** how far each snapshot moved our predicted head */
  errorCount: number; errorSum: number; errorMax: number; /** histogram in steps of 0.05 */ errorBins: Uint32Array;
  wrongBites: number;
}
type LikeRound = Pick<Round, 'snakes' | 'gen' | 'food' | 'zones' | 'hazards' | 'edge' | 'kingId' | 'phase' | 'boss' | 'world' | 'biomeIndex' | 'modifier' | 'cfg' | 'level'
  | 'clock' | 'arenaSeconds' | 'scale' | 'bossRel' | 'played' | 'gateSize' | 'bossDef' | 'events' | 'regulars'>;

export class NetRound implements LikeRound, OpSink {
  // ---- what the renderer and the HUD read
  readonly snakes: Snake[] = []; readonly gen: number[] = [];
  readonly food = new Food(ARENA.radius + 4); readonly zones: Zone[]; readonly hazards = new HazardPool();
  readonly edge: number = ARENA.radius; kingId = -1; phase: Phase = 'countdown'; readonly boss = null;
  readonly world = 1; readonly biomeIndex: number; readonly modifier: ModifierId = 'none'; readonly level = DIFFICULTY.normal; readonly cfg: RoundConfig;
  clock = 0; readonly arenaSeconds: number; readonly scale = 1; readonly bossRel = bossRelative(1);
  played = 0; readonly gateSize = 0; readonly bossDef: BossDef = bossOf(1); readonly regulars = NET.slots;
  /** events of the current frame, like Round.events of the current step */
  readonly events = new EventList();
  // ---- online extras
  readonly meId: number; readonly seed: number; readonly number: number;
  /** who sits where, for inspecting */
  readonly people: Participant[] = [];
  /** seconds until your snake returns, 0 while alive */
  respawnIn = 0;
  /** where the king is, even far outside the view */
  kingX = 0; kingY = 0;
  /** milliseconds there and back, estimated */
  ping = 0;
  /** false until the first snapshot is in */
  ready = false;
  /** seconds since the last snapshot */
  silence = 0;
  readonly stats: NetStats = { snapshots: 0, gaps: 0, bytesIn: 0, bytesOut: 0, snaps: 0, errorCount: 0, errorSum: 0, errorMax: 0, errorBins: new Uint32Array(200), wrongBites: 0 };
  /** the step shown for others, and the step predicted for you */
  viewTick = 0; headTick = 0;

  private send: (b: Uint8Array<ArrayBuffer>) => void;
  private readonly snap = blankSnapshot(); private readonly out = new ByteWriter(64); private readonly msg = blankInput();
  private newest = -1; private serverTick = 0;
  private want = 0; private gap = false;
  private readonly tracks: Track[] = []; private readonly inView = new Uint8Array(NET.slots); private readonly combo = new Uint16Array(NET.slots); private readonly comboFor = new Float32Array(NET.slots);
  private readonly queue: Later[] = []; private readonly spare: Later[] = []; private readonly soon = new EventList();
  // prediction
  private readonly ghost = new Snake(); private readonly env: MoveEnv = { speed: 1, turn: 1, driftX: 0, driftY: 0, edge: ARENA.radius };
  private readonly angles = new Int32Array(RING).fill(-1); private readonly dashes = new Uint8Array(RING);
  private headClock = 0; private pace = 1; private lastAngle = -1; private lastDash = false;
  private prevX = 0; private prevY = 0; private prevA = 0; private offX = 0; private offY = 0; private offA = 0; private wasDashing = false;
  private own: OwnState; private ownGen = -1; private arenaTick = 0;
  private readonly margins: number[] = []; private marginHold = 0; private leapt = false;
  // food
  private readonly bite = new Uint8Array(FOOD.max); private readonly doubt = new Float32Array(FOOD.max); private readonly homeX = new Float32Array(FOOD.max); private readonly homeY = new Float32Array(FOOD.max); private spareFood: number = FOOD.max - 1;

  constructor(start: StartMessage, send: (b: Uint8Array<ArrayBuffer>) => void) {
    this.send = send; this.number = start.round; this.seed = start.seed; this.meId = start.slot; this.arenaSeconds = start.seconds;
    this.biomeIndex = clamp(Math.floor(start.biome) || 0, 0, BIOMES.length - 1);
    this.zones = start.zones.map((z) => ({ ...z }));
    this.cfg = { seed: start.seed, world: 1, mode: 'crown', players: [], biome: this.biomeIndex, arenaSeconds: start.seconds };
    for (let i = 0; i < NET.slots; i++) {
      const s = new Snake(); s.id = i; s.alive = false; s.hidden = true;
      this.snakes.push(s); this.gen.push(0); this.tracks.push(new Track());
    }
    this.own = this.snap.own; this.ghost.alive = false;
    for (const p of start.people) this.meet(p);
    this.me.hidden = false;
  }
  /** step of the newest snapshot */
  get newsTick(): number { return this.newest; }
  /** the step your own head is drawn at */
  get headShown(): number { return this.headTick - 1 + clamp(this.headClock - this.headTick, 0, 1); }
  get me(): Snake { return this.snakes[this.meId]!; }
  /** After a reconnect the same round goes on over another socket. */
  rewire(start: StartMessage, send: (b: Uint8Array<ArrayBuffer>) => void): void { this.send = send; for (const p of start.people) this.meet(p); this.gap = false; }
  meet(p: Participant): void {
    const s = this.snakes[p.slot]; if (!s) return;
    this.people[p.slot] = p; s.kind = p.bot ? 'bot' : 'player'; s.player = p.bot ? -1 : p.slot; s.name = wordName(p.name); s.skin = p.skin;
  }

  // ---------------------------------------------------------------- news from the server

  receive(b: Uint8Array): void {
    const s = this.snap;
    try {
      readSnapshot(b, s);
      if (s.round !== this.number) return;
      this.stats.bytesIn += b.length; this.stats.snapshots++;
      for (let i = 0; i < s.chunkN; i++) {
        const c = s.chunks[i]!;
        if (c.reset && c.seq >= this.want) { this.forget(); this.want = c.seq; }
        if (c.seq !== this.want) continue;
        this.want++;
        readOps(c.bytes, c.tick, this);
      }
      const gap = this.want !== s.nextSeq; if (gap && !this.gap) this.stats.gaps++; this.gap = gap;
    } catch (e) { if (e instanceof RangeError) return; throw e; }
    if (s.tick <= this.newest) return;
    this.newest = s.tick; this.silence = 0;
    // Arrival times wobble; the clock follows them gently.
    const off = s.tick - this.serverTick; if (!this.ready || Math.abs(off) > 12) this.serverTick = s.tick; else this.serverTick += off * 0.12;
    this.phase = PHASES[s.phase]!; this.clock = s.clock; this.arenaTick = this.phase === 'countdown' ? s.tick + Math.ceil((ARENA.countdown - s.clock) / DT - 1e-3) : 0;
    this.kingId = s.kingId; this.kingX = s.kingX; this.kingY = s.kingY;
    for (let i = 0; i < s.otherN; i++) {
      const o = s.others[i]!, t = this.tracks[o.id]!, k = t.push(s.tick);
      t.gen[k] = o.gen; t.flags[k] = o.flags; t.x[k] = o.x; t.y[k] = o.y; t.a[k] = o.heading; t.size[k] = o.size; t.len[k] = o.length; t.rise[k] = o.presence;
      t.prey[k] = o.coilTarget; t.squeeze[k] = o.coilTime; t.thin[k] = o.coilThin;
    }
    for (let i = 0; i < s.dotN; i++) {
      const d = s.dots[i]!, a = this.snakes[d.id]!; a.crownTime = d.crown;
      if (d.id === this.meId || this.inView[d.id]) continue;
      a.hidden = true; a.alive = d.size > 0;
      if (a.alive) { a.x = d.x; a.y = d.y; a.setSize(d.size); a.length = 1; }
    }
    this.steerClock(s.margin);
    this.correct(s.own, s.tick);
    this.ready = true;
  }
  private forget(): void {
    this.food.alive.fill(0); this.bite.fill(Bite.none); this.food.golden = -1; this.food.count = 0;
    for (let i = 0; i < NET.slots; i++) if (i !== this.meId) { this.inView[i] = 0; this.snakes[i]!.hidden = true; }
    while (this.queue.length) this.spare.push(this.queue.pop()!);
  }
  /** Runs our clock a touch faster or slower so that inputs arrive just in time. */
  private steerClock(margin: number): void {
    if (margin === -128) return;
    const now = performance.now(); if (now < this.marginHold) return;
    this.margins.push(margin); if (this.margins.length > 15) this.margins.shift();
    let low = 127; for (const m of this.margins) low = Math.min(low, m);
    const miss = EARLY - low;
    this.ping += (Math.max(0, this.headTick - this.newest - margin) * DT * 1000 - this.ping) * 0.1;
    if (miss >= 4 && this.margins.length >= 3) {
      this.headClock += miss; this.leapt = true; this.margins.length = 0; this.pace = 1; this.marginHold = now + Math.max(300, this.ping * 1.5);
    } else this.pace = 1 + clamp(miss * 0.02, -0.12, 0.06);
  }

  // ---------------------------------------------------------------- things that happen once (OpSink)

  private later(tick: number, kind: Later['kind'], id: number): Later {
    const q = this.spare.pop() ?? { tick, kind, id, gen: 0, dead: false, heading: 0, size: 0, length: 0, xs: new Float32Array(64), ys: new Float32Array(64), n: 0, type: 'spawn', b: -1, x: 0, y: 0, v: 0, k: 0 };
    q.tick = tick; q.kind = kind; q.id = id; this.queue.push(q);
    return q;
  }
  enter(tick: number, id: number, gen: number, heading: number, size: number, length: number, xs: Float32Array, ys: Float32Array, n: number): void {
    if (id === this.meId) {
      const s = this.me, x = s.x, y = s.y, same = this.ownGen === gen && s.alive;
      layBody(s, xs, ys, n, heading);
      // The same snake with a fresher body: the head stays where you see it.
      if (same) s.moveTo(x, y); else { this.gen[id] = this.ownGen = gen; s.setSize(size, true); s.length = length; s.alive = true; s.hidden = false; this.offX = this.offY = this.offA = 0; }
      return;
    }
    const q = this.later(tick, 'enter', id); q.gen = gen; q.heading = heading; q.size = size; q.length = length; q.n = Math.min(n, q.xs.length);
    for (let i = 0; i < q.n; i++) { q.xs[i] = xs[i]!; q.ys[i] = ys[i]!; }
  }
  leave(tick: number, id: number, dead: boolean): void { if (id !== this.meId) this.later(tick, 'leave', id).dead = dead; }
  event(tick: number, type: EventType, a: number, b: number, x: number, y: number, v: number, k: number): void {
    // Your own dash was played the moment you pressed.
    if (type === 'dash' && a === this.meId) return;
    if (type === 'geyser' || type === 'puff') for (const z of this.zones) if ((z.x - x) ** 2 + (z.y - y) ** 2 < 1) z.timer = type === 'geyser' ? 11 : 13;
    if (a === this.meId || b === this.meId || type === 'crown' || type === 'finish') { this.soon.add(type, a, b, x, y, v, k); return; }
    const q = this.later(tick, 'event', a); q.type = type; q.b = b; q.x = x; q.y = y; q.v = v; q.k = k;
  }
  foodAdd(i: number, x: number, y: number, value: number, kind: number, tint: number, fresh: boolean): void {
    const f = this.food; if (i >= f.cap) return;
    if (f.alive[i] && f.pull[i]! >= 0) this.moveFlight(i);
    f.x[i] = f.ox[i] = this.homeX[i] = x; f.y[i] = f.oy[i] = this.homeY[i] = y; f.value[i] = value; f.kind[i] = kind; f.tint[i] = tint; f.pull[i] = -1; f.age[i] = fresh ? 0 : 9; f.alive[i] = 1;
    this.bite[i] = Bite.none; if (kind === FoodKind.golden) f.golden = i;
  }
  foodGone(i: number): void {
    const f = this.food; if (i >= f.cap) return;
    f.alive[i] = 0; this.bite[i] = Bite.none; if (f.golden === i) f.golden = -1;
  }
  foodTaken(i: number, by: number): void {
    const f = this.food; if (i >= f.cap || by >= NET.slots) return;
    if (f.golden === i) f.golden = -1;
    if (by === this.meId) {
      if (this.bite[i] === Bite.guess && !f.alive[i]) { this.bite[i] = Bite.none; return; }
      if (f.alive[i]) { f.pull[i] = by; this.bite[i] = Bite.sure; this.doubt[i] = 0; }
      return;
    }
    if (!f.alive[i]) { this.bite[i] = Bite.none; return; }
    f.pull[i] = by; this.bite[i] = Bite.sure; this.doubt[i] = 0; this.moveFlight(i);
  }
  /** The server may reuse this place at once, so a flying piece continues in a free one from the far end. */
  private moveFlight(i: number): void {
    const f = this.food;
    for (let t = 0; t < 60; t++) {
      const j = this.spareFood; this.spareFood = j <= f.cap - 200 ? f.cap - 1 : j - 1;
      if (f.alive[j] || this.bite[j] !== Bite.none) continue;
      f.x[j] = f.x[i]!; f.y[j] = f.y[i]!; f.ox[j] = f.ox[i]!; f.oy[j] = f.oy[i]!; f.value[j] = f.value[i]!; f.kind[j] = f.kind[i]!; f.tint[j] = f.tint[i]!; f.age[j] = f.age[i]!; f.pull[j] = f.pull[i]!; f.alive[j] = 1;
      this.bite[j] = Bite.sure; this.doubt[j] = 0;
      break;
    }
    f.alive[i] = 0; this.bite[i] = Bite.none;
  }

  // ---------------------------------------------------------------- your own snake

  private correct(o: OwnState, tick: number): void {
    const s = this.me, g = this.ghost, alive = (o.flags & Flag.alive) !== 0;
    this.own = o; this.respawnIn = alive ? 0 : o.respawn;
    s.crownTime = o.crown; s.hurtFlash = o.hurtFlash; s.spawnProtect = o.spawnProtect; s.bumpProtect = o.bumpProtect;
    s.winding = o.winding; s.windingTarget = o.windingTarget;
    if (s.coiledBy >= 0 && o.coiledBy < 0) this.snakes[s.coiledBy]!.coilTarget = -1;
    s.coiledBy = o.coiledBy; s.strain = o.strain;
    if (!alive) { s.alive = false; s.combo = this.combo[this.meId] = 0; s.dashing = this.wasDashing = false; s.setSize(o.size); g.alive = false; return; }
    const fresh = o.gen !== this.ownGen || !g.alive;
    if (o.gen !== this.ownGen) { s.place(o.x, o.y, o.heading); s.setSize(o.size, true); s.length = o.length; this.gen[this.meId] = this.ownGen = o.gen; }
    s.alive = true; s.hidden = false;
    if (!this.ready || this.headTick <= tick) { this.headTick = tick; this.headClock = Math.max(this.headClock, tick + (this.ready ? EARLY : 5)); }
    const f = clamp(this.headClock - this.headTick, 0, 1), bx = this.prevX + (g.x - this.prevX) * f, by = this.prevY + (g.y - this.prevY) * f, ba = this.prevA + wrap(g.heading - this.prevA) * f;
    // Take the server's word for that moment, then live through everything since once more.
    g.alive = true; g.x = o.x; g.y = o.y; g.heading = o.heading; g.kx = o.kx; g.ky = o.ky; g.setSize(o.size); g.length = o.length; g.stun = o.stun;
    g.coilTarget = o.coilTarget; g.coilTime = o.coilTime; g.coilCx = o.coilX; g.coilCy = o.coilY; g.coilR = o.coilR; g.coilDir = o.coilDir; g.coilThin = o.coilThin; g.coiledBy = o.coiledBy;
    this.prevX = g.x; this.prevY = g.y; this.prevA = g.heading;
    for (let t = tick + 1; t <= this.headTick; t++) this.live(t);
    const nx = this.prevX + (g.x - this.prevX) * f, ny = this.prevY + (g.y - this.prevY) * f, na = this.prevA + wrap(g.heading - this.prevA) * f;
    if (fresh) { this.offX = this.offY = this.offA = 0; return; }
    const st = this.stats, err = Math.sqrt((bx - nx) ** 2 + (by - ny) ** 2);
    st.errorCount++; st.errorSum += err; if (err > st.errorMax) st.errorMax = err; st.errorBins[Math.min(199, Math.floor(err * 20))]!++;
    this.offX += bx - nx; this.offY += by - ny; this.offA = wrap(this.offA + ba - na);
    if (this.offX * this.offX + this.offY * this.offY > SNAP * SNAP) { this.offX = this.offY = this.offA = 0; this.stats.snaps++; }
  }
  /** One predicted step. Mirrors Round.moveSnake for what one snake can know about itself (tested against it). */
  private live(tick: number): void {
    const s = this.ghost, k = tick & (RING - 1), e = this.env;
    this.prevX = s.x; this.prevY = s.y; this.prevA = s.heading;
    if (s.stun > 0) s.stun -= DT;
    const a = this.angles[k]!; if (a >= 0) s.desired = unpackAngle(a); else s.desired = s.heading;
    s.wantDash = this.dashes[k] === 1;
    e.speed = tick < this.arenaTick ? 0.7 : 1; e.turn = 1; e.driftX = e.driftY = 0; e.edge = this.edge;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i]!, dx = s.x - z.x, dy = s.y - z.y;
      if (dx * dx + dy * dy > z.r * z.r) continue;
      if (z.kind === 'vent') e.speed *= 1.5;
      else if (z.kind === 'ice') { e.turn *= 0.5; e.speed *= 1.06; } else if (z.kind === 'current') { e.driftX += dcos(z.angle) * 4.2; e.driftY += dsin(z.angle) * 4.2; }
    }
    s.dashing = s.wantDash && s.size >= SNAKE.dashMinSize && s.coilTarget < 0 && s.coiledBy < 0 && s.stun <= 0;
    if (s.dashing && tick >= this.arenaTick && this.phase !== 'over') s.setSize(s.size - s.size * SNAKE.dashBurnPerSecond * DT);
    if (s.coilTarget >= 0) {
      const dx = s.x - s.coilCx, dy = s.y - s.coilCy, d = Math.sqrt(dx * dx + dy * dy);
      s.desired = wrap(datan2(dy, dx) + s.coilDir * (PI / 2 + clamp((d - s.coilR) * 0.55, -0.8, 1.1))); s.turnMul = 2.4; s.coilTime += DT;
    } else s.turnMul = 1;
    if (s.coiledBy >= 0) e.speed *= 0.4;
    moveHead(s, DT, e);
    if (s.coiledBy >= 0) {
      const dx = s.x - this.own.holdX, dy = s.y - this.own.holdY, d = Math.sqrt(dx * dx + dy * dy), lim = 0.35;
      if (d > lim) { s.x = this.own.holdX + (dx / d) * lim; s.y = this.own.holdY + (dy / d) * lim; }
    }
    const diff = s.targetLength - s.length, g = SNAKE.lengthGrowRate * DT;
    s.length += diff > g ? g : diff < -g * 1.6 ? -g * 1.6 : diff;
  }

  // ---------------------------------------------------------------- every frame

  /** `input` is what the player wants right now. Fills `events` for this frame. */
  frame(dt: number, input: PlayerInput): void {
    const ev = this.events; ev.clear();
    for (let i = 0; i < this.soon.count; i++) { const e = this.soon.items[i]!; ev.add(e.type, e.a, e.b, e.x, e.y, e.v, e.k); }
    this.soon.clear();
    if (!this.ready) return;
    this.silence += dt; this.clock += dt; this.played = this.phase === 'arena' ? this.clock : this.played;
    for (const z of this.zones) if (z.timer > 0) z.timer -= dt;
    this.serverTick += dt * TICK_RATE;
    this.runAhead(dt, input);
    // Never backwards, and never far beyond what we know.
    const seen = this.viewTick;
    this.viewTick = Math.min(Math.max(this.viewTick, this.serverTick - BEHIND), this.newest + 4);
    this.playQueue();
    for (let i = 0; i < NET.slots; i++) if (this.inView[i]) this.showOther(i, seen);
    this.linkCoils();
    this.showMe(dt);
    this.moveFood(dt);
  }
  private runAhead(dt: number, input: PlayerInput): void {
    if (Number.isFinite(input.angle)) this.lastAngle = packAngle(input.angle);
    this.lastDash = input.dash;
    // Nobody is listening: stand still instead of dreaming on.
    if (this.silence > (this.phase === 'over' ? 0.3 : 1.5)) return;
    const before = clamp(this.headClock - this.headTick, 0, 1);
    this.headClock += dt * TICK_RATE * this.pace;
    const goal = Math.floor(this.headClock), g = this.ghost; let n = 0;
    // A sleeping tab wakes up far behind: skip instead of racing through it.
    if (goal - this.headTick > RING / 2) { this.headTick = goal - 4; this.angles.fill(this.lastAngle); this.dashes.fill(0); }
    const bx = this.prevX + (g.x - this.prevX) * before, by = this.prevY + (g.y - this.prevY) * before;
    while (this.headTick < goal) {
      this.headTick++; n++;
      const k = this.headTick & (RING - 1); this.angles[k] = this.lastAngle; this.dashes[k] = this.lastDash ? 1 : 0;
      if (!g.alive) continue;
      // Several steps in one frame: the body must follow the curve, not the shortcut.
      if (n > 1 && this.me.alive) this.me.moveTo(g.x + this.offX, g.y + this.offY);
      this.live(this.headTick);
    }
    if (n === 0) return;
    if (this.leapt) { const f = clamp(this.headClock - this.headTick, 0, 1); this.offX += bx - (this.prevX + (g.x - this.prevX) * f); this.offY += by - (this.prevY + (g.y - this.prevY) * f); this.leapt = false; }
    if (g.alive && g.dashing && !this.wasDashing) this.events.add('dash', this.meId, -1, g.x, g.y, g.size);
    this.wasDashing = g.alive && g.dashing;
    const m = this.msg; m.round = this.number; m.tick = this.headTick; m.want = this.want; m.gap = this.gap; m.count = Math.min(NET.inputMax, n + NET.inputRepeat - 1);
    for (let i = 0; i < m.count; i++) { const k = (this.headTick - i) & (RING - 1), q = m.inputs[i]!; q.angle = this.angles[k]!; q.dash = this.dashes[k] === 1; }
    writeInput(this.out, m); this.stats.bytesOut += this.out.n;
    this.send(this.out.take());
  }
  private showMe(dt: number): void {
    const s = this.me, g = this.ghost; if (!s.alive || !g.alive) return;
    const k = Math.exp(-dt * 11), f = clamp(this.headClock - this.headTick, 0, 1); this.offX *= k; this.offY *= k; this.offA *= k;
    s.heading = wrap(this.prevA + wrap(g.heading - this.prevA) * f + this.offA); s.desired = g.desired;
    s.setSize(g.size); s.length = g.length; s.dashing = g.dashing; s.stun = g.stun; s.presence = 1;
    s.coilTarget = g.coilTarget; s.coilTime = g.coilTime; s.coilThin = g.coilThin; s.coilCx = g.coilCx; s.coilCy = g.coilCy; s.coilR = g.coilR; s.coilDir = g.coilDir;
    if (s.hurtFlash > 0) s.hurtFlash -= dt; if (s.spawnProtect > 0) s.spawnProtect -= dt;
    s.moveTo(this.prevX + (g.x - this.prevX) * f + this.offX, this.prevY + (g.y - this.prevY) * f + this.offY);
  }
  private playQueue(): void {
    let keep = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i]!;
      if (q.tick > this.viewTick) { this.queue[keep++] = q; continue; }
      this.spare.push(q);
      if (q.kind === 'event') { this.events.add(q.type, q.id, q.b, q.x, q.y, q.v, q.k); continue; }
      const s = this.snakes[q.id]!;
      if (q.kind === 'leave') { this.inView[q.id] = 0; s.hidden = true; s.dashing = false; s.coilTarget = -1; s.length = 1; if (q.dead) s.alive = false; continue; }
      layBody(s, q.xs, q.ys, q.n, q.heading); s.setSize(q.size, true); s.length = q.length; s.alive = true; s.hidden = false; s.presence = 1; s.hurtFlash = 0; s.stun = 0; s.coilTarget = -1;
      this.inView[q.id] = 1; this.gen[q.id] = q.gen;
    }
    this.queue.length = keep;
  }
  private showOther(i: number, seen: number): void {
    const s = this.snakes[i]!, t = this.tracks[i]!, gen = this.gen[i]! & 7, at = this.viewTick;
    let a = -1, b = -1;
    for (let n = 0, k = t.at; n < SAMPLES; n++, k = (k + SAMPLES - 1) % SAMPLES) {
      if (t.tick[k]! < 0 || t.gen[k] !== gen) { if (a < 0 && b < 0) continue; break; }
      if (t.tick[k]! > at) b = k; else { a = k; break; }
    }
    if (a < 0) return;
    const ta = t.tick[a]!;
    if (at - ta > 30 || (b >= 0 && t.tick[b]! - ta > 12)) return;
    let x = t.x[a]!, y = t.y[a]!, h = t.a[a]!, size = t.size[a]!, len = t.len[a]!, rise = t.rise[a]!, squeeze = t.squeeze[a]!;
    if (b >= 0) {
      const f = (at - ta) / (t.tick[b]! - ta);
      x += (t.x[b]! - x) * f; y += (t.y[b]! - y) * f; h = wrap(h + wrap(t.a[b]! - h) * f); size += (t.size[b]! - size) * f; len += (t.len[b]! - len) * f; rise += (t.rise[b]! - rise) * f;
      if (t.prey[b] === t.prey[a]) squeeze += (t.squeeze[b]! - squeeze) * f;
    } else if (at > ta) {
      // The next snapshot is late: keep going straight for a moment.
      const d = Math.min(at - ta, 4) * DT * SNAKE.speed * (t.flags[a]! & Flag.dashing ? SNAKE.dashFactor : t.flags[a]! & (Flag.coiled | Flag.stunned) ? 0.3 : 1);
      x += Math.cos(h) * d; y += Math.sin(h) * d;
    }
    const fl = t.flags[a]!;
    s.setSize(size); s.length = len; s.heading = h; s.presence = rise; s.dashing = (fl & Flag.dashing) !== 0; s.hurtFlash = fl & Flag.hurt ? 0.2 : 0; s.stun = fl & Flag.stunned ? 0.2 : 0; s.spawnProtect = fl & Flag.safe ? 0.2 : 0;
    s.coilTarget = t.prey[a]!; s.coilTime = squeeze; s.coilThin = t.thin[a]!;
    // After a slow frame, pass through the known points in between instead of cutting the corner.
    let far = 0; while (far < 8) { const k = (a - far + SAMPLES) % SAMPLES; if (t.tick[k]! <= seen || t.gen[k] !== gen) break; far++; }
    if (far > 1 && seen > 0) for (; far > 0; far--) { const k = (a - far + 1 + SAMPLES) % SAMPLES; s.moveTo(t.x[k]!, t.y[k]!); }
    s.moveTo(x, y);
  }
  private linkCoils(): void {
    for (let i = 0; i < NET.slots; i++) if (i !== this.meId) this.snakes[i]!.coiledBy = -1;
    for (let i = 0; i < NET.slots; i++) { const c = this.snakes[i]!, p = c.coilTarget; if (p >= 0 && p !== this.meId && c.alive) this.snakes[p]!.coiledBy = i; }
    // What holds you is known sooner than it is shown.
    const by = this.me.coiledBy; if (by >= 0) this.snakes[by]!.coilTarget = this.meId;
  }

  private moveFood(dt: number): void {
    const f = this.food, me = this.me, hungry = me.alive && this.phase === 'arena', take = (me.radius + SNAKE.pickup) ** 2;
    let count = 0;
    for (let i = 0; i < NET.slots; i++) if (this.comboFor[i]! > 0 && (this.comboFor[i]! -= dt) <= 0) this.combo[i] = 0;
    for (let i = 0; i < f.cap; i++) {
      const state = this.bite[i]!;
      if (!f.alive[i]) {
        if (state !== Bite.guess || (this.doubt[i]! += dt) < DOUBT) continue;
        f.alive[i] = 1; f.pull[i] = -1; f.x[i] = this.homeX[i]!; f.y[i] = this.homeY[i]!; f.age[i] = 9; this.bite[i] = Bite.wrong; this.stats.wrongBites++;
      }
      count++; f.age[i]! += dt; f.ox[i] = f.x[i]!; f.oy[i] = f.y[i]!;
      if (f.pull[i]! < 0) {
        if (!hungry || state !== Bite.none || (f.kind[i] === FoodKind.remains && f.age[i]! < 0.22)) continue;
        const dx = me.x - f.x[i]!, dy = me.y - f.y[i]!; if (dx * dx + dy * dy >= take) continue;
        f.pull[i] = this.meId; this.bite[i] = Bite.guess; this.doubt[i] = 0;
      }
      const s = this.snakes[f.pull[i]!]!, dx = s.x - f.x[i]!, dy = s.y - f.y[i]!, d = Math.sqrt(dx * dx + dy * dy), v = (SNAKE.foodPullSpeed + (s.dashing ? 8 : 0)) * dt;
      this.doubt[i]! += dt;
      if (d > v + s.radius * 0.5 && s.alive && this.doubt[i]! < 0.8) { f.x[i]! += (dx / d) * v; f.y[i]! += (dy / d) * v; continue; }
      f.alive[i] = 0; this.doubt[i] = 0; if (this.bite[i] !== Bite.guess) this.bite[i] = Bite.none; if (f.golden === i) f.golden = -1;
      if (f.kind[i] === FoodKind.golden || !s.alive) continue;
      const c = ++this.combo[s.id]!; this.comboFor[s.id] = FOOD.comboWindow; s.combo = c;
      this.events.add('eat', s.id, f.kind[i]!, f.x[i]!, f.y[i]!, f.value[i]!, c);
    }
    if (this.comboFor[this.meId]! <= 0) me.combo = 0;
    f.count = count; f.rebuild();
  }
}

/** Fills a snake's path from body points that are BODY_STEP apart. */
function layBody(s: Snake, xs: Float32Array, ys: Float32Array, n: number, heading: number): void {
  s.place(xs[0]!, ys[0]!, heading);
  const cap = s.px.length, last = n - 1, tx = last > 0 ? xs[last]! - xs[last - 1]! : 0, ty = last > 0 ? ys[last]! - ys[last - 1]! : 0;
  for (let k = 1; k < cap; k++) {
    const u = (k * PATH_STEP) / BODY_STEP, i = Math.floor(u), t = u - i, at = (s.head - k + cap) % cap;
    if (i < last) { s.px[at] = xs[i]! + (xs[i + 1]! - xs[i]!) * t; s.py[at] = ys[i]! + (ys[i + 1]! - ys[i]!) * t; } else { s.px[at] = xs[last]! + tx * (u - last); s.py[at] = ys[last]! + ty * (u - last); }
  }
}
