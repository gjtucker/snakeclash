/** All rooms: finds one for quick play, makes private ones, brings people back to their seat. */
import { randomInt } from 'node:crypto';
import { CODE_LENGTH, CODE_LETTERS, cleanCode, niceCode, type HelloMessage } from '@snake/sim';
import { Room, type Link, type Member, type RoomTimes } from './room.ts';
import type { Store } from './store.ts';

export function makeCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < CODE_LENGTH; i++) c += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
    if (niceCode(c)) return c;
  }
}
export interface Seat { room: Room; member: Member }

export class Lobby {
  readonly rooms = new Map<string, Room>();
  private readonly seats = new Map<string, Seat>();
  private readonly store: Store; private readonly times: RoomTimes; private readonly maxRooms: number;
  /** for tests */
  onRoom: ((r: Room) => void) | null = null;
  constructor(store: Store, times: RoomTimes, maxRooms: number) { this.store = store; this.times = times; this.maxRooms = maxRooms; }

  private make(open: boolean): Room | null {
    if (this.rooms.size >= this.maxRooms) return null;
    let code = makeCode(); while (this.rooms.has(code)) code = makeCode();
    const r = new Room(code, open, this.times, this.store);
    this.rooms.set(code, r); this.onRoom?.(r);
    return r;
  }
  private enter(room: Room, who: HelloMessage, link: Link): Seat { const seat = { room, member: room.join(who, link) }; this.seats.set(seat.member.token, seat); return seat; }

  /** Whoever sits down again gives up the seats they walked away from, so nobody leaves a trail of idle snakes. */
  private clearOld(who: HelloMessage): void {
    for (const s of [...this.seats.values()]) if (!s.member.link && s.member.who.id === who.id && s.member.who.secret === who.secret) this.leave(s);
  }

  quick(who: HelloMessage, link: Link): Seat | 'full' {
    this.clearOld(who);
    // The fullest open room first, so people meet each other.
    let best: Room | null = null;
    for (const r of this.rooms.values()) if (r.welcoming && !r.empty && !r.tired(who.id) && (!best || r.members.length > best.members.length)) best = r;
    const room = best ?? this.make(true);
    return room ? this.enter(room, who, link) : 'full';
  }
  create(who: HelloMessage, link: Link): Seat | 'full' { this.clearOld(who); const r = this.make(false); return r ? this.enter(r, who, link) : 'full'; }
  join(code: string, who: HelloMessage, link: Link): Seat | 'full' | 'badcode' {
    this.clearOld(who);
    const c = cleanCode(code), r = c ? this.rooms.get(c) : undefined;
    return !r || r.empty ? 'badcode' : r.full || r.tired(who.id) ? 'full' : this.enter(r, who, link);
  }
  /** Only with the token, and only for the same person. */
  resume(token: string, who: HelloMessage): Seat | null {
    const s = this.seats.get(token);
    return s && s.room.members.includes(s.member) && s.member.who.id === who.id && s.member.who.secret === who.secret ? s : null;
  }
  leave(s: Seat): void { s.room.leave(s.member); this.seats.delete(s.member.token); }

  step(): void {
    for (const [code, r] of this.rooms) {
      // One broken room must not take the others with it.
      try { r.step(); } catch (e) { console.error('Closing room after an error:', e); for (const m of [...r.members]) m.link?.drop('refused'); r.members.length = 0; }
      if (r.empty) this.rooms.delete(code);
    }
  }
  /** Tokens of people who are gone for good. */
  tidy(): void { for (const [t, s] of this.seats) if (!s.room.members.includes(s.member)) this.seats.delete(t); }
}
