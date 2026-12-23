import { Shape, type Burst, type Fx } from './fx.ts';

/** Colors alternate between the two; `every` = particles per second at normal speed. */
interface Recipe { shape: number; a: number; b: number; size: number; life: number; every: number; up?: number; gravity?: number; drag?: number; grow?: number; spread?: number; /** second kind of particle, one out of `mixEvery` */ mix?: number; mixEvery?: number; }
const R: Readonly<Record<string, Recipe>> = {
  crumbs: { shape: Shape.dot, a: 0xd9a05a, b: 0x8a5228, size: 0.13, life: 0.75, every: 11, up: 1.6, gravity: 9, spread: 0.3 },
  dust: { shape: Shape.puff, a: 0xf3e3c4, b: 0xe2cda6, size: 0.42, life: 0.7, every: 7, up: 0.5, grow: 0.9, spread: 0.2 },
  gilt: { shape: Shape.square, a: 0xffc53a, b: 0xfff0b0, size: 0.13, life: 0.8, every: 12, up: 1.5, gravity: 4, spread: 0.35, mix: Shape.spark, mixEvery: 4 },
  notes: { shape: Shape.note, a: 0x2b2430, b: 0xc8364a, size: 0.27, life: 0.9, every: 4.5, up: 1.3, drag: 1.5, spread: 0.3 },
  confetti: { shape: Shape.square, a: 0xff5a5f, b: 0x2fb7a6, size: 0.14, life: 0.8, every: 13, up: 2.2, gravity: 7, spread: 0.4 },
  petals: { shape: Shape.leaf, a: 0xffa9c4, b: 0xffe3ea, size: 0.22, life: 0.9, every: 7, up: 1.1, gravity: 2.2, spread: 0.4 },
  leaves: { shape: Shape.leaf, a: 0x5fb04a, b: 0xb9dd6a, size: 0.22, life: 0.9, every: 7, up: 1.1, gravity: 2.4, spread: 0.4 },
  snowflakes: { shape: Shape.flake, a: 0xffffff, b: 0xa9dcf5, size: 0.23, life: 0.9, every: 7, up: 0.8, gravity: 1.2, spread: 0.45 },
  bubbles: { shape: Shape.ring, a: 0xe6fbff, b: 0x8fe0f0, size: 0.3, life: 0.9, every: 7, up: 1.3, drag: 1.2, spread: 0.4 },
  cinders: { shape: Shape.dot, a: 0xff8a2a, b: 0xffd05a, size: 0.11, life: 0.8, every: 12, up: 1.9, drag: 1.4, spread: 0.35, mix: Shape.puff, mixEvery: 5 },
  sparks: { shape: Shape.spark, a: 0x8fe8ff, b: 0xffe48a, size: 0.26, life: 0.45, every: 9, up: 1.4, gravity: 5, spread: 0.35 },
  raindrops: { shape: Shape.drop, a: 0x4fb2ea, b: 0xbfe8ff, size: 0.17, life: 0.6, every: 9, up: 2.2, gravity: 10, spread: 0.4, mix: Shape.ring, mixEvery: 4 },
  hearts: { shape: Shape.heart, a: 0xff5a78, b: 0xffb0c2, size: 0.2, life: 0.9, every: 5.5, up: 1.1, drag: 1.5, spread: 0.3 },
  feathers: { shape: Shape.leaf, a: 0xfff6e4, b: 0x59cdb8, size: 0.25, life: 0.9, every: 5.5, up: 0.9, gravity: 1.4, spread: 0.4 },
  steam: { shape: Shape.puff, a: 0xffffff, b: 0xe9eef2, size: 0.5, life: 0.9, every: 7, up: 1.2, grow: 1.1, spread: 0.2 },
  lanterns: { shape: Shape.dot, a: 0xffc65a, b: 0xff9a4a, size: 0.18, life: 0.9, every: 4.5, up: 1.1, drag: 1.2, spread: 0.45, mix: Shape.puff, mixEvery: 3 },
  silk: { shape: Shape.ring, a: 0xffd9e4, b: 0xe8b04a, size: 0.55, life: 0.65, every: 5, up: 0.5, grow: 0.9, spread: 0.15 },
  stardust: { shape: Shape.star, a: 0xffe28a, b: 0xffffff, size: 0.2, life: 0.9, every: 8, up: 0.9, gravity: 1, spread: 0.45, mix: Shape.spark, mixEvery: 3 },
  comet: { shape: Shape.puff, a: 0x9fd8ff, b: 0xfff0c0, size: 0.46, life: 0.65, every: 12, grow: 0.6, spread: 0.12, mix: Shape.spark, mixEvery: 3 },
  aurora: { shape: Shape.puff, a: 0x5ff0c0, b: 0xb894ff, size: 0.55, life: 0.9, every: 9, up: 0.5, grow: 0.8, spread: 0.3 },
};
export const TRAIL_IDS: readonly string[] = Object.keys(R);

/** Per snake: how much of the next particle has built up. */
export interface TrailState { acc: number; n: number }
export const trailState = (): TrailState => ({ acc: 0, n: 0 });

/** Drops small, short-lived bits behind a tail. All trails go through the shared particle draw call. */
export class TrailRenderer {
  private readonly o: Burst = { x: 0, y: 0, z: 0, n: 1, color: 0, color2: 0, speed: 0, size: 0, life: 0, shape: 0 };
  private readonly fx: Fx;
  constructor(fx: Fx) { this.fx = fx; }
  /** x, z = tail end; heading = the way the tail is travelling, so bits fly off the other way. */
  emit(trailId: string, x: number, z: number, heading: number, radius: number, moving: boolean, dashing: boolean, dt: number, seedState: TrailState): void {
    const r = R[trailId]; if (!r) return;
    if (!moving) { seedState.acc = 0; return; }
    seedState.acc = Math.min(3, seedState.acc + dt * r.every * (dashing ? 1.7 : 1) * this.fx.amount);
    // Bigger snakes leave bigger bits, but never big enough to cover food.
    const k = 0.75 + Math.min(1.1, radius * 0.45), o = this.o;
    while (seedState.acc >= 1) {
      seedState.acc--; const n = seedState.n++, odd = r.mix !== undefined && n % r.mixEvery! === 0, shape = odd ? r.mix! : r.shape;
      o.shape = shape; o.color = n % 2 ? r.a : r.b; o.color2 = o.color;
      o.x = x; o.z = z; o.y = 0.22 + radius * 0.12; o.spread = (r.spread ?? 0) * radius + 0.05;
      const puff = shape === Shape.puff && r.shape !== Shape.puff;
      o.size = (puff ? 0.34 : odd ? r.size * 1.3 : r.size) * k * (shape === Shape.puff ? 1 : 1.35); o.life = r.life; o.speed = 0.7; o.up = puff ? 0.4 : r.up ?? 0; o.gravity = puff ? 0 : r.gravity ?? 0; o.drag = r.drag ?? 2.2; o.grow = puff ? 0.8 : r.grow ?? 0;
      // Pictures stand upright, so the big ones start higher or the ground would cut them.
      o.y = Math.max(o.y, o.size * (1 + o.grow) * 0.55);
      o.dirX = -Math.cos(heading); o.dirZ = -Math.sin(heading); o.cone = 1.7;
      this.fx.burst(o);
    }
  }
}
