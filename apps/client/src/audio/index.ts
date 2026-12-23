import { AudioEngine } from './engine.ts';
import type { MusicMood, SfxId, SfxOptions } from './types.ts';

export type { MusicMood, SfxId, SfxOptions } from './types.ts';

const TIMER_MS = 90;
/** A context needs a moment to start; the tap that unlocks it should still be heard. */
const START_MS = 400;

/**
 * All sound of the game, made in code. Contract:
 * - no AudioContext exists before `unlock()`, which belongs in every tap/key handler (safe to call repeatedly);
 * - state set earlier (volumes, music, loops) is remembered and applied on unlock; `play` before unlock is dropped;
 * - `update` may be called every frame; a slow timer covers screens without a frame loop.
 */
export class GameAudio {
  private engine: AudioEngine | null = null;
  private live: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private hidden = false;
  private failed = false;
  private unlockedAt = -Infinity;
  private music = 0.7;
  private effects = 0.9;
  private mood: MusicMood = 'none';
  private biome = 0;
  private dash = false;
  private dashSize = 0;
  private coil = 0;
  private heart = 0;

  /** Nothing may sound or even create an AudioContext before this, called in the first tap/key handler. */
  unlock(): void {
    if (this.failed) return;
    if (this.live) {
      // iOS stops the context after calls and app switches; any later tap brings it back.
      if (!this.hidden && this.live.state !== 'running') void this.live.resume().catch(() => undefined);
      return;
    }
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.live = ctx;
      this.unlockedAt = performance.now();
      this.engine = new AudioEngine(ctx);
    } catch {
      // No audio device or audio blocked: the game goes on without sound.
      this.failed = true;
      return;
    }
    if (this.hidden) void this.live.suspend().catch(() => undefined);
    else void this.live.resume().catch(() => undefined);
    this.engine.setVolumes(this.music, this.effects);
    this.engine.setMusic(this.mood, this.biome);
    this.engine.setDash(this.dash, this.dashSize);
    this.engine.setCoilTension(this.coil);
    this.engine.setHeartbeat(this.heart);
    this.startTimer();
  }

  /** 0..1 */
  setVolumes(music: number, effects: number): void {
    this.music = music;
    this.effects = effects;
    this.engine?.setVolumes(music, effects);
  }

  play(id: SfxId, o?: SfxOptions): void {
    if (!this.live || this.hidden) return;
    if (this.live.state === 'running' || performance.now() - this.unlockedAt < START_MS) this.engine?.play(id, o);
  }

  /** Idempotent. Changes wait for the bar line, except the boss gate, victory, defeat and silence. */
  setMusic(mood: MusicMood, biome: number): void {
    if (mood === this.mood && biome === this.biome) return;
    this.mood = mood;
    this.biome = biome;
    this.engine?.setMusic(mood, biome);
  }

  setDash(on: boolean, size: number): void {
    this.dash = on;
    this.dashSize = size;
    this.engine?.setDash(on, size);
  }

  /** 0..1, 0 = off */
  setCoilTension(level: number): void {
    if (level === this.coil) return;
    this.coil = level;
    this.engine?.setCoilTension(level);
  }

  /** 0..1, 0 = off */
  setHeartbeat(level: number): void {
    if (level === this.heart) return;
    this.heart = level;
    this.engine?.setHeartbeat(level);
  }

  /** Tab hidden. */
  suspend(): void {
    this.hidden = true;
    this.stopTimer();
    if (this.live?.state === 'running') void this.live.suspend().catch(() => undefined);
  }

  /** Tab shown. */
  resume(): void {
    this.hidden = false;
    if (!this.live) return;
    void this.live.resume().catch(() => undefined);
    this.startTimer();
  }

  /** Once a frame. */
  update(_nowSeconds: number): void {
    if (this.live?.state === 'running') this.engine?.tick();
  }

  private startTimer(): void {
    this.timer ??= setInterval(() => this.update(0), TIMER_MS);
  }

  private stopTimer(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
}
