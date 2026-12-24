import { expect, test } from 'vitest';
import { placeCard } from '../src/ui/place.ts';
test('riddle cards never cover each other, on any screen and with large text', () => {
  let seed = 7; const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [right, top, bottom, w, h] of [[390, 230, 830, 150, 96], [844, 150, 378, 150, 96], [390, 210, 830, 100, 80], [1280, 160, 700, 118, 80]] as const) for (let k = 0; k < 400; k++) {
    const X = [0, 0, 0, 0], Y = [0, 0, 0, 0], cx = rnd() * right, cy = rnd() * bottom;
    for (let n = 0; n < 4; n++) placeCard(cx + (rnd() - 0.5) * 120, cy + (rnd() - 0.5) * 120, w, h, X, Y, n, { left: 6, right: right - 6, top, bottom });
    for (let a = 0; a < 4; a++) { expect(X[a]! - w / 2).toBeGreaterThanOrEqual(5.9); expect(X[a]! + w / 2).toBeLessThanOrEqual(right - 5.9); for (let b = 0; b < a; b++) expect(Math.abs(X[a]! - X[b]!) >= w - 1e-6 || Math.abs(Y[a]! - Y[b]!) >= h - 1e-6).toBe(true); }
  }
});
