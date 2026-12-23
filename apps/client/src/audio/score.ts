import type { Drum, Pitched, WaveId } from './bank.ts';
import { AEOLIAN, DORIAN, IONIAN, LYDIAN, MIXOLYDIAN, PHRYGIAN_DOMINANT, type Scale } from './theory.ts';

/**
 * The score is written in scale degrees (0 = tonic, 7 = octave), so one tune can walk through six landscapes:
 * the same melody turns sunny, dusty, icy, shy, lazy or fierce when only the mode under it changes.
 * Lengths are in sixteenths, a bar is 16.
 */
export type Phrase = readonly (readonly [deg: number | null, len: number])[];

/** "The Parade": a snake's wriggle (5-6-5-3), a hop to the tonic, and then the same gesture going somewhere new. */
export const THEME_A: readonly Phrase[] = [
  [[4, 2], [5, 2], [4, 2], [2, 2], [0, 4], [2, 4]],
  [[5, 6], [4, 2], [3, 8]],
  [[3, 2], [4, 2], [3, 2], [1, 2], [-1, 4], [1, 4]],
  [[4, 10], [null, 2], [2, 2], [3, 2]],
  [[4, 2], [5, 2], [4, 2], [2, 2], [7, 4], [6, 2], [5, 2]],
  [[5, 6], [4, 2], [3, 4], [5, 4]],
  [[4, 2], [3, 2], [2, 2], [1, 2], [3, 4], [1, 4]],
  [[0, 6], [4, 2], [7, 6], [null, 2]],
];

/** The wide middle part: the view from the top of the hill. */
export const THEME_B: readonly Phrase[] = [
  [[5, 6], [7, 2], [7, 8]],
  [[6, 6], [4, 2], [4, 8]],
  [[4, 2], [5, 2], [4, 2], [2, 2], [4, 8]],
  [[2, 12], [null, 4]],
  [[3, 2], [4, 2], [3, 2], [1, 2], [3, 4], [5, 4]],
  [[4, 6], [2, 2], [0, 8]],
  [[1, 2], [2, 2], [3, 2], [5, 2], [4, 8]],
  [[4, 4], [3, 4], [2, 4], [1, 4]],
];

/** The King's countermelody, as chord tones (0 root, 1 third, 2 fifth, 3 root above), so it fits any harmony. */
export const COUNTER: readonly Phrase[] = [
  [[0, 3], [0, 1], [1, 4], [2, 8]],
  [[3, 6], [2, 2], [2, 8]],
  [[0, 3], [0, 1], [1, 4], [2, 4], [1, 4]],
  [[2, 8], [2, 3], [2, 1], [3, 4]],
  [[0, 3], [0, 1], [1, 4], [2, 8]],
  [[3, 6], [2, 2], [3, 8]],
  [[2, 3], [2, 1], [1, 4], [2, 3], [2, 1], [3, 4]],
  [[3, 12], [null, 4]],
];

/** Chord roots as scale degrees, one per bar. */
export interface Harmony {
  scale: Scale;
  a: readonly number[];
  b: readonly number[];
}

const MAJOR: Harmony = { scale: IONIAN, a: [0, 3, 4, 0, 5, 3, 4, 0], b: [3, 4, 0, 5, 3, 0, 1, 4] };
const MINOR: Harmony = { scale: AEOLIAN, a: [0, 3, 6, 0, 5, 3, 6, 0], b: [3, 4, 2, 5, 3, 0, 3, 2] };
/** Victory and defeat always land here: sunshine whatever the biome. */
export const HOME_KEY = MAJOR;

export type Lead = Pitched | WaveId;

/** x = hit, X = accent, o = soft, . = rest; one character per sixteenth */
export interface DrumLine {
  drum: Drum;
  pattern: string;
  gain: number;
  rate: number;
}

const line = (drum: Drum, pattern: string, gain: number, rate = 1): DrumLine => ({ drum, pattern, gain, rate });

export interface Score {
  bpm: number;
  /** how late the off-beat eighths come, as a part of a sixteenth */
  swing: number;
  root: number;
  day: Harmony;
  /** the darker harmony used for bosses */
  dark: Harmony;
  /** adds the seventh to the chords */
  jazz: boolean;
  lead: { inst: Lead; octave: number; gain: number };
  /** takes the tune on repeats */
  second: { inst: Lead; octave: number; gain: number };
  counter: { inst: WaveId; gain: number };
  comp: {
    inst: Pitched;
    /** digits = chord tone (0-5), D = strum down, U = strum up, S = short stab */
    patterns: readonly string[];
    low: number;
    gain: number;
    ring: number;
  };
  bass: { inst: Pitched; pattern: string; gain: number; ring: number };
  pad: { wave: WaveId; cut: number; gain: number; /** open fifth instead of the full chord */ open: boolean };
  light: readonly DrumLine[];
  hunt: readonly DrumLine[];
  king: readonly DrumLine[];
  boss: readonly DrumLine[];
}

export const SCORES: readonly Score[] = [
  // Clover Court: a picnic band. Ukulele, marimba, shaker.
  {
    bpm: 106, swing: 0.34, root: 55, day: MAJOR, dark: MINOR, jazz: false,
    lead: { inst: 'marimba', octave: 1, gain: 1 },
    second: { inst: 'reed', octave: 0, gain: 0.8 },
    counter: { inst: 'brass', gain: 0.63 },
    comp: { inst: 'uke', patterns: ['D...D.U...U.D.U.', 'D...D.U.D.U.D.U.'], low: 60, gain: 0.4, ring: 0.34 },
    bass: { inst: 'bass', pattern: '0.....0.4.....4.', gain: 0.65, ring: 0.3 },
    pad: { wave: 'accordion', cut: 900, gain: 0.4, open: false },
    light: [line('shaker', 'x.o.X.o.x.o.X.o.', 0.7), line('wood', '......o.......o.', 0.4, 1.1)],
    hunt: [line('dum', 'X.....x...x.....', 0.85), line('tek', '....x..o....x.oo', 0.55)],
    king: [line('kick', 'X.....x.X.......', 0.8), line('clap', '....X.......X...', 0.7), line('triangle', 'x...x...x...x...', 0.4)],
    boss: [line('kick', 'X..x..X.X..x..X.', 0.9), line('tom', '..x..x....x..xxx', 0.6), line('clap', '....X.......X...', 0.7)],
  },
  // Amber Dunes: a caravan at sundown. Oud, frame drum, the flat second everywhere.
  {
    bpm: 98, swing: 0, root: 50, dark: { scale: PHRYGIAN_DOMINANT, a: [0, 3, 1, 0, 0, 3, 1, 0], b: [3, 6, 0, 0, 3, 0, 1, 6] }, jazz: false,
    day: { scale: PHRYGIAN_DOMINANT, a: [0, 3, 6, 0, 0, 3, 1, 0], b: [3, 6, 0, 0, 3, 0, 1, 6] },
    lead: { inst: 'oud', octave: 1, gain: 1 },
    second: { inst: 'reed', octave: 1, gain: 0.62 },
    counter: { inst: 'brass', gain: 0.63 },
    comp: { inst: 'oud', patterns: ['0..2..3.0..2..1.', '0..2..3.4.3.2.1.'], low: 50, gain: 0.47, ring: 0.5 },
    bass: { inst: 'bass', pattern: '0.....0.0...4...', gain: 0.72, ring: 0.4 },
    pad: { wave: 'reed', cut: 650, gain: 0.4, open: true },
    light: [line('dum', 'X.......x.......', 0.6), line('tek', '..x...x.....x.oo', 0.45, 1.1), line('shaker', 'o.o.o.o.o.o.o.o.', 0.35, 0.8)],
    hunt: [line('dum', 'X.x...x.X.x.....', 0.8), line('tek', '...xx..x...xx.xx', 0.5, 0.95)],
    king: [line('dum', 'X.....x.X.x.....', 0.8), line('clap', '....X.......X.x.', 0.6, 1.1), line('triangle', 'x.x.x.x.x.x.x.x.', 0.28, 1.2)],
    boss: [line('tom', 'X..X..X.X..X..x.', 0.85, 0.8), line('tek', '.xx.xx.x.xx.xxxx', 0.5), line('clap', '....X.......X...', 0.6)],
  },
  // Glimmer Floe: slow light through ice. Glass bells and wide soft chords in Lydian.
  {
    bpm: 84, swing: 0, root: 53, dark: MINOR, jazz: false,
    day: { scale: LYDIAN, a: [0, 1, 4, 0, 5, 1, 4, 0], b: [5, 4, 0, 5, 1, 0, 4, 2] },
    lead: { inst: 'glass', octave: 1, gain: 1 },
    second: { inst: 'musicbox', octave: 1, gain: 0.9 },
    counter: { inst: 'soft', gain: 0.47 },
    comp: { inst: 'musicbox', patterns: ['0.1.2.3.4.3.2.1.', '0.2.4.2.3.1.2.1.'], low: 65, gain: 0.48, ring: 0.9 },
    bass: { inst: 'bass', pattern: '0.........4.....', gain: 0.9, ring: 0.9 },
    pad: { wave: 'soft', cut: 1500, gain: 0.48, open: false },
    light: [line('triangle', 'o.......o...o...', 0.7, 0.9), line('brush', '....x.......x...', 0.85)],
    hunt: [line('kick', 'X.....x...X.....', 0.8), line('tick', 'x.oox.oox.oox.oo', 0.5, 0.9)],
    king: [line('kick', 'X.......X.x.....', 0.8), line('brush', '....X.......X..o', 0.8), line('triangle', 'x.o.x.o.x.o.x.o.', 0.4)],
    boss: [line('kick', 'X..x....X..x..x.', 0.9), line('tom', '....x.x.....x.xx', 0.65, 1.1), line('tick', 'xoxoxoxoxoxoxoxo', 0.45, 0.9)],
  },
  // Lantern Hollow: a night walk. Kalimba in Dorian, clarinet, wood knocking on wood.
  {
    bpm: 92, swing: 0.4, root: 52, dark: MINOR, jazz: false,
    day: { scale: DORIAN, a: [0, 3, 6, 0, 2, 3, 6, 0], b: [3, 4, 0, 2, 3, 0, 1, 2] },
    lead: { inst: 'kalimba', octave: 1, gain: 1 },
    second: { inst: 'reed', octave: 0, gain: 0.8 },
    counter: { inst: 'reed', gain: 0.4 },
    comp: { inst: 'kalimba', patterns: ['0...2.3...2.4...', '0..2..3...4.2...'], low: 52, gain: 0.6, ring: 0.8 },
    bass: { inst: 'nylon', pattern: '0.....4.0.....2.', gain: 0.43, ring: 0.28 },
    pad: { wave: 'reed', cut: 520, gain: 0.34, open: false },
    light: [line('wood', 'x.....o...x.o...', 0.5, 0.75), line('shaker', '....x.......x.o.', 0.5, 0.8)],
    hunt: [line('dum', 'X.....X...x.....', 0.85, 0.9), line('wood', '..x.x..x..x.x.xx', 0.45, 0.65)],
    king: [line('kick', 'X.....x.X.....x.', 0.8), line('clap', '....X.......X...', 0.6, 0.9), line('wood', 'x.x.xx.xx.x.xx.x', 0.35)],
    boss: [line('tom', 'X..x..X...X.x.X.', 0.9, 0.75), line('wood', 'x.xxx.xxx.xxx.xx', 0.45, 0.6), line('clap', '....X.......X...', 0.6, 0.85)],
  },
  // Tidepool Steps: bossa at the shore. Steel pan, nylon guitar with sevenths.
  {
    bpm: 114, swing: 0.08, root: 57, dark: MINOR, jazz: true,
    day: { scale: MIXOLYDIAN, a: [0, 3, 6, 0, 5, 3, 6, 0], b: [3, 4, 0, 5, 3, 0, 1, 6] },
    lead: { inst: 'pan', octave: 0, gain: 1 },
    second: { inst: 'marimba', octave: 1, gain: 0.85 },
    counter: { inst: 'accordion', gain: 0.45 },
    comp: { inst: 'nylon', patterns: ['S..S..S...S..S..', 'S..S..S..S..S...'], low: 57, gain: 0.29, ring: 0.2 },
    bass: { inst: 'bass', pattern: '0.....04......4.', gain: 0.63, ring: 0.32 },
    pad: { wave: 'soft', cut: 1100, gain: 0.4, open: false },
    light: [line('shaker', 'xoxoXoxoxoxoXoxo', 0.55, 1.1), line('rim', 'x..x..x...x..x..', 0.45, 0.9)],
    hunt: [line('dum', 'X..x..X.X..x..X.', 0.7, 1.1), line('tek', '..x..x....x..x.x', 0.5, 1.1)],
    king: [line('kick', 'X..xX..xX..xX..x', 0.7), line('clap', '....X.......X..x', 0.6), line('triangle', '..x...x...x...x.', 0.45)],
    boss: [line('kick', 'X..xX..xX..xX..x', 0.85), line('tom', '..x...x...x.xxxx', 0.65, 1.15), line('rim', 'x..x..x...x..x..', 0.6, 0.7)],
  },
  // Ember Terrace: the volcano's brass band. Low toms, reeds, natural minor.
  {
    bpm: 102, swing: 0, root: 48, day: MINOR, jazz: false,
    dark: { scale: AEOLIAN, a: [0, 5, 6, 0, 5, 3, 6, 0], b: [3, 4, 2, 5, 3, 0, 3, 2] },
    lead: { inst: 'brass', octave: 1, gain: 0.85 },
    second: { inst: 'marimba', octave: 1, gain: 1 },
    counter: { inst: 'brass', gain: 0.63 },
    comp: { inst: 'marimba', patterns: ['0.0.2.0.3.0.2.0.', '0.0.2.0.3.2.4.2.'], low: 48, gain: 0.45, ring: 0.4 },
    bass: { inst: 'nylon', pattern: '0...0..00...4...', gain: 0.4, ring: 0.35 },
    pad: { wave: 'accordion', cut: 480, gain: 0.45, open: true },
    light: [line('tom', 'x.....o.x.......', 0.5, 0.7), line('shaker', '..x...x...x...x.', 0.45, 0.75)],
    hunt: [line('tom', 'X..x..x.X..x..xx', 0.75, 0.7), line('tek', '....x.......x..o', 0.5, 0.8)],
    king: [line('tom', 'X.....x.X.x.....', 0.8, 0.75), line('clap', '....X.......X...', 0.65, 0.9), line('rim', 'x.xxx.xxx.xxx.xx', 0.35, 0.8)],
    boss: [line('tom', 'X.xX.xX.X.xX.xXx', 0.55, 0.7), line('kick', 'X...X...X...X...', 0.6), line('clap', '....X.......X..x', 0.6, 0.9)],
  },
];

/** Extra sixteenths that turn a boss fight into a rage. */
export const RAGE_LINES: readonly DrumLine[] = [
  line('tick', 'XxxxXxxxXxxxXxxx', 0.4, 0.8),
  line('kick', 'X...X...X...X...', 0.7),
];

/** [start sixteenth, length, degree]: played once, with a third or sixth below where `harmony` says so */
export interface Sting {
  bpm: number;
  bars: number;
  tune: readonly (readonly [at: number, len: number, deg: number, under: number])[];
  chords: readonly (readonly [at: number, len: number, root: number])[];
  wave: WaveId;
  bell: Pitched;
  drums: readonly (readonly [at: number, drum: Drum, gain: number, rate: number])[];
}

export const VICTORY_STING: Sting = {
  bpm: 116, bars: 3, wave: 'brass', bell: 'glock',
  tune: [
    [0, 2, 4, 2], [2, 1, 4, 2], [3, 1, 4, 2], [4, 4, 7, 4], [8, 3, 5, 3], [11, 1, 6, 4], [12, 4, 7, 5],
    [16, 3, 8, 6], [19, 1, 7, 4], [20, 4, 8, 6], [24, 18, 11, 9],
  ],
  chords: [[0, 8, 0], [8, 8, 3], [16, 8, 4], [24, 22, 0]],
  drums: [
    [0, 'tom', 0.6, 1.1], [2, 'tom', 0.45, 1.1], [3, 'tom', 0.5, 1.1], [4, 'kick', 0.9, 1], [8, 'kick', 0.7, 1], [12, 'tom', 0.7, 0.9],
    [16, 'kick', 0.8, 1], [20, 'tom', 0.6, 0.9], [21, 'tom', 0.6, 1], [22, 'tom', 0.7, 1.1], [23, 'tom', 0.8, 1.2],
    [24, 'kick', 1, 0.9], [24, 'cymbal', 0.9, 1], [24, 'clap', 0.6, 1],
  ],
};

/** Sinks for a bar, then picks itself up and ends higher than it began. */
export const DEFEAT_STING: Sting = {
  bpm: 88, bars: 3, wave: 'reed', bell: 'kalimba',
  tune: [
    [0, 4, 4, 2], [4, 4, 2, 0], [8, 6, 3, 1], [14, 2, 1, -1],
    [16, 6, 2, 0], [22, 2, 3, 1], [24, 4, 4, 2], [28, 4, 6, 4], [32, 14, 7, 4],
  ],
  chords: [[0, 8, 5], [8, 8, 3], [16, 8, 0], [24, 8, 4], [32, 14, 0]],
  drums: [[0, 'kick', 0.5, 0.9], [16, 'kick', 0.45, 0.9], [32, 'kick', 0.5, 0.9], [32, 'triangle', 0.4, 0.8]],
};
