import { ANSWER_ICONS, ARENA, type RiddleDef } from '@snake/content';
import { shortNumber, type Round, type Snake } from '@snake/sim';
import type { GameView, Viewable } from '../render/view.ts';
import { h, setText } from './dom.ts';
import { icon } from './icons.ts';
import { SignField } from './place.ts';

const LABELS = 26;
interface Label { el: HTMLElement; name: HTMLElement; size: HTMLElement; id: number; text: string; kind: string; next: number }
export type HudRound = Viewable & Pick<Round, 'clock' | 'arenaSeconds' | 'scale' | 'bossRel' | 'riddleState' | 'played' | 'gateSize' | 'bossDef'>;

/** Everything drawn over the arena. Only touches the DOM when a value really changed. */
export class Hud {
  readonly root: HTMLElement;
  readonly dash: HTMLButtonElement; readonly pause: HTMLButtonElement;
  dangerShapes = true;
  /** true = show who is human (online) */
  online = false;
  private readonly labels: Label[] = [];
  private readonly size = h('b.hud-size'); private readonly crownTag = h('span.hud-king', null, icon('crown', 20)); private readonly combo = h('span.hud-combo');
  private readonly timer = h('b.hud-time'); private readonly bar = h('i'); private readonly mark = h('em'); private readonly goalText = h('span.hud-goal'); private readonly goal: HTMLElement;
  private readonly list = h('ol.hud-list'); private readonly rows: { li: HTMLElement; n: HTMLElement; s: HTMLElement }[] = [];
  private readonly map = h('canvas.hud-map', { width: 208, height: 208 }); private readonly banner = h('div.hud-banner', { 'aria-live': 'polite' }); private readonly hint = h('div.hud-hint');
  private readonly riddle = h('div.hud-riddle'); private readonly boss = h('div.hud-boss'); private readonly bossBar = h('i'); private readonly bossMark = h('em'); private readonly bossName = h('b'); private readonly bossSize = h('span');
  private readonly vignette = h('div.hud-vignette'); private readonly dark = h('div.hud-dark'); private readonly stick = h('div.hud-stick', null, h('i'));
  private readonly coilRing = h('div.hud-coil', { html: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42"/><path d="M50 2 62 16 38 16z"/></svg>' }); private readonly coilText = h('div.hud-coiltext');
  private readonly p = { x: 0, y: 0, ok: true }; private slow = 0; private bannerTimer = 0; private hintTimer = 0; private rank: Snake[] = []; private shownSize = 0; private vig = 0; private lastSize = ''; private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.goal = h('div.hud-target', null, this.bar, this.mark);
    this.dash = h('button.hud-dash', { 'aria-label': 'Dash' }, icon('dash', 44));
    this.pause = h('button.hud-pause', { 'aria-label': 'Pause' }, icon('pause', 22));
    for (let i = 0; i < 5; i++) { const n = h('span'), s = h('b'), li = h('li', null, n, s); this.rows.push({ li, n, s }); this.list.append(li); }
    this.boss.append(this.bossName, h('div.hud-bossbar', null, this.bossBar, this.bossMark), this.bossSize);
    const layer = h('div.hud-labels'); layer.append(...this.leads);
    for (let i = 0; i < LABELS; i++) { const name = h('span'), size = h('b'), el = h('div.tag', null, name, size); layer.append(el); this.labels.push({ el, name, size, id: -1, text: '', kind: '', next: 0 }); el.style.display = 'none'; }
    this.root = h('div.hud', null, this.dark, this.vignette, layer, this.coilRing, this.coilText,
      h('div.hud-left', null, h('div.hud-me', null, this.crownTag, this.size), this.combo, this.list),
      h('div.hud-mid', null, this.timer, this.goal, this.goalText, this.boss), h('div.hud-right', null, this.pause, this.map),
      ...this.warns, this.riddle, this.banner, this.hint, this.stick, this.dash);
    for (const c of ['.hud-left', '.hud-mid', '.hud-right']) this.panels.push(this.root.querySelector<HTMLElement>(c)!);
    this.panels.push(this.riddle); this.ctx = this.map.getContext('2d')!;
    this.crownTag.style.display = 'none'; this.boss.style.display = 'none'; this.riddle.style.display = 'none';
  }
  reset(): void {
    this.root.querySelectorAll('.hud-gem, .hud-gemfly').forEach((e) => e.remove()); this.root.classList.remove('riddling'); this.shownSize = 0; this.banner.className = 'hud-banner'; this.hint.className = 'hud-hint'; this.riddle.style.display = 'none'; this.vig = 0; this.dark.style.opacity = '0'; this.bannerTimer = this.hintTimer = 0; this.combo.textContent = '';
    for (const l of this.labels) { l.id = -1; l.el.style.display = 'none'; }
  }
  private readonly warns = Array.from({ length: 3 }, () => h('i.hud-warn', { html: '<svg viewBox="0 0 30 30"><path d="M25 15 7 25 11 15 7 5z"/></svg>' }));
  get riddling(): boolean { return this.root.classList.contains('riddling'); }
  private measureAt = 0; private fs = 1;
  /** left, top, right, bottom of the panels: yours, the clock and bar, the map, the riddle */
  private readonly zones = new Float64Array(16);
  private measure(): void {
    this.fs = Number(getComputedStyle(this.root).getPropertyValue('--fs')) || 1; let k = 0;
    for (const e of this.panels) { const b = e.getBoundingClientRect(); this.zones[k++] = b.left; this.zones[k++] = b.top; this.zones[k++] = b.right; this.zones[k++] = b.bottom; }
  }
  private readonly panels: HTMLElement[] = [];
  private bannerFresh = false; private thumb = false; private bannerWidth(): number { let w = 0; for (const c of this.banner.children) w = Math.max(w, (c as HTMLElement).textContent!.length * parseFloat(getComputedStyle(c).fontSize) * 0.56); return w; }
  private peeking = false;
  say(text: string, tone: 'gold' | 'bad' | 'good' | 'plain' = 'plain', seconds = 1.8, small = '', place: '' | 'low' | 'mid' = ''): void {
    this.banner.replaceChildren(h('b', null, text), small ? h('span', null, small) : '');
    this.banner.className = 'hud-banner'; void this.banner.offsetWidth; this.banner.className = `hud-banner on ${tone}${place && ' ' + place}`; this.bannerTimer = seconds; this.bannerFresh = !place; this.bannerW = this.bannerWidth() + 16;
  }
  /** The boss gem flies from the middle of the picture to a counter at the top. */
  gem(): void {
    const chip = h('div.hud-gem', null, icon('gem', 28), h('b', null, '+1')), fly = h('i.hud-gemfly', null, icon('gem', 54)); this.root.append(chip, fly);
    setTimeout(() => chip.classList.add('hit'), 900); setTimeout(() => { chip.remove(); fly.remove(); }, 3200);
  }
  tip(text: string, seconds = 4): void { setText(this.hint, text); this.hint.className = 'hud-hint on'; this.hintTimer = seconds; }
  flashVignette(k: number): void { this.vig = Math.max(this.vig, k); }
  showRiddle(r: RiddleDef, order: number[], stage: 'read' | 'pick' | 'off'): void {
    if (stage === 'off') { this.riddle.style.display = 'none'; this.root.classList.remove('riddling'); return; }
    if (stage === 'read') this.banner.className = 'hud-banner';
    if (stage === 'read') { this.signs.w = 60; this.signs.h = 60; }
    this.root.classList.add('riddling'); this.riddle.style.display = ''; this.riddle.className = `hud-riddle ${stage}`;
    this.riddle.replaceChildren(h('p', null, r.text), h('div', null, order.map((i) => { const a = ANSWER_ICONS.find((x) => x.id === r.answers[i])!; return h('span', null, h('i', { html: `<svg viewBox="0 0 48 48">${a.svg}</svg>` }), a.word); })));
    this.measureAt = 0;
  }
  /** answer icons above wave snakes */
  answers: { svg: string; word: string }[] = [];

  update(r: HudRound, view: GameView, meId: number, dt: number, stick: { on: boolean; x: number; y: number; dx: number; dy: number }): void {
    const me = r.snakes[meId]!, p = this.p;
    if ((this.bannerTimer -= dt) < 0 && this.bannerTimer > -1) { this.banner.classList.remove('on'); this.bannerTimer = -2; }
    if ((this.hintTimer -= dt) < 0 && this.hintTimer > -1) { this.hint.classList.remove('on'); this.hintTimer = -2; }
    this.shownSize += (me.size - this.shownSize) * Math.min(1, dt * 14);
    if (this.bannerFresh && this.bannerTimer > 0) { // a banner that would land on your own head goes low instead
      const b = this.banner.getBoundingClientRect(); view.project(me.x, 0.8, me.y, p);
      if (p.ok && Math.abs(p.x - innerWidth / 2) < 60 + this.bannerW / 2 && p.y > b.top - 50 && p.y < b.bottom + 70) { this.banner.classList.add('low'); this.bannerFresh = false; }
    }
    const now = view.time; let used = 0, peek = false; const f = this.signs; f.begin();
    if (now >= this.measureAt) { this.measureAt = now + 0.4; this.measure(); }
    for (let i = 0; i < r.snakes.length && used < LABELS; i++) {
      if (!view.snakes.shown[i]) continue;
      const s = r.snakes[i]!; if (s.kind === 'boss' || s.kind === 'minion') continue;
      const l = this.labels[used]!;
      view.project(view.snakes.headX[i]!, view.snakes.headY[i]! + s.radius * (r.kingId === i ? 2.5 : 1.7), view.snakes.headZ[i]!, p);
      if (!p.ok || p.x < -80 || p.y < -60 || p.x > innerWidth + 80 || p.y > innerHeight + 60) continue;
      if (i === meId && s.coilTarget >= 0) continue; // the prey sits where your own label would be; your size is in the corner
      const sign = s.kind === 'wave' && s.answer >= 0 && s.answer < 6;
      if (sign) { f.want(s.answer, p.x, p.y); this.signLabel[s.answer] = used; this.signSnake[s.answer] = i; }
      else { // labels never mix with the panels: a bigger snake's label moves below them, which turn glassy; the others wait
        const z = this.zones, half = 30 * this.fs, high = 40 * this.fs; let foot = 0, side = false;
        for (let k = 0; k < 16; k += 4) if (p.x + half > z[k]! && p.x - half < z[k + 2]! && p.y > z[k + 1]! && p.y - high < z[k + 3]!) { foot = Math.max(foot, z[k + 3]!); side ||= k === 0 || k === 8; }
        if (foot > 0) { if (i !== meId && s.size >= me.size * 1.05) { peek ||= side; p.y = foot + high + 2; } else continue; }
      }
      used++;
      if (!sign) { l.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; if (l.el.style.visibility) l.el.style.visibility = ''; }
      const fresh = l.id !== i; if (fresh) { l.id = i; l.el.style.display = ''; l.next = 0; }
      if (now < l.next) continue;
      l.next = now + 0.18;
      if (s.kind === 'wave') {
        const a = this.answers[s.answer]; const kind = 'tag wave' + (s.hostile ? ' hostile' : '');
        if (l.kind !== kind + s.answer) { l.kind = kind + s.answer; l.el.className = kind; l.name.innerHTML = a ? `<svg viewBox="0 0 48 48">${a.svg}</svg>` : ''; l.size.textContent = a?.word ?? ''; l.text = ''; f.w = Math.max(f.w, l.el.offsetWidth + 6); f.h = Math.max(f.h, l.el.offsetHeight + 6); }
        continue;
      }
      const ratio = s.size / me.size, kind = i === meId ? 'me' : ratio >= 1.05 ? 'danger' : ratio <= 1 / 1.05 ? 'food' : 'even';
      const bot = s.kind === 'bot', cls = `tag ${kind}${bot ? ' bot' : ''}`;
      if (l.kind !== cls || fresh) { l.kind = cls; l.el.className = cls; l.name.textContent = i === meId ? '' : s.name; }
      const t = shortNumber(s.size * r.scale); if (t !== l.text) { l.text = t; l.size.textContent = t; }
    }
    this.drawSigns(view, meId, dt);
    if (peek !== this.peeking) { this.peeking = peek; this.root.classList.toggle('peek', peek); }
    for (let i = used; i < LABELS; i++) { const l = this.labels[i]!; if (l.id !== -1) { l.id = -1; l.kind = ''; l.text = ''; l.el.style.display = 'none'; } }

    // arrows at the edge: bigger snakes just outside the picture that are coming this way
    let w = 0;
    if (r.phase === 'arena') for (let i = 0; i < r.snakes.length && w < 3; i++) {
      const s = r.snakes[i]!; if (!s.alive || s.leaving || i === meId || s.size < me.size * 1.05 || (s.kind !== 'bot' && s.kind !== 'player')) continue;
      const dx = me.x - s.x, dy = me.y - s.y, d = Math.hypot(dx, dy); if (d > 34 || Math.cos(s.heading - Math.atan2(dy, dx)) < 0.5) continue;
      view.project(s.x, 0.8, s.y, p); if (p.ok && p.x > 6 && p.x < innerWidth - 6 && p.y > 6 && p.y < innerHeight - 6) continue;
      this.point(this.warns[w++]!, p, 1.35 - d / 60);
    }
    if (r.phase === 'boss' && r.boss && !r.boss.snake.hidden && r.boss.snake.alive) { // the boss's head is out of the picture: point at it
      const s = r.boss.snake; view.project(s.x, 1, s.y, p);
      if (!(p.ok && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight)) this.point(this.warns[w++]!, p, 1.4);
    }
    for (; w < 3; w++) this.warns[w]!.classList.remove('on');

    // coil: progress ring over the prey, or an arrow to the thin point when you are the prey
    const coil = me.coiledBy >= 0 ? r.snakes[me.coiledBy]! : null, prey = me.windingTarget >= 0 ? r.snakes[me.windingTarget]! : null;
    if (coil || (prey && prey.alive)) {
      const o = coil ? me : prey!; view.project(view.snakes.headX[o.id]!, 0.8, view.snakes.headZ[o.id]!, p);
      const k = coil ? 1 : me.coilTarget >= 0 ? Math.min(1, me.coilTime) : me.winding * 0.98, R = Math.max(54, (o.radius * 3.4 * innerHeight) / view.cameraDist / 0.65);
      this.coilRing.style.display = ''; this.coilRing.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      this.coilRing.style.setProperty('--k', String(1 - k)); this.coilRing.style.setProperty('--r', R.toFixed(0) + 'px');
      this.coilRing.className = 'hud-coil ' + (coil ? 'caught' : me.coilTarget >= 0 ? (me.coilTime >= 1 ? 'tight' : 'closing') : 'building');
      if (coil) this.coilRing.style.setProperty('--a', (coil.coilThin + Math.PI / 2).toFixed(2) + 'rad');
      setText(this.coilText, coil ? 'Dash at the arrow!' : ''); this.coilText.style.transform = `translate(${p.x.toFixed(0)}px,${(p.y + R + 14).toFixed(0)}px) translate(-50%,0)`; this.coilText.style.display = coil ? '' : 'none';
    } else if (this.coilRing.style.display !== 'none') { this.coilRing.style.display = 'none'; this.coilText.style.display = 'none'; }

    this.vig = Math.max(0, this.vig - dt * 1.6); this.vignette.style.opacity = this.vig.toFixed(2);
    this.stick.style.display = stick.on ? '' : 'none';
    if (stick.on !== this.thumb) { this.thumb = stick.on; this.hint.style.bottom = stick.on && stick.y > innerHeight * 0.45 && Math.abs(stick.x - innerWidth / 2) < 230 ? `${Math.min(innerHeight * 0.62, innerHeight - stick.y + 92).toFixed(0)}px` : ''; }
    if (stick.on) { this.stick.style.transform = `translate(${stick.x}px,${stick.y}px)`; (this.stick.firstChild as HTMLElement).style.transform = `translate(${stick.dx}px,${stick.dy}px)`; }
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.1;
    const txt = shortNumber(this.shownSize * r.scale); if (txt !== this.lastSize) { this.lastSize = txt; this.size.textContent = txt; }
    this.crownTag.style.display = r.kingId === meId && (r.phase === 'arena') ? '' : 'none';
    setText(this.combo, me.combo > 4 ? `Combo ${me.combo}` : '');
    this.combo.className = 'hud-combo' + (me.combo >= 20 ? ' max' : '');
    this.drawTop(r, me); this.drawMap(r, meId);
  }

  private drawTop(r: HudRound, me: Snake): void {
    const fighting = r.phase === 'boss' && r.boss;
    const left = r.phase === 'arena' ? r.arenaSeconds - r.clock : r.phase === 'boss' ? ARENA.bossSeconds - r.clock : r.phase === 'countdown' ? r.arenaSeconds : 0;
    setText(this.timer, r.phase === 'gate' ? 'Boss!' : `${Math.floor(Math.max(0, Math.ceil(left)) / 60)}:${String(Math.max(0, Math.ceil(left)) % 60).padStart(2, '0')}`);
    this.timer.className = 'hud-time' + (left < 10.5 && r.phase !== 'gate' ? ' hurry' : '');
    const solo = r.cfg.mode === 'solo', over = r.phase === 'over';
    this.timer.style.display = over ? 'none' : '';
    this.goal.style.display = this.goalText.style.display = solo && !fighting && !over ? '' : 'none'; this.boss.style.display = fighting ? '' : 'none';
    if (fighting) {
      const b = r.boss!, k = b.snake.size / r.bossRel;
      setText(this.bossName, r.bossDef.name); this.bossBar.style.width = `${Math.max(0, k * 100).toFixed(1)}%`; this.bossMark.style.left = `${Math.min(100, (me.size / r.bossRel) * 100).toFixed(1)}%`;
      this.boss.classList.toggle('rage', b.raging); this.boss.classList.toggle('ready', b.ready);
      setText(this.bossSize, b.ready ? 'Now eat it!' : `${shortNumber(b.snake.size * r.scale)} · get it below ${shortNumber(me.size * r.scale)}`);
    } else if (solo) {
      const k = me.size / r.bossRel; this.bar.style.width = `${Math.min(100, k * 100).toFixed(1)}%`; this.mark.style.left = '50%'; this.goal.classList.toggle('full', k >= 1); this.goal.classList.toggle('half', k >= 0.5);
      setText(this.goalText, `Boss ${shortNumber(r.bossRel * r.scale)}`);
    }
    this.list.style.display = fighting || r.phase === 'gate' || (over && solo) ? 'none' : ''; this.map.style.display = fighting || over ? 'none' : '';
    const crown = !solo; this.rank.length = 0;
    for (const s of r.snakes) if ((s.alive || crown) && (s.kind === 'bot' || s.kind === 'player') && s.name) this.rank.push(s);
    this.rank.sort(crown ? (a, b) => b.crownTime - a.crownTime || b.size - a.size : (a, b) => b.size - a.size);
    const mine = this.rank.indexOf(me);
    const shown = innerHeight <= 460 ? 3 : innerWidth < 560 ? 4 : 5;
    for (let i = 0; i < 5; i++) {
      const row = this.rows[i]!, at = i === shown - 1 && mine > i ? mine : i, s = i < shown ? this.rank[at] : undefined;
      if (!s) { row.li.style.display = 'none'; continue; }
      row.li.style.display = ''; row.li.className = (s === me ? 'me' : '') + (s.id === r.kingId ? ' king' : '');
      row.li.dataset.n = String(at + 1); setText(row.n, s === me ? 'You' : s.name); setText(row.s, crown ? `${Math.floor(s.crownTime)}s` : shortNumber(s.size * r.scale));
    }
  }

  /** Puts an arrow at the edge of the picture, toward something outside it. */
  private point(e: HTMLElement, p: { x: number; y: number; ok: boolean }, scale: number): void {
    const cx = innerWidth / 2, cy = innerHeight / 2, ex = (p.ok ? p.x - cx : cx - p.x) || 1, ey = (p.ok ? p.y - cy : cy - p.y) || 1, k = Math.min((cx - 24) / Math.abs(ex), (cy - 24) / Math.abs(ey));
    e.style.transform = `translate(${(cx + ex * k).toFixed(0)}px,${(cy + ey * k).toFixed(0)}px) rotate(${Math.atan2(ey, ex).toFixed(2)}rad) scale(${scale.toFixed(2)})`; e.classList.add('on');
  }

  private readonly signs = new SignField(); private readonly signLabel = new Uint8Array(6); private readonly signSnake = new Uint8Array(6);
  private readonly leads = Array.from({ length: 6 }, () => h('i.hud-lead')); private leading = false; private bannerW = 0;
  /** The answers above the riddle snakes, each with a line down to its own snake. */
  private drawSigns(view: GameView, meId: number, dt: number): void {
    const f = this.signs, z = this.zones, p = this.p; let any = false;
    for (let k = 0; k < 16; k += 4) f.wall(z[k]!, z[k + 1]!, z[k + 2]!, z[k + 3]! + 6);
    if (this.dash.offsetWidth) { const d = this.dash.offsetWidth; f.wall(innerWidth - 20 - d, innerHeight - 24 - d, innerWidth, innerHeight); }
    if (this.bannerTimer > 0) { const b = this.banner; f.wall((innerWidth - this.bannerW) / 2, b.offsetTop, (innerWidth + this.bannerW) / 2, b.offsetTop + b.offsetHeight); }
    view.project(view.snakes.headX[meId]!, 0.8, view.snakes.headZ[meId]!, p); if (p.ok) f.wall(p.x - 26, p.y - 26, p.x + 26, p.y + 26);
    f.step(Math.min(dt, 0.1), innerWidth, innerHeight);
    for (let a = 0; a < 6; a++) {
      const lead = this.leads[a]!; if (!f.active(a)) { if (this.leading) lead.style.opacity = '0'; continue; }
      any = true; const e = this.labels[this.signLabel[a]!]!.el, x = f.x[a]!, y = f.y[a]!, on = f.on[a] === 1, i = this.signSnake[a]!;
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; e.style.visibility = on ? '' : 'hidden';
      view.project(view.snakes.headX[i]!, 0.9, view.snakes.headZ[i]!, p);
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (!on || !p.ok || d < 30) { lead.style.opacity = '0'; continue; }
      lead.style.opacity = '1'; lead.style.width = `${d.toFixed(0)}px`; lead.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    }
    this.leading = any;
  }

  private drawMap(r: HudRound, meId: number): void {
    const c = this.ctx, W = 208, k = (W / 2 - 8) / ARENA.radius, me = r.snakes[meId]!;
    c.clearRect(0, 0, W, W); c.save(); c.translate(W / 2, W / 2);
    c.beginPath(); c.arc(0, 0, r.edge * k + 3, 0, 7); c.fillStyle = 'rgba(255,244,220,.82)'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#2B1D14'; c.stroke();
    for (const s of r.snakes) {
      if (!s.alive || s.id === meId || s.kind === 'boss') continue;
      const x = s.x * k, y = s.y * k, q = Math.min(11, 3 + s.radius * 3.6);
      if (s.kind === 'wave') { c.fillStyle = '#8A4FD0'; c.fillRect(x - 6, y - 6, 12, 12); continue; }
      c.beginPath();
      if (s.size > me.size * 1.05) { c.fillStyle = dangerColor; c.moveTo(x, y - q * 1.2); c.lineTo(x + q, y + q * 0.8); c.lineTo(x - q, y + q * 0.8); } else { c.fillStyle = safeColor; c.arc(x, y, q * 0.7, 0, 7); }
      c.fill();
    }
    const g = r.food.golden; if (g >= 0) { c.fillStyle = '#FFB627'; c.strokeStyle = '#2B1D14'; c.lineWidth = 3; c.beginPath(); c.arc(r.food.x[g]! * k, r.food.y[g]! * k, 9, 0, 7); c.fill(); c.stroke(); }
    if (me.alive) { c.save(); c.translate(me.x * k, me.y * k); c.rotate(me.heading); c.fillStyle = '#F2542D'; c.strokeStyle = '#2B1D14'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 0); c.lineTo(-9, 9); c.lineTo(-4, 0); c.lineTo(-9, -9); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    if (r.kingId >= 0 && r.phase === 'arena') { const s = r.snakes[r.kingId]!, x = s.x * k, y = s.y * k - 15; c.fillStyle = '#FFB627'; c.strokeStyle = '#2B1D14'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - 10, y + 6); c.lineTo(x - 11, y - 6); c.lineTo(x - 4, y); c.lineTo(x, y - 9); c.lineTo(x + 4, y); c.lineTo(x + 11, y - 6); c.lineTo(x + 10, y + 6); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  }
  setEclipse(k: number, x: number, y: number): void { this.dark.style.opacity = String(k); if (k > 0) { this.dark.style.setProperty('--x', x.toFixed(0) + 'px'); this.dark.style.setProperty('--y', y.toFixed(0) + 'px'); } }
}
let dangerColor = '#D7263D', safeColor = '#2F9E77';
export function setMapColors(danger: string, safe: string): void { dangerColor = danger; safeColor = safe; }
