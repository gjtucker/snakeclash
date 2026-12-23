import { SKINS, TIERS, skinForId, type SkinDef, type TierId } from '@snake/content';
import { shortNumber } from '@snake/sim';
import { avatarArt } from '../ui/art.ts';
import { clear, h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import type { Avatar } from '../save/store.ts';
import type { App } from './app.ts';

export type Tone = 'go' | 'plain' | 'gold' | 'gem' | 'leaf' | 'quiet';
export interface BtnOptions { icon?: string; tone?: Tone; sub?: string; size?: 'big' | 'small'; off?: boolean; dot?: boolean; label?: string; hold?: boolean }
/** Every button makes the same small sound and gives; a button that cannot be used says why instead of going dead. */
export function btn(app: App, text: string, onclick: () => void, b: BtnOptions = {}): HTMLButtonElement {
  const e = h('button.btn', { class: [b.tone ?? 'plain', b.size ?? '', b.off ? 'off' : '', b.dot ? 'dot' : '', text ? '' : 'only'].join(' '), type: 'button', 'aria-label': b.label ?? (text || null) }, b.icon ? icon(b.icon, b.size === 'big' ? 34 : 24) : null, text || b.sub ? h('span', null, text, b.sub ? h('small', null, b.sub) : null) : null);
  const press = (): void => { if (!b.off) app.sfx(b.icon === 'back' || b.icon === 'close' ? 'back' : 'tap'); onclick(); };
  e.addEventListener('click', press);
  if (b.hold) { let t = 0; const stop = (): void => clearTimeout(t), again = (): void => { onclick(); t = window.setTimeout(again, 90); }; e.addEventListener('pointerdown', () => { stop(); t = window.setTimeout(again, 420); }); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) e.addEventListener(n, stop); app.onLeave(stop); }
  return e;
}
export const full = (n: number): string => Math.round(n).toLocaleString('en-US');
export const money = (n: number): string => (n < 100000 ? full(n) : shortNumber(n));
export const cost = (kind: 'coin' | 'gem', n: number): HTMLElement => h('span.cost', { class: kind }, icon(kind, 20), n === 0 ? 'Free' : money(n));
export const art = (cls: string, svg: string): HTMLElement => h('i.art', { class: cls, html: svg });
export const avatar = (a: Avatar, cls = ''): HTMLElement => art('avatar ' + cls, avatarArt(a));

export function purse(app: App, what: ('coins' | 'gems' | 'cakes' | 'boosters')[] = ['coins', 'gems']): HTMLElement {
  const names = { coins: 'coin', gems: 'gem', cakes: 'cake', boosters: 'booster' } as const;
  return h('div.purse', null, what.map((k) => h('span', { 'data-purse': k, title: `${full(app.p[k])} ${k}` }, icon(names[k], 22), h('b', null, money(app.p[k])))));
}
/** A full screen page: sign on top, scrolling paper below. */
export function page(app: App, title: string, body: (Node | null | false)[], o: { purse?: Parameters<typeof purse>[1]; foot?: Node[]; tabs?: Node; cls?: string } = {}): HTMLElement {
  return h('section.page', { class: o.cls ?? '', role: 'dialog', 'aria-label': title }, h('div.sheet', { tabindex: -1 },
    h('header', null, btn(app, '', () => app.back(), { icon: 'back', label: 'Back' }), h('h1', null, title), o.purse === undefined ? purse(app) : o.purse.length ? purse(app, o.purse) : h('i')),
    o.tabs ?? null, h('div.scroll', null, body), o.foot ? h('footer', null, o.foot) : null));
}
export function tabs(items: [string, string][], on: string, pick: (id: string) => void): HTMLElement { return h('nav.tabs', null, items.map(([id, t]) => h('button', { type: 'button', class: id === on ? 'on' : '', 'aria-pressed': String(id === on), onclick: () => pick(id) }, t))); }
export function meter(k: number, cls = ''): HTMLElement { return h('div.meter', { class: cls }, h('i', { style: { width: `${Math.max(0, Math.min(100, k * 100)).toFixed(1)}%` } })); }

export const tierOf = (s: SkinDef): (typeof TIERS)[number] => TIERS.find((t) => t.id === s.tier)!;
export const tierTag = (t: TierId): HTMLElement => h('span.tier', { class: t }, TIERS.find((x) => x.id === t)!.name);
export const skinOr = (id: string): SkinDef => skinForId(id) ?? SKINS[0]!;

/** Items fly from one place to another, then the counter hops. */
export function fly(app: App, what: string, from: { x: number; y: number }, to: Element | null, n: number, done?: () => void): void {
  const t = to?.getBoundingClientRect(); if (!t || app.save.settings.reducedMotion || !t.width) { done?.(); return; }
  const tx = t.left + 14, ty = t.top + t.height / 2, count = Math.min(14, n);
  for (let i = 0; i < count; i++) {
    const e = h('i.flyer', null, icon(what, 30)); document.body.append(e);
    const a = Math.random() * 6.28, r = 40 + Math.random() * 60, mx = from.x + Math.cos(a) * r, my = from.y + Math.sin(a) * r;
    e.animate([{ transform: `translate(${from.x}px,${from.y}px) scale(.2)`, easing: 'cubic-bezier(.2,1.4,.5,1)' }, { transform: `translate(${mx}px,${my}px) scale(1.15)`, offset: 0.4, easing: 'cubic-bezier(.6,0,.8,.4)' }, { transform: `translate(${tx}px,${ty}px) scale(.7)` }], { duration: 760, delay: i * 45, fill: 'both' })
      .onfinish = () => { e.remove(); app.sfx(what === 'gem' ? 'gem' : 'coin', { step: i }); to?.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 160); if (i === count - 1) done?.(); };
  }
}
/** Counts a number up in rhythm. Returns a function that finishes it at once. */
export function countUp(app: App, e: HTMLElement, from: number, to: number, ms: number, done?: () => void): () => void {
  let raf = 0, last = -1, ended = false; const t0 = performance.now(), finish = (): void => { if (ended) return; ended = true; cancelAnimationFrame(raf); e.textContent = full(to); done?.(); };
  const steps = Math.min(14, Math.max(2, Math.abs(to - from)));
  const loop = (): void => { const k = Math.min(1, (performance.now() - t0) / ms), s = Math.floor(k * steps); if (s !== last) { last = s; e.textContent = full(from + ((to - from) * s) / steps); app.sfx('countTick', { step: s }); } if (k < 1) raf = requestAnimationFrame(loop); else finish(); };
  if (app.save.settings.reducedMotion || from === to) { e.textContent = full(to); ended = true; done?.(); return () => {}; }
  loop(); return finish;
}
export function replaceBody(e: Element, ...kids: Node[]): void { clear(e); e.append(...kids); }
