/** Test hooks: only in the dev server and in `--mode test` builds. See docs/ARCHITECTURE.md. */
import type { BoosterId, BossId, ModifierId } from '@snake/content';
import type { Outcome } from '@snake/sim';
import { applyRound, newTally } from '../game/progress.ts';
import { Session } from '../game/session.ts';
import type { App, Screen, StartOptions } from './app.ts';

const SCREENS: Record<string, () => Promise<Screen>> = {
  shop: () => import('./shop.ts').then((m) => m.shop), packs: () => import('./packs.ts').then((m) => m.packs), daily: () => import('./daily.ts').then((m) => m.daily), online: () => import('./online.ts').then((m) => m.online), boards: () => import('./boards.ts').then((m) => m.boards),
  settings: () => import('./settings.ts').then((m) => m.settings), profile: () => import('./profile.ts').then((m) => m.profile), edit: () => import('./profile.ts').then((m) => m.edit), achievements: () => import('./profile.ts').then((m) => m.achievements), worlds: () => import('./worlds.ts').then((m) => m.worlds),
  loadout: () => import('./loadout.ts').then((m) => m.loadout), monuments: () => import('./monuments.ts').then((m) => m.monuments), boosters: () => import('./boosters.ts').then((m) => m.boosters), ending: () => import('./ending.ts').then((m) => m.ending),
};
export function install(app: App): void {
  const q = new URLSearchParams(location.search), num = (k: string): number | undefined => (q.has(k) ? Number(q.get(k)) : undefined), p = app.p;
  const api = {
    app, get s() { return app.session; }, get view() { return app.view; }, get r() { return app.session?.round; }, get save() { return app.save; },
    /** runs n sim steps at once */
    advance(n: number) { const s = app.session; if (s instanceof Session) for (let i = 0; i < n; i++) s.step(); app.drawnAt = Infinity; },
    open(id: string) { return SCREENS[id]!().then((s) => app.open(s)); },
    /** pretends a round just ended this way */
    fake(o: Partial<Outcome>, cakes = 0) { const world = app.p.picked, B = o.bossStart ?? 1200; return applyRound(app.p, world, { win: false, reason: 'devoured', by: 1, q: 0, gateSize: 0, bossStart: B, bossLeft: B, peak: 0, arenaSeconds: 60, seconds: 60, crownSeconds: 0, kills: 0, coils: 0, goldens: 0, bites: 0, hits: 0, ...o }, cakes, newTally(), 1, app.today); },
  };
  (window as unknown as { __game: typeof api }).__game = api;
  // ?rich gives a save with something in it, ?coins= and friends set single values
  if (q.has('rich')) Object.assign(p, { introDone: true, coins: 1240, gems: 86, cakes: 5, boosters: 4, world: 37, picked: 37, monuments: [3, 2, 1, 0, 0, 0], packs: { appetite: 9, scales: 4, magnet: 1, wind: 0 }, skins: [...p.skins, 'vip-04217'] });
  for (const k of ['coins', 'gems', 'cakes', 'boosters', 'grit', 'world', 'picked'] as const) { const v = num(k); if (v !== undefined) { p[k] = v; if (k === 'world') p.picked = v; p.introDone = true; } }
  if (q.has('mon')) p.monuments = q.get('mon')!.split('').map(Number);
  if (q.has('power')) { p.packs.appetite = Math.min(200, Math.round((num('power')! / 1.5 - 1) / 0.05)); p.packs.scales = 50; }
  const s = app.save.settings; if (q.has('quality')) s.quality = q.get('quality') as 'low'; if (q.has('calm')) s.reducedMotion = true; if (q.has('text')) s.text = num('text')!; if (q.has('contrast')) s.contrast = true; if (q.has('safe')) s.colorSafe = true; if (q.has('left')) s.dashSide = 'left'; app.applySettings();
  if (q.has('skin')) { p.skin = q.get('skin')!; if (!p.skins.includes(p.skin)) p.skins.push(p.skin); }
  if (q.has('trail')) p.trail = q.get('trail')!; if (q.has('blade')) p.blade = q.get('blade')!;
  const state = q.get('state');
  if (state === 'round' || state === 'boss' || state === 'arena' || state === 'intro') {
    p.introDone = state !== 'intro';
    const o: StartOptions = { seed: num('seed') ?? 7, world: num('world'), pilot: num('autoplay'), biome: num('biome'), arenaSeconds: num('seconds'), boosters: (q.get('boosters')?.split(',') ?? undefined) as BoosterId[] | undefined, boss: (q.get('boss') ?? undefined) as BossId | undefined, modifier: (q.get('modifier') ?? undefined) as ModifierId | undefined };
    if (state === 'boss') o.rel = num('q') ?? 0.65;
    if (state === 'arena') void app.playArenaAlone(o).then(() => tune()); else { app.play(o); tune(); }
  } else { if (state) p.introDone = state !== 'title'; app.start(); if (state && SCREENS[state]) void api.open(state); }
  function tune(): void { const x = app.session; if (x instanceof Session) { x.speed = num('speed') ?? 1; x.frozen = q.has('freeze'); } }
}
