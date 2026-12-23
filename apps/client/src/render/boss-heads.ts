/** Six boss heads, built from solids like every other head but with the toy roundness broken on purpose. Silhouettes 100..105. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HeadBuilder, Part } from './head-builder.ts';
import { registerSilhouette } from './silhouettes.ts';
import { BOSS_IDS, band, gear, rod, type BossId } from './boss-skins.ts';

type V3 = [number, number, number];
export interface HeadInfo {
  build: () => THREE.BufferGeometry;
  /** size against a normal head */
  scale: number;
  /** where dizzy spirals and glows go: right eye and left eye as x, y, z, radius */
  eyes: readonly [readonly [number, number, number, number], readonly [number, number, number, number]];
  mouth: V3; /** where steam leaves */ vent: V3;
}
const sph = (r = 1, a = 12, b = 9): THREE.BufferGeometry => new THREE.SphereGeometry(r, a, b);
const box = (x: number, y: number, z: number, r = 0.1): THREE.BufferGeometry => new RoundedBoxGeometry(x, y, z, 2, r);
const rock = (r: number): THREE.BufferGeometry => new THREE.DodecahedronGeometry(r);
const crystal = (): THREE.BufferGeometry => new THREE.OctahedronGeometry(1);
const eyePair = (x: number, y: number, z: number, r: number): HeadInfo['eyes'] => [[x, y, z, r], [x, y, -z, r]];

function dunehorn(): THREE.BufferGeometry {
  const h = new HeadBuilder().skull({ l: 1.62, h: 0.98, w: 1.34, snout: 0.5, cheeks: 0.36 }).eyes(0.42, [0.4, 0.55, 0.66]).nostrils(1.36, 0.3, 0.27, 0.11);
  const horn: V3[] = [[-0.45, 0.5, 0.7], [-0.75, 1.05, 1.5], [-0.35, 1.45, 2.3], [0.65, 1.4, 2.6], [1.6, 1.0, 2.2]];
  h.pair(() => rod(horn, 0.46, 0.05, 18, 9), Part.ivory);
  // Growth rings make the horns read as horn, not as tentacles.
  for (const [t, r] of [[0.2, 0.39], [0.36, 0.325], [0.52, 0.26]] as const) h.pair(() => band(horn, t, r, 0.075), Part.b);
  h.cone(Part.ivory, 0.27, 0.85, { at: [1.12, 0.78, 0], rot: [0, 0, -0.45] }, 0.18);
  // Neck shield with knobs: the plated look starts at the head.
  h.add(sph(1, 18, 10), Part.b, { at: [-0.85, 0.28, 0], scale: [0.24, 1.25, 1.72], rot: [0, 0, 0.42] });
  for (const a of [-1.05, -0.52, 0, 0.52, 1.05]) h.add(new THREE.ConeGeometry(0.2, 0.55, 7), Part.ivory, { at: [-1.02 - Math.cos(a) * 0.32, 0.3 + Math.cos(a) * 1.2, Math.sin(a) * 1.75], rot: [a, 0, 0.42] });
  h.pair(() => new THREE.ConeGeometry(0.15, 0.55, 8), Part.ivory, { at: [1.02, 0.02, 0.62], rot: [0.25, 0, -0.1], jaw: 1 });
  return h.build();
}
function vitrelle(): THREE.BufferGeometry {
  const h = new HeadBuilder().skull({ l: 1.9, h: 0.78, w: 1.02, snout: 0.6, cheeks: 0.2 }).eyes(0.44, [0.38, 0.5, 0.55]).nostrils(1.62, 0.18, 0.12, 0.05);
  // Crown of crystals, tallest in the middle.
  for (let i = -3; i <= 3; i++) { const k = 1.55 - Math.abs(i) * 0.24; h.add(crystal(), i % 2 ? Part.glow : Part.skin, { at: [-0.72 + Math.abs(i) * 0.05, 0.62 + k * 0.42, i * 0.34], scale: [0.22, k, 0.26], rot: [i * 0.32, 0, 0.62] }); }
  for (const [x, l, r] of [[-0.35, 1.25, 0.15], [-0.6, 1.05, 0.55], [-0.75, 0.8, 0.95]] as const) h.pair(crystal, Part.skin, { at: [x - l * 0.45, 0.05, 0.85 + l * 0.55], scale: [0.2, l, 0.13], rot: [1.45, 0, 0.35 + r * 0.6] });
  h.add(crystal(), Part.skin, { at: [1.5, 0.52, 0], scale: [0.16, 0.4, 0.14], rot: [0, 0, -0.5] });
  // Lashes: easily offended, and dressed for it.
  for (const k of [0, 1, 2]) h.pair(() => rod([[0.4 - k * 0.17, 0.86, 0.72], [0.42 - k * 0.24, 1.08, 0.98], [0.52 - k * 0.32, 1.22, 1.24 - k * 0.04]], 0.055, 0.02, 5, 5), Part.ink);
  h.pair(() => rod([[1.35, -0.05, 0.3], [1.7, 0.1, 0.95], [1.2, 0.35, 1.6], [0.3, 0.3, 1.95]], 0.07, 0.025, 10, 5), Part.c);
  return h.build();
}
function briar(): THREE.BufferGeometry {
  const h = new HeadBuilder().skull({ l: 1.36, h: 1.04, w: 1.24, snout: 0.05, cheeks: 0.2 }).eyes(0.5, [0.42, 0.6, 0.56]).nostrils(1.2, 0.3, 0.16, 0.06);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; h.add(sph(1, 10, 7), Part.b, { at: [-0.78, Math.cos(a) * 1.18 + 0.05, Math.sin(a) * 1.32], scale: [0.16, 0.82, 0.56], rot: [a, 0, 0.32 * Math.cos(a)] }); }
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI * 2; h.add(sph(1, 8, 6), Part.c, { at: [-0.56, Math.cos(a) * 0.95 + 0.05, Math.sin(a) * 1.08], scale: [0.12, 0.45, 0.34], rot: [a, 0, 0] }); }
  h.add(rod([[-0.1, 0.95, 0], [-0.25, 1.45, 0], [0.1, 1.85, 0.08], [0.42, 1.65, 0.02], [0.25, 1.45, -0.05]], 0.13, 0.06, 14, 7), Part.a);
  h.pair(() => sph(1, 10, 6), Part.a, { at: [-0.3, 1.42, 0.42], scale: [0.26, 0.09, 0.46], rot: [-0.45, 0.3, 0] });
  h.cone(Part.ivory, 0.17, 0.5, { at: [1.2, 0.62, 0], rot: [0, 0, -0.8] }, 0.1);
  h.pair(() => new THREE.ConeGeometry(0.13, 0.42, 6), Part.ivory, { at: [0.1, 0.5, 1.12], rot: [1.2, 0, 0] });
  // Two proud front teeth.
  h.pair(() => box(0.12, 0.36, 0.25, 0.05), Part.ivory, { at: [1.12, -0.18, 0.14] });
  return h.build();
}
function mainspring(): THREE.BufferGeometry {
  const h = new HeadBuilder();
  h.add(box(2.5, 1.05, 2.0, 0.28), Part.a, { at: [0.12, 0.38, 0] }).add(box(1.1, 0.72, 1.35, 0.2), Part.a, { at: [1.25, 0.2, 0] });
  h.add(box(2.7, 0.42, 1.75, 0.14), Part.c, { at: [0.35, -0.5, 0], jaw: 1 }).add(box(2.4, 0.4, 1.5, 0.1), Part.mouth, { at: [0.35, -0.2, 0], jaw: 0 });
  h.add(box(1.5, 0.07, 0.3, 0.03), Part.tongue, { at: [1.6, -0.2, 0], jaw: 0 });
  h.add(box(2.56, 0.2, 0.42, 0.08), Part.b, { at: [0.1, 0.95, 0] }).add(box(0.22, 0.9, 2.12, 0.08), Part.b, { at: [-0.72, 0.42, 0] });
  // Piano-key grin.
  for (let i = -2; i <= 2; i++) { h.add(box(0.14, 0.26, 0.2, 0.04), Part.ivory, { at: [1.76, -0.12, i * 0.25] }); h.add(box(0.14, 0.22, 0.2, 0.04), Part.ivory, { at: [1.62, -0.27, i * 0.27], jaw: 1 }); }
  // Two mismatched lenses: a telescope and a monocle.
  const lens = (z: number, r: number, len: number): void => {
    const s = Math.sign(z), tilt = -0.72;
    h.add(new THREE.CylinderGeometry(r * 1.2, r * 1.05, len, 16), Part.b, { at: [0.5, 0.92, z], rot: [s * 0.18, 0, tilt] });
    h.add(new THREE.TorusGeometry(r * 1.16, r * 0.2, 7, 18), Part.a, { at: [0.5 + 0.66 * len * 0.52, 0.92 + 0.75 * len * 0.52, z + s * 0.09], rot: [Math.PI / 2 - 0.02, s * 0.12, tilt] });
    h.add(new THREE.SphereGeometry(1, 18, 14), Part.eye, { at: [0.5 + 0.6 * len * 0.36, 0.92 + 0.7 * len * 0.36, z], scale: [r, r, r * s] });
  };
  lens(0.56, 0.58, 0.75); lens(-0.6, 0.42, 0.42);
  for (const s of [1, -1]) { h.add(gear(0.72, 9, 0.24, 0.32), Part.c, { at: [-0.35, 0.25, s * 1.16] }); h.add(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 8), Part.a, { at: [-0.35, 0.25, s * 1.24], rot: [Math.PI / 2, 0, 0] }); }
  h.add(new THREE.CylinderGeometry(0.17, 0.2, 0.9, 10), Part.c, { at: [-0.75, 1.25, 0.55] }).add(new THREE.CylinderGeometry(0.29, 0.2, 0.26, 10), Part.a, { at: [-0.75, 1.72, 0.55] });
  for (const x of [-0.4, 0.4, 1.1]) h.pair(() => sph(0.08, 6, 5), Part.ivory, { at: [x, 0.68, 1.0] });
  return h.build();
}
function galehusk(): THREE.BufferGeometry {
  const h = new HeadBuilder().skull({ l: 1.72, h: 0.86, w: 1.08, snout: 0.42, cheeks: 0.12 }).eyes(0.42, [0.36, 0.52, 0.56]).nostrils(1.5, 0.26, 0.22, 0.1);
  // Cloud ruff: two uneven rows of puffs around the neck.
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2, r = 0.5 + 0.14 * Math.sin(i * 2.4); h.add(sph(r, 9, 7), Part.ivory, { at: [-0.72 + 0.12 * Math.sin(i * 1.7), Math.cos(a) * 1.0 + 0.12, Math.sin(a) * 1.28] }); }
  for (let i = 0; i < 9; i++) { const a = ((i + 0.4) / 9) * Math.PI * 2, r = 0.62 + 0.12 * Math.sin(i * 3.1); h.add(sph(r, 9, 7), Part.ivory, { at: [-1.35 + 0.1 * Math.sin(i * 2.1), Math.cos(a) * 1.02 + 0.05, Math.sin(a) * 1.42] }); }
  // Antlers that double as lightning rods.
  const main: V3[] = [[-0.3, 0.7, 0.42], [-0.65, 1.45, 0.95], [-0.95, 2.1, 1.75], [-0.55, 2.55, 2.5]];
  h.pair(() => rod(main, 0.17, 0.08, 12, 7), Part.ink).pair(() => rod([[-0.6, 1.35, 0.88], [0.05, 1.9, 1.05], [0.35, 2.3, 1.35]], 0.12, 0.06, 7, 6), Part.ink).pair(() => rod([[-0.9, 2.0, 1.6], [-1.45, 2.35, 1.75], [-1.75, 2.85, 2.05]], 0.11, 0.06, 7, 6), Part.ink);
  for (const p of [[-0.55, 2.6, 2.55], [0.38, 2.36, 1.38], [-1.78, 2.9, 2.08]] as V3[]) h.pair(() => sph(0.2, 9, 7), Part.glow, { at: p });
  // Grumpy old weather needs a beard. (Eyebrows of every boss are separate pieces, so they can worry: see boss-view.)
  for (const [x, y, z, r] of [[1.2, -0.42, 0, 0.34], [0.95, -0.6, 0.35, 0.32], [0.95, -0.6, -0.35, 0.32], [1.5, -0.32, 0.18, 0.2], [1.5, -0.32, -0.18, 0.2]] as const) h.add(sph(r, 8, 6), Part.ivory, { at: [x, y, z], jaw: 1 });
  h.pair(() => rod([[1.45, 0.05, 0.36], [1.85, 0.15, 1.0], [1.35, 0.35, 1.75], [0.5, 0.25, 2.2]], 0.09, 0.025, 10, 5), Part.b);
  return h.build();
}
function cindermaw(): THREE.BufferGeometry {
  const h = new HeadBuilder().skull({ l: 1.55, h: 0.92, w: 1.46, snout: 0.12, cheeks: 0.26 }).eyes(0.4, [0.52, 0.55, 0.68]).nostrils(1.42, 0.34, 0.34, 0.12);
  h.add(sph(1, 14, 8), Part.glow, { at: [0.28, -0.17, 0], scale: [1.24, 0.2, 1.18], jaw: 0 });
  // Its own little volcano, permanently unimpressed.
  h.add(new THREE.CylinderGeometry(0.4, 1.02, 1.0, 9, 1).toNonIndexed(), Part.skin, { at: [-0.42, 1.12, 0], rot: [0, 0, 0.12] });
  h.add(new THREE.TorusGeometry(0.4, 0.13, 6, 9), Part.b, { at: [-0.48, 1.62, 0], rot: [Math.PI / 2, 0.12, 0] }).add(sph(0.36, 10, 6), Part.glow, { at: [-0.48, 1.6, 0], scale: [1, 0.5, 1] });
  h.add(rod([[-0.3, 1.66, 0.3], [-0.22, 1.35, 0.55], [-0.2, 0.95, 0.78]], 0.13, 0.09, 6, 6), Part.glow).add(rod([[-0.12, 1.62, -0.12], [0.08, 1.25, -0.2], [0.14, 0.98, -0.28]], 0.11, 0.08, 6, 6), Part.glow);
  h.add(rock(1), Part.b, { at: [1.36, 0.16, 0], scale: [0.3, 0.26, 0.62], rot: [0, 0.3, 0.1] });
  // Jaw boulders and a knuckly crest.
  h.pair(() => rock(1), Part.skin, { at: [-0.35, -0.02, 1.32], scale: [0.62, 0.5, 0.36], rot: [0.2, 0.2, 0] }).pair(() => rock(1), Part.skin, { at: [-0.95, 0.5, 1.12], scale: [0.5, 0.52, 0.42], rot: [0.5, 0, 0.4] });
  h.pair(() => rock(1), Part.b, { at: [-1.15, 0.95, 0.42], scale: [0.42, 0.6, 0.36], rot: [0.2, 0.5, 0.5] });
  h.add(rock(1), Part.b, { at: [0.95, -0.52, 0], scale: [0.72, 0.3, 0.92], jaw: 1 });
  for (const z of [-0.78, -0.3, 0.3, 0.78]) h.add(box(0.24, 0.34, 0.26, 0.05), Part.ivory, { at: [1.32 - Math.abs(z) * 0.36, -0.12, z], jaw: 1 });
  h.pair(() => box(0.24, 0.4, 0.3, 0.05), Part.ivory, { at: [1.28, -0.1, 0.55] });
  return h.build();
}

export const HEADS: Record<BossId, HeadInfo> = {
  dunehorn: { build: dunehorn, scale: 1.08, eyes: eyePair(0.4, 0.55, 0.66, 0.42), mouth: [1.6, -0.15, 0], vent: [1.45, 0.35, 0.3] },
  vitrelle: { build: vitrelle, scale: 1.12, eyes: eyePair(0.38, 0.5, 0.55, 0.44), mouth: [1.85, -0.1, 0], vent: [1.6, 0.2, 0.2] },
  briar: { build: briar, scale: 1.02, eyes: eyePair(0.42, 0.6, 0.56, 0.5), mouth: [1.35, -0.15, 0], vent: [1.2, 0.35, 0.2] },
  mainspring: { build: mainspring, scale: 1.05, eyes: [[0.66, 1.11, 0.56, 0.58], [0.59, 1.03, -0.6, 0.42]], mouth: [1.8, -0.2, 0], vent: [-0.75, 1.85, 0.55] },
  galehusk: { build: galehusk, scale: 1.06, eyes: eyePair(0.36, 0.52, 0.56, 0.42), mouth: [1.7, -0.1, 0], vent: [1.55, 0.3, 0.25] },
  cindermaw: { build: cindermaw, scale: 1.02, eyes: eyePair(0.52, 0.55, 0.68, 0.4), mouth: [1.55, -0.15, 0], vent: [-0.48, 1.75, 0] },
};
// `userData` survives cloning, which is how boss-view finds its head among the renderer's batches.
BOSS_IDS.forEach((id, i) => registerSilhouette(100 + i, () => { const g = HEADS[id].build(); g.userData = { boss: i }; return g; }));
