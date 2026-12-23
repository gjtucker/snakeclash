import { Bank } from './bank.ts';
import { sfxTrim } from './levels.ts';
import { CoilLoop, DashLoop, Heartbeat } from './loops.ts';
import { Mixer, type MixerOptions } from './mixer.ts';
import { MusicPlayer, type Layer } from './music.ts';
import { EFFECTS } from './sfx.ts';
import { fold, midiToFreq } from './theory.ts';
import { SFX_IDS, type MusicMood, type Random, type SfxId, type SfxOptions } from './types.ts';
import { Voice } from './voice.ts';

const MAX_VOICES = 18;
/** Notes are written this far ahead, long enough to survive a slow frame. */
const LOOKAHEAD = 0.32;

/** Everything here exists for tools/audio/check.ts; the game uses the defaults. */
export interface EngineOptions extends MixerOptions {
  solo?: Layer;
}

interface Playing {
  id: SfxId;
  prio: number;
  voice: Voice;
}

const clamp = (x: number, low: number, high: number): number => (x > low ? (x < high ? x : high) : low);
const INDEX = new Map<SfxId, number>(SFX_IDS.map((id, i) => [id, i]));

/** The whole sound system on any audio context, live or offline. */
export class AudioEngine {
  readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mixer: Mixer;
  private readonly music: MusicPlayer;
  private readonly dash: DashLoop;
  private readonly coil: CoilLoop;
  private readonly heart: Heartbeat;
  private readonly rnd: Random;
  private readonly lastAt = new Float64Array(SFX_IDS.length).fill(-1);
  private readonly playing: Playing[] = [];
  private silent = false;
  private warmedAt = -1;

  constructor(ctx: BaseAudioContext, rnd: Random = Math.random, options: EngineOptions = {}) {
    this.ctx = ctx;
    this.rnd = rnd;
    this.bank = new Bank(ctx, rnd);
    this.mixer = new Mixer(ctx, this.bank, options);
    this.music = new MusicPlayer(ctx, this.bank, this.mixer, rnd, options.solo);
    this.dash = new DashLoop(ctx, this.bank, this.mixer);
    this.coil = new CoilLoop(ctx, this.bank, this.mixer);
    this.heart = new Heartbeat(ctx, this.bank, this.mixer, rnd);
    // The first bites must not wait for their instruments.
    this.bank.want('marimba', 55, 92);
    this.bank.want('kalimba', 60, 100);
    this.bank.want('glock', 72, 92);
    for (const d of ['wood', 'rim', 'tick', 'dum'] as const) this.bank.wantDrum(d);
  }

  setVolumes(music: number, effects: number): void {
    const m = clamp(music, 0, 1);
    const e = clamp(effects, 0, 1);
    this.music.muted = m === 0;
    this.silent = e === 0;
    this.mixer.setVolumes(m, e);
  }

  play(id: SfxId, o?: SfxOptions): void {
    if (this.silent) return;
    const index = INDEX.get(id);
    if (index === undefined) return;
    const effect = EFFECTS[id];
    const now = this.ctx.currentTime;
    const last = this.lastAt[index] ?? -1;
    if (last >= 0 && now - last < effect.gap) return;
    if (!this.makeRoom(id, effect.prio, effect.max)) return;
    this.lastAt[index] = now;

    const size = clamp(o?.size ?? 0, 0, 1);
    const boss = clamp(Math.floor(o?.voice ?? 0), 0, 5);
    const shape = { step: Math.max(0, Math.floor(o?.step ?? 0)), size, voice: boss };
    const gain = clamp(o?.volume ?? 1, 0, 2) * sfxTrim(id, id.startsWith('boss') ? boss : -1) * (0.94 + this.rnd() * 0.12);
    if (gain <= 0.001) return;
    const voice = new Voice(this.ctx, this.bank, this.mixer, this.rnd, this.music.key, gain, o?.pan ?? 0, effect.room, effect.drive ?? 0);
    effect.make(voice, shape);
    const entry: Playing = { id, prio: effect.prio, voice };
    this.playing.push(entry);
    voice.onDone = () => {
      const i = this.playing.indexOf(entry);
      if (i >= 0) this.playing.splice(i, 1);
    };
    if (effect.duck) this.mixer.duck(effect.duck[0], effect.duck[1], now);
  }

  setMusic(mood: MusicMood, biome: number): void {
    this.music.set(mood, biome);
  }

  setDash(on: boolean, size: number): void {
    this.dash.set(on, size);
  }

  setCoilTension(level: number): void {
    this.coil.set(level, midiToFreq(fold(this.music.key.root, 43)));
  }

  setHeartbeat(level: number): void {
    this.heart.set(level);
  }

  /** Writes the music of the next moments. Cheap when called more often than needed. */
  tick(): void {
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    this.music.tick(horizon);
    this.heart.tick(horizon);
    // One instrument at a time with room between: a build can cost a phone several milliseconds.
    if (this.ctx.currentTime - this.warmedAt > 0.06) {
      this.warmedAt = this.ctx.currentTime;
      this.bank.warm();
    }
  }

  /** Voices that sound right now (for tests). */
  get voices(): number {
    return this.playing.length;
  }

  /** Keeps the number of voices bounded: the oldest of the least important ones gives way. */
  private makeRoom(id: SfxId, prio: number, max: number): boolean {
    let same = 0;
    let oldestSame: Playing | null = null;
    let weakest: Playing | null = null;
    for (const p of this.playing) {
      if (p.id === id) {
        same++;
        oldestSame ??= p;
      }
      if (!weakest || p.prio < weakest.prio) weakest = p;
    }
    if (same >= max && oldestSame) {
      this.drop(oldestSame);
      return true;
    }
    if (this.playing.length < MAX_VOICES) return true;
    if (!weakest || weakest.prio > prio) return false;
    this.drop(weakest);
    return true;
  }

  private drop(p: Playing): void {
    p.voice.steal();
    const i = this.playing.indexOf(p);
    if (i >= 0) this.playing.splice(i, 1);
  }
}
