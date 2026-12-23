import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { build } from 'vite';
import { base, title } from '../apps/client/vite.shared.ts';
import { chromium, type Browser } from 'playwright';
/** The installed Chrome if there is one, else Playwright's own. */
export async function launch(): Promise<Browser> {
  const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'];
  const errors: string[] = [];
  for (const o of [{}, { executablePath: '/opt/pw-browsers/chromium' }, { channel: 'chrome' as const }]) {
    try { return await chromium.launch({ args, ...o }); } catch (e) { errors.push(String(e).split('\n')[0]!); }
  }
  throw new Error('No Chrome found. Install Google Chrome or run "npx playwright install chromium".\n' + errors.join('\n'));
}
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', svg: 'image/svg+xml' };
/** Serves a folder. Missing files are 404, so tests notice them. */
export function serveFolder(dir: string, port = 0): Promise<{ url: string; stop: () => void }> {
  const s = createServer((q, r) => {
    const path = normalize(decodeURIComponent((q.url ?? '/').split('?')[0]!)).replace(/^([.][.][/\\])+/, ''), f = join(dir, path.endsWith('/') ? path + 'index.html' : path);
    if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()!] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(readFileSync(f));
  });
  return new Promise((ok) => s.listen(port, () => ok({ url: `http://localhost:${(s.address() as AddressInfo).port}/`, stop: () => { s.closeAllConnections(); s.close(); } })));
}
/** Builds a private copy of the client with test hooks and serves it, so several tools can run side by side. */
export async function serve(port = 0): Promise<{ url: string; dir: string; stop: () => void }> {
  const dir = mkdtempSync(join(tmpdir(), 'snake-shots-'));
  await build({ ...base(true), configFile: false, logLevel: 'error', plugins: [title()], build: { target: 'es2022', outDir: dir, emptyOutDir: true, minify: false, reportCompressedSize: false } });
  const s = await serveFolder(dir, port); return { url: s.url, dir, stop: () => { s.stop(); rmSync(dir, { recursive: true, force: true }); } };
}
