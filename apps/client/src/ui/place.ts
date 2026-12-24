/** Signs that float above moving things: they follow smoothly, push each other and the panels aside, and hide rather than mislead. */
const FAR = 120, BACK = 0.35, MAX = 6;
export class SignField {
  /** size every sign needs, gap included */
  w = 98; h = 80;
  /** center of each sign */
  readonly x = new Float64Array(MAX); readonly y = new Float64Array(MAX);
  /** is it on screen now */
  readonly on = new Uint8Array(MAX);
  /** where each sign wants its center; NaN = not needed this frame */
  private readonly ax = new Float64Array(MAX).fill(NaN); private readonly ay = new Float64Array(MAX);
  /** seconds until a hidden sign may try again */
  private readonly wait = new Float64Array(MAX);
  /** things to stay clear of: left, top, right, bottom */
  readonly walls = new Float64Array(4 * 8); wallCount = 0;
  /** wanted this frame, shown or not */
  active(i: number): boolean { return !Number.isNaN(this.ax[i]!); }
  begin(): void { this.ax.fill(NaN); this.wallCount = 0; }
  /** `x`, `y`: the point just above the head, where the sign's bottom center belongs. */
  want(i: number, x: number, y: number): void { this.ax[i] = x; this.ay[i] = y - this.h / 2; }
  wall(l: number, t: number, r: number, b: number): void { if (r <= l || b <= t || this.wallCount >= 8) return; const k = this.wallCount++ * 4; this.walls[k] = l; this.walls[k + 1] = t; this.walls[k + 2] = r; this.walls[k + 3] = b; }
  step(dt: number, width: number, height: number): void {
    const { x, y, on, ax, ay, w, h, walls, wait } = this, follow = 1 - Math.exp(-dt * 16);
    for (let i = 0; i < MAX; i++) {
      if (Number.isNaN(ax[i]!)) { on[i] = 0; wait[i] = 0; continue; }
      if (on[i]) { x[i]! += (ax[i]! - x[i]!) * follow; y[i]! += (ay[i]! - y[i]!) * follow; } else if ((wait[i]! -= dt) <= 0) { on[i] = 1; x[i] = ax[i]!; y[i] = ay[i]!; }
    }
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < MAX; i++) if (on[i]) {
        for (let j = 0; j < i; j++) if (on[j]) {
          const dx = x[i]! - x[j]!, dy = y[i]! - y[j]!, ox = w - Math.abs(dx), oy = h - Math.abs(dy); if (ox <= 0 || oy <= 0) continue;
          // Along the side where they barely touch, so two signs in contact stay on their sides instead of swapping.
          if (ox / w < oy / h) { const p = (dx < 0 ? -ox : ox) / 2; x[i]! += p; x[j]! -= p; } else { const p = (dy < 0 ? -oy : oy) / 2; y[i]! += p; y[j]! -= p; }
        }
        for (let k = 0; k < this.wallCount * 4; k += 4) {
          const l = x[i]! + w / 2 - walls[k]!, r = walls[k + 2]! - x[i]! + w / 2, t = y[i]! + h / 2 - walls[k + 1]!, b = walls[k + 3]! - y[i]! + h / 2; if (l <= 0 || r <= 0 || t <= 0 || b <= 0) continue;
          const m = Math.min(l, r, t, b); if (m === b) y[i]! += b; else if (m === t) y[i]! -= t; else if (m === l) x[i]! -= l; else x[i]! += r;
        }
        x[i] = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, x[i]!)); y[i] = Math.max(h / 2 + 4, Math.min(height - h / 2 - 4, y[i]!));
      }
    }
    // A sign far from its snake, or still in the way of something, says less than none: it steps out for a moment.
    for (let i = 0; i < MAX; i++) if (on[i] && (Math.hypot(x[i]! - ax[i]!, y[i]! - ay[i]!) > FAR || this.blocked(i))) { on[i] = 0; wait[i] = BACK; }
  }
  private blocked(i: number): boolean {
    const { x, y, on, w, h, walls } = this;
    for (let j = 0; j < i; j++) if (on[j] && w - Math.abs(x[i]! - x[j]!) > 3 && h - Math.abs(y[i]! - y[j]!) > 3) return true;
    for (let k = 0; k < this.wallCount * 4; k += 4) if (x[i]! + w / 2 - walls[k]! > 3 && walls[k + 2]! - x[i]! + w / 2 > 3 && y[i]! + h / 2 - walls[k + 1]! > 3 && walls[k + 3]! - y[i]! + h / 2 > 3) return true;
    return false;
  }
}
