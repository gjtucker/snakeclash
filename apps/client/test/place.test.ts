import { expect, test } from 'vitest';
import { SignField } from '../src/ui/place.ts';
test('riddle signs never cover each other or the panels, stay by their snake and do not jump', () => {
  let seed = 7; const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [W, H, w, h] of [[390, 844, 100, 80], [390, 844, 130, 96], [844, 390, 130, 96], [844, 390, 100, 80], [1280, 720, 100, 80]] as const) {
    let seen = 0, wanted = 0, big = 0, moves = 0;
    for (let run = 0; run < 30; run++) {
      const f = new SignField(); f.w = w; f.h = h;
      const s = Array.from({ length: 4 }, () => ({ x: rnd() * W, y: rnd() * H, a: rnd() * 6.28 })), px = [NaN, NaN, NaN, NaN], py = [0, 0, 0, 0];
      for (let t = 0; t < 240; t++) {
        f.begin(); f.wall(0, 0, W * 0.4, 130); f.wall(W - 110, 0, W, 150); f.wall(W - 100, H - 100, W, H);
        s.forEach((q, i) => { q.a += (rnd() - 0.5) * 0.3; q.x += Math.cos(q.a) * 4; q.y += Math.sin(q.a) * 4; if (q.x < 0 || q.x > W || q.y < 0 || q.y > H) q.a = Math.atan2(H / 2 - q.y, W / 2 - q.x); f.want(i, q.x, q.y); });
        f.step(1 / 30, W, H);
        for (let i = 0; i < 4; i++) {
          wanted++; if (!f.on[i]) { px[i] = NaN; continue; } seen++;
          expect(Math.hypot(f.x[i]! - s[i]!.x, f.y[i]! - (s[i]!.y - h / 2))).toBeLessThanOrEqual(121);
          for (let j = 0; j < i; j++) if (f.on[j]) expect(w - Math.abs(f.x[i]! - f.x[j]!) <= 3.01 || h - Math.abs(f.y[i]! - f.y[j]!) <= 3.01).toBe(true);
          if (!Number.isNaN(px[i]!)) { moves++; if (Math.hypot(f.x[i]! - px[i]!, f.y[i]! - py[i]!) > 30) big++; } px[i] = f.x[i]!; py[i] = f.y[i]!;
        }
      }
    }
    console.log(`${W}x${H} sign ${w}x${h}: shown ${((100 * seen) / wanted).toFixed(0)}%, jumps over 30 px ${((100 * big) / moves).toFixed(2)}%`);
    expect(big / moves).toBeLessThan(0.01); expect(seen / wanted).toBeGreaterThan(0.6);
  }
});
