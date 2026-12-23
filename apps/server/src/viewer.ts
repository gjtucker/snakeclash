/** Decides what one player gets to know, and packs it. */
import { FOOD } from '@snake/content';
import {
  ByteWriter, Flag, FoodKind, NET, PHASES, blankSnapshot, opEnter, opEvent, opFoodAdd, opFoodGone, opFoodTaken, opLeave, writeSnapshot,
  type Chunk, type OwnState, type Round, type Snake, type Snapshot,
} from '@snake/sim';

/** What the camera can show at this size, plus a margin for wide screens and for the way there. */
export function viewRadius(radius: number): number { return (17 + radius * 11) * 0.9 + 10; }
const KEEP = 4;
/** More unanswered chunks than this, and starting over is cheaper than catching up. */
const MAX_CHUNKS = 90;
const RESEND_MS = 300;
const p = { x: 0, y: 0 };
const packet = new ByteWriter(4096), snap: Snapshot = blankSnapshot();

/** Remembers which snake ate which piece since the last snapshot: a freed place in the food arrays is often reused in the same step. */
export class EaterLog {
  readonly by = new Int16Array(FOOD.max).fill(-1);
  private readonly x = new Float32Array(FOOD.max); private readonly y = new Float32Array(FOOD.max);
  /** call after every step */
  note(r: Round): void {
    for (let k = 0; k < r.events.count; k++) {
      const e = r.events.items[k]!;
      if (e.type !== 'eat' && e.type !== 'golden') continue;
      for (let i = 0; i < FOOD.max; i++) if (this.x[i] === e.x && this.y[i] === e.y) { this.by[i] = e.a; break; }
    }
    this.x.set(r.food.x); this.y.set(r.food.y);
  }
  clear(): void { this.by.fill(-1); }
}

export class Viewer {
  private readonly food = new Uint8Array(FOOD.max); private readonly foodGen = new Uint8Array(FOOD.max);
  /** generation of each snake this player has a body for, -1 = none */
  readonly seen = new Int16Array(NET.slots).fill(-1);
  private readonly held = new Uint8Array(NET.slots);
  private readonly ops = new ByteWriter(1024);
  private readonly pending: Chunk[] = [];
  private nextSeq = 0; private sentTo = 0; private resetNext = true; private resentAt = -1e9;
  private snapshots = 0;
  bytes = 0;

  /** The client starts from nothing: first contact, reconnect, or hopelessly behind. */
  restart(): void {
    this.food.fill(0); this.seen.fill(-1); this.pending.length = 0; this.ops.reset(); this.resetNext = true; this.sentTo = this.nextSeq; this.snapshots = 0;
  }
  /** The client has every chunk below `want`. */
  heard(want: number, gap: boolean, now: number): void {
    if (want > this.nextSeq) return;
    while (this.pending.length && this.pending[0]!.seq < want) this.pending.shift();
    if (gap && now - this.resentAt > RESEND_MS) { this.resentAt = now; this.sentTo = Math.min(this.sentTo, want); }
  }
  /** Call after every step: the sim forgets its events when the next one starts. */
  note(r: Round, meId: number): void {
    const me = r.snakes[meId]!, ev = r.events, far = viewRadius(me.radius) + 6;
    for (let i = 0; i < ev.count; i++) {
      const e = ev.items[i]!;
      switch (e.type) {
        case 'eat': case 'phase': continue;
        case 'crown': case 'goldenSpawn': case 'geyser': case 'puff': case 'finish': break;
        case 'near': if (e.a !== meId) continue; break;
        default: if (e.a !== meId && e.b !== meId && (e.x - me.x) ** 2 + (e.y - me.y) ** 2 > far * far) continue;
      }
      opEvent(this.ops, e.type, e.a, e.b, e.x, e.y, e.v, e.k);
    }
  }
  /** For things the room does between steps. */
  noteSpawn(s: Snake): void { opEvent(this.ops, 'spawn', s.id, -1, s.x, s.y, s.size, 0); }

  build(r: Round, roundNo: number, meId: number, margin: number, eaters: EaterLog): Uint8Array<ArrayBuffer> {
    const me = r.snakes[meId]!, vr = viewRadius(me.radius);
    if (this.pending.length > MAX_CHUNKS) this.restart();
    this.lookAtSnakes(r, me, vr);
    this.lookAtFood(r, me, vr, eaters.by);
    if (this.ops.n > 0 || this.resetNext) {
      this.pending.push({ seq: this.nextSeq++, tick: r.tick, reset: this.resetNext, bytes: this.ops.take() });
      this.ops.reset(); this.resetNext = false;
    }
    const s = snap, king = r.kingId >= 0 ? r.snakes[r.kingId]! : null;
    s.round = roundNo; s.tick = r.tick; s.phase = Math.max(0, (PHASES as readonly string[]).indexOf(r.phase)); s.clock = r.clock;
    s.kingId = r.kingId; s.kingX = king ? king.x : 0; s.kingY = king ? king.y : 0; s.margin = margin;
    fillOwn(r, me, s.own);
    s.otherN = 0;
    for (let i = 0; i < NET.slots; i++) {
      if (i === meId || this.seen[i]! < 0) continue;
      const a = r.snakes[i]!, o = s.others[s.otherN++]!;
      o.id = i; o.gen = r.gen[i]! & 255; o.flags = flagsOf(a); o.x = a.x; o.y = a.y; o.heading = a.heading; o.size = a.size; o.length = a.length; o.presence = a.presence;
      o.coilTarget = a.coilTarget; o.coilTime = a.coilTime; o.coilThin = a.coilThin;
    }
    s.dotN = -1;
    if (this.snapshots++ % (NET.dotsEvery / NET.snapshotEvery) === 0) {
      s.dotN = NET.slots;
      for (let i = 0; i < NET.slots; i++) { const a = r.snakes[i]!, d = s.dots[i]!; d.id = i; d.x = a.x; d.y = a.y; d.size = a.alive ? a.size : 0; d.crown = a.crownTime; }
    }
    s.chunkN = 0;
    for (const c of this.pending) if (c.seq >= this.sentTo) s.chunks[s.chunkN++] = c;
    this.sentTo = s.nextSeq = this.nextSeq;
    writeSnapshot(packet, s);
    this.bytes += packet.n;
    return packet.take();
  }

  private lookAtSnakes(r: Round, me: Snake, vr: number): void {
    for (let i = 0; i < NET.slots; i++) {
      const s = r.snakes[i]!, gen = r.gen[i]! & 255, had = this.seen[i]!;
      const sees = s === me ? s.alive : s.alive && !s.hidden && nearBody(s, me.x, me.y, had >= 0 ? vr + KEEP : vr);
      if (had >= 0 && (!sees || had !== gen)) { opLeave(this.ops, i, !s.alive || had !== gen); this.seen[i] = -1; }
      // Being held in a coil draws the body in without the head going anywhere, so positions alone do not tell the story.
      const drawn = this.held[i] === 1 && (s.coiledBy < 0 || this.snapshots % 6 === 0);
      if (sees && (this.seen[i]! < 0 || drawn)) { opEnter(this.ops, s, gen); this.seen[i] = gen; }
      this.held[i] = s.coiledBy >= 0 ? 1 : 0;
    }
  }
  /** 0 = unknown to the client, 1 = lying there, 2 = told that it is flying into a mouth */
  private lookAtFood(r: Round, me: Snake, vr: number, eaten: Int16Array): void {
    const f = r.food, know = this.food, near = vr * vr, keep = (vr + KEEP) * (vr + KEEP), w = this.ops;
    for (let i = 0; i < f.cap; i++) {
      const k = know[i]!, alive = f.alive[i] === 1;
      if (!alive && k === 0) continue;
      if (k !== 0) {
        const by = f.pull[i]!;
        if (this.foodGen[i] !== f.gen[i] || !alive) { if (k === 1) { if (eaten[i]! >= 0) opFoodTaken(w, i, eaten[i]!); else opFoodGone(w, i); } know[i] = 0; }
        else if (k === 1 && by >= 0) { opFoodTaken(w, i, by); know[i] = 2; continue; }
        // The eater may vanish before it can swallow.
        else if (k === 2) { if (by < 0) know[i] = 0; else continue; }
      }
      if (!alive) continue;
      const dx = f.x[i]! - me.x, dy = f.y[i]! - me.y, d2 = dx * dx + dy * dy, gold = f.kind[i] === FoodKind.golden;
      if (know[i] === 1) { if (d2 > keep && !gold) { opFoodGone(w, i); know[i] = 0; } continue; }
      if (f.pull[i]! >= 0 || (d2 > near && !gold)) continue;
      opFoodAdd(w, i, f.x[i]!, f.y[i]!, f.value[i]!, f.kind[i]!, f.tint[i]!, f.age[i]! < 0.15);
      know[i] = 1; this.foodGen[i] = f.gen[i]!;
    }
  }
}

function nearBody(s: Snake, x: number, y: number, far: number): boolean {
  const f2 = far * far;
  if ((s.x - x) ** 2 + (s.y - y) ** 2 < f2) return true;
  for (let d = 4; d < s.length + 4; d += 4) { s.at(d < s.length ? d : s.length, p); if ((p.x - x) ** 2 + (p.y - y) ** 2 < f2) return true; }
  return false;
}
function flagsOf(s: Snake): number {
  return (s.alive ? Flag.alive : 0) | (s.dashing ? Flag.dashing : 0) | (s.coilTarget >= 0 ? Flag.coiling : 0) | (s.coiledBy >= 0 ? Flag.coiled : 0)
    | (s.hurtFlash > 0 ? Flag.hurt : 0) | (s.stun > 0 ? Flag.stunned : 0) | (s.spawnProtect > 0 ? Flag.safe : 0) | (s.presence < 1 ? Flag.rising : 0);
}
function fillOwn(r: Round, s: Snake, o: OwnState): void {
  o.flags = flagsOf(s); o.gen = r.gen[s.id]! & 255; o.x = s.x; o.y = s.y; o.heading = s.heading; o.kx = s.kx; o.ky = s.ky; o.size = s.size; o.length = s.length;
  o.stun = Math.max(0, s.stun); o.spawnProtect = s.spawnProtect; o.hurtFlash = s.hurtFlash; o.bumpProtect = s.bumpProtect; o.crown = s.crownTime;
  o.winding = s.winding; o.windingTarget = s.windingTarget < NET.slots ? s.windingTarget : -1; o.respawn = s.alive ? 0 : Math.max(0, s.respawn);
  if (s.coilTarget >= 0) { o.coilTarget = s.coilTarget; o.coilTime = s.coilTime; o.coilX = s.coilCx; o.coilY = s.coilCy; o.coilR = s.coilR; o.coilDir = s.coilDir; o.coilThin = s.coilThin; }
  if (s.coiledBy >= 0) { const c = r.snakes[s.coiledBy]!; o.coiledBy = s.coiledBy; o.holdX = c.coilCx; o.holdY = c.coilCy; o.strain = s.strain; }
}
