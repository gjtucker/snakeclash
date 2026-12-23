import type { Round } from './round.ts';
const buf = new DataView(new ArrayBuffer(8));
/** FNV-1a over everything that matters. Two rounds with equal hashes are in the same state. */
export function hashRound(r: Round): number {
  let h = 0x811c9dc5;
  const add = (v: number): void => {
    buf.setFloat64(0, v);
    for (let i = 0; i < 8; i++) { h ^= buf.getUint8(i); h = Math.imul(h, 0x01000193); }
  };
  add(r.tick); add(r.kingId); add(r.edge); add(r.food.count);
  for (const s of r.snakes) { add(s.alive ? 1 : 0); add(s.x); add(s.y); add(s.heading); add(s.size); add(s.length); add(s.crownTime); add(s.coilTarget); }
  for (let i = 0; i < r.food.cap; i++) if (r.food.alive[i]) { add(i); add(r.food.x[i]!); add(r.food.y[i]!); }
  if (r.boss) add(r.boss.snake.size);
  return h >>> 0;
}
