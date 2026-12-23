import type { Shape } from './sfx.ts';
import type { Voice } from './voice.ts';

/**
 * 0 Dunehorn (sand, bellowing horn), 1 Vitrelle (glass), 2 Briar & Bramble (two creaky wooden heads),
 * 3 Mainspring (ratchet and steam), 4 Galehusk (howling wind), 5 Cindermaw (the deepest, bubbling).
 */
interface Throat {
  /** base pitch of the growl in Hz */
  f: number;
  /** mouth resonances */
  low: number;
  high: number;
  flutter: number;
  /** colour of the extra layers */
  air: number;
}

const THROATS: readonly Throat[] = [
  { f: 78, low: 340, high: 820, flutter: 23, air: 2400 },
  { f: 165, low: 700, high: 1900, flutter: 34, air: 5200 },
  { f: 98, low: 460, high: 1150, flutter: 17, air: 1300 },
  { f: 88, low: 560, high: 1500, flutter: 28, air: 3200 },
  { f: 112, low: 420, high: 1050, flutter: 12, air: 900 },
  { f: 56, low: 380, high: 900, flutter: 19, air: 600 },
];

const FALLBACK: Throat = { f: 78, low: 340, high: 820, flutter: 23, air: 2400 };
const throat = (s: Shape): Throat => THROATS[s.voice] ?? FALLBACK;

function growl(v: Voice, h: Throat, at: number, dur: number, g: number, lift: number): void {
  const f = h.f * lift;
  v.growl({
    at, dur, g, a: Math.min(0.1, dur * 0.15),
    pitch: [[0, f * 0.75], [dur * 0.22, f * 1.55], [dur * 0.55, f * 1.25], [dur, f * 0.5]],
    flutter: [h.flutter, 0.6],
    mouth: [[h.low * 0.7, h.low * 1.4, 2, 1.6], [h.high * 0.7, h.high * 1.35, 2.5, 1.7], [h.f * 1.6, h.f * 2, 1.2, 0.35]],
  });
  // Chest: a clean low tone under the rasp so it is felt on speakers that can, and implied on those that cannot.
  v.tone({ at, dur, f: f * 1.05, to: f * 0.6, g: g * 0.2, a: 0.06, hold: dur * 0.35, wave: 'soft' });
}

/** What makes each boss itself, laid over the roar. */
function character(v: Voice, s: Shape, dur: number, g: number): void {
  const h = throat(s);
  switch (s.voice) {
    case 1:
      for (let i = 0; i < 3; i++) {
        const f = 520 * [1, 1.34, 1.79][i]!;
        v.tone({ at: i * 0.05, dur: dur * 0.9, f: f * 0.75, to: f * 1.5, bend: dur * 0.4, g: g * 0.13, a: 0.12, hold: dur * 0.3, vib: [9 + i, 35] });
      }
      v.crumbs(10, 0.05, dur * 0.7, g * 0.35, 3000, 7500);
      break;
    case 2:
      growl(v, { ...h, f: h.f * 1.19, low: h.low * 1.3, high: h.high * 1.25, flutter: 21 }, 0.16, dur * 0.85, g * 0.7, 1.08);
      for (let i = 0; i < 12; i++) v.drum('wood', g * (0.12 + v.rnd() * 0.22), i * dur * 0.055 + v.rnd() * 0.04, 0.45 + v.rnd() * 0.5);
      break;
    case 3:
      for (let i = 0; i < 20; i++) v.drum('rim', g * 0.4, dur * 0.85 * (i / 20) ** 1.35, 0.55 + (i % 4) * 0.12);
      v.hiss({ at: dur * 0.3, dur: dur * 0.6, g: g * 0.4, a: 0.05, f: 4200, to: 2200, q: 1.5, color: 'white' });
      break;
    case 4:
      v.hiss({ dur, g: g * 2.2, a: dur * 0.3, f: 320, to: 760, q: 7 });
      v.hiss({ dur: dur * 0.9, g: g * 1.4, a: dur * 0.35, f: 900, to: 480, q: 9 });
      v.hiss({ at: 0.1, dur, g: g * 1.4, a: 0.1, f: 120, to: 60, type: 'lowpass', am: [7, 0.6] });
      break;
    case 5:
      v.tone({ dur: dur * 0.95, f: 50, to: 36, g: g * 0.35, a: 0.05, hold: dur * 0.4, wave: 'soft' });
      for (let i = 0; i < 9; i++) {
        const f = 110 + v.rnd() * 190;
        v.tone({ at: 0.1 + i * dur * 0.085, dur: 0.1, f, to: f * 1.8, g: g * 0.26, a: 0.006 });
      }
      v.crumbs(8, 0.1, dur * 0.85, g * 0.35, 900, 3000);
      break;
    default:
      v.hiss({ dur: dur * 0.95, g: g * 0.55, a: 0.15, f: h.air, to: h.air * 0.5, q: 0.7, am: [23, 0.4] });
      v.tone({ at: 0.05, dur: dur * 0.85, f: 117, to: 104, g: g * 0.3, a: 0.09, hold: dur * 0.35, wave: 'brass', lp: 500, lpTo: 1100 });
  }
}

export function bossRoar(v: Voice, s: Shape): void {
  growl(v, throat(s), 0, 1.75, 0.8, 1);
  character(v, s, 1.75, 0.8);
  v.drum('kick', 0.7, 0, 0.8);
}

export function bossRage(v: Voice, s: Shape): void {
  growl(v, throat(s), 0, 0.5, 0.7, 1.15);
  growl(v, throat(s), 0.42, 1.05, 0.85, 1.38);
  character(v, s, 1.35, 0.65);
  for (let i = 0; i < 6; i++) v.drum('tom', 0.35 + i * 0.09, i * 0.075, 0.7);
  v.drum('kick', 0.9, 0.46, 0.7);
}

export function bossWarn(v: Voice, s: Shape): void {
  // The same two-knock figure for every boss, so the ear learns "move!" once.
  const h = throat(s);
  for (const at of [0, 0.15]) {
    v.tone({ at, f: h.f * 4, to: h.f * 4.2, dur: 0.17, g: 0.3, a: 0.01, hold: 0.07, wave: s.voice === 1 ? 'soft' : 'reed', lp: 2200 });
    v.drum('tom', 0.7, at, 1.3);
    v.drum(s.voice === 3 ? 'rim' : 'wood', 0.5, at, 1.2);
    if (s.voice === 1) v.note('glass', 88, 0.35, at, 0.1);
  }
}

export function bossAttack(v: Voice, s: Shape): void {
  const h = throat(s);
  growl(v, h, 0, 0.42, 0.55, 1.25);
  v.hiss({ dur: 0.4, g: 0.95, a: 0.1, f: h.low, to: h.high * 1.6, q: 1 });
  v.drum('dum', 0.7, 0.03, 0.75);
}

export function bossOpen(v: Voice, s: Shape): void {
  // The weak point lights up: a clear invitation above all the rumble.
  [4, 7, 11].forEach((d, i) => {
    v.note('glass', v.k(d, 67), 0.42, i * 0.07);
    v.note('kalimba', v.k(d, 67), 0.3, i * 0.07);
  });
  v.tone({ dur: 0.3, f: throat(s).f * 2, to: throat(s).f * 3, g: 0.2, a: 0.05, wave: 'soft' });
}

export function bossBite(v: Voice, s: Shape): void {
  const h = throat(s);
  v.drum('wood', 0.9, 0, 0.8);
  v.drum('dum', 0.9, 0, 0.9);
  v.crumbs(7, 0, 0.14, 0.55, 800, 3600);
  v.tone({ at: 0.02, dur: 0.3, f: 210, to: 70, g: 0.5, wave: 'triangle' });
  v.note('marimba', v.k(0, 60), 0.5, 0.05);
  v.note('marimba', v.k(4, 60), 0.5, 0.11);
  v.note('glock', v.k(7, 72), 0.3, 0.17);
  growl(v, h, 0.08, 0.32, 0.3, 1.7);
}

export function bossCrack(v: Voice, s: Shape): void {
  // a glazed pot giving way
  v.drum('clap', 0.8, 0, 1.3);
  v.drum('rim', 0.8, 0, 0.6);
  v.drum('dum', 0.8, 0, 1);
  v.crumbs(12, 0.01, 0.36, 0.55, 1300, 6000);
  for (let i = 0; i < 4; i++) v.note(s.voice === 1 ? 'glass' : 'marimba', 74 + v.rnd() * 16, 0.26, 0.03 + i * 0.055 * v.vary(0.4), 0.12);
}

export function bossHit(v: Voice, s: Shape): void {
  v.tone({ dur: 0.4, f: 200 * v.tune, to: 58, bend: 0.12, g: 0.65, a: 0.002 });
  v.drum('wood', 1.1, 0, 0.6);
  v.drum('tek', 0.8, 0, 0.75);
  v.hiss({ dur: 0.16, g: 1.1, f: 1200, to: 450, q: 0.6 });
  v.tone({ at: 0.05, dur: 0.3, f: 420 * v.tune, to: 160, g: 0.22, a: 0.01, wave: 'reed', lp: 1200, vib: [14, 80] });
  if (s.voice === 1) v.crumbs(5, 0.02, 0.2, 0.35, 3000, 7000);
}

export function bossStun(v: Voice): void {
  // birds round the head, toy version: a wobbly little bell circle over a sagging slide whistle
  v.tone({ dur: 0.85, f: 560 * v.tune, to: 240, g: 0.3, a: 0.02, hold: 0.25, wave: 'soft', vib: [7, 110] });
  for (let i = 0; i < 7; i++) v.note('glock', v.k([4, 5, 7, 5][i % 4] ?? 4, 72), 0.36 - i * 0.03, 0.08 + i * 0.115);
  v.drum('dum', 0.7, 0, 0.9);
}

export function bossReady(v: Voice, s: Shape): void {
  // "Now!": theme pick-up, drum roll underneath
  const horn = (d: number, at: number, dur: number): void => {
    v.tone({ at, f: v.hz(d, 60), dur, g: 0.32, a: 0.018, hold: dur * 0.55, wave: 'brass', lp: 1100, lpTo: 2600, vib: [5.5, 10] });
    v.note('marimba', v.k(d, 60), 0.4, at);
  };
  horn(0, 0, 0.14);
  horn(4, 0.13, 0.14);
  horn(7, 0.26, 0.62);
  horn(4, 0.26, 0.62);
  for (let i = 0; i < 8; i++) v.drum('tom', 0.24 + i * 0.05, 0.26 + i * 0.06, 0.9);
  v.drum('dum', 0.8, 0, 0.8);
  v.tone({ at: 0, dur: 0.8, f: throat(s).f, to: throat(s).f * 0.7, g: 0.3, a: 0.1, wave: 'soft' });
}

export function bossDevour(v: Voice, s: Shape): void {
  // 1. jaws close on something enormous
  v.hiss({ dur: 0.12, g: 1, f: 700, q: 0.6 });
  v.crumbs(10, 0, 0.24, 0.6, 500, 3000);
  v.tone({ dur: 0.75, f: 105, to: 36, bend: 0.3, g: 1.05, a: 0.003 });
  growl(v, throat(s), 0.03, 0.75, 0.42, 1.5);
  // 2. the longest gulp in the game, three swallows going down
  [0.2, 0.52, 0.8].forEach((at, i) => {
    const f = (170 - i * 32) * v.tune;
    v.tone({ at, dur: 0.32, f: f * 2.3, to: f * 0.5, bend: 0.24, g: 0.75 - i * 0.12, a: 0.01, hold: 0.08, wave: 'soft' });
    v.hiss({ at, dur: 0.28, g: 0.5, f: 1100 - i * 200, to: 320, q: 3, a: 0.02 });
  });
  // 3. burst
  v.tone({ at: 1.18, dur: 0.8, f: 150, to: 38, bend: 0.18, g: 1.1, a: 0.002 });
  v.hiss({ at: 1.18, dur: 0.7, g: 1.1, f: 2400, to: 400, q: 0.5 });
  v.drum('cymbal', 0.7, 1.18);
  v.drum('cymbal', 0.4, 1.95, 1.2);
  // 4. fanfare with a shower of gems
  const horn = (d: number, at: number, dur: number, g: number): void => {
    v.tone({ at, f: v.hz(d, 55), dur, g, a: 0.02, hold: dur * 0.6, wave: 'brass', lp: 1000, lpTo: 2800, vib: [5.2, 9] });
  };
  for (const d of [0, 4, 7]) horn(d, 1.2, 0.26, 0.2);
  for (const d of [3, 5, 10]) horn(d, 1.46, 0.26, 0.2);
  for (const d of [0, 4, 7, 11, 14]) horn(d, 1.74, 1.35, 0.19);
  for (const at of [1.2, 1.46, 1.74]) v.drum('tom', 0.8, at, 0.75);
  for (let i = 0; i < 14; i++) v.note(i % 3 ? 'glock' : 'glass', v.k([14, 11, 9, 7, 12, 16, 18][i % 7] ?? 7, 60), 0.26, 1.8 + i * 0.075 + v.rnd() * 0.025, 0.4);
}
