/** Connection to the Crown Arena server: lobby, rounds, coming back after a lost line. No DOM, so tests run it in Node. */
import {
  BadLine, NET, PROTOCOL, parseServerMessage,
  type Leaderboard, type LineTrouble, type LobbyPerson, type NamePair, type OverMessage, type Participant, type RoomState, type ServerMessage,
} from '@snake/sim';
import { NetRound } from './net-round.ts';

/**
 * offline: no server, or the line was lost for good. full: no room left. version: page and server are of different age, reload.
 * badcode: no room with that code. idle: taken out after a minute without steering. refused: the server closed the door.
 */
export type NetError = 'offline' | 'full' | 'version' | 'badcode' | 'idle' | 'refused';
export type NetState = 'idle' | 'connecting' | 'lobby' | 'playing' | 'results' | 'reconnecting' | 'error';

/** What the server learns about a player: nothing personal. `id` and `secret` are random and made on this device. */
export interface NetProfile { id: string; secret: string; name: NamePair; avatar: number[]; level: number; skin: string; trail: string; blade: string }
export interface RoomInfo {
  code: string; /** true = quick play room */ open: boolean; state: RoomState;
  /** when the next round starts, on the performance.now() clock in ms; 0 = waiting */
  startsAt: number;
  people: LobbyPerson[]; /** your number in `people` */ you: number; /** may press start (private rooms) */ isHost: boolean; ready: boolean;
}
export interface RankRow {
  slot: number; you: boolean; name: NamePair; bot: boolean; /** crown seconds this round */ crown: number; /** best size this round */ best: number;
  skin: string; trail: string; blade: string; avatar: number[]; level: number; /** for the inspect card: records from earlier rounds */ who: Participant;
}
export interface NetResult {
  ranking: RankRow[]; /** 1 = winner */ place: number; /** top three */ win: boolean;
  /** coins before any multiplier, decided by the server */ coins: number; seconds: number; me: RankRow; /** performance.now() time of the rematch */ nextAt: number;
}
export interface NetClientOptions {
  profile: NetProfile;
  /** default: /ws on the server this page came from */
  url?: string;
  /** pretend the line is bad, for tests */
  trouble?: LineTrouble | null;
  /** token of an earlier NetClient (`client.token`), to take a seat back after a page reload */
  resume?: string;
}

const CONNECT_MS = 7000;

export function defaultUrl(): string { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; }
/** 128 random bits: for the player's id and secret. */
export function randomKey(): string { return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); }

export class NetClient {
  state: NetState = 'idle'; error: NetError | null = null;
  room: RoomInfo | null = null; round: NetRound | null = null; result: NetResult | null = null;
  token: string;
  /** something in state, error, room or result changed */
  onChange: (() => void) | null = null;
  /** a new round begins: make a NetSession */
  onRound: ((r: NetRound) => void) | null = null;
  private readonly o: NetClientOptions; private readonly url: string;
  private ws: WebSocket | null = null; private wish: string | null = null; private lostAt = 0; private tries = 0; private timer: ReturnType<typeof setTimeout> | undefined; private guard: ReturnType<typeof setTimeout> | undefined;
  private readonly out: BadLine<string | Uint8Array<ArrayBuffer>> | null; private readonly in: BadLine<string | Uint8Array> | null; private pump: ReturnType<typeof setInterval> | undefined;

  constructor(o: NetClientOptions) {
    this.o = o; this.url = o.url ?? defaultUrl(); this.token = o.resume ?? '';
    this.out = o.trouble ? new BadLine(o.trouble, Math.random) : null; this.in = o.trouble ? new BadLine(o.trouble, Math.random) : null;
  }
  /** Joins an open room or starts one. */
  quick(): void { this.begin(JSON.stringify({ t: 'quick' })); }
  /** Makes a private room; its code is in `room.code`. */
  create(): void { this.begin(JSON.stringify({ t: 'create' })); }
  join(code: string): void { this.begin(JSON.stringify({ t: 'join', code: code.slice(0, 16) })); }
  /** Back to a seat from before a page reload, if the server still holds it. */
  resume(): void { this.begin(null); }
  ready(on: boolean): void { this.say({ t: 'ready', on }); }
  start(): void { this.say({ t: 'start' }); }
  /** Leaves for good and closes the line. */
  leave(): void { this.say({ t: 'leave' }); if (this.out) this.out.pump(Infinity, (m) => this.put(m)); this.hangUp(); this.token = ''; this.room = null; this.round = null; this.set('idle'); }

  private begin(wish: string | null): void {
    this.hangUp(); this.error = null; this.room = null; this.round = null; this.result = null; this.wish = wish; if (wish) this.token = '';
    this.set('connecting'); this.connect();
  }
  private set(s: NetState): void { this.state = s; this.onChange?.(); }
  private fail(e: NetError): void { this.hangUp(); this.token = ''; this.error = e; this.set('error'); }
  private hangUp(): void {
    const w = this.ws; this.ws = null; clearTimeout(this.timer); clearTimeout(this.guard); clearInterval(this.pump); this.out?.clear(); this.in?.clear();
    if (w) { w.onopen = w.onclose = w.onmessage = null; w.onerror = () => { /* already given up on */ }; w.close(); }
  }

  private connect(): void {
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.fail('offline'); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    this.guard = setTimeout(() => this.lost(), CONNECT_MS);
    ws.onopen = () => {
      const p = this.o.profile;
      this.say({ t: 'hello', v: PROTOCOL, id: p.id, secret: p.secret, name: p.name, avatar: p.avatar, level: p.level, skin: p.skin, trail: p.trail, blade: p.blade, resume: this.token });
    };
    ws.onmessage = (e: MessageEvent<unknown>) => {
      const m = typeof e.data === 'string' ? e.data : new Uint8Array(e.data as ArrayBuffer);
      if (this.in) this.in.push(performance.now(), m, typeof m !== 'string'); else this.take(m);
    };
    ws.onclose = () => this.lost();
    ws.onerror = () => { /* a close always follows */ };
    if (this.in) this.pump = setInterval(() => { const now = performance.now(); this.out!.pump(now, (m) => this.put(m)); this.in!.pump(now, (m) => { if (this.ws === ws) this.take(m); }); }, 4);
  }
  private lost(): void {
    const had = this.state; this.hangUp();
    // Only a seat in a room is worth coming back to.
    if (!this.token) { this.fail('offline'); return; }
    if (had !== 'reconnecting') { this.lostAt = performance.now(); this.tries = 0; this.wish = null; this.set('reconnecting'); }
    if (performance.now() - this.lostAt > NET.resumeSeconds * 1000) { this.fail('offline'); return; }
    this.timer = setTimeout(() => this.connect(), Math.min(2000, 300 * 1.6 ** this.tries++));
  }

  private put(m: string | Uint8Array<ArrayBuffer>): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(m); }
  private post(m: string | Uint8Array<ArrayBuffer>): void { if (this.out) this.out.push(performance.now(), m, typeof m !== 'string'); else this.put(m); }
  private say(m: object): void { this.post(JSON.stringify(m)); }
  private readonly sendInput = (b: Uint8Array<ArrayBuffer>): void => {
    // Old steering is worthless: skip it while the line is stuck.
    if (this.ws && this.ws.bufferedAmount < 2000) this.post(b);
  };

  private take(m: string | Uint8Array): void {
    if (typeof m !== 'string') { this.round?.receive(m); return; }
    const s = parseServerMessage(m); if (s) this.hear(s);
  }
  private hear(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome':
        clearTimeout(this.guard);
        if (m.token) { this.token = m.token; this.tries = 0; return; }
        if (this.wish) { const w = this.wish; this.wish = null; this.post(w); } else { this.token = ''; this.fail('offline'); }
        return;
      case 'room':
        this.room = { code: m.code, open: m.open, state: m.state, startsAt: m.startsIn < 0 ? 0 : performance.now() + m.startsIn * 1000, people: m.people, you: m.you, isHost: !m.open && m.host === m.you, ready: m.people.find((p) => p.no === m.you)?.ready ?? false };
        this.set(m.state === 'play' && this.round ? 'playing' : m.state === 'results' && this.result ? 'results' : 'lobby');
        return;
      case 'start':
        if (this.round && this.round.number === m.round && this.round.seed === m.seed && this.round.meId === m.slot) { this.round.rewire(m, this.sendInput); this.set('playing'); return; }
        this.result = null; this.round = new NetRound(m, this.sendInput); this.set('playing'); this.onRound?.(this.round);
        return;
      case 'who': if (this.round?.number === m.round) this.round.meet(m.who); return;
      case 'over': this.result = this.results(m); this.set('results'); return;
      case 'error': this.fail(m.code); return;
      case 'left': return;
    }
  }
  private results(m: OverMessage): NetResult {
    const mine = this.round?.meId ?? -1;
    const ranking = m.rows.map((r): RankRow => ({
      slot: r.who.slot, you: r.who.slot === mine, name: r.who.name, bot: r.who.bot, crown: r.crown, best: r.best, skin: r.who.skin, trail: r.who.trail, blade: r.who.blade, avatar: r.who.avatar, level: r.who.level, who: r.who,
    }));
    return { ranking, place: m.place, win: m.place <= 3, coins: m.coins, seconds: m.seconds, me: ranking[m.place - 1]!, nextAt: performance.now() + m.nextIn * 1000 };
  }
}

// ---------------------------------------------------------------- the small web API

/** Null = the server cannot be reached. Pass your id to have your own rows marked with `me`. */
export async function fetchLeaderboard(id = '', base = ''): Promise<Leaderboard | null> {
  try { const r = await fetch(`${base}/api/leaderboard${id ? `?id=${encodeURIComponent(id)}` : ''}`, { signal: AbortSignal.timeout(6000) }); return r.ok ? ((await r.json()) as Leaderboard) : null; } catch { return null; }
}
/** Deletes everything the server holds about this player. False = it could not be done, try again later. */
export async function forgetMe(p: { id: string; secret: string }, base = ''): Promise<boolean> {
  try { const r = await fetch(`${base}/api/forget`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id, secret: p.secret }), signal: AbortSignal.timeout(6000) }); return r.ok; } catch { return false; }
}
