/**
 * Plays the game in Chrome the way a person would and fails on anything that looks wrong.
 *   npm run playtest                all parts
 *   npm run playtest -- path screens   only those parts
 * Screenshots go to artifacts/playtest/. Frame rates here mean nothing: this draws in software.
 */
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Page } from 'playwright';
import { launch, serve, serveFolder } from '../browser.ts';

const OUT = 'artifacts/playtest/'; mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2), problems: string[] = [], t0 = Date.now(), PHONE = { width: 390, height: 844 }, DESK = { width: 1280, height: 720 };
const bad = (where: string, what: string): void => { problems.push(`${where}: ${what}`); console.log(`  !! ${where}: ${what}`); };
const say = (s: string): void => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s  ${s}`);
const b = await launch(), files = await serve();
// The real server, serving the test build: the same way it runs in production, plus the test hooks.
const port = 20000 + (process.pid % 20000), data = mkdtempSync(join(tmpdir(), 'snake-data-')), server = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], { env: { ...process.env, PORT: String(port), CLIENT_DIR: files.dir, DATA_DIR: data, ROUND_SECONDS: '40' }, stdio: 'ignore' });
const site = { url: `http://localhost:${port}/`, stop: (): void => { server.kill(); files.stop(); rmSync(data, { recursive: true, force: true }); } };
for (let i = 0; ; i++) { if (await fetch(site.url + 'api/health').then((r) => r.ok, () => false)) break; if (i > 60) throw new Error('The server did not start'); await new Promise((r) => setTimeout(r, 250)); }

async function open(where: string, query: string, size = PHONE, url = site.url): Promise<Page> {
  const touch = size.width < 900, ctx = await b.newContext({ viewport: size, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }), page = await ctx.newPage(), home = new URL(url).origin;
  page.setDefaultTimeout(45000);
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('ReadPixels'))) bad(where, `console ${m.type()}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => bad(where, `error: ${e.message}`));
  page.on('request', (r) => { const u = r.url(); if (!/^(data|blob):/.test(u) && !(home === 'null' ? u.startsWith('file:') : u.startsWith(home)) && !u.startsWith('file:')) bad(where, `outside request: ${u}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/')) bad(where, `${r.status()} for ${r.url()}`); });
  await page.goto(url + query); if (url === site.url) await until(page, 'window.__game'); return page;
}
/** Waits for a condition by asking again and again: the server's security policy forbids eval inside the page, as it should. */
async function until(p: Page, code: string): Promise<void> { for (const end = Date.now() + 60000; ; ) { if (await p.evaluate(`!!(${code})`)) return; if (Date.now() > end) throw new Error('Waited in vain for ' + code); await p.waitForTimeout(80); } }
const shot = (p: Page, name: string): Promise<unknown> => p.screenshot({ path: `${OUT}${name}.png` });
/** A real tap in the middle of a button. The Play button breathes, so waiting for it to hold still would never end; that it is on top is checked here instead. */
async function press(p: Page, sel: string): Promise<void> {
  const l = p.locator(sel).first(); await l.waitFor(); await l.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => undefined); const r = (await l.boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (!(await l.evaluate((e, [px, py]) => { const t = document.elementFromPoint(px!, py!); return !!t && (e.contains(t) || t.contains(e)); }, [x, y]))) bad('press', `${sel} is covered by something`);
  await p.touchscreen.tap(x, y);
}
/** Hands the running round to the built-in pilot and hurries it to its end. */
const autopilot = (p: Page, skill: number): Promise<string> => p.evaluate(`(() => { const g = window.__game, r = g.s.round, me = r.snakes[0]; me.brain = 'pilot'; me.skill = ${skill}; for (let i = 0; i < 6000 && r.phase !== 'over'; i++) g.advance(1); return r.outcome ? r.outcome.reason + ' ' + r.outcome.q.toFixed(2) : 'stuck in ' + r.phase; })()`);

/** Looks for text that spills out, tiny text, small targets and things over the edge. */
const CHECK = `(() => {
  const out = [], W = innerWidth, seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0.05 ? r : null; }, name = (e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 30);
  const top = document.querySelector('.layer')?.lastElementChild ?? document.querySelector('.hud'); if (!top) return ['nothing on screen'];
  for (const e of top.querySelectorAll('button,input,select')) { const r = seen(e); if (!r) continue; if (r.width < 43 || r.height < 43) out.push('small target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + name(e)); if (!e.closest('.people,.partrow,.tabs') && (r.left < -1 || r.right > W + 1)) out.push('off screen: ' + name(e)); if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 3 && !e.matches('.switch,.whois,.tile,.dot')) out.push('text spills: ' + name(e)); }
  const w = document.createTreeWalker(top, 4); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.data.trim() || !n.parentElement || !seen(n.parentElement)) continue; const f = parseFloat(getComputedStyle(n.parentElement).fontSize); if (f < 12.9 && !n.parentElement.closest('.tag,.hud-list')) out.push('tiny text ' + f + ': ' + n.data.slice(0, 24)); }
  if (document.documentElement.scrollWidth > W + 1) out.push('page is wider than the screen'); return [...new Set(out)]; })()`;
async function look(p: Page, where: string): Promise<void> { for (const x of (await p.evaluate(CHECK)) as string[]) bad(where, x); }

const PARTS: Record<string, () => Promise<void>> = {
  /** open -> play -> boss win -> upgrade -> skin, all by tapping */
  async path() {
    const t = Date.now(), p = await open('path', '?quality=low'); await press(p, '.btn.go'); await until(p, 'window.__game.r && window.__game.r.phase === "arena"');
    const from = await p.evaluate('window.__game.r.snakes[0].x') as number; await until(p, `Math.abs(window.__game.r.snakes[0].x - ${from}) > 0.3 || Math.abs(window.__game.r.snakes[0].y) > 0`); say(`path: moving ${((Date.now() - t) / 1000).toFixed(1)}s after opening`);
    await p.waitForTimeout(500); await shot(p, 'path-1-first-round'); let won = 0;
    for (let i = 1; i <= 9; i++) {
      const how = await autopilot(p, 0.75); await p.waitForSelector('.results'); const win = how.startsWith('won'); if (win) won++; await p.waitForTimeout(2600); say(`path: round ${i} ${how}`); if (i === 1 || (win && won === 1)) { await look(p, 'results'); await shot(p, `path-2-results-${win ? 'win' : 'loss'}`); }
      if (won >= 2 && (await p.evaluate('window.__game.save.progress.gems')) as number >= 2) break;
      const a = Date.now(); await press(p, '.results .btn.go'); await until(p, 'window.__game.r && window.__game.r.phase === "arena"'); if (i === 1) say(`path: Play again to moving in ${((Date.now() - a) / 1000).toFixed(1)}s (software drawing)`);
    }
    if (won < 2) bad('path', `only ${won} boss wins in 9 rounds`);
    await press(p, '.results .btn:has-text("Upgrades")'); await p.waitForSelector('.pack'); await press(p, '.pack .btn:not(.off)'); const l = (await p.evaluate('window.__game.save.progress.packs.appetite + window.__game.save.progress.packs.scales')) as number; if (l < 1) bad('path', 'upgrade not bought'); await shot(p, 'path-3-upgrades');
    await press(p, '.page header .btn'); await press(p, '.results .btn:has-text("Map")'); await p.waitForSelector('.home'); await p.waitForTimeout(1500); await look(p, 'home'); await shot(p, 'path-4-home');
    await press(p, '.home .tile:has-text("Skins")'); await p.waitForSelector('.skin.easy'); await press(p, '.skin.easy'); await p.waitForSelector('.detail'); await p.waitForTimeout(1500); await look(p, 'skin'); await shot(p, 'path-5-skin'); await press(p, '.detail .btn.gem'); await p.waitForTimeout(400);
    const mult = (await p.evaluate('window.__game.save.progress.skin')) as string; if (['pip', 'moss', 'inky'].includes(mult)) bad('path', 'skin not bought'); say(`path: bought and wears ${mult}`);
    const coins = (await p.evaluate('window.__game.save.progress.coins')) as number; await p.reload(); await p.waitForSelector('.home'); if ((await p.evaluate('window.__game.save.progress.coins')) !== coins) bad('path', 'the save was lost on reload'); await p.context().close();
  },
  /** every page on phone and desktop, with layout checks and every button pressed once */
  async screens() {
    const ids = ['shop', 'packs', 'daily', 'online', 'boards', 'settings', 'profile', 'edit', 'achievements', 'worlds', 'loadout', 'monuments', 'boosters', 'ending'];
    for (const [size, n] of [[PHONE, 'phone'], [DESK, 'desk'], [{ width: 844, height: 390 }, 'land']] as const) {
      const p = await open(`screens ${n}`, '?rich&state=home&quality=low&calm', size); await p.waitForTimeout(800); await look(p, `home ${n}`); await shot(p, `home-${n}`);
      for (const id of ids) {
        await p.evaluate(`window.__game.app.goHome(); window.__game.open('${id}')`); await p.waitForSelector(id === 'ending' ? '.ending' : '.page'); await p.waitForTimeout(id === 'shop' || id === 'loadout' ? 1600 : 500); await look(p, `${id} ${n}`); await shot(p, `${id}-${n}`);
        if (n !== 'phone') continue;
        const count = await p.locator('.layer > :last-child button').count();
        for (let i = 0; i < Math.min(count, 40); i++) {
          const dead = (await p.evaluate(`(async () => { const g = window.__game, top = () => document.querySelector('.layer').lastElementChild, e = top()?.querySelectorAll('button')[${i}]; if (!e || e.disabled || /Delete everything|Reload/.test(e.textContent)) return ''; const name = (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40), was = g.app.root.innerHTML, st = JSON.stringify(g.save); let heard = 0; const play = g.app.audio.play; g.app.audio.play = function (...a) { heard++; return play.apply(this, a); }; e.click(); await new Promise((r) => setTimeout(r, 60)); g.app.audio.play = play; return heard || g.app.root.innerHTML !== was || JSON.stringify(g.save) !== st ? '' : name; })()`)) as string;
          if (dead) bad(id, `button does nothing: ${dead}`);
          await p.evaluate(`(() => { const a = window.__game.app; if (a.mode !== 'home' || a.depth !== 2 || !document.querySelector('.layer').lastElementChild.matches('.page')) { a.hangUp(); a.goHome(); return window.__game.open('${id}'); } })()`);
        }
      }
      say(`screens: ${ids.length + 1} pages on ${n}`); await p.context().close();
    }
    const p = await open('large text', '?rich&state=home&quality=low&calm&text=1.3&contrast'); for (const id of ['packs', 'shop', 'loadout', 'worlds', 'settings', 'monuments', 'daily', 'profile']) { await p.evaluate(`window.__game.app.goHome(); window.__game.open('${id}')`); await p.waitForTimeout(500); await look(p, `${id} large text`); if (id === 'packs' || id === 'loadout') await shot(p, `${id}-large`); } await p.context().close(); say('screens: large text');
  },
  /** each boss, some worlds from the table, and the last one */
  async bosses() {
    const table: [number, number][] = [[1, 1200], [2, 1400], [3, 1600], [4, 1800], [5, 2000], [6, 2200], [10, 3000], [100, 21000], [1000, 201000], [1e9, 200000001000]], p = await open('bosses', '?rich&state=home&quality=low');
    for (const [w, size] of table) {
      const x = (await p.evaluate(`(() => { const g = window.__game; g.app.play({ world: ${w}, seed: ${w % 97}, rel: 0.8, pilot: 0.8 }); const r = g.s.round; while (r.phase === 'gate') g.advance(1); const name = r.bossDef.name, real = Math.round(r.boss.snake.size * r.scale); g.advance(150); return { name, real }; })()`)) as { name: string; real: number }; if (Math.abs(x.real - size) > size * 1e-6) bad('bosses', `World ${w}: ${x.real}, should be ${size}`);
      await p.waitForTimeout(700); if (w < 7 || w === 1e9) await shot(p, `boss-${w}`); const how = await autopilot(p, 0.8); if (how.startsWith('stuck')) bad('bosses', `World ${w} ${how}`); say(`bosses: World ${w.toLocaleString('en-US')} ${x.name} ${x.real.toLocaleString('en-US')}, ${how}`);
    }
    await p.waitForSelector('.results,.warp'); await p.context().close();
  },
  /** Crown Arena against bots, then a golden fruit, a rematch and cakes by tapping */
  async modes() {
    const p = await open('arena', '?rich&state=arena&quality=low&seconds=25', DESK); await p.waitForTimeout(900); await shot(p, 'arena-desk'); await autopilot(p, 0.8); await p.waitForSelector('.podium'); await look(p, 'arena results'); await shot(p, 'arena-results-desk'); await p.context().close();
    const q = await open('golden', '?rich&state=round&quality=low&seed=21&world=1'); const won = await q.evaluate(`(() => { const g = window.__game, r = g.s.round, me = r.snakes[0]; me.spawnProtect = 999; for (let i = 0; i < 2000 && r.food.golden < 0; i++) g.advance(1); const f = r.food.golden; if (f < 0) return -1; me.place(r.food.x[f], r.food.y[f], 0); g.advance(2); return r.cakes[0]; })()`); if (won !== 1) bad('golden', `won ${won} cakes, should be 1`); await q.waitForTimeout(500); await shot(q, 'golden'); await q.context().close();
    const c = await open('rematch', '?rich&state=boss&quality=low&q=0.3&world=3&autoplay=0'); await autopilot(c, 0); await c.waitForSelector('.results'); await c.waitForTimeout(2400); const before = (await c.evaluate('[window.__game.save.progress.coins, window.__game.save.progress.cakes]')) as number[]; await press(c, '.slot:nth-child(2)'); await c.waitForTimeout(150); await shot(c, 'cakes'); const promised = Number(((await c.textContent('.math b')) ?? '').split('=')[1]!.replace(/\D/g, '')), base = Number(((await c.textContent('.math b')) ?? '').split('x')[0]!.replace(/\D/g, '')); await press(c, '.cakes .btn.gold'); await c.waitForTimeout(1600); const after = (await c.evaluate('[window.__game.save.progress.coins, window.__game.save.progress.cakes]')) as number[]; if (after[0]! - before[0]! !== promised - base || before[1]! - after[1]! !== 2) bad('cakes', `showed ${promised} from ${base}, got ${after[0]! - before[0]!} more`); say(`modes: 2 cakes after a loss, ${base} became ${promised}`);
    const gems = (await c.evaluate('window.__game.save.progress.gems')) as number; await press(c, '.btn:has-text("Rematch")'); await until(c, 'window.__game.app.mode === "round"'); if ((await c.evaluate('window.__game.save.progress.gems')) !== gems - 3) bad('rematch', 'did not cost 3 gems'); await autopilot(c, 0); await c.waitForSelector('.results'); if (await c.locator('.btn:has-text("Rematch")').count()) bad('rematch', 'offered twice'); await c.context().close(); say('modes: arena, golden fruit, cakes, rematch');
  },
  /** two people meet in a private room, play a short online round against each other and bots, and see the same winner */
  async online() {
    const one = await open('online 1', '?rich&state=online&quality=low&calm'), two = await open('online 2', '?rich&state=online&quality=low&calm'); await one.click('.friends .btn:has-text("Make a room")'); await one.waitForSelector('.roomcode b'); const code = (await one.textContent('.roomcode b'))!.trim();
    await two.fill('.codebox', code); await two.click('.friends .btn:has-text("Join")'); await two.waitForSelector('.lobby .btn:has-text("Ready")'); await two.click('.lobby .btn:has-text("Ready")'); await one.waitForTimeout(600); await look(one, 'lobby'); await shot(one, 'online-lobby'); await one.click('.lobby .btn:has-text("Start now")');
    for (const p of [one, two]) await until(p, `document.querySelector('.hud').style.display !== 'none' && document.querySelector('.hud-size').textContent`); await one.waitForTimeout(5000); await shot(one, 'online-round');
    for (const p of [one, two]) await p.waitForSelector('.podium', { timeout: 120000 }); await one.waitForTimeout(500); await shot(one, 'online-results'); const top = await Promise.all([one, two].map((p) => p.textContent('.podium li:first-child .n, .podium li:first-child button'))); if (top[0]!.replace(/You/, '') !== top[1]!.replace(/You/, '') && !top.some((t) => t!.includes('You'))) bad('online', `different winners: ${top.join(' / ')}`);
    await one.evaluate(`window.__game.app.hangUp(); window.__game.app.goHome(); window.__game.open('boards')`); await one.click('.tabs button:has-text("Online")'); /* nobody has a win when a bot took the crown, but both people have a size */ await one.click('.tabs button:has-text("Biggest size")'); await one.waitForSelector('.line'); const listed = await one.locator('.line').count(); if (listed < 2) bad('online boards', `${listed} people listed, not 2`); await shot(one, 'online-boards'); say(`online: room ${code}, one round, both see the same podium`); await one.context().close(); await two.context().close();
  },
  /** whatever takes the player away, the round waits: another window, a notice over the page, a sleeping tablet, nobody touching */
  async away() {
    const p = await open('away', '?rich&state=round&quality=low&seed=5&world=1'), clock = (): Promise<number> => p.evaluate('window.__game.s.round.tick') as Promise<number>;
    const running = async (): Promise<void> => { await until(p, 'window.__game.s.steps > 32'); const a = await clock(); await p.waitForTimeout(500); if ((await clock()) <= a || (await p.locator('.pause').count())) bad('away', 'the round does not run'); };
    const waits = async (what: string): Promise<void> => { await p.waitForSelector('.pause', { timeout: 15000 }).catch(() => bad('away', `${what}: no pause`)); const a = await clock(); await p.waitForTimeout(700); if ((await clock()) !== a) bad('away', `${what}: the round goes on`); await press(p, '.pause .btn.go'); };
    await p.evaluate('window.__game.s.round.snakes[0].spawnProtect = 999');
    await running(); await p.evaluate(`window.dispatchEvent(new Event('blur'))`); await waits('notice over the page');
    await running(); await p.evaluate(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))`); await waits('page hidden');
    await running(); await p.evaluate('(() => { const e = Date.now() + 3600; while (Date.now() < e); })()'); await waits('tablet asleep');
    await running(); await p.touchscreen.tap(195, 500); await p.waitForTimeout(3000); if (await p.locator('.pause').count()) bad('away', 'pauses after a short rest'); await waits('nobody touching');
    await running(); await p.locator('.hud-pause').click(); await press(p, '.pause .btn:has-text("Settings")'); await p.waitForSelector('.page'); await p.waitForTimeout(400); await press(p, '.page button:has-text("Relaxed")'); if ((await p.evaluate('window.__game.save.settings.difficulty')) !== 'relaxed') bad('away', 'settings do not answer during a pause'); await press(p, 'button[aria-label="Back"]'); await p.waitForTimeout(300); if (await p.locator('.page').count()) bad('away', 'Back does nothing during a pause'); await press(p, '.pause .btn.go');
    await running(); say('away: four ways to leave, the round waits each time'); await p.context().close();
  },
  /** the device throws the page away in the middle of a round: opening the game again brings the round back, paused */
  async back() {
    const sizes: [string, string, typeof PHONE][] = [['solo', '?rich&state=round&quality=low&seed=5&world=1', PHONE], ['boss', '?rich&state=boss&quality=low&q=0.8&world=4', DESK], ['arena', '?rich&state=arena&quality=low&seconds=60', PHONE]];
    await Promise.all(sizes.map(async ([name, query, size]) => {
      const p = await open('back ' + name, query, size), at = `(() => { const r = window.__game.s.round, me = r.snakes[0]; return JSON.stringify([r.phase, r.tick, me.x, me.y, me.size, r.food.count, r.snakes.length]); })()`;
      if (name === 'solo') await p.evaluate(`window.__game.app.play({ seed: 5, world: 1, boosters: ['head', 'shield'] })`);
      await until(p, 'window.__game.s && window.__game.s.steps > 40'); await p.evaluate(`window.__game.advance(${name === 'boss' ? 200 : 900})`); await p.waitForTimeout(400); const boosters = await p.evaluate('window.__game.save.progress.boosters');
      // Nothing is reported before the page is gone: only the copy stored every few seconds is left.
      await p.waitForTimeout(5600); const kept = await p.evaluate(`localStorage.getItem('snake.round')`) as string | null; if (!kept) { bad('back', `${name}: nothing stored while playing`); return; }
      await p.evaluate(`window.dispatchEvent(new Event('blur'))`); const before = await p.evaluate(at); await p.goto(site.url); await until(p, 'window.__game'); await p.waitForSelector('.pause').catch(() => bad('back', `${name}: the round did not come back`));
      const after = await p.evaluate(at); if (after !== before) bad('back', `${name}: ${before} became ${after}`); if ((await p.evaluate('window.__game.save.progress.boosters')) !== boosters) bad('back', `${name}: boosters were taken twice`); await p.waitForTimeout(500); await shot(p, 'back-' + name);
      await p.locator('.pause .btn.go').click(); const t = await p.evaluate('window.__game.s.round.tick') as number; await p.waitForTimeout(700); if ((await p.evaluate('window.__game.s.round.tick') as number) <= t) bad('back', `${name}: does not go on`); await shot(p, `back-${name}-on`);
      const how = await autopilot(p, 0.8); await p.waitForSelector('.results,.warp,.podium', { timeout: 20000 }).catch(() => bad('back', `${name}: no results`)); if (await p.evaluate(`localStorage.getItem('snake.round')`)) bad('back', `${name}: the finished round is still stored`);
      await p.goto(site.url); await until(p, 'window.__game'); if (await p.locator('.pause').count()) bad('back', `${name}: a finished round came back`);
      if (name === 'solo') { // the older copy, stored without any warning, and one that no longer fits
        await p.evaluate(`localStorage.setItem('snake.round', ${JSON.stringify(kept)})`); await p.goto(site.url); await p.waitForSelector('.pause').catch(() => bad('back', 'the copy stored on the way does not work'));
        await p.locator('.pause .btn:has-text("Leave")').click(); await p.waitForSelector('.launch'); if (await p.evaluate(`localStorage.getItem('snake.round')`)) bad('back', 'a round that was left is still stored');
        await p.evaluate(`localStorage.setItem('snake.round', 'x:{"cfg":1}')`); await p.goto(site.url); await p.waitForSelector('.launch').catch(() => bad('back', 'a damaged round keeps the game from opening'));
      }
      say(`back: ${name} came back at ${before} with ${kept.length} characters, then ${how}`); await p.context().close();
    }));
  },
  /** the real build once online, then the server is gone: the app must still open and play */
  async offline() {
    const dir = mkdtempSync(join(tmpdir(), 'snake-real-')); execSync(`npx vite build --config apps/client/vite.config.ts --outDir ${dir} --emptyOutDir`, { stdio: 'ignore' });
    const w = await serveFolder(dir), p = await open('offline', '', PHONE, w.url); await until(p, 'navigator.serviceWorker && navigator.serviceWorker.controller'); await p.waitForTimeout(1500);
    w.stop(); if (await fetch(w.url).then(() => true, () => false)) bad('offline', 'the server is still there'); await p.reload(); await p.locator('.btn.go').first().dispatchEvent('click'); await p.waitForSelector('.hud', { state: 'visible' }); await p.waitForTimeout(6000); await shot(p, 'offline');
    if (!(await p.textContent('.hud-size'))) bad('offline', 'no size on screen'); say(`offline: server gone, page reloaded, playing at size ${await p.textContent('.hud-size')}`); await p.context().close(); rmSync(dir, { recursive: true, force: true });
  },
  /** the site is updated while the game is open: every button must still answer */
  async update() {
    const dir = mkdtempSync(join(tmpdir(), 'snake-update-')); execSync(`npx vite build --config apps/client/vite.config.ts --outDir ${dir} --emptyOutDir`, { stdio: 'ignore' });
    const w = await serveFolder(dir), c = await b.newContext({ viewport: PHONE, hasTouch: true }), p = await c.newPage(), tap = (q: string): Promise<void> => p.locator(q).first().dispatchEvent('click'); p.setDefaultTimeout(20000);
    await p.goto(w.url); await until(p, 'navigator.serviceWorker && navigator.serviceWorker.controller'); await tap('.btn.go'); await p.waitForSelector('.hud-time', { state: 'visible' }); await tap('.hud-pause'); await tap('.btn:has-text("Leave")'); await p.waitForSelector('.launch');
    // the "new build": other names for two screens
    let sw = readFileSync(join(dir, 'sw.js'), 'utf8').replace(/snake-[0-9a-f]{12}/, 'snake-000000000000'); for (const f of readdirSync(join(dir, 'assets'))) if (/^(loadout|shop)-/.test(f)) { rmSync(join(dir, 'assets', f)); sw = sw.replace(`"./assets/${f}",`, ''); } writeFileSync(join(dir, 'sw.js'), sw);
    await p.evaluate('window.__same = 1; navigator.serviceWorker.getRegistration().then((r) => r.update())'); await until(p, `caches.keys().then((k) => k.includes('snake-000000000000'))`); await p.waitForTimeout(1000);
    await tap('.launch .btn.go'); await p.waitForSelector('.page').catch(() => bad('update', 'Play does nothing after an update')); if (!(await p.evaluate('window.__same'))) bad('update', 'the page restarted although the old files were kept'); await tap('button[aria-label="Back"]');
    await p.evaluate('caches.keys().then((k) => Promise.all(k.map((x) => caches.delete(x))))'); await tap('.tile:has-text("Skins")'); await p.waitForFunction('!window.__same && document.querySelector(".launch")').catch(() => bad('update', 'a missing screen leaves the button dead'));
    say('update: buttons answer with the old files kept, and with them gone'); await c.close(); w.stop(); rmSync(dir, { recursive: true, force: true });
  },
  /** the one-file build, from disk, without a server */
  async single() {
    const f = resolve('dist/snake-clash.html'); if (!existsSync(f)) { bad('single', 'dist/snake-clash.html is missing: run npm run build:single'); return; }
    const p = await open('single', '', DESK, 'file://' + f); await p.locator('.btn.go').dispatchEvent('click'); await p.waitForSelector('.hud', { state: 'visible' }); await p.mouse.move(900, 300); await p.waitForTimeout(6000); await shot(p, 'single'); const size = await p.textContent('.hud-size'); if (!size) bad('single', 'no size on screen'); if (await p.evaluate('typeof window.__game') !== 'undefined') bad('single', 'test hooks are in the release build'); say(`single: plays from file://, size ${size}`); await p.context().close();
  },
};
for (const [name, run] of Object.entries(PARTS)) { if (only.length && !only.includes(name)) continue; say(`${name} ...`); try { await run(); } catch (e) { bad(name, String(e).slice(0, 400)); } }
await b.close(); site.stop();
console.log(problems.length ? `\nPLAYTEST FAILED, ${problems.length} problems:\n- ${problems.join('\n- ')}` : `\nPLAYTEST PASSED in ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(problems.length ? 1 : 0);
