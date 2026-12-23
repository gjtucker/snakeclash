import { FOOD } from '@snake/content';
import { Grid } from './grid.ts';

export const FoodKind = { pellet: 0, cluster: 1, golden: 2, remains: 3, hot: 4 } as const;

export class Food {
  readonly cap = FOOD.max;
  readonly x = new Float32Array(this.cap); readonly y = new Float32Array(this.cap);
  /** where it was a step ago, for render interpolation */
  readonly ox = new Float32Array(this.cap); readonly oy = new Float32Array(this.cap);
  readonly value = new Float32Array(this.cap);
  readonly kind = new Uint8Array(this.cap);
  /** color seed: 0..255 */
  readonly tint = new Uint8Array(this.cap);
  readonly alive = new Uint8Array(this.cap);
  /** snake id pulling this piece in, or -1 */
  readonly pull = new Int16Array(this.cap).fill(-1);
  /** seconds since it appeared */
  readonly age = new Float32Array(this.cap);
  /** counts reuses of a place in these arrays, so online play can tell a new piece from the old one */
  readonly gen = new Uint8Array(this.cap);
  readonly grid: Grid;
  count = 0; golden = -1;
  private free: Int16Array = new Int16Array(this.cap); private freeN = 0;

  constructor(half: number) {
    this.grid = new Grid(half, 4, this.cap);
    for (let i = this.cap - 1; i >= 0; i--) this.free[this.freeN++] = i;
  }
  add(x: number, y: number, value: number, kind: number, tint: number): number {
    if (this.freeN === 0) return -1;
    const i = this.free[--this.freeN]!;
    this.x[i] = this.ox[i] = x; this.y[i] = this.oy[i] = y; this.value[i] = value; this.kind[i] = kind; this.tint[i] = tint;
    this.alive[i] = 1; this.pull[i] = -1; this.age[i] = 0; this.gen[i]!++; this.count++;
    if (kind === FoodKind.golden) this.golden = i;
    return i;
  }
  remove(i: number): void {
    if (!this.alive[i]) return;
    this.alive[i] = 0; this.count--; this.free[this.freeN++] = i;
    if (this.golden === i) this.golden = -1;
  }
  rebuild(): void {
    this.grid.clear();
    for (let i = 0; i < this.cap; i++) if (this.alive[i]) this.grid.put(i, this.x[i]!, this.y[i]!);
  }
}
