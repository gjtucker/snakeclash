import { describe, expect, it } from 'vitest';
import {
  BadLine, ByteWriter, CODE_LETTERS, Flag, NET, PROTOCOL, Rng, Round, Snake, WORD_NAMES, blankInput, blankSnapshot, cleanCode, niceCode, opEnter, opEvent, opFoodAdd, opFoodGone, opFoodTaken, opLeave,
  packAngle, parseClientMessage, readInput, readOps, readSnapshot, unpackAngle, wordName, writeInput, writeSnapshot, type OpSink,
} from '@snake/sim';
import { NetRound } from '../../client/src/net/net-round.ts';
import { EaterLog, Viewer } from '../src/viewer.ts';
import { makeCode } from '../src/lobby.ts';

const HELLO = { t: 'hello', v: PROTOCOL, id: 'abcdefgh12', secret: 'zyxwvuts98', name: [1, 2], avatar: [3, 4], level: 5, skin: 'pip', trail: '', blade: 'b-1', resume: '' };
const noise = (rng: Rng, n: number): Uint8Array => Uint8Array.from({ length: n }, () => rng.int(256));

describe('binary messages', () => {
  it('carries input both ways', () => {
    const w = new ByteWriter(4), m = blankInput(), out = blankInput();
    m.round = 200; m.tick = 123456; m.want = 700; m.gap = true; m.count = 3;
    m.inputs[0] = { angle: 65535, dash: true }; m.inputs[1] = { angle: -1, dash: false }; m.inputs[2] = { angle: 0, dash: false };
    writeInput(w, m);
    expect(readInput(w.take(), out)).toBe(true);
    expect({ ...out, inputs: out.inputs.slice(0, 3) }).toEqual({ ...m, inputs: m.inputs.slice(0, 3) });
  });
  it('keeps angles within 16-bit precision', () => {
    for (let a = -9; a < 9; a += 0.0137) { const d = unpackAngle(packAngle(a)) - a, off = d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI; expect(Math.abs(off)).toBeLessThan(1e-4); }
  });
  it('carries snapshots both ways, twice into the same object', () => {
    const w = new ByteWriter(8), s = blankSnapshot(), out = blankSnapshot();
    s.round = 3; s.tick = 999; s.phase = 1; s.clock = 12.5; s.kingId = 4; s.kingX = -20; s.kingY = 31; s.margin = -5;
    Object.assign(s.own, { flags: Flag.alive | Flag.coiling, gen: 9, x: 1.5, y: -2.25, heading: 0.5, kx: 3, ky: -4, size: 1234.5, length: 40.5, stun: 0.2, winding: 1, windingTarget: 7, coilTarget: 7, coilTime: 1.2, coilX: 5, coilY: 6, coilR: 2, coilDir: -1, coilThin: 1, crown: 33.3 });
    s.otherN = 2; Object.assign(s.others[0]!, { id: 7, gen: 13, flags: Flag.alive | Flag.coiled, x: 60, y: -60, heading: -3, size: 5e5, length: 74 });
    Object.assign(s.others[1]!, { id: 19, gen: 2, flags: Flag.alive | Flag.rising | Flag.coiling, x: 0, y: 0, heading: 1, size: 20, length: 3, presence: 0.5, coilTarget: 2, coilTime: 3, coilThin: -1 });
    s.dotN = 1; Object.assign(s.dots[0]!, { id: 5, x: 10, y: 20, size: 99, crown: 7.7 });
    s.chunkN = 2; s.nextSeq = 12; s.chunks = [{ seq: 10, tick: 990, reset: true, bytes: Uint8Array.of(1, 2, 3) }, { seq: 11, tick: 999, reset: false, bytes: new Uint8Array(0) }];
    writeSnapshot(w, s); readSnapshot(w.take(), out); const b = w.take(); readSnapshot(b, out);
    expect(out).toMatchObject({ round: 3, tick: 999, phase: 1, clock: 12.5, kingId: 4, margin: -5, otherN: 2, dotN: 1, nextSeq: 12, chunkN: 2 });
    expect(out.own).toMatchObject({ gen: 9, x: 1.5, y: -2.25, kx: 3, ky: -4, size: 1234.5, length: 40.5, windingTarget: 7, coilTarget: 7, coilX: 5, coilDir: -1, coiledBy: -1 });
    expect(out.kingX).toBeCloseTo(-20, 2); expect(out.others[0]!.gen).toBe(13 & 7); expect(out.others[0]!.x).toBeCloseTo(60, 2);
    expect(out.others[1]!).toMatchObject({ id: 19, coilTarget: 2 }); expect(out.others[1]!.presence).toBeCloseTo(0.5, 2); expect(out.dots[0]!.x).toBeCloseTo(10, 0);
    expect([...out.chunks[0]!.bytes]).toEqual([1, 2, 3]); expect(out.chunks[0]!.reset).toBe(true);
    // Every shortened version is refused, none is misread or crashes differently.
    for (let n = 0; n < b.length; n++) expect(() => readSnapshot(b.subarray(0, n), out)).toThrow(RangeError);
  });
  it('carries what happens once', () => {
    const w = new ByteWriter(8), log: unknown[][] = [], s = new Snake(); s.id = 6; s.setSize(3000, true); s.place(10, -4, 0.3);
    for (let i = 0; i < 200; i++) s.moveTo(s.x + Math.cos(i / 9) * 0.3, s.y + Math.sin(i / 9) * 0.3);
    opFoodAdd(w, 899, 5, -6, 4.6, 1, 200, true); opFoodGone(w, 3); opFoodTaken(w, 800, 19); opEnter(w, s, 250); opLeave(w, 6, true); opEvent(w, 'devour', 1, -1, 2, 3, 456, 999); opEvent(w, 'bossEnter', 1, 1, 0, 0, 0, 0);
    const p = { x: 0, y: 0 }; let worst = 0;
    const sink: OpSink = {
      foodAdd: (...a) => log.push(['add', a[0], Math.round(a[1]), Math.round(a[2]), Math.round(a[3] * 5) / 5, a[4], a[5], a[6]]), foodGone: (i) => log.push(['gone', i]), foodTaken: (i, by) => log.push(['taken', i, by]),
      enter: (t, id, gen, _h, size, _l, xs, ys, n) => { log.push(['enter', t, id, gen, size]); for (let i = 0; i < n; i++) { s.at(i * 1.5, p); worst = Math.max(worst, Math.hypot(xs[i]! - p.x, ys[i]! - p.y)); } },
      leave: (t, id, dead) => log.push(['leave', t, id, dead]), event: (...a) => log.push(['event', a[1], a[2], a[3], a[6], a[7]]),
    };
    readOps(w.take(), 77, sink);
    expect(log).toEqual([['add', 899, 5, -6, 4.6, 1, 200, true], ['gone', 3], ['taken', 800, 19], ['enter', 77, 6, 250, 3000], ['leave', 77, 6, true], ['event', 'devour', 1, -1, 456, 255]]);
    expect(worst).toBeLessThan(0.02);
  });
  it('survives noise', () => {
    const rng = new Rng(5), out = blankInput(), snap = blankSnapshot();
    for (let i = 0; i < 20000; i++) {
      const b = noise(rng, rng.int(48)); if (b.length && rng.chance(0.7)) b[0] = 1 + rng.int(2);
      const ok = readInput(b, out); if (ok) { expect(out.count).toBeGreaterThan(0); expect(out.count).toBeLessThanOrEqual(NET.inputMax); }
      try { readSnapshot(b, snap); } catch (e) { expect(e).toBeInstanceOf(RangeError); }
    }
  });
});

describe('lobby messages', () => {
  it('copies known fields only', () => {
    expect(parseClientMessage(JSON.stringify({ ...HELLO, size: 1e9, crown: 99 }))).toEqual(HELLO);
    expect(parseClientMessage('{"t":"quick","coins":5}')).toEqual({ t: 'quick' });
  });
  it('refuses everything else', () => {
    const bad: object[] = [{ id: 'short' }, { id: 5 }, { secret: '' }, { name: [1] }, { name: ['Bob', 'x'] }, { name: [1, 9999] }, { name: [1.5, 0] }, { name: 'Bob' }, { avatar: [256] }, { avatar: new Array(9).fill(0) }, { level: 0 }, { level: 1e9 }, { skin: 'A B' }, { skin: 'x'.repeat(25) }, { skin: '<img>' }, { blade: 5 }, { resume: '!!' }];
    for (const b of bad) expect(parseClientMessage(JSON.stringify({ ...HELLO, ...b })), JSON.stringify(b)).toBeNull();
    for (const t of ['', '{', 'null', '5', '[]', '{"t":"nope"}', '{"t":"join"}', '{"t":"ready"}', '{"t":["quick"]}', '{"__proto__":{"t":"quick"}}'.replace('__proto__', 'x')]) expect(parseClientMessage(t)).toBeNull();
  });
  it('recognises another version whatever else it says', () => { expect(parseClientMessage('{"t":"hello","v":99,"new":true}')).toMatchObject({ t: 'hello', v: 99 }); });
  it('survives noise', () => {
    const rng = new Rng(8), text = JSON.stringify(HELLO);
    for (let i = 0; i < 5000; i++) { const a = [...text]; for (let k = 0; k < 1 + rng.int(4); k++) a[rng.int(a.length)] = String.fromCharCode(rng.int(300)); expect(() => parseClientMessage(a.join(''))).not.toThrow(); }
  });
});

describe('names and codes', () => {
  it('has enough different words', () => {
    for (const l of [WORD_NAMES.first, WORD_NAMES.second]) { expect(l.length).toBeGreaterThanOrEqual(80); expect(new Set(l).size).toBe(l.length); for (const x of l) expect(x).toMatch(/^[A-Z][a-z]{2,9}$/); }
    expect(wordName([0, 0])).toBe('Sunny Otter'); expect(wordName([9999, -1])).toBe('Sunny Otter');
  });
  it('makes codes that are easy to read aloud and never rude', () => {
    for (let i = 0; i < 5000; i++) { const c = makeCode(); expect(c).toHaveLength(5); expect(c).toMatch(/^[^AEIOUSLNW0-9]+$/); expect(niceCode(c)).toBe(true); expect(cleanCode(c)).toBe(c); }
    expect(CODE_LETTERS).not.toMatch(/[AEIOU]/);
    expect(cleanCode(' bcd-fg ')).toBe('BCDFG'); expect(cleanCode('ABCDE')).toBeNull(); expect(cleanCode(5)).toBeNull(); expect(cleanCode('B'.repeat(50))).toBeNull();
  });
});

describe('prediction', () => {
  it('moves your snake exactly as the server does, through zones and dashes', () => {
    for (const biome of [1, 2, 4, 5]) {
      // Alone in the arena, so nothing unpredictable can happen.
      const round = new Round({ seed: 40 + biome, world: 1, mode: 'crown', biome, modifier: 'none', bots: 19, players: [{ name: 'a', skin: '' }] });
      for (const s of round.snakes) if (s.id > 0) { s.alive = false; s.respawn = -1; }
      for (let i = 0; i < round.food.cap; i++) round.food.remove(i);
      const viewer = new Viewer(), eaters = new EaterLog(), late: Uint8Array[] = [], inbox = new Map<number, { angle: number; dash: boolean }>(), msg = blankInput(), input = { angle: Number.NaN, dash: false };
      const net = new NetRound({ t: 'start', round: 1, seed: 1, biome, seconds: 180, slot: 0, zones: round.zones.map((z) => ({ ...z })), people: [] }, (b) => {
        readInput(b, msg); for (let i = 0; i < msg.count; i++) if (msg.inputs[i]!.angle >= 0) inbox.set(msg.tick - i, { angle: unpackAngle(msg.inputs[i]!.angle), dash: msg.inputs[i]!.dash });
      });
      net.receive(viewer.build(round, 1, 0, -128, eaters));
      const want = { angle: 0, dash: false }; let visited = 0;
      for (let t = 1; t < 2400; t++) {
        // Tour the zones.
        const z = round.zones[Math.floor(t / 300) % round.zones.length]!, me = net.me;
        want.angle = Math.atan2(z.y - me.y, z.x - me.x) + Math.sin(t / 20) * 0.6; want.dash = t % 90 < 30;
        net.frame(1 / 30, want);
        const i = inbox.get(round.tick + 1); if (i) { input.angle = i.angle; input.dash = i.dash; }
        round.step([input]);
        for (let k = 0; k < round.food.cap; k++) round.food.remove(k);
        if (round.zones.some((q) => (q.x - round.snakes[0]!.x) ** 2 + (q.y - round.snakes[0]!.y) ** 2 < q.r * q.r)) visited++;
        viewer.note(round, 0); viewer.heard(msg.want, msg.gap, t * 33);
        if (t % 2 === 0) late.push(viewer.build(round, 1, 0, msg.tick - round.tick, eaters));
        if (late.length > 3) net.receive(late.shift()!);
      }
      expect(visited).toBeGreaterThan(60);
      expect(net.stats.errorCount).toBeGreaterThan(600); expect(net.stats.snaps).toBe(0);
      expect(net.stats.errorSum / net.stats.errorCount).toBeLessThan(0.005);
    }
  });
});

describe('bad line', () => {
  it('delays in order and only loses what may be lost', () => {
    const l = new BadLine<number>({ lag: 100, jitter: 30, loss: 0.5 }, new Rng(1).next.bind(new Rng(1))), got: number[] = [];
    for (let i = 0; i < 100; i++) l.push(i, i, i % 2 === 0);
    l.pump(99, (v) => got.push(v)); expect(got).toHaveLength(0);
    l.pump(1000, (v) => got.push(v)); expect(got).toEqual([...got].sort((a, b) => a - b)); expect(got.filter((v) => v % 2)).toHaveLength(50); expect(got.length).toBeLessThan(90);
  });
});
