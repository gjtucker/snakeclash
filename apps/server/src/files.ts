/** Serves the built game, so that one process is all it takes to host it. */
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
};
const SQUEEZE = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.txt', '.wasm']);
interface Cached { body: Buffer; zip: Buffer | null; type: string; tag: string }

export class Files {
  private readonly root: string; private readonly cache = new Map<string, Cached>();
  constructor(root: string) { this.root = normalize(root); }
  private async load(path: string): Promise<Cached | null> {
    const file = normalize(join(this.root, path));
    if (file !== this.root && !file.startsWith(this.root + sep)) return null;
    try {
      const s = await stat(file); if (!s.isFile()) return null;
      const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, had = this.cache.get(file);
      if (had?.tag === tag) return had;
      const body = await readFile(file), ext = extname(file).toLowerCase(), c: Cached = { body, zip: SQUEEZE.has(ext) ? gzipSync(body) : null, type: TYPES[ext] ?? 'application/octet-stream', tag };
      this.cache.set(file, c);
      return c;
    } catch { return null; }
  }
  async serve(path: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
    let name: string;
    try { name = decodeURIComponent(path); } catch { name = ''; }
    if (!name || name.includes('\0') || /(^|\/)\./.test(name)) { res.writeHead(404).end(); return; }
    // Unknown pages lead to the game; missing files do not.
    const f = (await this.load(name.endsWith('/') ? name + 'index.html' : name)) ?? (extname(name) ? null : await this.load('index.html'));
    if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    const head: Record<string, string> = { 'content-type': f.type, etag: f.tag, vary: 'accept-encoding', 'cache-control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (f.type.startsWith('text/html')) head['content-security-policy'] = "default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self' ws: wss: data: blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'";
    if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, head).end(); return; }
    const zip = f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') ? f.zip : null;
    if (zip) head['content-encoding'] = 'gzip';
    head['content-length'] = String((zip ?? f.body).length);
    res.writeHead(200, head).end(req.method === 'HEAD' ? undefined : (zip ?? f.body));
  }
}
