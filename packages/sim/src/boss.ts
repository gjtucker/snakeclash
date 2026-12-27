import { ARENA, BOSS, DT, type AttackId } from '@snake/content';
import { PI, TAU, clamp, datan2, dcos, dsin, wrap } from './dmath.ts';
import type { Round } from './round.ts';
import { SNAKE } from '@snake/content';
import { plainMods, type Snake, type Vec } from './snake.ts';

export type HazardKind = 'circle' | 'line' | 'ring' | 'shot' | 'pool';
/**
 * One danger on the ground. For `warn` seconds it only shows where it will land, then it is live for `life` seconds.
 * circle/pool: disc of radius r. line: from x,y along ang, len long, w half wide, turning at spin once live.
 * ring: radius r changing by grow per second, w thick, with gapN openings of half angle gapW around gapA.
 * shot: disc of radius r flying at vx,vy once live.
 */
export interface Hazard {
  alive: boolean; kind: HazardKind; attack: AttackId; x: number; y: number; r: number; ang: number; len: number; w: number;
  t: number; warn: number; life: number; vx: number; vy: number; spin: number; grow: number; gapA: number; gapW: number; gapN: number;
  /** only a warning: something else does the hitting */
  soft: boolean; live: boolean; id: number;
}
const DEFAULTS = { x: 0, y: 0, r: 1, ang: 0, len: 0, w: 0, warn: 1, life: 0.3, vx: 0, vy: 0, spin: 0, grow: 0, gapA: 0, gapW: 0, gapN: 1, soft: false };
export type HazardInit = Partial<typeof DEFAULTS>;

export class HazardPool {
  readonly items: Hazard[] = [];
  mirror = false;
  private nextId = 1;
  constructor() { for (let i = 0; i < 96; i++) this.items.push({ ...DEFAULTS, alive: false, kind: 'circle', attack: 'charge', t: 0, live: false, id: 0 }); }
  clear(): void { for (const h of this.items) h.alive = false; }
  add(kind: HazardKind, attack: AttackId, o: HazardInit): void {
    this.put(kind, attack, o, false);
    if (this.mirror && !o.soft) this.put(kind, attack, o, true);
  }
  private put(kind: HazardKind, attack: AttackId, o: HazardInit, flip: boolean): void {
    const h = this.items.find((i) => !i.alive); if (!h) return;
    Object.assign(h, DEFAULTS, o);
    h.alive = true; h.kind = kind; h.attack = attack; h.t = 0; h.live = false; h.id = this.nextId++;
    if (flip) { h.x = -h.x; h.ang = PI - h.ang; h.spin = -h.spin; h.vx = -h.vx; h.gapA = PI - h.gapA; }
  }
  /** Is a disc of radius `rad` at x,y inside this hazard `ahead` seconds from now? */
  static covers(h: Hazard, x: number, y: number, rad: number, ahead: number): boolean {
    const t = h.t + ahead - h.warn;
    if (h.soft || t < 0 || t > h.life) return false;
    const dx = x - h.x, dy = y - h.y;
    switch (h.kind) {
      case 'circle': case 'pool': return dx * dx + dy * dy < (h.r + rad) ** 2;
      case 'shot': { const sx = dx - h.vx * t, sy = dy - h.vy * t; return sx * sx + sy * sy < (h.r + rad) ** 2; }
      case 'line': {
        const a = h.ang + h.spin * t, c = dcos(a), s = dsin(a), along = dx * c + dy * s;
        return along > -rad && along < h.len + rad && Math.abs(-dx * s + dy * c) < h.w + rad;
      }
      case 'ring': {
        const d = Math.sqrt(dx * dx + dy * dy);
        if (Math.abs(d - (h.r + h.grow * t)) > h.w + rad) return false;
        const a = datan2(dy, dx), pad = rad / Math.max(d, 1);
        for (let k = 0; k < h.gapN; k++) if (Math.abs(wrap(a - h.gapA - (TAU * k) / h.gapN)) < h.gapW - pad * 0.6) return false;
        return true;
      }
    }
  }
  step(r: Round): void {
    const p = r.snakes[0]!;
    for (const h of this.items) {
      if (!h.alive) continue;
      // A slower round slows the attacks too, or a slowed snake could not outrun them.
      h.t += DT * r.speed;
      if (!h.live && h.t >= h.warn) { h.live = true; if (!h.soft) r.events.add('hazard', h.id, -1, h.x, h.y, h.r, HAZARD_CODE[h.kind]); }
      if (h.t > h.warn + h.life) { h.alive = false; continue; }
      if (r.boss && p.alive && HazardPool.covers(h, p.x, p.y, p.radius * 0.55, 0)) r.boss.hurt(r, p, p.x - h.x, p.y - h.y);
    }
  }
}
export const HAZARD_CODE: Record<HazardKind, number> = { circle: 0, line: 1, ring: 2, shot: 3, pool: 4 };

export type BossState = 'enter' | 'roam' | 'warn' | 'attack' | 'recover' | 'stun' | 'dazed' | 'gone';
export interface WeakPoint { d: number; open: boolean; armor: boolean; /** already lit a second time in this opening */ again: boolean; /** seconds until it lights up again */ back: number }
const v: Vec = { x: 0, y: 0 };

export class BossBrain {
  readonly snake: Snake;
  state: BossState = 'enter';
  clock = 0;
  attack: AttackId;
  attacksDone = 0;
  raging = false;
  /** the player may devour it with the next bite */
  ready = false;
  readonly weak: WeakPoint[] = [];
  /** bites in a row without being hit */
  clean = 0;
  pullX = 0; pullY = 0;
  /** 1 = nothing bitten away yet, 0 = small enough to devour */
  progress = 1;
  private readonly startSize: number; private readonly gate: number;
  private speed = 0; private aim = 0; private rep = 0; private nextAt = 0; private warnT = 1; private splits = 0; private dropT = 0;
  private readonly warnBase: number;

  constructor(r: Round, s: Snake) {
    this.snake = s; this.startSize = s.size; this.gate = r.gateSize;
    this.attack = r.bossDef.attacks[0];
    this.warnBase = r.level.bossWarn;
    for (let i = 0; i < BOSS.weakPoints; i++) this.weak.push({ d: s.length * (0.3 + 0.25 * i), open: false, armor: r.modifier === 'armored', again: false, back: 0 });
    r.hazards.mirror = r.modifier === 'mirrored';
  }
  get exposed(): boolean { return this.state === 'recover' || this.state === 'stun' || this.state === 'dazed'; }

  private hitsBefore = 0;
  /** the last attack did not touch the player */
  dodged = false;
  private go(s: BossState): void { this.state = s; this.clock = 0; }

  step(r: Round): void {
    if (r.phase !== 'boss') { if (r.phase === 'over') this.speed = 0; return; }
    this.clock += DT * r.speed * (r.modifier === 'swift' && this.state === 'roam' ? 1.6 : 1);
    const b = this.snake, p = r.snakes[0]!;
    this.pullX = this.pullY = 0;
    if (r.modifier === 'magnetic' && this.state !== 'enter' && !b.hidden) {
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 5) { this.pullX = (dx / d) * 2; this.pullY = (dy / d) * 2; }
    }
    if (r.modifier === 'frost' && !b.hidden && this.state !== 'enter') {
      this.dropT += DT;
      if (this.dropT > 1.3 && r.zones.length < 7) { this.dropT = 0; b.at(b.length * 0.8, v); r.zones.push({ kind: 'ice', x: v.x, y: v.y, r: 3.4, angle: 0, timer: 0, life: 8 }); }
    }
    this.checkSize(r, p);
    switch (this.state) {
      case 'enter':
        b.presence = clamp(this.clock / 1.6, 0, 1); this.speed = 3;
        if (this.clock > 2.2) this.go('roam');
        break;
      case 'roam':
        this.speed = r.bossDef.speed;
        if (this.clock > BOSS.roamSeconds * (this.raging ? 0.6 : 1)) this.startAttack(r);
        break;
      case 'warn': case 'attack': this.runAttack(r, p); break;
      case 'recover':
        for (const w of this.weak) if (w.back > 0 && (w.back -= DT) <= 0) w.open = true;
        this.speed = r.bossDef.speed * 0.62;
        if (this.clock > r.bossDef.rest * r.level.bossRest * (BOSS.recoverSeconds + (r.modifier === 'armored' ? BOSS.armoredRest : 0) + (this.dodged ? BOSS.cleanSeconds : 0)) * (this.raging ? 0.86 : 1)) { this.close(); this.go('roam'); }
        break;
      case 'stun': this.speed = 0; if (this.clock > BOSS.stunSeconds) { this.close(); this.go('roam'); } break;
      case 'dazed': this.speed = r.bossDef.speed * 0.45; break;
      case 'gone': this.speed = 0;
    }
  }

  private checkSize(r: Round, p: Snake): void {
    const span = Math.max(this.startSize - this.gate, this.startSize * 0.05);
    this.progress = clamp((this.snake.size - p.size) / span, 0, 1);
    if (!this.raging && this.progress < BOSS.enrageAt && this.attacksDone > 0) { this.raging = true; r.events.add('bossRage', this.snake.id, -1, this.snake.x, this.snake.y); }
    if (!this.ready && this.snake.size < p.size && this.attacksDone > 0 && this.state !== 'warn' && this.state !== 'attack') {
      this.ready = true; r.hazards.clear(); this.snake.hidden = false; this.go('dazed'); this.open(true);
      r.events.add('bossReady', this.snake.id, -1, this.snake.x, this.snake.y);
    }
    if (r.modifier === 'splitting' && this.splits < 2 && this.progress < (this.splits ? 0.33 : 0.72) && !this.ready) { this.splits++; this.split(r, p); }
  }
  private split(r: Round, p: Snake): void {
    const b = this.snake;
    for (let i = 0; i < 2; i++) {
      const m = r.snakes[r.minionBase + (this.splits - 1) * 2 + i]!;
      b.at(b.length * (0.5 + i * 0.4), v);
      r.gen[m.id]!++;
      m.alive = true; m.presence = 0; m.leaving = false; m.hidden = false; m.brain = 'minion'; m.name = ''; m.skin = b.skin; m.mods = plainMods();
      m.setSize(p.size * 0.3, true); m.startSize = m.size; m.speedMul = 0.82; m.skill = 0.6; m.thinkAt = 0; m.spawnProtect = 0.8;
      m.place(v.x, v.y, b.heading + (i ? 1.6 : -1.6));
    }
    r.events.add('bossSplit', b.id, -1, b.x, b.y);
  }
  /** Once it rages, one weak point always rests, so finding the glowing ones matters. */
  private open(all = false): void { const rest = this.attacksDone % this.weak.length; this.weak.forEach((w, i) => { w.open = all || !this.raging || i !== rest; }); }
  private close(): void { for (const w of this.weak) { w.open = w.again = false; w.back = 0; } }

  private startAttack(r: Round): void {
    this.attack = r.bossDef.attacks[this.attacksDone % 2]!;
    this.rep = 0; this.nextAt = 0;
    this.warnT = (this.raging ? BOSS.enragedWarnSeconds : BOSS.warnSeconds) * this.warnBase * (r.modifier === 'swift' ? 0.88 : r.modifier === 'mirrored' ? BOSS.mirroredWarn : 1);
    this.hitsBefore = r.hits;
    this.go('warn');
    r.events.add('bossWarn', this.snake.id, -1, this.snake.x, this.snake.y, this.warnT / r.speed, this.attacksDone % 2);
  }
  private finishAttack(r: Round): void {
    this.attacksDone++; this.snake.hidden = false; this.dodged = r.hits === this.hitsBefore;
    this.go('recover'); this.open();
    r.events.add('bossOpen', this.snake.id, -1, this.snake.x, this.snake.y);
  }

  /** `t` runs from the start of the warning. Every hazard carries its own warning time. */
  private runAttack(r: Round, p: Snake): void {
    const b = this.snake, W = this.warnT, t = this.clock, rage = this.raging, hz = r.hazards, a = this.attack, rng = r.rng;
    const more = rage ? 1 : 0;
    if (this.state === 'warn' && t >= W) { this.state = 'attack'; r.events.add('bossAttack', b.id, -1, b.x, b.y, 0, this.attacksDone % 2); }
    const toP = datan2(p.y - b.y, p.x - b.x);
    const px = p.x + dcos(p.heading) * 9 * 0.5, py = p.y + dsin(p.heading) * 9 * 0.5;
    const every = (count: number, gap: number, tail: number, f: (k: number) => void): void => {
      if (this.rep < count && t >= this.nextAt) { f(this.rep); this.rep++; this.nextAt += gap; }
      else if (this.rep >= count && t >= this.nextAt - gap + tail) this.finishAttack(r);
    };
    const inside = (x: number, y: number, m: number): Vec => {
      const d = Math.sqrt(x * x + y * y), lim = r.edge - m; if (d > lim) { x *= lim / d; y *= lim / d; } v.x = x; v.y = y; return v;
    };
    this.speed = r.bossDef.speed * 0.5;
    switch (a) {
      case 'charge': {
        const w = W * (this.rep > 1 ? 0.72 : 1), run = 1.0, since = t - (this.nextAt - w - run - 0.15);
        every(3 + more, 0, 0.001, () => {
          this.aim = toP; const ww = W * (this.rep > 0 ? 0.72 : 1);
          hz.add('line', a, { x: b.x, y: b.y, ang: toP, len: 66, w: b.radius, warn: ww, life: 0.2, soft: true });
          this.nextAt += ww + run + 0.15; if (this.rep > 0) r.events.add('bossWarn', b.id, -1, b.x, b.y, ww, 2);
        });
        this.speed = since < w ? 0.6 : 31;
        break;
      }
      case 'burrow': {
        const n = 3 + more;
        this.speed = 0;
        b.hidden = !(this.rep >= n && t >= this.nextAt - 1.0 + W);
        every(n, 1.0, W + 0.35, (k) => {
          const q = inside(k === 0 ? p.x : px, k === 0 ? p.y : py, 5);
          hz.add('circle', a, { x: q.x, y: q.y, r: 4.3, warn: W, life: 0.35 });
          if (k === n - 1) b.place(q.x, q.y, datan2(-q.y, -q.x));
        });
        break;
      }
      case 'shards':
        this.speed = 2;
        every(3 + more, 0.8, W + 0.9, (k) => {
          const n = 5 + more * 2;
          for (let i = 0; i < n; i++) {
            const g = toP + (i - (n - 1) / 2 + (k % 2 ? 0.5 : 0)) * 0.36;
            hz.add('shot', a, { x: b.x, y: b.y, r: 0.75, ang: g, warn: k ? 0.7 : W, life: 3.6, vx: dcos(g) * 13, vy: dsin(g) * 13 });
          }
        });
        break;
      case 'beam':
        this.speed = 0;
        every(1, 0, W + 3.5, () => {
          const s = rng.chance(0.5) ? 1 : -1;
          for (let i = 0; i < 2 + more; i++) hz.add('line', a, { x: b.x, y: b.y, ang: toP + 0.8 * s + (TAU * i) / (2 + more), len: 70, w: 0.8, warn: W + 0.2, life: 3.2, spin: -s * (rage ? 0.5 : 0.42) });
        });
        break;
      case 'vines':
        every(2 + more, 2.5, W + 2.7, () => {
          const q = inside(p.x, p.y, 8);
          hz.add('ring', a, { x: q.x, y: q.y, r: 13, w: 0.75, warn: W, life: 2.5, grow: -4.5, gapA: p.heading + rng.range(-1.7, 1.7), gapW: rage ? 0.62 : 0.75, gapN: 1 });
        });
        break;
      case 'mortar':
        every(3 + more, 0.9, W + 0.6, (k) => {
          for (let i = 0; i < 6; i++) {
            const g = rng.range(0, TAU), d = i ? rng.range(5, 15) : 0, q = inside((k % 2 ? p.x : px) + dcos(g) * d, (k % 2 ? p.y : py) + dsin(g) * d, 2);
            hz.add('circle', a, { x: q.x, y: q.y, r: 2.7, warn: W + 0.1, life: 0.3 });
            if (i > 0 && i < 3) hz.add('pool', a, { x: q.x, y: q.y, r: 1.8, warn: W + 0.4, life: 2.6 });
          }
        });
        break;
      case 'gears':
        this.speed = r.bossDef.speed * 0.8;
        every(1, 0, W + 4.9, () => {
          // Two hands, slower at the rim than a snake swims: with three quick ones there was no way out near the edge.
          const n = 2, s = rng.chance(0.5) ? 1 : -1, off = datan2(p.y, p.x) + PI / n;
          for (let i = 0; i < n; i++) hz.add('line', a, { x: 0, y: 0, ang: off + (TAU * i) / n, len: ARENA.bossRadius, w: 1.0, warn: W + 0.3, life: 4.6, spin: s * 0.27 });
        });
        break;
      case 'pistons':
        this.speed = 2;
        every(3 + more, 1.3, W + 0.6, (k) => {
          if (k === 0) this.aim = rng.range(0, PI);
          const c = dcos(this.aim), s = dsin(this.aim), R = ARENA.bossRadius, w = R / 4;
          for (let i = k % 2; i < 8; i += 2) {
            const o = -R + w * (i + 0.5);
            hz.add('line', a, { x: -c * R - s * o, y: -s * R + c * o, ang: this.aim, len: R * 2, w: w * 0.3, warn: k ? 1.35 : W + 0.15, life: 0.35 });
          }
        });
        break;
      case 'lightning':
        every(3 + more, 0.85, W + 0.5, (k) => {
          for (let i = 0; i < 7; i++) {
            const g = rng.range(0, TAU), d = i ? rng.range(5, 20) : 0, q = inside((k ? px : p.x) + dcos(g) * d, (k ? py : p.y) + dsin(g) * d, 1);
            hz.add('circle', a, { x: q.x, y: q.y, r: 2.6, warn: W, life: 0.25 });
          }
        });
        break;
      case 'gust': {
        this.speed = 1;
        const d = Math.max(1, Math.sqrt((p.x - b.x) ** 2 + (p.y - b.y) ** 2));
        if (t > W) { this.pullX += ((p.x - b.x) / d) * 2.6; this.pullY += ((p.y - b.y) / d) * 2.6; }
        every(3 + more, 1.05, W + 2.6, () => hz.add('ring', a, { x: b.x, y: b.y, r: 2, w: 0.7, warn: W, life: 3.2, grow: 11, gapA: toP + rng.range(-0.9, 0.9), gapW: 0.52, gapN: 3 }));
        break;
      }
      case 'lava':
        this.speed = t < W ? 2 : r.bossDef.speed * 1.12;
        this.aim = toP;
        if (this.rep === 0) { this.rep = 1; hz.add('circle', a, { x: b.x, y: b.y, r: 4, warn: W, life: 0.2, soft: true }); this.nextAt = W; }
        if (t >= this.nextAt && t < W + 3.4) { this.nextAt += 0.17; hz.add('pool', a, { x: b.x, y: b.y, r: 2.7, warn: 0.6, life: 2.4 + more * 0.6 }); }
        if (t > W + 3.5) this.finishAttack(r);
        break;
      case 'meteors':
        every(3 + more, 0.95, W + 0.7, (k) => {
          for (let i = 0; i < 5; i++) {
            const g = rng.range(0, TAU), d = i ? rng.range(5, 17) : 0, q = inside((k ? px : p.x) + dcos(g) * d, (k ? py : p.y) + dsin(g) * d, 2);
            hz.add('circle', a, { x: q.x, y: q.y, r: i ? rng.range(2.2, 3.6) : 3.2, warn: W + 0.15, life: 0.35 });
          }
        });
        break;
    }
  }

  /** Boss bodies are driven here instead of by player movement. */
  move(r: Round): void {
    const b = this.snake, p = r.snakes[0]!;
    if (this.speed <= 0 || b.hidden) return;
    const charging = this.state === 'attack' && this.attack === 'charge' && this.speed > 20;
    let want: number;
    if (this.attack === 'charge' && (this.state === 'warn' || this.state === 'attack')) want = this.aim;
    else if (this.attack === 'lava' && this.state === 'attack') want = this.aim;
    else {
      // Circle the middle, leaning toward the player's side.
      const a = datan2(b.y, b.x), d = Math.sqrt(b.x * b.x + b.y * b.y), goal = this.state === 'recover' || this.state === 'dazed' ? 15 : 17;
      want = a + PI / 2 + clamp((d - goal) * 0.13, -1, 1.2);
      if (this.state === 'roam') want = datan2(p.y - b.y, p.x - b.x) * 0 + want;
    }
    const mul = r.speed * (r.modifier === 'swift' && !charging ? 1.2 : 1);
    const turn = (this.attack === 'charge' && this.state !== 'recover' ? 7 : this.attack === 'lava' && this.state === 'attack' ? 1.7 : 1.9) * DT;
    b.heading = wrap(b.heading + clamp(wrap(want - b.heading), -turn, turn));
    const s = this.speed * mul * DT;
    let nx = b.x + dcos(b.heading) * s, ny = b.y + dsin(b.heading) * s;
    const d = Math.sqrt(nx * nx + ny * ny), lim = r.edge - b.radius;
    if (d > lim) { nx *= lim / d; ny *= lim / d; if (charging) { this.speed = 0; } }
    b.moveTo(nx, ny);
  }

  // ---------------------------------------------------------------- meeting the player

  touch(r: Round, h: Snake, dist: number, bx: number, by: number): void {
    if (h.kind !== 'player' || r.phase !== 'boss' || this.state === 'gone') return;
    let nx = h.x - bx, ny = h.y - by; const d = Math.sqrt(nx * nx + ny * ny) || 1; nx /= d; ny /= d;
    if (this.state === 'enter') { r.knock(h, nx, ny, 12); return; }
    if (this.ready) { this.devoured(r, h); return; }
    if (this.exposed) {
      for (const w of this.weak) {
        if (!w.open || Math.abs(w.d - dist) > 2.7) continue;
        w.open = false; if (this.dodged && !w.again) { w.again = true; w.back = BOSS.againSeconds; }
        if (w.armor) { w.armor = false; w.open = false; r.events.add('bossCrack', h.id, this.snake.id, bx, by); }
        else {
          const cut = h.size * r.level.biteShare; this.clean++;
          this.snake.size = Math.max(1, this.snake.size - cut); r.bites++;
          r.events.add('bossBite', h.id, this.snake.id, bx, by, cut);
        }
        r.knock(h, nx, ny, 9); h.bumpProtect = Math.max(h.bumpProtect, 0.55);
        return;
      }
    }
    const rushing = this.state === 'attack' && ((this.attack === 'charge' && this.speed > 20) || this.attack === 'lava') && dist < 14;
    if (rushing || (dist === 0 && !this.exposed)) { this.hurt(r, h, nx, ny); return; }
    if (r.modifier === 'thorned' && !this.exposed) { if (h.bumpProtect <= 0) this.hitsBefore++; this.hurt(r, h, nx, ny, BOSS.thornShare); return; }
    h.x = bx + nx * (h.radius * 0.82 + this.snake.radiusAt(dist) * 0.9); h.y = by + ny * (h.radius * 0.82 + this.snake.radiusAt(dist) * 0.9);
    const dot = dcos(h.heading) * nx + dsin(h.heading) * ny;
    if (dot < 0) h.heading = datan2(dsin(h.heading) - dot * ny * 1.1, dcos(h.heading) - dot * nx * 1.1);
  }

  hurt(r: Round, h: Snake, nx: number, ny: number, share: number = r.level.hitShare): void {
    if (h.bumpProtect > 0 || h.spawnProtect > 0 || r.phase !== 'boss' || this.ready) return;
    const d = Math.sqrt(nx * nx + ny * ny) || 1, lost = h.size * share;
    h.setSize(h.size - lost); h.bumpProtect = BOSS.hitProtect; h.hurtFlash = 0.6; r.hits++; this.clean = 0;
    h.kx = (nx / d) * 11; h.ky = (ny / d) * 11;
    r.releaseCoil(h, 'coilEnd');
    r.events.add('bossHit', this.snake.id, h.id, h.x, h.y, lost);
  }

  /** The player closed a coil around the boss's head. */
  stunned(r: Round, by: Snake): void {
    this.snake.size = Math.max(1, this.snake.size * (1 - BOSS.coilStunShare));
    if (this.ready) return;
    if (this.state === 'warn' || this.state === 'attack') this.attacksDone++;
    r.hazards.clear(); this.snake.hidden = false;
    this.go('stun'); this.open(true);
    r.events.add('bossStun', by.id, this.snake.id, this.snake.x, this.snake.y);
  }

  private devoured(r: Round, h: Snake): void {
    const b = this.snake;
    this.go('gone');
    r.events.add('bossDevour', h.id, b.id, b.x, b.y, b.size);
    r.grow(h, b.size * 0.6, false); h.kills++;
    b.alive = false;
    for (let i = 0; i < 4; i++) { const m = r.snakes[r.minionBase + i]!; if (m.alive) m.leaving = true; }
    r.end(true, 'won', h.id);
  }
}
export const FULL_SPEED = SNAKE.speed;
