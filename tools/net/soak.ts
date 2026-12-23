/**
 * Plays a whole online round on a bad line and compares what every client shows with what the server knows.
 *   npx tsx tools/net/soak.ts [--full] [--lag=150] [--loss=0.02] [--jitter=15] [--clients=12] [--round=30] [--no-cheat]
 * lag is in ms for each direction, so 150 means 300 ms there and back.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CROWN, DT, FOOD } from '../../packages/content/src/index.ts';
import { NET, type Round } from '../../packages/sim/src/index.ts';
import { NetClient, fetchLeaderboard, randomKey, type NetProfile } from '../../apps/client/src/net/client.ts';
import type { NetRound } from '../../apps/client/src/net/net-round.ts';
import { startServer } from '../../apps/server/src/server.ts';
import type { Room } from '../../apps/server/src/room.ts';
import { CHEAT, PATIENT, cheat, type CheatReport } from './cheat.ts';
import { Driver } from './driver.ts';

const arg = (k: string, d: number): number => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? Number(a.split('=')[1]) : d; };
const full = process.argv.includes('--full'), withCheat = !process.argv.includes('--no-cheat');
const seconds = arg('round', full ? 180 : 30), N = arg('clients', NET.people), lag = arg('lag', 150), loss = arg('loss', 0.02), jitter = arg('jitter', 15);
const problems: string[] = [];
const check = (ok: boolean, text: string): void => { if (!ok) problems.push(text); };
process.on('uncaughtException', (e) => { console.error('EXCEPTION', e); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error('REJECTION', e); process.exit(1); });
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- what the server knew at each step
/** how far behind the head bodies are compared */
const NECK = 8;
const H = 256, S = NET.slots;
class History {
  tick = new Int32Array(H).fill(-1); king = new Int8Array(H);
  x = new Float64Array(H * S); y = new Float64Array(H * S); mx = new Float64Array(H * S); my = new Float64Array(H * S); size = new Float64Array(H * S); gen = new Int32Array(H * S).fill(-1);
  food = new Uint8Array(H * FOOD.max); foodGen = new Uint8Array(H * FOOD.max);
  newest = 0; steps = 0; crownWrong = 0; fastest = 0;
  private lastX = new Float64Array(S); private lastY = new Float64Array(S); private lastGen = new Int32Array(S).fill(-1);
  private readonly p = { x: 0, y: 0 };
  record(r: Round): void {
    const k = r.tick % H; if (r.tick < this.newest) this.lastGen.fill(-1); this.newest = r.tick; this.tick[k] = r.tick; this.king[k] = r.kingId; this.steps++;
    const king = r.kingId >= 0 ? r.snakes[r.kingId]! : null;
    for (let i = 0; i < S; i++) {
      const s = r.snakes[i]!, o = k * S + i;
      this.gen[o] = s.alive ? r.gen[i]! & 255 : -1; this.x[o] = s.x; this.y[o] = s.y; this.size[o] = s.size; s.at(NECK, this.p); this.mx[o] = this.p.x; this.my[o] = this.p.y;
      if (s.alive && king && s !== king && s.size >= king.size * CROWN.takeRatio) this.crownWrong++;
      if (s.alive && this.lastGen[i] === r.gen[i]) this.fastest = Math.max(this.fastest, Math.hypot(s.x - this.lastX[i]!, s.y - this.lastY[i]!));
      this.lastX[i] = s.x; this.lastY[i] = s.y; this.lastGen[i] = s.alive ? r.gen[i]! : -1;
    }
    if (!king) this.crownWrong++;
    const f = r.food; for (let i = 0; i < f.cap; i++) { this.food[k * f.cap + i] = f.alive[i] && f.pull[i]! < 0 ? 1 : 0; this.foodGen[k * f.cap + i] = f.gen[i]!; }
  }
  at(tick: number): number { const k = tick % H; return this.tick[k] === tick ? k : -1; }
}
class Spread {
  private v: number[] = [];
  add(x: number): void { this.v.push(x); }
  get n(): number { return this.v.length; }
  p(q: number): number { if (!this.v.length) return 0; this.v.sort((a, b) => a - b); return this.v[Math.min(this.v.length - 1, Math.floor(this.v.length * q))]!; }
  line(d = 3): string { return `p50 ${this.p(0.5).toFixed(d)}  p95 ${this.p(0.95).toFixed(d)}  p99 ${this.p(0.99).toFixed(d)}  max ${this.p(1).toFixed(d)}  (n ${this.n})`; }
}

const dir = mkdtempSync(join(tmpdir(), 'snake-soak-'));
const server = await startServer({ port: 0, dataDir: dir, times: { round: seconds, lobby: 2.5, results: 3 } });
const histories = new Map<Room, History>();
/** independent bookkeeping, straight from the snakes, for the cheater who stays */
const served = new Map<string, { best: number; crown: number }>();
server.lobby.onRoom = (room) => {
  const h = new History(); histories.set(room, h); let peak = 0;
  room.onStep = (r) => {
    h.record(r);
    const m = room.members.find((x) => x.who.id === PATIENT.id); if (!m || m.slot < 0 || served.get(PATIENT.id)) return;
    const s = r.snakes[m.slot]!; peak = Math.max(peak, s.size);
    if (r.phase === 'over') served.set(PATIENT.id, { best: Math.round(peak), crown: Math.round(s.crownTime * 10) / 10 });
  };
};
const base = `http://localhost:${server.port}`;

interface Player { client: NetClient; driver: Driver; profile: NetProfile; rounds: NetRound[]; firstAt: number }
const players: Player[] = [];
const join1 = (i: number): Player => {
  const profile: NetProfile = { id: randomKey(), secret: randomKey(), name: [i, i * 3], avatar: [i, 1, 2, 3], level: 1 + i, skin: 'pip', trail: '', blade: '' };
  const client = new NetClient({ profile, url: base.replace('http', 'ws') + '/ws', trouble: { lag, loss, jitter } }), p: Player = { client, driver: new Driver(0.5 + (i % 4) * 0.35), profile, rounds: [], firstAt: 0 };
  client.onRound = (r) => { p.rounds.push(r); if (!p.firstAt) p.firstAt = performance.now(); };
  client.quick(); players.push(p);
  return p;
};

// ---------------------------------------------------------------- comparing
const headErr = new Spread(), bodyErr = new Spread(), sizeErr = new Spread(), mySizeErr = new Spread(), frameMs = new Spread();
const ownHead = new Spread(), ownBody = new Spread();
/** where a client drew its own snake, to be judged when the server gets there */
let claims: { h: History; tick: number; slot: number; gen: number; f: number; x: number; y: number; bx: number; by: number }[] = [];
function judge(): void {
  claims = claims.filter((c) => {
    const a = c.h.at(c.tick), b = c.h.at(c.tick + 1); if (a < 0 || b < 0) return c.tick + H > c.h.newest;
    const p = a * S + c.slot, q = b * S + c.slot, { x, y, mx, my, gen } = c.h; if (gen[p] !== c.gen || gen[q] !== c.gen) return false;
    ownHead.add(Math.hypot(c.x - x[p]! - (x[q]! - x[p]!) * c.f, c.y - y[p]! - (y[q]! - y[p]!) * c.f)); ownBody.add(Math.hypot(c.bx - mx[p]! - (mx[q]! - mx[p]!) * c.f, c.by - my[p]! - (my[q]! - my[p]!) * c.f));
    return false;
  });
}
let kingChecks = 0, kingWrong = 0, seenChecks = 0, unseen = 0, foodChecks = 0, foodMissing = 0, foodPhantom = 0;
const spot = { x: 0, y: 0 };
function compare(p: Player, room: Room, h: History): void {
  const r = p.client.round; if (!r || !r.ready || r.newsTick < 45 || r.phase !== 'arena' || p.client.state !== 'playing' || r.silence > 0.4 || room.roundNo !== r.number) return;
  if (performance.now() - p.firstAt < 2500) return;
  const n = h.at(r.newsTick), lo = h.at(Math.floor(r.viewTick)), hi = h.at(Math.floor(r.viewTick) + 1), f = r.viewTick - Math.floor(r.viewTick);
  if (r.me.alive) { const t = r.headShown, s = r.me; s.at(NECK, spot); claims.push({ h, tick: Math.floor(t), slot: r.meId, gen: r.gen[r.meId]!, f: t - Math.floor(t), x: s.x, y: s.y, bx: spot.x, by: spot.y }); }
  if (n >= 0) {
    kingChecks++; if (h.king[n] !== r.kingId) kingWrong++;
    const o = n * S + r.meId, me = r.me;
    if (h.gen[o]! >= 0 && me.alive) {
      mySizeErr.add(Math.abs(me.size / h.size[o]! - 1));
      for (let i = 0; i < FOOD.max; i++) {
        const there = h.food[n * FOOD.max + i] === 1, sx = r.food.x[i]!, sy = r.food.y[i]!;
        const mine = r.food.alive[i] === 1 && r.food.pull[i]! < 0;
        if (there) {
          const live = room.round!.food; if (live.gen[i] !== h.foodGen[n * FOOD.max + i]) continue;
          if (Math.hypot(live.x[i]! - me.x, live.y[i]! - me.y) > 22) continue;
          // What you just bit is gone on your side a moment before the server agrees.
          if (Math.hypot(live.x[i]! - me.x, live.y[i]! - me.y) < 7) continue;
          foodChecks++; if (!mine && r.food.pull[i]! < 0) foodMissing++;
        } else if (mine && Math.hypot(sx - me.x, sy - me.y) < 22) foodPhantom++;
      }
    }
  }
  if (lo < 0 || hi < 0) return;
  const mo = lo * S + r.meId;
  for (let i = 0; i < S; i++) {
    if (i === r.meId) continue;
    const a = lo * S + i, b = hi * S + i, s = r.snakes[i]!;
    if (h.gen[a]! < 0 || h.gen[a] !== h.gen[b]) continue;
    const x = h.x[a]! + (h.x[b]! - h.x[a]!) * f, y = h.y[a]! + (h.y[b]! - h.y[a]!) * f, shown = s.alive && !s.hidden && r.gen[i] === h.gen[a];
    if (h.gen[mo]! >= 0 && Math.hypot(x - h.x[mo]!, y - h.y[mo]!) < 22) { seenChecks++; if (!shown) unseen++; }
    if (!shown) continue;
    headErr.add(Math.hypot(s.x - x, s.y - y));
    s.at(NECK, spot); bodyErr.add(Math.hypot(spot.x - h.mx[a]! - (h.mx[b]! - h.mx[a]!) * f, spot.y - h.my[a]! - (h.my[b]! - h.my[a]!) * f));
    // A bite changes the size at once and is drawn over two to four steps: any size from that moment is right.
    let min = 1e9, max = 0;
    for (let t = -4; t <= 5; t++) { const k = h.at(Math.floor(r.viewTick) + t); if (k >= 0 && h.gen[k * S + i] === h.gen[a]) { min = Math.min(min, h.size[k * S + i]!); max = Math.max(max, h.size[k * S + i]!); } }
    sizeErr.add(s.size < min ? 1 - s.size / min : s.size > max ? s.size / max - 1 : 0);
  }
}

// ---------------------------------------------------------------- the show
console.log(`${N} clients, ${seconds} s round, ${lag} ms (+0..${jitter}) each way, ${(loss * 100).toFixed(1)}% loss each way${withCheat ? ', one cheater' : ''}`);
for (let i = 0; i < N - 2; i++) join1(i);
let last = performance.now(), frame = 0;
const loop = setInterval(() => {
  const now = performance.now(), dt = (now - last) / 1000; last = now; frame++;
  for (const p of players) {
    const r = p.client.round; if (!r) continue;
    const t = performance.now(); r.frame(dt, p.driver.drive(r, dt)); frameMs.add(performance.now() - t);
  }
  if (frame % 10 === 0) judge();
  if (frame % 10 === 0) for (const p of players) { const room = p.client.room && server.lobby.rooms.get(p.client.room.code); if (room) compare(p, room, histories.get(room)!); }
}, 16);
const until = async (what: string, ok: () => boolean, ms: number): Promise<boolean> => { const t = performance.now(); while (!ok()) { if (performance.now() - t > ms) { problems.push(`waited too long: ${what}`); return false; } await sleep(20); } return true; };

const begun = await until('first round', () => players.every((p) => p.client.round?.ready), 9000);
const main = begun ? server.lobby.rooms.get(players[0]!.client.room!.code)! : null;
let cheating: Promise<CheatReport> | null = null, cheatOn = true, pilotSeen = false, resumed = false;
if (main) {
  // Two friends arrive while the round is running.
  await sleep(1500); join1(N - 2); join1(N - 1);
  await until('latecomers seated', () => players.every((p) => p.client.round?.ready), 5000);
  check(players.every((p) => p.client.room?.code === main.code), 'not everyone met in one room');
  if (withCheat) cheating = cheat(base, players[0]!.profile, () => cheatOn);
  // The line of one player breaks in the middle of it all.
  await sleep(4000);
  const p = players[1]!, m = main.members.find((x) => x.who.id === p.profile.id)!, slot = m.slot, r = p.client.round;
  (m.link as unknown as { ws: { terminate(): void } }).ws.terminate();
  await until('a pilot takes over', () => (pilotSeen = main.round!.snakes[slot]!.brain === 'pilot'), 2000);
  resumed = await until('coming back', () => p.client.state === 'playing' && m.link !== null && main.round!.snakes[slot]!.brain === 'none', 8000);
  check(m.slot === slot && p.client.round === r && main.members.length === N, 'the seat was not kept');
  await until('results', () => players.every((x) => x.client.result), seconds * 1000 + 8000);
  const truth = main.people.map((who) => ({ slot: who.slot, crown: Math.round(main.round!.snakes[who.slot]!.crownTime * 10) / 10 })).sort((a, b) => b.crown - a.crown);
  for (const x of players) {
    const q = x.client.result; if (!q) continue;
    check(q.ranking.length === S && q.ranking[0]!.crown === truth[0]!.crown, 'a client got another ranking');
    check(q.me.you && q.ranking[q.place - 1] === q.me, 'own row wrong'); check(q.coins === (q.place <= 3 ? 10 : 1), `coins ${q.coins} for place ${q.place}`);
  }
  const sum = truth.reduce((a, b) => a + b.crown, 0); check(sum <= seconds + 1, `crown seconds add up to ${sum.toFixed(1)}`);
  const secondsPlayed = (x: Player): number => (performance.now() - x.firstAt) / 1000, rates = players.map((x) => (x.rounds[0]!.stats.bytesIn / secondsPlayed(x)) / 1024), ups = players.map((x) => (x.rounds[0]!.stats.bytesOut / secondsPlayed(x)) / 1024);
  console.log(`download per client    avg ${(rates.reduce((a, b) => a + b) / N).toFixed(1)}  max ${Math.max(...rates).toFixed(1)} KB/s (with WebSocket, TCP and IP headers about +${((15 * 46) / 1024).toFixed(1)}); upload avg ${(ups.reduce((a, b) => a + b) / N).toFixed(2)} KB/s`);
  check(Math.max(...rates) < 25, 'more than 25 KB/s');
  await until('rematch', () => players.every((x) => x.rounds.length >= 2 && x.client.round!.ready), 9000);
  check(main.members.length === N, 'someone got lost before the rematch');
}
cheatOn = false; const rep = cheating ? await cheating : null;
clearInterval(loop);

// ---------------------------------------------------------------- the verdict
const st = players.flatMap((p) => p.rounds.slice(0, 1).map((r) => r.stats)), bins = new Float64Array(200); let ec = 0, es = 0, em = 0, snaps = 0, gaps = 0, wrong = 0, snapsIn = 0;
for (const s of st) { ec += s.errorCount; es += s.errorSum; em = Math.max(em, s.errorMax); snaps += s.snaps; gaps += s.gaps; wrong += s.wrongBites; snapsIn += s.snapshots; s.errorBins.forEach((v, i) => { bins[i]! += v; }); }
const binP = (q: number): number => { let n = 0; for (let i = 0; i < 200; i++) { n += bins[i]!; if (n >= ec * q) return (i + 1) * 0.05; } return 10; };
const times = Array.from(server.stepTimes.slice(0, Math.min(server.stepCount(), server.stepTimes.length))).sort((a, b) => a - b), tp = (q: number): number => times[Math.floor((times.length - 1) * q)]!;
const h = main ? histories.get(main)! : new History();
console.log(`others: head distance  ${headErr.line()}`);
console.log(`others: body           ${bodyErr.line()}`);
console.log(`others: size off by    ${sizeErr.line(4)}`);
console.log(`own size off by        ${mySizeErr.line(4)}`);
console.log(`own head, drawn ahead  ${ownHead.line()}`);
console.log(`own body, drawn ahead  ${ownBody.line()}`);
console.log(`prediction correction  avg ${(es / Math.max(1, ec)).toFixed(3)}  p50 <${binP(0.5).toFixed(2)}  p95 <${binP(0.95).toFixed(2)}  p99 <${binP(0.99).toFixed(2)}  max ${em.toFixed(2)} units, ${snaps} snaps in ${ec} (a small head is 1.2 units wide)`);
console.log(`king wrong ${kingWrong}/${kingChecks}; nearby snake not shown ${unseen}/${seenChecks}; food missing ${foodMissing}, phantom ${foodPhantom} of ${foodChecks}; wrong bites ${wrong}`);
console.log(`crown rule broken on the server ${h.crownWrong} times in ${h.steps} steps; gaps repaired ${gaps} in ${snapsIn} snapshots`);
console.log(`server step            p50 ${tp(0.5).toFixed(2)}  p95 ${tp(0.95).toFixed(2)}  p99 ${tp(0.99).toFixed(2)}  max ${tp(1).toFixed(2)} ms; client frame p95 ${frameMs.p(0.95).toFixed(2)} ms`);
console.log(`line cut: pilot ${pilotSeen ? 'took over' : 'MISSING'}, ${resumed ? 'came back to the same snake' : 'NOT RESUMED'}`);
check(headErr.n > 500, 'too few comparisons'); check(headErr.p(0.99) < 0.5, 'others are not where the server has them'); check(bodyErr.p(0.99) < 1, 'bodies differ'); check(sizeErr.p(0.99) < 0.03, 'sizes differ'); check(mySizeErr.p(0.99) < 0.06, 'own size differs');
check(kingWrong === 0, 'king differs'); check(h.crownWrong === 0, 'crown is not on the largest'); check(unseen <= seenChecks * 0.01, 'snakes are missing'); check(foodMissing <= foodChecks * 0.01, 'food is missing'); check(foodPhantom <= foodChecks * 0.01, 'phantom food');
check(binP(0.95) < 1.5, 'prediction is poor'); check(snaps <= ec * 0.005, 'too many snaps'); check(tp(0.95) < 8, 'server steps are slow');
check(players.every((p) => p.client.state !== 'error'), 'a client ended in an error');

if (rep) {
  await server.store.save();
  const rec = server.store.find(CHEAT.id, CHEAT.secret), victim = server.store.find(players[0]!.profile.id, players[0]!.profile.secret), board = await fetchLeaderboard(CHEAT.id, base);
  let fastest = 0; for (const x of histories.values()) fastest = Math.max(fastest, x.fastest);
  console.log(`cheater: ${rep.sent} messages over ${rep.connections} connections, closed with ${[...new Set(rep.closed)].join(', ')}; server refused ${server.stats.bad} broken and ${server.stats.flood} surplus messages; record: ${rec ? `size ${rec.size}, crown ${rec.crown}` : 'none'}; fastest step of any snake ${fastest.toFixed(2)} units`);
  check(rep.closed.some((c) => c === 4000) && rep.closed.some((c) => c === 4008) && rep.closed.some((c) => c === 1009), 'the cheater was not thrown out for broken, surplus and huge messages');
  check(rep.forgetDenied, 'the cheater deleted a stranger'); check(!!victim, 'the victim lost the record');
  check(!rec || (rec.size < 5000 && rec.crown <= seconds), 'the cheater got a score'); check(!!board && !board.size.some((b) => b.value > 50000), 'a false score on the board');
  // The one who stayed gets exactly what the server's own simulation says, and an ordinary result at that.
  const q = rep.patient, qr = server.store.find(PATIENT.id, PATIENT.secret), truth = served.get(PATIENT.id);
  console.log(`patient cheater: ${q ? `place ${q.place}, size ${q.best}, crown ${q.crown} s, ${q.coins} coins; the simulation says size ${truth?.best}, crown ${truth?.crown} s` : 'got no result'}`);
  check(!!q && !!qr && !!truth && q.best === truth.best && q.crown === truth.crown && qr.size === truth.best && qr.crown === truth.crown, 'the patient cheater has a result the simulation does not back');
  check(fastest < 2, 'a snake was faster than the rules allow');
}
for (const p of players) p.client.leave();
await sleep(lag + 100); await server.close(); rmSync(dir, { recursive: true, force: true });
if (problems.length) { console.error('\nFAILED\n- ' + [...new Set(problems)].join('\n- ')); process.exit(1); }
console.log(`\nOK  (${frame} frames, ${(DT * h.steps).toFixed(0)} s of play compared)`);
process.exit(0);
