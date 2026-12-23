import { BOOSTERS, BOOSTER_PACKS, ECONOMY } from '@snake/content';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { buyBoosters } from '../game/progress.ts';
import type { App } from './app.ts';
import { BOOSTER_ICON } from './loadout.ts';
import { btn, cost, fly, full, page, purse } from './parts.ts';
export function boosters(app: App): HTMLElement {
  const p = app.p;
  const packs = BOOSTER_PACKS.map((b, i) => h('div.bundle', null, h('div.pile', null, Array.from({ length: Math.min(4, 1 + Math.floor(b.count / 4)) }, () => icon('booster', 46))), h('b', null, `${b.count} booster${b.count > 1 ? 's' : ''}`), h('small', null, b.cakes ? `plus ${b.cakes} Multiplier Cakes` : b.count > 1 ? `${b.gems / b.count} gems each` : 'Try one'),
    (() => { const e = btn(app, '', () => { const at = e.getBoundingClientRect(); if (!buyBoosters(p, i)) { app.sfx('deny'); app.toast('Not enough gems', 'gem', `You need ${full(b.gems - p.gems)} more. Bosses drop them.`); return; } app.sfx('buy'); app.changed(); app.refresh(); fly(app, 'booster', { x: at.left + at.width / 2, y: at.top }, document.querySelector('[data-purse=boosters]'), b.count); }, { tone: 'gem', off: p.gems < b.gems, label: `Buy ${b.count} for ${b.gems} gems` }); e.append(cost('gem', b.gems)); return e; })()));
  return page(app, 'Boosters', [purse(app, ['gems', 'boosters', 'cakes']), h('p.lead.gap', null, 'Pick up to three before a round. Each one is used up.'), h('div.bundles', null, packs), h('h2', null, 'What they do'), h('div.what', null, BOOSTERS.map((b) => h('div', null, icon(BOOSTER_ICON[b.id], 34), h('span', null, h('b', null, b.name), h('small', null, b.line))))),
    h('h2', null, 'Multiplier Cakes'), h('p.note', null, icon('cake', 34), h('span', null, `You hold ${p.cakes} of ${ECONOMY.cakeMax}. After a round, up to three cakes multiply its coins by 2, 3 or 4. Win them by eating the right riddle answer.`))], { purse: [] });
}
