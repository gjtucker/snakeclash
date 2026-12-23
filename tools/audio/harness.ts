/** Runs inside the browser page: renders the real audio code offline and measures the result. */
import { Bank, type Pitched } from '../../apps/client/src/audio/bank.ts';
import { AudioEngine, type EngineOptions } from '../../apps/client/src/audio/engine.ts';
import { GameAudio } from '../../apps/client/src/audio/index.ts';
import type { Layer } from '../../apps/client/src/audio/music.ts';
import { midiToFreq } from '../../apps/client/src/audio/theory.ts';
import type { MusicMood, SfxId, SfxOptions } from '../../apps/client/src/audio/types.ts';

const RATE = 48000;
/** Effects start here: a limiter needs a moment to settle after its context starts. */
const LEAD_IN = 0.3;

export interface Measure {
  peak: number;
  /** K-weighted, dB: loudest 200 ms, and the average of all windows above silence */
  loud: number;
  mean: number;
  rms: number;
  dc: number;
  /** seconds until it stays under -60 dBFS */
  duration: number;
  /** seconds until the dry source graph is exactly silent */
  dryEnd: number;
  /** level right before the dry sound stops, dBFS: high means a click */
  cut: number;
  centroid: number;
  /** what a phone speaker (nothing below 350 Hz) loses, dB */
  phone: number;
  wav?: string;
  image?: string;
}

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Cue = readonly [at: number, run: (e: AudioEngine) => void];

async function render(seconds: number, seed: number, dry: boolean, cues: readonly Cue[], more: EngineOptions = {}, every = 0.1): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const engine = new AudioEngine(ctx, random(seed), { softClip: false, reverb: !dry, ...more });
  const queue = [...cues].sort((a, b) => a[0] - b[0]);
  const step = (now: number): void => {
    while (queue[0] && queue[0][0] <= now + 0.001) queue.shift()?.[1](engine);
    engine.tick();
  };
  step(0);
  for (let t = every; t < seconds - 0.05; t += every) {
    void ctx.suspend(t).then(() => {
      step(ctx.currentTime);
      return ctx.resume();
    });
  }
  return ctx.startRendering();
}

function kWeight(x: Float32Array): Float32Array {
  // ITU-R BS.1770 at 48 kHz
  const out = new Float32Array(x.length);
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i] ?? 0;
    const y = 1.53512485958697 * v - 2.69169618940638 * a1 + 1.19839281085285 * a2 + 1.69065929318241 * b1 - 0.73248077421585 * b2;
    a2 = a1; a1 = v; b2 = b1; b1 = y;
    const z = y - 2 * (i > 0 ? c1 : 0) + c2 + 1.99004745483398 * (out[i - 1] ?? 0) - 0.99007225036621 * (out[i - 2] ?? 0);
    c2 = c1; c1 = y;
    out[i] = z;
  }
  return out;
}

/** two first-order highpasses at 350 Hz: a phone lying on the table */
function phone(x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  const a = Math.exp((-2 * Math.PI * 350) / RATE);
  let p = 0, y1 = 0, q = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!;
    y1 = a * (y1 + v - p); p = v;
    y2 = a * (y2 + y1 - q); q = y1;
    out[i] = y2;
  }
  return out;
}

const db = (x: number): number => 20 * Math.log10(Math.max(1e-9, x));

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const half = len >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(ang * k);
      const s = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const xr = re[j]! * c - im[j]! * s;
        const xi = re[j]! * s + im[j]! * c;
        re[j] = re[i]! - xr; im[j] = im[i]! - xi;
        re[i] = re[i]! + xr; im[i] = im[i]! + xi;
      }
    }
  }
}

function spectrum(x: Float32Array, from: number, size: number): Float64Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < size; i++) re[i] = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  fft(re, im);
  const out = new Float64Array(size / 2);
  for (let i = 0; i < out.length; i++) out[i] = Math.hypot(re[i]!, im[i]!);
  return out;
}

/** strongest partial between two frequencies, refined between bins */
function dominant(x: Float32Array, from: number, size: number, low: number, high: number): number {
  const s = spectrum(x, from, size);
  let best = 1;
  for (let i = Math.max(1, Math.floor((low * size) / RATE)); i < Math.min(s.length - 1, (high * size) / RATE); i++) if (s[i]! > s[best]!) best = i;
  const [a, b, c] = [Math.log(s[best - 1]! + 1e-12), Math.log(s[best]! + 1e-12), Math.log(s[best + 1]! + 1e-12)];
  return ((best + (0.5 * (a - c)) / (a - 2 * b + c)) * RATE) / size;
}

function measure(buf: AudioBuffer, dry: AudioBuffer | null): Measure {
  const ch = [buf.getChannelData(0), buf.getChannelData(1)] as const;
  const n = buf.length;
  let peak = 0, sum = 0, dc = 0, last = 0;
  for (const d of ch) {
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const v = d[i]!;
      const a = Math.abs(v);
      if (!(a <= peak)) peak = a;
      if (a > 0.001 && i > last) last = i;
      sum += v * v;
      mean += v;
    }
    dc = Math.max(dc, Math.abs(mean / n));
  }
  const k = [kWeight(ch[0]), kWeight(ch[1])] as const;
  const hop = Math.floor(RATE * 0.05);
  const blocks: number[] = [];
  for (let i = 0; i + hop <= n; i += hop) {
    let e = 0;
    for (let j = i; j < i + hop; j++) e += k[0][j]! ** 2 + k[1][j]! ** 2;
    blocks.push(e / hop);
  }
  let loud = 0, total = 0, count = 0;
  for (let i = 0; i < blocks.length; i++) {
    const w = (blocks[i]! + (blocks[i + 1] ?? 0) + (blocks[i + 2] ?? 0) + (blocks[i + 3] ?? 0)) / 4;
    loud = Math.max(loud, w);
    if (w > 1e-6) { total += w; count++; }
  }
  const small = [phone(k[0]), phone(k[1])] as const;
  let loudSmall = 0;
  const win = hop * 4;
  let run = 0;
  for (let i = 0; i < n; i++) {
    run += small[0][i]! ** 2 + small[1][i]! ** 2;
    if (i >= win) run -= small[0][i - win]! ** 2 + small[1][i - win]! ** 2;
    loudSmall = Math.max(loudSmall, run / win);
  }
  // Average spectrum weighted by energy, from at most 40 frames.
  const size = 2048;
  const active = Math.max(size, last);
  const stride = Math.max(size / 2, Math.floor(active / 40));
  let num = 0, den = 0;
  for (let i = 0; i < active; i += stride) {
    const s = spectrum(ch[0], i, size);
    for (let j = 1; j < s.length; j++) { num += s[j]! ** 2 * ((j * RATE) / size); den += s[j]! ** 2; }
  }
  let dryEnd = 0, cut = -180;
  if (dry) {
    const d = [dry.getChannelData(0), dry.getChannelData(1)] as const;
    let end = 0;
    for (const x of d) for (let i = x.length - 1; i > end; i--) if (Math.abs(x[i]!) > 2e-5) { end = i; break; }
    dryEnd = end / RATE;
    let near = 0;
    for (const x of d) for (let i = Math.max(0, end - 144); i <= end; i++) near = Math.max(near, Math.abs(x[i]!));
    cut = db(near);
  }
  return {
    peak, loud: 10 * Math.log10(loud + 1e-12) - 0.691, mean: 10 * Math.log10(total / Math.max(1, count) + 1e-12) - 0.691,
    rms: db(Math.sqrt(sum / (2 * n))), dc, duration: last / RATE, dryEnd, cut, centroid: num / Math.max(1e-12, den),
    phone: 10 * Math.log10((loud + 1e-12) / (loudSmall + 1e-12)),
  };
}

function wav(buf: AudioBuffer): string {
  const n = buf.length;
  const bytes = new Uint8Array(44 + n * 4);
  const v = new DataView(bytes.buffer);
  const text = (o: number, s: string): void => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, n * 4, true);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, d[i]!)) * 32767, true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

/** waveform on top, log-frequency spectrogram (40 Hz to 16 kHz) below */
function picture(buf: AudioBuffer, label: string): string {
  const w = 760, h1 = 90, h2 = 250;
  const c = document.createElement('canvas');
  c.width = w; c.height = h1 + h2;
  const g = c.getContext('2d');
  if (!g) return '';
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h1 + h2);
  const x = buf.getChannelData(0);
  g.fillStyle = '#ffb627';
  const per = x.length / w;
  const size = 4096;
  const img = g.createImageData(w, h2);
  for (let px = 0; px < w; px++) {
    let lo = 0, hi = 0;
    for (let i = Math.floor(px * per); i < (px + 1) * per; i++) { lo = Math.min(lo, x[i]!); hi = Math.max(hi, x[i]!); }
    g.fillRect(px, h1 / 2 - (hi * h1) / 2, 1, Math.max(1, ((hi - lo) * h1) / 2));
    const s = spectrum(x, Math.floor(px * per), size);
    for (let y = 0; y < h2; y++) {
      const f = 40 * 400 ** (1 - y / h2);
      const v = Math.max(0, Math.min(1, (db(s[Math.round((f * size) / RATE)]! / 300) + 75) / 75));
      const o = (y * w + px) * 4;
      img.data[o] = 255 * v ** 0.8; img.data[o + 1] = 255 * v ** 1.8; img.data[o + 2] = 120 * v ** 3 + 40 * v; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, h1);
  g.fillStyle = '#fff'; g.font = '12px sans-serif';
  g.fillText(`${label}  ${buf.duration.toFixed(1)} s`, 6, 14);
  for (const f of [100, 1000, 10000]) g.fillText(`${f}`, 2, h1 + h2 * (1 - Math.log(f / 40) / Math.log(400)));
  return c.toDataURL('image/png').split(',')[1] ?? '';
}

export interface Extras { wav?: boolean; image?: boolean }

function finish(buf: AudioBuffer, dry: AudioBuffer | null, label: string, x: Extras): Measure {
  const m = measure(buf, dry);
  if (x.wav) m.wav = wav(buf);
  if (x.image) m.image = picture(buf, label);
  return m;
}

const api = {
  async sfx(id: SfxId, o: SfxOptions, seconds: number, seed: number, x: Extras): Promise<Measure> {
    const cue: Cue[] = [[LEAD_IN, (e) => e.play(id, o)]];
    const [wet, dry] = await Promise.all([render(LEAD_IN + seconds, seed, false, cue), render(LEAD_IN + seconds, seed, true, cue)]);
    const m = finish(wet, dry, id, x);
    m.duration -= LEAD_IN;
    m.dryEnd -= LEAD_IN;
    return m;
  },

  async loop(kind: 'dash' | 'coil' | 'heart', seed: number, x: Extras): Promise<Measure> {
    const cues: Cue[] = [];
    if (kind === 'dash') cues.push([0, (e) => e.setDash(true, 0.3)], [2.5, (e) => e.setDash(false, 0.3)]);
    if (kind === 'heart') cues.push([0, (e) => e.setHeartbeat(0.7)], [2.5, (e) => e.setHeartbeat(0)]);
    if (kind === 'coil') {
      for (let i = 0; i <= 24; i++) cues.push([i * 0.1, (e) => e.setCoilTension(0.05 + (i / 24) * 0.95)]);
      cues.push([2.5, (e) => e.setCoilTension(0)]);
    }
    const [wet, dry] = await Promise.all([render(5, seed, false, cues), render(5, seed, true, cues)]);
    return finish(wet, dry, kind, x);
  },

  async music(mood: MusicMood, biome: number, seconds: number, seed: number, x: Extras): Promise<Measure> {
    return finish(await render(seconds, seed, false, [[0, (e) => e.setMusic(mood, biome)]], {}, 0.25), null, `${mood} ${biome}`, x);
  },

  /** A round in fast motion, everything on top of each other: the limiter's worst day. */
  async session(biome: number, seed: number, x: Extras): Promise<Measure> {
    const cues: Cue[] = [
      [0, (e) => e.setMusic('home', biome)], [5, (e) => e.setMusic('calm', biome)], [12, (e) => e.setMusic('hunted', biome)],
      [18, (e) => e.setMusic('king', biome)], [18, (e) => e.play('crown')], [25, (e) => e.setMusic('gate', biome)],
      [27.5, (e) => e.play('bossRoar', { voice: biome })], [30, (e) => e.setMusic('boss', biome)], [37, (e) => e.play('bossRage', { voice: biome })],
      [37, (e) => e.setMusic('rage', biome)], [45, (e) => e.play('bossDevour', { voice: biome })], [46, (e) => e.setMusic('victory', biome)],
      [56, (e) => e.setMusic('none', biome)],
    ];
    const r = random(seed);
    for (let t = 5.5; t < 25; t += 0.13 + r() * 0.35) cues.push([t, (e) => e.play('eat', { step: Math.floor(r() * 18), pan: r() - 0.5 })]);
    for (let t = 8; t < 25; t += 3.1) cues.push([t, (e) => e.play('devour', { size: r() })], [t + 0.1, (e) => e.play('bite')], [t + 0.1, (e) => e.play('clash')]);
    for (let t = 31; t < 45; t += 1.7) cues.push([t, (e) => e.play('bossAttack', { voice: biome })], [t + 0.5, (e) => e.play('bossBite', { voice: biome })], [t + 0.5, (e) => e.play('hazardSlam')], [t + 0.6, (e) => e.play('hazardThunder')], [t + 0.6, (e) => e.play('bossHit', { voice: biome })]);
    for (let i = 0; i < 40; i++) cues.push([50 + i * 0.1, (e) => { e.play('coin', { step: i }); e.play('countTick', { step: i }); }]);
    cues.push([54, (e) => e.play('cakeSmash')]);
    return finish(await render(59, seed, false, cues), null, `session ${biome}`, x);
  },

  /** strongest note of the eat sound for every combo step */
  async eatPitches(steps: number): Promise<number[]> {
    const out: number[] = [];
    for (let step = 0; step < steps; step++) {
      const buf = await render(0.8, 11 + step, true, [[LEAD_IN, (e) => e.play('eat', { step })]]);
      out.push(dominant(buf.getChannelData(0), Math.floor((LEAD_IN + 0.05) * RATE), 16384, 150, 5000));
    }
    return out;
  },

  /** loudness with the limiter out of the way, for setting levels.ts */
  async raw(kind: 'sfx' | 'music', id: string, n: number, solo?: Layer): Promise<number> {
    const open: EngineOptions = { limiter: false, ...(solo ? { solo } : {}) };
    if (kind === 'music') return measure(await render(24, 7, false, [[0, (e) => e.setMusic(id as MusicMood, n)]], open), null).mean;
    let sum = 0;
    for (const seed of [1, 2, 3]) sum += measure(await render(3.6, seed, false, [[LEAD_IN, (e) => e.play(id as SfxId, { voice: n })]], open), null).loud / 3;
    return sum;
  },

  async probe(mood: MusicMood, biome: number, o: EngineOptions): Promise<void> {
    await render(20, 1, false, [[0, (e) => e.setMusic(mood, biome)]], o, 0.25);
  },

  /** worst tuning error of each instrument, in cents */
  tuning(ids: readonly Pitched[]): Record<string, number> {
    const bank = new Bank(new OfflineAudioContext(1, 1, RATE), random(3));
    const out: Record<string, number> = {};
    for (const id of ids) {
      let worst = 0;
      for (let m = 44; m <= 88; m += 4) {
        const s = bank.note(id, m);
        const f = dominant(s.buffer.getChannelData(0), 960, 32768, s.freq * 0.94, s.freq * 1.06);
        const cents = 1200 * Math.log2(f / s.freq);
        const reach = Math.abs(1200 * Math.log2(midiToFreq(m) / s.freq));
        if (Math.abs(cents) > Math.abs(worst)) worst = cents;
        if (reach > 260) throw new Error(`${id} ${m}: zone is ${reach} cents away`);
      }
      out[id] = worst;
    }
    return out;
  },

  /** the public class on a real context: silence before unlock, limits, idle cost */
  async lifecycle(): Promise<string[]> {
    const problems: string[] = [];
    const Real = window.AudioContext;
    let made = 0;
    class Counting extends Real {
      constructor(o?: AudioContextOptions) {
        super(o);
        made++;
      }
    }
    window.AudioContext = Counting;
    const a = new GameAudio();
    a.setVolumes(0.5, 0.5);
    a.setMusic('home', 2);
    a.setDash(true, 0.5);
    a.setDash(false, 0.5);
    a.setCoilTension(0.5);
    a.setCoilTension(0);
    a.setHeartbeat(0.3);
    a.setHeartbeat(0);
    a.play('eat');
    a.update(1);
    a.suspend();
    a.resume();
    if (made !== 0) problems.push('AudioContext created before unlock');
    a.unlock();
    a.unlock();
    if (made !== 1) problems.push(`unlock twice made ${made} contexts`);
    a.play('tap');
    const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
    await wait(300);
    for (let i = 0; i < 300; i++) a.play(i % 2 ? 'eat' : 'devour', { step: i });
    const inner = (a as unknown as { engine: AudioEngine; live: AudioContext });
    if (inner.live.state !== 'running') problems.push(`context is ${inner.live.state}`);
    if (inner.engine.voices > 18) problems.push(`${inner.engine.voices} voices at once`);
    for (let i = 0; i < 200; i++) {
      inner.engine.play((['eat', 'bossRoar', 'gem', 'coin', 'crown', 'warp', 'cake', 'bite', 'clash', 'golden'] as const)[i % 10]!, { voice: i % 6 });
      await wait(3);
      if (inner.engine.voices > 18) problems.push(`${inner.engine.voices} voices at once`);
    }
    await wait(300);
    a.suspend();
    await wait(100);
    if (inner.live.state !== 'suspended') problems.push(`suspend left the context ${inner.live.state}`);
    a.resume();
    await wait(4200);
    if (inner.engine.voices !== 0) problems.push(`${inner.engine.voices} voices never ended`);
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) a.update(i / 60);
    const cost = (performance.now() - t0) / 20000;
    if (cost > 0.05) problems.push(`update costs ${cost.toFixed(3)} ms`);
    a.setMusic('none', 0);
    a.suspend();
    window.AudioContext = Real;
    return problems;
  },
};

export type AudioCheck = typeof api;
declare global { interface Window { audioCheck: AudioCheck } }
window.audioCheck = api;
