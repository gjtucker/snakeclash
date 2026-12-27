import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { Plugin, UserConfig } from 'vite';
import { GAME_TITLE } from '../../packages/content/src/title.ts';
export const root = fileURLToPath(new URL('.', import.meta.url));
export const title = (): Plugin => ({ name: 'game-title', transformIndexHtml: (html) => html.replaceAll('%GAME_TITLE%', GAME_TITLE) });
/** Test hooks (URL options, window.__game) exist only when this is true: dev server and `--mode test` builds. Paths are relative, so the game also runs from a subfolder (GitHub Pages). */
export const base = (hooks: boolean): UserConfig => ({ root, base: './', define: { __HOOKS__: JSON.stringify(hooks), __PWA__: JSON.stringify(false) }, build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 } });
/** Installable and playable offline: a manifest, icons, and a small service worker that keeps this build's files. */
export const pwa = (): Plugin => ({
  name: 'pwa', apply: 'build',
  config: () => ({ define: { __PWA__: JSON.stringify(true) } }),
  transformIndexHtml: (html) => html.replace('<!--PWA-->', '<link rel="manifest" href="./app.webmanifest" />\n<link rel="icon" href="./icon.svg" type="image/svg+xml" />\n<link rel="apple-touch-icon" href="./icon-192.png" />'),
  generateBundle(_o, bundle) {
    const files = [...Object.keys(bundle).filter((f) => f !== 'index.html'), ...readdirSync(root + 'public')].map((f) => './' + f), h = createHash('sha256');
    for (const [f, b] of Object.entries(bundle)) h.update(f).update(b.type === 'chunk' ? b.code : b.source);
    for (const f of readdirSync(root + 'public')) h.update(readFileSync(root + 'public/' + f));
    const icon = (s: number, purpose: string): object => ({ src: `./icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose });
    this.emitFile({ type: 'asset', fileName: 'app.webmanifest', source: JSON.stringify({ name: GAME_TITLE, short_name: GAME_TITLE, description: 'Eat, grow, take the crown, then face a boss that is bigger than you.', start_url: './', scope: './', display: 'fullscreen', background_color: '#5d8a7a', theme_color: '#5d8a7a', orientation: 'any', categories: ['games', 'kids'], icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')] }) });
    // An open page still asks for the files of its own build after an update, so the build before this one stays.
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const C='snake-${h.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', './app.webmanifest', ...files])};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('snake-')&&x!==C).slice(0,-1).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api')||u.pathname.startsWith('/ws'))return;
e.respondWith(caches.open(C).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||(e.request.mode==='navigate'?null:caches.match(e.request,{ignoreSearch:true}))).then(r=>r||fetch(e.request)));});` });
  },
});
