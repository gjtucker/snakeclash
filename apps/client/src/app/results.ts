import { ACHIEVEMENTS, ANSWER_ICONS, ECONOMY, GAME_TITLE, type RiddleDef } from '@snake/content';
import { bossOf, shortNumber } from './facts.ts';
import { bossArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { affordablePack, bestTier, spendCakes, type RoundResult } from '../game/progress.ts';
import type { App } from './app.ts';
import { art, btn, countUp, fly, full, purse } from './parts.ts';
import { peopleRow, type Person } from './people.ts';
import { confirm } from './settings.ts';

export interface ResultsInput { result: RoundResult; people: Person[]; wrongRiddle: RiddleDef | null; rematchAt: number | null; settled?: { cakes: number } }
const pick = <T>(list: readonly T[], n: number): T => list[n % list.length]!;
/** One honest, cheerful line about how it went. */
function headline(r: RoundResult, people: Person[]): [string, string] {
  const o = r.outcome, boss = bossOf(r.world), pc = Math.round(r.reached * 100), n = r.world + Math.round(o.seconds);
  if (o.win) return [pick(['Boss devoured!', 'Gulp. All gone.', 'What a meal!'], n), `${boss.name} was ${shortNumber(o.bossStart * r.scale)}. ${o.q >= 1 ? 'You were bigger already.' : 'You ate it anyway.'}`];
  if (o.reason === 'devoured') { const who = people.find((p) => p.id === o.by); return [`Eaten by ${who ? who.name : 'a bigger snake'}`, pc >= 60 ? `You were already ${pc}% of the boss.` : o.seconds < 15 ? 'That was quick. Look for the red triangle next time.' : pick(['Bigger snakes have a red triangle.', 'Coil round a big one to shrink it.', 'Dash to slip away. It costs a little size.'], n)]; }
  const left = Math.round((o.bossLeft / o.bossStart) * 100);
  return [o.reason === 'timeout' ? 'Out of time' : `${boss.name} wins this one`, left <= 100 ? `${left}% of the boss was left.${o.bites > 0 ? '' : ' Bite the glowing spots when they open.'}` : 'Bite the glowing spots when they open.'];
}
export const medalCards = (ids: readonly string[]): HTMLElement[] => [...ids.slice(0, ids.length > 3 ? 2 : 3).map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).map((a) => h('div.reward.medal', null, icon('medal', 34), h('span', null, h('b', null, a.name), h('small', null, a.line)))), ...(ids.length > 3 ? [h('div.reward.medal', null, icon('medal', 34), h('span', null, h('b', null, `+${ids.length - 2} more`), h('small', null, 'See your profile')))] : [])];
export function results(app: App, i: ResultsInput): HTMLElement {
  const r = i.result, o = r.outcome, p = app.p, c = r.coins, calm = app.save.settings.reducedMotion, [head, sub] = headline(r, i.people); const skip: (() => void)[] = []; const timers: number[] = [];
  const later = (ms: number, f: () => void): void => { if (calm || i.settled) f(); else timers.push(window.setTimeout(f, ms)); };
  app.onLeave(() => { timers.forEach(clearTimeout); skip.forEach((f) => f()); });
  // ---- how close it was
  const need = Math.round((o.q > 0 && !o.win ? 1 - o.bossLeft / o.bossStart : r.reached) * 100), bar = h('i'), close = h('div.close', null, art('boss', bossArt(bossOf(r.world).id)), h('div', null, h('div.meter.fat', null, bar), h('small', null, o.win ? `You arrived at ${Math.round(o.q * 100)}% of the boss` : o.q > 0 ? `You took off ${Math.max(0, need)}% of the boss` : `You grew to ${need}% of the boss`)));
  later(120, () => { bar.style.width = `${Math.min(100, Math.max(2, need))}%`; });
  // ---- the sum, one line at a time
  const total = h('b.total', null, '0'), lines: HTMLElement[] = [], line = (t: string, v: string, cls = ''): void => { lines.push(h('li', { class: cls }, h('span', null, t), h('b', null, v))); };
  if (r.rematch && !o.win) line('Rematch', 'no extra coins');
  else if (c.base === 0) line('Rounds under 15 seconds do not pay', '0');
  else { line(o.win ? 'Boss beaten' : 'Taking part', String(c.base)); if (!o.win) line(`Grew to ${Math.floor(Math.min(1, r.reached) * 5) * 20}% of the boss`, `+${c.bonus}`); if (c.tierMult > 1) line(`${bestTier(p).name} tier`, `x${c.tierMult}`, 'mult'); if (c.monumentMult > 1) line('Monuments', `x${c.monumentMult.toFixed(2)}`, 'mult'); }
  const sum = h('ul.sum', null, lines), eq = h('div.eq', null, icon('coin', 40), total, h('span.x'));
  let used = i.settled?.cakes ?? 0, shown = i.settled ? c.beforeCakes * (1 + i.settled.cakes) : 0;
  if (i.settled) { total.textContent = full(shown); }
  lines.forEach((l, k) => { if (i.settled) { l.classList.add('on'); return; } later(260 + k * 260, () => { l.classList.add('on'); app.sfx('countTick', { step: k * 2 }); }); });
  if (!i.settled) later(260 + lines.length * 260, () => { skip.push(countUp(app, total, 0, c.beforeCakes, Math.min(700, 120 + c.beforeCakes * 40), () => { shown = c.beforeCakes; app.sfx('countDone'); if (c.beforeCakes) { const b = total.getBoundingClientRect(); fly(app, 'coin', { x: b.left, y: b.top + 20 }, el.querySelector('[data-purse=coins]'), c.beforeCakes); } })); });
  // ---- cakes: choose, see the exact result, then smash
  const cakes = h('div.cakes'); let chosen = 0;
  const paintCakes = (): void => {
    if (used) { cakes.replaceChildren(h('p.used', null, icon('cake', 30), `${used} cake${used > 1 ? 's' : ''}: ${full(c.beforeCakes)} x ${used + 1} = ${full(c.beforeCakes * (used + 1))} coins`)); return; }
    if (c.beforeCakes < 1 || p.cakes < 1) { cakes.replaceChildren(...(p.cakes < 1 && c.beforeCakes > 0 ? [h('p.none', null, icon('cake', 26), 'Eat the right riddle answer to win a cake. Cakes multiply coins.')] : [])); return; }
    const most = Math.min(ECONOMY.cakesPerRound, p.cakes);
    const slots = [1, 2, 3].map((n) => h('button.slot', { type: 'button', class: n <= chosen ? 'on' : '', disabled: n > most, 'aria-label': `Use ${n} cake${n > 1 ? 's' : ''}`, onclick: () => { chosen = chosen === n ? n - 1 : n; app.sfx('cake', { step: chosen }); paintCakes(); } }, icon('cake', 40), h('small', null, `x${n + 1}`)));
    const use = btn(app, chosen ? `Use ${chosen}: get ${full(c.beforeCakes * (chosen + 1))}` : 'Pick your cakes', () => { if (!chosen) { app.sfx('deny'); return; } smash(); }, { tone: 'gold', off: !chosen });
    cakes.replaceChildren(h('div.slots', null, slots, h('span.math', null, h('small', null, `You have ${p.cakes}`), h('b', null, `${full(c.beforeCakes)} x ${chosen + 1} = ${full(c.beforeCakes * (chosen + 1))}`))), use);
  };
  const smash = (): void => {
    const n = chosen, t = total.getBoundingClientRect(), from = [...cakes.querySelectorAll('.slot.on svg')].map((s) => s.getBoundingClientRect()); used = n; const all = spendCakes(p, c.beforeCakes, n); i.settled = { cakes: n }; app.changed();
    const hit = (k: number): void => { app.sfx('cakeSmash', { step: k }); eq.animate([{ transform: 'scale(1.28,.72)' }, { transform: 'scale(.94,1.1)' }, { transform: 'scale(1)' }], 260); for (let j = 0; j < (calm ? 0 : 10); j++) { const b = h('i.crumb', { style: { background: pick(['#FF8FB1', '#FFF1D0', '#FFB627'], j) } }); document.body.append(b); const a = (j / 10) * 6.28; b.animate([{ transform: `translate(${t.left + 40}px,${t.top + 20}px) scale(1)` }, { transform: `translate(${t.left + 40 + Math.cos(a) * 90}px,${t.top + 20 + Math.sin(a) * 60 + 40}px) scale(.2)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = () => b.remove(); } skip.push(countUp(app, total, c.beforeCakes * k, c.beforeCakes * (k + 1), 260)); };
    paintCakes(); if (calm) { total.textContent = full(all); app.sfx('cakeSmash'); refreshPurse(); return; }
    from.forEach((f, k) => { const e = h('i.flyer', null, icon('cake', 44)); document.body.append(e); e.animate([{ transform: `translate(${f.left}px,${f.top}px)` }, { transform: `translate(${(f.left + t.left) / 2}px,${Math.min(f.top, t.top) - 90}px) rotate(200deg) scale(1.3)`, offset: 0.55 }, { transform: `translate(${t.left + 20}px,${t.top}px) rotate(360deg)` }], { duration: 420, delay: k * 300, fill: 'both', easing: 'ease-in' }).onfinish = () => { e.remove(); hit(k + 1); if (k === from.length - 1) { total.textContent = full(all); refreshPurse(); } }; });
  };
  const refreshPurse = (): void => { el.querySelector('.purse')?.replaceWith(purse(app, ['coins', 'gems', 'cakes'])); };
  paintCakes();
  // ---- the rest
  const gems = r.gems ? h('div.reward', null, icon('gem', 34), h('span', null, h('b', null, `+${r.gems} gem${r.gems > 1 ? 's' : ''}`), h('small', null, r.gems > ECONOMY.bossGems ? 'New block of ten worlds' : 'Boss gem'))) : null;
  const grit = !o.win && !r.rematch && r.gritAfter > 0 ? h('div.reward.grit', null, icon('flame', 34), h('span', null, h('b', null, `Grit +${r.gritAfter * 5}%`), h('small', null, 'More growth next round'))) : null;
  const cake = r.cakesEarned ? h('div.reward', null, icon('cake', 34), h('span', null, h('b', null, `+${r.cakesEarned} cake${r.cakesEarned > 1 ? 's' : ''}`), h('small', null, o.riddle === 'right' ? 'Riddle solved' : 'From golden fruit'))) : null;
  const world = o.win ? h('div.reward', null, icon('world', 34), h('span', null, h('b', { class: r.worldTo > 9999 ? 'long' : '' }, `World ${full(r.worldTo)}`), h('small', null, r.worldTo === r.worldFrom ? 'The last one, and you beat it' : r.worldTo - r.worldFrom > 1 ? `${full(r.worldTo - r.worldFrom)} worlds further` : 'Now open'))) : null;
  const riddle = i.wrongRiddle ? h('div.riddle', null, h('small', null, i.wrongRiddle.text), (() => { const a = ANSWER_ICONS.find((x) => x.id === i.wrongRiddle!.answers[0])!; return h('b', null, h('i', { html: `<svg viewBox="0 0 48 48">${a.svg}</svg>` }), `It was: ${a.word}`); })()) : null;
  const stats = h('div.stats', null, ([[shortNumber(o.peak * r.scale), 'Best size'], [String(o.kills), 'Devoured'], [String(o.coils), 'Coils'], [`${Math.round(o.crownSeconds)} s`, 'As King']] as const).map(([v, t]) => h('div', null, h('b', null, v), h('small', null, t))));
  const rematch = i.rematchAt !== null ? btn(app, 'Rematch', () => { if (p.gems < ECONOMY.rematchGems) { app.sfx('deny'); app.toast('Not enough gems', 'gem', `A rematch costs ${ECONOMY.rematchGems}.`); return; } 
    const go = (): void => { p.gems -= ECONOMY.rematchGems; app.changed(); app.play({ world: r.world, rematchAt: i.rematchAt! }); };
    // A rematch leaves this page for good, so cakes that could still multiply these coins are worth a question.
    if (!used && p.cakes > 0 && c.beforeCakes > 1) { i.settled ??= { cakes: 0 }; app.open((a) => confirm(a, 'Use your cakes first?', `You have ${p.cakes} cake${p.cakes > 1 ? 's' : ''}. After the rematch, the ${full(c.beforeCakes)} coins from this round can no longer be multiplied.`, 'Rematch now', go)); } else go(); }, { icon: 'gem', tone: 'gem', off: p.gems < ECONOMY.rematchGems, sub: `${ECONOMY.rematchGems} gems`, label: `Rematch for ${ECONOMY.rematchGems} gems: same boss, same size` }) : null;
  const medals = medalCards(r.newAchievements);
  const pack = affordablePack(p);
  const el = h('section.results', { class: o.win ? 'won' : 'lost' }, h('div.paper', null,
    h('div.headrow', null, h('div', null, h('h1', null, r.ending ? 'You reached the end' : head), h('p', null, r.ending ? `World 1,000,000,000 is yours. Every world of ${GAME_TITLE} lies behind you.` : sub)), purse(app, ['coins', 'gems', 'cakes'])),
    h('div.scroll', null, close, h('div.ticket', null, sum, eq), cakes, h('div.rewards', null, world, gems, cake, grit, medals), riddle, stats, h('small.label', null, 'Who was there'), peopleRow(app, i.people, o.reason === 'devoured' ? o.by : -1)),
    h('footer', null, h('div.row', null, btn(app, 'Map', () => { if (r.ending) void import('./ending.ts').then((m) => app.show(m.ending)); else app.goHome(); }, { icon: 'home' }), btn(app, 'Upgrades', () => { void import('./packs.ts').then((m) => { i.settled ??= { cakes: used }; app.open(m.packs); }); }, { icon: 'pack', dot: pack !== null }), rematch),
      btn(app, r.ending ? 'See the ending' : 'Play again', () => { if (r.ending) void import('./ending.ts').then((m) => app.show(m.ending)); else app.play({}); }, { tone: 'go', size: 'big', sub: o.win && !r.ending ? `World ${full(p.picked)}` : '' }))));
  if (r.gems && !i.settled) later(500, () => { const b = gems!.getBoundingClientRect(); fly(app, 'gem', { x: b.left + 20, y: b.top + 20 }, el.querySelector('[data-purse=gems]'), r.gems); });
  return el;
}
