/** A simple player for tests: sees only what its NetRound shows, eats, flees, sometimes dashes. */
import type { PlayerInput } from '../../packages/sim/src/index.ts';
import type { NetRound } from '../../apps/client/src/net/net-round.ts';

export class Driver {
  private readonly input: PlayerInput = { angle: 0, dash: false };
  private wait = 0;
  private readonly boldness: number;
  constructor(boldness: number) { this.boldness = boldness; }
  drive(r: NetRound, dt: number): PlayerInput {
    if ((this.wait -= dt) > 0) return this.input;
    this.wait = 0.12;
    const me = r.me, f = r.food; let best = 0, x = 0, y = 0;
    this.input.dash = false;
    for (const s of r.snakes) {
      if (s === me || !s.alive || s.hidden) continue;
      const dx = s.x - me.x, dy = s.y - me.y, d = Math.hypot(dx, dy);
      if (s.size > me.size * 1.03 && d < 9) { this.input.angle = Math.atan2(-dy, -dx) + (Math.hypot(me.x, me.y) > 50 ? 0.8 : 0); this.input.dash = d < 5.5; return this.input; }
      if (s.size * 1.06 < me.size && s.spawnProtect <= 0 && d < 12 * this.boldness) { this.input.angle = Math.atan2(dy, dx); this.input.dash = d < 7; return this.input; }
    }
    for (let i = 0; i < f.cap; i++) {
      if (!f.alive[i] || f.pull[i]! >= 0) continue;
      const dx = f.x[i]! - me.x, dy = f.y[i]! - me.y, d = Math.hypot(dx, dy); if (d < 2.5) continue;
      const v = f.value[i]! / (d + 3) / (d + 3); if (v > best) { best = v; x = dx; y = dy; }
    }
    this.input.angle = best > 0 ? Math.atan2(y, x) : Math.atan2(-me.y, -me.x);
    return this.input;
  }
}
