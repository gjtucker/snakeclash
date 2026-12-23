import { PACKS, WIND_PER_LEVEL, SNAKE, type PackId } from '@snake/content';
import { appetiteFactor, packCost, scalesFactor } from '@snake/sim';
import { neededPower, playerPower } from './facts.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { buyPack } from '../game/progress.ts';
import type { App } from './app.ts';
import { btn, cost, full, meter, page, tabs } from './parts.ts';
const ICON: Record<PackId, string> = { appetite: 'apple', scales: 'scales', magnet: 'magnet', wind: 'wind' };
const value = (id: PackId, l: number): string => id === 'appetite' ? `+${Math.round((appetiteFactor(l) - 1) * 100)}%` : id === 'scales' ? `+${Math.round((scalesFactor(l) - 1) * 100)}%` : id === 'magnet' ? `${(1 + (SNAKE.magnetPerLevel * l) / SNAKE.pickup).toFixed(2)}x reach` : `${(1 - WIND_PER_LEVEL * l).toFixed(2)}% a second`;
let step = '1';
/** How many levels the chosen step buys, and what they cost. */
function plan(app: App, id: PackId): { n: number; coins: number } {
  const d = PACKS.find((x) => x.id === id)!, l = app.p.packs[id], want = Math.min(d.max - l, step === '1' ? 1 : step === '10' ? 10 : 999); let n = 0, coins = 0;
  while (n < want) { const c = packCost(id, l + n); if (step === 'max' && n > 0 && coins + c > app.p.coins) break; coins += c; n++; }
  return { n, coins };
}
export function packs(app: App): HTMLElement {
  const p = app.p, need = neededPower(p.picked), have = playerPower(p);
  const cards = PACKS.map((d) => {
    const l = p.packs[d.id], pl = plan(app, d.id), done = l >= d.max, can = !done && p.coins >= pl.coins;
    const b = btn(app, done ? 'Finished' : '', () => {
      const q = plan(app, d.id); if (l >= d.max) return; if (p.coins < q.coins) { app.sfx('deny'); app.toast('Not enough coins', 'coin', `${full(q.coins - p.coins)} more to go.`); return; }
      for (let i = 0; i < q.n; i++) buyPack(p, d.id); app.sfx('buy', { step: p.packs[d.id] }); app.changed(); app.refresh(); document.querySelector(`[data-pack=${d.id}]`)?.animate([{ transform: 'scale(1.03)' }, { transform: 'scale(1)' }], 200);
    }, { tone: 'gold', off: !can, label: done ? `${d.name} is finished` : `Buy ${pl.n} level${pl.n > 1 ? 's' : ''} of ${d.name} for ${pl.coins} coins` });
    if (!done) b.append(cost('coin', pl.coins));
    return h('article.pack', { 'data-pack': d.id }, h('i.badge', null, icon(ICON[d.id], 44)), h('div', null, h('b', null, d.name), h('small', null, d.line), h('p', null, h('span', null, value(d.id, l)), done ? null : h('span.arrow', null, icon('back', 14)), done ? null : h('strong', null, value(d.id, l + pl.n))), h('div.prog', null, meter(l / d.max), h('small', null, `${l} / ${d.max}`))), b);
  });
  return page(app, 'Upgrades', [
    h('div.power', null, h('div', null, h('small', null, 'Your growth'), h('b', null, `x${have.toFixed(2)}`)), h('div', null, h('small', null, `World ${full(p.picked)} asks for`), h('b', null, `x${need.toFixed(2)}`)), h('p', null, have >= need * 1.15 ? 'You are ahead. A higher world is within reach.' : have >= need * 0.85 ? 'A fair fight.' : 'Food feels small here. Appetite helps most.')),
    tabs([['1', '1 level'], ['10', '10 levels'], ['max', 'Most I can']], step, (id) => { step = id; app.sfx('tap'); app.refresh(); }), h('div.packs', null, cards), h('p.fine', null, 'Appetite and Thick Scales multiply each other. Upgrades last forever.'),
  ], { purse: ['coins'] });
}
