import * as THREE from 'three';
import type { BiomeId } from '@snake/content';
import { Rng } from '@snake/sim';

export type Hour = 'morning' | 'noon' | 'dusk' | 'night';
export type Weather = 'clear' | 'drizzle' | 'mist' | 'petals' | 'snow' | 'ash';
/** Colors and light of one biome at one time of day. */
export interface BiomeLook {
  ground: [number, number, number]; speck: number; rim: number; cliff: number; table: number;
  sun: number; sunPower: number; sunDir: [number, number, number]; sky: number; bounce: number; ambient: number; fog: number;
  food: number[];
  /** two more paints for this biome's floor pattern */
  extra: [number, number];
  hour: Hour; weather: Weather;
  /** 0..1: how much lamps, windows and glowing caps shine */
  lamps: number;
  /** color of light pools below lamps */
  lamp: number;
}
type Base = Omit<BiomeLook, 'weather'>;
const FRUIT = [0xff5a4a, 0xffb627, 0xff8fb1, 0x7bd15a, 0x4fb8ff, 0xffe27a, 0xc77dff];
const BASE: Record<BiomeId, Base> = {
  clover: { ground: [0x6c8a57, 0x829f69, 0x557a4f], extra: [0xcdbb94, 0xb9a27a], speck: 0xb8cf93, rim: 0xb08f68, cliff: 0x94694a, table: 0x4f7f78, sun: 0xffe3b0, sunPower: 2.75, sunDir: [-0.55, 1, -0.42], sky: 0xcfe6ff, bounce: 0xb8a070, ambient: 0.9, fog: 0x7fa99a, food: FRUIT, hour: 'noon', lamps: 0.12, lamp: 0xffb860 },
  dunes: { ground: [0xbda482, 0xcbb593, 0x9a8062], extra: [0xb98c68, 0x8fa39a], speck: 0xf0dfbd, rim: 0xab8260, cliff: 0x935f43, table: 0x9f7f68, sun: 0xffddae, sunPower: 2.9, sunDir: [-0.8, 0.8, -0.3], sky: 0xf6ead8, bounce: 0xc8a070, ambient: 0.82, fog: 0xc99873, food: [0xe8432e, 0x2aa8a0, 0x8a4fd0, 0x3f7fe0, 0xff7bac, 0x5fae3e], hour: 'noon', lamps: 0.15, lamp: 0xffb050 },
  floe: { ground: [0xb3c8d5, 0xc5d6e0, 0x98b5c7], extra: [0x5f98ba, 0x84aec7], speck: 0xf4fbff, rim: 0x8fb4cc, cliff: 0x6b93b4, table: 0x3f6480, sun: 0xffdcc0, sunPower: 2.3, sunDir: [-0.7, 0.8, 0.3], sky: 0xc6dcff, bounce: 0xa8c2dc, ambient: 0.92, fog: 0x9fbdd2, food: [0xff5a4a, 0xff9d2e, 0xe0479e, 0x35a06a, 0x6d5bd0, 0xffcf3d], hour: 'morning', lamps: 0.3, lamp: 0xffc070 },
  hollow: { ground: [0x5a7157, 0x71875f, 0x4f443b], extra: [0x64574a, 0x74d8b8], speck: 0x93a878, rim: 0x7a5a44, cliff: 0x573d33, table: 0x2c3d3a, sun: 0xffc08c, sunPower: 1.75, sunDir: [-0.55, 0.9, -0.5], sky: 0x9fb4d8, bounce: 0x7d8a5c, ambient: 0.95, fog: 0x4c6157, food: [0xffc14a, 0xff7d5c, 0x8ef0c8, 0xffa0d0, 0xa8e05f, 0x8fd0ff], hour: 'dusk', lamps: 0.85, lamp: 0xffa04a },
  tidepool: { ground: [0xb8a586, 0xc8b698, 0x9c8b72], extra: [0x6fa39f, 0xefe7d6], speck: 0xf2e6cc, rim: 0xcf9480, cliff: 0xb8685c, table: 0x2f8d95, sun: 0xffeecb, sunPower: 2.75, sunDir: [-0.35, 1, -0.55], sky: 0xc9f0ff, bounce: 0x9fc7b4, ambient: 0.9, fog: 0x5fa9ab, food: [0xff4f5e, 0xff9a3c, 0x7a52d6, 0x1f8fd6, 0xff86b8, 0x4bb36a], hour: 'noon', lamps: 0.12, lamp: 0xffc46a },
  ember: { ground: [0x775a51, 0x876a5e, 0x574d56], extra: [0x4b3b3f, 0xff7a2e], speck: 0xd19a78, rim: 0x6a5557, cliff: 0x443538, table: 0x3a2529, sun: 0xffc494, sunPower: 2.6, sunDir: [-0.85, 0.72, -0.2], sky: 0xffcbb0, bounce: 0x9c6458, ambient: 0.85, fog: 0x7a4a48, food: [0xffd23d, 0x59d0c0, 0xff8a3d, 0xb4e051, 0xff9fc4, 0x7fb8ff], hour: 'dusk', lamps: 0.75, lamp: 0xff8a3a },
};
/** How each hour bends a biome's own light. `sat` pulls the paint towards the hour's tone. */
interface Mood { sun: number; power: number; dir: [number, number, number]; sky: number; ambient: number; tone: number; mix: number; dim: number; lamps: number }
const HOURS: Record<Hour, Mood> = {
  morning: { sun: 0xffe0bd, power: 2.5, dir: [-0.75, 0.75, 0.25], sky: 0xd6e6ff, ambient: 1, tone: 0xbfd0e4, mix: 0.12, dim: 1, lamps: 0.2 },
  noon: { sun: 0xfff1d6, power: 3, dir: [-0.35, 1, -0.4], sky: 0xd8ecff, ambient: 0.95, tone: 0xffffff, mix: 0, dim: 1, lamps: 0.08 },
  dusk: { sun: 0xffa566, power: 2.7, dir: [-0.95, 0.62, -0.3], sky: 0xc9b4e0, ambient: 0.9, tone: 0xc07a64, mix: 0.16, dim: 0.96, lamps: 0.7 },
  night: { sun: 0x93b2ff, power: 1.35, dir: [0.5, 0.95, -0.5], sky: 0x5f7fd6, ambient: 0.9, tone: 0x2f4f96, mix: 0.52, dim: 0.74, lamps: 1 },
};
/** Visit 0 is each biome's own signature; later visits walk through these, then start over with other weather. */
const VISITS: Record<BiomeId, [Hour, Weather][]> = {
  clover: [['noon', 'clear'], ['dusk', 'petals'], ['night', 'clear'], ['morning', 'mist'], ['noon', 'drizzle'], ['morning', 'snow']],
  dunes: [['noon', 'clear'], ['night', 'clear'], ['morning', 'mist'], ['dusk', 'clear'], ['noon', 'petals'], ['dusk', 'mist']],
  floe: [['morning', 'clear'], ['dusk', 'snow'], ['night', 'snow'], ['noon', 'clear'], ['morning', 'mist'], ['night', 'clear']],
  hollow: [['dusk', 'clear'], ['night', 'mist'], ['morning', 'drizzle'], ['dusk', 'petals'], ['night', 'clear'], ['noon', 'mist']],
  tidepool: [['noon', 'clear'], ['dusk', 'clear'], ['morning', 'drizzle'], ['night', 'clear'], ['noon', 'petals'], ['morning', 'mist']],
  ember: [['dusk', 'clear'], ['night', 'ash'], ['morning', 'mist'], ['noon', 'ash'], ['dusk', 'drizzle'], ['night', 'clear']],
};
export const LOOKS = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, { ...v, weather: 'clear' }])) as Record<BiomeId, BiomeLook>;

const a = new THREE.Color(), b = new THREE.Color();
export const mixHex = (x: number, y: number, t: number): number => a.setHex(x).lerp(b.setHex(y), t).getHex();
const dimHex = (x: number, k: number): number => a.setHex(x).multiplyScalar(k).getHex();

/** The look of a biome on its n-th visit. Same visit and seed, same day. */
export function lookFor(id: BiomeId, visit: number, seed: number): BiomeLook {
  const v = LOOKS[id], list = VISITS[id];
  if (visit <= 0) return { ...v, ground: [...v.ground], extra: [...v.extra] };
  const [hour, w0] = list[visit % list.length]!, h = HOURS[hour], rng = new Rng((seed ^ (visit * 7919)) >>> 0), again = visit >= list.length;
  const weather = again ? list[(visit + Math.floor(visit / list.length) * 2 + 1) % list.length]![1] : w0;
  // Going from dusk (hollow, ember) to a bright hour keeps some of the biome's own mood, hence the half steps.
  const same = hour === v.hour, k = same ? 0.25 : 0.75, tone = (x: number): number => dimHex(mixHex(x, h.tone, h.mix * k), 1 - (1 - h.dim) * k), sway = rng.range(-0.18, 0.18), night = hour === 'night';
  const dull = weather === 'drizzle' || weather === 'mist' || weather === 'snow' ? 0.86 : 1;
  return {
    ...v, hour, weather,
    ground: v.ground.map(tone) as [number, number, number], extra: [tone(v.extra[0]), v.extra[1]], speck: tone(v.speck), rim: tone(v.rim), cliff: tone(v.cliff), table: night ? dimHex(mixHex(v.table, 0x1c2a4c, 0.55), 0.7) : mixHex(v.table, h.tone, h.mix * 1.4 * k),
    sun: mixHex(v.sun, h.sun, k), sunPower: (v.sunPower + (h.power - v.sunPower) * k) * dull, sunDir: [h.dir[0] + sway, h.dir[1], h.dir[2] + sway],
    sky: mixHex(v.sky, h.sky, k), bounce: night ? dimHex(v.bounce, 0.55) : v.bounce, ambient: (v.ambient + (h.ambient - v.ambient) * k) * (dull < 1 ? 1.08 : 1), fog: night ? mixHex(v.fog, 0x22305a, 0.75) : mixHex(v.fog, h.tone, 0.35 * k),
    lamps: Math.max(h.lamps, id === 'hollow' || id === 'ember' ? 0.55 : 0), lamp: v.lamp,
  };
}
