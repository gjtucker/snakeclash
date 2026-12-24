/** Where a floating card may go: its bottom center is (x, y), and it stays inside these limits. */
export interface Room { left: number; right: number; top: number; bottom: number }
const RING: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [2, 1], [-2, 1], [0, 2], [0, -2], [3, 0], [-3, 0]];
/**
 * Puts card number `n` as near to (x, y) as it can without touching cards 0 to n - 1, and stores it in X[n], Y[n].
 * Cards that overlap step aside by whole card sizes, toward the middle of the picture first.
 */
export function placeCard(x: number, y: number, w: number, h: number, X: number[], Y: number[], n: number, room: Room): void {
  const cx = (v: number): number => Math.max(room.left + w / 2, Math.min(room.right - w / 2, v)), cy = (v: number): number => Math.max(room.top + h, Math.min(room.bottom, v));
  const free = (a: number, b: number): boolean => { for (let i = 0; i < n; i++) if (Math.abs(X[i]! - a) < w && Math.abs(Y[i]! - b) < h) return false; return true; };
  const bx = cx(x), by = cy(y); X[n] = bx; Y[n] = by; if (free(bx, by)) return;
  const inward = bx > (room.left + room.right) / 2 ? -1 : 1; let best = Infinity;
  // Beside or below each card already placed: the free spot closest to where it wanted to be.
  for (let i = 0; i < n; i++) for (const [dx, dy] of RING) {
    const a = cx(X[i]! + dx * inward * w), b = cy(Y[i]! + dy * h), d = Math.abs(a - bx) + Math.abs(b - by) * 1.2;
    if (d < best && free(a, b)) { best = d; X[n] = a; Y[n] = b; }
  }
}
