import { ACHIEVEMENTS, BOSSES } from '@snake/content';
import { WORD_NAMES, shortNumber } from '@snake/sim';
import { AVATAR_PARTS, avatarArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { playerLevel, type PlayerStats } from '../game/progress.ts';
import type { App } from './app.ts';
import { avatar, btn, full, meter, page, skinOr, tierTag } from './parts.ts';
const clock = (s: number): string => (s >= 3600 ? `${(s / 3600).toFixed(1)} h` : s >= 60 ? `${Math.floor(s / 60)} min` : `${Math.round(s)} s`);
export function profile(app: App): HTMLElement {
  const p = app.p, s = p.stats, fav = skinOr(p.favorites[0] ?? p.skin), n = p.achievements.length;
  const cells: [string, string][] = [[full(p.world), 'Highest world'], [shortNumber(s.bestSize), 'Best size'], [full(s.wins), 'Bosses beaten'], [clock(s.crownTime), 'Time as King'], [full(s.rounds), 'Rounds'], [full(s.kills), 'Devoured'], [full(s.coils), 'Coils'], [full(s.riddles), 'Riddles solved']];
  return page(app, 'Profile', [
    h('div.whoami', null, avatar(app.save.avatar, 'huge'), h('div', null, h('h2', null, app.name), h('small', null, `Level ${playerLevel(p)} · ${n} of ${ACHIEVEMENTS.length} achievements`), h('div.row', null, btn(app, 'Edit', () => app.open(edit), { icon: 'edit', size: 'small' }), btn(app, 'Achievements', () => app.open(achievements), { icon: 'medal', size: 'small' })))),
    h('div.stats.many', null, cells.map(([v, t]) => h('div', null, h('b', null, v), h('small', null, t)))),
    h('h2', null, 'Favorite skin'), h('button.favskin', { type: 'button', onclick: () => { app.sfx('tap'); void import('./shop.ts').then((m) => app.open((a) => m.detail(a, fav.id))); } }, app.previews.still(fav.id, 120), h('span', null, h('b', null, fav.name), tierTag(fav.tier))),
    h('h2', null, 'Bosses met'), h('div.bosses', null, BOSSES.map((b, i) => h('span', { class: p.bossMask & (1 << i) ? '' : 'unmet' }, h('b', null, p.bossMask & (1 << i) ? b.name : '???'), h('small', null, p.bossMask & (1 << i) ? 'Beaten' : 'Not beaten yet')))),
  ], { purse: [] });
}
export function edit(app: App): HTMLElement {
  const d = app.save, big = h('i.art.avatar.huge'), draw = (): void => { big.innerHTML = avatarArt(d.avatar); }; draw();
  const row = (k: keyof typeof AVATAR_PARTS, t: string): HTMLElement => h('div.partrow', null, h('small', null, t), h('div', null, AVATAR_PARTS[k].map((name, i) => { const e = h('button', { type: 'button', 'aria-label': `${t}: ${name}`, 'aria-pressed': String(d.avatar[k] === i), html: avatarArt({ ...d.avatar, [k]: i }) }); e.addEventListener('click', () => { d.avatar[k] = i; app.sfx('equip'); app.changed(); app.refresh(); }); return e; })));
  const own = h('input.text', { type: 'text', maxlength: 14, value: d.customName, placeholder: 'Your name', 'aria-label': 'Name on this device', autocomplete: 'off' }); own.addEventListener('change', () => { d.customName = own.value.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 14); app.changed(); app.refresh(); });
  const words = (k: 'nameA' | 'nameB', list: readonly string[], t: string): HTMLElement => h('label.select', null, h('small', null, t), h('select', { onchange: (e: Event) => { d[k] = Number((e.target as HTMLSelectElement).value); app.changed(); app.refresh(); } }, list.map((w, i) => h('option', { value: String(i), selected: d[k] % list.length === i }, w))));
  return page(app, 'Your look', [h('div.whoami', null, big, h('div', null, h('h2', null, app.name))), row('head', 'Snake'), row('back', 'Background'), row('frame', 'Frame'), row('badge', 'Badge'),
    h('h2', null, 'Name for everyone'), h('div.filters.names', null, words('nameA', WORD_NAMES.first, 'First word'), words('nameB', WORD_NAMES.second, 'Second word'), btn(app, 'Surprise me', () => { d.nameA = Math.floor(Math.random() * WORD_NAMES.first.length); d.nameB = Math.floor(Math.random() * WORD_NAMES.second.length); app.changed(); app.refresh(); }, { size: 'small' })), h('p.fine', null, 'This is the name others see online.'),
    h('h2', null, 'Name on this device'), own, h('p.fine', null, 'Optional. Only you see it. It never leaves this device.')], { purse: [] });
}
export function achievements(app: App): HTMLElement {
  const p = app.p, group = (g: string, t: string): HTMLElement[] => [h('h2', null, t), h('div.achs', null, ACHIEVEMENTS.filter((a) => a.group === g).sort((a, b) => Number(p.achievements.includes(b.id)) - Number(p.achievements.includes(a.id))).map((a) => { const got = p.achievements.includes(a.id), v = Math.min(a.goal, p.stats[a.stat as keyof PlayerStats] ?? 0); return h('div.ach', { class: got ? 'got' : '' }, icon(got ? 'medal' : 'lock', 34), h('span', null, h('b', null, a.name), h('small', null, a.line), got || a.goal === 1 ? null : h('div.prog', null, meter(v / a.goal), h('small', null, `${shortNumber(v)} / ${shortNumber(a.goal)}`)))); }))];
  return page(app, 'Achievements', [h('p.lead', null, `${p.achievements.length} of ${ACHIEVEMENTS.length} earned. Some unlock trails and blades.`), ...group('skill', 'Skill'), ...group('explore', 'Exploring'), ...group('silly', 'Silly')], { purse: [] });
}
