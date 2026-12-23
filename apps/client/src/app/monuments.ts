import { BIOMES, MONUMENT } from '@snake/content';
import { biomeArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { buyMonument, monumentPrice, stages } from '../game/progress.ts';
import type { App } from './app.ts';
import { art, btn, cost, full, page } from './parts.ts';
export const MONUMENT_NAMES = ['The Great Oak', 'The Sun Gate', 'The Aurora Bell', 'The Lantern Tree', 'The Shell Light', 'The Forge Fountain'];
export function monuments(app: App): HTMLElement {
  const p = app.p, bonus = Math.round(stages(p) * MONUMENT.coinBonus * 100);
  return page(app, 'Build the map', [
    h('div.power', null, h('div', null, h('small', null, 'Coins from every round'), h('b', null, `+${bonus}%`)), h('p', null, 'Each stage adds 3% for good and changes its corner of the map.')),
    h('div.monus', null, BIOMES.map((b, i) => {
      const at = p.monuments[i]!, c = monumentPrice(p, i), e = btn(app, c === null ? 'Finished' : at ? 'Next stage' : 'Start building', () => {
        if (c === null) return; if (!buyMonument(p, i)) { app.sfx('deny'); app.toast('Not enough gems', 'gem', `${full(c - p.gems)} more to go.`); return; }
        app.sfx('monument'); app.changed(); app.syncMap(); while (app.depth > 1) app.back(); app.refresh(); app.map.celebrate(i); app.toast(MONUMENT_NAMES[i]!, 'home', at === 2 ? 'Finished. It suits the place.' : `Stage ${at + 1} of 3 stands.`);
      }, { tone: 'gem', off: c !== null && p.gems < c }); if (c !== null) e.append(cost('gem', c));
      return h('article.monu', null, art('biome', biomeArt(b.id)), h('div', null, h('b', null, MONUMENT_NAMES[i]!), h('small', null, b.name), h('span.pips', { 'aria-label': `${at} of 3 stages` }, [0, 1, 2].map((k) => h('i', { class: k < at ? 'on' : '' }, k < at ? icon('check', 14) : null)))), c === null ? h('span.done', null, icon('check', 26)) : e);
    }))], { purse: ['gems'] });
}
