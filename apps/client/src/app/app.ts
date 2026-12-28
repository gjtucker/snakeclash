import { AWAY, ACHIEVEMENTS, BIOMES, BOT_NAMES, GAME_TITLE, MODIFIERS, SKINS, ARENA, ECONOMY, skinForId, type BoosterId, type ModifierId } from '@snake/content';
import { Rng, wordName, type Outcome, type Round, type RoundConfig } from '@snake/sim';
import type { GameAudio, SfxId, SfxOptions } from '../audio/index.ts';
import { GameView } from '../render/view.ts';
import { HomeScene } from '../render/home-scene.ts';
import { BRUSH_KEY, brushWaiting, takeBrushLink } from '../game/brush.ts';
import type { QualityId } from '../render/quality.ts';
import { SaveStore, type SaveData } from '../save/store.ts';
import { Hud, setMapColors } from '../ui/hud.ts';
import { h } from '../ui/dom.ts';
import { icon } from '../ui/icons.ts';
import { Input } from '../game/input.ts';
import { Session } from '../game/session.ts';
import { packRound, unpackRound, type KeptRound } from '../game/keep.ts';
import { applyRound, checkAchievements, modsFor, playerLevel, type Progress, type RoundResult } from '../game/progress.ts';
import { home, title } from './home.ts';
import { results, type ResultsInput } from './results.ts';
import { warp } from './warp.ts';
import { inspectCard, type Person } from './people.ts';
import { btn } from './parts.ts';
import { Previews } from './previews.ts';
import type { NetSession } from '../net/net-session.ts';
import { NetClient } from '../net/client.ts';
import { bossRelative, hashRound, neededPower } from '@snake/sim';

export type Screen = (app: App) => HTMLElement;
export interface StartOptions { world?: number; boosters?: BoosterId[]; rematchAt?: number; seed?: number; pilot?: number; biome?: number; arenaSeconds?: number; /** fight at once with this share of the boss (test hooks) */ rel?: number; boss?: RoundConfig['boss']; modifier?: RoundConfig['modifier'] }
const BREAK_AFTER = 40 * 60;

/** Owns the screens and switches between the home map, a running round and its results. */
export class App {
  readonly root = h('div.app'); readonly layer = h('div.layer'); readonly toasts = h('div.toasts', { 'aria-live': 'polite' });
  readonly view: GameView; readonly hud = new Hud(); readonly input: Input; readonly audio: GameAudio; readonly store: SaveStore;
  readonly map: HomeScene; readonly previews = new Previews();
  session: Session | NetSession | null = null;
  mode: 'home' | 'round' | 'after' = 'home';
  /** what this round used, so the results screen and a rematch know */
  last: { opts: StartOptions; seed: number; result: RoundResult; people: Person[] } | null = null;
  private stack: { make: Screen; el: HTMLElement; leave: (() => void)[] }[] = []; private building: (() => void)[] | null = null;
  private playedSince = 0; private brushTold = 0; private pausedEl: HTMLElement | null = null; private times: number[] = []; private auto: QualityId = 'medium'; private resolution = 1; private drewAfter = false;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement, audio: GameAudio, store: SaveStore) {
    this.audio = audio; this.store = store;
    this.auto = matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
    this.view = new GameView(canvas, this.quality); this.input = new Input(canvas); this.input.bindDashButton(this.hud.dash);
    this.map = new HomeScene(this.view.renderer, this.view.quality);
    this.hud.root.style.display = 'none'; this.root.append(this.hud.root, this.layer, this.toasts); ui.append(this.root);
    this.hud.pause.addEventListener('click', () => this.pause());
    addEventListener('resize', () => this.resize());
    addEventListener('vite:preloadError', () => { void this.partMissing(); });
    // BrushQuest open in another tab just earned a gift
    addEventListener('storage', (e) => { if (e.key === BRUSH_KEY && this.mode === 'home' && this.depth === 1 && this.p.introDone) { this.refresh(); this.tellBrush(); } });
    addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock());
    addEventListener('keydown', (e) => { if (e.code === 'Escape' || (e.code === 'KeyP' && this.mode === 'round')) { if (this.mode === 'round') { if (this.pausedEl) this.resume(); else this.pause(); } else this.back(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'round') this.pause(); this.keep(); store.save(); audio.suspend(); } else if (!this.pausedEl || !this.solo) audio.resume(); });
    // An iPad's screen time notice covers the page without hiding it, and going to sleep is not always reported.
    const away = (): void => { if (this.solo) { this.pause(); this.keep(); } store.save(); };
    addEventListener('pagehide', away); addEventListener('blur', away); document.addEventListener('freeze', away);
    canvas.addEventListener('pointerdown', (e) => this.tapWorld(e.clientX, e.clientY));
    this.applySettings(); this.resize();
  }
  get save(): SaveData { return this.store.data; }
  get p(): Progress { return this.store.data.progress; }
  get quality(): QualityId { const q = this.save.settings.quality; return q === 'auto' ? this.auto : q; }
  get name(): string { return this.save.customName || wordName([this.save.nameA, this.save.nameB]); }
  get today(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  sfx(id: SfxId, o?: SfxOptions): void { this.audio.play(id, o); }
  buzz = (ms: number | number[]): void => { if (this.save.settings.vibrate) navigator.vibrate?.(ms); };

  applySettings(): void {
    const s = this.save.settings, c = document.documentElement;
    this.audio.setVolumes(s.music, s.effects); this.input.keys = s.keys;
    this.view.reduced = s.reducedMotion; this.view.shakeScale = s.shake; c.style.setProperty('--fs', String(s.text));
    c.classList.toggle('reduce', s.reducedMotion); c.classList.toggle('high-contrast', s.contrast); c.classList.toggle('color-safe', s.colorSafe); c.classList.toggle('left-hand', s.dashSide === 'left');
    c.classList.toggle('no-touch', !matchMedia('(any-pointer: coarse)').matches);
    setMapColors(s.colorSafe ? '#E8710A' : '#D7263D', s.colorSafe ? '#1B7FBD' : '#2F9E77');
    this.view.setQuality(this.quality); this.view.hazards.setColorBlind(s.colorSafe);
  }
  resize(): void { const w = innerWidth, hh = innerHeight; this.view.resize(w, hh); const tall = hh > w * 1.05; this.map.resize(w, hh, { top: hh < 480 ? 50 : 70, right: 0, bottom: tall ? 250 : hh < 480 ? 92 : 130, left: 0 }); this.drewAfter = false; }

  // ---------------------------------------------------------------- screens
  /** Runs when the screen being built goes away. */
  onLeave(f: () => void): void { this.building?.push(f); }
  private build(make: Screen): { make: Screen; el: HTMLElement; leave: (() => void)[] } { const leave: (() => void)[] = []; const was = this.building; this.building = leave; const el = make(this); this.building = was; return { make, el, leave }; }
  private drop(s: { el: HTMLElement; leave: (() => void)[] }): void { for (const f of s.leave) f(); s.el.remove(); }
  open(make: Screen): void { const top = this.stack[this.stack.length - 1], s = this.build(make); if (top) top.el.inert = true; this.stack.push(s); this.layer.append(s.el); this.sfx('open'); (s.el.querySelector<HTMLElement>('.sheet') ?? s.el.querySelector<HTMLElement>('.btn'))?.focus({ preventScroll: true }); }
  /** Swaps the whole stack for one screen. */
  show(make: Screen): void { while (this.stack.length) this.drop(this.stack.pop()!); const s = this.build(make); this.stack.push(s); this.layer.append(s.el); }
  back(): void { if (this.stack.length < (this.pausedEl ? 1 : 2)) return; this.drop(this.stack.pop()!); this.refresh(); }
  /** Rebuilds the top screen from the save, keeping its scroll place. */
  refresh(): void {
    const old = this.stack.pop(); if (!old) return;
    const at = [...old.el.querySelectorAll('.scroll')].map((e) => e.scrollTop), s = this.build(old.make); s.el.classList.add('still');
    old.el.replaceWith(s.el); for (const f of old.leave) f(); this.stack.push(s); s.el.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = at[i] ?? 0; });
  }
  /** A screen's code did not load: the site was updated under this page, or there is no connection. Never leave a tap without an answer. */
  private async partMissing(): Promise<void> {
    const KEY = 'snake.restarted', there = await fetch('./', { cache: 'no-store' }).then((r) => r.ok, () => false); this.store.save();
    try { if (there && this.mode !== 'round' && Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) > 20000) { sessionStorage.setItem(KEY, String(Date.now())); location.reload(); return; } } catch { /* storage blocked: say it instead */ }
    this.sfx('deny'); this.toast('That did not load', 'world', 'Check the connection, then try again.');
  }
  get depth(): number { return this.stack.length; }
  toast(text: string, ic = 'star', small = ''): void { const e = h('div.toast', null, icon(ic, 30), h('span', null, h('b', null, text), small ? h('small', null, small) : null)); this.toasts.append(e); if (this.toasts.children.length > (this.mode === 'home' ? 1 : 3)) this.toasts.firstElementChild!.remove(); setTimeout(() => e.classList.add('bye'), 3200); setTimeout(() => e.remove(), 3600); }
  /** Call after anything that may have changed progress. */
  changed(): void { for (const id of checkAchievements(this.p)) this.praise(id); this.store.save(); }
  praise(id: string): void { const a = ACHIEVEMENTS.find((x) => x.id === id); if (a) { this.toast(a.name, 'medal', a.line); this.sfx('unlock'); } }

  need(w: number): number { return neededPower(w); }
  modName(m: ModifierId): string { return MODIFIERS.find((x) => x.id === m)!.name; }
  modLine(m: ModifierId): string { return MODIFIERS.find((x) => x.id === m)!.line; }
  /** What the player wears besides the skin: undefined = whatever the skin brings, null = nothing. */
  dress(): { trail?: string | null; blade?: string | null } { const v = (x: string): string | null | undefined => (x === 'skin' ? undefined : x === 'none' ? null : x); return { trail: v(this.p.trail), blade: v(this.p.blade) }; }
  private dressPlayers(): void { const d = this.dress(); this.view.dress = (s) => (s.player === 0 ? d : null); }

  // ---------------------------------------------------------------- home
  start(): void {
    const linked = takeBrushLink(this.p, location.hash); if (linked) { history.replaceState(null, '', location.pathname + location.search); this.store.save(); }
    if (linked && this.p.introDone && brushWaiting(this.p) > 0) { this.brushTold = Infinity; void import('./daily.ts').then((m) => { if (this.mode === 'home' && this.depth === 1) this.open(m.daily); }); }
    const kept = unpackRound(this.store.round);
    // A damaged round must never keep the game from opening.
    if (kept) void (async () => { if (kept.cfg.mode === 'crown') await this.playArenaAlone(kept.opts, kept); else this.play(kept.opts, kept); })().catch(() => this.goHome());
    else if (this.p.introDone) this.goHome(); else { this.syncMap(); this.show(title); } if (this.store.recovered) this.toast('Save repaired', 'check', 'The newest copy was damaged, so the one before it was used.');
  }
  syncMap(): void { this.map.setMonuments(this.p.monuments); this.map.setSkin(this.p.skin); this.map.setWorld(this.p.picked); }
  goHome(): void {
    this.closeRound(); this.mode = 'home'; this.syncMap(); this.show(home); this.resize(); this.tellBrush();
    if (this.save.settings.breaks && this.playedSince > BREAK_AFTER) { this.playedSince = 0; this.toast('Time for a stretch?', 'clock', 'You have played for a while. Your snake will wait right here.'); }
  }
  /** Says once per gift that one is waiting; after that only the dot on Daily shows it. */
  private tellBrush(): void { const n = brushWaiting(this.p); if (n > this.brushTold) this.toast(n === 1 ? 'A brushing gift is here' : `${n} brushing gifts are here`, 'brush', 'Open it under Daily.'); this.brushTold = n; }
  private tapWorld(x: number, y: number): void {
    if (this.mode === 'home' && this.depth === 1 && this.p.introDone) {
      const hit = this.map.pick(x, y); if (!hit) return;
      if (hit.kind === 'snake') { this.p.stats.boops++; this.sfx('equip'); this.buzz(20); this.changed(); } else void import('./monuments.ts').then((m) => this.open(m.monuments));
    } else if (this.mode === 'round' && this.session instanceof Session && this.session.round.phase === 'countdown') {
      const id = this.nearest(x, y); if (id > 0) { this.pause(true); this.showPerson(this.people(this.session.round).find((p) => p.id === id)!, () => this.resume()); }
    }
  }
  private nearest(x: number, y: number): number { const r = this.view.round!, v = this.view, p = { x: 0, y: 0, ok: true }; let best = -1, d = 60 * 60; for (let i = 0; i < r.snakes.length; i++) { if (!v.snakes.shown[i]) continue; v.project(v.snakes.headX[i]!, 0.8, v.snakes.headZ[i]!, p); const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < d) { d = q; best = i; } } return best; }

  // ---------------------------------------------------------------- rounds
  /** The skins bots wear: everything handmade, starters most often. */
  static readonly BOT_SKINS = [...SKINS.filter((s) => s.tier === 'starter' || s.tier === 'easy' || s.tier === 'rare').flatMap((s) => [s.id, s.id]), ...SKINS.filter((s) => s.tier !== 'starter').map((s) => s.id)];
  play(o: StartOptions = {}, kept?: KeptRound): void {
    const p = this.p, seed = o.seed ?? (crypto.getRandomValues(new Uint32Array(1))[0]! >>> 0), world = o.world ?? p.picked, has = (b: BoosterId): boolean => o.boosters?.includes(b) ?? false;
    if (!kept && o.boosters?.length) { p.boosters -= o.boosters.length; this.changed(); }
    const mods = modsFor(p);
    this.closeRound(); this.mode = 'round'; while (this.stack.length) this.drop(this.stack.pop()!);
    this.hud.root.style.display = ''; this.previews.pause();
    const cfg: RoundConfig = kept ? { ...kept.cfg, botNames: BOT_NAMES, botSkins: App.BOT_SKINS } : { seed, world, mode: 'solo', players: [{ name: this.name, skin: p.skin, mods, headStart: has('head'), frenzy: has('frenzy'), lure: has('lure'), pilot: o.pilot }], botNames: BOT_NAMES, botSkins: App.BOT_SKINS, difficulty: this.save.settings.difficulty, intro: !p.introDone, bossAt: o.rematchAt ?? (o.rel === undefined ? undefined : o.rel * bossRelative(world)), biome: o.biome, arenaSeconds: o.arenaSeconds, boss: o.boss, modifier: o.modifier };
    if (has('shield')) mods.shield = 1;
    const s = new Session({ view: this.view, hud: this.hud, audio: this.audio, input: this.input, buzz: this.buzz }, cfg, (out, r) => this.finish(out, r, s, o, cfg.seed), kept?.moves);
    this.opts = o; this.session = s; s.teach = this.p.stats.rounds < 3; s.first = this.p.stats.rounds === 0; this.resize(); this.dressPlayers(); if (kept) this.welcomeBack(kept); else this.view.perform('enter', 0);
  }
  private opts: StartOptions = {}; private keptAt = 0;
  /** Stores the running round, so that it survives the device closing the page. */
  private keep(): void { const s = this.solo; if (s && s.round.cfg.players[0]!.pilot === undefined) this.store.round = packRound(s.round, this.opts, s.moves); }
  /** After an update of the game the same moves may lead elsewhere; then the round is let go. */
  private welcomeBack(k: KeptRound): void {
    const r = this.solo!.round; if (hashRound(r) !== k.hash) { this.goHome(); this.toast('Your last round is gone', 'world', 'The game was updated in between. Everything else is still here.'); return; }
    this.view.focusId = 0; this.keep(); if (r.phase !== 'over') this.pause(false, true);
  }
  private finish(out: Outcome, r: Round, s: Session, o: StartOptions, seed: number): void {
    this.store.round = null;
    const rematch = o.rematchAt !== undefined;
    const cakes = (r.cakes[0] ?? 0), res = applyRound(this.p, r.world, out, cakes, s.tally, r.scale, this.today, rematch, r.level.winCoins), people = this.people(r);
    this.playedSince += out.seconds; this.store.save(); this.last = { opts: o, seed, result: res, people };
    this.mode = 'after'; this.drewAfter = false; this.input.enabled = false; this.hud.root.style.display = 'none';
    const input: ResultsInput = { result: res, people, rematchAt: !out.win && !rematch && out.gateSize > 0 ? out.gateSize : null };
    const go = (): void => { this.show((a) => results(a, input)); if (res.newAchievements.length) this.sfx('unlock'); };
    if (out.win) warp(this, res, go); else go();
  }
  people(r: Round): Person[] {
    const list: Person[] = [];
    for (const s of r.snakes) {
      if ((s.kind !== 'bot' && s.kind !== 'player') || !s.name) continue;
      if (s.kind === 'player') { list.push({ id: s.id, name: this.name, bot: false, me: true, level: playerLevel(this.p), skin: s.skin, best: Math.max(this.p.stats.bestSize, s.peak * r.scale), crown: this.p.stats.bestCrown, avatar: this.save.avatar }); continue; }
      const g = new Rng(s.id * 7919 + s.name.length * 31 + s.name.charCodeAt(0) * 17);
      list.push({ id: s.id, name: s.name, bot: true, me: false, level: 1 + Math.round(s.skill * 24) + g.int(4), skin: s.skin, best: s.peak * r.scale * (1.2 + g.next()), crown: Math.round(s.skill * 60 * g.next()), avatar: { head: g.int(12), back: g.int(10), frame: g.int(8), badge: g.int(8) } });
    }
    return list;
  }
  showPerson(p: Person, after?: () => void): void { this.open((a) => inspectCard(a, p, () => { a.back(); after?.(); })); }
  closeRound(): void { this.store.round = null; this.drawnAt = Infinity; this.session?.dispose(); this.session = null; this.pausedEl?.remove(); this.pausedEl = null; this.input.enabled = false; this.hud.root.style.display = 'none'; this.audio.resume(); }

  /** when the last frame was drawn, by the wall clock: the page's own clock can stop while a tablet sleeps */
  drawnAt = Infinity;
  private get solo(): Session | null { return this.mode === 'round' && this.session instanceof Session ? this.session : null; }
  /** Coming back to a page that stood still, or a screen nobody touches: wait for the player. */
  private checkAway(dt: number): void {
    const now = Date.now(), gap = now - this.drawnAt, s = this.solo; this.drawnAt = now;
    if (s && !this.pausedEl && now - this.keptAt > AWAY.keepSeconds * 1000) { this.keptAt = now; this.keep(); }
    // The first second of a round may stutter while it loads.
    if (!s || this.pausedEl || s.steps < 30 || s.round.phase === 'over') return;
    if (gap > AWAY.gapSeconds * 1000 || this.input.untouched(dt, AWAY.idleSeconds)) this.pause();
  }
  pause(quiet = false, back = false): void {
    const s = this.session; if (!s || this.pausedEl || this.mode !== 'round') return;
    const online = !(s instanceof Session); s.paused = true; if (!online) { this.audio.suspend(); this.keep(); }
    if (quiet) { this.pausedEl = h('i'); return; }
    this.pausedEl = h('section.pause', null, h('div.card', null, h('h1', null, online ? 'Menu' : back ? 'Welcome back' : 'Paused'), online ? h('p', null, 'The round goes on without you while this is open.') : back ? h('p', null, 'Your round waited for you. It goes on right where you left it.') : h('p', null, `World ${(s as Session).round.world.toLocaleString('en-US')} · ${BIOMES[(s as Session).round.biomeIndex]!.feature}`),
      btn(this, online ? 'Back to the round' : 'Keep playing', () => this.resume(), { tone: 'go', size: 'big' }),
      h('div.row', null, btn(this, 'Settings', () => { void import('./settings.ts').then((m) => this.open(m.settings)); }, { icon: 'gear' }), btn(this, 'Leave', () => { this.leaveRound(); }, { icon: 'home', sub: online ? '' : 'No coins for this round' }))));
    this.root.insertBefore(this.pausedEl, this.layer); this.pausedEl.querySelector<HTMLElement>('.btn')?.focus();
  }
  resume(): void { while (this.stack.length) this.drop(this.stack.pop()!); if (this.pausedEl) { this.pausedEl.remove(); this.pausedEl = null; } if (this.session) this.session.paused = false; this.audio.resume(); this.input.reset(); this.input.enabled = true; }
  private leaveRound(): void { this.hangUp(); if (!this.p.introDone) this.p.introDone = true; this.store.save(); this.goHome(); }

  // ---------------------------------------------------------------- Crown Arena
  net: NetClient | null = null;
  connect(): NetClient | null {
    if (!location.protocol.startsWith('http') || navigator.onLine === false) return null;
    const d = this.save, a = d.avatar, dr = this.dress(), skin = skinForId(this.p.skin); this.hangUp();
    const c = new NetClient({ profile: { id: d.id, secret: d.secret, name: [d.nameA, d.nameB], avatar: [a.head, a.back, a.frame, a.badge], level: playerLevel(this.p), skin: this.p.skin, trail: dr.trail ?? (dr.trail === null ? '' : skin?.trail ?? ''), blade: dr.blade ?? (dr.blade === null ? '' : skin?.blade ?? '') } });
    c.onRound = () => { void this.playOnline(c); }; this.net = c; return c;
  }
  hangUp(): void { if (this.net) { this.net.onChange = this.net.onRound = null; this.net.leave(); this.net = null; } }
  private async playOnline(c: NetClient): Promise<void> {
    const [{ NetSession }, m] = await Promise.all([import('../net/net-session.ts'), import('./online.ts')]); if (this.net !== c) return;
    this.closeRound(); this.mode = 'round'; while (this.stack.length) this.drop(this.stack.pop()!); this.previews.pause(); this.hud.root.style.display = '';
    this.session = new NetSession({ view: this.view, hud: this.hud, audio: this.audio, input: this.input, buzz: this.buzz }, c, (r) => { const e = m.fromNet(r), paid = m.payArena(this.p, e, r.seconds, this.today); this.arenaOver((a) => m.arenaResults(a, e, paid, false)); });
    c.onChange = () => { if (c.state === 'error') { this.hangUp(); this.goHome(); this.toast('The connection was lost', 'world', 'You are back on the map. Bots are always up for a round.'); } }; this.resize();
  }
  /** achievements won in the last arena round, shown on its results page */
  arenaMedals: string[] = [];
  private arenaOver(make: Screen): void { this.store.round = null; this.arenaMedals = checkAchievements(this.p); if (this.arenaMedals.length) this.sfx('unlock'); this.store.save(); this.mode = 'after'; this.drewAfter = false; this.input.enabled = false; this.hud.root.style.display = 'none'; this.pausedEl?.remove(); this.pausedEl = null; this.show(make); }
  /** The same mode against bots, right here in the page. */
  async playArenaAlone(o: StartOptions = {}, kept?: KeptRound): Promise<void> {
    const m = await import('./online.ts'), seed = o.seed ?? (crypto.getRandomValues(new Uint32Array(1))[0]! >>> 0); this.closeRound(); this.mode = 'round'; while (this.stack.length) this.drop(this.stack.pop()!); this.previews.pause(); this.hud.root.style.display = '';
    const cfg: RoundConfig = kept ? { ...kept.cfg, botNames: BOT_NAMES, botSkins: App.BOT_SKINS } : { seed, world: 1, mode: 'crown', players: [{ name: this.name, skin: this.p.skin, pilot: o.pilot }], botNames: BOT_NAMES, botSkins: App.BOT_SKINS, biome: seed % BIOMES.length, difficulty: this.save.settings.difficulty, arenaSeconds: o.arenaSeconds };
    this.session = new Session({ view: this.view, hud: this.hud, audio: this.audio, input: this.input, buzz: this.buzz }, cfg, (_out, r) => {
      const who = this.people(r), rows = r.snakes.filter((s) => s.kind === 'bot' || s.kind === 'player').map((s) => { const p = who.find((x) => x.id === s.id)!; return { name: p.name, bot: p.bot, you: p.me, crown: s.crownTime, best: s.peak, skin: s.skin, avatar: p.avatar, level: p.level, recordBest: Math.max(p.best, s.peak), recordCrown: Math.max(p.crown, s.crownTime) }; }).sort((a, b) => b.crown - a.crown || b.best - a.best);
      const place = rows.findIndex((x) => x.you) + 1, e = { rows, place, coins: place <= 3 ? ECONOMY.winCoins : ECONOMY.lossCoins, nextAt: 0 }, paid = m.payArena(this.p, e, o.arenaSeconds ?? ARENA.crownSeconds, this.today); this.arenaOver((a) => m.arenaResults(a, e, paid, true));
    }, kept?.moves);
    this.opts = o; this.dressPlayers(); this.resize(); if (kept) this.welcomeBack(kept);
  }

  // ---------------------------------------------------------------- every frame
  frame(t: number, dt: number): void {
    this.checkAway(dt);
    if (this.session && this.mode === 'round') { this.session.frame(dt); this.watch(dt); }
    else if (this.mode === 'after') { if (!this.drewAfter) { this.drewAfter = true; if (this.view.round) this.view.render(1, 0); } }
    // A full screen page hides the map, so do not draw it.
    else if (this.depth < 2 || innerWidth > 1000) this.map.render(t, dt);
    if (this.mode === 'home') this.audio.setMusic('home', 0);
    this.audio.update(t);
  }
  /** Lowers the drawing resolution when frames take too long, and the quality step after that. */
  private watch(dt: number): void {
    if (this.save.settings.quality !== 'auto' || document.hidden || this.pausedEl) return;
    this.times.push(dt); if (this.times.length < 90) return;
    const m = this.times.sort((a, b) => a - b)[60]!; this.times = [];
    if (m > 0.024 && this.resolution > 0.7) { this.resolution = Math.max(0.65, this.resolution - 0.12); this.view.setResolution(this.resolution); }
    else if (m > 0.024 && this.auto !== 'low') { this.auto = this.auto === 'high' ? 'medium' : 'low'; this.resolution = 1; this.view.setResolution(1); this.view.setQuality(this.auto); }
    else if (m < 0.0135 && this.resolution < 1) { this.resolution = Math.min(1, this.resolution + 0.06); this.view.setResolution(this.resolution); }
  }
}
export { GAME_TITLE };
