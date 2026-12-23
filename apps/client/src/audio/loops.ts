import type { Bank } from './bank.ts';
import type { Mixer } from './mixer.ts';
import type { Random } from './types.ts';

/** Below this change a level is left alone, so calling every frame costs nothing. */
const STEP = 0.02;

/** A sustained sound: built when first needed, torn down shortly after it is turned off. */
abstract class Loop {
  protected readonly ctx: BaseAudioContext;
  protected readonly bank: Bank;
  protected readonly mixer: Mixer;
  protected out: GainNode | null = null;
  protected level = 0;
  private sources: AudioScheduledSourceNode[] = [];

  constructor(ctx: BaseAudioContext, bank: Bank, mixer: Mixer) {
    this.ctx = ctx;
    this.bank = bank;
    this.mixer = mixer;
  }

  protected abstract build(out: GainNode, t: number): void;
  protected abstract shape(level: number, t: number): void;

  protected change(level: number): void {
    const l = Math.max(0, Math.min(1, level));
    if (l === this.level || (l > 0 && this.level > 0 && Math.abs(l - this.level) < STEP)) return;
    this.level = l;
    const t = this.ctx.currentTime;
    if (l === 0) {
      this.stop(t);
      return;
    }
    if (!this.out) {
      this.out = this.ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(this.mixer.sfx);
      this.build(this.out, t);
    }
    this.shape(l, t);
  }

  protected source<T extends AudioScheduledSourceNode>(s: T): T {
    this.sources.push(s);
    s.start();
    return s;
  }

  protected noise(rate = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.bank.pink();
    s.loop = true;
    s.playbackRate.value = rate;
    return this.source(s);
  }

  protected filter(type: BiquadFilterType, f: number, q: number): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  protected gain(v: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  private stop(t: number): void {
    const out = this.out;
    if (!out) return;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0, t, 0.06);
    const last = this.sources[0];
    if (last) last.onended = () => out.disconnect();
    for (const s of this.sources) s.stop(t + 0.5);
    this.sources = [];
    this.out = null;
  }
}

/** Air rushing by plus the trundle of a wooden toy rolling fast over the table. */
export class DashLoop extends Loop {
  private air: BiquadFilterNode | null = null;
  private wheels: OscillatorNode | null = null;
  private size = 0;

  set(on: boolean, size: number): void {
    const s = Math.max(0, Math.min(1, size));
    if (on && this.level > 0 && Math.abs(s - this.size) > 0.05) this.tune(s);
    this.size = on && this.level === 0 ? s : this.size;
    this.change(on ? 1 : 0);
  }

  protected build(out: GainNode): void {
    this.air = this.filter('bandpass', 900, 0.9);
    this.noise().connect(this.air).connect(this.gain(0.55)).connect(out);
    const wood = this.filter('bandpass', 260, 2.5);
    const trundle = this.gain(0.5);
    this.wheels = this.source(this.ctx.createOscillator());
    this.wheels.type = 'triangle';
    this.wheels.connect(this.gain(0.45)).connect(trundle.gain);
    this.noise(0.6).connect(wood).connect(trundle).connect(this.gain(0.9)).connect(out);
    this.tune(this.size);
  }

  protected shape(_level: number, t: number): void {
    this.out?.gain.setTargetAtTime(0.4, t, 0.07);
  }

  private tune(size: number): void {
    this.size = size;
    const t = this.ctx.currentTime;
    this.air?.frequency.setTargetAtTime(1150 - size * 620, t, 0.1);
    this.wheels?.frequency.setTargetAtTime(17 - size * 8, t, 0.1);
  }
}

/** Rope under strain: a tone that climbs and flutters faster the closer the loop is to closing. */
export class CoilLoop extends Loop {
  private a: OscillatorNode | null = null;
  private b: OscillatorNode | null = null;
  private flutter: OscillatorNode | null = null;
  private cut: BiquadFilterNode | null = null;
  private creak: BiquadFilterNode | null = null;
  private base = 110;

  set(level: number, base: number): void {
    // Only a new coil picks up a new key; retuning half way would sound like a mistake.
    if (this.level === 0) this.base = base;
    this.change(level);
  }

  protected build(out: GainNode): void {
    const { ctx } = this;
    this.cut = this.filter('lowpass', 500, 2);
    const trem = this.gain(0.72);
    this.a = this.source(ctx.createOscillator());
    this.a.setPeriodicWave(this.bank.wave('accordion'));
    this.b = this.source(ctx.createOscillator());
    this.b.setPeriodicWave(this.bank.wave('reed'));
    this.a.frequency.value = this.base;
    this.b.frequency.value = this.base * 1.5;
    this.a.connect(this.gain(0.5)).connect(this.cut);
    this.b.connect(this.gain(0.22)).connect(this.cut);
    this.flutter = this.source(ctx.createOscillator());
    this.flutter.frequency.value = 5;
    this.flutter.connect(this.gain(0.28)).connect(trem.gain);
    this.creak = this.filter('bandpass', 700, 6);
    this.noise().connect(this.creak).connect(this.gain(0.7)).connect(trem);
    this.cut.connect(trem).connect(out);
  }

  protected shape(level: number, t: number): void {
    const f = this.base * 2 ** (level * 1.25);
    this.a?.frequency.setTargetAtTime(f, t, 0.05);
    this.b?.frequency.setTargetAtTime(f * 1.503, t, 0.05);
    this.flutter?.frequency.setTargetAtTime(5 + level * 13, t, 0.05);
    this.cut?.frequency.setTargetAtTime(450 + level * level * 2300, t, 0.05);
    this.creak?.frequency.setTargetAtTime(600 + level * 1500, t, 0.05);
    this.out?.gain.setTargetAtTime(0.06 + level * 0.15, t, 0.05);
  }
}

/** Felt-covered double thump; calm at first, quicker as the danger grows. */
export class Heartbeat {
  private readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mixer: Mixer;
  private readonly rnd: Random;
  private level = 0;
  private next = 0;

  constructor(ctx: BaseAudioContext, bank: Bank, mixer: Mixer, rnd: Random) {
    this.ctx = ctx;
    this.bank = bank;
    this.mixer = mixer;
    this.rnd = rnd;
  }

  set(level: number): void {
    const l = Math.max(0, Math.min(1, level));
    if (this.level === 0 && l > 0) this.next = this.ctx.currentTime + 0.05;
    this.level = l;
  }

  tick(horizon: number): void {
    if (this.level <= 0) return;
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.02;
    while (this.next < horizon) {
      this.thump(this.next, 1, 1);
      this.thump(this.next + 0.17, 0.7, 0.88);
      this.next += 1.02 - this.level * 0.42;
    }
  }

  private thump(t: number, g: number, rate: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.bank.drum('dum').buffer;
    src.playbackRate.value = rate * (1.9 + this.rnd() * 0.06);
    const cut = this.ctx.createBiquadFilter();
    cut.type = 'lowpass';
    cut.frequency.value = 1500;
    const gain = this.ctx.createGain();
    gain.gain.value = g * (0.18 + this.level * 0.24);
    src.connect(cut).connect(gain).connect(this.mixer.sfx);
    src.onended = () => gain.disconnect();
    src.start(t);
  }
}
