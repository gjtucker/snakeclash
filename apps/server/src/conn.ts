/** One WebSocket: checks everything that comes in, before anybody else sees it. */
import type { WebSocket } from 'ws';
import { BadLine, PROTOCOL, blankInput, parseClientMessage, readInput, type ErrorCode, type HelloMessage, type LineTrouble, type ServerMessage } from '@snake/sim';
import type { Lobby, Seat } from './lobby.ts';
import { Bucket } from './limits.ts';
import type { Link } from './room.ts';

/** Broken messages before we hang up. */
const MAX_BAD = 5;
/** Messages over the limit before we hang up: about two seconds of flooding. A phone waking up sends far fewer. */
const MAX_FLOOD = 400;
/** Bytes waiting in the socket: a client this slow gets no more snapshots until it has caught up. */
const MAX_WAITING = 64 * 1024;
const input = blankInput();

export interface ConnStats { bad: number; flood: number; dropped: number }

export class Conn implements Link {
  private readonly ws: WebSocket; private readonly lobby: Lobby; private readonly stats: ConnStats;
  private who: HelloMessage | null = null; private seat: Seat | null = null;
  private bad = 0; private flood = 0;
  private readonly inputs: Bucket; private readonly words: Bucket;
  private readonly out: BadLine<Uint8Array<ArrayBuffer> | string> | null; private readonly in: BadLine<{ data: Buffer; binary: boolean }> | null;
  alive = true; readonly since: number;

  constructor(ws: WebSocket, lobby: Lobby, stats: ConnStats, trouble: LineTrouble | null) {
    this.ws = ws; this.lobby = lobby; this.stats = stats;
    const now = performance.now(); this.since = now;
    this.inputs = new Bucket(45, 60, now); this.words = new Bucket(3, 12, now);
    this.out = trouble ? new BadLine(trouble, Math.random) : null; this.in = trouble ? new BadLine(trouble, Math.random) : null;
    ws.on('message', (data, binary) => {
      const b = Buffer.isBuffer(data) ? data : Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data)]);
      if (this.in) this.in.push(performance.now(), { data: b, binary }, binary); else this.receive(b, binary);
    });
    ws.on('pong', () => { this.alive = true; });
    ws.on('close', () => this.closed());
    // Oversized or broken frames end up here; the socket closes itself.
    ws.on('error', () => { this.stats.bad++; });
  }
  get greeted(): boolean { return this.who !== null; }
  /** Moves delayed messages along, when a bad line is simulated. */
  pump(now: number): void {
    this.in?.pump(now, (m) => this.receive(m.data, m.binary));
    this.out?.pump(now, (m) => this.put(m));
  }

  private receive(b: Buffer, binary: boolean): void {
    if (this.ws.readyState !== this.ws.OPEN) return;
    const now = performance.now();
    if (!(binary ? this.inputs : this.words).take(now)) {
      this.stats.flood++;
      if (++this.flood > (binary ? MAX_FLOOD : 40)) this.throwOut(4008);
      return;
    }
    if (binary) {
      if (!readInput(b, input)) { this.oops(); return; }
      if (this.seat) this.seat.room.hear(this.seat.member, input, now);
      return;
    }
    const m = parseClientMessage(b.toString('utf8'));
    if (!m) { this.oops(); return; }
    if (m.t === 'hello') { this.hello(m); return; }
    if (!this.who) { this.oops(); return; }
    const s = this.seat;
    switch (m.t) {
      case 'quick': this.enter(() => this.lobby.quick(this.who!, this)); break;
      case 'create': this.enter(() => this.lobby.create(this.who!, this)); break;
      case 'join': this.enter(() => this.lobby.join(m.code, this.who!, this)); break;
      case 'ready': s?.room.setReady(s.member, m.on); break;
      case 'start': s?.room.begin(s.member); break;
      case 'leave': this.stand(); this.send({ t: 'left' }); break;
    }
  }
  private hello(m: HelloMessage): void {
    if (m.v !== PROTOCOL) { this.send({ t: 'error', code: 'version' }); this.hangUp(4001); return; }
    if (this.who) { this.oops(); return; }
    this.who = m;
    const s = m.resume ? this.lobby.resume(m.resume, m) : null;
    if (!s) { this.send({ t: 'welcome', v: PROTOCOL, token: '', resumed: false }); return; }
    const old = s.member.link;
    this.seat = s;
    if (old instanceof Conn) { old.seat = null; old.hangUp(4002); }
    this.send({ t: 'welcome', v: PROTOCOL, token: s.member.token, resumed: true });
    s.room.back(s.member, m, this);
  }
  private enter(find: () => Seat | 'full' | 'badcode'): void {
    this.stand();
    // The room speaks up while we are being seated, so the token follows right after.
    const s = find();
    if (typeof s === 'string') { this.send({ t: 'error', code: s }); return; }
    this.seat = s;
    this.send({ t: 'welcome', v: PROTOCOL, token: s.member.token, resumed: false });
  }
  private stand(): void { if (this.seat) this.lobby.leave(this.seat); this.seat = null; }
  private oops(): void { this.stats.bad++; if (++this.bad >= MAX_BAD) this.throwOut(4000); }
  /** For misuse: no seat is kept, unlike for a lost line. */
  private throwOut(code: number): void { this.stand(); this.hangUp(code); }
  private closed(): void { this.out?.clear(); this.in?.clear(); const s = this.seat; this.seat = null; if (s) s.room.lost(s.member); }

  hangUp(code: number): void { this.stats.dropped++; this.out?.pump(Infinity, (m) => this.put(m)); this.closed(); this.ws.close(code); setTimeout(() => this.ws.terminate(), 1000).unref(); }
  /** The room has let go of this person already. */
  drop(code: ErrorCode): void { this.seat = null; this.send({ t: 'error', code }); this.hangUp(4003); }
  beat(): void { if (!this.alive) { this.ws.terminate(); return; } this.alive = false; this.ws.ping(); }

  private put(m: Uint8Array<ArrayBuffer> | string): void { if (this.ws.readyState === this.ws.OPEN) this.ws.send(m); }
  send(m: ServerMessage): void { const t = JSON.stringify(m); if (this.out) this.out.push(performance.now(), t, false); else this.put(t); }
  sendBytes(b: Uint8Array<ArrayBuffer>): void {
    // Dropping is safe: the client notices the hole in the numbers and asks again.
    if (this.ws.bufferedAmount > MAX_WAITING) return;
    if (this.out) this.out.push(performance.now(), b, true); else this.put(b);
  }
}
