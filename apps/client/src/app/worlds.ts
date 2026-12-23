import { BIOMES, WORLD } from '@snake/content';
import { biomeIndex, bossOf, bossSize, modifierOf, neededPower, playerPower, shortNumber } from './facts.ts';
import { biomeArt, bossArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import type { App } from './app.ts';
import { art, btn, full, page } from './parts.ts';
export function worlds(app: App): HTMLElement {
  const p = app.p, top = p.world, clampW = (n: number): number => Math.max(1, Math.min(top, Math.round(n) || 1)); let at = p.picked;
  const card = h('div.worldcard'), field = h('input.num', { type: 'text', inputmode: 'numeric', 'aria-label': 'World number', maxlength: 13 }), slide = h('input', { type: 'range', min: '0', max: '1000', 'aria-label': 'World' });
  // The slider is logarithmic: a billion worlds have to fit under one thumb.
  const toW = (v: number): number => clampW(Math.pow(top, v / 1000)), toV = (n: number): number => (top <= 1 ? 1000 : (1000 * Math.log(n)) / Math.log(top));
  const paint = (): void => {
    const b = BIOMES[biomeIndex(at)]!, boss = bossOf(at), mod = modifierOf(at), k = playerPower(p) / neededPower(at);
    card.replaceChildren(art('biome', biomeArt(b.id)), h('div', null, h('h2', null, `World ${full(at)}`), h('p', null, b.name), h('small', null, b.feature)), h('div.foe', null, art('boss', bossArt(boss.id)), h('b', null, boss.name), h('small', null, `Size ${shortNumber(bossSize(at))}${mod === 'none' ? '' : ` · ${app.modName(mod)}`}`)),
      h('span.odds', { class: k > 1.3 ? 'easy' : k > 0.85 ? 'fair' : 'hard' }, k > 1.3 ? 'You outgrow this one' : k > 0.85 ? 'A fair fight' : 'Tough for your growth'));
    if (document.activeElement !== field) field.value = full(at); if (document.activeElement !== slide) slide.value = String(toV(at));
  };
  const jump = (n: number): void => { at = clampW(n); field.blur(); paint(); };
  slide.addEventListener('input', () => { at = toW(Number(slide.value)); field.value = full(at); paint(); }); field.addEventListener('focus', () => field.select()); field.addEventListener('input', () => { at = clampW(Number(field.value.replace(/\D/g, ''))); paint(); }); field.addEventListener('blur', () => { field.value = full(at); });
  paint();
  return page(app, 'Choose a world', [card, h('div.pick', null, btn(app, '-10', () => jump(at - 10)), btn(app, '-1', () => jump(at - 1)), field, btn(app, '+1', () => jump(at + 1)), btn(app, '+10', () => jump(at + 10))), top > 2 ? slide : null,
    h('div.row', null, btn(app, 'First', () => jump(1), { size: 'small' }), btn(app, `Highest: ${shortNumber(top)}`, () => jump(top), { size: 'small' })),
    h('p.fine', null, top >= WORLD.cap ? 'You reached the last world.' : 'Beat a boss to open the next world. Arrive bigger than the boss and you warp ahead.')], { foot: [btn(app, 'Play here', () => { p.picked = at; app.changed(); app.syncMap(); app.back(); void import('./loadout.ts').then((m) => app.open(m.loadout)); }, { tone: 'go', size: 'big' })], purse: [], cls: 'worlds' });
}
