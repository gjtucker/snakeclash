import type { Bank } from './bank.ts';

export interface MixerOptions {
  /** the check turns the last safety stage off to see the real peaks */
  softClip?: boolean;
  reverb?: boolean;
  limiter?: boolean;
}

/** Limiter settings below add this much gain to quiet signals (part of the Web Audio spec); taken back out after it. */
const MAKEUP = 0.77;

/** music + effects -> shared room -> limiter -> soft safety clip -> speakers */
export class Mixer {
  readonly ctx: BaseAudioContext;
  readonly music: GainNode;
  readonly sfx: GainNode;
  /** send inputs into the shared room; they follow the volume sliders */
  readonly musicRoom: GainNode;
  readonly sfxRoom: GainNode;
  private readonly duckGain: GainNode;
  private readonly duckRoom: GainNode;
  private readonly musicVolume: GainNode;
  private readonly sfxVolume: GainNode;
  private duckDepth = 1;
  private duckUntil = 0;

  constructor(ctx: BaseAudioContext, bank: Bank, options: MixerOptions = {}) {
    this.ctx = ctx;
    const gain = (v: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    this.music = gain(1);
    this.duckGain = gain(1);
    this.duckRoom = gain(1);
    this.musicVolume = gain(1);
    this.sfx = gain(1);
    this.sfxVolume = gain(1);
    this.musicRoom = gain(1);
    this.sfxRoom = gain(1);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    const out = gain(MAKEUP);
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 28;

    this.music.connect(this.duckGain).connect(this.musicVolume).connect(rumble);
    this.sfx.connect(this.sfxVolume).connect(rumble);
    if (options.reverb !== false) {
      const room = ctx.createConvolver();
      room.buffer = bank.room();
      const back = gain(1.1);
      this.musicRoom.connect(this.duckRoom).connect(room);
      this.sfxRoom.connect(room);
      room.connect(back).connect(rumble);
    }
    if (options.limiter === false) {
      out.gain.value = 1;
      rumble.connect(out);
    } else {
      rumble.connect(limiter).connect(out);
    }
    if (options.softClip === false) {
      out.connect(ctx.destination);
    } else {
      const clip = ctx.createWaveShaper();
      clip.curve = softCurve();
      out.connect(clip).connect(ctx.destination);
    }
  }

  setVolumes(music: number, sfx: number): void {
    const t = this.ctx.currentTime;
    // Squared: a slider at half way sounds about half as loud.
    const m = music * music;
    const s = sfx * sfx;
    for (const p of [this.musicVolume.gain, this.musicRoom.gain]) p.setTargetAtTime(m, t, 0.03);
    for (const p of [this.sfxVolume.gain, this.sfxRoom.gain]) p.setTargetAtTime(s, t, 0.03);
  }

  /** Steps the music back for a moment so that a big effect has the stage. */
  duck(depth: number, hold: number, t: number): void {
    const active = t < this.duckUntil;
    const d = active ? Math.min(depth, this.duckDepth) : depth;
    const until = active ? Math.max(this.duckUntil, t + hold) : t + hold;
    this.duckDepth = d;
    this.duckUntil = until;
    for (const p of [this.duckGain.gain, this.duckRoom.gain]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(d, t, 0.025);
      p.setTargetAtTime(1, until, 0.28);
    }
  }
}

/** Straight up to 0.8, then bends so that nothing can leave the range. */
function softCurve(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18);
    c[i] = Math.sign(x) * y;
  }
  return c;
}
