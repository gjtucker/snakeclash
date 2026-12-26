import { BRUSH_GIFTS, DAILY, PACKS } from '@snake/content';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { bestTier, claimDaily, dailyReady } from '../game/progress.ts';
import { BRUSH_KEY, brushWaiting, openBrushGift, readBrush } from '../game/brush.ts';
import type { App } from './app.ts';
import { btn, fly, page, purse } from './parts.ts';
/** Only there on a device where BrushQuest hands out gifts. */
function brushing(app: App): HTMLElement | null {
  const p = app.p; if (!readBrush(p)) return null;
  const n = brushWaiting(p), next = p.brush.opened % BRUSH_GIFTS.length, m = bestTier(p).mult;
  const onStore = (e: StorageEvent): void => { if (e.key === BRUSH_KEY) app.refresh(); }; addEventListener('storage', onStore); app.onLeave(() => removeEventListener('storage', onStore));
  const open = btn(app, n > 0 ? 'Open a brushing gift' : 'All opened', () => {
    const at = open.getBoundingClientRect(), g = openBrushGift(p); if (!g) { app.sfx('deny'); return; }
    app.sfx('unlock'); app.changed(); app.refresh(); const c = { x: at.left + at.width / 2, y: at.top };
    if (g.pack) app.toast(`${PACKS.find((x) => x.id === g.pack)!.name} went up a level`, 'pack', 'Free, from your brushing.');
    for (const [ic, k, v] of [['coin', 'coins', g.coins], ['gem', 'gems', g.gems], ['cake', 'cakes', g.cakes], ['booster', 'boosters', g.boosters]] as const) if (v) fly(app, ic, c, document.querySelector(`[data-purse=${k}]`), v);
  }, { tone: 'go', off: n < 1 });
  const row = BRUSH_GIFTS.map((g, i) => {
    const items = ([['coin', g.coins * m], ['cake', g.cakes], ['booster', g.boosters], ['gem', g.gems]] as const).filter(([, v]) => v > 0).map(([ic, v]) => h('span', null, icon(ic, 34), h('b', null, String(v))));
    return h('div.day', { class: i === next ? (n > 0 ? 'on' : 'next') : '' }, h('div', null, g.level ? h('span', null, icon('pack', 34), h('small', null, 'Free upgrade')) : items));
  });
  return h('div.brushing', null, h('h2', null, icon('brush', 30), 'Brushing gifts', n > 0 ? h('b', null, `${n} waiting`) : null), h('p.fine', null, 'Finish a brushing in BrushQuest to get the next one, up to two a day. Gifts wait here for as long as you like.'), h('div.days', null, row), open);
}
export function daily(app: App): HTMLElement {
  const p = app.p, ready = dailyReady(p, app.today), m = bestTier(p).mult, now = p.daily.next;
  const days = DAILY.map((d, i) => {
    const got = i < now || (now === 0 && !ready && p.daily.last !== ''), on = i === now && ready, items: [string, string][] = [];
    if (d.coins) items.push(['coin', String(d.coins * m)]); if (d.gems) items.push(['gem', String(d.gems)]); if (d.cakes) items.push(['cake', String(d.cakes)]); if (d.boosters) items.push(['booster', String(d.boosters)]);
    return h('div.day', { class: got ? 'got' : on ? 'on' : i === now ? 'next' : '' }, h('small', null, `Day ${i + 1}`), h('div', null, items.map(([ic, n]) => h('span', null, icon(ic, items.length > 1 ? 34 : 44), h('b', null, n)))), got ? h('i.stamp', null, icon('check', 30)) : null);
  });
  const claim = btn(app, ready ? 'Open today\'s gift' : 'Come back tomorrow', () => {
    const at = claim.getBoundingClientRect(), r = claimDaily(p, app.today); if (!r) { app.sfx('deny'); return; }
    app.sfx('unlock'); app.changed(); app.refresh(); const c = { x: at.left + at.width / 2, y: at.top }; const list: [string, string, number][] = [['coin', 'coins', r.coins], ['gem', 'gems', r.gems], ['cake', 'cakes', r.cakes], ['booster', 'boosters', r.boosters]];
    for (const [ic, k, n] of list) if (n) fly(app, ic, c, document.querySelector(`[data-purse=${k}]`), n);
  }, { tone: 'go', size: 'big', off: !ready });
  return page(app, 'Daily gifts', [purse(app, ['coins', 'gems', 'cakes', 'boosters']), brushing(app), h('p.lead.gap', null, 'Seven gifts, one a day. Miss a day and the track simply waits for you.'), h('div.days', null, days)], { foot: [claim], purse: [] });
}
