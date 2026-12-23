/**
 * Contact sheets of the collection, for looking at.
 *   npx tsx tools/skins/sheet.ts            all 63 handmade + 200 random VIP skins -> artifacts/skins/
 *   npx tsx tools/skins/sheet.ts name "?heads&cols=8&size=230" ...   one-off sheets from the skin lab (see render/skin-lab.ts)
 */
import { mkdirSync } from 'node:fs';
import { launch, serve } from '../browser.ts';

const out = 'artifacts/skins', args = process.argv.slice(2), jobs: [string, string][] = [];
if (args.length) for (let i = 0; i < args.length; i += 2) jobs.push([args[i]!, args[i + 1] ?? '']);
else {
  for (const t of ['starter,easy', 'rare', 'epic', 'legendary', 'impossible']) { const tier = t.split(',').pop()!; jobs.push([`handmade-${tier}`, tier === 'easy' ? '?all&count=15&cols=5&size=300' : `?tier=${tier}&cols=5&size=300`]); }
  for (let i = 0; i < 4; i++) jobs.push([`vip-${i + 1}`, `?random=200&seed=2024&from=${i * 50}&count=50&cols=10&size=186`]);
}
mkdirSync(out, { recursive: true });
/** Vite allows one dev server per project; when another tool holds it, wait for it to finish. */
async function turn(): Promise<{ url: string; stop: () => void }> {
  for (let i = 0; ; i++) {
    try { return await serve(5900 + (process.pid % 300)); } catch (e) { if (i > 55 || !String(e).includes('another Vite dev process')) throw e; if (!i) console.log('waiting for another dev server to finish'); await new Promise((r) => setTimeout(r, 10000)); }
  }
}
const s = await turn(), b = await launch(), page = await b.newPage({ viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 1 });
let failed = false;
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) console.log(r.status(), r.url()); });
page.on('pageerror', (e) => { failed = true; console.log('PAGEERROR', e.message); });
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('GPU stall'))) console.log(m.type(), m.text().slice(0, 900)); });
try {
  for (const [name, query] of jobs) {
    await page.goto(`${s.url}skins-lab.html${query}`, { waitUntil: 'commit', timeout: 120000 });
    await page.waitForFunction('document.body?.dataset.ready', null, { timeout: 240000 });
    await page.locator('#grid').screenshot({ path: `${out}/${name}.png` }); console.log(`${out}/${name}.png`);
  }
} catch (e) { failed = true; console.log(String(e)); } finally { await b.close(); s.stop(); }
process.exit(failed ? 1 : 0);
