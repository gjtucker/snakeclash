import type { Bank, Drum, Pitched, WaveId } from './bank.ts';
import { musicTrim } from './levels.ts';
import type { Mixer } from './mixer.ts';
import {
  COUNTER, DEFEAT_STING, HOME_KEY, RAGE_LINES, SCORES, THEME_A, THEME_B, VICTORY_STING,
  type DrumLine, type Harmony, type Lead, type Phrase, type Score, type Sting,
} from './score.ts';
import { degree, fold, midiToFreq, type Key } from './theory.ts';
import type { MusicMood, Random } from './types.ts';

const LAYERS = ['pad', 'comp', 'bass', 'lead', 'counter', 'light', 'heavy', 'tension', 'drone'] as const;
export type Layer = (typeof LAYERS)[number];

/** where each layer sits: [pan, amount of room] */
const PLACE: Record<Layer, readonly [number, number]> = {
  pad: [0, 0.35], comp: [-0.25, 0.18], bass: [0, 0.03], lead: [0.12, 0.3], counter: [-0.15, 0.35],
  light: [0.22, 0.12], heavy: [-0.05, 0.16], tension: [0, 0.08], drone: [0, 0.4],
};

interface Arrangement {
  tempo: number;
  /** layer levels in the order of LAYERS */
  mix: readonly number[];
  /** which eight bars the lead plays, cycling: a, b, a repeated by the second instrument, or a rest */
  form: string;
  dark: boolean;
  shift: number;
}

type Playing = Exclude<MusicMood, 'none'>;

const ARRANGEMENTS: Record<Playing, Arrangement> = {
  //                          pad   comp  bass  lead  cntr  light heavy tens  drone
  home: { tempo: 0.86, mix: [0.9, 0.75, 0.55, 0.8, 0, 0.3, 0, 0, 0], form: 'abc-', dark: false, shift: 0 },
  calm: { tempo: 1, mix: [0.55, 0.8, 0.7, 0.8, 0, 0.8, 0, 0, 0], form: 'a-bc', dark: false, shift: 0 },
  hunted: { tempo: 1.06, mix: [0.5, 0.6, 0.6, 0.6, 0, 0.8, 0.9, 0.95, 0], form: 'a-c-', dark: false, shift: 0 },
  king: { tempo: 1.04, mix: [0.75, 0.85, 0.9, 1, 0.9, 0.8, 0.9, 0, 0], form: 'abab', dark: false, shift: 0 },
  gate: { tempo: 1, mix: [0, 0, 0, 0, 0, 0, 0, 0, 1], form: '-', dark: true, shift: 0 },
  boss: { tempo: 1.16, mix: [0.55, 0.6, 0.9, 0.95, 0.35, 0.5, 1, 1, 0], form: 'abab', dark: true, shift: 0 },
  rage: { tempo: 1.32, mix: [0.6, 0.7, 0.9, 1, 0.85, 0.7, 1.1, 1.15, 0], form: 'ab', dark: true, shift: 2 },
  victory: { tempo: 0.94, mix: [0.8, 0.8, 0.7, 0.75, 0, 0.55, 0, 0, 0], form: '-ab', dark: false, shift: 0 },
  defeat: { tempo: 0.8, mix: [1, 0.65, 0.5, 0.7, 0, 0.2, 0, 0, 0], form: '-cb', dark: false, shift: 0 },
};

const WAVES: readonly string[] = ['reed', 'brass', 'soft', 'growl', 'accordion'];
const isWave = (id: Lead): id is WaveId => WAVES.includes(id);

/** One running arrangement of one biome. A change of biome or of scene starts a new deck and retires the old one. */
class Deck {
  readonly biome: number;
  mood: Playing;
  /** start of the next sixteenth that has not been scheduled */
  next: number;
  retired = false;
  /** when a retired deck has rung out and can be unplugged */
  silentAt = Infinity;
  private readonly score: Score;
  private readonly bank: Bank;
  private readonly ctx: BaseAudioContext;
  private readonly rnd: Random;
  private readonly out: GainNode;
  private readonly send: GainNode;
  private readonly gains = new Map<Layer, GainNode>();
  private readonly nodes: AudioNode[] = [];
  private readonly vibrato: GainNode;
  private readonly lfo: OscillatorNode;
  private readonly solo: Layer | undefined;
  private pending: Playing | null = null;
  private stopAt = Infinity;
  private gone = false;
  private step = 0;
  private bar = 0;
  private sting: Sting | null;
  private readonly bright: boolean;

  constructor(ctx: BaseAudioContext, bank: Bank, mixer: Mixer, rnd: Random, mood: Playing, biome: number, at: number, solo?: Layer) {
    this.solo = solo;
    this.ctx = ctx;
    this.bank = bank;
    this.rnd = rnd;
    this.mood = mood;
    this.biome = biome;
    this.next = at;
    this.score = SCORES[biome] ?? SCORES[0]!;
    this.bright = mood === 'victory' || mood === 'defeat';
    this.sting = mood === 'victory' ? VICTORY_STING : mood === 'defeat' ? DEFEAT_STING : null;

    this.out = ctx.createGain();
    this.send = ctx.createGain();
    this.out.connect(mixer.music);
    this.send.connect(mixer.musicRoom);
    this.nodes.push(this.out, this.send);
    for (const layer of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = this.level(layer);
      const pan = ctx.createStereoPanner();
      pan.pan.value = PLACE[layer][0];
      const room = ctx.createGain();
      room.gain.value = PLACE[layer][1];
      g.connect(pan).connect(this.out);
      pan.connect(room).connect(this.send);
      this.gains.set(layer, g);
      this.nodes.push(g, pan, room);
    }
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 5.1;
    this.vibrato = ctx.createGain();
    this.vibrato.gain.value = 9;
    this.lfo.connect(this.vibrato);
    this.lfo.start();
    this.nodes.push(this.vibrato);
  }

  get harmony(): Harmony {
    if (this.bright) return HOME_KEY;
    return ARRANGEMENTS[this.mood].dark ? this.score.dark : this.score.day;
  }

  get root(): number {
    return this.score.root + ARRANGEMENTS[this.mood].shift;
  }

  /** The new mood takes over on the next bar line. */
  setMood(mood: Playing): void {
    this.pending = mood === this.mood ? null : mood;
  }

  get target(): Playing {
    return this.pending ?? this.mood;
  }

  /** Time of the first bar line that is still free. */
  nextBar(): number {
    return this.step === 0 ? this.next : this.next + (16 - this.step) * this.sixteenth();
  }

  /** Stops writing notes at `at` and fades what still rings. */
  retire(at: number, fade: number): void {
    this.retired = true;
    this.silentAt = at + fade * 6 + 0.1;
    for (const p of [this.out.gain, this.send.gain]) {
      p.cancelScheduledValues(at);
      p.setTargetAtTime(0, at, fade);
    }
    this.stopAt = at;
  }

  dispose(): void {
    this.gone = true;
    this.lfo.stop();
    for (const n of this.nodes) n.disconnect();
  }

  /** Schedules everything that starts before `horizon`. `audible` false keeps the clock running without notes. */
  tick(horizon: number, audible: boolean): void {
    const limit = Math.min(horizon, this.stopAt - 0.001);
    const now = this.ctx.currentTime;
    // After a stall (tab was busy) skip ahead instead of firing all the missed notes at once.
    if (this.next < now - 0.02) this.next = now + 0.03;
    while (this.next < limit) {
      if (this.step === 0 && this.pending) this.turnTo(this.pending);
      if (audible) this.write(this.next, this.step);
      this.next += this.sixteenth();
      if (++this.step === 16) {
        this.step = 0;
        this.bar++;
        if (this.sting && this.bar >= this.sting.bars) {
          this.sting = null;
          this.bar = 0;
        }
      }
    }
  }

  private turnTo(mood: Playing): void {
    // Within a round the tune carries on where it is, always in a sung verse; a new scene starts from the top.
    const newScene = this.mood === 'home' || mood === 'home' || mood === 'boss';
    this.bar = newScene ? 0 : this.bar % 8;
    this.mood = mood;
    this.pending = null;
    for (const layer of LAYERS) this.gains.get(layer)?.gain.setTargetAtTime(this.level(layer), this.next, 0.12);
  }

  private level(layer: Layer): number {
    return (ARRANGEMENTS[this.mood].mix[LAYERS.indexOf(layer)] ?? 0) * musicTrim(this.biome, this.mood);
  }

  private on(layer: Layer): boolean {
    return (ARRANGEMENTS[this.mood].mix[LAYERS.indexOf(layer)] ?? 0) > 0;
  }

  private sixteenth(): number {
    const bpm = this.sting ? this.sting.bpm : this.score.bpm * ARRANGEMENTS[this.mood].tempo;
    return 15 / bpm;
  }

  // ---- writing one sixteenth ----

  private write(time: number, s: number): void {
    const six = this.sixteenth();
    if (this.sting) {
      this.writeSting(this.sting, time, this.bar * 16 + s, six);
      return;
    }
    const { score } = this;
    const arr = ARRANGEMENTS[this.mood];
    const t = time + (s % 4 === 2 ? score.swing * six : s % 2 === 1 ? score.swing * six * 0.5 : 0);
    const part = arr.form[Math.floor(this.bar / 8) % arr.form.length] ?? 'a';
    const bar8 = this.bar % 8;
    const { harmony } = this;
    const chord = (part === 'b' ? harmony.b : harmony.a)[bar8] ?? 0;

    if (this.on('drone')) {
      if (s === 0 && this.bar % 2 === 0) this.drone(time, six * 32);
      return;
    }
    if (s === 0 && this.on('pad')) this.pad(chord, time, six * 16);
    if (this.on('comp')) this.comp(chord, t, s, six);
    if (this.on('bass')) this.bass(chord, t, s, six);
    if (this.on('lead') && part !== '-') this.lead(part, bar8, t, s, six);
    if (part === '-' && (bar8 === 3 || bar8 === 7) && this.on('lead')) this.fill(chord, t, s);
    if (this.on('counter')) this.counter(chord, bar8, t, s, six);
    if (this.on('light')) this.drums(score.light, 'light', t, s);
    if (this.on('heavy')) {
      const kit = this.mood === 'hunted' ? score.hunt : this.mood === 'king' ? score.king : score.boss;
      this.drums(kit, 'heavy', t, s);
      if (this.mood === 'rage') this.drums(RAGE_LINES, 'heavy', t, s);
      if (bar8 === 7 && s >= 12) this.hit('tom', 'heavy', t, 0.35 + (s - 12) * 0.12, 1.25 - (s - 12) * 0.12);
      if (bar8 === 0 && s === 0 && this.mood !== 'hunted') this.hit('cymbal', 'heavy', t, 0.4, 1);
    }
    if (this.on('tension')) this.tension(chord, t, s, six);
  }

  /** chord tone 0-2 = triad (3 = seventh in jazz scores), higher numbers continue upwards */
  private chordTone(chord: number, i: number): number {
    const size = this.score.jazz && !this.bright ? 4 : 3;
    const oct = Math.floor(i / size);
    return degree(this.root, this.harmony.scale, chord + (i - oct * size) * 2) + 12 * oct;
  }

  private pad(chord: number, t: number, dur: number): void {
    const { pad } = this.score;
    const tones = pad.open ? [0, 2] : [0, 1, 2];
    for (const i of tones) {
      const m = fold(this.chordTone(chord, i), 53 + i * 2);
      this.hold(pad.wave, m, t, dur * 1.04, 0.075 * pad.gain, 'pad', { attack: dur * 0.22, release: 0.5, cut: pad.cut, detune: 7 });
    }
  }

  private comp(chord: number, t: number, s: number, six: number): void {
    const { comp } = this.score;
    const c = comp.patterns[this.bar % comp.patterns.length]?.[s] ?? '.';
    if (c === '.') return;
    const vel = comp.gain * (s % 8 === 0 ? 1 : 0.82) * this.human();
    if (c === 'D' || c === 'U' || c === 'S') {
      const n = this.score.jazz ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const k = c === 'U' ? n - 1 - i : i;
        const m = fold(this.chordTone(chord, k), comp.low - 3 + k * 3);
        this.pluck(comp.inst, m, t + i * (c === 'S' ? 0.004 : 0.013), vel * (c === 'U' ? 0.6 : 0.8), 'comp', comp.ring);
      }
      return;
    }
    const i = Number(c);
    const base = fold(this.chordTone(chord, 0), comp.low);
    const m = base + this.chordTone(chord, i) - this.chordTone(chord, 0);
    this.pluck(comp.inst, m, t, vel, 'comp', Math.max(comp.ring, six * 2));
  }

  private bass(chord: number, t: number, s: number, six: number): void {
    const { bass } = this.score;
    const c = bass.pattern[s] ?? '.';
    if (c === '.') return;
    const m = fold(degree(this.root, this.harmony.scale, chord + Number(c)), c === '0' ? 36 : 40);
    this.pluck(bass.inst, m, t, bass.gain * this.human(), 'bass', Math.max(bass.ring, six * 3));
  }

  private lead(part: string, bar8: number, t: number, s: number, six: number): void {
    const voice = part === 'c' ? this.score.second : this.score.lead;
    const ev = eventAt((part === 'b' ? THEME_B : THEME_A)[bar8], s);
    if (!ev || ev[0] === null) return;
    const [deg, len] = ev;
    // Home is the cosy version: the same tune from a music box.
    const inst: Lead = this.mood === 'home' && part !== 'c' ? 'musicbox' : voice.inst;
    const m = degree(this.root, this.harmony.scale, deg) + 12 * voice.octave;
    const vel = voice.gain * (s % 8 === 0 ? 1 : 0.86) * this.human();
    this.sing(inst, m, t, len * six, vel * 0.85, 'lead');
    if (this.mood === 'king' || this.mood === 'rage') this.sing('glock', fold(m, 74), t, len * six, vel * 0.2, 'lead');
    // Now and then a quick grace note from below, like a player enjoying himself.
    if (len >= 4 && !isWave(inst) && this.rnd() < 0.18) {
      this.pluck(inst, degree(this.root, this.harmony.scale, deg - 1) + 12 * voice.octave, t - six * 0.35, vel * 0.4, 'lead', 0.1);
    }
  }

  /** While the tune rests, the second instrument answers with a few improvised chord notes. */
  private fill(chord: number, t: number, s: number): void {
    if (s < 4 || s % 2 === 1 || this.rnd() < 0.35) return;
    const { second } = this.score;
    const inst: Lead = isWave(second.inst) ? this.score.comp.inst : second.inst;
    const m = fold(this.chordTone(chord, Math.floor(this.rnd() * 3)), 67 + (s >= 10 ? 5 : 0));
    this.pluck(inst, m, t, 0.42 * this.human(), 'lead', 0.6);
  }

  private counter(chord: number, bar8: number, t: number, s: number, six: number): void {
    const ev = eventAt(COUNTER[bar8], s);
    if (!ev || ev[0] === null) return;
    const [tone, len] = ev;
    const base = fold(degree(this.root, this.harmony.scale, chord), 50);
    const up = degree(this.root, this.harmony.scale, chord + tone * 2 + (tone === 3 ? 1 : 0)) - degree(this.root, this.harmony.scale, chord);
    this.hold(this.score.counter.inst, base + up, t, len * six * 0.92, 0.15 * this.score.counter.gain, 'counter', {
      attack: 0.025, release: 0.09, cut: 1500, detune: 5,
    });
  }

  private tension(chord: number, t: number, s: number, six: number): void {
    const hunted = this.mood === 'hunted';
    if (s % (hunted ? 4 : 2) !== 0 && !(this.mood === 'rage' && s % 4 === 3)) return;
    const root = fold(degree(this.root, this.harmony.scale, chord), 33);
    // The half step above on the last beat pulls into the next bar.
    const m = s === 14 || (hunted && s === 12) ? root + 1 : s === 6 ? root + 12 : root;
    this.hold('brass', m, t, six * (hunted ? 2.4 : 1.5), hunted ? 0.1 : 0.105, 'tension', { attack: 0.008, release: 0.05, cut: s % 8 === 0 ? 620 : 380, detune: 6 });
    if (hunted && s % 8 === 0) this.pluck('nylon', m + 12, t, 0.5, 'tension', 0.18);
  }

  private drone(t: number, dur: number): void {
    const root = fold(this.root, 34);
    const o = { attack: this.bar === 0 ? 0.7 : dur * 0.3, release: dur * 0.3, cut: 260, detune: 9 };
    this.hold('brass', root, t, dur * 1.1, 0.24, 'drone', o);
    this.hold('soft', root + 12, t, dur * 1.1, 0.3, 'drone', { ...o, cut: 700, detune: 14 });
    this.hold('accordion', root + 19, t, dur * 1.1, 0.2, 'drone', { ...o, cut: 1000, detune: 12 });
    // Far away, something heavy takes its time.
    for (const at of [0.25, 0.5, 0.75]) this.hit('tom', 'drone', t + dur * at, 0.5, 0.5);
    this.pluck('glass', root + 49, t + dur * 0.38, 0.3, 'drone', 2);
  }

  private drums(lines: readonly DrumLine[], layer: Layer, t: number, s: number): void {
    for (const l of lines) {
      const c = l.pattern[s];
      if (c === '.' || c === undefined) continue;
      const v = c === 'X' ? 1 : c === 'x' ? 0.72 : 0.42;
      this.hit(l.drum, layer, t + this.rnd() * 0.005, v * l.gain * this.human(), l.rate);
    }
  }

  private writeSting(sting: Sting, t: number, at: number, six: number): void {
    const root = fold(this.root, 55);
    const scale = HOME_KEY.scale;
    for (const [when, len, deg, under] of sting.tune) {
      if (when !== at) continue;
      const m = degree(root, scale, deg);
      this.hold(sting.wave, m, t, len * six * 0.95, 0.2, 'lead', { attack: 0.02, release: 0.12, cut: 2200, detune: 5 });
      this.hold(sting.wave, degree(root, scale, under), t, len * six * 0.95, 0.12, 'lead', { attack: 0.025, release: 0.12, cut: 1600, detune: 5 });
      this.pluck(sting.bell, m + 12, t, 0.5, 'lead', 1.4);
    }
    for (const [when, len, chord] of sting.chords) {
      if (when !== at) continue;
      this.pluck('bass', fold(degree(root, scale, chord), 36), t, 0.9, 'bass', len * six);
      for (let i = 0; i < 3; i++) {
        const m = fold(degree(root, scale, chord + i * 2), 55 + i * 2);
        this.pluck('uke', m, t + i * 0.014, 0.4, 'comp', 0.9);
        this.hold('accordion', m, t, len * six, 0.06, 'pad', { attack: 0.06, release: 0.25, cut: 1100, detune: 6 });
      }
    }
    for (const [when, drum, gain, rate] of sting.drums) if (when === at) this.hit(drum, 'bass', t, gain, rate);
  }

  // ---- sound makers ----

  private human(): number {
    return 0.92 + this.rnd() * 0.16;
  }

  private sing(inst: Lead, midi: number, t: number, dur: number, vel: number, layer: Layer): void {
    if (isWave(inst)) this.hold(inst, midi, t, dur * 0.94, vel * 0.24, layer, { attack: 0.03, release: 0.09, cut: 1900, detune: 4 });
    else this.pluck(inst, midi, t, vel, layer, dur + 0.5);
  }

  private pluck(inst: Pitched, midi: number, t: number, vel: number, layer: Layer, ring: number): void {
    const s = this.bank.note(inst, midi);
    this.sample(s.buffer, midiToFreq(midi) / s.freq, t, vel, layer, ring);
  }

  private hit(drum: Drum, layer: Layer, t: number, vel: number, rate: number): void {
    this.sample(this.bank.drum(drum).buffer, rate * (0.985 + this.rnd() * 0.03), t, vel, layer, 9);
  }

  private sample(buffer: AudioBuffer, rate: number, at: number, vel: number, layer: Layer, ring: number): void {
    const into = this.gains.get(layer);
    if (!into || (this.solo && this.solo !== layer)) return;
    const { ctx } = this;
    const t = Math.max(ctx.currentTime, at);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    src.start(t);
    if (ring < buffer.duration / rate) {
      g.gain.setTargetAtTime(0, t + ring, 0.05);
      src.stop(t + ring + 0.4);
    }
    src.connect(g).connect(into);
    src.onended = () => g.disconnect();
  }

  private hold(
    wave: WaveId, midi: number, at: number, dur: number, level: number, layer: Layer,
    o: { attack: number; release: number; cut: number; detune: number },
  ): void {
    const into = this.gains.get(layer);
    if (!into || (this.solo && this.solo !== layer)) return;
    const { ctx } = this;
    const t = Math.max(ctx.currentTime, at);
    const f = midiToFreq(midi);
    const env = ctx.createGain();
    const cut = ctx.createBiquadFilter();
    cut.type = 'lowpass';
    cut.Q.value = 0.4;
    // Breath: the tone opens after the attack and settles.
    if (layer === 'pad' || layer === 'drone') {
      cut.frequency.value = o.cut;
    } else {
      // Once per block is plenty here and far cheaper than once per sample.
      cut.frequency.automationRate = 'k-rate';
      cut.frequency.setValueAtTime(o.cut * 0.6, t);
      cut.frequency.linearRampToValueAtTime(o.cut * 1.15, t + o.attack * 1.5);
      cut.frequency.linearRampToValueAtTime(o.cut * 0.85, t + o.attack * 1.5 + 0.4);
    }
    const end = t + Math.max(dur, o.attack + 0.02);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + o.attack);
    env.gain.setTargetAtTime(level * 0.8, t + o.attack, 0.15);
    env.gain.setTargetAtTime(0, end, o.release / 3);
    const stop = end + o.release * 2.5;
    let left = 2;
    for (const cents of [-o.detune, o.detune]) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(this.bank.wave(wave));
      osc.frequency.value = f;
      osc.detune.value = cents;
      this.vibrato.connect(osc.detune);
      osc.connect(cut);
      osc.start(t);
      osc.stop(stop);
      osc.onended = () => {
        if (!this.gone) this.vibrato.disconnect(osc.detune);
        if (--left === 0) env.disconnect();
      };
    }
    cut.connect(env).connect(into);
  }
}

function eventAt(phrase: Phrase | undefined, step: number): Phrase[number] | null {
  if (!phrase) return null;
  let at = 0;
  for (const ev of phrase) {
    if (at === step) return ev;
    if (at > step) return null;
    at += ev[1];
  }
  return null;
}

/** These start and stop at once; everything else waits for the bar line. */
const ABRUPT: readonly MusicMood[] = ['none', 'gate', 'victory', 'defeat'];
/** Moods that share one running deck and only swap layers. */
const FLOW: readonly MusicMood[] = ['home', 'calm', 'hunted', 'king', 'boss', 'rage'];

export class MusicPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mixer: Mixer;
  private readonly rnd: Random;
  private readonly solo: Layer | undefined;
  private deck: Deck | null = null;
  private fading: Deck[] = [];
  private mood: MusicMood = 'none';
  private biome = 0;
  /** set while the music slider is at zero: time passes but no notes are made */
  muted = false;
  /** kept between scenes so effects stay in tune during fades and silence */
  readonly key: Key = { root: SCORES[0]!.root, scale: SCORES[0]!.day.scale };

  /** `solo` leaves out all other layers, for measuring */
  constructor(ctx: BaseAudioContext, bank: Bank, mixer: Mixer, rnd: Random, solo?: Layer) {
    this.solo = solo;
    this.ctx = ctx;
    this.bank = bank;
    this.mixer = mixer;
    this.rnd = rnd;
  }

  set(mood: MusicMood, biome: number): void {
    const b = ((Math.floor(biome) % SCORES.length) + SCORES.length) % SCORES.length;
    if (mood === this.mood && (b === this.biome || mood === 'none')) return;
    const from = this.mood;
    const sameBiome = b === this.biome;
    this.mood = mood;
    this.biome = b;
    const now = this.ctx.currentTime;
    const old = this.deck;

    if (mood === 'none') {
      old?.retire(now, 0.15);
      if (old) this.fading.push(old);
      this.deck = null;
      return;
    }
    if (old && sameBiome && FLOW.includes(mood) && FLOW.includes(from)) {
      old.setMood(mood);
      return;
    }
    const abrupt = !old || ABRUPT.includes(mood) || ABRUPT.includes(from);
    const at = abrupt || !old ? now + (mood === 'gate' ? 0.35 : 0.06) : Math.min(old.nextBar(), now + 2.6);
    if (old) {
      old.retire(abrupt ? now : at, mood === 'gate' ? 0.09 : abrupt ? 0.12 : 0.3);
      this.fading.push(old);
    }
    this.deck = new Deck(this.ctx, this.bank, this.mixer, this.rnd, mood, b, at, this.solo);
    this.prepare(b);
  }

  tick(horizon: number): void {
    const { deck } = this;
    if (deck) {
      deck.tick(horizon, !this.muted);
      this.key.root = deck.root;
      this.key.scale = deck.harmony.scale;
    }
    if (this.fading.length > 0) {
      const now = this.ctx.currentTime;
      for (const d of this.fading) {
        d.tick(horizon, !this.muted);
        if (now > d.silentAt) d.dispose();
      }
      this.fading = this.fading.filter((d) => now <= d.silentAt);
    }
  }

  /** Lines up the instruments of a biome so that they are ready before a mood asks for them. */
  private prepare(biome: number): void {
    const s = SCORES[biome];
    if (!s) return;
    for (const v of [s.lead, s.second]) if (!isWave(v.inst)) this.bank.want(v.inst, s.root + 12 * v.octave, s.root + 12 * v.octave + 14);
    this.bank.want(s.comp.inst, s.comp.low, s.comp.low + 14);
    this.bank.want(s.bass.inst, 36, 48);
    for (const kit of [s.light, s.hunt, s.king, s.boss]) for (const l of kit) this.bank.wantDrum(l.drum);
  }
}
