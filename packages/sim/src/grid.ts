/** Uniform grid of linked lists over flat arrays: rebuilt every step, never allocates after the first. */
export class Grid {
  readonly size: number; readonly cell: number; readonly half: number;
  readonly first: Int32Array; next: Int32Array; n = 0;
  gx: Float32Array; gy: Float32Array;
  constructor(halfExtent: number, cell: number, cap: number) {
    this.half = halfExtent; this.cell = cell; this.size = Math.ceil((halfExtent * 2) / cell);
    this.first = new Int32Array(this.size * this.size).fill(-1);
    this.next = new Int32Array(cap); this.gx = new Float32Array(cap); this.gy = new Float32Array(cap);
  }
  clear(): void { this.first.fill(-1); this.n = 0; }
  col(x: number): number { const c = Math.floor((x + this.half) / this.cell); return c < 0 ? 0 : c >= this.size ? this.size - 1 : c; }
  /** `i` must be below the capacity given to the constructor. */
  put(i: number, x: number, y: number): void {
    const c = this.col(x) + this.col(y) * this.size;
    this.gx[i] = x; this.gy[i] = y; this.next[i] = this.first[c]!; this.first[c] = i; this.n++;
  }
}
