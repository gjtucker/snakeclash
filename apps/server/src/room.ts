/** One room: people come together, play a round on the server's own simulation, see the results, play again. */
import { randomInt, randomUUID } from 'node:crypto';
import { ARENA, BIOMES, DT, ECONOMY, SKINS } from '@snake/content';
import {
  NET, Round, WORD_NAMES, unpackAngle, type ErrorCode, type HelloMessage, type InputMessage, type OverMessage, type OverRow, type Participant, type PlayerInput, type RoomState, type ServerMessage, type Snake,
} from '@snake/sim';
import type { Store } from './store.ts';
import { EaterLog, Viewer } from './viewer.ts';

export interface RoomTimes { /** seconds */ lobby: number; privateStart: number; round: number; results: number; resume: number; idle: number }
export const ROOM_TIMES: RoomTimes = { lobby: 5, privateStart: 3, round: ARENA.crownSeconds, results: 12, resume: NET.resumeSeconds, idle: 60 };
/** Too late to join a running round. */
const LAST_CALL = 20;
/** Without input for this long, a pilot keeps the snake out of trouble. */
const PILOT_AFTER = 2;
const PILOT_SKILL = 0.5;
const RING = 64;
/** Fresh starts one person can have in a running round. More would feed a friend with new snakes. */
const MAX_SEATS = 3;

/** The connection as the room sees it. */
export interface Link { send(m: ServerMessage): void; sendBytes(b: Uint8Array<ArrayBuffer>): void; drop(code: ErrorCode): void }

export class Member {
  readonly token = randomUUID();
  link: Link | null;
  who: HelloMessage;
  readonly no: number;
  ready = false;
  /** seconds since the connection was lost, or since the last input */
  gone = 0; quiet = 0;
  slot = -1; joinedAt = 0;
  viewer = new Viewer();
  /** the last results, in case the line was down when they went out */
  over: OverMessage | null = null;
  margin = -128;
  readonly input: PlayerInput = { angle: Number.NaN, dash: false };
  private lastTick = -1;
  private readonly ticks = new Int32Array(RING).fill(-1); private readonly angles = new Int32Array(RING); private readonly dashes = new Uint8Array(RING);
  constructor(no: number, who: HelloMessage, link: Link) { this.no = no; this.who = who; this.link = link; }

  newRound(slot: number, tick: number): void {
    this.slot = slot; this.joinedAt = tick; this.viewer = new Viewer(); this.quiet = 0;
    this.input.angle = Number.NaN; this.input.dash = false;
    this.resync();
  }
  resync(): void { this.margin = -128; this.lastTick = -1; this.ticks.fill(-1); }
  private set(angle: number, dash: boolean): void { if (angle >= 0) this.input.angle = unpackAngle(angle); this.input.dash = dash; }
  /** Steering is all a client can say. Steps too far ahead are refused. */
  hear(m: InputMessage, tick: number, now: number): void {
    this.viewer.heard(m.want, m.gap, now);
    if (m.tick > tick + NET.maxAhead) return;
    this.quiet = 0;
    const early = Math.max(-127, Math.min(127, m.tick - tick));
    if (m.tick > this.lastTick) this.margin = early;
    if (early <= 0) {
      // Late, but still the newest wish we know of.
      if (m.tick > this.lastTick) { this.lastTick = m.tick; const n = m.inputs[0]!; this.set(n.angle, n.dash); }
      return;
    }
    for (let i = 0; i < m.count; i++) {
      const t = m.tick - i, n = m.inputs[i]!, k = t & (RING - 1);
      if (t <= tick) break;
      if (this.ticks[k] === t) continue;
      this.ticks[k] = t; this.angles[k] = n.angle; this.dashes[k] = n.dash ? 1 : 0;
    }
  }
  /** The input for the step about to run; without one, the last wish stands. */
  use(tick: number): void {
    const k = tick & (RING - 1);
    if (this.ticks[k] === tick) { this.lastTick = tick; this.set(this.angles[k]!, this.dashes[k] === 1); }
  }
}

const skins = SKINS.map((s) => s.id);
function makeBot(slot: number): Participant {
  const level = 1 + randomInt(30);
  return {
    slot, bot: true, name: [randomInt(WORD_NAMES.first.length), randomInt(WORD_NAMES.second.length)], avatar: [randomInt(20), randomInt(12), randomInt(6), 0], level,
    skin: skins[randomInt(skins.length)] ?? '', trail: '', blade: '', best: 400 + randomInt(100 + level * 120), crown: randomInt(5 + level * 2),
  };
}

export class Room {
  readonly code: string; readonly open: boolean;
  state: RoomState = 'lobby';
  /** seconds to the next change, -1 = waiting */
  timer: number;
  readonly members: Member[] = [];
  round: Round | null = null; roundNo = 0;
  people: Participant[] = [];
  /** best size of each slot over all its lives this round */
  readonly best = new Float64Array(NET.slots);
  private readonly inputs: (PlayerInput | null)[] = new Array<PlayerInput | null>(NET.slots).fill(null);
  private readonly eaters = new EaterLog();
  private readonly seatings = new Map<string, number>();
  private nextNo = 1; private overFor = 0;
  private readonly times: RoomTimes; private readonly store: Store;
  /** for tests: runs after every step */
  onStep: ((r: Round) => void) | null = null;

  constructor(code: string, open: boolean, times: RoomTimes, store: Store) { this.code = code; this.open = open; this.times = times; this.store = store; this.timer = open ? times.lobby : -1; }

  get full(): boolean { return this.members.length >= NET.people; }
  get empty(): boolean { return this.members.length === 0; }
  /** Worth sending a stranger to? */
  get welcoming(): boolean { return this.open && !this.full && !(this.state === 'play' && this.round && this.times.round - this.round.clock < Math.min(LAST_CALL, this.times.round / 3)); }

  /** Has this person come and gone too often this round? */
  tired(id: string): boolean { return this.state === 'play' && (this.seatings.get(id) ?? 0) >= MAX_SEATS; }

  // ---------------------------------------------------------------- coming and going

  join(who: HelloMessage, link: Link): Member {
    const m = new Member(this.nextNo++, who, link);
    this.members.push(m);
    if (this.state === 'play' && this.round) this.seat(m);
    this.tell();
    return m;
  }
  leave(m: Member): void {
    const i = this.members.indexOf(m); if (i < 0) return;
    this.members.splice(i, 1);
    if (m.slot >= 0 && this.round && this.state === 'play') {
      this.round.seat(m.slot, null); this.inputs[m.slot] = null; this.best[m.slot] = this.round.snakes[m.slot]!.size;
      const p = makeBot(m.slot); this.people[m.slot] = p;
      this.all({ t: 'who', round: this.roundNo, who: p });
    }
    m.slot = -1;
    this.checkReady(); this.tell();
  }
  lost(m: Member): void { m.link = null; m.gone = 0; m.ready = false; this.pilot(m, true); this.tell(); }
  back(m: Member, who: HelloMessage, link: Link): void {
    m.link = link; m.gone = 0; m.quiet = 0; m.who = { ...who };
    if (this.round && this.state !== 'lobby' && m.slot >= 0) { m.viewer.restart(); m.resync(); link.send(this.startFor(m)); this.pilot(m, false); if (this.state === 'results' && m.over) link.send({ ...m.over, nextIn: Math.max(0, this.timer) }); }
    this.tell();
  }
  setReady(m: Member, on: boolean): void { if (this.state !== 'lobby' || m.ready === on) return; m.ready = on; this.checkReady(); this.tell(); }
  /** Only the host of a private room, the person who has been there longest. */
  begin(m: Member): void { if (!this.open && this.state === 'lobby' && this.timer < 0 && m === this.members[0]) { this.timer = this.times.privateStart; this.tell(); } }
  private checkReady(): void {
    if (this.open || this.state !== 'lobby') return;
    const here = this.members.filter((m) => m.link);
    if (this.timer < 0 && here.length > 0 && here.every((m) => m.ready)) this.timer = this.times.privateStart;
  }

  // ---------------------------------------------------------------- talking

  private all(m: ServerMessage): void { for (const x of this.members) x.link?.send(m); }
  tell(): void {
    const people = this.members.map((m) => ({ no: m.no, name: m.who.name, avatar: m.who.avatar, skin: m.who.skin, level: m.who.level, ready: m.ready, here: m.link !== null }));
    const startsIn = this.timer < 0 ? -1 : Math.round(this.timer * 10) / 10, host = this.members[0]?.no ?? 0;
    for (const m of this.members) m.link?.send({ t: 'room', code: this.code, open: this.open, state: this.state, startsIn, host, you: m.no, people });
  }
  private startFor(m: Member): ServerMessage {
    const r = this.round!;
    return { t: 'start', round: this.roundNo, seed: r.cfg.seed, biome: r.biomeIndex, seconds: r.arenaSeconds, slot: m.slot, zones: r.zones, people: this.people };
  }

  // ---------------------------------------------------------------- the round

  private card(m: Member, slot: number): Participant {
    const w = m.who, past = this.store.find(w.id, w.secret);
    return { slot, bot: false, name: w.name, avatar: w.avatar, level: w.level, skin: w.skin, trail: w.trail, blade: w.blade, best: past?.size ?? 0, crown: past?.crown ?? 0 };
  }
  private startRound(): void {
    const seed = randomInt(2 ** 31), n = this.members.length;
    this.roundNo = (this.roundNo + 1) & 255;
    this.seatings.clear(); for (const m of this.members) this.seatings.set(m.who.id, 1);
    this.people = []; this.inputs.fill(null); this.best.fill(0); this.eaters.clear();
    this.members.forEach((m, i) => { m.newRound(i, 0); m.ready = false; this.people.push(this.card(m, i)); this.inputs[i] = m.input; });
    for (let i = n; i < NET.slots; i++) this.people.push(makeBot(i));
    this.round = new Round({
      seed, world: 1, mode: 'crown', biome: randomInt(BIOMES.length), modifier: 'none', arenaSeconds: this.times.round, bots: NET.slots - n,
      players: this.members.map((m, i) => ({ name: `P${i}`, skin: m.who.skin })),
    });
    this.eaters.note(this.round);
    this.state = 'play'; this.timer = -1; this.overFor = 0;
    for (const m of this.members) { if (!m.link) this.pilot(m, true); m.link?.send(this.startFor(m)); }
    this.tell(); this.snapshots();
  }
  /** Someone new takes the place of the bot that will be missed least. */
  private seat(m: Member): void {
    const r = this.round!;
    let pick = -1;
    for (let i = 0; i < NET.slots; i++) {
      const s = r.snakes[i]!;
      if (s.kind !== 'bot' || i === r.kingId) continue;
      if (pick < 0 || value(s) < value(r.snakes[pick]!)) pick = i;
    }
    if (pick < 0) return;
    this.seatings.set(m.who.id, (this.seatings.get(m.who.id) ?? 0) + 1);
    r.seat(pick, { name: `P${m.no}`, skin: m.who.skin });
    m.newRound(pick, r.tick);
    this.inputs[pick] = m.input; this.best[pick] = r.snakes[pick]!.size;
    const p = this.card(m, pick); this.people[pick] = p;
    for (const x of this.members) if (x !== m) { x.link?.send({ t: 'who', round: this.roundNo, who: p }); x.viewer.noteSpawn(r.snakes[pick]!); }
    m.link?.send(this.startFor(m));
  }
  private pilot(m: Member, on: boolean): void {
    if (!this.round || m.slot < 0) return;
    const s = this.round.snakes[m.slot]!;
    if (on && s.brain === 'none') { s.brain = 'pilot'; s.skill = PILOT_SKILL; s.thinkAt = this.round.tick; } else if (!on && s.brain === 'pilot') { s.brain = 'none'; s.wantDash = false; m.input.angle = Number.NaN; m.input.dash = false; }
  }

  hear(m: Member, msg: InputMessage, now: number): void {
    if (!this.round || m.slot < 0 || msg.round !== this.roundNo) return;
    m.hear(msg, this.round.tick, now);
    this.pilot(m, false);
  }

  /** 30 times a second. */
  step(): void {
    for (let i = this.members.length - 1; i >= 0; i--) {
      const m = this.members[i]!;
      if (!m.link) { m.gone += DT; if (m.gone > this.times.resume) this.leave(m); }
      else if (this.state === 'play') {
        m.quiet += DT;
        if (m.quiet > this.times.idle) { const l = m.link; this.leave(m); l.drop('idle'); } else if (m.quiet > PILOT_AFTER) this.pilot(m, true);
      }
    }
    if (this.empty) return;
    if (this.timer > 0) {
      this.timer -= DT;
      if (this.timer <= 0) { this.startRound(); return; }
    }
    const r = this.round;
    if (!r || this.state === 'lobby') return;
    // The snakes keep moving for a moment after the end, then rest.
    if (this.state === 'results') { this.overFor += DT; if (this.overFor > 4) return; }
    for (const m of this.members) if (m.slot >= 0) m.use(r.tick + 1);
    r.step(this.inputs);
    this.eaters.note(r);
    for (let i = 0; i < NET.slots; i++) { const s = r.snakes[i]!; if (s.size > this.best[i]!) this.best[i] = s.size; }
    for (const m of this.members) if (m.link && m.slot >= 0) m.viewer.note(r, m.slot);
    this.onStep?.(r);
    if (r.tick % NET.snapshotEvery === 0) this.snapshots();
    if (r.phase === 'over' && this.state === 'play') this.finish(r);
  }
  private snapshots(): void {
    const r = this.round!;
    for (const m of this.members) if (m.link && m.slot >= 0) m.link.sendBytes(m.viewer.build(r, this.roundNo, m.slot, m.margin, this.eaters));
    this.eaters.clear();
  }
  private finish(r: Round): void {
    this.state = 'results'; this.timer = this.times.results; this.overFor = 0;
    const rows: OverRow[] = this.people.map((who, i) => ({ who, crown: Math.round(r.snakes[i]!.crownTime * 10) / 10, best: Math.round(this.best[i]!) }));
    rows.sort((a, b) => b.crown - a.crown || b.best - a.best);
    for (const m of this.members) {
      if (m.slot < 0) continue;
      const at = rows.findIndex((x) => x.who.slot === m.slot), row = rows[at]!, seconds = Math.min(r.arenaSeconds, r.played, (r.tick - m.joinedAt) * DT);
      const paid = seconds >= Math.min(ARENA.minPaySeconds, r.arenaSeconds / 2);
      m.over = { t: 'over', round: this.roundNo, rows, place: at + 1, coins: !paid ? 0 : at < 3 ? ECONOMY.winCoins : ECONOMY.lossCoins, seconds, nextIn: this.times.results };
      m.link?.send(m.over);
      if (paid) this.store.record({ id: m.who.id, secret: m.who.secret, name: m.who.name, avatar: m.who.avatar, level: m.who.level, skin: m.who.skin, size: row.best, crown: row.crown, won: at === 0 });
    }
    this.tell();
  }
}
function value(s: Snake): number { return s.crownTime * 20 + s.size; }
