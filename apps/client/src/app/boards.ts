import { wordName, type Leaderboard } from '@snake/sim';
import { fetchLeaderboard } from '../net/client.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { playerLevel, type RecordRow } from '../game/progress.ts';
import type { App } from './app.ts';
import { avatar, full, page, tabs } from './parts.ts';
import { shortNumber } from './facts.ts';
import type { Person } from './people.ts';
let where = 'mine', what: 'world' | 'size' | 'crown' = 'world';
export const canGoOnline = (): boolean => location.protocol.startsWith('http');
export function boards(app: App): HTMLElement {
  const p = app.p, body = h('div.board'), show = (k: typeof what, v: number): string => (k === 'world' ? `World ${full(v)}` : k === 'size' ? shortNumber(v) : `${full(v)} s`);
  const me = (): Person => ({ id: 0, name: app.name, bot: false, me: true, level: playerLevel(p), skin: p.skin, best: p.stats.bestSize, crown: p.stats.bestCrown, avatar: app.save.avatar });
  if (where === 'mine') {
    const rows: RecordRow[] = p.records[what];
    if (what === 'world' && !rows.length) body.append(h('p.fine', null, 'Beat a boss and your climb shows up here.')); else if (!rows.length) body.append(h('p.fine', null, 'Play a round and your best shows up here.'));
    rows.forEach((r, i) => body.append(h('button.line', { type: 'button', onclick: () => { app.sfx('tap'); app.showPerson(me()); } }, h('i', null, String(i + 1)), avatar(app.save.avatar), h('span', null, h('b', null, app.name), h('small', null, `${r.day}${what === 'world' ? '' : ` · World ${full(r.world)}`}`)), h('strong', null, show(what, r.value)))));
  } else {
    body.append(h('p.fine', null, 'Asking the server...')); const fail = (): void => { body.replaceChildren(h('p.empty', null, icon('world', 60), h('b', null, 'The online boards are out of reach'), h('small', null, 'Your own records are safe on this device. Try again later.'))); };
    if (!canGoOnline()) fail(); else void fetchLeaderboard(app.save.id).then((b: Leaderboard | null) => {
      if (!body.isConnected) return; if (!b) { fail(); return; } const rows = b[what === 'world' ? 'wins' : what]; body.replaceChildren(...(rows.length ? rows.map((r, i) => { const a = { head: r.avatar[0] ?? 0, back: r.avatar[1] ?? 0, frame: r.avatar[2] ?? 0, badge: r.avatar[3] ?? 0 }; return h('button.line', { type: 'button', class: r.me ? 'me' : '', onclick: () => { app.sfx('tap'); app.showPerson({ id: i, name: wordName(r.name), bot: false, me: r.me ?? false, level: 0, skin: '', best: r.best, crown: r.crown, avatar: a }); } }, h('i', null, String(i + 1)), avatar(a), h('span', null, h('b', null, wordName(r.name)), h('small', null, `Best size ${show('size', r.best)}`)), h('strong', null, what === 'world' ? `${full(r.value)} wins` : show(what, r.value))); }) : [h('p.fine', null, 'Nobody is on this board yet. Be the first in Crown Arena.')]));
    });
  }
  return page(app, 'Leaderboards', [tabs([['world', where === 'mine' ? 'Highest world' : 'Arena wins'], ['size', 'Biggest size'], ['crown', 'Longest King']], what, (id) => { what = id as typeof what; app.sfx('tap'); app.refresh(); }), body], { purse: [], tabs: tabs([['mine', 'This device'], ['online', 'Online']], where, (id) => { where = id; app.sfx('tap'); app.refresh(); }) });
}
