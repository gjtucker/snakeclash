import { BIOMES } from '@snake/content';
import { biomeIndex, bossOf } from './facts.ts';
import { biomeArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import type { RoundResult } from '../game/progress.ts';
import type { App } from './app.ts';
import { art, full } from './parts.ts';
/** The jump between worlds: postcards rush past, faster the further you go, and the last one lands. Tap to skip. */
export function warp(app: App, r: RoundResult, done: () => void): void {
  const from = r.worldFrom, to = r.worldTo, far = to - from, calm = app.save.settings.reducedMotion;
  const strip = h('div.strip'), num = h('b.warpnum', null, full(from)), el = h('section.warp', null, h('h2', null, far > 1 ? 'World Warp!' : to === from ? 'The last world!' : 'Next world!'), h('div.window', null, strip), h('div.count', null, h('small', null, 'World'), num), h('p', null, far > 1 ? `You were ${Math.round(r.outcome.q * 100)}% of the boss, so you leap ${full(far)} worlds.` : to === from ? `${bossOf(from).name} ${bossOf(from).id === 'briar' ? 'are' : 'is'} gone, and nothing bigger is left.` : `${bossOf(from).name} ${bossOf(from).id === 'briar' ? 'are' : 'is'} gone. The road goes on.`));
  let over = false; const end = (): void => { if (over) return; over = true; cancelAnimationFrame(raf); el.classList.add('bye'); done(); setTimeout(() => el.remove(), 240); };
  el.addEventListener('pointerdown', end); app.root.append(el);
  const cards = far <= 1 ? 2 : Math.min(26, 8 + Math.round(Math.log2(far + 1) * 2)), at = (i: number): number => Math.round(from + far * (i / (cards - 1)) ** (far > 60 ? 3 : 1.3));
  for (let i = 0; i < cards; i++) { const w = i === cards - 1 ? to : at(i); strip.append(h('div.postcard', null, art('biome', biomeArt(BIOMES[biomeIndex(w)]!.id)), h('b', null, full(w)))); }
  const total = calm ? 500 : far <= 1 ? 1100 : 2100, t0 = performance.now(); let last = -1, raf = 0; app.sfx('warp');
  const loop = (): void => {
    const k = Math.min(1, (performance.now() - t0) / total), e = calm ? 1 : k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, x = e * (cards - 1), i = Math.round(x), w = strip.firstElementChild!.getBoundingClientRect().width;
    strip.style.transform = `translateX(${(-x * (w + 16)).toFixed(1)}px)`; strip.style.setProperty('--tilt', `${(Math.sin(k * Math.PI) * -9).toFixed(1)}deg`);
    if (i !== last) { last = i; num.textContent = full(i === cards - 1 ? to : at(i)); if (i) app.sfx('countTick', { step: i }); strip.querySelector('.on')?.classList.remove('on'); strip.children[i]!.classList.add('on'); }
    if (k < 1) raf = requestAnimationFrame(loop); else { app.sfx('countDone'); el.classList.add('landed'); setTimeout(end, calm ? 500 : 800); }
  };
  raf = requestAnimationFrame(loop);
}
