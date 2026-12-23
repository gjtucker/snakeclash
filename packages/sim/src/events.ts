export type EventType =
  | 'phase' | 'eat' | 'golden' | 'goldenSpawn' | 'devour' | 'bite' | 'bump' | 'clash' | 'near' | 'dash' | 'crown' | 'spawn'
  | 'coilStart' | 'coilClose' | 'coilDrain' | 'coilBreak' | 'coilEnd' | 'shield' | 'puff' | 'geyser' | 'vent'
  | 'riddle' | 'riddleWave' | 'riddleRight' | 'riddleWrong' | 'riddleGone' | 'cake'
  | 'bossEnter' | 'bossWarn' | 'bossAttack' | 'bossOpen' | 'bossBite' | 'bossCrack' | 'bossHit' | 'bossRage' | 'bossStun' | 'bossReady' | 'bossDevour' | 'bossSplit'
  | 'hazard' | 'win' | 'lose' | 'finish';

/** Pooled. `a` acts on `b` (snake ids, -1 = none); `v` is a size or amount; `k` a small code or combo count. */
export interface SimEvent { type: EventType; a: number; b: number; x: number; y: number; v: number; k: number }

export class EventList {
  readonly items: SimEvent[] = [];
  count = 0;
  clear(): void { this.count = 0; }
  add(type: EventType, a = -1, b = -1, x = 0, y = 0, v = 0, k = 0): void {
    let e = this.items[this.count];
    if (!e) { e = { type, a, b, x, y, v, k }; this.items.push(e); }
    e.type = type; e.a = a; e.b = b; e.x = x; e.y = y; e.v = v; e.k = k;
    this.count++;
  }
}
