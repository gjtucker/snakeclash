/**
 * World screenshots on a private Vite server (own cache folder, so it never clashes with other dev servers).
 * npx tsx tools/biomes/shots.ts <list.json>   [{ "name", "page"?, "query"?, "size"?, "advance"?, "until"?, "wait"?, "eval"?, "frames"?, "every"? }]
 * Shots that share page+query+advance reuse one page load. Files land in artifacts/biomes/<name>.png.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer, mergeConfig } from 'vite';
import { base, title } from '../../apps/client/vite.shared.ts';
import { launch } from '../browser.ts';

interface Shot { name: string; page?: string; query?: string; size?: 'phone' | 'desk' | 'land'; advance?: number; until?: string; wait?: number; eval?: string; frames?: number; every?: number }
const sizes = { phone: { width: 390, height: 844 }, desk: { width: 1280, height: 720 }, land: { width: 844, height: 390 } };
const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const arg = process.argv[2]!, only = process.argv.slice(3);
let list = JSON.parse(arg.trim().startsWith('[') ? arg : readFileSync(arg, 'utf8')) as Shot[];
if (only.length) list = list.filter((s) => only.some((o) => s.name.startsWith(o)));
const out = here('../../artifacts/biomes/'); mkdirSync(out, { recursive: true });
const server = await createServer(mergeConfig(base(true), {
  configFile: false, plugins: [title()], cacheDir: here('../../node_modules/.vite-biomes'), logLevel: 'error', server: { port: 6100 + (process.pid % 700), hmr: false, watch: null },
}));
await server.listen();
const url = server.resolvedUrls!.local[0]!, browser = await launch();
const groups = new Map<string, Shot[]>();
for (const s of list) { const k = [s.page, s.query, s.advance, s.until].join('|'); groups.set(k, [...(groups.get(k) ?? []), s]); }
const queue = [...groups.values()];
const work = async (): Promise<void> => {
  for (let g = queue.shift(); g; g = queue.shift()) {
    const first = g[0]!, page = await browser.newPage({ viewport: sizes[first.size ?? 'desk'], deviceScaleFactor: 1 });
    try {
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(first.name, m.type(), m.text().slice(0, 900)); });
      page.on('pageerror', (e) => console.log(first.name, 'PAGEERROR', e.message, e.stack?.split('\n')[1]));
      await page.goto(url + (first.page ?? '') + (first.query ?? '')); await page.waitForFunction('window.__game || window.__lab', null, { timeout: 90000 });
      if (first.advance) await page.evaluate(`window.__game.advance(${first.advance})`);
      if (first.until) console.log(first.name, 'reached', await page.evaluate(`(() => { const g = window.__game; for (let i = 0; i < 6000; i++) { const r = g.s.round, me = r.snakes[0]; if (${first.until}) return r.tick; g.advance(1); } return 'never'; })()`));
      for (const s of g) {
        await page.setViewportSize(sizes[s.size ?? 'desk']);
        if (s.eval) { const back = await page.evaluate(s.eval); if (back !== undefined && back !== null) console.log(s.name, back); }
        await page.waitForTimeout(s.wait ?? 1500);
        for (let f = 0; f < (s.frames ?? 1); f++) { if (f) await page.waitForTimeout(s.every ?? 500); await page.screenshot({ path: `${out}${s.name}${s.frames ? '-' + f : ''}.png` }); }
        console.log(s.name, await page.evaluate('(() => { const v = window.__lab ?? window.__game.view, i = v.renderer.info; return `calls ${i.render.calls} tris ${i.render.triangles} geo ${i.memory.geometries} tex ${i.memory.textures}`; })()'));
      }
    } catch (e) { console.log(first.name, 'FAILED', String(e).slice(0, 300)); }
    await page.close();
  }
};
await Promise.all([work(), work()]);
await browser.close(); await server.close(); process.exit(0);
