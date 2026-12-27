import { BIOMES, BOOSTER, BOOSTERS, DIFFICULTY, type BoosterId } from '@snake/content';
import { bossOf, bossSize, biomeIndex, modifierOf, shortNumber } from './facts.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import type { App } from './app.ts';
import { btn, full, page, skinOr } from './parts.ts';

export const BOOSTER_ICON: Record<BoosterId, string> = { head: 'egg', shield: 'shield', frenzy: 'flame', lure: 'lure' };
const chosen = new Set<BoosterId>();
export function loadout(app: App): HTMLElement {
  const p = app.p, w = p.picked, b = BIOMES[biomeIndex(w)]!, boss = bossOf(w), mod = modifierOf(w), skin = skinOr(p.skin);
  for (const id of [...chosen]) if (chosen.size > p.boosters) chosen.delete(id);
  const box = h('div.stage');
  app.previews.stage(p.skin, box, 220, 170, app.dress(), app.save.settings.reducedMotion); app.onLeave(() => app.previews.pause());
  const go = btn(app, 'Go!', () => { const list = [...chosen]; chosen.clear(); app.play({ boosters: list }); }, { tone: 'go', size: 'big' });
  const left = h('span.left'); const paint = (): void => { left.textContent = `${p.boosters - chosen.size} left`; };
  const slots = BOOSTERS.map((d) => {
    const e = h('button.booster', { type: 'button', 'aria-pressed': String(chosen.has(d.id)) }, icon(BOOSTER_ICON[d.id], 38), h('span', null, h('b', null, d.name), h('small', null, d.line)), h('i.tick', null, icon('check', 22)));
    e.addEventListener('click', () => {
      if (chosen.has(d.id)) { chosen.delete(d.id); app.sfx('back'); } else if (chosen.size >= BOOSTER.slots) { app.sfx('deny'); app.toast('Three boosters at most', 'booster'); return; } else if (chosen.size >= p.boosters) { app.sfx('deny'); app.toast('No boosters left', 'booster', 'Get some with gems or from daily rewards.'); return; } else { chosen.add(d.id); app.sfx('equip'); }
      e.setAttribute('aria-pressed', String(chosen.has(d.id))); paint();
    });
    return e;
  }); paint();
  const now = DIFFICULTY[app.save.settings.difficulty], level = h('div.set.wide', null, h('span', null, 'Difficulty', h('small', null, now.line + '.')), h('div.seg', { role: 'group', 'aria-label': 'Difficulty' }, Object.values(DIFFICULTY).map((d) => h('button', { type: 'button', 'aria-pressed': String(d === now), onclick: () => { app.save.settings.difficulty = d.id; app.sfx('tap'); app.store.save(); app.refresh(); } }, d.name))));
  return page(app, `World ${full(w)}`, [
    h('div.versus', null, h('div.side', null, box, h('b', null, skin.name), btn(app, 'Change skin', () => { void import('./shop.ts').then((m) => app.open(m.shop)); }, { size: 'small' })), h('i.vs', null, 'vs'),
      h('div.side.them', null, h('div.stage', null, app.previews.still('boss-' + boss.id, 190)), h('b', null, boss.name), h('small', null, `Size ${shortNumber(bossSize(w))}`))),
    h('p.note', null, icon('star', 20), h('span', null, h('b', null, b.name + '. '), b.feature + '.')), mod !== 'none' ? h('p.note', null, icon('flame', 20), h('span', null, h('b', null, app.modName(mod) + ' boss. '), app.modLine(mod) + '.')) : null,
    level,
    h('h2', null, 'Boosters', p.boosters === 0 ? btn(app, 'Get boosters', () => { void import('./boosters.ts').then((m) => app.open(m.boosters)); }, { icon: 'booster', size: 'small' }) : left), h('div.boosters', null, slots),
  ], { foot: [go], purse: ['boosters'], cls: 'loadout' });
}
