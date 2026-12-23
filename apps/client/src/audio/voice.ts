import type { Bank, Drum, Pitched, WaveId } from './bank.ts';
import type { Mixer } from './mixer.ts';
import { degree, fold, midiToFreq, type Key } from './theory.ts';
import type { Random } from './types.ts';

export interface ToneOptions {
  f: number;
  /** glide target, reached at `bend` seconds (default: the end) */
  to?: number;
  bend?: number;
  at?: number;
  dur: number;
  g: number;
  /** attack; the rest of `dur` is an even fade to silence */
  a?: number;
  /** seconds to stay at full level before the fade */
  hold?: number;
  wave?: OscillatorType | WaveId;
  /** lowpass corner, and where it moves to */
  lp?: number;
  lpTo?: number;
  /** vibrato [rate, depth in cents] */
  vib?: readonly [number, number];
  /** tremolo [rate, depth 0..1] */
  am?: readonly [number, number];
}

export interface HissOptions {
  at?: number;
  dur: number;
  g: number;
  a?: number;
  hold?: number;
  color?: 'white' | 'pink';
  type?: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  am?: readonly [number, number];
}

export interface GrowlOptions {
  /** pitch contour: [seconds, Hz] */
  pitch: readonly (readonly [number, number])[];
  dur: number;
  g: number;
  at?: number;
  a?: number;
  hold?: number;
  wave?: WaveId;
  /** throat flutter [rate, depth 0..1] */
  flutter: readonly [number, number];
  /** mouth resonances [Hz at start, Hz at the middle, Q, level] */
  mouth: readonly (readonly [number, number, number, number])[];
}

const BASIC: readonly string[] = ['sine', 'square', 'sawtooth', 'triangle'];
const isBasic = (w: string): w is OscillatorType => BASIC.includes(w);

/**
 * One playing effect. Recipes stack layers on it; when the last source ends it unplugs itself,
 * which lets the browser free the whole little graph.
 */
export class Voice {
  readonly t: number;
  readonly rnd: Random;
  readonly bank: Bank;
  readonly key: Key;
  /** where the layers of the recipe meet */
  readonly mix: GainNode;
  private readonly out: GainNode;
  /** when the last layer falls silent */
  end: number;
  onDone: (() => void) | null = null;
  /** shared random detune so all layers of one hit move together */
  readonly tune: number;
  private readonly ctx: BaseAudioContext;
  private readonly tail: AudioNode[] = [];
  private live = 0;
  private closed = false;

  constructor(ctx: BaseAudioContext, bank: Bank, mixer: Mixer, rnd: Random, key: Key, gain: number, pan: number, room: number, drive: number) {
    this.ctx = ctx;
    this.bank = bank;
    this.rnd = rnd;
    this.key = key;
    this.t = ctx.currentTime + 0.002;
    this.end = this.t;
    this.tune = 2 ** (((rnd() * 2 - 1) * 0.6) / 12);
    this.out = ctx.createGain();
    this.out.gain.value = gain;
    this.mix = ctx.createGain();
    if (drive > 0) {
      // Bends the low end into overtones, so weight survives on speakers that have no bass.
      this.mix.gain.value = drive;
      const bend = ctx.createWaveShaper();
      bend.curve = bank.saturation();
      this.mix.connect(bend).connect(this.out);
      this.tail.push(this.mix, bend);
    } else {
      this.mix.connect(this.out);
      this.tail.push(this.mix);
    }
    this.tail.push(this.out);
    let last: AudioNode = this.out;
    if (Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      last.connect(p);
      last = p;
      this.tail.push(p);
    }
    last.connect(mixer.sfx);
    if (room > 0) {
      const send = ctx.createGain();
      send.gain.value = room;
      last.connect(send).connect(mixer.sfxRoom);
      this.tail.push(send);
    }
  }

  /** random factor around 1 */
  vary(amount: number): number {
    return 1 + (this.rnd() * 2 - 1) * amount;
  }

  /** scale degree in the current key, starting from the tonic nearest above `low` */
  k(d: number, low = 60): number {
    return degree(fold(this.key.root, low), this.key.scale, d);
  }

  hz(d: number, low = 60): number {
    return midiToFreq(this.k(d, low));
  }

  tone(o: ToneOptions): void {
    const { ctx } = this;
    const t = this.t + (o.at ?? 0);
    const osc = ctx.createOscillator();
    const wave = o.wave ?? 'sine';
    if (isBasic(wave)) osc.type = wave;
    else osc.setPeriodicWave(this.bank.wave(wave));
    osc.frequency.setValueAtTime(Math.max(18, o.f), t);
    if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(18, o.to), t + (o.bend ?? o.dur));
    if (o.vib) this.wobble(osc.detune, o.vib[0], o.vib[1], t, o.dur);
    let node: AudioNode = osc;
    if (o.lp !== undefined) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 0.6;
      f.frequency.automationRate = 'k-rate';
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo !== undefined) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.dur);
      node = node.connect(f);
    }
    // Rich waves carry far more energy than a sine or a struck note of the same height.
    this.envelope(node, t, o.dur, isBasic(wave) || wave === 'soft' ? o.g : o.g * 0.6, o.a ?? 0.003, o.hold ?? 0, o.am);
    this.run(osc, t, o.dur);
  }

  hiss(o: HissOptions): void {
    const { ctx } = this;
    const t = this.t + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = o.color === 'white' ? this.bank.white() : this.bank.pink();
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.Q.value = o.q ?? 0.8;
    f.frequency.automationRate = 'k-rate';
    f.frequency.setValueAtTime(o.f, t);
    if (o.to !== undefined) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    src.connect(f);
    this.envelope(f, t, o.dur, o.g, o.a ?? 0.002, o.hold ?? 0, o.am);
    this.run(src, t, o.dur, this.rnd() * 1.9);
  }

  /** instrument note from the bank */
  note(id: Pitched, midi: number, g: number, at = 0, cut = 0): void {
    const s = this.bank.note(id, midi);
    this.sample(s.buffer, (midiToFreq(midi) / s.freq) * 2 ** (((this.rnd() * 2 - 1) * 6) / 1200), g, at, cut);
  }

  drum(id: Drum, g: number, at = 0, rate = 1): void {
    this.sample(this.bank.drum(id).buffer, rate * this.vary(0.04), g, at, 0);
  }

  /** a handful of short random grains: crumbs, gravel, splinters */
  crumbs(count: number, from: number, to: number, g: number, low: number, high: number): void {
    for (let i = 0; i < count; i++) {
      const at = from + (to - from) * ((i + this.rnd() * 0.9) / count);
      const f = low * (high / low) ** this.rnd();
      this.hiss({ at, dur: 0.02 + this.rnd() * 0.035, g: g * (0.4 + this.rnd() * 0.6), f, q: 2.5, color: 'white' });
    }
  }

  growl(o: GrowlOptions): void {
    const { ctx } = this;
    const t = this.t + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.bank.wave(o.wave ?? 'growl'));
    const first = o.pitch[0];
    osc.frequency.setValueAtTime((first ? first[1] : 80) * this.tune, t);
    for (const [at, f] of o.pitch) if (at > 0) osc.frequency.exponentialRampToValueAtTime(f * this.tune, t + at);
    // A little noise on the pitch keeps the throat from sounding like an engine.
    const rough = ctx.createBufferSource();
    rough.buffer = this.bank.pink();
    rough.loop = true;
    const roughCut = ctx.createBiquadFilter();
    roughCut.type = 'lowpass';
    roughCut.frequency.value = 45;
    const depth = ctx.createGain();
    depth.gain.value = 320;
    rough.connect(roughCut).connect(depth).connect(osc.detune);
    this.run(rough, t, o.dur, this.rnd() * 1.9);
    const sum = ctx.createGain();
    for (const [f0, f1, q, level] of o.mouth) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      f.frequency.automationRate = 'k-rate';
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(f1, t + o.dur * 0.4);
      f.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + o.dur);
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(f).connect(g).connect(sum);
    }
    this.envelope(sum, t, o.dur, o.g, o.a ?? 0.08, o.hold ?? o.dur * 0.45, o.flutter);
    this.run(osc, t, o.dur);
  }

  /** Fades out within a few milliseconds: used when a louder voice needs the slot. */
  steal(): void {
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(0, now, 0.012);
    this.end = Math.min(this.end, now + 0.08);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const n of this.tail) n.disconnect();
    this.onDone?.();
  }

  private sample(buffer: AudioBuffer, rate: number, g: number, at: number, cut: number): void {
    const t = this.t + at;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(g * this.vary(0.08), t);
    src.connect(gain).connect(this.mix);
    let dur = buffer.duration / rate;
    if (cut > 0 && cut < dur) {
      gain.gain.setTargetAtTime(0, t + cut, 0.03);
      dur = Math.min(dur, cut + 0.25);
    }
    this.run(src, t, dur);
  }

  private envelope(node: AudioNode, t: number, dur: number, g: number, a: number, hold: number, am?: readonly [number, number]): void {
    const { ctx } = this;
    const env = ctx.createGain();
    const p = env.gain;
    const attack = Math.min(a, dur * 0.9);
    const top = Math.min(attack + hold, dur * 0.95);
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(g, t + attack);
    if (top > attack) p.setValueAtTime(g, t + top);
    p.exponentialRampToValueAtTime(Math.max(1e-5, g * 0.0012), t + dur);
    p.linearRampToValueAtTime(0, t + dur + 0.008);
    if (am) {
      const trem = ctx.createGain();
      trem.gain.value = 1 - am[1] / 2;
      this.wobble(trem.gain, am[0], am[1] / 2, t, dur);
      node = node.connect(trem);
    }
    node.connect(env).connect(this.mix);
  }

  private wobble(param: AudioParam, rate: number, depth: number, t: number, dur: number): void {
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = rate * this.vary(0.08);
    const g = this.ctx.createGain();
    g.gain.value = depth;
    lfo.connect(g).connect(param);
    this.run(lfo, t, dur);
  }

  private run(src: AudioScheduledSourceNode, t: number, dur: number, offset?: number): void {
    const stop = t + dur + 0.01;
    if (offset !== undefined && src instanceof AudioBufferSourceNode) src.start(t, offset);
    else src.start(t);
    src.stop(stop);
    this.end = Math.max(this.end, stop);
    this.live++;
    src.onended = () => {
      if (--this.live === 0) this.close();
    };
  }
}
