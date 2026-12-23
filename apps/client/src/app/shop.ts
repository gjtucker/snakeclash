import { BLADES, CROWNS, DEVOURS, ENTRANCES, PATTERN_NAMES, POSES, SILHOUETTE_NAMES, SKINS, TIERS, TRAILS, VIP, VIP_PALETTES, VIP_PATTERN_NAMES, vipId, vipNumber, vipPrice, type SkinDef, type UnlockRule } from '@snake/content';
import { css, h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { bestTier, buySkin, unlockText, unlocked } from '../game/progress.ts';
import type { App } from './app.ts';
import { confirm } from './settings.ts';
import { btn, cost, full, page, skinOr, tabs, tierOf, tierTag } from './parts.ts';

let tab = 'all';
const f = { shape: -1, pattern: -1, color: -1, order: 'mix' as 'mix' | 'up' | 'down', at: 0, faves: false };
const PER = 24;
function tile(app: App, s: SkinDef): HTMLElement {
  const own = app.p.skins.includes(s.id), on = app.p.skin === s.id;
  return h('button.skin', { type: 'button', class: `${s.tier}${on ? ' on' : ''}${own ? ' own' : ''}`, onclick: () => { app.sfx('tap'); app.open((a) => detail(a, s.id)); }, 'aria-label': `${s.name}, ${own ? 'owned' : s.price + ' gems'}` }, app.previews.still(s.id), h('b', null, s.name), on ? h('span.state', null, icon('check', 18), 'Wearing') : own ? h('span.state', null, 'Yours') : cost('gem', s.price), app.p.favorites.includes(s.id) ? h('i.fav', null, icon('heart', 20)) : null);
}
export function detail(app: App, id: string): HTMLElement {
  const s = skinOr(id), p = app.p, own = p.skins.includes(id), t = tierOf(s), better = t.mult > bestTier(p).mult, named = (list: readonly { id: string; name: string }[], x?: string): string | undefined => list.find((e) => e.id === x)?.name;
  const box = h('div.stage'), w = Math.min(420, innerWidth - 60); app.previews.stage(id, box, w, Math.round(w * 0.66), {}, app.save.settings.reducedMotion); app.onLeave(() => app.previews.pause());
  const extras = ([['Trail', named(TRAILS, s.trail)], ['Blade', named(BLADES, s.blade)], ['Devour effect', named(DEVOURS, s.devour)], ['Entrance', named(ENTRANCES, s.entrance)], ['Victory pose', named(POSES, s.pose)], ['Crown', named(CROWNS, s.crown)]] as const).filter((x) => x[1]);
  const fav = btn(app, '', () => { const i = p.favorites.indexOf(id); if (i >= 0) p.favorites.splice(i, 1); else p.favorites.unshift(id); app.sfx('equip'); app.changed(); app.refresh(); }, { icon: p.favorites.includes(id) ? 'heart' : 'heartOff', label: p.favorites.includes(id) ? 'Remove from favorites' : 'Add to favorites' });
  const wear = (): void => { p.skin = id; p.stats.outfits++; app.sfx('equip'); app.changed(); app.syncMap(); app.refresh(); };
  const buy = (): void => { if (!buySkin(p, s)) { app.sfx('deny'); app.toast('Not enough gems', 'gem', `${full(s.price - p.gems)} more to go. Bosses drop them.`); return; } app.sfx('unlock'); app.toast(s.name, 'shirt', better ? `Coins from every round are now x${t.mult}.` : 'It is yours.'); wear(); };
  const main = own ? btn(app, p.skin === id ? 'Wearing it' : 'Wear it', () => { if (p.skin !== id) wear(); }, { tone: 'leaf', size: 'big', off: p.skin === id })
    : btn(app, 'Buy', () => { if (p.gems >= s.price && s.price >= 40) app.open((a) => confirm(a, `Buy ${s.name}?`, `It costs ${full(s.price)} of your ${full(p.gems)} gems.`, 'Buy it', () => { a.back(); buy(); })); else buy(); }, { tone: 'gem', size: 'big', off: p.gems < s.price });
  if (!own) main.append(cost('gem', s.price));
  return page(app, s.name, [box, h('div.about', null, h('p', null, tierTag(s.tier), h('span', null, s.line)), h('ul.parts', null, h('li', null, h('small', null, 'Head'), h('b', null, SILHOUETTE_NAMES[s.silhouette] ?? '')), h('li', null, h('small', null, 'Pattern'), h('b', null, PATTERN_NAMES[s.pattern] ?? '')), h('li', null, h('small', null, 'Colors'), h('b', null, s.palette.name)), extras.map(([k, v]) => h('li', null, h('small', null, k), h('b', null, v!)))),
    h('p.fine', null, own ? `${t.name} tier. Your best tier pays x${bestTier(p).mult} coins, whatever you wear.` : better ? `Owning it raises your coins from x${bestTier(p).mult} to x${t.mult}, whatever you wear.` : `Coins stay at x${bestTier(p).mult}. You already own this tier or better.`, ' Skins never change size or speed.'))], { purse: ['gems'], foot: [fav, main], cls: 'detail' });
}
/** Every VIP number that passes the filters, cheapest or dearest first; numbers and prices rise together. */
function vipList(): number[] {
  const out: number[] = [], near = (a: number, b: number): boolean => { const hue = (c: number): [number, number] => { const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, bl = (c & 255) / 255, mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn; return [d === 0 ? 0 : (mx === r ? ((g - bl) / d + 6) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4) * 60, mx === 0 ? 0 : d / mx]; }; const [h1, s1] = hue(a), [h2, s2] = hue(b); if (s2 < 0.2) return s1 < 0.25; const d = Math.abs(h1 - h2); return s1 >= 0.25 && Math.min(d, 360 - d) < 26; };
  const pals = f.color < 0 ? null : new Set(VIP_PALETTES.map((x, i) => (near(x.a, SWATCHES[f.color]![1]) ? i : -1)));
  for (let q = 0; q < VIP.patterns; q++) { if (f.pattern >= 0 && q !== f.pattern) continue; for (let c = 0; c < VIP.palettes; c++) { if (pals && !pals.has(c)) continue; for (let s = 0; s < VIP.silhouettes; s++) if (f.shape < 0 || f.shape === s) out.push(vipNumber(s, q, c)); } }
  out.sort((a, b) => a - b); if (f.order === 'down') out.reverse();
  if (f.order !== 'mix' || out.length < 3) return out;
  // Mixed: walk through the list in big even steps, so every page shows different heads, patterns and colors.
  const n = out.length; let step = Math.round(n * 0.381966) | 1; const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a); while (gcd(step, n) !== 1) step++;
  return out.map((_, i) => out[(i * step) % n]!);
}
const SWATCHES: [string, number][] = [['Red', 0xe03a2c], ['Orange', 0xf28a2a], ['Yellow', 0xf5c93a], ['Green', 0x4faa55], ['Teal', 0x2ab3a6], ['Blue', 0x3a7bd5], ['Violet', 0x8a5ac8], ['Pink', 0xf070a8], ['Gray', 0x9a9a9a]];
const select = (label: string, list: readonly string[], v: number, go: (n: number) => void): HTMLElement => h('label.select', null, h('small', null, label), h('select', { onchange: (e: Event) => go(Number((e.target as HTMLSelectElement).value)) }, h('option', { value: '-1', selected: v < 0 }, 'Any'), list.map((n, i) => h('option', { value: String(i), selected: v === i }, n))));
function vip(app: App): HTMLElement[] {
  const list = vipList(), pages = Math.max(1, Math.ceil(list.length / PER)); f.at = Math.min(f.at, pages - 1); const go = (): void => { f.at = 0; app.refresh(); };
  const num = h('input.num', { type: 'text', inputmode: 'numeric', maxlength: 6, placeholder: 'No. 0 to 19,999', 'aria-label': 'Skin number' }), find = (): void => { const n = Number(num.value.replace(/\D/g, '')); if (num.value.trim() === '' || !(n >= 0 && n < VIP.count)) { app.sfx('deny'); app.toast('Numbers run from 0 to 19,999', 'search'); return; } app.open((a) => detail(a, vipId(n))); };
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') find(); });
  const lo = list.reduce((a, b) => Math.min(a, b), Infinity), hi = list.reduce((a, b) => Math.max(a, b), 0), range = list.length ? `${vipPrice(lo)} to ${vipPrice(hi)} gems` : '', turn = (d: number): void => { f.at = (f.at + d + pages) % pages; app.refresh(); };
  return [h('p.lead', null, `${full(VIP.count)} numbered skins. What you see is exactly what you get.`),
    h('div.filters', null, select('Head', SILHOUETTE_NAMES.slice(0, VIP.silhouettes), f.shape, (n) => { f.shape = n; go(); }), select('Pattern', VIP_PATTERN_NAMES, f.pattern, (n) => { f.pattern = n; go(); }), select('Order', ['Low price', 'High price'], f.order === 'mix' ? -1 : f.order === 'down' ? 1 : 0, (n) => { f.order = n < 0 ? 'mix' : n === 1 ? 'down' : 'up'; go(); })),
    h('div.swatches', { role: 'group', 'aria-label': 'Main color' }, h('button', { type: 'button', class: f.color < 0 ? 'on' : '', onclick: () => { f.color = -1; app.sfx('tap'); go(); } }, 'All'), SWATCHES.map(([n, c], i) => h('button', { type: 'button', class: f.color === i ? 'on' : '', title: n, 'aria-label': n, style: { background: css(c) }, onclick: () => { f.color = i; app.sfx('tap'); go(); } }))),
    h('div.finder', null, num, btn(app, '', find, { icon: 'search', label: 'Find by number' }), h('span', null, h('b', null, full(list.length)), h('small', null, range))),
    h('div.grid', null, list.slice(f.at * PER, (f.at + 1) * PER).map((n) => tile(app, skinOr(vipId(n))))), h('div.pager', null, btn(app, '', () => turn(-1), { icon: 'back', label: 'Previous page' }), h('span', null, `${full(f.at + 1)} of ${full(pages)}`), btn(app, '', () => turn(1), { icon: 'back', label: 'Next page' }))];
}
function extrasTab(app: App): HTMLElement[] {
  const p = app.p, group = (t: string, key: 'trail' | 'blade', list: readonly { id: string; name: string; line: string; unlock: UnlockRule }[]): HTMLElement[] => [h('h2', null, t), h('div.extras', null,
    [{ id: 'skin', name: 'From the skin', line: 'Whatever your skin comes with', unlock: { kind: 'free' } as UnlockRule }, { id: 'none', name: 'None', line: 'Plain and simple', unlock: { kind: 'free' } as UnlockRule }, ...list].map((d) => { const open = unlocked(p, d.unlock), on = p[key] === d.id; return h('button.extra', { type: 'button', class: (on ? 'on' : '') + (open ? '' : ' shut'), 'aria-pressed': String(on), onclick: () => { if (!open) { app.sfx('deny'); app.toast('Still locked', 'lock', unlockText(d.unlock)); return; } p[key] = d.id; p.stats.outfits++; app.sfx('equip'); app.changed(); app.refresh(); } }, icon(on ? 'check' : open ? 'star' : 'lock', 22), h('span', null, h('b', null, d.name), h('small', null, open ? d.line : unlockText(d.unlock)))); }))];
  const box = h('div.stage'), w = Math.min(380, innerWidth - 60); app.previews.stage(p.skin, box, w, Math.round(w * 0.55), app.dress(), app.save.settings.reducedMotion); app.onLeave(() => app.previews.pause());
  return [box, ...group('Trails', 'trail', TRAILS), ...group('Blades', 'blade', BLADES)];
}
export function shop(app: App): HTMLElement {
  const p = app.p, mult = bestTier(p), next = TIERS[TIERS.findIndex((t) => t.id === mult.id) + 1]; let body: HTMLElement[];
  if (tab === 'all') body = [h('p.lead', null, next ? `Coins x${mult.mult} now. Own any ${next.name} skin and they become x${next.mult}.` : `Coins x${mult.mult}: the best there is.`), ...TIERS.flatMap((t) => [h('h2', null, tierTag(t.id), h('small', null, `Coins x${t.mult}`)), h('div.grid', null, SKINS.filter((s) => s.tier === t.id).sort((a, b) => a.price - b.price).map((s) => tile(app, s)))])];
  else if (tab === 'vip') body = vip(app);
  else if (tab === 'mine') { const vips = p.skins.filter((id) => id.startsWith('vip-')), faves = p.favorites.filter((id) => !p.skins.includes(id)); body = [h('h2', null, 'Yours', h('small', null, String(p.skins.length))), h('div.grid', null, p.skins.filter((id) => !id.startsWith('vip-')).map((id) => tile(app, skinOr(id))), vips.map((id) => tile(app, skinOr(id)))), h('h2', null, 'On your wish list', h('small', null, String(faves.length))), faves.length ? h('div.grid', null, faves.map((id) => tile(app, skinOr(id)))) : h('p.fine', null, 'Tap the heart on any skin to keep it here.')]; }
  else body = extrasTab(app);
  return page(app, 'Skins', body, { purse: ['gems'], tabs: tabs([['all', 'Collection'], ['vip', 'VIP 20,000'], ['mine', 'Mine'], ['extra', 'Trails, blades']], tab, (id) => { tab = id; app.sfx('tap'); app.refresh(); app.layer.lastElementChild?.querySelector('.scroll')?.scrollTo(0, 0); }), cls: 'shop' });
}
