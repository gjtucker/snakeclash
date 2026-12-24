/** Watches the names over snakes in real rounds: how often does one touch a banner, a panel or the dash button? npx tsx tools/names.ts [upright|large|sideways|desktop] */
import { launch, serve } from './browser.ts';
const s = await serve(), b = await launch(); let bad = 0;
for (const [name, width, height, text] of [['upright', 390, 844, 1], ['large text', 390, 844, 1.3], ['sideways', 844, 390, 1], ['desktop', 1280, 720, 1]] as const) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  const n = { names: 0, banner: 0, panel: 0, dash: 0, danger: 0, lost: 0 };
  for (const seed of [21, 22, 23]) {
    const p = await b.newPage({ viewport: { width, height }, hasTouch: width !== 1280, isMobile: width !== 1280 });
    await p.goto(`${s.url}?rich&state=round&quality=low&world=${seed % 2 ? 1 : 20}&seed=${seed}`); await p.waitForFunction('window.__game?.s', null, { timeout: 60000 });
    const got = (await p.evaluate(`(async () => {
      const g = window.__game, r = g.s.round, me = r.snakes[0], n = { names: 0, banner: 0, panel: 0, dash: 0, danger: 0, lost: 0 }; document.documentElement.style.setProperty('--fs', '${text}'); me.brain = 'pilot'; me.skill = 0.8;
      const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const ink = (e) => { const q = document.createRange(); q.selectNodeContents(e); return q.getBoundingClientRect(); };
      for (let i = 0; i < 170 && r.phase !== 'gate' && r.phase !== 'over'; i++) {
        g.advance(14); await new Promise((ok) => requestAnimationFrame(ok));
        const ban = document.querySelector('.hud-banner.on'), lines = ban ? [...ban.children].map(ink) : [], panels = ['.hud-left', '.hud-mid', '.hud-right'].map((q) => document.querySelector(q).getBoundingClientRect()), dash = document.querySelector('.hud-dash').getBoundingClientRect();
        for (const t of document.querySelectorAll('.hud .tag')) { if (t.style.display === 'none') continue; const c = t.getBoundingClientRect(); if (!c.width) continue; n.names++; if (lines.some((l) => hit(c, l))) n.banner++; if (panels.some((l) => hit(c, l))) n.panel++; if (dash.width && hit(c, dash)) n.dash++; if (t.classList.contains('danger')) n.danger++; }
      } return n; })()`)) as typeof n;
    for (const k of Object.keys(n) as (keyof typeof n)[]) n[k] += got[k]; await p.close();
  }
  bad += n.banner + n.panel + n.dash; console.log(name.padEnd(18), `${n.names} names (${n.danger} of bigger snakes): on a banner ${n.banner}, on a panel ${n.panel}, on the dash button ${n.dash}`);
}
await b.close(); s.stop(); process.exit(bad ? 1 : 0);
