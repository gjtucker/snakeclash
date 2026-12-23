/**
 * Everything about a boss that is more than a long snake: its pose, mood, second head, body add-ons, weak points,
 * entrance, modifier looks. It runs right after SnakeRenderer.update and edits the rows that renderer just wrote
 * (spine texture, data texture, head matrix), so body, head and shadow stay the shared draw calls.
 */
import * as THREE from 'three';
import { BOSS, RELAXED, type AttackId } from '@snake/content';
import { TAU, wrap, type BossBrain, type Snake } from '@snake/sim';
import { BODY_VERTEX_HEAD, DATA_N, ROW_DATA, SPINE_N } from './skin-shader.ts';
import { MAX_ROWS, type SnakeRenderer } from './snakes.ts';
import { headGeometry } from './silhouettes.ts';
import { Shape, type Burst, type Fx } from './fx.ts';
import type { Quality } from './quality.ts';
import type { Viewable } from './view.ts';
import { HEADS } from './boss-heads.ts';
import { BOSS_IDS, BOSS_LOOKS, BRAMBLE, RAGE_TINT, Frame, Kit, Pieces, WHITE, cone, drum, ease, gear, gem, hash, ico, leaf, rod, spring, type BossPaint } from './boss-skins.ts';

const END = SPINE_N - 1, clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const CAMERA_TILT = 0.98;

/** Head pose per attack: rear 0..1, pitch and jaw, first while warning, then while attacking. */
const POSE: Record<AttackId, readonly [number, number, number, number, number, number]> = {
  charge: [0.75, 0.42, 0.25, 0, -0.3, 0], burrow: [0.8, 0.4, 0.3, 0, 0, 0], shards: [1, 0.4, 0.25, 0.5, -0.05, 0.85], beam: [1, 0.35, 0.6, 0.55, -0.12, 1],
  vines: [0.95, 0.35, 0.7, 0.5, 0.25, 0.7], mortar: [0.8, 0.6, 0.35, 0.8, 0.7, 0.8], gears: [0.7, 0.25, 0.2, 0.35, 0.05, 0.45], pistons: [1, 0.3, 0.1, 0.6, 0, 0.3],
  lightning: [0.95, 0.55, 0.5, 0.8, 0.65, 0.75], gust: [0.8, 0.55, 0.95, 0.25, -0.05, 1], lava: [0.85, 0.45, 0.5, 0.08, -0.05, 0.95], meteors: [1, 0.65, 0.6, 0.75, 0.8, 1],
};

const GOLD = new THREE.Color(0xffb627), HOT = new THREE.Color(0xff5a2e), SWEAT = new THREE.Color(0x8fd8ff), CREAM = new THREE.Color(0xfff4dc), RED = new THREE.Color(0xf2452d), BLUE = new THREE.Color(0x3f8fe0), ICE = new THREE.Color(0xc9efff);
const c1 = new THREE.Color(), c2 = new THREE.Color();

// ---------------------------------------------------------------- shapes

interface Kits { big: Pieces; small: Pieces; extra: Pieces; bits: Pieces; orb: Pieces; brow: Pieces }
function bossKits(i: number, shadow: boolean): Kits {
  const big = new Kit(), small = new Kit(), extra = new Kit(), bits = new Kit(), orb = new Kit(), brow = new Kit(), q = Math.PI / 2;
  switch (BOSS_IDS[i]!) {
    case 'dunehorn':
      // One armor plate: a saddle over the back and a fin that hooks backward.
      big.add(new THREE.CylinderGeometry(1.04, 1.12, 1.15, 12, 1, true, -1.15, 2.3).rotateZ(q).rotateX(0), 0x9c4a2a, { at: [0, -0.92, 0], shade: 0.3, rough: 0.55, flat: true });
      big.add(new THREE.ConeGeometry(0.62, 1.5, 8, 4), 0xb2592f, { at: [-0.05, 0.62, 0], scale: [1, 1, 0.34], shade: 0.35, rough: 0.5, warp: (p) => { const k = p.y / 1.5 + 0.5; p.x -= 0.55 * k * k; } });
      big.add(new THREE.ConeGeometry(0.3, 0.72, 7, 2), 0xffe9c4, { at: [-0.47, 1.12, 0], scale: [1, 1, 0.42], rot: [0, 0, 0.55], rough: 0.4 });
      small.add(cone(0.34, 0.85, 6), 0xffe3ac, { rot: [0, 0, 0.75], scale: [1.2, 1, 0.8], rough: 0.4 }).add(ico(0.42, 0), 0x8a3a22, { scale: [1.1, 0.5, 1] });
      extra.add(ico(0.55), 0x9c4a2a).add(cone(0.2, 0.8, 6), 0xffe9c4, { at: [0, 0.3, 0] }).pair(() => cone(0.2, 0.8, 6), 0xffe9c4, { at: [0, 0.1, 0.3], rot: [1.4, 0, 0] });
      brow.add(rod([[0.2, -0.2, -1.1], [0.35, 0.1, -0.45], [0.2, 0.2, 0.4], [-0.2, 0, 1.3]], 0.26, 0.14, 9, 7, 0.12), 0x7a2f1b, { rough: 0.45 });
      bits.add(new THREE.DodecahedronGeometry(0.5), 0xc58a4e, { flat: true, shade: 0.35, rough: 0.9 });
      orb.add(ico(0.92, 2), 0xff8a0f, { glow: 0.75, rough: 0.12 }).add(cone(0.16, 0.42, 5), 0xfff1c4, { at: [0, 0.8, 0], glow: 0.6 });
      for (let k = 0; k < 5; k++) orb.add(cone(0.13, 0.36, 5), 0xfff1c4, { at: [Math.cos(k * 1.257) * 0.62, 0.62, Math.sin(k * 1.257) * 0.62], rot: [Math.sin(k * 1.257) * 0.8, 0, -Math.cos(k * 1.257) * 0.8], glow: 0.5 });
      break;
    case 'vitrelle':
      big.add(gem(0.26, 1.35), 0x9ff2f0, { at: [-0.35, 0.72, 0], rot: [0, 0, 0.62], flat: true, glow: 0.28, rough: 0.06 }).add(gem(0.17, 0.8), 0xeaffff, { at: [0.15, 0.38, 0.12], rot: [0.2, 0, 0.35], flat: true, glow: 0.35, rough: 0.06 }).add(gem(0.15, 0.62), 0x4fc7d8, { at: [-0.05, 0.3, -0.2], rot: [-0.45, 0, 0.75], flat: true, glow: 0.3, rough: 0.06 });
      for (const [a, l] of [[0.1, 2.0], [0.5, 1.75], [0.9, 1.35]] as const) small.add(gem(0.24, l / 2), a > 0.4 && a < 0.6 ? 0xeaffff : 0x6fdce2, { at: [-Math.sin(a) * l * 0.5, Math.cos(a) * l * 0.5, 0], rot: [0, 0, a], scale: [1, 1, 0.5], flat: true, glow: 0.3, rough: 0.05 });
      extra.add(gem(0.3, 1.2), 0xffe2a0, { flat: true, glow: 0.6, rough: 0.05 });
      brow.add(gem(0.2, 1.25).rotateX(q), 0xd8fbff, { flat: true, glow: 0.2, rough: 0.06 });
      bits.add(gem(0.28, 0.75), 0xbdf4f5, { flat: true, glow: 0.3, rough: 0.05 });
      orb.add(ico(0.92, 1), 0xffa51f, { glow: 0.7, rough: 0.05, flat: true }).add(new THREE.TorusGeometry(1.05, 0.09, 6, 16), 0xf4ffff, { rot: [q - 0.35, 0, 0], glow: 0.4, rough: 0.05 });
      break;
    case 'briar':
      // A sprig: two leaves, three thorns.
      big.pair(() => leaf(1.7, 0.95), 0x5fb04a, { rot: [0.35, -0.9, 0.35], shade: 0.35, rough: 0.55 }).pair(() => leaf(1.6, 0.14, 0), 0xb5dd7c, { at: [0, 0.07, 0.02], rot: [0.35, -0.9, 0.35], rough: 0.55 });
      big.add(cone(0.2, 0.85, 6), 0xf6e2b8, { at: [0.35, -0.1, 0], rot: [0, 0, 0.35], shade: 0.5, rough: 0.4 }).pair(() => cone(0.18, 0.75, 6), 0xf6e2b8, { at: [0.55, -0.35, 0.72], rot: [1.05, 0, 0.2], shade: 0.5, rough: 0.4 });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; small.add(leaf(0.95, 0.8, 0), 0xffffff, { rot: [0, a, 0.42], shade: 0.12, rough: 0.6 }); } small.add(ico(0.3), 0xffc12e, { at: [0, 0.22, 0], glow: 0.2, rough: 0.5 });
      extra.add(rod([[0, 0, 0], [0.1, 0.9, 0], [-0.3, 1.5, 0.2], [-0.8, 1.6, 0.1], [-0.85, 1.2, -0.1], [-0.5, 1.15, 0]], 0.2, 0.06, 14, 6), 0x4f9a45, { shade: 0.3 }).add(cone(0.12, 0.45, 5), 0xf6e2b8, { at: [0.1, 0.6, 0], rot: [0, 0, -1.2] });
      brow.add(leaf(2.3, 0.62, 0).translate(-1.05, 0, 0).rotateY(-q), 0x1f5a2c, { rough: 0.5 });
      bits.add(leaf(1.0, 0.6), 0x6fbf55, { rough: 0.6, shade: 0.2 });
      for (let k = 0; k < 16; k++) { const y = 0.86 - (k / 15) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.4; orb.add(ico(0.36, 1), k % 3 ? 0xf23a2e : 0xff7a1f, { at: [Math.cos(a) * r * 0.68, y * 0.68, Math.sin(a) * r * 0.68], glow: 0.7, rough: 0.15 }); }
      orb.add(ico(0.7, 1), 0xf23a2e, { glow: 0.7 }); for (let k = 0; k < 5; k++) orb.add(leaf(0.7, 0.36, 0), 0x6fcf55, { at: [0, 0.82, 0], rot: [0, k * 1.257, 0.15], glow: 0.15 });
      break;
    case 'mainspring':
      big.add(gear(1.15, 9, 0.36, 0.2), 0xe8b548, { rough: 0.28, metal: 0.8 }).add(gear(0.62, 7, 0.56, 0.3), 0xb8602f, { rough: 0.35, metal: 0.7 });
      small.add(gear(0.8, 8, 0.24, 0.24), 0x2f8a86, { rough: 0.35, metal: 0.5, rot: [q, 0, 0] }).add(drum(0.2, 0.2, 0.42, 8), 0xffe2a0, { rough: 0.3, metal: 0.8 });
      // The wind-up key.
      extra.add(drum(0.2, 0.26, 1.7, 9), 0xc9762f, { at: [0, 0.75, 0], rough: 0.3, metal: 0.7 }).add(drum(0.42, 0.42, 0.2, 10), 0xffe2a0, { at: [0, 0.35, 0], rough: 0.3, metal: 0.8 });
      extra.pair(() => new THREE.TorusGeometry(0.62, 0.2, 7, 14), 0xf2542d, { at: [0, 2.1, 0.72], rot: [0, q, 0], rough: 0.3, metal: 0.2 }).add(ico(0.34), 0xf2542d, { at: [0, 1.75, 0], rough: 0.3 });
      brow.add(new THREE.BoxGeometry(0.4, 0.24, 1.7), 0x8a3f1f, { rough: 0.35, metal: 0.6 }).add(ico(0.16, 0), 0xffe2a0, { at: [0, 0.14, 0.6], metal: 0.6, rough: 0.3 });
      bits.add(gear(0.6, 7, 0.24, 0.3), 0xd49a3a, { rough: 0.3, metal: 0.75 });
      orb.add(drum(1.0, 1.12, 0.42, 14), 0xe2ab3c, { at: [0, -0.42, 0], rough: 0.3, metal: 0.8 }).add(new THREE.SphereGeometry(0.86, 14, 9), 0xff5a1a, { at: [0, 0.02, 0], glow: 0.8, rough: 0.08 }); for (const a of [0, q]) orb.add(new THREE.TorusGeometry(0.94, 0.07, 5, 14, Math.PI), 0xe2ab3c, { at: [0, -0.05, 0], rot: [0, a, 0], rough: 0.3, metal: 0.8 });
      break;
    case 'galehusk':
      for (const [x, y, z, r] of [[0, 0.1, 0, 0.72], [0.62, 0, 0.18, 0.5], [-0.6, 0.02, -0.12, 0.54], [0.1, 0.12, 0.62, 0.46], [-0.1, 0.1, -0.62, 0.44]] as const) big.add(new THREE.SphereGeometry(r, 9, 6), 0xf4f7ff, { at: [x, y, z], shade: 0.18, rough: 0.95 });
      // Wing fin: three struts and webbing.
      for (const [a, l] of [[0.15, 2.5], [0.65, 2.2], [1.15, 1.6]] as const) small.add(rod([[0, 0, 0], [-Math.sin(a) * l * 0.5, Math.cos(a) * l * 0.55, 0], [-Math.sin(a) * l, Math.cos(a) * l, 0]], 0.13, 0.04, 6, 5), 0xf6f8ff, { rough: 0.4 });
      small.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [-0.37, 2.3], [-0.85, 1.75], [-1.33, 1.65], [-1.25, 1.05], [-1.46, 0.62]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.06, bevelEnabled: false }), 0x9cc4f0, { glow: 0.15, rough: 0.5 });
      extra.add(bolt(1.6, 0.16), 0xffe45c, { glow: 1.1 });
      for (const [z, r] of [[-0.75, 0.42], [-0.05, 0.56], [0.72, 0.46], [1.2, 0.28]] as const) brow.add(new THREE.SphereGeometry(r, 8, 6), 0xf4f7ff, { at: [0, 0, z], rough: 0.95, shade: 0.1 });
      bits.add(ico(0.5, 1), 0xf2f6ff, { rough: 0.95 });
      orb.add(ico(0.86, 2), 0xffb60f, { glow: 0.75, rough: 0.1 }).add(new THREE.TorusGeometry(1.12, 0.08, 5, 18), 0xf6f8ff, { rot: [1.2, 0, 0], glow: 0.5 }).add(new THREE.TorusGeometry(1.12, 0.08, 5, 18), 0xf6f8ff, { rot: [1.9, 0.5, 0], glow: 0.5 });
      break;
    case 'cindermaw':
      for (const [x, z, h, r, a] of [[0, 0, 1.5, 0.42, 0.1], [0.5, 0.35, 1.05, 0.36, 0.3], [-0.45, 0.4, 1.2, 0.34, -0.2], [0.35, -0.45, 0.95, 0.34, 0.25], [-0.5, -0.35, 0.8, 0.32, -0.35]] as const) big.add(drum(r * 0.86, r, h, 6), z ? 0x4a3d42 : 0x5f4f52, { at: [x, h * 0.42 - 0.2, z], rot: [z * 0.5, 0, a + 0.15 - x * 0.3], flat: true, shade: 0.35, rough: 0.8 });
      big.add(ico(0.62, 1), 0xff6a1f, { at: [0, 0, 0], scale: [1.25, 0.42, 1.15], glow: 0.9 });
      small.add(new THREE.CylinderGeometry(0.42, 1.0, 1.0, 9, 1, true), 0x3b3036, { at: [0, 0.4, 0], flat: true, shade: 0.3, rough: 0.8 }).add(new THREE.CircleGeometry(0.44, 9).rotateX(-q), 0xffb43d, { at: [0, 0.8, 0], glow: 1.2 }).add(rod([[0.3, 0.92, 0], [0.62, 0.6, 0.1], [0.85, 0.15, 0.1]], 0.14, 0.09, 5, 5), 0xff6a1f, { glow: 1 });
      extra.add(ico(0.5, 1), 0xff8a2e, { glow: 0.9 });
      brow.add(new THREE.DodecahedronGeometry(1), 0x2f262b, { scale: [0.5, 0.32, 1.25], flat: true, rough: 0.75 });
      bits.add(new THREE.DodecahedronGeometry(0.5), 0x4a3d42, { flat: true, rough: 0.85 }).add(ico(0.36, 0), 0xff6a1f, { at: [0.12, 0.12, 0.12], glow: 1 });
      orb.add(ico(0.9, 2), 0xff5a0f, { glow: 0.95, rough: 0.2 }).add(ico(0.5, 1), 0xffe27a, { at: [0, 0.5, 0], glow: 0.9 }); for (let k = 0; k < 6; k++) orb.add(new THREE.DodecahedronGeometry(0.36), 0x3b3036, { at: [Math.cos(k * 1.047) * 0.92, -0.42, Math.sin(k * 1.047) * 0.92], flat: true, rough: 0.8 });
  }
  return { big: new Pieces(big.build(), 40, 'solid', shadow), small: new Pieces(small.build(), 40, 'solid', shadow), extra: new Pieces(extra.build(), 24, 'solid', shadow), bits: new Pieces(bits.build(), 48, 'solid', shadow), orb: new Pieces(orb.build(), 3), brow: new Pieces(brow.build(), 4) };
}
/** Flat zigzag, tip at the origin, top at +y. */
export function bolt(h: number, w: number): THREE.BufferGeometry {
  const s = new THREE.Shape([[0, 0], [1.25, 0.37], [0.42, 0.35], [1.25, 0.7], [0.3, 0.67], [1.0, 1], [-0.2, 1], [-0.75, 0.6], [0.1, 0.62], [-0.65, 0.27], [0.2, 0.3]].map(([x, y]) => new THREE.Vector2(x! * w * 2.4, y! * h)));
  return new THREE.ExtrudeGeometry(s, { depth: w * 0.8, bevelEnabled: false }).translate(0, 0, -w * 0.4);
}
function star(r: number): THREE.BufferGeometry {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, k = i % 2 ? r * 0.48 : r; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.4, bevelEnabled: false }).translate(0, 0, -r * 0.2);
}
function arrowShape(g: number): THREE.Shape { return new THREE.Shape([[0, -1.15 - g * 1.5], [0.95 + g * 1.6, 0.02 + g * 0.35], [0.95 + g * 1.6, g * 0.6 + 0.02], [0.42 + g, 0.02 + g * 0.6], [0.42 + g, 1.0 + g], [-0.42 - g, 1.0 + g], [-0.42 - g, 0.02 + g * 0.6], [-0.95 - g * 1.6, 0.02 + g * 0.6], [-0.95 - g * 1.6, 0.02 + g * 0.35]].map(([x, y]) => new THREE.Vector2(x, y))); }

interface Common { arrow: Pieces; ring: Pieces; cap: Pieces; star: Pieces; spiral: Pieces; drop: Pieces; halo: Pieces; streak: Pieces; spike: Pieces; arc: Pieces; ice: Pieces }
function commonKits(shadow: boolean): Common {
  const cap = new Kit().add(new THREE.SphereGeometry(1.12, 12, 6, 0, TAU, 0, 1.75), 0x9aa7b2, { at: [0, -0.05, 0], shade: 0.35, rough: 0.35, metal: 0.8 });
  for (const a of [0, 1.05, 2.1]) cap.add(new THREE.TorusGeometry(1.14, 0.08, 5, 14, Math.PI), 0x5d6a75, { rot: [0, a, 0], rough: 0.4, metal: 0.8 });
  for (let k = 0; k < 6; k++) cap.add(ico(0.13, 0), 0xe9eef2, { at: [Math.cos(k * 1.047 + 0.5) * 1.05, 0.45, Math.sin(k * 1.047 + 0.5) * 1.05], rough: 0.3, metal: 0.6 });
  cap.add(rod([[0.1, 1.12, 0.25], [0.42, 1.0, 0.45], [0.3, 0.8, 0.8], [0.62, 0.45, 0.95]], 0.09, 0.05, 6, 4), 0xff7a1f, { glow: 1.6 }).add(rod([[0.05, 1.14, 0.2], [-0.35, 1.05, 0.38], [-0.4, 0.75, 0.82]], 0.08, 0.04, 5, 4), 0xff7a1f, { glow: 1.6 });
  const spiral: [number, number, number][] = []; for (let i = 0; i <= 28; i++) { const a = i * 0.56, t = 0.06 + i * 0.036; spiral.push([Math.cos(a) * Math.sin(t) * 1.05, Math.cos(t) * 1.05, Math.sin(a) * Math.sin(t) * 1.05]); }
  const arrow = new Kit().add(new THREE.ExtrudeGeometry(arrowShape(0.17), { depth: 0.16, bevelEnabled: false }), 0x2b1d14, { rough: 0.6, at: [0, 0, -0.2] }).add(new THREE.ExtrudeGeometry(arrowShape(0), { depth: 0.3, bevelEnabled: false }), 0xffffff, { glow: 0.3, rough: 0.5, at: [0, 0, -0.1] });
  return {
    arrow: new Pieces(arrow.build(), 4, 'solid', false, 6), cap: new Pieces(cap.build(), 3, 'solid', shadow), star: new Pieces(new Kit().add(star(0.74), 0x2b1d14, { rough: 0.6, scale: [1, 1, 0.6] }).add(star(0.56), 0xffc12e, { glow: 0.4, rough: 0.4, scale: [1, 1, 1.4] }).build(), 8),
    ring: new Pieces(new Kit().add(new THREE.TorusGeometry(1, 0.075, 6, 28).rotateX(Math.PI / 2), 0xffffff, { glow: 0.95, rough: 0, metal: 0.3 }).build(), 8, 'soft', false, 3),
    spiral: new Pieces(new Kit().add(new THREE.SphereGeometry(1.04, 16, 6, 0, TAU, 0, 1.25), 0xfffaf0, { rough: 0.3 }).add(rod(spiral, 0.1, 0.1, 64, 4), 0x2b1d14, { rough: 0.6 }).build(), 6),
    drop: new Pieces(new Kit().add(new THREE.SphereGeometry(0.34, 9, 7), 0x7fd0ff, { rough: 0.08, glow: 0.3, warp: (p) => { if (p.y > 0) { const k = 1 - p.y * 2.2; p.x *= k; p.z *= k; p.y *= 2.1; } } }).build(), 10),
    halo: new Pieces(new Kit().add(ico(1, 2), 0xffffff, { glow: 1, rough: 1, metal: 0.2 }).build(), 24, 'soft', false, 4),
    streak: new Pieces(new Kit().add(new THREE.SphereGeometry(0.5, 7, 5), 0xffffff, { glow: 0.75, rough: 0.7, scale: [2, 0.14, 0.14] }).build(), 24, 'soft', false, 4),
    spike: new Pieces(new Kit().add(cone(0.42, 1.5, 7), 0xd7263d, { shade: 0.45, rough: 0.35 }).add(cone(0.17, 0.62, 6), 0xfff1c9, { at: [0, 0.94, 0], rough: 0.3, glow: 0.2 }).build(), 40, 'solid', shadow),
    arc: new Pieces(new Kit().add(new THREE.TorusGeometry(1, 0.03, 5, 14, 1.25).rotateX(Math.PI / 2), 0xffffff, { glow: 0.95, rough: 0 }).build(), 16, 'soft', false, 3),
    ice: new Pieces(new Kit().add(gem(0.26, 1.0), 0xc9efff, { at: [0, 0.4, 0], rot: [0.12, 0, 0.1], flat: true, glow: 0.2, rough: 0.06 }).add(gem(0.18, 0.6), 0x8fd3f0, { at: [0.25, 0.2, 0.1], rot: [0.2, 0, -0.5], flat: true, glow: 0.2, rough: 0.06 }).build(), 40),
  };
}

// ---------------------------------------------------------------- outline

function outlineMaterial(u: { uSpine: { value: THREE.Texture }; uData: { value: THREE.Texture } }, head: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...u, uC: { value: new THREE.Color(0xffb627) }, uW: { value: 0.2 }, uJaw: { value: 0 } },
    vertexShader: head ? /* glsl */ `
      attribute vec2 aKind; uniform float uW; uniform float uJaw;
      vec3 swing(vec3 p, bool dir) { float a = uJaw * (aKind.y > 0.0 ? -0.62 : aKind.y < 0.0 ? 0.4 : 0.0), c = cos(a), s = sin(a); vec3 o = vec3(-0.35, -0.12, 0.0); vec3 q = dir ? p : p - o; q = vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z); return dir ? q : q + o; }
      void main() { if (aKind.x > 4.5 && aKind.x < 5.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * modelViewMatrix * vec4(swing(position, false) + swing(normal, true) * uW, 1.0); }`
      : /* glsl */ `uniform float uW;\n${ROW_DATA}\n${BODY_VERTEX_HEAD}\nvoid main() { loadRow(); bendBody(position.x, position.y, iA.x, iA.y); gl_Position = projectionMatrix * viewMatrix * vec4(bodyPos + bodyNormal * uW, 1.0); }`,
    fragmentShader: 'uniform vec3 uC; void main() { gl_FragColor = vec4(uC, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
}

// ---------------------------------------------------------------- the view

const f = new Frame(), g = new Frame(), hf = new Frame();
const spot: Burst = { x: 0, y: 0, z: 0, n: 1, color: 0xffffff, speed: 0, size: 1, life: 1, shape: 0 };

export class BossView {
  readonly group = new THREE.Group();
  /** head transform of the boss in the last frame, for beams and breath */
  readonly head = hf; headSize = 0;
  private readonly snakes: SnakeRenderer; private readonly fx: Fx; private readonly shadow: boolean;
  private readonly kits: (Kits | undefined)[] = []; private common: Common | null = null;
  private readonly outBody: THREE.Mesh; private readonly outHead: THREE.Mesh; private readonly outRow: THREE.InstancedBufferAttribute;
  private readonly matB: THREE.ShaderMaterial; private readonly matH: THREE.ShaderMaterial;
  private readonly bodyGeo: THREE.InstancedBufferGeometry; private readonly bodyMesh: THREE.Mesh;
  private sp: Float32Array; private o = 0; private R = 1; private L = 1;
  private readonly saved = new Float32Array(SPINE_N * 4); private readonly savedData = new Float32Array(DATA_N * 4); private savedR = 1; private savedL = 1; private savedYaw = 0;
  private i = 0; private boss: BossBrain | null = null;
  private rear = 0; private pitch = 0; private jaw = 0; private heat = 0.4; private rage = 0; private line = 0; private turned = 0; private spin = 0;
  private hidden = false; private diveT = 9; private riseT = 9; private goneT = -1; private twin = 0; private brow = 0; private exposedT = 0; private walked = 0;
  private readonly openT = new Float32Array(3); private readonly shut = new Float32Array(3); private readonly acc = new Float32Array(8);
  private readonly start = { x: 0, y: 0 }; private readonly tone = new THREE.Color(1, 1, 1); private readonly lists: Pieces[][] = []; private shared: Pieces[] = []; private at = 0; private part = 0;

  constructor(snakes: SnakeRenderer, fx: Fx, quality: Quality) {
    this.snakes = snakes; this.fx = fx; this.shadow = quality.shadow > 0;
    this.sp = this.spine;
    this.bodyMesh = snakes.group.children.find((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.InstancedBufferGeometry) as THREE.Mesh;
    this.bodyGeo = this.bodyMesh.geometry as THREE.InstancedBufferGeometry;
    const og = new THREE.InstancedBufferGeometry(); og.setAttribute('position', this.bodyGeo.getAttribute('position')); og.setIndex(this.bodyGeo.index); og.instanceCount = 1;
    this.outRow = new THREE.InstancedBufferAttribute(new Float32Array(1), 1); og.setAttribute('iRow', this.outRow);
    this.matB = outlineMaterial(snakes.uniforms, false); this.matH = outlineMaterial(snakes.uniforms, true);
    this.outBody = new THREE.Mesh(og, this.matB); this.outHead = new THREE.Mesh(og, this.matH);
    for (const m of [this.outBody, this.outHead]) { m.frustumCulled = false; m.visible = false; this.group.add(m); } this.outHead.matrixAutoUpdate = false;
  }
  private get spine(): Float32Array { return (this.snakes.uniforms.uSpine.value.image as { data: Float32Array }).data; }
  private get data(): Float32Array { return (this.snakes.uniforms.uData.value.image as { data: Float32Array }).data; }

  /** Builds the shapes of the next boss while nothing is moving yet. */
  prepare(boss: string): void {
    const i = Math.max(0, BOSS_IDS.indexOf(boss as (typeof BOSS_IDS)[number]));
    if (!this.common) { this.common = commonKits(this.shadow); this.shared = Object.values(this.common) as Pieces[]; for (const p of this.shared) this.group.add(p.mesh); }
    if (!this.kits[i]) { const k = this.kits[i] = bossKits(i, this.shadow); this.lists[i] = Object.values(k) as Pieces[]; for (const p of this.lists[i]!) this.group.add(p.mesh); }
    this.boss = null; this.goneT = -1;
    // Nothing of an earlier fight may stay on the table.
    for (const list of [...Object.values(this.lists), this.shared]) for (const p of list ?? []) p.mesh.count = 0;
  }

  update(r: Viewable, time: number, dt: number): void {
    const b = r.boss, C = this.common;
    if (!b || !C || (r.phase !== 'boss' && r.phase !== 'over')) { this.hideAll(); return; }
    if (b !== this.boss) this.begin(b);
    const K = this.kits[this.i]!, s = b.snake;
    const own = this.lists[this.i]!; for (const p of own) p.begin(); for (const p of this.shared) p.begin();
    this.outBody.visible = this.outHead.visible = false;
    this.R = s.radius; this.L = s.length;
    if (s.alive) this.live(r, b, s, K, C, time, dt); else this.burst(K, dt);
    if (r.modifier === 'splitting') for (const m of r.snakes) if (m.kind === 'minion' && m.alive && this.snakes.shown[m.id]) this.minion(m, K, time);
    if (r.modifier === 'frost') this.iceRims(r, C, time);
    for (const p of own) p.end(); for (const p of this.shared) p.end();
  }
  private hideAll(): void {
    if (this.boss === null && !this.outBody.visible) return;
    this.boss = null; for (const c of this.group.children) c.visible = false;
  }
  private begin(b: BossBrain): void {
    this.boss = b; const i = BOSS_IDS.findIndex((id) => b.snake.skin === 'boss-' + id); this.i = Math.max(0, i);
    if (!this.kits[this.i]) this.prepare(BOSS_IDS[this.i]!); this.boss = b;
    this.rear = this.pitch = this.jaw = this.rage = this.line = this.twin = 0; this.heat = 0.4; this.hidden = false; this.diveT = this.riseT = 9; this.goneT = -1; this.openT.fill(-1); this.shut.fill(0);
    this.start.x = b.snake.x; this.start.y = b.snake.y;
  }
  /** Row of a snake in the shared textures, or -1 when it is not drawn. */
  private rowOf(id: number): number { return this.snakes.rowOf[id]!; }
  /** One more body for free: heads that share a body, ghosts, a diving copy. */
  private addRow(): number { const g = this.bodyGeo, n = g.instanceCount; if (n >= MAX_ROWS) return -1; g.instanceCount = n + 1; this.bodyMesh.visible = true; return n; }
  private headMesh(): THREE.InstancedMesh | null {
    for (const c of this.snakes.group.children) if (c instanceof THREE.InstancedMesh && (c.geometry as THREE.BufferGeometry).userData.boss === this.i) return c;
    return null;
  }
  private setHead(row: number, fr: Frame, size: number, wide = 1): void {
    const mesh = this.headMesh(); if (!mesh) return;
    const rows = mesh.geometry.getAttribute('iRow') as THREE.InstancedBufferAttribute; let n = -1;
    for (let k = 0; k < mesh.count; k++) if (rows.array[k] === row) { n = k; break; }
    if (!mesh.visible) mesh.count = 0;
    if (n < 0) { if (mesh.count >= rows.count) return; n = mesh.count++; rows.array[n] = row; rows.needsUpdate = true; mesh.visible = true; }
    const m = mesh.instanceMatrix.array, k = n * 16, z = size * wide;
    m[k] = fr.ax * size; m[k + 1] = fr.ay * size; m[k + 2] = fr.az * size; m[k + 3] = 0; m[k + 4] = fr.bx * size; m[k + 5] = fr.by * size; m[k + 6] = fr.bz * size; m[k + 7] = 0;
    m[k + 8] = fr.cx * z; m[k + 9] = fr.cy * z; m[k + 10] = fr.cz * z; m[k + 11] = 0; m[k + 12] = fr.px; m[k + 13] = fr.py; m[k + 14] = fr.pz; m[k + 15] = 1;
    mesh.instanceMatrix.needsUpdate = true;
  }
  /** Frame on the skin at spine position `s` (0..95), `ang` around the body, 0 = back. */
  private skin(fr: Frame, s: number, ang: number, out = 1): number {
    const p = this.sp, o = this.o, k = s < 0 ? 0 : s > END ? END : s, i = Math.min(END - 1, Math.floor(k)), t = k - i, a = o + i * 4, b = a + 4, u = o + Math.max(0, i - 1) * 4, v = o + Math.min(END, i + 2) * 4;
    let dx = p[u]! - p[v]!, dy = p[u + 1]! - p[v + 1]!, dz = p[u + 2]! - p[v + 2]!; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
    const fl = Math.sqrt(dx * dx + dz * dz) || 1, w = (p[a + 3]! + (p[b + 3]! - p[a + 3]!) * t);
    fr.ax = dx; fr.ay = dy; fr.az = dz; fr.cx = -dz / fl; fr.cy = 0; fr.cz = dx / fl;
    fr.bx = fr.cy * dz - fr.cz * dy; fr.by = fr.cz * dx - fr.cx * dz; fr.bz = fr.cx * dy - fr.cy * dx;
    fr.px = p[a]! + (p[b]! - p[a]!) * t; fr.py = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * t; fr.pz = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * t;
    const r = this.R * w * out; fr.turnX(ang); fr.move(0, r * (1 - 0.1 * Math.abs(Math.cos(ang))), 0);
    return w;
  }
  private every(slot: number, rate: number, dt: number): number { const a = this.acc; a[slot] = Math.min(4, a[slot]! + rate * dt); const n = Math.floor(a[slot]!); a[slot] = a[slot]! - n; return n; }
  private puff(x: number, y: number, z: number, color: number, size: number, life: number, up: number, shape: number = Shape.puff, speed = 1.2, gravity = 0): void {
    spot.x = x; spot.y = y; spot.z = z; spot.n = 1; spot.color = color; spot.color2 = color; spot.speed = speed; spot.up = up; spot.size = size; spot.life = life; spot.shape = shape; spot.gravity = gravity; spot.drag = 1.6; spot.spread = 0.5; spot.grow = shape === Shape.puff ? 1 : 0; spot.dirX = undefined; spot.dirZ = undefined;
    this.fx.burst(spot);
  }
  /** One mote that flies from around the mouth into it. */
  private suck(x: number, y: number, z: number, color: number, shape: number, reach: number): void {
    const a = Math.random() * TAU, d = reach * (0.6 + 0.6 * Math.random()), life = 0.42;
    spot.x = x + Math.cos(a) * d; spot.y = 0.6; spot.z = z + Math.sin(a) * d; spot.n = 1; spot.color = color; spot.color2 = 0xfff4dc; spot.dirX = -Math.cos(a); spot.dirZ = -Math.sin(a); spot.cone = 0.1; spot.speed = (d / life) * 0.95; spot.up = (y / life) * 0.9;
    spot.size = 0.34; spot.life = life * 1.2; spot.shape = shape; spot.gravity = 0; spot.drag = 0.4; spot.spread = 0; spot.grow = 0; this.fx.burst(spot);
  }

  // ------------------------------------------------------------ the boss itself

  private live(r: Viewable, b: BossBrain, s: Snake, K: Kits, C: Common, time: number, dt: number): void {
    const me = r.snakes[0]!, id = BOSS_IDS[this.i]!, look = BOSS_LOOKS[id], info = HEADS[id], R = this.R, L = this.L, D = this.data, P = POSE[b.attack];
    if (s.hidden !== this.hidden) { this.hidden = s.hidden; if (s.hidden) this.diveT = 0; else { this.riseT = 0; this.diveT = 9; } }
    this.diveT += dt; this.riseT += dt;
    let row = this.rowOf(s.id);
    const diving = s.hidden && this.diveT < 0.6;
    if (row < 0) {
      if (!diving) return;
      row = this.addRow(); if (row < 0) return; this.spine.set(this.saved, row * SPINE_N * 4); D.set(this.savedData, row * DATA_N * 4); D[row * DATA_N * 4] = row;
    }
    const dk = row * DATA_N * 4, sp = this.sp = this.spine; this.o = row * SPINE_N * 4; const o = this.o;
    if (!diving) { this.saved.set(sp.subarray(o, o + SPINE_N * 4)); this.savedData.set(D.subarray(dk, dk + DATA_N * 4)); this.savedR = R; this.savedL = L; this.savedYaw = s.heading; }
    const yaw = this.savedYaw, warn = b.state === 'warn', atk = b.state === 'attack', enter = b.state === 'enter', stun = b.state === 'stun', dazed = b.state === 'dazed';
    const base = (b.raging ? BOSS.enragedWarnSeconds : BOSS.warnSeconds) * (r.cfg.relaxed ? RELAXED.bossWarn : 1) * (r.modifier === 'swift' ? 0.88 : 1), wp = warn ? clamp01(b.clock / base) : 0;

    // Mood: everything eases, so states flow into each other.
    const k = 1 - Math.exp(-dt * 9), toward = (cur: number, goal: number, q = k): number => cur + (goal - cur) * q;
    let rear = 0.12, pitch = 0, jaw = 0.05, heat = 0.4;
    if (warn) { rear = P[0]; pitch = P[1]; jaw = P[2]; heat = 0.6 + 0.8 * wp; }
    else if (atk) { rear = P[3]; pitch = P[4]; jaw = P[5]; heat = 1.15; if (b.attack === 'mortar') { const m = Math.sin(time * 6.5); pitch += m * 0.2; jaw *= 0.5 + 0.5 * m; } if (b.attack === 'pistons') rear *= 0.5 + 0.5 * Math.cos((b.clock / 1.15) * TAU); }
    else if (enter) { rear = Math.sin(clamp01(b.clock / 1.7) * Math.PI) * 1.3 + 0.1; pitch = 0.45 * rear; jaw = b.clock > 0.9 && b.clock < 1.9 ? 1 : 0.15; heat = 1; }
    else if (stun) { rear = 0.1; pitch = -0.12 + 0.1 * Math.sin(time * 4); jaw = 0.4; heat = 0.2; }
    else if (dazed) { rear = 0.3; pitch = 0.1; jaw = 0.12 + 0.06 * Math.sin(time * 14); heat = 0.15; }
    else if (b.state === 'recover') { rear = 0.05; pitch = -0.08 + 0.05 * Math.sin(time * 6); jaw = 0.3 + 0.12 * Math.sin(time * 6); heat = 0.45; }
    this.rear = toward(this.rear, rear, atk ? 1 - Math.exp(-dt * 16) : k); this.pitch = toward(this.pitch, pitch); this.jaw = toward(this.jaw, jaw); this.rage = toward(this.rage, b.raging && !dazed ? 1 : 0, 1 - Math.exp(-dt * 3));
    this.heat = toward(this.heat, heat + this.rage * 0.45); this.line = toward(this.line, dazed ? 1 : warn ? 0.55 : 0); this.spin += dt * (1 + this.rage * 0.9 + (atk || warn ? 1.6 : 0) + (enter ? 2 : 0)) * (stun ? 0.15 : 1);
    this.walked += s.moved; if (this.rage > 0.5) this.snakes.faces[s.id]!.wave += dt * 6;

    // Body: rising, diving, rearing up.
    const fx = Math.cos(yaw), fz = Math.sin(yaw), up = this.rear * 1.75 * R, reach = 5.5 * R;
    let u = enter ? b.clock / 1.75 : this.riseT < 0.8 ? 0.25 + this.riseT * 1.1 : 1; const rising = u < 1, sink = diving ? this.diveT / 0.55 : 0;
    if (enter && this.i === 3) u = (Math.floor(u * 7) + ease((u * 7) % 1 * 2.2)) / 7;              // Mainspring climbs out in ratchet clicks
    for (let i = 0; i < SPINE_N; i++) {
      const j = o + i * 4, t = i / END, d = t * L, e = ease(1 - d / reach);
      let y = sp[j + 1]! + (enter ? (1 - s.presence) * R * 2.6 * (1 + t * 0.6) : 0);
      y += up * e; sp[j] = sp[j]! - fx * up * 0.3 * e * e; sp[j + 2] = sp[j + 2]! - fz * up * 0.3 * e * e;
      if (rising) {
        const q = clamp01(u * 1.75 - t * 0.85);
        y -= (1 - ease(q * 1.3)) * R * 3.4;
        if (enter && this.i === 4) y += Math.sin(q * Math.PI) * R * 2.3;                           // Galehusk leaps clear of the ground
        if (enter && this.i === 1) y += Math.sin(d * 0.42 - time * 7) * R * 0.55 * (1 - u);        // Vitrelle ripples up like water
        if (enter && this.i === 2) { const w = Math.sin(d * 0.6 - time * 6) * R * 0.5 * (1 - u); sp[j] = sp[j]! - fz * w; sp[j + 2] = sp[j + 2]! + fx * w; }
        if (enter && this.i === 5) y += (hash(i + Math.floor(time * 20)) - 0.5) * 0.3 * (1 - u);
      }
      if (diving) { const q = clamp01(sink * 1.9 - t); y -= ease(q) * R * 3.4 - Math.sin(q * Math.PI) * R * 0.5; }
      if (b.raging || warn) y += Math.sin(d * 0.9 + time * 26) * R * 0.018;
      if (this.i === 3) sp[j + 3] = sp[j + 3]! * (1 + 0.045 * Math.sin((d / R) * 0.62 * TAU));
      else if (this.i === 5) sp[j + 3] = sp[j + 3]! * (1 + 0.05 * Math.sin(d * 0.9) + 0.03 * Math.sin(d * 2.1));
      else if (this.i === 1) sp[j + 3] = sp[j + 3]! * (0.94 + 0.05 * Math.sin(d * 0.5 - time * 2));
      sp[j + 1] = y;
    }
    // Paint: calm to furious, plus an icy veil for Frost.
    this.paint(D, dk, look.calm, look.rage, r.modifier === 'frost' ? 0.3 : 0); D[dk + 19] = this.heat * 0.6; this.tone.copy(WHITE).lerp(RAGE_TINT[this.i]!, this.rage); if (r.modifier === 'frost') this.tone.lerp(ICE, 0.35);
    D[dk + 21] = Math.max(D[dk + 21]!, warn ? wp * 0.22 : dazed ? 0.12 + 0.1 * Math.sin(time * 8) : 0);

    // Head.
    const puffed = b.attack === 'gust' && warn ? 1 + 0.16 * wp : 1, size = R * 1.12 * info.scale * (dazed ? 0.92 : 1), tremble = warn ? Math.sin(time * 38) * 0.025 * wp : this.rage * Math.sin(time * 30) * 0.012;
    const roll = stun ? Math.sin(time * 3.2) * 0.28 : enter ? Math.sin(b.clock * 15) * 0.12 * (1 - clamp01(u)) : dazed ? Math.sin(time * 7) * 0.06 : Math.sin(time * 1.7) * 0.04;
    hf.at(sp[o]! + fx * R * 0.35, sp[o + 1]! + R * 0.2, sp[o + 2]! + fz * R * 0.35, yaw + tremble + (dazed ? Math.sin(time * 5) * 0.12 : 0)).turnZ(this.pitch + this.jaw * 0.1 - (diving ? 0.7 : 0)).turnX(roll);
    this.headSize = size; this.setHead(row, hf, size, puffed);
    this.snakes.headX[s.id] = hf.px; this.snakes.headY[s.id] = hf.py; this.snakes.headZ[s.id] = hf.pz;
    const a = wrap(Math.atan2(me.y - hf.pz, me.x - hf.px) - yaw);
    D[dk + 24] = stun ? 0 : Math.sin(a); D[dk + 25] = stun ? 0 : dazed ? 0.8 : Math.cos(a) * 0.4; D[dk + 26] = stun ? 0.05 : dazed ? -0.15 : D[dk + 26]! > 0.9 ? 1 : 0.1; D[dk + 27] = this.jaw;
    D[dk + 28] = dazed ? -1 : stun ? -0.6 : b.state === 'recover' ? -0.35 : 0.9 + this.rage * 0.2; D[dk + 30] = dazed ? 0 : stun ? 0.1 : 0.25; D[dk + 29] = stun ? 0.8 : D[dk + 29]!;
    this.brow = toward(this.brow, dazed ? -1 : stun ? -0.7 : b.state === 'recover' ? -0.4 : warn || atk ? 1 : 0.55 + this.rage * 0.4); this.brows(K, hf, size, info.eyes, this.brow, this.tone);
    if (id === 'briar') this.second(dk, K, r, b, time, wp, dt, me);
    this.addons(K, L, time, 1, warn ? wp : 0, b);
    if (!diving) { this.weakPoints(r, b, K, C, time, dt); this.moods(b, C, info.eyes, time, dt, wp); }
    if (warn || this.line > 0.04) this.outline(row, dk, dazed, time);
    if (r.modifier !== 'none') this.modifiers(r, b, C, info.eyes, row, dk, time, dt);
    this.emitters(b, K, look.dust, look.bits, info.mouth, info.vent, dt, enter, warn, atk);
  }

  private paint(D: Float32Array, k: number, calm: BossPaint, hot: BossPaint, ice: number): void {
    const keys = PAINT_KEYS; for (let i = 0; i < 4; i++) { c1.setHex(calm[keys[i]!]); c2.setHex(hot[keys[i]!]); c1.lerp(c2, this.rage); if (ice) c1.lerp(ICE, i < 3 ? ice : ice * 0.5); D[k + 4 + i * 4] = c1.r; D[k + 5 + i * 4] = c1.g; D[k + 6 + i * 4] = c1.b; }
  }

  /** Bramble: a second body row that only makes a neck, and a second instance of the head. */
  private second(dk: number, K: Kits, r: Viewable, b: BossBrain, time: number, wp: number, dt: number, me: Snake): void {
    const n = this.addRow(), D = this.data; if (n < 0) return;
    const R = this.R, sp = this.sp, o = n * SPINE_N * 4, k = n * DATA_N * 4, from = (4.6 * R) / this.L * END;
    this.skin(g, from, 0, 0);                                                                       // where the neck leaves the shared body
    const sway = Math.sin(time * 1.9 + 1) * 0.35, nod = Math.sin(time * 2.6), side = 3.05 + sway * 0.4, rear = 0.55 + (b.state === 'warn' ? wp * 0.5 : b.state === 'attack' ? 0.35 : 0) + nod * 0.07, sunk = Math.min(0, g.py - R * 0.82);
    const yaw = Math.atan2(g.az, g.ax), hx = g.px + (g.ax * 3.7 + g.cx * side) * R, hz = g.pz + (g.az * 3.7 + g.cz * side) * R, hy = Math.max(-4 * R, g.py + rear * R + sunk);
    // Bramble has its own opinion about where to look.
    const bored = Math.sin(time * 0.7) > 0.55 && b.state === 'roam', want = wrap(Math.atan2(me.y - hz, me.x - hx) - yaw), look = bored ? -1.1 : Math.max(-0.95, Math.min(0.95, want)) + 0.12 * Math.sin(time * 3.1);
    this.turned += (look - this.turned) * (1 - Math.exp(-dt * 7.5)); const hy2 = yaw + this.turned, c = Math.cos(hy2), s = Math.sin(hy2);
    const x1 = g.px + (g.ax * 1.0 + g.cx * 1.5) * R, y1 = g.py + 0.55 * R, z1 = g.pz + (g.az * 1.0 + g.cz * 1.5) * R, x2 = hx - c * 1.6 * R, y2 = hy + 0.25 * R, z2 = hz - s * 1.6 * R;
    for (let i = 0; i < SPINE_N; i++) {
      const t = i / END, q = 1 - t, a0 = q * q * q, a1 = 3 * q * q * t, a2 = 3 * q * t * t, a3 = t * t * t, j = o + i * 4;
      sp[j] = hx * a0 + x2 * a1 + x1 * a2 + g.px * a3; sp[j + 1] = hy * a0 + y2 * a1 + y1 * a2 + g.py * a3; sp[j + 2] = hz * a0 + z2 * a1 + z1 * a2 + g.pz * a3; sp[j + 3] = 0.66 + 0.1 * t;
    }
    D.copyWithin(k, dk, dk + DATA_N * 4); D[k] = n; D[k + 2] = 5.5; this.paint(D, k, BRAMBLE.calm, BRAMBLE.rage, r.modifier === 'frost' ? 0.3 : 0);
    const own = b.state === 'attack' ? 0.55 + 0.45 * Math.sin(time * 6.5 + 2.4) : b.state === 'warn' ? 0.5 * wp : Math.max(0, Math.sin(time * 5)) * (Math.sin(time * 0.9) > 0.4 ? 0.35 : 0.05);
    D[k + 24] = bored ? -0.8 : Math.sin(want - this.turned); D[k + 25] = 0.1; D[k + 26] = bored ? 0.5 : D[k + 26]!; D[k + 27] = own; D[k + 28] = b.state === 'dazed' ? -1 : D[k + 28]! * 0.3 - 0.1; D[k + 30] = 0.7;
    f.at(hx + c * R * 0.3, hy + R * 0.2, hz + s * R * 0.3, hy2).turnZ(0.1 * nod + own * 0.12 + (b.state === 'attack' ? 0.25 : 0)).turnX(0.12 + sway * 0.3);
    this.setHead(n, f, R * 0.96); this.brows(K, f, R * 0.96, HEADS.briar.eyes, b.state === 'dazed' ? -1 : -0.35 + 0.5 * Math.sin(time * 1.3), this.tone);
  }

  // ------------------------------------------------------------ add-ons along the body

  /** Places piece `i` of `n` between two fractions of the body. False where a weak point needs a clean saddle. */
  private along(i: number, n: number, from: number, to: number, room: number, b: BossBrain | null, m: number): boolean {
    const t = this.part = n > 1 ? i / (n - 1) : 0, d = this.at = (from + (to - from) * t) * this.L;
    if (b && m === 1 && room) for (const w of b.weak) if (Math.abs(w.d - d) < room) return false;
    return true;
  }
  /** `m` = 1 for the boss, smaller numbers of pieces for helpers. */
  private addons(K: Kits, L: number, time: number, m: number, warn: number, b: BossBrain | null): void {
    const R = this.R, spin = this.spin, per = END / L, glow = 0.7 + this.heat * 0.6;
    switch (this.i) {
      case 0:
        for (let i = 0, n = m < 1 ? 5 : 17; i < n; i++) if (this.along(i, n, 0.1, 0.93, R * 0.85, b, m)) { const d = this.at, t = this.part; const w = this.skin(f, d * per, 0), z = R * w * (0.82 + 0.35 * Math.sin(Math.min(1, t * 1.5) * Math.PI)); f.turnZ(0.18 - 0.35 * warn + 0.05 * Math.sin(time * 5 - i)); K.big.put(f, z, z, R * w, this.tone, 1); }
        if (m === 1) { for (const a of SIDE_125) for (let i = 0, n = 9; i < n; i++) if (this.along(i, n, 0.13, 0.82, 0, b, m)) { const d = this.at; const w = this.skin(f, d * per, a, 0.98) * R; K.small.put(f, w * 0.8, w * 0.8, w * 0.8, this.tone, 1); } this.skin(f, END, 0, 0); f.move(-R * 0.1, 0, 0); K.extra.put(f, R * 0.75, R * 0.75, R * 0.75, this.tone, 1); }
        break;
      case 1:
        for (let i = 0, n = m < 1 ? 5 : 20; i < n; i++) if (this.along(i, n, 0.09, 0.95, R * 0.75, b, m)) { const d = this.at, t = this.part; const w = this.skin(f, d * per, 0, 0.95), z = R * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI)) * (0.5 + 0.5 * w); f.turnZ(0.1 * Math.sin(time * 3 - i * 0.6) - 0.3 * warn); K.big.put(f, z, z, z, this.tone, 0.6 + 0.7 * this.heat * (0.6 + 0.4 * Math.sin(time * 3.2 - i * 0.8))); }
        if (m === 1) for (const [d, z] of FINS) for (const a of SIDE_135) { const w = this.skin(f, d * END, a, 0.85); f.turnZ(0.45 + 0.22 * Math.sin(time * 3.4 - d * 9) - 0.3 * warn); K.small.put(f, R * z * w, R * z * w, R * z * w, this.tone, glow); }
        break;
      case 2:
        for (let i = 0, n = m < 1 ? 4 : 14; i < n; i++) if (this.along(i, n, 0.17, 0.96, R * 0.8, b, m)) { const d = this.at; const w = this.skin(f, d * per, (i % 2 ? 0.35 : -0.35) * (i % 3 ? 1 : 0.2), 0.96), z = R * (0.55 + 0.45 * w); f.turnZ(0.08 * Math.sin(time * 2.4 + i) + 0.35 * warn); K.big.put(f, z, z, z, this.tone, 1); }
        if (m === 1) for (let i = 0, n = 13; i < n; i++) if (this.along(i, n, 0.2, 0.9, R * 0.8, b, m)) { const d = this.at; const w = this.skin(f, d * per, (i % 2 ? 0.95 : -0.95) - 0.25 * Math.sin(i * 2.1), 0.98), z = R * w * (0.5 + 0.09 * Math.sin(time * 2.2 + i * 1.3) + 0.12 * this.rage) * (i % 3 ? 1 : 1.25); f.turnY(i * 1.1); K.small.put(f, z, z, z, BLOOMS[i % 3]!, 1); }
        break;
      case 3:
        for (let i = 0, n = m < 1 ? 3 : 9; i < n; i++) if (this.along(i, n, 0.14, 0.8, R * 0.95, b, m)) { const d = this.at; const w = this.skin(f, d * per, 0, 0.93) * R; f.turnZ((i % 2 ? 1 : -1) * spin * 2.2 + i); K.big.put(f, w * (i % 2 ? 0.8 : 1), w * (i % 2 ? 0.8 : 1), w, this.tone, 1); }
        if (m === 1) {
          for (const a of SIDE_120) for (let i = 0, n = 6; i < n; i++) if (this.along(i, n, 0.2, 0.74, 0, b, m)) { const d = this.at; const w = this.skin(f, d * per, a, 1) * R; f.turnY((i % 2 ? 1 : -1) * spin * 1.7); K.small.put(f, w * 0.8, w, w * 0.8, this.tone, 1); }
          const w = this.skin(f, 0.9 * END, 0, 0.8); f.turnY(spin * (this.boss?.exposed ? 0.4 : 2.4)); K.extra.put(f, R * (0.75 + w * 0.2), R * (0.75 + w * 0.2), R * (0.75 + w * 0.2), this.tone, 1);
        }
        break;
      case 4:
        for (const a of m < 1 ? SOLO : SIDE_125) for (let i = 0, n = m < 1 ? 5 : 11; i < n; i++) if (this.along(i, n, 0.08, 0.95, 0, b, m)) { const d = this.at, t = this.part; const w = this.skin(f, d * per, a + Math.sin(i * 2.3) * 0.15, 0.9), z = R * (t < 0.25 ? 0.78 : 0.42 + 0.3 * w) * (1 + 0.07 * Math.sin(time * 2.6 + i * 1.9 + a)); f.turnY(i * 1.7); K.big.put(f, z, z, z, this.stormy(), 1); }
        if (m === 1) { for (const [d, z] of WINGS) for (const a of BOTH) { this.skin(f, d * END, a * 0.85, 0.85); f.turnX(a * (0.35 + 0.4 * Math.sin(time * (4 + this.rage * 2) - d * 5))); f.turnZ(0.4); K.small.put(f, R * z, R * z, R * z, this.tone, 1); }
          for (let i = 0; i < 5; i++) { const q = (time * 0.35 + i * 0.2) % 1, on = Math.sin(q * 20 + i) > 0.1 - this.heat * 0.4; if (!on) continue; this.skin(f, (0.1 + 0.8 * q) * END, (i % 2 ? 0.6 : -0.6), 1); f.turnZ(-0.9); K.extra.put(f, R * 0.5, R * 0.5, R * 0.5, this.tone, 1); } }
        break;
      default:
        for (let i = 0, n = m < 1 ? 4 : 15; i < n; i++) if (this.along(i, n, 0.12, 0.95, R * 0.95, b, m)) { const d = this.at, t = this.part; const w = this.skin(f, d * per, (i % 2 ? 0.28 : -0.28), 0.9) * R, z = w * (0.8 + 0.35 * Math.sin(Math.min(1, t * 1.4) * Math.PI)); f.turnY(i * 1.9); K.big.put(f, z, z * (0.9 + 0.25 * hash(i)), z, this.tone, glow); }
        if (m === 1) for (const [d, a] of VENTS) { const w = this.skin(f, d * END, a, 0.88) * R; K.small.put(f, w * 0.62, w * 0.72, w * 0.62, this.tone, glow); }
    }
  }
  private stormy(): THREE.Color { return c1.copy(this.tone).lerp(STORM, clamp01((this.heat - 0.5) * 0.35)); }

  private minion(m: Snake, K: Kits, time: number): void {
    const row = this.rowOf(m.id); if (row < 0) return;
    const R = this.R, L = this.L, i = this.i, idx = BOSS_SKINS.indexOf(m.skin);
    this.sp = this.spine; this.o = row * SPINE_N * 4; this.R = m.radius; this.L = m.length; if (idx >= 0) this.i = idx;
    if (idx === i) this.addons(K, m.length, time + m.id, 0.5, 0, null);
    this.data[row * DATA_N * 4 + 19] = this.heat * 0.6; this.R = R; this.L = L; this.i = i;
  }

  // ------------------------------------------------------------ weak points

  private weakPoints(r: Viewable, b: BossBrain, K: Kits, C: Common, time: number, dt: number): void {
    const R = this.R, dazed = b.state === 'dazed', show = b.state !== 'enter' || b.clock > 1.6;
    this.exposedT = b.exposed ? this.exposedT + dt : 0;
    if (!show) return;
    for (let i = 0; i < b.weak.length; i++) {
      const w = b.weak[i]!, open = w.open && r.phase === 'boss';
      if (open) this.openT[i] = this.openT[i]! < 0 ? 0 : this.openT[i]! + dt; else if (this.openT[i]! >= 0) { this.openT[i] = -1; this.shut[i] = 1; }
      this.shut[i] = Math.max(0, this.shut[i]! - dt * 5);
      const thick = this.skin(f, (w.d / this.L) * END, 0, 0.92), t = this.openT[i]!, grow = open ? 0.3 + 0.7 * spring(t * 2.2) : 0.3 + 0.7 * this.shut[i]!, size = R * (0.5 + 0.18 * thick) * grow, beat = open ? 1 + 0.08 * Math.sin(time * 7.5 + i) : 1;
      f.move(0, size * 0.3, 0);
      if (w.armor) {
        g.copy(f).turnY(i + 0.5); if (open) g.turnX(Math.sin(time * 22) * 0.05 * beat); const z = Math.max(size, R * 0.42) * (open ? 1.06 : 1); C.cap.put(g, z, z, z, WHITE, open ? 1.1 + 0.5 * Math.sin(time * 7) : 0.12);
      } else { g.copy(f).turnY(time * (open ? 1.2 : 0)); K.orb.put(g, size * beat, size * beat, size * beat, WHITE, open ? 1.05 + 0.3 * Math.sin(time * 7.5) : 0.1); }
      if (!open) continue;
      const pop = Math.min(1, t * 4), hot = w.armor ? CREAM : GOLD;
      f.at(f.px, f.py, f.pz); g.copy(f);
      C.halo.put(g, size * 1.75 * beat, size * 1.75 * beat, size * 1.75 * beat, hot, 0.2 * pop);
      const q = (time * 0.9 + i * 0.33) % 1, z = size * (1.35 + 1.0 * q); C.ring.put(g, z, z, z, hot, (1 - q) * 0.95 * pop);
      if (dazed) continue;
      // The arrow leans toward the camera, so it is never foreshortened.
      const bob = Math.abs(Math.sin(time * 4.2 + i)) * 0.55; g.at(f.px, f.py + size * 1.05, f.pz).turnX(-CAMERA_TILT).move(0, 1.35 + bob, 0); C.arrow.put(g, 0.92 * pop, 0.92 * pop, 0.92, w.armor ? CREAM : GOLD, 1);
    }
  }

  // ------------------------------------------------------------ faces and moods

  private eye(fr: Frame, e: readonly [number, number, number, number], out: number): number {
    const z = this.headSize; fr.copy(hf).move(e[0] * z, e[1] * z, e[2] * z);
    // Same direction the eye shader looks: forward, up, a little outward.
    const s = Math.sign(e[2]), x = fr.ax * 0.62 + fr.bx * 0.62 + fr.cx * 0.22 * s, y = fr.ay * 0.62 + fr.by * 0.62 + fr.cy * 0.22 * s, w = fr.az * 0.62 + fr.bz * 0.62 + fr.cz * 0.22 * s, l = Math.sqrt(x * x + y * y + w * w);
    fr.bx = x / l; fr.by = y / l; fr.bz = w / l; const d = fr.ax * fr.bx + fr.ay * fr.by + fr.az * fr.bz; fr.ax -= fr.bx * d; fr.ay -= fr.by * d; fr.az -= fr.bz * d; const m = Math.sqrt(fr.ax * fr.ax + fr.ay * fr.ay + fr.az * fr.az) || 1; fr.ax /= m; fr.ay /= m; fr.az /= m;
    fr.cx = fr.ay * fr.bz - fr.az * fr.by; fr.cy = fr.az * fr.bx - fr.ax * fr.bz; fr.cz = fr.ax * fr.by - fr.ay * fr.bx;
    const r = e[3] * z; fr.move(0, r * out, 0); return r;
  }
  private moods(b: BossBrain, C: Common, eyes: readonly (readonly [number, number, number, number])[], time: number, _dt: number, _wp: number): void {
    const R = this.R;
    if (b.state === 'stun') {
      for (let i = 0; i < 2; i++) { const e = this.eye(f, eyes[i]!, 0); f.turnY(time * (i ? -5 : 5)); C.spiral.put(f, e, e, e, WHITE, 0.25); }
      for (let i = 0; i < 5; i++) { const a = time * 2.6 + (i / 5) * TAU; f.at(hf.px + Math.cos(a) * R * 1.9, hf.py + R * (1.55 + 0.2 * Math.sin(time * 5 + i * 2)), hf.pz + Math.sin(a) * R * 1.5).turnX(-CAMERA_TILT).turnZ(Math.sin(time * 3 + i) * 0.5); C.star.put(f, R * 0.7, R * 0.7, R * 0.7, WHITE, 1); }
    }
    if (b.state === 'dazed') {
      for (let i = 0; i < 6; i++) {                                                                  // sweat leaves the brow in arcs
        const q = (time * 1.1 + i / 6) % 1, s = i % 2 ? 1 : -1, e = 1 - q; f.copy(hf).move(R * (0.2 - 0.5 * hash(i)), R * 1.0, R * 0.7 * s);
        f.at(f.px + (hf.cx * s * 2.6 - hf.ax * 1.2) * R * q * (0.6 + 0.5 * hash(i + 3)), f.py + R * (2.4 * q - 3.4 * q * q), f.pz + (hf.cz * s * 2.6 - hf.az * 1.2) * R * q * (0.6 + 0.5 * hash(i + 3))).turnX(-CAMERA_TILT).turnZ(-s * (0.9 - q * 1.6));
        const z = R * 0.62 * Math.min(1, q * 6) * (0.35 + 0.65 * e); C.drop.put(f, z, z, z, SWEAT, 1);
      }
      const bob = Math.abs(Math.sin(time * 4.6)) * 0.9; f.at(hf.px, hf.py + R * 1.5, hf.pz).turnX(-CAMERA_TILT).move(0, R * 1.35 + bob, 0); C.arrow.put(f, R * 0.74, R * 0.74, R * 0.74, GOLD, 1.2);
      const q = (time * 0.8) % 1; f.at(hf.px, 0.25, hf.pz); C.ring.put(f, R * (1.6 + 2.6 * q), R, R * (1.6 + 2.6 * q), GOLD, 1 - q);
    }
  }
  private outline(row: number, dk: number, ready: boolean, time: number): void {
    const k = this.line, w = this.R * (ready ? 0.2 + 0.07 * Math.sin(time * 7) : 0.13 + 0.03 * Math.sin(time * 9)) * k;
    this.outRow.array[0] = row; this.outRow.needsUpdate = true;
    (this.matB.uniforms.uC!.value as THREE.Color).copy(ready ? GOLD : HOT); (this.matH.uniforms.uC!.value as THREE.Color).copy(ready ? GOLD : HOT);
    this.matB.uniforms.uW!.value = w; this.matH.uniforms.uW!.value = w / this.headSize; this.matH.uniforms.uJaw!.value = this.data[dk + 27]!;
    if (this.outHead.userData.boss !== this.i) { this.outHead.geometry = headGeometry(100 + this.i); this.outHead.userData.boss = this.i; }
    const z = this.headSize; this.outHead.matrix.set(hf.ax * z, hf.bx * z, hf.cx * z, hf.px, hf.ay * z, hf.by * z, hf.cy * z, hf.py, hf.az * z, hf.bz * z, hf.cz * z, hf.pz, 0, 0, 0, 1); this.outHead.matrixWorldNeedsUpdate = true;
    this.outBody.visible = this.outHead.visible = true;
  }

  // ------------------------------------------------------------ modifiers

  private modifiers(r: Viewable, b: BossBrain, C: Common, eyes: readonly (readonly [number, number, number, number])[], row: number, dk: number, time: number, dt: number): void {
    const R = this.R, L = this.L, per = END / L;
    switch (r.modifier) {
      case 'thorned':
        for (let i = 0; i < 15; i++) for (const a of SIDES) { const w = this.skin(f, (0.1 + 0.058 * i) * END, a, 0.92); f.turnZ(0.3); const z = R * w * (0.72 + 0.08 * Math.sin(time * 4 + i)); C.spike.put(f, z, z, z, WHITE, 1); }
        break;
      case 'frost':
        for (let i = 0; i < 12; i++) { const w = this.skin(f, (0.08 + 0.075 * i) * END, (i % 2 ? 0.7 : -0.8) + Math.sin(i * 3) * 0.2, 0.95); f.turnY(i * 2); const z = R * w * 0.62; C.ice.put(f, z, z, z, WHITE, 1); }
        for (let n = this.every(4, 16, dt); n > 0; n--) { f.copy(hf).move(this.headSize * 1.7, 0, 0); spot.x = f.px; spot.y = Math.max(0.6, f.py); spot.z = f.pz; spot.n = 1; spot.color = 0xe4f7ff; spot.color2 = 0xffffff; spot.dirX = hf.ax; spot.dirZ = hf.az; spot.cone = 0.7; spot.speed = 7; spot.up = 0.2; spot.size = Math.random() < 0.4 ? 0.4 : 1.2; spot.life = 0.9; spot.shape = spot.size < 0.6 ? Shape.flake : Shape.puff; spot.grow = 1; spot.drag = 2; spot.gravity = 0; spot.spread = 0.3; this.fx.burst(spot); }
        for (let n = this.every(5, 10, dt); n > 0; n--) { this.skin(f, (0.5 + 0.5 * Math.random()) * END, 0, 0); this.puff(f.px, 0.5, f.pz, 0xe4f7ff, 1.0, 1.1, 0.5); }
        break;
      case 'swift':
        for (let i = 0; i < 16; i++) { const q = (time * 1.5 + hash(i)) % 1; this.skin(f, (q * 0.95) * END, (i % 2 ? 1 : -1) * (0.7 + 0.6 * hash(i + 9)), 1.22); const z = R * (1.1 + hash(i + 5)); C.streak.put(f, z, R * 0.9, R * 0.9, CREAM, Math.sin(q * Math.PI) * 0.8); }
        break;
      case 'magnetic': {
        // Rings that close in on the head say "toward here" without a word.
        for (let i = 0; i < 4; i++) { const q = (time * 0.55 + i / 4) % 1, z = 3.4 * R + (1 - q) * 6.2 * R; for (let j = 0; j < 4; j++) { f.at(hf.px, 0.5 + 0.25 * R, hf.pz, j * (TAU / 4) + time * 0.25 + i * 0.4); C.arc.put(f, z, R * 2.6, z, (i + j) % 2 ? RED : BLUE, Math.sin(q * Math.PI) * 0.9); } }
        break;
      }
      case 'eclipse':
        for (let i = 0; i < 2; i++) { const e = this.eye(f, eyes[i]!, 0.2); C.halo.put(f, e * 1.5, e * 1.5, e * 1.5, GOLD, 0.24 + 0.07 * Math.sin(time * 3)); C.halo.put(f, e * 2.4, e * 2.4, e * 2.4, GOLD, 0.13); }
        break;
      case 'mirrored': {
        const on = b.state === 'warn' || b.state === 'attack' ? 1 : 0; this.twin += (on - this.twin) * (1 - Math.exp(-dt * 5)); if (this.twin < 0.03) break;
        const n = this.addRow(); if (n < 0) break;
        const D = this.data, k = n * DATA_N * 4, sp = this.sp, o = n * SPINE_N * 4; D.copyWithin(k, dk, dk + DATA_N * 4); D[k] = n; D[k + 3] = 220 + this.i; D[k + 19] = this.twin * 0.63; D[k + 22] = 0.8;
        for (let i = 0; i < SPINE_N; i++) { const a = this.o + i * 4, j = o + i * 4; sp[j] = -sp[a]!; sp[j + 1] = sp[a + 1]!; sp[j + 2] = sp[a + 2]!; sp[j + 3] = sp[a + 3]!; }
        f.at(-hf.px, hf.py, hf.pz, Math.PI - Math.atan2(hf.az, hf.ax)).turnZ(this.pitch); this.setHead(n, f, this.headSize * Math.min(1, this.twin * 1.2)); break;
      }
      default: break;
    }
    void row; void per;
  }
  private iceRims(r: Viewable, C: Common, time: number): void {
    for (const z of r.zones) if (z.kind === 'ice' && z.life > 0) for (let i = 0; i < 5; i++) { const a = i * 1.257 + z.x, q = Math.min(1, z.life / 1.2, (8 - z.life) * 3 + 0.1); f.at(z.x + Math.cos(a) * z.r * 0.86, 0, z.y + Math.sin(a) * z.r * 0.86, a); C.ice.put(f, q * 1.1, q * (0.8 + 0.6 * hash(i + z.y)), q * 1.1, WHITE, 1 + 0.3 * Math.sin(time * 2 + i)); }
  }

  // ------------------------------------------------------------ dust, steam, debris

  /** Eyebrows: `m` 1 = furious (low at the nose), -1 = worried (high at the nose). */
  private brows(K: Kits, fr: Frame, size: number, eyes: readonly (readonly [number, number, number, number])[], m: number, tint: THREE.Color): void {
    for (let i = 0; i < 2; i++) {
      const e = eyes[i]!, s = Math.sign(e[2]), r = e[3] * size, high = this.i === 3 ? 1.3 : this.i === 2 ? 1.16 : 1.02; if (this.i === 3 || this.i === 5) m *= 0.55;
      g.copy(fr).move(e[0] * size - r * (this.i === 2 || this.i === 5 ? 0.3 : 0.05), e[1] * size + r * (high + (m < 0 ? 0.14 : 0)), e[2] * size); if (s < 0) g.turnY(Math.PI); g.turnY(-s * (0.1 + 0.5 * m)).turnX(-0.12 - 0.42 * m); K.brow.put(g, r, r, r, tint, 1);
    }
  }
  private emitters(b: BossBrain, K: Kits, dust: number, _bits: number, mouth: readonly number[], vent: readonly number[], dt: number, enter: boolean, warn: boolean, atk: boolean): void {
    const R = this.R, z = this.headSize;
    if (enter && b.clock < 2.1) {
      // Clods, shards, cogs or cinders fly out of the hole; the biggest stay around it until the boss has left.
      const n = 34, T = b.clock, spread = this.i === 4 ? 1.5 : 1;
      for (let i = 0; i < n; i++) {
        const t = T - hash(i) * 0.8; if (t < 0) continue; const a = hash(i + 50) * TAU, v = (3 + 7 * hash(i + 90)) * spread, vy = 11 + 9 * hash(i + 130), y = vy * t - 15 * t * t, land = vy / 15, run = Math.min(t, land), q = clamp01(2.6 - t * 1.25) * Math.min(1, t * 8);
        f.at(this.start.x + Math.cos(a) * (R * 1.2 + v * run), Math.max(0.2, y), this.start.y + Math.sin(a) * (R * 1.2 + v * run), a).turnX(i + run * 6).turnZ(run * (3 + 4 * hash(i))); const s = R * (0.3 + 0.55 * hash(i + 200)) * q; K.bits.put(f, s, s, s, WHITE, 1);
      }
      for (let k = this.every(0, 34, dt); k > 0; k--) { const a = Math.random() * TAU; this.puff(this.start.x + Math.cos(a) * R * 1.6, 0.4, this.start.y + Math.sin(a) * R * 1.6, dust, 1.5, 0.9, 3, Shape.puff, 4); }
      for (let k = this.every(1, 26, dt); k > 0; k--) this.puff(this.start.x, 0.6, this.start.y, SPARK[this.i]![0]!, 0.42, 0.9, 14, SPARK[this.i]![1]!, 7, 20);
    }
    if (this.diveT < 0.6 || this.riseT < 0.35) for (let k = this.every(0, 40, dt); k > 0; k--) this.puff(hf.px, 0.4, hf.pz, dust, 1.6, 0.8, 3, Shape.puff, 5);
    if (warn) for (let k = this.every(2, 34, dt); k > 0; k--) { f.copy(hf).move(mouth[0]! * z, mouth[1]! * z, 0); this.suck(f.px, f.py, f.pz, SPARK[this.i]![0]!, SPARK[this.i]![1]!, 3.4 * R); }
    if (atk && b.attack === 'charge') for (let k = this.every(2, 70, dt); k > 0; k--) { const s = Math.random() < 0.5 ? 1 : -1; f.copy(hf).move(-R * 0.4, 0, s * R * 1.5); this.puff(f.px, 0.5, f.pz, dust, 1.7, 0.7, 2.2, Shape.puff, 3); }
    const steam = this.rage > 0.4 && b.state !== 'dazed' ? 9 : this.i === 5 ? 3.5 : this.i === 3 ? 2 : 0;
    for (let k = this.every(3, steam, dt); k > 0; k--) { const s = Math.random() < 0.5 ? 1 : -1; f.copy(hf).move(vent[0]! * z, vent[1]! * z, vent[2]! * z * (this.i === 3 ? 1 : s)); this.puff(f.px, Math.max(0.4, f.py), f.pz, this.i === 5 ? 0x6d5f60 : this.rage > 0.4 ? 0xfff1e6 : 0xf3ede2, 0.8, 0.9, 3.4); }
    if (this.i === 5) for (let k = this.every(6, 5 + this.heat * 7, dt); k > 0; k--) { const v = VENTS[Math.floor(Math.random() * VENTS.length)]!; this.skin(f, v[0] * END, v[1], 1.3); if (f.py > 0) this.puff(f.px, f.py, f.pz, Math.random() < 0.5 ? 0x5a4c4e : 0xff9d3d, Math.random() < 0.5 ? 1.0 : 0.3, 1.0, 3, Math.random() < 0.6 ? Shape.puff : Shape.dot); }
    if (this.i === 4 && this.heat > 0.55) for (let k = this.every(6, 12, dt); k > 0; k--) { f.copy(hf).move(-0.55 * z, 2.6 * z, (Math.random() < 0.5 ? 1 : -1) * 2.5 * z); this.puff(f.px, f.py, f.pz, 0xffe45c, 0.55, 0.3, 1, Shape.spark, 5); }
  }
  /** Devoured: the armor, cogs and flowers fly apart while the winner swallows. */
  private burst(K: Kits, dt: number): void {
    this.goneT = this.goneT < 0 ? 0 : this.goneT + dt; const t = this.goneT; if (t > 1.7) return;
    this.sp = this.saved; this.o = 0; this.R = this.savedR; this.L = this.savedL; const q = clamp01(1.7 - t) * Math.min(1, 1.7 - t + 0.2);
    for (let i = 0; i < 26; i++) {
      this.skin(f, (0.04 + 0.036 * i) * END, 0, 0.8); const a = hash(i) * TAU, v = 5 + 8 * hash(i + 7), vy = 12 + 8 * hash(i + 11);
      f.px += Math.cos(a) * v * t; f.pz += Math.sin(a) * v * t; f.py = Math.max(0.3, f.py + vy * t - 14 * t * t); f.turnX(t * 5 + i).turnZ(t * 6); const z = this.R * 0.8 * q;
      const P = i % 3 === 0 ? K.big : i % 3 === 1 ? K.small : K.bits; P.put(f, z, z, z, WHITE, 1);
    }
  }
}
const BOSS_SKINS: readonly string[] = BOSS_IDS.map((id) => 'boss-' + id);
const PAINT_KEYS = ['a', 'b', 'c', 'glow'] as const, SIDES = [1.45, -1.45] as const, SIDE_125 = [1.25, -1.25] as const, SIDE_135 = [1.35, -1.35] as const, SIDE_120 = [1.2, -1.2] as const, BOTH = [1, -1] as const, SOLO = [0.9] as const;
const FINS: readonly (readonly [number, number])[] = [[0.12, 1.25], [0.4, 0.85], [0.68, 0.8], [0.97, 2.4]], WINGS: readonly (readonly [number, number])[] = [[0.17, 1.15], [0.47, 0.8]], VENTS: readonly (readonly [number, number])[] = [[0.2, 0.75], [0.41, -0.8], [0.66, 0.7], [0.88, -0.6]];
const BLOOMS = [new THREE.Color(0xff6f91), new THREE.Color(0xffd45c), new THREE.Color(0xfff1e0)], STORM = new THREE.Color(0x5d6a8a);
/** What flies around each boss: color and particle shape. */
const SPARK: readonly (readonly [number, number])[] = [[0xf0cf92, Shape.dot], [0xbdf6f6, Shape.shard], [0x8fd05f, Shape.leaf], [0xffcf6b, Shape.star], [0xffe45c, Shape.spark], [0xff8a2e, Shape.dot]];
export { HOT as BOSS_HOT, GOLD as BOSS_GOLD, RED as BOSS_RED, BLUE as BOSS_BLUE };
