import { BIOMES, GAME_TITLE, WORLD } from '@snake/content';
import { biomeIndex, bossOf, bossSize, modifierOf, playerPower, shortNumber } from './facts.ts';
import { biomeArt, bossArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { affordablePack, dailyReady, playerLevel } from '../game/progress.ts';
import type { App, Screen } from './app.ts';
import { BRUSH_URL, brushWaiting, readBrush } from '../game/brush.ts';
import { art, avatar, btn, full, purse } from './parts.ts';

const lazy = (app: App, load: () => Promise<Screen>) => (): void => { // On a slow line people tap twice: only the first one counts.
  void load().then((s) => { if (app.mode === 'home' && app.depth === 1) app.open(s); }, () => { /* App says so */ }); };
export const logo = (): HTMLElement => h('h1.logo', { 'aria-label': GAME_TITLE }, GAME_TITLE.split(' ').map((w, i) => h('span', { class: `w${i}` }, [...w].map((c, j) => h('i', { style: { '--n': String(j) } as unknown as CSSStyleDeclaration }, c)))));

/** The very first screen: a name and one button. */
export function title(app: App): HTMLElement {
  return h('section.title', null, logo(), h('div.play', null, btn(app, 'Play', () => { app.audio.unlock(); app.play(); }, { tone: 'go', size: 'big' }), h('p', null, 'Eat, grow, take the crown.')));
}
export function home(app: App): HTMLElement {
  const p = app.p, w = p.picked, b = BIOMES[biomeIndex(w)]!, boss = bossOf(w), mod = modifierOf(w);
  const open = { shop: lazy(app, () => import('./shop.ts').then((m) => m.shop)), packs: lazy(app, () => import('./packs.ts').then((m) => m.packs)), daily: lazy(app, () => import('./daily.ts').then((m) => m.daily)), online: lazy(app, () => import('./online.ts').then((m) => m.online)), boards: lazy(app, () => import('./boards.ts').then((m) => m.boards)), settings: lazy(app, () => import('./settings.ts').then((m) => m.settings)), profile: lazy(app, () => import('./profile.ts').then((m) => m.profile)), worlds: lazy(app, () => import('./worlds.ts').then((m) => m.worlds)), loadout: lazy(app, () => import('./loadout.ts').then((m) => m.loadout)), build: lazy(app, () => import('./monuments.ts').then((m) => m.monuments)), boosters: lazy(app, () => import('./boosters.ts').then((m) => m.boosters)) };
  const tile = (t: string, ic: string, go: () => void, dot = false, note = ''): HTMLElement => { const e = btn(app, t, go, { icon: ic, dot }); e.classList.add('tile'); if (dot && note) e.setAttribute('aria-label', `${t}, ${note}`); return e; };
  const ready = playerPower(p) / Math.max(1, app.need(w));
  return h('section.home', null,
    h('div.top', null, h('button.whois', { type: 'button', onclick: () => { app.sfx('tap'); open.profile(); }, 'aria-label': 'Your profile' }, avatar(app.save.avatar), h('span', null, h('b', null, app.name), h('small', null, `Level ${playerLevel(p)}`))),
      h('div.purses', { role: 'button', tabindex: 0, 'aria-label': 'Boosters and cakes', onclick: () => { app.sfx('tap'); open.boosters(); } }, purse(app, ['coins', 'gems', 'cakes', 'boosters'])),
      h('div.corner', null, readBrush(p) ? btn(app, '', () => { app.store.save(); location.href = BRUSH_URL; }, { icon: 'brush', label: 'Go to BrushQuest' }) : null, btn(app, '', open.boards, { icon: 'trophy', label: 'Leaderboards' }), btn(app, '', open.settings, { icon: 'gear', label: 'Settings' }))),
    h('div.bottom', null,
      h('nav.tiles', null, tile('Skins', 'shirt', open.shop), tile('Upgrades', 'pack', open.packs, affordablePack(p) !== null, 'you can buy one'), tile('Build', 'home', open.build), tile('Daily', 'calendar', open.daily, dailyReady(p, app.today) || brushWaiting(p) > 0, 'a gift is waiting')),
      h('div.launch', null,
        h('button.world', { type: 'button', onclick: () => { app.sfx('tap'); open.worlds(); }, 'aria-label': `World ${full(w)}, choose another` }, art('biome', biomeArt(b.id)), h('span', null, h('b', { class: w > 99999 ? 'long' : '' }, `World ${full(w)}`), h('small', null, b.name)), h('em', null, art('boss', bossArt(boss.id)), h('span', null, h('b', null, shortNumber(bossSize(w))), h('small', null, mod === 'none' ? boss.name : `${app.modName(mod)}`)))),
        btn(app, 'Play', open.loadout, { tone: 'go', size: 'big' }),
        btn(app, 'Crown Arena', open.online, { icon: 'crown', tone: 'gold', sub: 'Up to 12 people online' })),
      p.grit > 0 ? h('div.grit', null, icon('flame', 22), h('span', null, h('b', null, `Grit +${Math.round(p.grit * 5)}%`), ' growth next round')) : ready < 0.75 && w > 3 ? h('div.grit.tip', null, icon('pack', 22), h('span', null, 'This boss outgrew you. Upgrades or an easier world will help.')) : w >= WORLD.cap ? h('div.grit', null, icon('star', 22), h('span', null, 'The last world. Replay it as often as you like.')) : null));
}
