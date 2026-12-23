/** Runs one online round on screen. Same shape as game/session.ts, so the app can swap one for the other. */
import type { MusicMood } from '../audio/index.ts';
import { Tempo, playEvent, type FxContext } from '../game/effects.ts';
import type { SessionDeps } from '../game/session.ts';
import type { NetClient, NetResult } from './client.ts';
import type { NetRound } from './net-round.ts';

const IDLE = { angle: Number.NaN, dash: false };

export class NetSession {
  readonly round: NetRound;
  /** Effects may ask for a freeze or slow motion; the arena waits for nobody, so both are ignored here. */
  readonly tempo = new Tempo();
  /** no effect online, kept so that callers can treat both sessions alike */
  paused = false; frozen = false; speed = 1;
  private readonly d: SessionDeps; private readonly client: NetClient; private readonly onOver: (r: NetResult) => void;
  private readonly ctx: FxContext; private readonly p = { x: 0, y: 0, ok: true };
  private overAt = 0; private done = false; private wasPhase = ''; private wasLost = false; private wasAlive = true;

  /** Call when `client.onRound` fires (client.round is set). `onOver` comes about two seconds after the end of the round. */
  constructor(d: SessionDeps, client: NetClient, onOver: (r: NetResult) => void) {
    const r = client.round; if (!r) throw new Error('NetSession needs a running round');
    this.d = d; this.client = client; this.onOver = onOver; this.round = r;
    this.ctx = { view: d.view, hud: d.hud, audio: d.audio, tempo: this.tempo, meId: r.meId, buzz: d.buzz };
    d.view.focusId = r.meId; d.view.load(r, r.seed); d.hud.reset(); d.hud.online = true; d.hud.answers = []; d.input.reset(); d.input.enabled = true;
  }
  frame(dt: number): void {
    const { view, hud, input, audio } = this.d, r = this.round, t = this.tempo;
    r.frame(Math.min(dt, 0.25), this.done ? IDLE : input.poll());
    for (let k = 0; k < r.events.count; k++) playEvent(r.events.items[k]!, r, this.ctx);
    t.freeze = 0; t.slowFor = 0;
    if (r.phase !== this.wasPhase) { this.wasPhase = r.phase; if (r.phase === 'arena' && r.clock < 2) audio.play('go'); if (r.phase === 'over') hud.say(this.verdict(), 'gold', 2, 'Longest with the crown'); }
    const lost = this.client.state === 'reconnecting';
    if (lost !== this.wasLost) { this.wasLost = lost; hud.say(lost ? 'Reconnecting...' : 'Back in the game!', lost ? 'plain' : 'good', lost ? 15 : 1.2, lost ? 'A helper steers your snake' : ''); }
    const me = r.me;
    if (r.ready && me.alive !== this.wasAlive) { this.wasAlive = me.alive; if (!me.alive && r.phase === 'arena') hud.tip('Back in a moment with a fresh start', 2.6); }
    const over = this.client.result;
    if (r.phase === 'over' && !this.done && over) {
      const now = performance.now(); this.overAt ||= now;
      if (now - this.overAt > 1800) { this.done = true; input.enabled = false; this.onOver(over); }
    }
    // Everything already stands where it should be drawn, hence alpha 1.
    view.render(1, dt);
    view.project(view.snakes.headX[r.meId]!, 0.8, view.snakes.headZ[r.meId]!, this.p); input.headX = this.p.x; input.headY = this.p.y;
    hud.update(r, view, r.meId, dt, input.stick);
    audio.setMusic(this.mood(), r.biomeIndex);
    audio.setDash(me.alive && me.dashing, Math.min(1, me.radius / 2));
    audio.setCoilTension(me.alive ? (me.coilTarget >= 0 ? 0.55 + 0.45 * Math.min(1, me.coilTime) : me.coiledBy >= 0 ? 0.8 : me.winding * 0.5) : 0);
  }
  dispose(): void { this.d.audio.setDash(false, 0); this.d.audio.setCoilTension(0); this.d.input.enabled = false; }
  private verdict(): string {
    let best = this.round.snakes[0]!; for (const s of this.round.snakes) if (s.crownTime > best.crownTime) best = s;
    return best.id === this.round.meId ? 'You win!' : `${best.name} wins!`;
  }
  private mood(): MusicMood {
    const r = this.round, me = r.me;
    if (r.phase === 'over') return (this.client.result?.place ?? 9) <= 3 ? 'victory' : 'defeat';
    if (r.kingId === r.meId) return 'king';
    for (const s of r.snakes) if (s !== me && s.alive && s.size > me.size * 1.05 && (s.x - me.x) ** 2 + (s.y - me.y) ** 2 < 196) return 'hunted';
    return 'calm';
  }
}
