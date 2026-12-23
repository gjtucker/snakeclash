/**
 * What the browser and the server say to each other in Crown Arena.
 * Lobby talk is small JSON. Input and snapshots are binary, little endian, and may get lost without harm:
 * every snapshot holds the full state of what is near; everything that happens once (food, bodies coming into view,
 * events) travels in numbered chunks, and a client that sees a hole in the numbers asks for the missing ones.
 */
import { PI, TAU } from './dmath.ts';
import type { EventType } from './events.ts';
import type { Zone } from './zones.ts';

export const PROTOCOL = 1;

export const NET = {
  slots: 20,
  people: 12,
  /** sim steps between two snapshots: 2 = 15 a second */
  snapshotEvery: 2,
  /** sim steps between two rounds of map dots and crown times */
  dotsEvery: 12,
  resumeSeconds: 15,
  /** largest message a client may send, in bytes */
  maxMessage: 1024,
  /** every input message repeats the newest inputs, so one lost message costs nothing */
  inputRepeat: 3, inputMax: 8,
  /** inputs further ahead than this many steps are refused */
  maxAhead: 45,
  /** half the width of the square that 16-bit positions cover */
  span: 66,
} as const;

// ---------------------------------------------------------------- names

/** People are called by one word from each list. Every pair must be friendly: no bodies, no size, no heat, no insults. */
export const WORD_NAMES: { first: readonly string[]; second: readonly string[] } = {
  first: [
    'Sunny', 'Happy', 'Merry', 'Jolly', 'Cheery', 'Brave', 'Bold', 'Clever', 'Bright', 'Quick', 'Swift', 'Speedy', 'Zippy', 'Zesty',
    'Peppy', 'Perky', 'Plucky', 'Lucky', 'Sparkly', 'Shiny', 'Twinkly', 'Glowing', 'Golden', 'Silver', 'Copper', 'Crimson', 'Scarlet',
    'Amber', 'Emerald', 'Azure', 'Indigo', 'Violet', 'Teal', 'Minty', 'Mossy', 'Leafy', 'Frosty', 'Snowy', 'Breezy', 'Windy', 'Misty',
    'Stormy', 'Cloudy', 'Starry', 'Lunar', 'Solar', 'Cosmic', 'Royal', 'Noble', 'Mighty', 'Grand', 'Gentle', 'Kind', 'Calm', 'Quiet',
    'Dreamy', 'Sleepy', 'Snoozy', 'Wiggly', 'Giggly', 'Bouncy', 'Bubbly', 'Curly', 'Fluffy', 'Dotty', 'Stripy', 'Speckled', 'Dapper',
    'Fancy', 'Witty', 'Curious', 'Daring', 'Roaming', 'Dancing', 'Singing', 'Skating', 'Flying', 'Jumping', 'Turbo', 'Super', 'Polite',
    'Tidy', 'Rustic', 'Nimble',
  ],
  second: [
    'Otter', 'Panda', 'Koala', 'Badger', 'Rabbit', 'Hedgehog', 'Squirrel', 'Fox', 'Wolf', 'Lynx', 'Tiger', 'Lion', 'Puma', 'Cheetah',
    'Falcon', 'Eagle', 'Owl', 'Robin', 'Puffin', 'Penguin', 'Parrot', 'Toucan', 'Heron', 'Swan', 'Finch', 'Sparrow', 'Turtle', 'Tortoise',
    'Gecko', 'Newt', 'Frog', 'Dolphin', 'Seal', 'Narwhal', 'Starfish', 'Seahorse', 'Cricket', 'Beetle', 'Ladybug', 'Firefly', 'Bumblebee',
    'Dragonfly', 'Pony', 'Zebra', 'Giraffe', 'Llama', 'Alpaca', 'Camel', 'Bison', 'Moose', 'Reindeer', 'Lemur', 'Meerkat', 'Raccoon',
    'Dragon', 'Phoenix', 'Griffin', 'Unicorn', 'Comet', 'Rocket', 'Meteor', 'Planet', 'Pebble', 'River', 'Acorn', 'Clover', 'Maple',
    'Willow', 'Cactus', 'Pumpkin', 'Carrot', 'Radish', 'Turnip', 'Waffle', 'Pancake', 'Pretzel', 'Biscuit', 'Cupcake', 'Teapot',
    'Kettle', 'Button', 'Lantern', 'Compass', 'Anchor', 'Kite', 'Trumpet', 'Banjo', 'Wizard', 'Captain', 'Explorer', 'Knight',
  ],
};
export type NamePair = [number, number];
export function wordName(n: NamePair): string {
  return `${WORD_NAMES.first[n[0]] ?? WORD_NAMES.first[0]!} ${WORD_NAMES.second[n[1]] ?? WORD_NAMES.second[0]!}`;
}

/** No vowels, so no words; no letters that are easily mistaken for another. */
export const CODE_LETTERS = 'BCDFGHJKMPQRTVXYZ';
export const CODE_LENGTH = 5;
const RUDE = ['FCK', 'FKC', 'FKK', 'FQ', 'KKK', 'DCK', 'DKH', 'CKK', 'TTT', 'BTCH', 'CMT', 'FGT', 'FGG', 'KYT', 'PCK', 'PRK', 'RTRD', 'CRP', 'VGG', 'KRP'];
export function niceCode(code: string): boolean { return !RUDE.some((r) => code.includes(r)); }
/** Tidies what a person typed. Null = cannot be a code. */
export function cleanCode(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 16) return null;
  const c = v.toUpperCase().replace(/[^A-Z]/g, '');
  return c.length === CODE_LENGTH && [...c].every((l) => CODE_LETTERS.includes(l)) ? c : null;
}

// ---------------------------------------------------------------- lobby messages (JSON)

/** What others may see when they inspect a snake. Best size and crown time come from the server's own records. */
export interface Participant {
  slot: number; bot: boolean; name: NamePair; avatar: number[]; level: number;
  skin: string; trail: string; blade: string;
  /** records in Crown Arena: best size and most crown seconds in one round */
  best: number; crown: number;
}
export interface LobbyPerson { no: number; name: NamePair; avatar: number[]; skin: string; level: number; ready: boolean; here: boolean }
export type RoomState = 'lobby' | 'play' | 'results';
export type ErrorCode = 'full' | 'version' | 'badcode' | 'idle' | 'refused';

export interface HelloMessage {
  t: 'hello'; v: number; id: string; secret: string; name: NamePair; avatar: number[]; level: number;
  skin: string; trail: string; blade: string; resume: string;
}
export type ClientMessage =
  | HelloMessage | { t: 'quick' } | { t: 'create' } | { t: 'join'; code: string } | { t: 'ready'; on: boolean } | { t: 'start' } | { t: 'leave' };

export interface RoomMessage {
  t: 'room'; code: string; open: boolean; state: RoomState;
  /** seconds until the next round, -1 = waiting for the host or for everyone to be ready */
  startsIn: number; host: number; you: number; people: LobbyPerson[];
}
export interface StartMessage { t: 'start'; round: number; seed: number; biome: number; seconds: number; slot: number; zones: Zone[]; people: Participant[] }
export interface OverRow { who: Participant; /** crown seconds this round */ crown: number; /** best size this round */ best: number }
export interface OverMessage { t: 'over'; round: number; rows: OverRow[]; place: number; coins: number; seconds: number; nextIn: number }
export type ServerMessage =
  | { t: 'welcome'; v: number; token: string; resumed: boolean } | RoomMessage | StartMessage | { t: 'who'; round: number; who: Participant }
  | OverMessage | { t: 'left' } | { t: 'error'; code: ErrorCode };

/** `value` is what the list is sorted by; the rest is for the inspect card. `best` = best size, `crown` = most crown seconds in one round. */
export interface BoardRow { name: NamePair; avatar: number[]; value: number; level: number; skin: string; best: number; crown: number; me?: boolean }
export interface Leaderboard { size: BoardRow[]; crown: BoardRow[]; wins: BoardRow[] }

type Bag = Record<string, unknown>;
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const COSMETIC = /^[a-z0-9-]{1,24}$/, ID = /^[A-Za-z0-9_-]{8,64}$/;
const cosmetic = (v: unknown): string | null => (v === undefined || v === '' ? '' : typeof v === 'string' && COSMETIC.test(v) ? v : null);
export function validSkin(v: unknown): v is string { return typeof v === 'string' && COSMETIC.test(v); }
export function validId(v: unknown): v is string { return typeof v === 'string' && ID.test(v); }

/** Checks every field and copies only what is known. Null = not a message we understand. */
export function parseClientMessage(text: string): ClientMessage | null {
  let m: Bag;
  try { const v: unknown = JSON.parse(text); if (typeof v !== 'object' || v === null || Array.isArray(v)) return null; m = v as Bag; } catch { return null; }
  switch (m.t) {
    case 'quick': case 'create': case 'start': case 'leave': return { t: m.t };
    case 'ready': return typeof m.on === 'boolean' ? { t: 'ready', on: m.on } : null;
    case 'join': return typeof m.code === 'string' && m.code.length <= 16 ? { t: 'join', code: m.code } : null;
    case 'hello': {
      if (!isInt(m.v, 0, 1e6)) return null;
      const base: HelloMessage = { t: 'hello', v: m.v, id: '', secret: '', name: [0, 0], avatar: [], level: 1, skin: '', trail: '', blade: '', resume: '' };
      // Another version may look different in every other field, and deserves a clear answer.
      if (m.v !== PROTOCOL) return base;
      const n = m.name, a = m.avatar, skin = cosmetic(m.skin), trail = cosmetic(m.trail), blade = cosmetic(m.blade);
      if (!validId(m.id) || !validId(m.secret) || !isInt(m.level, 1, 9999) || skin === null || trail === null || blade === null) return null;
      if (!Array.isArray(n) || n.length !== 2 || !isInt(n[0], 0, WORD_NAMES.first.length - 1) || !isInt(n[1], 0, WORD_NAMES.second.length - 1)) return null;
      if (!Array.isArray(a) || a.length > 8 || !a.every((x) => isInt(x, 0, 255))) return null;
      const resume = m.resume === undefined || m.resume === '' ? '' : validId(m.resume) ? m.resume : null;
      if (resume === null) return null;
      return { ...base, id: m.id, secret: m.secret, name: [n[0], n[1]], avatar: a.slice() as number[], level: m.level, skin, trail, blade, resume };
    }
    default: return null;
  }
}
export function parseServerMessage(text: string): ServerMessage | null {
  try {
    const m: unknown = JSON.parse(text);
    return typeof m === 'object' && m !== null && typeof (m as Bag).t === 'string' ? (m as ServerMessage) : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- bytes

export class ByteWriter {
  private buf: Uint8Array<ArrayBuffer>; private view: DataView; n = 0;
  constructor(size = 1024) { this.buf = new Uint8Array(size); this.view = new DataView(this.buf.buffer); }
  private room(k: number): number {
    const at = this.n; this.n += k;
    if (this.n > this.buf.length) {
      const b = new Uint8Array(Math.max(this.n, this.buf.length * 2)); b.set(this.buf); this.buf = b; this.view = new DataView(b.buffer);
    }
    return at;
  }
  reset(): void { this.n = 0; }
  u8(v: number): void { const a = this.room(1); this.view.setUint8(a, v); }
  i8(v: number): void { const a = this.room(1); this.view.setInt8(a, v); }
  u16(v: number): void { const a = this.room(2); this.view.setUint16(a, v, true); }
  u32(v: number): void { const a = this.room(4); this.view.setUint32(a, v, true); }
  f32(v: number): void { const a = this.room(4); this.view.setFloat32(a, v, true); }
  pos(v: number): void { this.u16(packPos(v)); }
  angle(v: number): void { this.u16(packAngle(v)); }
  /** 0..1 in one byte */
  unit(v: number): void { this.u8(v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)); }
  /** a short time in steps of 1/50 s, up to 5.1 s */
  secs(v: number): void { this.u8(v <= 0 ? 0 : v >= 5.1 ? 255 : Math.ceil(v * 50)); }
  raw(b: Uint8Array): void { const a = this.room(b.length); this.buf.set(b, a); }
  /** overwrites a byte written earlier */
  patch(at: number, v: number): void { this.view.setUint8(at, v); }
  take(): Uint8Array<ArrayBuffer> { return this.buf.slice(0, this.n); }
}
/** Throws RangeError when read past the end: callers catch it once, at the message. */
export class ByteReader {
  private view: DataView; private readonly bytes: Uint8Array; at = 0;
  constructor(b: Uint8Array) { this.bytes = b; this.view = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  get left(): number { return this.bytes.length - this.at; }
  u8(): number { return this.view.getUint8(this.at++); }
  i8(): number { return this.view.getInt8(this.at++); }
  u16(): number { const v = this.view.getUint16(this.at, true); this.at += 2; return v; }
  u32(): number { const v = this.view.getUint32(this.at, true); this.at += 4; return v; }
  f32(): number { const v = this.view.getFloat32(this.at, true); this.at += 4; return v; }
  pos(): number { return unpackPos(this.u16()); }
  angle(): number { return unpackAngle(this.u16()); }
  unit(): number { return this.u8() / 255; }
  secs(): number { return this.u8() / 50; }
  raw(n: number): Uint8Array { if (n > this.left) throw new RangeError('short'); const b = this.bytes.subarray(this.at, this.at + n); this.at += n; return b; }
}
function packPos(v: number): number { const k = Math.round(((v + NET.span) / (NET.span * 2)) * 65535); return k < 0 ? 0 : k > 65535 ? 65535 : k; }
function unpackPos(k: number): number { return (k / 65535) * NET.span * 2 - NET.span; }
export function packAngle(a: number): number { return Math.round(((a - TAU * Math.floor((a + PI) / TAU) + PI) / TAU) * 65536) & 65535; }
export function unpackAngle(k: number): number { return (k / 65536) * TAU - PI; }

export const Msg = { input: 1, snapshot: 2 } as const;

// ---------------------------------------------------------------- input: client to server

/** One steering choice. `angle` is 16 bits; -1 = no direction chosen yet. */
export interface NetInput { angle: number; dash: boolean }
export interface InputMessage {
  round: number;
  /** the step the newest input is meant for; the others are for the steps before it */
  tick: number;
  /** number of the next chunk this client needs */
  want: number;
  /** a chunk got lost: send again from `want` */
  gap: boolean;
  count: number; inputs: NetInput[];
}
export function blankInput(): InputMessage {
  return { round: 0, tick: 0, want: 0, gap: false, count: 0, inputs: Array.from({ length: NET.inputMax }, () => ({ angle: -1, dash: false })) };
}
export function writeInput(w: ByteWriter, m: InputMessage): void {
  w.reset(); w.u8(Msg.input); w.u8(m.round); w.u32(m.tick); w.u16(m.want); w.u8((m.gap ? 128 : 0) | m.count);
  for (let i = 0; i < m.count; i++) { const n = m.inputs[i]!; w.u8((n.dash ? 1 : 0) | (n.angle < 0 ? 2 : 0)); w.u16(n.angle < 0 ? 0 : n.angle); }
}
/** Fills `out`. False = malformed. */
export function readInput(b: Uint8Array, out: InputMessage): boolean {
  if (b.length < 12 || b.length > 9 + NET.inputMax * 3 || b[0] !== Msg.input) return false;
  const r = new ByteReader(b); r.u8();
  out.round = r.u8(); out.tick = r.u32(); out.want = r.u16();
  const k = r.u8(); out.gap = k >= 128; out.count = k & 127;
  if (out.count < 1 || out.count > NET.inputMax || b.length !== 9 + out.count * 3) return false;
  for (let i = 0; i < out.count; i++) {
    const n = out.inputs[i]!, f = r.u8(), a = r.u16();
    if (f > 3) return false;
    n.dash = (f & 1) === 1; n.angle = f & 2 ? -1 : a;
  }
  return true;
}

// ---------------------------------------------------------------- snapshot: server to client

export const PHASES = ['countdown', 'arena', 'over'] as const;
export const Flag = { alive: 1, dashing: 2, coiling: 4, coiled: 8, hurt: 16, stunned: 32, safe: 64, rising: 128 } as const;

/** The player's own snake, exact enough to continue the simulation from it. */
export interface OwnState {
  flags: number; gen: number; x: number; y: number; heading: number; kx: number; ky: number; size: number; length: number;
  stun: number; spawnProtect: number; hurtFlash: number; bumpProtect: number; crown: number; winding: number; windingTarget: number; respawn: number;
  /** when coiling: the prey, the loop's age, center, radius, direction and thin point */
  coilTarget: number; coilTime: number; coilX: number; coilY: number; coilR: number; coilDir: number; coilThin: number;
  /** when caught: by whom, and the center of the loop */
  coiledBy: number; holdX: number; holdY: number; strain: number;
}
/** Another snake in view. */
export interface OtherState {
  id: number; gen: number; flags: number; x: number; y: number; heading: number; size: number; length: number;
  presence: number; coilTarget: number; coilTime: number; coilThin: number;
}
export interface DotState { id: number; x: number; y: number; size: number; crown: number }
export interface Chunk { seq: number; tick: number; /** the client must forget everything it knew before this chunk */ reset: boolean; bytes: Uint8Array }
export interface Snapshot {
  round: number; tick: number; phase: number; clock: number; kingId: number; kingX: number; kingY: number;
  /** how many steps ahead of its deadline the newest input arrived; -128 = none yet */
  margin: number;
  own: OwnState;
  others: OtherState[]; otherN: number;
  /** every snake, for the map and the crown list; size 0 = not alive, no place; dotN -1 = not in this snapshot */
  dots: DotState[]; dotN: number;
  chunks: Chunk[]; chunkN: number;
  /** number the next chunk will get */
  nextSeq: number;
}
export function blankSnapshot(): Snapshot {
  const own: OwnState = {
    flags: 0, gen: 0, x: 0, y: 0, heading: 0, kx: 0, ky: 0, size: 0, length: 0, stun: 0, spawnProtect: 0, hurtFlash: 0, bumpProtect: 0, crown: 0, winding: 0, windingTarget: -1, respawn: 0,
    coilTarget: -1, coilTime: 0, coilX: 0, coilY: 0, coilR: 0, coilDir: 1, coilThin: 0, coiledBy: -1, holdX: 0, holdY: 0, strain: 0,
  };
  return {
    round: 0, tick: 0, phase: 0, clock: 0, kingId: -1, kingX: 0, kingY: 0, margin: -128, own, otherN: 0, dotN: -1, chunkN: 0, nextSeq: 0, chunks: [],
    others: Array.from({ length: NET.slots }, () => ({ id: 0, gen: 0, flags: 0, x: 0, y: 0, heading: 0, size: 0, length: 0, presence: 1, coilTarget: -1, coilTime: 0, coilThin: 0 })),
    dots: Array.from({ length: NET.slots }, () => ({ id: 0, x: 0, y: 0, size: 0, crown: 0 })),
  };
}
const slotByte = (v: number): number => (v < 0 ? 255 : v);
const byteSlot = (v: number): number => (v >= NET.slots ? -1 : v);
/** Lengths fit in 16 bits with room to spare: the longest snake is 74. */
const LEN = 512;

export function writeSnapshot(w: ByteWriter, s: Snapshot): void {
  w.reset(); w.u8(Msg.snapshot); w.u8(s.round); w.u32(s.tick); w.u8(s.phase); w.f32(s.clock);
  w.u8(slotByte(s.kingId)); w.pos(s.kingX); w.pos(s.kingY); w.i8(s.margin);
  const o = s.own, moving = o.kx * o.kx + o.ky * o.ky > 1e-6;
  w.u8(o.flags); w.u8(o.gen); w.f32(o.x); w.f32(o.y); w.f32(o.heading); w.f32(o.size); w.u16(Math.round(o.length * LEN));
  w.u8((moving ? 1 : 0) | (o.respawn > 0 ? 2 : 0) | (o.winding > 0 ? 4 : 0) | (o.stun > 0 ? 8 : 0));
  if (moving) { w.f32(o.kx); w.f32(o.ky); }
  if (o.respawn > 0) w.secs(o.respawn);
  if (o.winding > 0) { w.unit(o.winding); w.u8(slotByte(o.windingTarget)); }
  if (o.stun > 0) w.secs(o.stun);
  w.secs(o.spawnProtect); w.secs(o.hurtFlash); w.secs(o.bumpProtect); w.u16(Math.round(o.crown * 10));
  if (o.flags & Flag.coiling) { w.u8(slotByte(o.coilTarget)); w.secs(o.coilTime); w.f32(o.coilX); w.f32(o.coilY); w.f32(o.coilR); w.i8(o.coilDir); w.angle(o.coilThin); }
  if (o.flags & Flag.coiled) { w.u8(slotByte(o.coiledBy)); w.f32(o.holdX); w.f32(o.holdY); w.secs(o.strain); }
  w.u8(s.otherN);
  for (let i = 0; i < s.otherN; i++) {
    const n = s.others[i]!;
    w.u8(n.id | ((n.gen & 7) << 5)); w.u8(n.flags); w.pos(n.x); w.pos(n.y); w.angle(n.heading); w.f32(n.size); w.u16(Math.round(n.length * LEN));
    if (n.flags & Flag.rising) w.unit(n.presence);
    if (n.flags & Flag.coiling) { w.u8(slotByte(n.coilTarget)); w.secs(n.coilTime); w.angle(n.coilThin); }
  }
  w.u8(s.dotN < 0 ? 255 : s.dotN);
  // One byte a side is plenty for a map: half a unit.
  for (let i = 0; i < s.dotN; i++) { const d = s.dots[i]!; w.u8(d.id | (d.size > 0 ? 128 : 0)); if (d.size > 0) { w.unit((d.x + NET.span) / (NET.span * 2)); w.unit((d.y + NET.span) / (NET.span * 2)); w.f32(d.size); } w.u16(Math.round(d.crown * 10)); }
  w.u16(s.nextSeq); w.u8(s.chunkN);
  for (let i = 0; i < s.chunkN; i++) { const c = s.chunks[i]!; w.u16(c.seq); w.u32(c.tick); w.u16(c.bytes.length | (c.reset ? 32768 : 0)); w.raw(c.bytes); }
}
/** Fills `s`; chunk bytes are views into `b`. Throws RangeError on nonsense. */
export function readSnapshot(b: Uint8Array, s: Snapshot): void {
  const r = new ByteReader(b);
  if (r.u8() !== Msg.snapshot) throw new RangeError('kind');
  s.round = r.u8(); s.tick = r.u32(); s.phase = Math.min(PHASES.length - 1, r.u8()); s.clock = r.f32();
  s.kingId = byteSlot(r.u8()); s.kingX = r.pos(); s.kingY = r.pos(); s.margin = r.i8();
  const o = s.own;
  o.flags = r.u8(); o.gen = r.u8(); o.x = r.f32(); o.y = r.f32(); o.heading = r.f32(); o.size = r.f32(); o.length = r.u16() / LEN;
  const has = r.u8();
  o.kx = o.ky = o.respawn = o.winding = o.stun = 0; o.windingTarget = -1;
  if (has & 1) { o.kx = r.f32(); o.ky = r.f32(); }
  if (has & 2) o.respawn = r.secs();
  if (has & 4) { o.winding = r.unit(); o.windingTarget = byteSlot(r.u8()); }
  if (has & 8) o.stun = r.secs();
  o.spawnProtect = r.secs(); o.hurtFlash = r.secs(); o.bumpProtect = r.secs(); o.crown = r.u16() / 10;
  o.coilTarget = o.coiledBy = -1; o.coilTime = 0; o.strain = 0;
  if (o.flags & Flag.coiling) { o.coilTarget = byteSlot(r.u8()); o.coilTime = r.secs(); o.coilX = r.f32(); o.coilY = r.f32(); o.coilR = r.f32(); o.coilDir = r.i8(); o.coilThin = r.angle(); }
  if (o.flags & Flag.coiled) { o.coiledBy = byteSlot(r.u8()); o.holdX = r.f32(); o.holdY = r.f32(); o.strain = r.secs(); }
  s.otherN = r.u8(); if (s.otherN > NET.slots) throw new RangeError('others');
  for (let i = 0; i < s.otherN; i++) {
    const n = s.others[i]!, k = r.u8();
    n.id = k & 31; n.gen = k >> 5; n.flags = r.u8(); n.x = r.pos(); n.y = r.pos(); n.heading = r.angle(); n.size = r.f32(); n.length = r.u16() / LEN;
    if (n.id >= NET.slots) throw new RangeError('slot');
    n.presence = n.flags & Flag.rising ? r.unit() : 1;
    n.coilTarget = -1; n.coilTime = 0;
    if (n.flags & Flag.coiling) { n.coilTarget = byteSlot(r.u8()); n.coilTime = r.secs(); n.coilThin = r.angle(); }
  }
  s.dotN = r.u8(); if (s.dotN === 255) s.dotN = -1; else if (s.dotN > NET.slots) throw new RangeError('dots');
  for (let i = 0; i < s.dotN; i++) {
    const d = s.dots[i]!, k = r.u8(); d.id = k & 31; if (d.id >= NET.slots) throw new RangeError('slot');
    d.size = 0;
    if (k & 128) { d.x = r.unit() * NET.span * 2 - NET.span; d.y = r.unit() * NET.span * 2 - NET.span; d.size = r.f32(); }
    d.crown = r.u16() / 10;
  }
  s.nextSeq = r.u16(); s.chunkN = r.u8();
  for (let i = 0; i < s.chunkN; i++) {
    const c = (s.chunks[i] ??= { seq: 0, tick: 0, reset: false, bytes: b });
    c.seq = r.u16(); c.tick = r.u32(); const l = r.u16(); c.reset = l >= 32768; c.bytes = r.raw(l & 32767);
  }
  if (r.left !== 0) throw new RangeError('tail');
}

// ---------------------------------------------------------------- what is inside a chunk

const Op = { foodAdd: 1, foodGone: 2, foodTaken: 3, enter: 4, leave: 5, event: 6 } as const;
/** Events that cross the wire. Eating is not here: the client sees food fly into a mouth and knows. */
export const NET_EVENTS: readonly EventType[] = [
  'golden', 'goldenSpawn', 'devour', 'bite', 'bump', 'clash', 'near', 'dash', 'crown', 'spawn',
  'coilStart', 'coilClose', 'coilDrain', 'coilBreak', 'coilEnd', 'puff', 'geyser', 'vent', 'finish',
];
const VALUE_TOP = 80;
/** Bodies are sent as points this far apart along the path, each one relative to the last. */
export const BODY_STEP = 1.5;
const BODY_MAX = 56, BODY_Q = 64;

export interface OpSink {
  foodAdd(i: number, x: number, y: number, value: number, kind: number, tint: number, fresh: boolean): void;
  foodGone(i: number): void;
  foodTaken(i: number, by: number): void;
  /** `n` body points, BODY_STEP apart, head first; the arrays are reused */
  enter(tick: number, id: number, gen: number, heading: number, size: number, length: number, xs: Float32Array, ys: Float32Array, n: number): void;
  leave(tick: number, id: number, dead: boolean): void;
  event(tick: number, type: EventType, a: number, b: number, x: number, y: number, v: number, k: number): void;
}
export function opFoodAdd(w: ByteWriter, i: number, x: number, y: number, value: number, kind: number, tint: number, fresh: boolean): void {
  w.u8(Op.foodAdd); w.u16(i | (kind << 10) | (fresh ? 8192 : 0)); w.pos(x); w.pos(y); w.unit(Math.sqrt(value / VALUE_TOP)); w.u8(tint);
}
export function opFoodGone(w: ByteWriter, i: number): void { w.u8(Op.foodGone); w.u16(i); }
export function opFoodTaken(w: ByteWriter, i: number, by: number): void { w.u8(Op.foodTaken); w.u16(i | (by << 10)); }
export function opLeave(w: ByteWriter, id: number, dead: boolean): void { w.u8(Op.leave); w.u8(id | (dead ? 128 : 0)); }
export function opEvent(w: ByteWriter, type: EventType, a: number, b: number, x: number, y: number, v: number, k: number): void {
  const t = NET_EVENTS.indexOf(type); if (t < 0) return;
  w.u8(Op.event); w.u8(t); w.u8(slotByte(a)); w.u8(slotByte(b)); w.pos(x); w.pos(y); w.f32(v); w.u8(k < 0 ? 0 : k > 255 ? 255 : k);
}
const at = { x: 0, y: 0 };
export function opEnter(w: ByteWriter, s: { id: number; heading: number; size: number; length: number; at(d: number, out: { x: number; y: number }): { x: number; y: number } }, gen: number): void {
  const n = Math.min(BODY_MAX, Math.ceil(s.length / BODY_STEP) + 2);
  w.u8(Op.enter); w.u8(s.id); w.u8(gen); w.angle(s.heading); w.f32(s.size); w.u16(Math.round(s.length * LEN)); w.u8(n);
  s.at(0, at); w.f32(at.x); w.f32(at.y);
  let x = Math.fround(at.x), y = Math.fround(at.y);
  for (let i = 1; i < n; i++) {
    s.at(i * BODY_STEP, at);
    // Rounding is measured against what the reader has so far, so it never adds up.
    const dx = Math.max(-127, Math.min(127, Math.round((at.x - x) * BODY_Q))), dy = Math.max(-127, Math.min(127, Math.round((at.y - y) * BODY_Q)));
    w.i8(dx); w.i8(dy); x += dx / BODY_Q; y += dy / BODY_Q;
  }
}
const bodyX = new Float32Array(256), bodyY = new Float32Array(256);
/** Throws RangeError on nonsense. */
export function readOps(bytes: Uint8Array, tick: number, to: OpSink): void {
  const r = new ByteReader(bytes);
  while (r.left > 0) {
    switch (r.u8()) {
      case Op.foodAdd: { const k = r.u16(), x = r.pos(), y = r.pos(), v = r.unit(), t = r.u8(); to.foodAdd(k & 1023, x, y, v * v * VALUE_TOP, (k >> 10) & 7, t, (k & 8192) !== 0); break; }
      case Op.foodGone: to.foodGone(r.u16() & 1023); break;
      case Op.foodTaken: { const k = r.u16(); to.foodTaken(k & 1023, k >> 10); break; }
      case Op.leave: { const k = r.u8(); to.leave(tick, k & 31, k >= 128); break; }
      case Op.enter: {
        const id = r.u8(), gen = r.u8(), heading = r.angle(), size = r.f32(), length = r.u16() / LEN, n = r.u8();
        let x = r.f32(), y = r.f32(); bodyX[0] = x; bodyY[0] = y;
        for (let i = 1; i < n; i++) { x += r.i8() / BODY_Q; y += r.i8() / BODY_Q; bodyX[i] = x; bodyY[i] = y; }
        to.enter(tick, id, gen, heading, size, length, bodyX, bodyY, n); break;
      }
      case Op.event: {
        const t = NET_EVENTS[r.u8()], a = byteSlot(r.u8()), b = byteSlot(r.u8()), x = r.pos(), y = r.pos(), v = r.f32(), k = r.u8();
        if (!t) throw new RangeError('event');
        to.event(tick, t, a, b, x, y, v, k); break;
      }
      default: throw new RangeError('op');
    }
  }
}

// ---------------------------------------------------------------- a bad line, for tests

/** Holds messages back for a while and loses some: lets both ends pretend to be on a poor connection. */
export class BadLine<T> {
  private readonly items: T[] = []; private readonly due: number[] = []; private last = 0;
  readonly lag: number; readonly jitter: number; readonly loss: number; private readonly random: () => number;
  /** lag and jitter in milliseconds (one way), loss 0..1 */
  constructor(o: { lag: number; jitter?: number; loss: number }, random: () => number) { this.lag = o.lag; this.jitter = o.jitter ?? 0; this.loss = o.loss; this.random = random; }
  /** `canLose` is false for lobby messages, which ride on a reliable connection for real */
  push(now: number, item: T, canLose: boolean): void {
    if (canLose && this.random() < this.loss) return;
    this.last = Math.max(this.last, now + this.lag + this.jitter * this.random());
    this.items.push(item); this.due.push(this.last);
  }
  pump(now: number, deliver: (item: T) => void): void {
    while (this.due.length && this.due[0]! <= now) { this.due.shift(); deliver(this.items.shift()!); }
  }
  clear(): void { this.items.length = this.due.length = 0; }
}
export interface LineTrouble { /** one way, ms */ lag: number; jitter?: number; /** 0..1 */ loss: number }
