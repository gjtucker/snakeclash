import { TICK_RATE } from '@snake/content';
import { Round, type RoundConfig, type SimEvent, type EventType } from '../src/index.ts';
export const make = (o: Partial<RoundConfig> = {}): Round => new Round({ seed: 1, world: 1, mode: 'solo', players: [{ name: 'A', skin: '' }], bots: 1, ...o });
/** A quiet arena: no food, no zones, countdown over, nobody protected. Bots stand by without a brain. */
export function lab(o: Partial<RoundConfig> = {}): Round {
  const r = make(o);
  for (let i = 0; i < 60; i++) r.step([]);
  for (let i = 0; i < r.food.cap; i++) r.food.remove(i);
  r.zones.length = 0;
  for (const s of r.snakes) { s.spawnProtect = 0; s.brain = 'none'; s.wantDash = false; }
  return r;
}
export function run(r: Round, seconds: number, each?: (e: SimEvent) => void, input: { angle: number; dash: boolean } | null = null): void {
  for (let t = 0; t < Math.round(seconds * TICK_RATE); t++) { r.step([input]); for (let i = 0; i < r.events.count; i++) each?.(r.events.items[i]!); if (r.phase === 'over') return; }
}
/** Steps until the event happens; the round stops right there. */
export function first(r: Round, type: EventType, seconds: number): SimEvent | null {
  for (let t = 0; t < Math.round(seconds * TICK_RATE); t++) { r.step([]); for (let i = 0; i < r.events.count; i++) if (r.events.items[i]!.type === type) return { ...r.events.items[i]! }; }
  return null;
}
