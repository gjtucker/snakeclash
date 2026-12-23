import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ByteWriter, PROTOCOL, Round, blankInput, writeInput } from '@snake/sim';
import { NetClient, fetchLeaderboard, forgetMe, randomKey, type NetProfile } from '../../client/src/net/client.ts';
import { Bucket } from '../src/limits.ts';
import { originAllowed, startServer, type RunningServer, type ServerOptions } from '../src/server.ts';
import { Store } from '../src/store.ts';

const cleanup: (() => unknown)[] = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) await f(); });
const folder = (): string => { const d = mkdtempSync(join(tmpdir(), 'snake-test-')); cleanup.push(() => rmSync(d, { recursive: true, force: true })); return d; };
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function until(what: string, ok: () => boolean, ms = 6000): Promise<void> { const t = performance.now(); while (!ok()) { if (performance.now() - t > ms) throw new Error('waited too long for ' + what); await sleep(10); } }

interface World { s: RunningServer; http: string; ws: string; dir: string }
async function up(o: Partial<ServerOptions> = {}): Promise<World> {
  const dir = o.dataDir ?? folder(), s = await startServer({ port: 0, dataDir: dir, times: { lobby: 0.3, privateStart: 0.2, round: 4, results: 0.6, resume: 1.5 }, ...o });
  cleanup.push(() => s.close());
  return { s, dir, http: `http://localhost:${s.port}`, ws: `ws://localhost:${s.port}/ws` };
}
const profile = (): NetProfile => ({ id: randomKey(), secret: randomKey(), name: [1, 2], avatar: [1, 2, 3], level: 3, skin: 'pip', trail: '', blade: '' });
function player(w: World, p = profile(), more: { resume?: string } = {}): NetClient {
  const c = new NetClient({ profile: p, url: w.ws, ...more });
  let last = performance.now();
  const t = setInterval(() => { const n = performance.now(); c.round?.frame((n - last) / 1000, { angle: n / 900, dash: false }); last = n; }, 16);
  cleanup.push(() => { clearInterval(t); c.leave(); });
  return c;
}
const roomOf = (w: World, c: NetClient) => w.s.lobby.rooms.get(c.room!.code)!;
const cut = (w: World, c: NetClient): void => { const m = roomOf(w, c).members.find((x) => x.no === c.room!.you)!; (m.link as unknown as { ws: { terminate(): void } }).ws.terminate(); };

describe('rooms', () => {
  it('plays a quick round, pays, ranks, saves and plays again', async () => {
    const w = await up(), a = player(w), b = player(w); let rounds = 0; a.onRound = () => { rounds++; };
    a.quick(); await until('a seat', () => a.state === 'lobby'); b.quick();
    await until('the round', () => a.round?.ready === true && b.round?.ready === true);
    expect(a.room!.code).toBe(b.room!.code); expect(a.room!.people).toHaveLength(2); expect(a.round!.meId).not.toBe(b.round!.meId);
    expect(a.round!.people.filter((p) => p.bot)).toHaveLength(18); expect(a.round!.snakes[b.round!.meId]!.kind).toBe('player');
    await until('results', () => a.result !== null && b.result !== null, 9000);
    const r = a.result!; expect(r.ranking).toHaveLength(20); expect(r.me.you).toBe(true); expect(r.ranking[r.place - 1]).toBe(r.me); expect(r.coins).toBe(r.place <= 3 ? 10 : 1);
    for (let i = 1; i < 20; i++) expect(r.ranking[i - 1]!.crown).toBeGreaterThanOrEqual(r.ranking[i]!.crown);
    await until('the rematch', () => rounds === 2 && a.round!.ready); expect(a.round!.people[a.round!.meId]!.best).toBeGreaterThanOrEqual(100);
    await w.s.store.save(); const file = JSON.parse(readFileSync(join(w.dir, 'scores.json'), 'utf8')) as { players: Record<string, object> };
    expect(Object.keys(file.players)).toHaveLength(2);
    for (const p of Object.values(file.players)) expect(Object.keys(p).sort()).toEqual(['avatar', 'crown', 'key', 'level', 'name', 'rounds', 'size', 'skin', 'wins']);
  });
  it('joins a running round with a fresh start, and gives the slot back to a bot', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30 } }), a = player(w), b = player(w); a.quick(); await until('round', () => a.round?.ready === true); await sleep(1200);
    b.quick(); await until('joining', () => b.round?.ready === true);
    const room = roomOf(w, a), slot = b.round!.meId, s = room.round!.snakes[slot]!;
    expect(room.members).toHaveLength(2); expect(s.kind).toBe('player'); expect(s.startSize).toBe(100); expect(s.crownTime).toBeLessThan(1);
    await until('the news', () => a.round!.people[slot]!.bot === false);
    b.leave(); await until('a bot again', () => s.kind === 'bot' && a.round!.people[slot]!.bot); expect(a.round!.snakes[slot]!.kind).toBe('bot'); expect(room.members).toHaveLength(1);
    a.leave(); await until('an empty server', () => w.s.lobby.rooms.size === 0);
  });
  it('opens private rooms by code, with a host', async () => {
    const w = await up(), a = player(w), b = player(w), c = player(w), d = player(w);
    a.create(); await until('room', () => a.room !== null); const code = a.room!.code; expect(a.room!.isHost).toBe(true); expect(a.room!.open).toBe(false);
    b.join(code.toLowerCase()); await until('friend', () => b.room !== null); expect(b.room!.isHost).toBe(false);
    c.join('BBBBB'); await until('error', () => c.state === 'error'); expect(c.error).toBe('badcode');
    d.quick(); await until('elsewhere', () => d.room !== null); expect(d.room!.code).not.toBe(code);
    b.start(); await sleep(500); expect(a.room!.state).toBe('lobby'); expect(a.round).toBeNull();
    a.start(); await until('start', () => a.round?.ready === true && b.round?.ready === true);
  });
  it('starts a private room when everyone is ready', async () => {
    const w = await up(), a = player(w), b = player(w);
    a.create(); await until('room', () => a.room !== null); b.join(a.room!.code); await until('friend', () => a.room!.people.length === 2);
    a.ready(true); await until('ready', () => a.room!.ready); await sleep(400); expect(a.round).toBeNull();
    b.ready(true); await until('start', () => a.round !== null && b.round !== null);
  });
  it('says when it is full', async () => {
    const w = await up({ maxRooms: 1, times: { lobby: 60 } }), all = Array.from({ length: 12 }, () => player(w)); for (const c of all) c.quick();
    await until('everyone', () => all.every((c) => c.room !== null)); const late = player(w); late.quick(); await until('answer', () => late.state === 'error'); expect(late.error).toBe('full');
    const code = all[0]!.room!.code, l2 = player(w); l2.join(code); await until('answer', () => l2.state === 'error'); expect(l2.error).toBe('full');
  });
});

describe('a lost line', () => {
  it('gives the same snake back', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30, resume: 5 } }), a = player(w); a.quick(); await until('round', () => a.round?.ready === true); await sleep(300);
    const room = roomOf(w, a), r = a.round!, s = room.round!.snakes[r.meId]!, states: string[] = []; a.onChange = () => states.push(a.state);
    cut(w, a); await until('pilot', () => s.brain === 'pilot'); await until('return', () => a.state === 'playing' && s.brain === 'none');
    expect(states[0]).toBe('reconnecting'); expect(a.round).toBe(r); expect(room.members).toHaveLength(1);
    await until('fresh news', () => r.silence < 0.2); await sleep(300); expect(Math.hypot(r.me.x - s.x, r.me.y - s.y)).toBeLessThan(6);
  });
  it('gives the seat back after a page reload, but not to somebody else', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30, resume: 5 } }), p = profile(), a = player(w, p); a.quick(); await until('round', () => a.round?.ready === true && a.token !== '');
    const slot = a.round!.meId, thief = player(w, profile(), { resume: a.token }); thief.resume(); await until('refusal', () => thief.state === 'error'); expect(thief.error).toBe('offline');
    const again = player(w, p, { resume: a.token }); again.resume(); await until('seat', () => again.round?.ready === true); expect(again.round!.meId).toBe(slot);
  });
  it('lets go after a while', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30, resume: 0.5 } }), a = player(w), b = player(w); a.quick(); await until('round', () => a.round?.ready === true); b.quick(); await until('round', () => b.round?.ready === true);
    const room = roomOf(w, a); (room.members[1]!.link as unknown as { ws: { terminate(): void } }).ws.terminate(); b.leave(); await until('one left', () => room.members.length === 1);
  });
  it('tells a missing server apart', async () => {
    const c = new NetClient({ profile: profile(), url: 'ws://localhost:1/ws' }); c.quick(); await until('error', () => c.state === 'error'); expect(c.error).toBe('offline');
    expect(await fetchLeaderboard('', 'http://localhost:1')).toBeNull(); expect(await forgetMe(profile(), 'http://localhost:1')).toBe(false);
  });
});

describe('defence', () => {
  it('does not let one person feed a round with fresh snakes', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30 } }), a = player(w); a.quick(); await until('round', () => a.round?.ready === true);
    const room = roomOf(w, a), p = profile(); let inside = 0;
    for (let i = 0; i < 5; i++) {
      const b = player(w, p); b.quick(); await until('seat', () => b.room !== null); if (b.room!.code === room.code) inside++;
      const its = roomOf(w, b); cut(w, b); await until('lost', () => its.members.every((m) => m.who.id !== p.id || m.link === null) || its.empty); b.leave();
      expect(room.members.length).toBeLessThanOrEqual(2);
    }
    expect(inside).toBe(3);
  });
  const raw = (w: World, first: string[]): Promise<{ ws: WebSocket; texts: string[]; code: () => number }> => new Promise((ok) => {
    const ws = new WebSocket(w.ws), texts: string[] = []; let code = 0; ws.onclose = (e) => { code = e.code; }; ws.onmessage = (e: MessageEvent<unknown>) => { if (typeof e.data === 'string') texts.push(e.data); };
    cleanup.push(() => ws.close()); ws.onopen = () => { for (const t of first) ws.send(t); ok({ ws, texts, code: () => code }); };
  });
  const hello = (more: object = {}): string => { const p = profile(); return JSON.stringify({ t: 'hello', v: PROTOCOL, ...p, resume: '', ...more }); };
  it('refuses another version clearly', async () => { const w = await up(), r = await raw(w, ['{"t":"hello","v":999}']); await until('close', () => r.code() === 4001); expect(r.texts.join()).toContain('version'); });
  it('hangs up after a few broken messages', async () => { const w = await up(), r = await raw(w, [hello(), 'x', '{}', '[]', '{"t":"size"}', 'null', '{"t":"quick"}']); await until('close', () => r.code() === 4000); expect(w.s.lobby.rooms.size).toBe(0); });
  it('hangs up on huge messages', async () => { const w = await up(), r = await raw(w, [hello(), 'x'.repeat(5000)]); await until('close', () => r.code() === 1009); });
  it('limits the rate, then hangs up, and floods steer no faster', async () => {
    const w = await up({ times: { lobby: 0.1, round: 30 } }), r = await raw(w, [hello(), '{"t":"quick"}']); await until('round', () => [...w.s.lobby.rooms.values()][0]?.round instanceof Round);
    const room = [...w.s.lobby.rooms.values()][0]!, s = room.round!.snakes[0]!, b = new ByteWriter(), m = blankInput(); let x = s.x, y = s.y, top = 0; room.onStep = () => { top = Math.max(top, Math.hypot(s.x - x, s.y - y)); x = s.x; y = s.y; };
    m.round = room.roundNo; m.count = 1; m.inputs[0]!.angle = 9; m.inputs[0]!.dash = true;
    for (let i = 0; i < 700 && r.ws.readyState === 1; i++) { m.tick = i % 2 ? 4e9 : room.round!.tick + (i % 40); writeInput(b, m); r.ws.send(b.take()); if (i % 40 === 0) await sleep(30); }
    await until('close', () => r.code() === 4008); expect(w.s.stats.flood).toBeGreaterThan(300); expect(top).toBeLessThan(2); expect(s.size).toBeLessThan(400);
  });
  it('has a fair bucket', () => { const b = new Bucket(10, 5, 0); let n = 0; for (let t = 0; t < 1000; t++) if (b.take(t)) n++; expect(n).toBeGreaterThan(12); expect(n).toBeLessThan(17); });
  it('checks where a page comes from', () => {
    expect(originAllowed(undefined, 'a.com', [])).toBe(true); expect(originAllowed('https://a.com', 'a.com', [])).toBe(true); expect(originAllowed('http://localhost:5173', 'x', [])).toBe(true);
    expect(originAllowed('https://b.com', 'a.com', [])).toBe(false); expect(originAllowed('null', 'a.com', [])).toBe(false); expect(originAllowed('https://localhost.b.com', 'a.com', [])).toBe(false);
    expect(originAllowed('https://b.com', 'a.com', ['https://b.com'])).toBe(true); expect(originAllowed('https://b.com', 'a.com', ['*'])).toBe(true);
  });
});

describe('scores', () => {
  const score = { id: 'player-one', secret: 'secret-one', name: [1, 2] as [number, number], avatar: [1], level: 4, skin: 'pip', size: 500.4, crown: 33.33, won: true };
  it('keeps the best, survives a restart, and never keeps the secret', async () => {
    const d = folder(), s = new Store(d); expect(s.record(score)).toBe(true); s.record({ ...score, size: 90, crown: 50, won: false }); expect(s.record({ ...score, secret: 'other-secret', size: 1e9 })).toBe(false); await s.close();
    expect(readdirSync(d)).toEqual(['scores.json']); expect(readFileSync(s.file, 'utf8')).not.toContain('secret-one');
    const t = new Store(d); expect(t.find('player-one', 'secret-one')).toMatchObject({ size: 500, crown: 50, wins: 1, rounds: 2 }); expect(t.find('player-one', 'nope')).toBeNull();
    const l = t.leaderboard('player-one'); expect(l.size[0]).toEqual({ name: [1, 2], avatar: [1], value: 500, level: 4, skin: 'pip', best: 500, crown: 50, me: true }); expect(JSON.stringify(t.leaderboard())).not.toContain('player-one');
  });
  it('reads files from before level and skin were kept', () => {
    const d = folder(); writeFileSync(join(d, 'scores.json'), JSON.stringify({ v: 1, players: { 'old-player': { key: 'k', name: [1, 2], avatar: [], size: 300, crown: 9, wins: 0, rounds: 1 } } }));
    expect(new Store(d).leaderboard().size[0]).toEqual({ name: [1, 2], avatar: [], value: 300, level: 1, skin: '', best: 300, crown: 9 });
  });
  it('starts over beside a damaged file', () => {
    const d = folder(); writeFileSync(join(d, 'scores.json'), '{"v":1,"players":{"a'); const e = console.error; console.error = () => {};
    try { expect(new Store(d).size).toBe(0); } finally { console.error = e; } expect(existsSync(join(d, 'scores.json.damaged-1'))).toBe(true);
  });
  it('forgets a player on request, and only then', async () => {
    const w = await up(), p = profile(); w.s.store.record({ ...score, id: p.id, secret: p.secret });
    expect((await fetchLeaderboard(p.id, w.http))!.crown[0]!.me).toBe(true);
    expect(await forgetMe({ id: p.id, secret: randomKey() }, w.http)).toBe(false); expect(w.s.store.size).toBe(1);
    expect(await forgetMe(p, w.http)).toBe(true); expect(w.s.store.size).toBe(0); expect(readFileSync(w.s.store.file, 'utf8')).not.toContain(p.id);
    expect(await forgetMe(p, w.http)).toBe(true);
    for (const body of ['', '{', 'null', '{"id":5}', 'x'.repeat(5000)]) { const r = await fetch(w.http + '/api/forget', { method: 'POST', body }).catch(() => null); if (r) expect(r.status).toBe(400); }
  });
});

describe('web', () => {
  it('serves the game, health, and nothing outside its folder', async () => {
    const d = folder(), site = join(d, 'site'); mkdirSync(join(site, 'assets'), { recursive: true }); writeFileSync(join(site, 'index.html'), '<title>game</title>'); writeFileSync(join(site, 'assets', 'a.js'), 'let a;'); writeFileSync(join(d, 'private.txt'), 'no');
    const w = await up({ clientDir: site }), get = (p: string, h: Record<string, string> = {}) => fetch(w.http + p, { headers: h });
    expect(await (await get('/')).text()).toContain('game'); expect((await get('/assets/a.js')).headers.get('cache-control')).toContain('immutable'); expect(await (await get('/some/page')).text()).toContain('game');
    for (const p of ['/%2e%2e/private.txt', '/..%2fprivate.txt', '/assets/..%2f..%2fprivate.txt', '/missing.js', '/%00', '/%']) expect((await get(p)).status, p).toBe(404);
    expect(await (await get('/api/health')).json()).toMatchObject({ ok: true, protocol: PROTOCOL }); expect((await get('/api/leaderboard', { origin: 'https://elsewhere.example' })).status).toBe(403); expect((await get('/api/x')).status).toBe(404);
  });
});
