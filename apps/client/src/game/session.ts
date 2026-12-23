import { DT, RIDDLES, ANSWER_ICONS, type RiddleDef } from '@snake/content';
import { Round, type RoundConfig, type Outcome } from '@snake/sim';
import type { GameAudio, MusicMood } from '../audio/index.ts';
import type { GameView } from '../render/view.ts';
import type { Hud } from '../ui/hud.ts';
import type { Input } from './input.ts';
import { Tempo, playEvent, type FxContext } from './effects.ts';

export interface SessionDeps { view: GameView; hud: Hud; audio: GameAudio; input: Input; buzz: (ms: number | number[]) => void }
export interface RiddlePick { def: RiddleDef; /** order[i] = which answer wave snake i carries */ order: number[] }
const MAX_CATCH_UP = 4;

/** Runs one offline round: fixed 30 Hz steps, interpolated drawing, effects and music. */
export class Session {
  readonly round: Round;
  readonly tempo = new Tempo();
  readonly riddle: RiddlePick | null;
  paused = false; frozen = false; speed = 1;
  steps = 0;
  private acc = 0; private readonly ctx: FxContext; private readonly inputs = [{ angle: Number.NaN, dash: false }]; private readonly p = { x: 0, y: 0, ok: true };
  private overFor = 0; private done = false; private wasPhase = ''; private hinted = new Set<string>();
  private readonly d: SessionDeps; private readonly onOver: (o: Outcome, r: Round) => void;
  constructor(d: SessionDeps, cfg: RoundConfig, riddle: RiddlePick | null, onOver: (o: Outcome, r: Round) => void) {
    this.d = d; this.onOver = onOver; this.riddle = riddle;
    this.round = new Round(riddle ? { ...cfg, riddle: { choices: riddle.order.length, correct: riddle.order.indexOf(0) } } : cfg);
    this.ctx = { view: d.view, hud: d.hud, audio: d.audio, tempo: this.tempo, meId: 0, buzz: d.buzz };
    d.view.focusId = 0; d.view.load(this.round, cfg.seed); d.hud.reset(); d.input.reset(); d.input.enabled = true; d.hud.online = false;
    d.hud.answers = riddle ? riddle.order.map((i) => ANSWER_ICONS.find((a) => a.id === riddle.def.answers[i])!) : [];
    d.hud.showRiddle(RIDDLES[0]!, [], 'off');
  }
  step(): void {
    const r = this.round, i = this.d.input.poll();
    this.inputs[0] = i; r.step(this.inputs); this.steps++;
    for (let k = 0; k < r.events.count; k++) { const e = r.events.items[k]!; playEvent(e, r, this.ctx); this.onEvent(e.type); }
  }
  private onEvent(t: string): void {
    const { hud, audio } = this.d, r = this.round;
    if (t === 'phase' && r.phase !== this.wasPhase) {
      this.wasPhase = r.phase;
      if (r.phase === 'arena') { audio.play('go'); }
      if (r.phase === 'gate') { hud.say('Something is coming...', 'bad', 3, `World ${r.world.toLocaleString('en-US')}`); this.d.view.addShake(0.6); }
    }
    if (t === 'bossEnter') hud.say(r.bossDef.name, 'bad', 2.6, r.bossDef.title);
    if (this.riddle) { if (t === 'riddle') hud.showRiddle(this.riddle.def, this.riddle.order, 'read'); else if (t === 'riddleWave') setTimeout(() => { if (r.riddleState === 'wave') hud.showRiddle(this.riddle!.def, this.riddle!.order, 'pick'); }, 3000); else if (t === 'riddleRight' || t === 'riddleWrong' || t === 'riddleGone' || (t === 'phase' && r.phase !== 'arena')) hud.showRiddle(this.riddle.def, [], 'off'); }
  }
  /** One short line, once, and only if the player has not done it yet. */
  hint(id: string, text: string): void { if (!this.hinted.has(id)) { this.hinted.add(id); this.d.hud.tip(text); } }

  frame(dt: number): void {
    const { view, hud, input, audio } = this.d, r = this.round, t = this.tempo;
    if (!this.paused && !this.frozen) {
      let k = this.speed;
      if (t.freeze > 0) { t.freeze -= dt; k = 0; } else if (t.slowFor > 0) { t.slowFor -= dt; k *= t.slow; }
      this.acc += Math.min(dt, 0.25) * k;
      let n = 0; const cap = MAX_CATCH_UP * Math.max(1, this.speed);
      while (this.acc >= DT && n < cap) { this.step(); this.acc -= DT; n++; }
      if (this.acc > DT) this.acc = 0;
      if (r.phase === 'over' && !this.done) { this.overFor += dt; if (this.overFor > (r.outcome!.win ? 2.6 : 1.5) / Math.max(1, this.speed)) { this.done = true; this.d.input.enabled = false; this.onOver(r.outcome!, r); } }
    }
    const alpha = this.paused || this.frozen ? 1 : Math.min(1, this.acc / DT), me = r.snakes[0]!;
    view.render(alpha, this.paused ? 0 : dt * (t.slowFor > 0 ? Math.max(0.35, t.slow) : 1));
    view.project(view.snakes.headX[0]!, 0.8, view.snakes.headZ[0]!, this.p); input.headX = this.p.x; input.headY = this.p.y;
    hud.update(r, view, 0, dt, input.stick);
    hud.setEclipse(r.modifier === 'eclipse' && r.phase === 'boss' ? 1 : 0, this.p.x, this.p.y);
    audio.setMusic(this.mood(), r.biomeIndex);
    audio.setDash(me.alive && me.dashing && !this.paused, Math.min(1, me.radius / 2));
    audio.setCoilTension(me.alive && !this.paused ? (me.coilTarget >= 0 ? 0.55 + 0.45 * Math.min(1, me.coilTime) : me.coiledBy >= 0 ? 0.8 : me.winding * 0.5) : 0);
  }
  private mood(): MusicMood {
    const r = this.round;
    if (r.phase === 'over') return r.outcome!.win ? 'victory' : 'defeat';
    if (r.phase === 'gate') return 'gate';
    if (r.phase === 'boss') return r.boss?.raging ? 'rage' : 'boss';
    if (r.kingId === 0) return 'king';
    const me = r.snakes[0]!;
    for (let i = 1; i < r.waveBase; i++) { const s = r.snakes[i]!; if (s.alive && s.size > me.size * 1.05 && (s.x - me.x) ** 2 + (s.y - me.y) ** 2 < 196) return 'hunted'; }
    return 'calm';
  }
}
