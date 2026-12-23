/** The whole server: game rooms over /ws, a small API, and the built game itself. */
import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';
import { TICK_RATE } from '@snake/content';
import { NET, PROTOCOL, validId, type LineTrouble } from '@snake/sim';
import { Conn, type ConnStats } from './conn.ts';
import { Files } from './files.ts';
import { Lobby } from './lobby.ts';
import { ROOM_TIMES, type RoomTimes } from './room.ts';
import { Store } from './store.ts';

export interface ServerOptions {
  port: number; host?: string; dataDir: string;
  /** folder of the built client; left out or missing = API and rooms only */
  clientDir?: string;
  /** extra allowed web origins such as https://example.com, or '*' */
  origins?: readonly string[];
  times?: Partial<RoomTimes>; maxClients?: number; maxRooms?: number;
  /** pretend the line is bad (both ways) */
  trouble?: LineTrouble | null;
}
export interface RunningServer {
  port: number; lobby: Lobby; store: Store; stats: ConnStats;
  /** duration in ms of the last few thousand server steps (all rooms together) */
  stepTimes: Float64Array; stepCount(): number;
  clients(): number; close(): Promise<void>;
}

const STEP_MS = 1000 / TICK_RATE;
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Web pages from elsewhere may not use this server through a visitor's browser. Programs without an origin are no browser. */
export function originAllowed(origin: string | undefined, host: string | undefined, extra: readonly string[]): boolean {
  if (origin === undefined) return true;
  if (extra.includes('*') || extra.includes(origin)) return true;
  let u: URL; try { u = new URL(origin); } catch { return false; }
  return u.host === host || LOCAL.has(u.hostname);
}

function readBody(req: IncomingMessage, max: number): Promise<string | null> {
  return new Promise((done) => {
    let n = 0; const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => { n += d.length; if (n > max) { done(null); req.destroy(); } else parts.push(d); });
    req.on('end', () => done(Buffer.concat(parts).toString('utf8'))); req.on('error', () => done(null));
  });
}

export async function startServer(o: ServerOptions): Promise<RunningServer> {
  const store = new Store(o.dataDir), lobby = new Lobby(store, { ...ROOM_TIMES, ...o.times }, o.maxRooms ?? 60);
  const files = o.clientDir && existsSync(o.clientDir) ? new Files(o.clientDir) : null, extra = o.origins ?? [], maxClients = o.maxClients ?? 400;
  const conns = new Set<Conn>(), stats: ConnStats = { bad: 0, flood: 0, dropped: 0 };

  const answer = (res: ServerResponse, code: number, body: unknown): void => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body)); };
  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    const url = new URL(req.url ?? '/', 'http://x'), origin = req.headers.origin, path = url.pathname;
    if (path.startsWith('/api/')) {
      if (!originAllowed(origin, req.headers.host, extra)) { answer(res, 403, { error: 'origin' }); return; }
      if (origin) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin'); }
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' }).end(); return; }
      if (path === '/api/health' && req.method === 'GET') { answer(res, 200, { ok: true, protocol: PROTOCOL, rooms: lobby.rooms.size, players: conns.size }); return; }
      if (path === '/api/leaderboard' && req.method === 'GET') { const me = url.searchParams.get('id'); answer(res, 200, store.leaderboard(validId(me) ? me : '')); return; }
      if (path === '/api/forget' && req.method === 'POST') {
        const text = await readBody(req, NET.maxMessage);
        type Body = { id?: unknown; secret?: unknown } | null;
        let b = null as Body;
        try { b = JSON.parse(text ?? '') as Body; } catch { /* answered below */ }
        if (!b || !validId(b.id) || !validId(b.secret)) { answer(res, 400, { error: 'format' }); return; }
        const r = store.forget(b.id, b.secret);
        if (r === 'done') await store.save();
        answer(res, r === 'denied' ? 403 : 200, r === 'denied' ? { error: 'denied' } : { ok: true, deleted: r === 'done' });
        return;
      }
      answer(res, 404, { error: 'unknown' }); return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    if (files) { await files.serve(path, req, res); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }).end('The game server is running. There is no built client to show here.');
  };
  const http = createServer((req, res) => { handle(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); }); });
  http.requestTimeout = 15_000; http.headersTimeout = 10_000;

  const wss = new WebSocketServer({ noServer: true, maxPayload: NET.maxMessage, perMessageDeflate: false, clientTracking: true });
  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => { /* the visitor hung up */ });
    const refuse = (line: string): void => { socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    if ((req.url ?? '').split('?')[0] !== '/ws') { refuse('404 Not Found'); return; }
    if (!originAllowed(req.headers.origin, req.headers.host, extra)) { refuse('403 Forbidden'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (conns.size >= maxClients) { ws.send(JSON.stringify({ t: 'error', code: 'full' })); ws.close(4004); return; }
      const c = new Conn(ws, lobby, stats, o.trouble ?? null);
      conns.add(c); ws.on('close', () => conns.delete(c));
    });
  });

  // Fixed steps against the clock; after a hiccup a few steps are caught up and the rest is let go.
  const stepTimes = new Float64Array(9000); let steps = 0, next = performance.now() + STEP_MS, stopped = false;
  const run = (): void => {
    if (stopped) return;
    let now = performance.now();
    if (o.trouble) for (const c of conns) c.pump(now);
    for (let k = 0; k < 4 && now >= next; k++) {
      const t = performance.now();
      lobby.step();
      now = performance.now(); stepTimes[steps++ % stepTimes.length] = now - t; next += STEP_MS;
    }
    if (now - next > 200) next = now;
    setTimeout(run, o.trouble ? Math.min(5, Math.max(0, next - now)) : Math.max(0, next - now));
  };
  setTimeout(run, STEP_MS);
  const care = setInterval(() => {
    const now = performance.now();
    for (const c of conns) { c.beat(); if (!c.greeted && now - c.since > 8000) c.hangUp(4005); }
    lobby.tidy();
  }, 5000);

  await new Promise<void>((ok, bad) => { http.once('error', bad); http.listen(o.port, o.host, () => { http.off('error', bad); ok(); }); });
  return {
    port: (http.address() as AddressInfo).port, lobby, store, stats, stepTimes, stepCount: () => steps, clients: () => conns.size,
    close: async () => {
      stopped = true; clearInterval(care);
      for (const ws of wss.clients) ws.terminate();
      wss.close(); http.closeAllConnections();
      await new Promise<void>((ok) => http.close(() => ok()));
      await store.close();
    },
  };
}
