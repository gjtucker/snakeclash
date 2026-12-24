import { basename, dirname, join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.ts';

const env = process.env, here = dirname(fileURLToPath(import.meta.url));
/** Runs from apps/server/src during development and from dist/server once bundled. */
const root = join(here, basename(here) === 'server' ? '../..' : '../../..');
const num = (v: string | undefined, d: number): number => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) ? n : d; };
const lag = num(env.SIM_LAG, 0), loss = num(env.SIM_LOSS, 0), jitter = num(env.SIM_JITTER, 0), seconds = num(env.ROUND_SECONDS, 0);

const server = await startServer({
  port: num(env.PORT, 8787), host: env.HOST || undefined, dataDir: env.DATA_DIR || join(root, 'apps/server/data'), clientDir: env.CLIENT_DIR || join(root, 'dist/client'),
  origins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), maxClients: num(env.MAX_CLIENTS, 400),
  times: seconds > 0 ? { round: seconds } : {}, trouble: lag > 0 || loss > 0 || jitter > 0 ? { lag, loss, jitter } : null,
}).catch((e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${num(env.PORT, 8787)} is already in use. Choose another one with PORT=...` : e);
  process.exit(1);
});
console.log(`Crown Arena server: http://localhost:${server.port}` + (lag || loss ? `  (pretending: ${lag} ms lag each way, ${loss * 100}% loss)` : ''));
if (!env.HOST) for (const list of Object.values(networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`On a tablet or phone in the same Wi-Fi: http://${n.address}:${server.port}`);

let leaving = false;
const stop = (): void => { if (leaving) return; leaving = true; setTimeout(() => process.exit(1), 4000).unref(); void server.close().then(() => process.exit(0)); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
process.on('uncaughtException', (e) => { console.error(e); server.store.saveNow(); process.exit(1); });
