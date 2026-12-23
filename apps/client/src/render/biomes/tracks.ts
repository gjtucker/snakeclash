import * as THREE from 'three';
import { ARENA } from '@snake/content';
import type { Snake, Vec } from '@snake/sim';

const N = 256, SPAN = (ARENA.radius + 4) * 2, CELL = SPAN / N, SLICES = 6;
const v: Vec = { x: 0, y: 0 };
/** Where snakes have just been: grooves in sand and snow, parted grass. A small map that slowly heals. */
export class Tracks {
  readonly data = new Uint8Array(N * N);
  readonly tex = new THREE.DataTexture(this.data, N, N, THREE.RedFormat);
  /** world -> uv: uv = p * scale + 0.5 */
  static readonly scale = 1 / SPAN;
  private readonly lx = new Float32Array(64).fill(1e9); private readonly ly = new Float32Array(64).fill(1e9);
  private slice = 0; private owed = 0; private readonly heal: number;
  /** @param seconds how long a fresh track stays visible */
  constructor(seconds: number) { this.heal = 255 / seconds; this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true; }
  private stamp(x: number, y: number, r: number, k: number): void {
    const cx = (x + SPAN / 2) / CELL, cy = (y + SPAN / 2) / CELL, q = r / CELL, a0 = Math.max(0, Math.floor(cx - q - 1)), a1 = Math.min(N - 1, Math.ceil(cx + q + 1)), b0 = Math.max(0, Math.floor(cy - q - 1)), b1 = Math.min(N - 1, Math.ceil(cy + q + 1));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const d = Math.sqrt((a + 0.5 - cx) ** 2 + (b + 0.5 - cy) ** 2) / q, w = d > 1.25 ? 0 : d < 0.55 ? 1 : 1 - (d - 0.55) / 0.7, i = b * N + a, n = w * k * 255;
      if (n > this.data[i]!) this.data[i] = n;
    }
  }
  update(dt: number, snakes: readonly Snake[]): void {
    // One strip heals per frame; time that was skipped is owed to the next pass.
    this.owed += dt * this.heal;
    if (this.slice === 0 && this.owed < 1) this.slice = -1;
    if (this.slice >= 0) {
      const from = Math.floor((N * N * this.slice) / SLICES), to = Math.floor((N * N * (this.slice + 1)) / SLICES), k = this.slice === 0 ? (this.step = Math.floor(this.owed)) : this.step;
      if (this.slice === 0) this.owed -= k;
      for (let i = from; i < to; i++) { const n = this.data[i]!; if (n) this.data[i] = n > k ? n - k : 0; }
      this.slice = (this.slice + 1) % SLICES;
    } else this.slice = 0;
    for (let i = 0; i < snakes.length && i < 64; i++) {
      const s = snakes[i]!; if (!s.alive || s.hidden || s.presence < 0.5) { this.lx[i] = 1e9; continue; }
      const dx = s.x - this.lx[i]!, dy = s.y - this.ly[i]!, d = dx * dx + dy * dy;
      if (d < 0.09) continue;
      // A snake that just appeared or jumped gets its whole body pressed in.
      const back = d > 16 ? s.length : Math.sqrt(d);
      for (let q = 0; q < back; q += 0.5) { s.at(q, v); this.stamp(v.x, v.y, s.radiusAt(q) * 1.05, 1 - 0.5 * (q / Math.max(back, 20))); }
      this.lx[i] = s.x; this.ly[i] = s.y;
    }
    this.tex.needsUpdate = true;
  }
  private step = 0;
  dispose(): void { this.tex.dispose(); }
}
