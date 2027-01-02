import { COIL, DT } from '@snake/content';
import { Round, type PlayerInput, type RoundConfig, type Outcome, type SimEvent } from '@snake/sim';
import type { GameAudio, MusicMood } from '../audio/index.ts';
import type { GameView } from '../render/view.ts';
import type { Hud } from '../ui/hud.ts';
import type { Input } from './input.ts';
import { Moves } from './keep.ts';
import { Tempo, playEvent, type FxContext } from './effects.ts';
import { newTally } from './progress.ts';

export interface SessionDeps { view: GameView; hud: Hud; audio: GameAudio; input: Input; buzz: (ms: number | number[]) => void }
const MAX_CATCH_UP = 4;

/** Runs one offline round: fixed 30 Hz steps, interpolated drawing, effects and music. */
export class Session {
  readonly round: Round;
  readonly tempo = new Tempo();
  paused = false; frozen = false; speed = 1;
  steps = 0;
  readonly tally = newTally();
  private acc = 0; private readonly ctx: FxContext; private readonly inputs = [{ angle: Number.NaN, dash: false }]; private readonly p = { x: 0, y: 0, ok: true };
  /** everything the player did, see keep.ts */
  readonly moves: Moves;
  private overFor = 0; private done = false; private wasPhase = ''; private hinted = new Set<string>();
  private readonly d: SessionDeps; private readonly onOver: (o: Outcome, r: Round) => void;
  constructor(d: SessionDeps, cfg: RoundConfig, onOver: (o: Outcome, r: Round) => void, before = new Moves()) {
    this.moves = before; this.d = d; this.onOver = onOver;
    this.round = new Round(cfg);
    // A kept round is played again without picture or sound up to where it was.
    for (const n = before.count; this.steps < n; ) { Moves.read(before.at(this.steps), this.inputs[0]!); this.run(this.inputs[0]!); }
    this.wasPhase = this.steps ? this.round.phase : '';
    this.ctx = { view: d.view, hud: d.hud, audio: d.audio, tempo: this.tempo, meId: 0, buzz: d.buzz };
    d.view.focusId = 0; d.view.load(this.round, cfg.seed); d.hud.reset(); d.input.reset(); d.input.enabled = true; d.hud.online = false;
  }
  step(): void {
    const r = this.round, i = this.d.input.poll();
    this.moves.add(i); this.run(i);
    for (let k = 0; k < r.events.count; k++) { const e = r.events.items[k]!; playEvent(e, r, this.ctx); this.onEvent(e.type); }
  }
  private run(i: PlayerInput): void {
    const r = this.round; this.inputs[0] = i; r.step(this.inputs); this.steps++;
    for (let k = 0; k < r.events.count; k++) this.count(r.events.items[k]!);
    this.tally.bestCombo = Math.max(this.tally.bestCombo, r.snakes[0]!.combo);
  }
  private count(e: SimEvent): void {
    if (e.type === 'bossStun') this.tally.bossStuns++; if (e.a !== 0) return; const t = this.tally;
    switch (e.type) { case 'crown': t.crowns++; break; case 'coilClose': if (e.b >= 0 && this.round.snakes[e.b]!.size >= this.round.snakes[0]!.size * 3) t.bigCoils++; break; case 'coilBreak': t.escapes++; break; case 'near': t.nears++; break; case 'bump': t.bumps++; break; case 'dash': t.dashes++; break; default: }
  }
  private onEvent(t: string): void {
    const { hud, audio } = this.d, r = this.round;
    if (t === 'phase' && r.phase !== this.wasPhase) {
      this.wasPhase = r.phase;
      if (r.phase === 'arena') audio.play('go');
      if (r.phase === 'over' && r.cfg.mode === 'crown') { let best = r.snakes[0]!; for (const x of r.snakes) if (x.crownTime > best.crownTime) best = x; hud.say(best.id === 0 ? 'You win!' : `${best.name} wins!`, 'gold', 2, 'Longest with the crown'); }
      if (r.phase === 'gate') { hud.say('Something is coming...', 'bad', 3, `World ${r.world.toLocaleString('en-US')}`); this.d.view.addShake(0.6); }
    }
    if (t === 'bossEnter') hud.say(r.bossDef.name, 'bad', 1.5, r.bossDef.title, r.boss && r.boss.snake.y > r.snakes[0]!.y ? 'mid' : 'low');
  }
  /** Set for a player's first rounds: short tips at the moment they help. */
  teach = false; /** the very first round also explains steering */ first = false; private dashed = false;
  private tips(): void {
    const r = this.round, me = r.snakes[0]!; if (!this.teach || !me.alive || me.brain === 'pilot') return; if (me.dashing) this.dashed = true;
    const touch = matchMedia('(any-pointer: coarse)').matches;
    if (r.phase === 'countdown') { if (this.first) this.hint('steer', touch ? 'Slide your thumb to steer' : 'Move the mouse to steer', 2.6); }
    else if (r.phase === 'arena') {
      const t = r.tick * DT; if (t > 9) this.hint('eat', 'Eat snakes smaller than you. Run from bigger ones'); if (t > 20 && !this.dashed) this.hint('dash', touch ? 'Hold the bolt to dash' : 'Hold Space or the mouse button to dash'); if (t > 38 && me.length > COIL.minLength) this.hint('coil', 'Dash in a circle around a bigger snake to trap it');
    } else if (r.phase === 'boss' && r.boss) { if (r.boss.state === 'warn') this.hint('warn', 'Leave the marked ground'); if (r.boss.exposed) this.hint('weak', 'Bite the glowing spots'); }
  }
  /** One short line, once, and only if the player has not done it yet. */
  hint(id: string, text: string, seconds?: number): void { if (!this.hinted.has(id)) { this.hinted.add(id); this.d.hud.tip(text, seconds); } }

  frame(dt: number): void {
    const { view, hud, input, audio } = this.d, r = this.round, t = this.tempo;
    if (!this.paused && !this.frozen) {
      let k = this.speed;
      if (t.freeze > 0) { t.freeze -= dt; k = 0; } else if (t.slowFor > 0) { t.slowFor -= dt; k *= t.slow; }
      this.acc += Math.min(dt, 0.25) * k;
      let n = 0; const cap = MAX_CATCH_UP * Math.max(1, this.speed);
      while (this.acc >= DT && n < cap) { this.step(); this.acc -= DT; n++; }
      if (this.acc > DT) this.acc = 0;
      if (r.phase === 'over' && !this.done) { this.overFor += dt; if (this.overFor > (r.outcome!.win ? 2.6 : 1.4) / Math.max(1, this.speed)) { this.done = true; this.d.input.enabled = false; this.onOver(r.outcome!, r); } }
    }
    const alpha = this.paused || this.frozen ? 1 : Math.min(1, this.acc / DT), me = r.snakes[0]!;
    view.render(alpha, this.paused ? 0 : dt * (t.slowFor > 0 ? Math.max(0.35, t.slow) : 1));
    view.project(view.snakes.headX[0]!, 0.8, view.snakes.headZ[0]!, this.p); input.headX = this.p.x; input.headY = this.p.y;
    this.tips(); hud.update(r, view, 0, dt, input.stick);
    hud.setEclipse(r.modifier === 'eclipse' && r.phase === 'boss' ? 1 : 0, this.p.x, this.p.y);
    audio.setMusic(this.mood(), r.biomeIndex);
    audio.setDash(me.alive && me.dashing && !this.paused, Math.min(1, me.radius / 2));
    audio.setCoilTension(me.alive && !this.paused ? (me.coilTarget >= 0 ? 0.55 + 0.45 * Math.min(1, me.coilTime) : me.coiledBy >= 0 ? 0.8 : me.winding * 0.5) : 0);
  }
  dispose(): void { this.d.audio.setDash(false, 0); this.d.audio.setCoilTension(0); this.d.input.enabled = false; }
  private mood(): MusicMood {
    const r = this.round;
    if (r.phase === 'over') return r.outcome!.win ? 'victory' : 'defeat';
    if (r.phase === 'gate') return 'gate';
    if (r.phase === 'boss') return r.boss?.raging ? 'rage' : 'boss';
    if (r.kingId === 0) return 'king';
    const me = r.snakes[0]!;
    for (let i = 1; i < r.regulars; i++) { const s = r.snakes[i]!; if (s.alive && s.size > me.size * 1.05 && (s.x - me.x) ** 2 + (s.y - me.y) ** 2 < 196) return 'hunted'; }
    return 'calm';
  }
}
