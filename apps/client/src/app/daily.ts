import { DAILY } from '@snake/content';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { bestTier, claimDaily, dailyReady } from '../game/progress.ts';
import type { App } from './app.ts';
import { btn, fly, page, purse } from './parts.ts';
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
  return page(app, 'Daily gifts', [purse(app, ['coins', 'gems', 'cakes', 'boosters']), h('p.lead.gap', null, 'Seven gifts, one a day. Miss a day and the track simply waits for you.'), h('div.days', null, days)], { foot: [claim], purse: [] });
}
