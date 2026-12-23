import type { Voice } from './voice.ts';
import { bossAttack, bossBite, bossCrack, bossDevour, bossHit, bossOpen, bossRage, bossReady, bossRoar, bossStun, bossWarn } from './sfx-boss.ts';
import { comboNote } from './theory.ts';
import type { SfxId } from './types.ts';

/** What a recipe may depend on, already cleaned up: size 0..1, voice 0..5. */
export interface Shape {
  step: number;
  size: number;
  voice: number;
}

export interface Effect {
  /** 0 = expendable .. 3 = never dropped */
  prio: 0 | 1 | 2 | 3;
  /** seconds before the same effect may start again */
  gap: number;
  /** copies that may sound together */
  max: number;
  /** amount of shared room */
  room: number;
  /** saturation: how hard the recipe is pushed into overtones */
  drive?: number;
  /** music level while it plays, and for how long */
  duck?: readonly [depth: number, hold: number];
  make(v: Voice, s: Shape): void;
}

/** bigger snakes are deeper: factor on frequencies */
const deep = (s: Shape): number => 2 ** (-s.size * 0.6);

/** the lip pop at the heart of every eating sound: a very fast upward chirp */
function pop(v: Voice, at: number, f: number, g: number): void {
  v.tone({ at, f: f * v.tune, to: f * 2.6 * v.tune, bend: 0.035, dur: 0.075, g, a: 0.002 });
  v.hiss({ at, dur: 0.018, g: g * 0.5, f: f * 5, q: 1, color: 'white' });
}

/** a swallow: the throat closes, drops, and lets go with a wet blip */
function gulp(v: Voice, at: number, f: number, g: number, dur: number): void {
  v.tone({ at, f: f * 2.4, to: f * 0.55, bend: dur * 0.75, dur, g, a: 0.008, hold: dur * 0.25, wave: 'soft' });
  v.tone({ at, f: f * 4.8, to: f * 1.5, bend: dur * 0.7, dur: dur * 0.9, g: g * 0.55, a: 0.012, hold: dur * 0.2, wave: 'soft' });
  v.tone({ at: at + dur * 0.62, f: f * 0.8, to: f * 2.1, bend: 0.07, dur: 0.13, g: g * 0.7, a: 0.006 });
  v.hiss({ at, dur: dur * 0.9, g: g * 0.9, f: f * 8, to: f * 3, q: 2.5, a: 0.02 });
}

export const EFFECTS: Record<SfxId, Effect> = {
  eat: {
    prio: 1, gap: 0.03, max: 5, room: 0.1,
    make(v, s) {
      const m = comboNote(v.key, s.step);
      pop(v, 0, 330 * deep(s), 0.42 + s.size * 0.25);
      v.note('marimba', m, 0.75, 0.008);
      // A little shine grows with the combo, on the octave so the note stays the note.
      v.note('kalimba', m + (s.step > 11 ? 0 : 12), 0.06 + Math.min(0.16, s.step * 0.012), 0.014);
    },
  },
  golden: {
    prio: 2, gap: 0.1, max: 2, room: 0.35, duck: [0.6, 0.35],
    make(v, s) {
      pop(v, 0, 260 * deep(s), 0.6);
      [0, 2, 4, 7, 9].forEach((d, i) => v.note(i % 2 ? 'musicbox' : 'glock', v.k(d, 72), 0.42, 0.03 + i * 0.062));
      v.note('marimba', v.k(0, 60), 0.5, 0.02);
      v.hiss({ at: 0.05, dur: 0.6, g: 0.07, f: 5200, to: 8200, q: 1.4, a: 0.12, color: 'white' });
    },
  },
  goldenSpawn: {
    prio: 2, gap: 0.4, max: 1, room: 0.55, duck: [0.65, 0.5],
    make(v) {
      v.note('glock', v.k(4, 72), 0.5);
      v.note('musicbox', v.k(4, 72), 0.3, 0.002);
      v.note('glock', v.k(7, 72), 0.6, 0.16);
      v.note('glass', v.k(4, 72), 0.25, 0.16);
      v.note('musicbox', v.k(9, 72), 0.3, 0.32);
    },
  },
  cluster: {
    prio: 1, gap: 0.06, max: 3, room: 0.15,
    make(v, s) {
      for (let i = 0; i < 3; i++) {
        const at = i * 0.05 * v.vary(0.15);
        pop(v, at, (300 + i * 60) * deep(s), 0.36);
        v.note('marimba', comboNote(v.key, s.step + i * 2), 0.5, at + 0.008);
      }
    },
  },
  devour: {
    prio: 3, gap: 0.08, max: 3, room: 0.18, drive: 0.9, duck: [0.45, 0.4],
    make(v, s) {
      const d = deep(s);
      v.hiss({ dur: 0.07, g: 0.5, f: 1100 * d, q: 0.7 });
      v.crumbs(4, 0, 0.09, 0.4, 700 * d, 2600 * d);
      gulp(v, 0.05, 150 * d * v.tune, 0.85, 0.34);
      gulp(v, 0.36, 105 * d * v.tune, 0.5, 0.24);
      v.drum('dum', 0.55, 0.05, 0.95 * d);
      v.note('marimba', v.k(0, 48), 0.4, 0.06);
      v.note('marimba', v.k(4, 48), 0.32, 0.12);
      v.note('marimba', v.k(7, 48), 0.36, 0.18);
    },
  },
  devoured: {
    prio: 3, gap: 0.5, max: 1, room: 0.35, drive: 0.7, duck: [0.25, 1.1],
    make(v) {
      v.hiss({ dur: 0.09, g: 0.5, f: 800, q: 0.7 });
      gulp(v, 0.04, 120 * v.tune, 0.85, 0.42);
      v.drum('dum', 0.45, 0.04, 0.85);
      // Down, down, and a small hop up at the end: cheer up, try again.
      v.note('kalimba', v.k(4, 60), 0.42, 0.42);
      v.note('kalimba', v.k(2, 60), 0.42, 0.6);
      v.note('kalimba', v.k(1, 60), 0.4, 0.78);
      v.note('kalimba', v.k(4, 60), 0.42, 1.02);
    },
  },
  bite: {
    prio: 2, gap: 0.06, max: 3, room: 0.12, duck: [0.75, 0.15],
    make(v, s) {
      const d = deep(s);
      v.drum('wood', 0.8, 0, 1.15 * d);
      v.crumbs(5, 0, 0.1, 0.5, 900 * d, 3800 * d);
      v.tone({ at: 0.01, f: 240 * d * v.tune, to: 95 * d, dur: 0.16, g: 0.45, wave: 'triangle' });
      v.note('marimba', v.k(4, 60), 0.3, 0.03);
    },
  },
  bitten: {
    prio: 3, gap: 0.15, max: 2, room: 0.15, duck: [0.5, 0.3],
    make(v) {
      v.drum('wood', 0.9, 0, 0.72);
      v.crumbs(6, 0, 0.13, 0.55, 600, 2600);
      v.tone({ at: 0.03, f: 620 * v.tune, to: 250, bend: 0.2, dur: 0.28, g: 0.24, a: 0.015, wave: 'reed', lp: 1500, vib: [17, 60] });
      v.drum('dum', 0.6, 0, 0.9);
    },
  },
  bump: {
    prio: 2, gap: 0.12, max: 2, room: 0.12, drive: 0.8,
    make(v, s) {
      const d = deep(s);
      v.drum('wood', 1.1, 0, 0.66 * d);
      v.tone({ f: 260 * d * v.tune, to: 165 * d, bend: 0.09, dur: 0.3, g: 0.5, wave: 'soft', vib: [19, 130] });
      v.hiss({ dur: 0.04, g: 0.3, f: 700, q: 0.8 });
    },
  },
  clash: {
    prio: 2, gap: 0.12, max: 2, room: 0.25, duck: [0.6, 0.25],
    make(v) {
      v.drum('wood', 0.9, 0, 0.95);
      v.drum('wood', 0.8, 0.018, 1.32);
      v.drum('dum', 0.7, 0, 1.1);
      v.note('pan', v.k(0, 60), 0.22, 0.004);
      v.note('pan', v.k(4, 60), 0.2, 0.012);
      v.crumbs(3, 0.01, 0.08, 0.3, 1500, 4000);
    },
  },
  near: {
    prio: 1, gap: 0.25, max: 2, room: 0.15,
    make(v, s) {
      const d = deep(s);
      v.hiss({ dur: 0.34, g: 0.95, a: 0.13, f: 520 * d * v.tune, to: 1900 * d, q: 1.6 });
      v.hiss({ at: 0.05, dur: 0.3, g: 0.45, a: 0.1, f: 2600, to: 900, q: 1.2 });
      v.tone({ dur: 0.3, a: 0.12, f: 190 * d, to: 120 * d, g: 0.2, wave: 'soft' });
    },
  },
  dashStart: {
    prio: 1, gap: 0.15, max: 2, room: 0.08,
    make(v, s) {
      const d = deep(s);
      v.hiss({ dur: 0.2, g: 0.85, a: 0.015, f: 500 * d, to: 1700 * d, q: 0.9 });
      v.tone({ dur: 0.16, f: 170 * d * v.tune, to: 420 * d, g: 0.36, a: 0.01, wave: 'soft' });
      v.drum('brush', 0.5, 0.02, 1.1);
    },
  },
  crown: {
    prio: 3, gap: 0.8, max: 1, room: 0.45, duck: [0.32, 1.5],
    make(v) {
      const horn = (d: number, at: number, dur: number, g: number): void => {
        const f = v.hz(d, 60);
        v.tone({ at, f, dur, g, a: 0.02, hold: dur * 0.55, wave: 'brass', lp: 900, lpTo: 2600, vib: [5.5, 9] });
        v.tone({ at: at + 0.004, f: f * 1.004, dur, g: g * 0.6, a: 0.025, hold: dur * 0.5, wave: 'accordion', lp: 2400 });
      };
      // ta-ta-ta TAAA, ta-TAAA. Open fifths and octaves fit major and minor biomes alike.
      horn(4, 0, 0.13, 0.26);
      horn(4, 0.12, 0.13, 0.26);
      horn(4, 0.24, 0.13, 0.28);
      horn(7, 0.36, 0.42, 0.34);
      horn(4, 0.36, 0.42, 0.2);
      horn(8, 0.72, 0.16, 0.28);
      horn(11, 0.88, 0.85, 0.32);
      horn(7, 0.88, 0.85, 0.24);
      horn(4, 0.88, 0.85, 0.16);
      v.drum('tom', 0.7, 0.36, 0.9);
      v.drum('tom', 0.5, 0.78, 1.1);
      v.drum('tom', 0.85, 0.88, 0.8);
      v.drum('cymbal', 0.5, 0.88);
      v.note('glock', v.k(7, 72), 0.32, 0.36);
      v.note('glock', v.k(11, 72), 0.34, 0.88);
      v.note('glock', v.k(14, 72), 0.26, 0.98);
    },
  },
  crownLost: {
    prio: 2, gap: 0.8, max: 1, room: 0.3, duck: [0.6, 0.5],
    make(v) {
      v.tone({ f: v.hz(4, 60), dur: 0.22, g: 0.3, a: 0.02, hold: 0.1, wave: 'reed', lp: 1700 });
      v.tone({ at: 0.18, f: v.hz(1, 60), to: v.hz(0, 60), bend: 0.3, dur: 0.42, g: 0.3, a: 0.02, hold: 0.15, wave: 'reed', lp: 1400, vib: [7, 30] });
      // The crown rolls away on its rim.
      for (let i = 0; i < 6; i++) v.drum('triangle', 0.24 * 0.82 ** i, 0.1 + 0.5 * (1 - 0.72 ** i), 0.8 + i * 0.03);
    },
  },
  coilCharge: {
    prio: 2, gap: 0.3, max: 1, room: 0.12,
    make(v) {
      // Rope drawn tight round a peg: ratchet clicks that come faster and higher.
      for (let i = 0; i < 7; i++) v.drum('rim', 0.4 + i * 0.05, 0.42 * (1 - 0.8 ** i) * 1.26, 0.6 + i * 0.09);
      v.tone({ dur: 0.46, a: 0.1, hold: 0.2, f: 150 * v.tune, to: 330, g: 0.3, wave: 'accordion', lp: 700, lpTo: 1600 });
      v.hiss({ dur: 0.44, a: 0.2, g: 0.4, f: 600, to: 1500, q: 3 });
    },
  },
  coilClose: {
    prio: 3, gap: 0.2, max: 1, room: 0.25, drive: 0.7, duck: [0.45, 0.45],
    make(v, s) {
      const d = deep(s);
      // squeeze ...
      v.tone({ dur: 0.17, f: 260 * d * v.tune, to: 780 * d, g: 0.34, a: 0.03, hold: 0.1, wave: 'reed', lp: 2200, vib: [31, 45] });
      v.hiss({ dur: 0.17, g: 0.45, a: 0.12, f: 900, to: 2600, q: 5 });
      // ... pop!
      v.tone({ at: 0.16, f: 170 * d, to: 560 * d, bend: 0.045, dur: 0.13, g: 0.95, a: 0.002 });
      v.tone({ at: 0.165, f: 160 * d, to: 62 * d, bend: 0.12, dur: 0.3, g: 0.8, a: 0.003 });
      v.hiss({ at: 0.16, dur: 0.05, g: 0.8, f: 2000, q: 0.6, color: 'white' });
      [0, 4, 7].forEach((n, i) => v.note('marimba', v.k(n, 60), 0.42, 0.18 + i * 0.035));
    },
  },
  coilDrain: {
    prio: 1, gap: 0.09, max: 2, room: 0.08,
    make(v, s) {
      const f = (340 + (s.step % 8) * 34) * v.vary(0.09);
      v.tone({ dur: 0.12, f: f * 1.5, to: f * 0.75, bend: 0.06, g: 0.5, a: 0.006, wave: 'soft' });
      v.tone({ at: 0.05, dur: 0.07, f: f * 0.9, to: f * 1.9, g: 0.4, a: 0.004 });
      v.hiss({ dur: 0.08, g: 0.22, f: f * 4, q: 3 });
    },
  },
  coilBreak: {
    prio: 3, gap: 0.2, max: 1, room: 0.25, duck: [0.6, 0.3],
    make(v) {
      v.note('oud', v.k(0, 48), 0.7);
      v.note('oud', v.k(4, 48), 0.6, 0.006);
      v.tone({ dur: 0.42, f: 330 * v.tune, to: 165, bend: 0.12, g: 0.4, a: 0.002, wave: 'triangle', vib: [24, 160] });
      v.drum('clap', 0.6, 0.004, 1.2);
      v.hiss({ at: 0.03, dur: 0.28, g: 0.5, a: 0.04, f: 700, to: 2400, q: 1.1 });
    },
  },
  shield: {
    prio: 2, gap: 0.2, max: 2, room: 0.4, duck: [0.8, 0.2],
    make(v) {
      [0, 4, 7, 9].forEach((d, i) => v.note('glass', v.k(d, 67), 0.36 - i * 0.04, i * 0.028));
      v.tone({ dur: 0.45, f: 220, to: 440, bend: 0.18, g: 0.28, a: 0.06, wave: 'soft' });
      v.drum('kick', 0.4, 0, 1.6);
    },
  },
  puff: {
    prio: 1, gap: 0.08, max: 3, room: 0.25,
    make(v) {
      v.hiss({ dur: 0.24, g: 0.9, a: 0.018, f: 480 * v.tune, to: 260, q: 0.7 });
      v.tone({ dur: 0.14, f: 190 * v.tune, to: 110, g: 0.4, wave: 'soft' });
      v.note('kalimba', v.k(4, 67), 0.34, 0.05);
      v.note('kalimba', v.k(7, 67), 0.3, 0.12);
    },
  },
  geyser: {
    prio: 1, gap: 0.2, max: 2, room: 0.25,
    make(v) {
      v.hiss({ dur: 0.85, g: 0.8, a: 0.09, hold: 0.2, f: 420, to: 1900, q: 0.7, am: [17, 0.35] });
      v.tone({ dur: 0.3, f: 75, to: 150, g: 0.6, a: 0.02, wave: 'soft' });
      for (let i = 0; i < 5; i++) {
        const f = 260 + v.rnd() * 420;
        v.tone({ at: 0.05 + i * 0.085, dur: 0.07, f, to: f * 1.9, g: 0.2, a: 0.004 });
      }
    },
  },
  vent: {
    prio: 1, gap: 0.2, max: 2, room: 0.15,
    make(v) {
      v.hiss({ dur: 0.6, g: 0.85, a: 0.1, hold: 0.08, f: 380 * v.tune, to: 1500, q: 1.8 });
      v.tone({ dur: 0.45, a: 0.1, f: v.hz(0, 55), to: v.hz(4, 55), g: 0.16, wave: 'soft' });
      v.drum('brush', 0.35, 0.03, 0.8);
    },
  },
  riddle: {
    prio: 3, gap: 0.8, max: 1, room: 0.35, duck: [0.6, 0.9],
    make(v) {
      // A raised eyebrow in four notes: tiptoe, tiptoe, hmmm?
      v.note('uke', v.k(0, 55), 0.55);
      v.note('uke', v.k(2, 55), 0.55, 0.15);
      v.note('uke', v.k(4, 55), 0.55, 0.3);
      v.drum('tick', 0.35, 0.15);
      v.tone({ at: 0.46, f: v.hz(5, 55), to: v.hz(8, 55), bend: 0.3, dur: 0.6, g: 0.36, a: 0.04, hold: 0.3, wave: 'reed', lp: 1900, vib: [5.5, 22] });
      v.note('glock', v.k(8, 67), 0.24, 0.74);
    },
  },
  riddleRight: {
    prio: 3, gap: 0.3, max: 1, room: 0.35, duck: [0.45, 0.7],
    make(v) {
      [0, 2, 4, 7].forEach((d, i) => {
        v.note('marimba', v.k(d, 60), 0.6, i * 0.075);
        v.note('glock', v.k(d, 72), 0.3, i * 0.075);
      });
      [7, 9, 11].forEach((d) => v.note('uke', v.k(d, 55), 0.36, 0.34));
      v.note('glock', v.k(11, 72), 0.36, 0.36);
      v.drum('clap', 0.4, 0.34);
      v.drum('shaker', 0.5, 0.34);
    },
  },
  riddleWrong: {
    prio: 3, gap: 0.3, max: 1, room: 0.25, duck: [0.55, 0.5],
    make(v) {
      v.note('marimba', v.k(3, 55), 0.7);
      v.note('marimba', v.k(1, 55), 0.7, 0.17);
      v.tone({ f: v.hz(3, 55), dur: 0.16, g: 0.32, a: 0.015, hold: 0.08, wave: 'reed', lp: 2400 });
      v.tone({ at: 0.17, f: v.hz(1, 55), to: v.hz(0, 55), bend: 0.36, dur: 0.42, g: 0.34, a: 0.02, hold: 0.2, wave: 'reed', lp: 2400, vib: [6.5, 45] });
    },
  },
  cake: {
    prio: 2, gap: 0.07, max: 3, room: 0.2,
    make(v, s) {
      // sponge on a plate
      v.tone({ dur: 0.13, f: 190 * v.tune, to: 95, bend: 0.08, g: 0.7, a: 0.004, wave: 'soft' });
      v.hiss({ dur: 0.07, g: 0.4, f: 520, q: 0.7 });
      const m = comboNote(v.key, 3 + s.step);
      v.note('musicbox', m, 0.55, 0.05);
      v.note('kalimba', m, 0.3, 0.05);
    },
  },
  cakeSmash: {
    prio: 3, gap: 0.15, max: 2, room: 0.3, drive: 0.7, duck: [0.35, 0.8],
    make(v) {
      v.tone({ dur: 0.36, f: 150 * v.tune, to: 48, bend: 0.13, g: 1, a: 0.003 });
      v.drum('dum', 0.8, 0, 0.8);
      // cream: thick, wet, low noise in a few overlapping slaps
      v.hiss({ dur: 0.2, g: 1.1, f: 900, to: 300, q: 0.6, a: 0.004 });
      for (let i = 0; i < 6; i++) {
        const f = 260 + v.rnd() * 380;
        v.tone({ at: 0.04 + i * 0.035 + v.rnd() * 0.02, dur: 0.07, f, to: f * 0.5, g: 0.3, a: 0.005, wave: 'soft' });
        v.hiss({ at: 0.03 + i * 0.04, dur: 0.06, g: 0.4, f: f * 3, q: 1.6 });
      }
      v.crumbs(9, 0.15, 0.55, 0.22, 1500, 5000);
      [0, 4, 7, 9, 11].forEach((d, i) => v.note(i < 2 ? 'marimba' : 'glock', v.k(d, i < 2 ? 55 : 67), 0.42, 0.13 + i * 0.03));
      v.drum('cymbal', 0.28, 0.1, 1.15);
    },
  },
  bossRoar: { prio: 3, gap: 0.6, max: 1, room: 0.5, drive: 1, duck: [0.2, 1.7], make: bossRoar },
  bossWarn: { prio: 3, gap: 0.25, max: 2, room: 0.25, duck: [0.6, 0.3], make: bossWarn },
  bossAttack: { prio: 2, gap: 0.12, max: 2, room: 0.25, drive: 0.9, duck: [0.6, 0.25], make: bossAttack },
  bossOpen: { prio: 2, gap: 0.2, max: 2, room: 0.4, duck: [0.75, 0.3], make: bossOpen },
  bossBite: { prio: 3, gap: 0.08, max: 2, room: 0.25, drive: 0.8, duck: [0.45, 0.3], make: bossBite },
  bossCrack: { prio: 3, gap: 0.1, max: 2, room: 0.3, duck: [0.5, 0.35], make: bossCrack },
  bossHit: { prio: 3, gap: 0.12, max: 2, room: 0.25, drive: 1, duck: [0.4, 0.35], make: bossHit },
  bossRage: { prio: 3, gap: 0.8, max: 1, room: 0.45, drive: 1, duck: [0.25, 1.3], make: bossRage },
  bossStun: { prio: 2, gap: 0.4, max: 1, room: 0.35, duck: [0.65, 0.6], make: bossStun },
  bossReady: { prio: 3, gap: 0.6, max: 1, room: 0.4, duck: [0.45, 0.8], make: bossReady },
  bossDevour: { prio: 3, gap: 1, max: 1, room: 0.45, drive: 0.7, duck: [0.12, 2.6], make: bossDevour },
  hazardThunder: {
    prio: 2, gap: 0.12, max: 3, room: 0.45, drive: 0.7, duck: [0.55, 0.5],
    make(v) {
      v.hiss({ dur: 0.07, g: 1.1, f: 2600, to: 1200, q: 0.5, color: 'white', a: 0.001 });
      v.crumbs(5, 0.02, 0.18, 0.6, 700, 3000);
      v.hiss({ at: 0.03, dur: 1.05, g: 1.5, a: 0.03, f: 480, to: 150, q: 0.6, type: 'lowpass', am: [9, 0.5] });
      v.tone({ dur: 0.5, f: 100, to: 48, g: 0.35, a: 0.004 });
    },
  },
  hazardShard: {
    prio: 2, gap: 0.05, max: 4, room: 0.35,
    make(v) {
      for (let i = 0; i < 4; i++) v.note('glass', 86 + v.rnd() * 14, 0.3, i * 0.022 * v.vary(0.4), 0.16);
      v.crumbs(5, 0, 0.13, 0.45, 2600, 7000);
      v.drum('tick', 0.5, 0, 0.9);
    },
  },
  hazardSlam: {
    prio: 2, gap: 0.08, max: 3, room: 0.3, drive: 0.9, duck: [0.55, 0.3],
    make(v) {
      v.tone({ dur: 0.36, f: 190 * v.tune, to: 60, bend: 0.1, g: 0.65, a: 0.002 });
      v.drum('wood', 1.1, 0, 0.55);
      v.drum('tek', 0.9, 0, 0.7);
      v.hiss({ dur: 0.14, g: 1.1, f: 1100, to: 450, q: 0.6 });
      v.crumbs(4, 0.05, 0.24, 0.25, 500, 2000);
    },
  },
  hazardFire: {
    prio: 1, gap: 0.08, max: 3, room: 0.2,
    make(v) {
      v.hiss({ dur: 0.55, g: 1.1, a: 0.05, f: 520 * v.tune, to: 1700, q: 0.7, am: [13, 0.4] });
      v.tone({ dur: 0.3, f: 120, to: 75, g: 0.28, a: 0.02 });
      v.crumbs(6, 0.05, 0.42, 0.3, 1200, 4200);
    },
  },
  gem: {
    prio: 2, gap: 0.04, max: 5, room: 0.35,
    make(v, s) {
      const m = comboNote(v.key, 5 + s.step);
      v.note('glass', m, 0.5);
      v.note('glock', m + 7, 0.3, 0.05);
      v.drum('tick', 0.25, 0, 1.3);
    },
  },
  coin: {
    prio: 1, gap: 0.025, max: 5, room: 0.12,
    make(v, s) {
      // Painted wooden token dropped on a pile: click first, note second.
      v.drum('rim', 0.5, 0, 1.25);
      v.note('glock', comboNote(v.key, 5 + (s.step % 15)), 0.36, 0.004, 0.16);
      v.drum('tick', 0.35, 0.032 * v.vary(0.3), 1.1);
    },
  },
  countTick: {
    prio: 0, gap: 0.022, max: 3, room: 0.06,
    make(v, s) {
      v.drum('tick', 0.55, 0, 0.75 + Math.min(1, s.step / 40) * 0.6);
      v.note('marimba', comboNote(v.key, s.step % 15), 0.22, 0, 0.05);
    },
  },
  countDone: {
    prio: 2, gap: 0.2, max: 1, room: 0.35, duck: [0.65, 0.4],
    make(v) {
      v.drum('kick', 0.7, 0, 1.2);
      v.drum('wood', 0.5);
      [0, 4, 7].forEach((d) => v.note('marimba', v.k(d, 60), 0.44, 0.004));
      v.note('glock', v.k(7, 72), 0.42, 0.01);
      v.note('glock', v.k(11, 72), 0.28, 0.07);
    },
  },
  countdown: {
    prio: 3, gap: 0.3, max: 1, room: 0.25, duck: [0.7, 0.2],
    make(v) {
      v.drum('wood', 0.8);
      v.note('marimba', v.k(4, 60), 0.6);
      v.note('kalimba', v.k(4, 60), 0.25);
    },
  },
  go: {
    prio: 3, gap: 0.3, max: 1, room: 0.35, duck: [0.55, 0.4],
    make(v) {
      v.drum('clap', 0.5);
      v.drum('kick', 0.8, 0, 1.1);
      [0, 4, 7, 11].forEach((d, i) => v.note(i > 1 ? 'pan' : 'marimba', v.k(d, 60), 0.42, i * 0.012));
      v.tone({ at: 0.02, dur: 0.4, f: v.hz(4, 72), to: v.hz(7, 72), bend: 0.14, g: 0.12, a: 0.03, wave: 'soft' });
      v.drum('shaker', 0.6, 0.02);
    },
  },
  tap: {
    prio: 1, gap: 0.03, max: 3, room: 0.05,
    make(v) {
      v.drum('wood', 0.75, 0, 1.2);
      v.tone({ dur: 0.05, f: 330 * v.tune, to: 210, g: 0.3 });
    },
  },
  back: {
    prio: 1, gap: 0.03, max: 2, room: 0.05,
    make(v) {
      v.drum('wood', 0.75, 0, 0.92);
      v.drum('wood', 0.5, 0.055, 0.74);
    },
  },
  open: {
    prio: 1, gap: 0.08, max: 2, room: 0.12,
    make(v) {
      // a paper card slides over the table and sets down
      v.hiss({ dur: 0.17, g: 0.62, a: 0.06, f: 1500 * v.tune, to: 3000, q: 0.8 });
      v.drum('wood', 0.5, 0.11, 1.05);
      v.note('kalimba', v.k(4, 67), 0.3, 0.1);
    },
  },
  buy: {
    prio: 2, gap: 0.12, max: 2, room: 0.2, duck: [0.75, 0.25],
    make(v) {
      // stamp: ka-chunk
      v.drum('rim', 0.6, 0, 0.8);
      v.drum('dum', 0.8, 0.075, 1.15);
      v.drum('wood', 0.7, 0.075, 0.8);
      for (let i = 0; i < 4; i++) v.note('glock', v.k([4, 7, 9, 11][i] ?? 7, 72), 0.28, 0.15 + i * 0.045, 0.2);
    },
  },
  deny: {
    prio: 2, gap: 0.12, max: 1, room: 0.05,
    make(v) {
      for (const at of [0, 0.105]) {
        v.drum('wood', 0.7, at, 0.56);
        v.tone({ at, dur: 0.1, f: 165 * v.tune, to: 130, g: 0.45, wave: 'soft' });
      }
    },
  },
  equip: {
    prio: 2, gap: 0.08, max: 2, room: 0.15,
    make(v) {
      v.hiss({ dur: 0.09, g: 0.35, a: 0.05, f: 1200, to: 2600, q: 1.2 });
      v.drum('rim', 0.8, 0.075, 0.75);
      v.drum('wood', 0.7, 0.08, 1.05);
      v.note('kalimba', v.k(2, 67), 0.4, 0.09);
      v.note('kalimba', v.k(4, 67), 0.4, 0.15);
    },
  },
  unlock: {
    prio: 3, gap: 0.3, max: 1, room: 0.45, duck: [0.5, 0.9],
    make(v) {
      v.drum('rim', 0.7, 0, 0.7);
      v.drum('wood', 0.7, 0.07, 0.7);
      [0, 2, 4, 7, 9, 11, 14].forEach((d, i) => v.note(i % 2 ? 'glock' : 'musicbox', v.k(d, 67), 0.4, 0.14 + i * 0.055));
      [0, 4, 7].forEach((d) => v.note('uke', v.k(d, 55), 0.4, 0.5));
      v.hiss({ at: 0.15, dur: 0.8, g: 0.08, a: 0.3, f: 5000, to: 8500, q: 1.2, color: 'white' });
    },
  },
  warp: {
    prio: 3, gap: 0.6, max: 1, room: 0.45, duck: [0.3, 1.9],
    make(v) {
      // Worlds flick past like beads on a string: faster, higher, then arrival.
      const n = 18;
      for (let i = 0; i < n; i++) {
        const at = 1.45 * (1 - (1 - i / n) ** 1.9);
        v.note(i % 2 ? 'musicbox' : 'marimba', comboNote(v.key, i % 15), 0.26 + i * 0.012, at, 0.2);
      }
      v.hiss({ dur: 1.55, a: 1.35, g: 0.7, f: 260, to: 3200, q: 1.1 });
      v.tone({ dur: 1.55, a: 1.3, f: 80, to: 320, g: 0.32, wave: 'accordion', lp: 400, lpTo: 2400 });
      v.tone({ at: 1.5, dur: 0.5, f: 140, to: 46, bend: 0.12, g: 0.8, a: 0.003 });
      [0, 4, 7, 9, 11].forEach((d) => v.note('glock', v.k(d, 67), 0.36, 1.5));
      [0, 4, 7].forEach((d) => v.note('uke', v.k(d, 55), 0.42, 1.5));
      v.drum('cymbal', 0.5, 1.5);
    },
  },
  monument: {
    prio: 3, gap: 0.6, max: 1, room: 0.45, duck: [0.45, 1.5],
    make(v) {
      [0, 0.17, 0.34].forEach((at, i) => {
        v.drum('wood', 0.8, at, 0.8 + i * 0.1);
        v.drum('rim', 0.5, at + 0.004, 0.7);
      });
      v.drum('dum', 0.9, 0.56, 0.75);
      for (const d of [0, 4, 7, 9]) {
        v.tone({ at: 0.56, f: v.hz(d, 55), dur: 1.3, g: 0.13, a: 0.09, hold: 0.45, wave: 'accordion', lp: 1300, vib: [5, 10] });
        v.note('marimba', v.k(d, 55), 0.4, 0.56 + d * 0.012);
      }
      v.note('glock', v.k(11, 72), 0.36, 0.72);
      v.note('glock', v.k(14, 72), 0.3, 0.86);
    },
  },
  spawn: {
    prio: 2, gap: 0.2, max: 2, room: 0.2,
    make(v) {
      // jack-in-the-box
      v.tone({ dur: 0.38, f: 230 * v.tune, to: 560, bend: 0.13, g: 0.6, a: 0.005, wave: 'soft', vib: [15, 170] });
      pop(v, 0, 240, 0.5);
      v.note('kalimba', v.k(0, 67), 0.4, 0.09);
      v.note('kalimba', v.k(4, 67), 0.42, 0.17);
    },
  },
};
