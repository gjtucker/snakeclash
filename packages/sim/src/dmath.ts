/**
 * Deterministic maths. IEEE 754 fixes the result of + - * / and sqrt, but not of sin, cos, atan2 or pow,
 * so everything in the step path uses these versions and gives the same bits on every engine.
 */
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF = PI / 2;

export function dsin(x: number): number {
  x -= TAU * Math.floor((x + PI) / TAU);
  if (x > HALF) x = PI - x;
  else if (x < -HALF) x = -PI - x;
  const y = x * x;
  return x * (1 + y * (-1 / 6 + y * (1 / 120 + y * (-1 / 5040 + y * (1 / 362880 - y / 39916800)))));
}
export function dcos(x: number): number { return dsin(x + HALF); }

function atan01(z: number): number {
  // reduce to |z| <= tan(pi/12), then a short odd series
  let off = 0;
  if (z > 0.2679491924311227) { z = (z * 1.7320508075688772 - 1) / (z + 1.7320508075688772); off = PI / 6; }
  const y = z * z;
  return off + z * (1 + y * (-1 / 3 + y * (1 / 5 + y * (-1 / 7 + y * (1 / 9 - y / 11)))));
}
export function datan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  let a = ay <= ax ? atan01(ay / ax) : HALF - atan01(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}
/** Natural log for x > 0 (range reduction by halving, then atanh series). */
export function dlog(x: number): number {
  let k = 0;
  while (x > 1.5) { x *= 0.5; k++; }
  while (x < 0.75) { x *= 2; k--; }
  const z = (x - 1) / (x + 1), y = z * z;
  return k * 0.6931471805599453 + 2 * z * (1 + y * (1 / 3 + y * (1 / 5 + y * (1 / 7 + y * (1 / 9 + y * (1 / 11 + y / 13))))));
}
export function dlog10(x: number): number { return dlog(x) * 0.4342944819032518; }

export function wrap(a: number): number { return a - TAU * Math.floor((a + PI) / TAU); }
export function clamp(v: number, lo: number, hi: number): number { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

/** sfc32: small, fast, seedable. */
export class Rng {
  private a = 0; private b = 0; private c = 0; private d = 1;
  constructor(seed: number) { this.seed(seed); }
  seed(seed: number): void {
    this.a = 0x9e3779b9 | 0; this.b = seed | 0; this.c = (seed / 4294967296) | 0; this.d = 1;
    for (let i = 0; i < 15; i++) this.next();
  }
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[this.int(list.length)]!; }
}
