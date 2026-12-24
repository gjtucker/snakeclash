import { COIL, SNAKE } from '@snake/content';
import { PI, dcos, dsin } from './dmath.ts';
import { lengthOf, radiusOf, turnRateOf } from './formulas.ts';

export const PATH_STEP = 0.3;
const CAP = 512;
const MASK = CAP - 1;

export type SnakeKind = 'player' | 'bot' | 'wave' | 'minion' | 'boss';
export type BrainKind = 'grazer' | 'hunter' | 'coward' | 'crown' | 'coiler' | 'pilot' | 'wave' | 'minion' | 'sleepy' | 'none';

export interface Vec { x: number; y: number }

/** What the growth packs, grit and boosters do to one snake. */
export interface Mods { food: number; all: number; magnet: number; burn: number; shield: number; frenzyUntil: number; lureUntil: number }
export function plainMods(): Mods { return { food: 1, all: 1, magnet: 0, burn: 1, shield: 0, frenzyUntil: 0, lureUntil: 0 }; }

export class Snake {
  id = 0;
  kind: SnakeKind = 'bot';
  /** index into RoundConfig.players, or -1 */
  player = -1;
  name = '';
  skin = '';
  alive = true;
  /** 0..1 rising out of or sinking into the ground; 1 = fully present */
  presence = 1;
  leaving = false;

  x = 0; y = 0; heading = 0;
  /** distance the head travelled in the last step, for render interpolation */
  moved = 0;
  size = 100; startSize = 100; peak = 100;
  radius = 0.6; length = 15; targetLength = 15;
  /** fixed body for bosses */
  fixedBody = false;
  speedMul = 1; turnMul = 1;
  kx = 0; ky = 0;

  desired = 0; wantDash = false; dashing = false; dashLatch = false;
  mods: Mods = plainMods();

  // timers in seconds, counting down
  spawnProtect = 0; bumpProtect = 0; biteProtect = 0; coilCooldown = 0; stun = 0; hurtFlash = 0; nearCooldown = 0;
  /** counts down while somebody has nearly closed a loop around this bot */
  snare = 0;
  hidden = false;

  // coil: what this snake is wrapping
  coilTarget = -1; coilTime = 0; coilDir = 1; coilCx = 0; coilCy = 0; coilR = 0;
  /** angle of the thin point, seen from the loop center */
  coilThin = 0;
  /** strongest winding around any head right now, 0..1 of what is needed */
  winding = 0; windingTarget = -1;
  // coil: who is wrapping this snake
  coiledBy = -1; strain = 0;

  combo = 0; comboTimer = 0;
  crownTime = 0; kills = 0; coils = 0; eaten = 0;
  /** share of a rival's size that came from catching up with the King; it is no food for whoever eats the rival */
  puff = 0;
  answer = -1; hostile = false;
  respawn = 0;

  brain: BrainKind = 'none';
  skill = 0.5;
  thinkAt = 0; goalX = 0; goalY = 0; goalId = -1; mood = 0; noise = 0; lapse = 0; dashHold = 0;

  readonly px = new Float32Array(CAP);
  readonly py = new Float32Array(CAP);
  head = 0;
  /** distance from the head back to the newest stored point */
  rem = 0;

  place(x: number, y: number, heading: number): void {
    this.x = x; this.y = y; this.heading = this.desired = heading; this.moved = 0; this.kx = this.ky = 0;
    const c = dcos(heading), s = dsin(heading);
    this.head = MASK; this.rem = 0;
    for (let i = 0; i < CAP; i++) { this.px[MASK - i] = x - c * i * PATH_STEP; this.py[MASK - i] = y - s * i * PATH_STEP; }
  }
  setSize(rel: number, snap = false): void {
    this.size = rel < 1 ? 1 : rel;
    if (this.size > this.peak) this.peak = this.size;
    if (this.fixedBody) return;
    this.radius = radiusOf(this.size);
    this.targetLength = lengthOf(this.size);
    if (snap) this.length = this.targetLength;
  }
  get turnRate(): number { return turnRateOf(this.size) * this.turnMul; }

  /** Moves the head and records the path between the old and the new spot. */
  moveTo(nx: number, ny: number): void {
    const dx = nx - this.x, dy = ny - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    this.moved = dist;
    if (dist < 1e-9) return;
    let next = PATH_STEP - this.rem;
    while (next <= dist) {
      const t = next / dist;
      this.head = (this.head + 1) & MASK;
      this.px[this.head] = this.x + dx * t; this.py[this.head] = this.y + dy * t;
      next += PATH_STEP;
    }
    this.rem = dist - (next - PATH_STEP);
    this.x = nx; this.y = ny;
  }
  /** Point at distance `d` behind the head, measured along the path. */
  at(d: number, out: Vec): Vec {
    if (d <= this.rem) {
      const t = this.rem < 1e-6 ? 0 : d / this.rem;
      out.x = this.x + (this.px[this.head]! - this.x) * t; out.y = this.y + (this.py[this.head]! - this.y) * t;
      return out;
    }
    const k = (d - this.rem) / PATH_STEP;
    let i = Math.floor(k);
    if (i > CAP - 2) i = CAP - 2;
    const t = k - i, a = (this.head - i) & MASK, b = (a - 1) & MASK;
    out.x = this.px[a]! + (this.px[b]! - this.px[a]!) * t; out.y = this.py[a]! + (this.py[b]! - this.py[a]!) * t;
    return out;
  }
  /** Body radius at a distance behind the head: full for most of the body, slim at the tail. */
  radiusAt(d: number): number {
    const t = d / this.length;
    return t < 0.6 ? this.radius : this.radius * (1 - 0.72 * (t - 0.6) / 0.4);
  }
}

export interface MoveEnv { speed: number; turn: number; driftX: number; driftY: number; edge: number }

/** The one movement rule. The server, the browser and online prediction all call this. */
export function moveHead(s: Snake, dt: number, env: MoveEnv): void {
  let d = s.desired - s.heading;
  d -= 2 * PI * Math.floor((d + PI) / (2 * PI));
  const max = s.turnRate * env.turn * dt;
  s.heading += d > max ? max : d < -max ? -max : d;
  if (s.heading > PI) s.heading -= 2 * PI; else if (s.heading < -PI) s.heading += 2 * PI;
  const v = SNAKE.speed * s.speedMul * env.speed * (s.dashing ? SNAKE.dashFactor : 1) * (s.stun > 0 ? 0.25 : 1) * (s.snare > 0 ? COIL.snareSpeed : 1);
  const c = dcos(s.heading), sn = dsin(s.heading);
  let nx = s.x + (c * v + s.kx + env.driftX) * dt, ny = s.y + (sn * v + s.ky + env.driftY) * dt;
  s.kx *= 0.86; s.ky *= 0.86;
  const lim = env.edge - s.radius, r2 = nx * nx + ny * ny;
  if (r2 > lim * lim) {
    const r = Math.sqrt(r2), ux = nx / r, uy = ny / r;
    // Soft wall: keep the part of the motion that runs along the rim and turn the head with it.
    const cross = ux * sn - uy * c;
    const side = cross >= 0 ? 1 : -1;
    const tx = -uy * side, ty = ux * side;
    nx = s.x + tx * v * dt; ny = s.y + ty * v * dt;
    const q = Math.sqrt(nx * nx + ny * ny);
    if (q > lim) { const pull = Math.max(lim, q - 14 * dt) / q; nx *= pull; ny *= pull; }
    const outward = c * ux + sn * uy;
    if (outward > 0) s.heading += side * Math.min(outward, 1) * 9 * dt;
  }
  s.moveTo(nx, ny);
}
