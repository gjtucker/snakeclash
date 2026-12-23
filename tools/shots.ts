/** One-off looks at the game: npx tsx tools/shots.ts name "?query" [phone|desk|land] [advance steps] [wait ms] ... groups separated by -- */
import { mkdirSync } from 'node:fs';
import { launch, serve } from './browser.ts';
const groups = process.argv.slice(2).join('\u0001').split('\u0001--\u0001').map((g) => g.split('\u0001'));
mkdirSync('artifacts/shots', { recursive: true });
const s = await serve(), b = await launch();
const sizes = { phone: { width: 390, height: 844 }, desk: { width: 1280, height: 720 }, land: { width: 844, height: 390 } };
// Two at a time: software drawing shares a few cores.
const todo = [...groups];
const shoot = async ([name, query = '', size = 'desk', adv = '0', wait = '1200']: string[]): Promise<void> => {
  const page = await b.newPage({ viewport: sizes[size as keyof typeof sizes], hasTouch: size !== 'desk', isMobile: size !== 'desk', deviceScaleFactor: 1 });
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) console.log(name, m.type(), m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.log(name, 'PAGEERROR', e.message, e.stack?.split('\n')[1]));
  await page.goto(s.url + query); await page.waitForFunction('window.__game', null, { timeout: 60000 });
  if (Number(adv)) await page.evaluate(`window.__game.advance(${adv})`);
  // Anything that is not a number is a condition on the round `r` (and `me`): step until it holds.
  else if (adv !== '0') console.log(name, 'reached', await page.evaluate(`(() => { const g = window.__game; for (let i = 0; i < 6000; i++) { const r = g.s.round, me = r.snakes[0]; if (${adv}) return r.tick; if (r.phase === 'over') return 'over'; g.advance(1); } return 'never'; })()`));
  // wait: milliseconds, or '.selector 1500' to wait for something on the page first
  const [sel, more] = /^\d+$/.test(wait) ? ['', wait] : [wait.slice(0, wait.lastIndexOf(' ')), wait.slice(wait.lastIndexOf(' ') + 1)];
  if (sel) await page.waitForSelector(sel, { timeout: 60000 }); await page.waitForTimeout(Number(more)); await page.screenshot({ path: `artifacts/shots/${name}.png` });
  console.log(name, await page.evaluate('JSON.stringify(window.__game.info ? window.__game.info() : {calls: window.__game.view?.renderer.info.render.calls, tris: window.__game.view?.renderer.info.render.triangles})'));
  await page.close();
};
await Promise.all([0, 1].map(async () => { for (let g = todo.shift(); g; g = todo.shift()) await shoot(g); }));
await b.close(); s.stop(); process.exit(0);
