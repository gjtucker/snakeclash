import { midiToFreq } from './theory.ts';
import type { Random } from './types.ts';

/**
 * Every struck or plucked instrument is computed once per few semitones into a small buffer and then replayed,
 * so a note costs one buffer source and one gain instead of a stack of oscillators.
 */
export type Pitched = 'uke' | 'oud' | 'nylon' | 'bass' | 'marimba' | 'kalimba' | 'glass' | 'musicbox' | 'pan' | 'glock';
export type Drum =
  | 'shaker' | 'tek' | 'dum' | 'tom' | 'rim' | 'wood' | 'tick' | 'brush' | 'triangle' | 'kick' | 'clap' | 'cymbal';
export type WaveId = 'reed' | 'brass' | 'soft' | 'growl' | 'accordion';

export interface Sample {
  buffer: AudioBuffer;
  /** frequency the buffer sounds at when played at rate 1 (0 for drums) */
  freq: number;
}

type Partial = readonly [ratio: number, amp: number, t60: number];

const ZONE = 4;
const MAX_ZONES = 72;

/** Sum of decaying sines, two multiplies per sample and partial. */
function modal(out: Float32Array, sr: number, f: number, parts: readonly Partial[]): void {
  for (const [ratio, amp, t60] of parts) {
    const hz = f * ratio;
    if (hz > sr * 0.42) continue;
    const w = (2 * Math.PI * hz) / sr;
    const r = 10 ** (-3 / (t60 * sr));
    const c = 2 * r * Math.cos(w);
    const r2 = r * r;
    let y1 = 0;
    let y2 = -amp * Math.sin(w);
    const n = Math.min(out.length, Math.ceil(t60 * 1.3 * sr));
    for (let i = 0; i < n; i++) {
      const y = c * y1 - r2 * y2;
      y2 = y1;
      y1 = y;
      out[i] = (out[i] ?? 0) + y;
    }
  }
}

/** Filtered noise burst: `low`/`high` are one-pole corner frequencies. */
function burst(out: Float32Array, sr: number, rnd: Random, amp: number, attack: number, t60: number, low: number, high: number, at = 0): void {
  const a = 1 - Math.exp((-2 * Math.PI * high) / sr);
  const b = 1 - Math.exp((-2 * Math.PI * low) / sr);
  let lp = 0;
  let lp2 = 0;
  let hp = 0;
  const start = Math.floor(at * sr);
  const n = Math.min(out.length - start, Math.ceil((attack + t60) * sr));
  const k = 3 * Math.LN10 / (t60 * sr);
  const at0 = Math.max(1, attack * sr);
  for (let i = 0; i < n; i++) {
    lp += a * (rnd() * 2 - 1 - lp);
    lp2 += a * (lp - lp2);
    hp += b * (lp2 - hp);
    const env = i < at0 ? i / at0 : Math.exp(-(i - at0) * k);
    out[start + i] = (out[start + i] ?? 0) + (lp2 - hp) * env * amp;
  }
}

/** Sine whose pitch falls from f0 to f1: the skin of a drum. */
function skin(out: Float32Array, sr: number, amp: number, f0: number, f1: number, bend: number, t60: number): void {
  let phase = 0;
  const k = 3 * Math.LN10 / (t60 * sr);
  for (let i = 0; i < out.length; i++) {
    const f = f1 + (f0 - f1) * Math.exp(-i / (bend * sr));
    phase += (2 * Math.PI * f) / sr;
    out[i] = (out[i] ?? 0) + Math.sin(phase) * Math.exp(-i * k) * amp * Math.min(1, i / (0.0015 * sr));
  }
}

/** Two-pole resonance added back on top: the wooden box behind a string. */
function body(out: Float32Array, sr: number, hz: number, q: number, amount: number): void {
  const w = (2 * Math.PI * hz) / sr;
  const r = 1 - w / (2 * q);
  const c = 2 * r * Math.cos(w);
  const g = (1 - r * r) * 0.5 * amount;
  let y1 = 0;
  let y2 = 0;
  let x2 = 0;
  let x1 = 0;
  for (let i = 0; i < out.length; i++) {
    const x = out[i] ?? 0;
    const y = g * (x - x2) + c * y1 - r * r * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = x + y;
  }
}

/** Plucked string (Karplus-Strong). Returns the pitch it really got, since the delay is a whole number of samples. */
function string(out: Float32Array, sr: number, f: number, rnd: Random, bright: number, t60: number, pick: number, blend: number): number {
  const n = Math.max(8, Math.round(sr / f - blend));
  const line = new Float32Array(n);
  const a = Math.min(1, bright);
  let lp = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) {
    lp += a * (rnd() * 2 - 1 - lp);
    line[i] = lp;
    mean += lp / n;
  }
  const comb = Math.max(1, Math.floor(n * pick));
  const src = line.slice();
  for (let i = 0; i < n; i++) line[i] = (src[i] ?? 0) - mean - ((src[(i + n - comb) % n] ?? 0) - mean) * 0.8;
  const g = 10 ** (-3 / (t60 * f));
  let p = 0;
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[p] ?? 0;
    out[i] = (out[i] ?? 0) + x * Math.min(1, i / (0.001 * sr));
    line[p] = g * ((1 - blend) * x + blend * prev);
    prev = x;
    if (++p === n) p = 0;
  }
  return sr / (n + blend);
}

/** Equal loudness on the way in keeps every instrument at the same level for the mix, whatever its spectrum. */
function finish(out: Float32Array, sr: number, level: number): void {
  let mean = 0;
  for (const x of out) mean += x / out.length;
  const win = Math.floor(0.06 * sr);
  let best = 1e-9;
  let sum = 0;
  let peak = 1e-9;
  for (let i = 0; i < out.length; i++) {
    const x = (out[i] ?? 0) - mean * Math.exp(-i / out.length);
    out[i] = x;
    peak = Math.max(peak, Math.abs(x));
    sum += x * x;
    if (i >= win) sum -= (out[i - win] ?? 0) ** 2;
    best = Math.max(best, sum / win);
  }
  const g = Math.min(level / Math.sqrt(best), 0.95 / peak);
  const fade = Math.min(out.length, Math.floor(0.03 * sr));
  for (let i = 0; i < out.length; i++) {
    const left = out.length - 1 - i;
    out[i] = (out[i] ?? 0) * g * (left < fade ? left / fade : 1);
  }
}

const HARMONICS: Record<WaveId, (n: number) => number> = {
  // Odd harmonics only: the hollow sound of a stopped wooden pipe.
  reed: (n) => (n % 2 === 1 ? 1 / n ** 1.25 : 0.06 / n),
  brass: (n) => (n <= 24 ? 1 / n ** 1.05 : 0),
  soft: (n) => (n <= 6 ? 1 / n ** 2 : 0),
  growl: (n) => 1 / n ** 0.75,
  accordion: (n) => (n <= 16 ? (n % 2 === 1 ? 1 : 0.55) / n ** 1.4 : 0),
};

export class Bank {
  private readonly ctx: BaseAudioContext;
  private readonly rnd: Random;
  private readonly samples = new Map<string, Sample>();
  private readonly waves = new Map<WaveId, PeriodicWave>();
  private bend: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private readonly wanted: (() => void)[] = [];

  constructor(ctx: BaseAudioContext, rnd: Random) {
    this.ctx = ctx;
    this.rnd = rnd;
  }

  /** Two seconds of white noise that loops without a seam. */
  white(): AudioBuffer {
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.make(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1; });
    }
    return this.noiseBuffer;
  }

  pink(): AudioBuffer {
    if (!this.pinkBuffer) {
      this.pinkBuffer = this.make(3, (d) => {
        let a = 0;
        let b = 0;
        let c = 0;
        const next = (): number => {
          const w = this.rnd() * 2 - 1;
          a = 0.99765 * a + w * 0.099046;
          b = 0.963 * b + w * 0.2965164;
          c = 0.57 * c + w * 1.0526913;
          return (a + b + c + w * 0.1848) * 0.16;
        };
        for (let i = 0; i < d.length; i++) d[i] = next();
        // Blend the run-on after the end into the start so the loop point is inaudible.
        const n = Math.floor(d.length / 20);
        for (let i = 0; i < n; i++) {
          const k = i / n;
          d[i] = (d[i] ?? 0) * Math.sqrt(k) + next() * Math.sqrt(1 - k);
        }
      });
    }
    return this.pinkBuffer;
  }

  /** tanh over -1..1; feed it louder to bend it more */
  saturation(): Float32Array<ArrayBuffer> {
    if (!this.bend) {
      this.bend = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) this.bend[i] = Math.tanh(((i / 512) - 1) * 3) / Math.tanh(3);
    }
    return this.bend;
  }

  wave(id: WaveId): PeriodicWave {
    let w = this.waves.get(id);
    if (!w) {
      const n = 48;
      const real = new Float32Array(n);
      const imag = new Float32Array(n);
      for (let i = 1; i < n; i++) imag[i] = HARMONICS[id](i);
      w = this.ctx.createPeriodicWave(real, imag);
      this.waves.set(id, w);
    }
    return w;
  }

  /** A small wooden room with a soft, dark tail. */
  room(): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const n = Math.floor(sr * 1.3);
    const buf = this.ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      let hp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const cut = 0.1 + 0.5 * Math.exp(-t * 5);
        lp += cut * (this.rnd() * 2 - 1 - lp);
        hp += 0.025 * (lp - hp);
        const early = t < 0.03 ? 0.25 : 1;
        d[i] = (lp - hp) * early * Math.exp(-t * 5.6) * Math.min(1, t / 0.004) * Math.min(1, (n - i) / (sr * 0.1));
      }
      for (const [ms, g] of [[7, 0.9], [13, 0.7], [19, 0.5], [29, 0.4]] as const) {
        const i = Math.floor(((ms + ch * 1.7) / 1000) * sr);
        d[i] = (d[i] ?? 0) + g;
      }
    }
    return buf;
  }

  note(id: Pitched, midi: number): Sample {
    const zone = Math.round(midi / ZONE);
    return this.cached(`${id}${zone}`, () => this.renderPitched(id, midiToFreq(zone * ZONE)));
  }

  drum(id: Drum): Sample {
    return this.cached(id, () => ({ buffer: this.renderDrum(id), freq: 0 }));
  }

  /** Queue a sample to be built in a quiet moment instead of when it is first needed. */
  want(id: Pitched, low: number, high: number): void {
    for (let m = low; m <= high; m += ZONE) this.wanted.push(() => void this.note(id, m));
  }

  wantDrum(id: Drum): void {
    this.wanted.push(() => void this.drum(id));
  }

  /** Builds at most one queued sample. */
  warm(): void {
    if (this.wanted.length > 0) this.wanted.shift()?.();
  }

  private cached(key: string, build: () => Sample): Sample {
    let s = this.samples.get(key);
    if (s) {
      this.samples.delete(key);
    } else {
      s = build();
      if (this.samples.size >= MAX_ZONES) {
        const oldest = this.samples.keys().next();
        if (!oldest.done) this.samples.delete(oldest.value);
      }
    }
    this.samples.set(key, s);
    return s;
  }

  private make(seconds: number, fill: (d: Float32Array, sr: number) => void): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(seconds * sr), sr);
    fill(buf.getChannelData(0), sr);
    return buf;
  }

  private renderPitched(id: Pitched, f: number): Sample {
    const { rnd } = this;
    let freq = f;
    const make = (seconds: number, fill: (d: Float32Array, sr: number) => void): Sample => {
      const buffer = this.make(seconds, (d, sr) => {
        fill(d, sr);
        finish(d, sr, 0.22);
      });
      return { buffer, freq };
    };
    // Low bars and tines ring longer than high ones.
    const ring = Math.min(1.7, Math.max(0.45, (330 / f) ** 0.45));
    switch (id) {
      case 'uke':
        return make(1.1, (d, sr) => {
          freq = string(d, sr, f, rnd, 0.42, 1.0 * ring, 0.21, 0.5);
          body(d, sr, 290, 4, 1.1);
          body(d, sr, 560, 5, 0.6);
        });
      case 'nylon':
        return make(1.5, (d, sr) => {
          freq = string(d, sr, f, rnd, 0.24, 1.8 * ring, 0.3, 0.5);
          body(d, sr, 125, 4, 0.9);
          body(d, sr, 230, 5, 0.7);
        });
      case 'oud':
        return make(1.2, (d, sr) => {
          freq = string(d, sr, f, rnd, 0.75, 1.2 * ring, 0.12, 0.5);
          // The second string of the pair, a hair apart, gives the slow shimmer.
          const twin = new Float32Array(d.length);
          string(twin, sr, f * 1.0035, rnd, 0.6, 1.1 * ring, 0.17, 0.5);
          for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? 0) + (twin[i] ?? 0) * 0.7;
          body(d, sr, 180, 4, 0.8);
          burst(d, sr, rnd, 0.35, 0.0005, 0.02, 900, 5000);
        });
      case 'bass':
        return make(1.2, (d, sr) => {
          modal(d, sr, f, [[1, 1, 1.3], [2, 0.55, 0.7], [3, 0.3, 0.4], [4, 0.14, 0.25], [5, 0.08, 0.15]]);
          burst(d, sr, rnd, 0.5, 0.001, 0.05, 150, 1400);
        });
      case 'marimba':
        return make(1.0, (d, sr) => {
          modal(d, sr, f, [[1, 1, 0.95 * ring], [3.93, 0.32, 0.22 * ring], [9.6, 0.12, 0.07]]);
          burst(d, sr, rnd, 0.6, 0.0008, 0.028, 250, 2400);
        });
      case 'kalimba':
        return make(1.4, (d, sr) => {
          modal(d, sr, f, [[1, 1, 1.4 * ring], [2.0, 0.12, 0.7 * ring], [5.42, 0.2, 0.18], [8.9, 0.06, 0.08]]);
          burst(d, sr, rnd, 0.45, 0.0006, 0.03, 400, 3200);
          body(d, sr, 420, 3, 0.5);
        });
      case 'glass':
        return make(2.2, (d, sr) => {
          modal(d, sr, f, [[1, 1, 2.2 * ring], [1.004, 0.5, 2 * ring], [2.32, 0.24, 1.1 * ring], [4.25, 0.12, 0.6], [6.63, 0.05, 0.3]]);
          for (let i = 0; i < 0.006 * sr; i++) d[i] = (d[i] ?? 0) * (i / (0.006 * sr));
        });
      case 'musicbox':
        return make(1.6, (d, sr) => {
          modal(d, sr, f, [[1, 1, 1.5 * ring], [2.01, 0.28, 0.8 * ring], [3.03, 0.12, 0.5], [6.3, 0.13, 0.16]]);
          burst(d, sr, rnd, 0.25, 0.0004, 0.012, 1500, 6000);
        });
      case 'pan':
        return make(1.2, (d, sr) => {
          modal(d, sr, f, [[1, 1, 0.95 * ring], [2.003, 0.62, 0.8 * ring], [3.01, 0.26, 0.45], [4.02, 0.12, 0.3], [5.1, 0.05, 0.2]]);
          // The rim answers a moment after the stroke, which is what makes a pan sing.
          for (let i = 0; i < d.length; i++) d[i] = (d[i] ?? 0) * (1 - 0.35 * Math.exp(-i / (0.02 * sr)));
          burst(d, sr, rnd, 0.3, 0.001, 0.02, 500, 2600);
        });
      case 'glock':
        return make(1.4, (d, sr) => {
          modal(d, sr, f, [[1, 1, 1.3 * ring], [2.76, 0.22, 0.4], [5.4, 0.08, 0.15]]);
          burst(d, sr, rnd, 0.2, 0.0005, 0.012, 1500, 6000);
        });
    }
  }

  private renderDrum(id: Drum): AudioBuffer {
    const { rnd } = this;
    const make = (seconds: number, level: number, fill: (d: Float32Array, sr: number) => void): AudioBuffer =>
      this.make(seconds, (d, sr) => {
        fill(d, sr);
        finish(d, sr, level);
      });
    switch (id) {
      case 'shaker': return make(0.14, 0.12, (d, sr) => burst(d, sr, rnd, 1, 0.014, 0.09, 3800, 9500));
      case 'brush': return make(0.24, 0.12, (d, sr) => burst(d, sr, rnd, 1, 0.03, 0.17, 900, 4200));
      case 'tek': return make(0.2, 0.16, (d, sr) => {
        modal(d, sr, 760, [[1, 0.8, 0.1], [1.52, 0.6, 0.07], [2.3, 0.4, 0.05]]);
        burst(d, sr, rnd, 1.4, 0.0005, 0.045, 1200, 6500);
      });
      case 'dum': return make(0.55, 0.24, (d, sr) => {
        skin(d, sr, 1, 135, 78, 0.03, 0.5);
        modal(d, sr, 150, [[1, 0.3, 0.2], [1.6, 0.2, 0.14]]);
        burst(d, sr, rnd, 0.8, 0.001, 0.04, 200, 1500);
      });
      case 'tom': return make(0.6, 0.24, (d, sr) => {
        skin(d, sr, 1, 190, 118, 0.05, 0.55);
        modal(d, sr, 118, [[1.59, 0.35, 0.25], [2.14, 0.2, 0.18]]);
        burst(d, sr, rnd, 0.9, 0.001, 0.05, 250, 2200);
      });
      case 'kick': return make(0.4, 0.26, (d, sr) => {
        skin(d, sr, 1, 125, 52, 0.028, 0.36);
        burst(d, sr, rnd, 0.6, 0.0008, 0.02, 300, 2000);
      });
      case 'rim': return make(0.12, 0.13, (d, sr) => {
        modal(d, sr, 1650, [[1, 1, 0.06], [1.47, 0.6, 0.045], [2.2, 0.3, 0.03]]);
        burst(d, sr, rnd, 0.5, 0.0004, 0.015, 900, 5000);
      });
      case 'wood': return make(0.2, 0.16, (d, sr) => {
        modal(d, sr, 640, [[1, 1, 0.13], [2.57, 0.45, 0.06], [4.6, 0.2, 0.03]]);
        burst(d, sr, rnd, 0.7, 0.0004, 0.02, 400, 3000);
      });
      case 'tick': return make(0.1, 0.12, (d, sr) => {
        modal(d, sr, 1900, [[1, 1, 0.05], [2.4, 0.4, 0.025]]);
        burst(d, sr, rnd, 0.6, 0.0003, 0.01, 1200, 6000);
      });
      case 'triangle': return make(1.0, 0.1, (d, sr) => {
        modal(d, sr, 3300, [[1, 0.7, 0.9], [1.83, 0.6, 0.7], [2.64, 0.4, 0.45], [1.12, 0.3, 0.6]]);
      });
      case 'clap': return make(0.22, 0.15, (d, sr) => {
        for (const at of [0, 0.011, 0.02]) burst(d, sr, rnd, 1, 0.0008, 0.02, 700, 3200, at);
        burst(d, sr, rnd, 0.8, 0.001, 0.13, 700, 2800, 0.028);
      });
      case 'cymbal': return make(1.8, 0.13, (d, sr) => {
        burst(d, sr, rnd, 1, 0.004, 1.6, 3200, 9000);
        modal(d, sr, 2400, [[1, 0.05, 1.1], [1.34, 0.05, 1], [1.73, 0.04, 0.9], [2.31, 0.04, 0.7]]);
      });
    }
  }
}
