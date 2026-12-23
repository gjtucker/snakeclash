/** Small integer hash for textures and lumps: the same picture on every device. */
export class SpatialHash {
  private readonly seed: number;
  constructor(seed: number) { this.seed = seed; }
  at(x: number, y: number, s = 0): number {
    let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(s + this.seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
  }
}
