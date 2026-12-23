import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import type { Avatar } from '../save/store.ts';
import type { App } from './app.ts';
import { avatar, btn, full, skinOr, tierTag } from './parts.ts';
import { shortNumber } from './facts.ts';
/** Who took part in a round. Bots are always marked. */
export interface Person { id: number; name: string; bot: boolean; me: boolean; level: number; skin: string; best: number; crown: number; avatar: Avatar }
export const botTag = (): HTMLElement => h('span.bottag', null, icon('bot', 16), 'Bot');
export function inspectCard(app: App, p: Person, close: () => void): HTMLElement {
  const s = skinOr(p.skin), box = p.skin ? h('div.stage') : null; if (box) app.previews.stage(p.skin, box, 260, 190, {}, app.save.settings.reducedMotion); app.onLeave(() => app.previews.pause());
  return h('section.modal', { role: 'dialog', 'aria-label': p.name, onclick: (e: Event) => { if (e.target === e.currentTarget) close(); } }, h('div.card.inspect', null,
    h('header', null, avatar(p.avatar), h('div', null, h('h1', null, p.name), p.level ? h('small', null, `Level ${full(p.level)}`) : null, p.bot ? botTag() : p.me ? h('span.bottag.you', null, 'You') : null)), box,
    p.skin ? h('p.skinline', null, h('b', null, s.name), tierTag(s.tier)) : null,
    h('div.stats', null, h('div', null, h('b', null, shortNumber(p.best)), h('small', null, 'Best size')), h('div', null, h('b', null, `${full(p.crown)} s`), h('small', null, 'Longest as King'))),
    btn(app, 'Close', close, { tone: 'plain' })));
}
export function peopleRow(app: App, list: Person[], first = -1): HTMLElement {
  const sorted = [...list].sort((a, b) => Number(b.id === first) - Number(a.id === first) || Number(b.me) - Number(a.me) || b.best - a.best).slice(0, 14);
  return h('div.people', null, sorted.map((p) => h('button', { type: 'button', class: p.me ? 'me' : '', onclick: () => { app.sfx('tap'); app.showPerson(p); }, 'aria-label': `${p.name}${p.bot ? ', bot' : ''}` }, avatar(p.avatar), h('small', null, p.me ? 'You' : p.name), p.bot ? icon('bot', 16) : null)));
}
