import { medalCards } from './results.ts';
import { ECONOMY } from '@snake/content';
import { coinsFor, wordName } from '@snake/sim';
import { NetClient, type NetError, type NetResult } from '../net/client.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { bestTier, spendCakes, stages, type Progress } from '../game/progress.ts';
import type { App } from './app.ts';
import { avatar, btn, countUp, fly, full, page, purse } from './parts.ts';
import { shortNumber } from './facts.ts';
import { botTag, type Person } from './people.ts';

const toAvatar = (a: number[]): Person['avatar'] => ({ head: a[0] ?? 0, back: a[1] ?? 0, frame: a[2] ?? 0, badge: a[3] ?? 0 });
const WHY: Record<NetError, [string, string]> = {
  offline: ['The arena is out of reach', 'No connection to the server right now. You can play the same mode with bots.'], full: ['Every seat is taken', 'Try again in a minute, or play with bots.'], version: ['This page is out of date', 'Reload it to play online.'],
  badcode: ['No room with that code', 'Check the five letters with your friend.'], idle: ['You were away', 'Your seat went to someone else.'], refused: ['The server said no', 'Try again in a moment.'],
};
export function online(app: App): HTMLElement {
  const code = h('input.num.codebox', { type: 'text', maxlength: 5, placeholder: 'CODE', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Room code' }), go = (f: (c: NetClient) => void): void => { const c = app.connect(); if (!c) { app.open((a) => sorry(a, 'offline')); return; } f(c); app.open(lobby); };
  const join = (): void => { const v = code.value.trim().toUpperCase(); if (v.length < 5) { app.sfx('deny'); app.toast('A code has five letters', 'people'); return; } go((c) => c.join(v)); }; code.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  return page(app, 'Crown Arena', [
    h('div.arenahero', null, icon('crown', 84), h('p', null, h('b', null, 'Three minutes. One crown.'), 'Whoever wears it longest wins. Everyone starts the same size, and upgrades stay at home.')),
    btn(app, 'Quick play', () => go((c) => c.quick()), { tone: 'go', size: 'big', sub: 'Join the next open round' }),
    h('h2', null, 'With friends'), h('div.friends', null, btn(app, 'Make a room', () => go((c) => c.create()), { icon: 'people' }), h('div', null, code, btn(app, 'Join', join, { tone: 'leaf' }))),
    h('h2', null, 'On your own'), btn(app, 'Play with bots', () => { void app.playArenaAlone(); }, { icon: 'bot', sub: 'Same rules, works offline' }),
    h('p.fine', null, `Others see you as ${wordName([app.save.nameA, app.save.nameB])}. The top three earn ${ECONOMY.winCoins} coins before multipliers.`),
  ], { purse: ['coins'] });
}
function sorry(app: App, e: NetError): HTMLElement { const [t, s] = WHY[e]; return h('section.modal', { role: 'alertdialog', 'aria-label': t }, h('div.card', null, icon('world', 64), h('h1', null, t), h('p', null, s), h('div.row', null, btn(app, 'Back', () => { app.hangUp(); while (app.depth > 2) app.back(); }), e === 'version' ? btn(app, 'Reload', () => location.reload(), { tone: 'go' }) : e === 'badcode' ? null : btn(app, 'Play with bots', () => { app.hangUp(); void app.playArenaAlone(); }, { tone: 'go' })))); }
/** Waiting room. Redraws itself whenever the connection has news. */
export function lobby(app: App): HTMLElement {
  const c = app.net!, body = h('div.lobby'), leave = (): void => { app.hangUp(); while (app.depth > 2) app.back(); }; let timer = 0, was = ''; const wait = h('p.wait');
  const paint = (): void => {
    // Buttons are only rebuilt when something changed, or a tap could land on one that is just being replaced.
    const key = c.state + (c.error ?? '') + (c.room ? JSON.stringify([c.room.code, c.room.open, c.room.state, c.room.isHost, c.room.ready, c.room.people]) : ''), same = key === was; was = key;
    if (same && !c.room) return;
    if (c.state === 'error') { body.replaceChildren(sorry(app, c.error ?? 'offline')); return; } const r = c.room;
    if (!r) { body.replaceChildren(h('p.wait', null, c.state === 'reconnecting' ? 'Reconnecting...' : 'Finding a room...')); return; }
    const secs = r.startsAt ? Math.max(0, Math.ceil((r.startsAt - performance.now()) / 1000)) : -1, here = r.people.filter((p) => p.here);
    wait.className = 'wait' + (secs >= 0 ? ' soon' : ''); wait.textContent = r.state === 'play' ? 'A round is running. You join in a moment.' : secs >= 0 ? `Starts in ${secs}` : r.isHost ? 'Start when everyone is here.' : 'Waiting for the host, or for everyone to be ready.';
    if (same) return;
    body.replaceChildren(r.open ? h('p.lead', null, 'An open room. Bots take the empty seats.') : h('div.roomcode', null, h('small', null, 'Tell your friends this code'), h('b', null, r.code), btn(app, 'Copy', () => { void navigator.clipboard?.writeText(r.code).then(() => app.toast('Code copied', 'check')); }, { size: 'small' })),
      wait,
      h('div.seats', null, here.map((p) => h('div', { class: (p.ready ? 'ready' : '') + (p.no === r.you ? ' me' : '') }, avatar(toAvatar(p.avatar)), h('b', null, wordName(p.name)), h('small', null, p.no === r.you ? 'You' : `Level ${full(p.level)}`), p.ready ? icon('check', 22) : null)), Array.from({ length: Math.max(0, Math.min(12, 4) - here.length) }, () => h('div.empty', null, icon('bot', 40), h('small', null, 'Bot')))),
      r.open ? h('i') : h('div.row', null, btn(app, r.ready ? 'Not ready' : 'Ready', () => c.ready(!r.ready), { tone: 'leaf' }), r.isHost ? btn(app, 'Start now', () => c.start(), { tone: 'go' }) : null));
  };
  c.onChange = paint; timer = window.setInterval(paint, 500); app.onLeave(() => { clearInterval(timer); if (c.onChange === paint) c.onChange = null; }); paint();
  return h('section.page', { role: 'dialog', 'aria-label': 'Waiting room' }, h('div.sheet', null, h('header', null, btn(app, '', leave, { icon: 'back', label: 'Leave the room' }), h('h1', null, 'Waiting room'), h('i')), h('div.scroll', null, body)));
}
export interface ArenaRow { name: string; bot: boolean; you: boolean; crown: number; best: number; skin: string; avatar: Person['avatar']; level: number; recordBest: number; recordCrown: number }
export interface ArenaEnd { rows: ArenaRow[]; place: number; coins: number; nextAt: number }
export function fromNet(r: NetResult): ArenaEnd { return { place: r.place, coins: r.coins, nextAt: r.nextAt, rows: r.ranking.map((x) => ({ name: x.bot ? wordName(x.name) : wordName(x.name), bot: x.bot, you: x.you, crown: x.crown, best: x.best, skin: x.skin, avatar: toAvatar(x.avatar), level: x.level, recordBest: Math.max(x.who.best, x.best), recordCrown: Math.max(x.who.crown, x.crown) })) }; }
/** Coins of an arena round after the usual multipliers. */
export function payArena(p: Progress, e: ArenaEnd, seconds: number, day: string): number {
  const base = e.coins, m = coinsFor({ win: true, seconds, minSeconds: 0, reached: 0, tierMult: bestTier(p).mult, monumentStages: stages(p), cakes: 0 }), pay = Math.round(base * m.tierMult * m.monumentMult), me = e.rows.find((r) => r.you)!, s = p.stats;
  p.coins += pay; s.arenaRounds++; if (e.place <= 3) s.arenaTop3++; s.seconds += seconds; s.crownTime += me.crown; s.bestCrown = Math.max(s.bestCrown, me.crown); s.bestSize = Math.max(s.bestSize, me.best);
  if (me.crown >= 1) { p.records.crown.push({ value: Math.round(me.crown), world: 1, day }); p.records.crown.sort((a, b) => b.value - a.value); p.records.crown.length = Math.min(10, p.records.crown.length); }
  return pay;
}
export function arenaResults(app: App, e: ArenaEnd, paid: number, alone: boolean): HTMLElement {
  const total = h('b.total', null, full(paid)), p = app.p, medal = ['#FFB627', '#CFD6DA', '#D08A4E'], next = h('small.nextround'); let used = false;
  if (!alone) { const t = window.setInterval(() => { const s = Math.max(0, Math.ceil((e.nextAt - performance.now()) / 1000)); next.textContent = s > 0 ? `Next round in this room in ${s}` : 'Starting...'; }, 250); app.onLeave(() => clearInterval(t)); }
  const cakes = h('div.row'), paint = (): void => { cakes.replaceChildren(...(used || p.cakes < 1 || paid < 1 ? [] : [1, 2, 3].filter((n) => n <= p.cakes).map((n) => btn(app, `${full(paid)} x ${n + 1} = ${full(paid * (n + 1))}`, () => { used = true; const all = spendCakes(p, paid, n); app.sfx('cakeSmash'); countUp(app, total, paid, all, 500); app.changed(); el.querySelector('.purse')?.replaceWith(purse(app, ['coins', 'cakes'])); paint(); }, { size: 'small', icon: 'cake' })))); };
  const el: HTMLElement = h('section.results', { class: e.place <= 3 ? 'won' : 'lost' }, h('div.paper', null, h('div.headrow', null, h('div', null, h('h1', null, e.place === 1 ? 'You win!' : e.place <= 3 ? `Place ${e.place}. On the podium!` : `Place ${e.place}`), h('p', null, e.place === 1 ? 'Nobody wore it longer.' : `${e.rows[0]!.name} held the crown for ${Math.round(e.rows[0]!.crown)} seconds.`)), purse(app, ['coins', 'cakes'])),
    h('div.scroll', null, h('ol.podium', null, e.rows.map((r, i) => h('li', { class: r.you ? 'me' : '' }, h('button', { type: 'button', onclick: () => { app.sfx('tap'); app.showPerson({ id: i, name: r.name, bot: r.bot, me: r.you, level: r.level, skin: r.skin, best: r.recordBest, crown: r.recordCrown, avatar: r.avatar }); } }, h('i', { style: { background: medal[i] ?? 'transparent' } }, String(i + 1)), avatar(r.avatar), h('span', null, h('b', null, r.you ? 'You' : r.name), r.bot ? botTag() : null), h('strong', null, `${Math.round(r.crown)} s`), h('small', null, shortNumber(r.best)))))), h('div.ticket', null, h('div.eq', null, icon('coin', 40), total)), cakes, h('div.rewards', null, medalCards(app.arenaMedals))),
    h('footer', null, next, h('div.row', null, btn(app, 'Map', () => { app.hangUp(); app.goHome(); }, { icon: 'home' }), alone ? btn(app, 'Play again', () => { void app.playArenaAlone(); }, { tone: 'go', size: 'big' }) : null))));
  paint(); if (paid) setTimeout(() => { const b = total.getBoundingClientRect(); fly(app, 'coin', { x: b.left, y: b.top }, el.querySelector('[data-purse=coins]'), paid); }, 400); return el;
}
