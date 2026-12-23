/**
 * Paint and building blocks for bosses: skins and body patterns for the shared snake shader (pattern ids 200 and up),
 * and the instanced pieces (`Kit` -> geometry, `Pieces` -> instances) that boss-view.ts and hazards.ts put on top.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SkinDef } from '@snake/content';
import { registerSkin } from './skins.ts';

export const BOSS_IDS = ['dunehorn', 'vitrelle', 'briar', 'mainspring', 'galehusk', 'cindermaw'] as const;
export type BossId = (typeof BOSS_IDS)[number];

// ---------------------------------------------------------------- body patterns

/**
 * Bosses paint straight into skinColor(): a, b, c and glow come from the palette, vE.w is "heat" (0.24 calm .. 1 furious).
 * Ids 220 and up are the see-through twins of the Mirrored modifier.
 */
export const BOSS_PATTERN_GLSL = /* glsl */ `
float bAA(float d) { float w = fwidth(d) * 0.75 + 1e-4; return smoothstep(-w, w, d); }
float bH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 bossColor(int id, vec2 p, float t) {
  bool ghost = id >= 220; if (ghost) id -= 20;
  float u = p.x, v = p.y, av = abs(v), heat = vE.w * 1.6667;
  vec3 a = vB.rgb, b = vC.rgb, c = vD.rgb, g = vE.rgb, col = a;
  skinEmit = vec3(0.0); skinRough = vC.w; skinMetal = vD.w;
  if (id == 200) {                                              // sand plates with a carved saddle
    vec2 q = vec2(u * 1.3, v * 4.0); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = fract(q); float d = length(vec2(f.x, (f.y - 0.5) * 1.15));
    col = mix(a, a * 0.74, bAA(d - 0.86)); col = mix(col, a * 1.18, bAA(0.34 - abs(d - 0.45)) * 0.35);
    float k = abs(fract(u * 0.21) - 0.5) * 2.0 + av * 1.9;
    float inner = bAA(0.74 - k), rim = bAA(0.92 - k) - inner;
    col = mix(col, b, inner); col = mix(col, c, rim); col = mix(col, g, inner * bAA(0.3 - k) * 0.9);
    skinEmit = g * inner * bAA(0.3 - k) * (heat - 0.4) * 0.9;
    col = mix(col, c, smoothstep(0.6, 0.68, av)); col *= 1.0 - 0.22 * bAA(av - 0.66) * bAA(0.12 - fract(u * 1.3));
  } else if (id == 201) {                                       // cut glass around a glowing cord
    vec3 fx = dFdx(vViewPosition), fy = dFdy(vViewPosition); vec3 n = cross(fx, fy); float nv = abs(dot(n / max(length(n), 1e-9), normalize(vViewPosition)));
    float edge = pow(1.0 - nv, 1.6), cut = bH(floor(vec2(u * 1.05, v * 6.0 + 0.5)) + 3.0);
    col = mix(a, b, (1.0 - smoothstep(0.35, 0.95, nv))); col = mix(col, c, clamp(edge * 1.1, 0.0, 0.85));
    col += (cut - 0.5) * 0.16 * b;
    float cord = smoothstep(0.72, 0.99, nv), beat = 0.55 + 0.45 * sin(u * 1.25 + t * 3.2), ribs = smoothstep(0.32, 0.5, abs(fract(u * 0.7) - 0.5));
    skinEmit = g * cord * (0.25 + 0.75 * ribs) * beat * (0.45 + heat * 0.45) + mix(b, c, edge) * edge * 0.42;
    skinRough = 0.05 + 0.12 * cut;
  } else if (id == 202) {                                       // two stems twisted into one
    float w = fract(u * 0.42 + v), rope = abs(w - 0.5) * 2.0;
    col = mix(a * 0.5, a, smoothstep(0.02, 0.4, rope)); col = mix(col, a * vec3(1.35, 1.25, 0.8), smoothstep(0.6, 1.0, rope) * 0.6);
    col *= 0.94 + 0.06 * sin((u * 0.42 + v) * 50.0);
    vec2 q = vec2(u * 0.84, v * 3.0); float s = length(fract(q) - 0.5 - (vec2(bH(floor(q)), bH(floor(q) + 9.0)) - 0.5) * 0.4);
    col = mix(col, c, bAA(0.12 - s) * step(0.45, bH(floor(q) + 4.0)));
    skinEmit = g * bAA(0.12 - s) * step(0.45, bH(floor(q) + 4.0)) * (heat - 0.3);
    skinRough = 0.5;
  } else if (id == 203) {                                       // barrel segments, rivets, little furnace windows
    float x = u * 0.62, s = fract(x), n = floor(x); float gap = bAA(0.085 - s);
    col = mix(a, b, step(0.5, fract(n * 0.5))); col *= 0.9 + 0.1 * sin(v * 90.0) * 0.4;
    float trim = bAA(0.05 - abs(s - 0.17)) + bAA(0.05 - abs(s - 0.92)); col = mix(col, c, clamp(trim, 0.0, 1.0));
    vec2 r = vec2((s - 0.545) / 0.62, (fract(v * 5.0) - 0.5) * 6.2832 / 10.0 * 1.0);
    float riv = bAA(0.075 - length(vec2(abs(r.x) - 0.42, r.y))); col = mix(col, vec3(1.0, 0.9, 0.66), riv);
    float win = step(0.6, fract(n * 0.3334 + 0.1)) * bAA(0.16 - length(vec2(r.x, (av - 0.3) * 3.14)));
    col = mix(col, g * 0.4, win); skinEmit = g * win * (0.7 + 0.3 * sin(t * 3.0 + n)) * (0.55 + heat * 0.4);
    skinMetal = 0.78; skinRough = 0.3 + 0.1 * bH(vec2(n, 2.0)); col = mix(col, vec3(0.09, 0.07, 0.07), gap); skinMetal *= 1.0 - gap; skinRough = mix(skinRough, 0.8, gap);
    skinEmit += g * gap * max(heat - 0.6, 0.0) * 0.7;
  } else if (id == 204) {                                       // weather front: slate back, cloud flanks, a wandering spark
    float puff = 0.5 + 0.11 * abs(sin(u * 1.5)) + 0.05 * abs(sin(u * 3.3 + 1.0));
    col = mix(a, a * 0.72, (1.0 - smoothstep(0.0, 0.3, av))); vec2 q = vec2(u * 0.55 + sin(v * 9.0) * 0.12, v * 7.0);
    col = mix(col, mix(a, c, 0.35), bAA(0.1 - abs(fract(q.y) - 0.5)) * step(0.45, bH(vec2(floor(q.y), floor(q.x)))) * bAA(0.42 - abs(fract(q.x) - 0.5)));
    col = mix(col, b, bAA(av - puff + 0.07)); col = mix(col, c, bAA(av - puff));
    float zig = (abs(fract(u * 0.55) - 0.5) * 4.0 - 1.0) * 0.085, line = bAA(0.03 - abs(v - zig)), run = 0.35 + 0.65 * smoothstep(0.1, 1.0, sin(u * 0.7 + t * 3.0));
    col = mix(col, g * 0.5, line); skinEmit = g * line * run * (0.5 + heat * 0.5); skinRough = 0.42;
  } else {                                                      // basalt crust over fire
    vec2 q = vec2(u * 0.95, v * 4.0 + 4.0), i = floor(q), f = fract(q); float d1 = 9.0, d2 = 9.0; vec2 who = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y)), h = i + o; h.y = mod(h.y, 8.0);
      vec2 e = o + 0.18 + 0.64 * vec2(bH(h), bH(h + 17.0)) - f; float d = dot(e, e);
      if (d < d1) { d2 = d1; d1 = d; who = h; } else if (d < d2) d2 = d;
    }
    float w = sqrt(d2) - sqrt(d1) + smoothstep(0.1, 0.25, fwidth(p.y) * 4.0), crack = 0.055 + 0.075 * heat, pulse = 0.72 + 0.28 * sin(u * 0.9 + t * 2.4);
    col = mix(a, b, bH(who + 5.0)); col *= 0.7 + 0.45 * smoothstep(crack, crack + 0.28, w);
    float hot = bAA(crack - w), core = (1.0 - smoothstep(0.0, crack, w));
    col = mix(col, g * 0.3, hot); skinEmit = mix(g, c, core * 0.55) * hot * pulse * (0.62 + 0.32 * heat) + g * 0.1 * heat * (1.0 - smoothstep(crack, crack + 0.2, w));
    skinRough = mix(0.72, 0.4, hot);
  }
  if (ghost) {
    if (mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0) < 0.5 || fract(u * 0.5 - t * 0.8) > heat) discard;
    col = mix(vec3(dot(col, vec3(0.3, 0.5, 0.2))), vec3(0.62, 0.86, 1.0), 0.65); skinEmit = vec3(0.16, 0.27, 0.36); skinMetal = 0.0; skinRough = 0.3;
  }
  return col;
}
`;

export interface BossPaint { a: number; b: number; c: number; glow: number }
export interface BossLook {
  calm: BossPaint; rage: BossPaint; rough: number; metal: number; sheen: number;
  /** dust, sparks and debris of this boss */
  dust: number; bits: number;
}
export const BOSS_LOOKS: Record<BossId, BossLook> = {
  dunehorn: { calm: { a: 0xd98a35, b: 0x8a3a22, c: 0xffe3ac, glow: 0xffb52e }, rage: { a: 0xe8662a, b: 0x7a1f1c, c: 0xffd08a, glow: 0xff5a1f }, rough: 0.5, metal: 0, sheen: 0.3, dust: 0xe8c78e, bits: 0xb9793f },
  vitrelle: { calm: { a: 0x0c5f78, b: 0x3fc4d2, c: 0xf0ffff, glow: 0xffd68a }, rage: { a: 0x7a1c48, b: 0xf0629a, c: 0xfff0e6, glow: 0xff7a3d }, rough: 0.08, metal: 0, sheen: 1.5, dust: 0xe8fbff, bits: 0x9fe6ee },
  briar: { calm: { a: 0x3f8f3c, b: 0xff6f91, c: 0xffe9a3, glow: 0xffd45c }, rage: { a: 0x7a7a1e, b: 0xd7263d, c: 0xffb04a, glow: 0xff7a2e }, rough: 0.45, metal: 0, sheen: 0.35, dust: 0xc9d99a, bits: 0x4f9a45 },
  mainspring: { calm: { a: 0xe2ab3c, b: 0xb8602f, c: 0x2f7f7c, glow: 0xffcf6b }, rage: { a: 0xe8893a, b: 0xa1301f, c: 0x5b2a2a, glow: 0xff5a24 }, rough: 0.3, metal: 0.75, sheen: 0.25, dust: 0xe9dcc4, bits: 0xd49a3a },
  galehusk: { calm: { a: 0x42618c, b: 0xa9c0da, c: 0xf6f8ff, glow: 0xffe45c }, rage: { a: 0x3a2f55, b: 0x8a7fa8, c: 0xe6dcf5, glow: 0xff9a3d }, rough: 0.42, metal: 0, sheen: 0.5, dust: 0xe9f1fb, bits: 0xf2f6ff },
  cindermaw: { calm: { a: 0x4a3f45, b: 0x2f282e, c: 0xffc93d, glow: 0xff5208 }, rage: { a: 0x5c2f2a, b: 0x33191a, c: 0xffb82e, glow: 0xff3000 }, rough: 0.7, metal: 0, sheen: 0.15, dust: 0x7d6f6d, bits: 0x4a3d42 },
};
/** The second head: same garden, other opinions. */
export const BRAMBLE: { calm: BossPaint; rage: BossPaint } = {
  calm: { a: 0x2f7f6a, b: 0xffb627, c: 0xfff1c9, glow: 0xffe27a }, rage: { a: 0x5f6a1e, b: 0xff5a1f, c: 0xffd08a, glow: 0xff7a2e },
};
const skin = (id: string, i: number, pattern: number, p: BossPaint, l: BossLook): SkinDef => ({
  id, name: id, tier: 'starter', price: 0, silhouette: 100 + i, pattern, scale: 1, line: '',
  palette: { name: id, a: p.a, b: p.b, c: p.c, glow: p.glow, eye: 0x2b1d14 }, finish: { rough: l.rough, metal: l.metal, glow: 0.4, sheen: l.sheen },
});
BOSS_IDS.forEach((id, i) => registerSkin(skin('boss-' + id, i, 200 + i, BOSS_LOOKS[id].calm, BOSS_LOOKS[id])));
registerSkin(skin('boss-bramble', 2, 202, BRAMBLE.calm, BOSS_LOOKS.briar));

// ---------------------------------------------------------------- pieces: geometry

type V3 = readonly [number, number, number];
export interface Paint {
  at?: V3; rot?: V3; scale?: V3 | number;
  /** darken toward the foot, 0..1 */
  shade?: number;
  /** solid pieces: share of the color that shines by itself. Soft pieces: opacity */
  glow?: number;
  /** solid: roughness. Soft: 1 = fades at the outline, -1 = only the outline shows */
  rough?: number;
  /** solid: metalness. Soft: how white the middle gets */
  metal?: number;
  flat?: boolean; warp?: (p: THREE.Vector3) => void;
}
const tmpV = new THREE.Vector3(), tmpC = new THREE.Color();

/** Collects painted solids into one vertex-colored geometry. +y is up, +x is forward along the snake. */
export class Kit {
  private readonly list: THREE.BufferGeometry[] = [];
  add(src: THREE.BufferGeometry, hex: number, o: Paint = {}): this {
    if (o.warp) { const p = src.getAttribute('position'); for (let i = 0; i < p.count; i++) { tmpV.fromBufferAttribute(p, i); o.warp(tmpV); p.setXYZ(i, tmpV.x, tmpV.y, tmpV.z); } src.computeVertexNormals(); }
    const g = src.index ? src.toNonIndexed() : src; if (g !== src) src.dispose();
    const s = o.scale ?? 1, r = o.rot ?? [0, 0, 0], t = o.at ?? [0, 0, 0];
    if (typeof s === 'number') g.scale(s, s, s); else g.scale(s[0], s[1], s[2]);
    g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]);
    if (o.flat) g.computeVertexNormals();
    g.computeBoundingBox(); const lo = g.boundingBox!.min.y, span = Math.max(1e-3, g.boundingBox!.max.y - lo), p = g.getAttribute('position'), n = p.count, c = new Float32Array(n * 3), q = new Float32Array(n * 3);
    tmpC.setHex(hex);
    for (let i = 0; i < n; i++) {
      const k = 1 - (o.shade ?? 0) * (1 - (p.getY(i) - lo) / span);
      c[i * 3] = tmpC.r * k; c[i * 3 + 1] = tmpC.g * k; c[i * 3 + 2] = tmpC.b * k; q[i * 3] = o.glow ?? 0; q[i * 3 + 1] = o.rough ?? 0.5; q[i * 3 + 2] = o.metal ?? 0;
    }
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(q, 3));
    g.translate(t[0], t[1], t[2]); g.clearGroups(); this.list.push(g);
    return this;
  }
  /** The piece and its mirror image across the spine. */
  pair(make: () => THREE.BufferGeometry, hex: number, o: Paint = {}): this {
    const at = o.at ?? [0, 0, 0], r = o.rot ?? [0, 0, 0];
    return this.add(make(), hex, o).add(make(), hex, { ...o, at: [at[0], at[1], -at[2]], rot: [-r[0], -r[1], r[2]] });
  }
  build(): THREE.BufferGeometry { const g = mergeGeometries(this.list)!; for (const x of this.list) x.dispose(); return g; }
}

/** A bent, tapering rod through the given points. */
export function rod(points: readonly V3[], r0: number, r1: number, seg = 12, radial = 7, bulge = 0): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, radial), p = g.getAttribute('position'), c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = r0 + (r1 - r0) * t + bulge * Math.sin(t * Math.PI); curve.getPointAt(t, c);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); }
  }
  g.computeVertexNormals();
  return g;
}
/** A band around a rod made from the same points, at `t` along it. */
export function band(points: readonly V3[], t: number, r: number, tube: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(t)), at = curve.getPointAt(t);
  return new THREE.TorusGeometry(r, tube, 6, 12).applyQuaternion(q).translate(at.x, at.y, at.z);
}
/** Toothed wheel lying in the x-y plane, axis along z. */
export function gear(r: number, teeth: number, thick: number, hole = 0.3): THREE.BufferGeometry {
  const s = new THREE.Shape(), N = teeth * 4;
  for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI * 2, k = i % 4 < 2 ? r : r * 0.78; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  s.closePath();
  if (hole > 0) { const h = new THREE.Path(); h.absarc(0, 0, r * hole, 0, Math.PI * 2, true); s.holes.push(h); }
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -thick / 2);
}
export const ico = (r: number, d = 1): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, d);
export const cone = (r: number, h: number, n = 7): THREE.BufferGeometry => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0);
export const drum = (r0: number, r1: number, h: number, n = 10): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n);
export const gem = (r: number, h: number): THREE.BufferGeometry => new THREE.OctahedronGeometry(1).scale(r, h, r);
/** Flat leaf or petal: root at the origin, pointing along +x, slightly cupped. */
export function leaf(len: number, wide: number, cup = 0.25): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 8, 5).scale(len / 2, 0.09 * len, wide / 2).translate(len / 2, 0, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, cup * 0.3, 0, 0, 0));
}

// ---------------------------------------------------------------- pieces: placement

/** A place and a direction, plain numbers only: X forward, Y up, Z to the right. */
export class Frame {
  px = 0; py = 0; pz = 0; ax = 1; ay = 0; az = 0; bx = 0; by = 1; bz = 0; cx = 0; cy = 0; cz = 1;
  /** Upright, looking along a sim heading. */
  at(x: number, y: number, z: number, yaw = 0): this {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.px = x; this.py = y; this.pz = z; this.ax = c; this.ay = 0; this.az = s; this.bx = 0; this.by = 1; this.bz = 0; this.cx = -s; this.cy = 0; this.cz = c;
    return this;
  }
  copy(f: Frame): this {
    this.px = f.px; this.py = f.py; this.pz = f.pz; this.ax = f.ax; this.ay = f.ay; this.az = f.az; this.bx = f.bx; this.by = f.by; this.bz = f.bz; this.cx = f.cx; this.cy = f.cy; this.cz = f.cz;
    return this;
  }
  move(x: number, y: number, z: number): this {
    this.px += this.ax * x + this.bx * y + this.cx * z; this.py += this.ay * x + this.by * y + this.cy * z; this.pz += this.az * x + this.bz * y + this.cz * z;
    return this;
  }
  /** Rolls sideways. */
  turnX(t: number): this {
    const c = Math.cos(t), s = Math.sin(t), { bx, by, bz, cx, cy, cz } = this;
    this.bx = bx * c + cx * s; this.by = by * c + cy * s; this.bz = bz * c + cz * s; this.cx = cx * c - bx * s; this.cy = cy * c - by * s; this.cz = cz * c - bz * s;
    return this;
  }
  /** Spins around its own up axis. */
  turnY(t: number): this {
    const c = Math.cos(t), s = Math.sin(t), { ax, ay, az, cx, cy, cz } = this;
    this.cx = cx * c + ax * s; this.cy = cy * c + ay * s; this.cz = cz * c + az * s; this.ax = ax * c - cx * s; this.ay = ay * c - cy * s; this.az = az * c - cz * s;
    return this;
  }
  /** Lifts the nose (positive) or drops it. */
  turnZ(t: number): this {
    const c = Math.cos(t), s = Math.sin(t), { ax, ay, az, bx, by, bz } = this;
    this.ax = ax * c + bx * s; this.ay = ay * c + by * s; this.az = az * c + bz * s; this.bx = bx * c - ax * s; this.by = by * c - ay * s; this.bz = bz * c - az * s;
    return this;
  }
}

const SOLID = ((): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iTint; attribute vec3 aSurf; varying vec4 vT; varying vec3 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = iTint; vS = aSurf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vS;')
      // Tint alpha: 0..n scales the glow, below zero marks a ghost twin (every other pixel is left out).
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vT.w < 0.0 && mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0) < 0.5) discard;\ndiffuseColor.rgb *= vT.rgb; if (vT.w < 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.86, 1.0), 0.6);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vS.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.z;')
      // Shining parts take less sunlight, so the tone mapper keeps their color instead of bleaching it.
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vT.w < 0.0 ? 0.3 : min(vS.x * vT.w, 1.5) * 0.85); if (vT.w > 0.0) diffuseColor.rgb *= 1.0 - 0.7 * clamp(vS.x, 0.0, 1.0);');
  };
  return m;
})();
const SOFT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 iTint; attribute vec3 aSurf; varying vec4 vT; varying vec3 vC; varying vec3 vS; varying vec3 vN; varying vec3 vV;
    void main() { vT = iTint; vC = color; vS = aSurf; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = mat3(viewMatrix) * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */ `
    varying vec4 vT; varying vec3 vC; varying vec3 vS; varying vec3 vN; varying vec3 vV;
    void main() {
      float nv = abs(dot(normalize(vN), normalize(vV))), a = vS.x * vT.a;
      a *= vS.y >= 0.0 ? mix(1.0, smoothstep(0.05, 0.8, nv), vS.y) : mix(1.0, pow(1.0 - nv, 1.4) * 1.2, -vS.y);
      gl_FragColor = vec4(mix(vC * vT.rgb, vec3(1.0, 0.98, 0.9), vS.z * nv * nv), clamp(a, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Many copies of one shape in one draw call. Call begin(), put() any number of times, then end(). */
export class Pieces {
  readonly mesh: THREE.InstancedMesh; readonly cap: number; n = 0;
  private readonly m: Float32Array; private readonly t: Float32Array; private readonly tint: THREE.InstancedBufferAttribute;
  constructor(geo: THREE.BufferGeometry, cap: number, kind: 'solid' | 'soft' = 'solid', shadow = false, order = 0) {
    this.cap = cap; this.mesh = new THREE.InstancedMesh(geo, kind === 'solid' ? SOLID : SOFT, cap);
    this.t = new Float32Array(cap * 4); this.tint = new THREE.InstancedBufferAttribute(this.t, 4); this.tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iTint', this.tint);
    this.m = this.mesh.instanceMatrix.array as Float32Array; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = kind === 'solid' && shadow; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.count = 0;
  }
  begin(): void { this.n = 0; }
  put(f: Frame, sx: number, sy: number, sz: number, c: THREE.Color, w: number): void {
    if (this.n >= this.cap) return;
    const m = this.m, o = this.n * 16, t = this.t, k = this.n * 4; this.n++;
    m[o] = f.ax * sx; m[o + 1] = f.ay * sx; m[o + 2] = f.az * sx; m[o + 3] = 0; m[o + 4] = f.bx * sy; m[o + 5] = f.by * sy; m[o + 6] = f.bz * sy; m[o + 7] = 0;
    m[o + 8] = f.cx * sz; m[o + 9] = f.cy * sz; m[o + 10] = f.cz * sz; m[o + 11] = 0; m[o + 12] = f.px; m[o + 13] = f.py; m[o + 14] = f.pz; m[o + 15] = 1;
    t[k] = c.r; t[k + 1] = c.g; t[k + 2] = c.b; t[k + 3] = w;
  }
  end(): void {
    const n = this.n, im = this.mesh.instanceMatrix; this.mesh.count = n; this.mesh.visible = n > 0; if (!n) return;
    im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; this.tint.clearUpdateRanges(); this.tint.addUpdateRange(0, n * 4); this.tint.needsUpdate = true;
  }
}
export const WHITE = new THREE.Color(1, 1, 1);
/** Repeatable noise 0..1 for scatter that needs no memory. */
export const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** What rage does to the color of the add-ons (they multiply it). */
export const RAGE_TINT: readonly THREE.Color[] = [[1.3, 0.62, 0.5], [1.75, 0.38, 0.62], [1.35, 0.72, 0.45], [1.1, 0.62, 0.5], [0.42, 0.4, 0.62], [1.5, 0.72, 0.6]].map(([r, g, b]) => new THREE.Color(r, g, b));
export const ease = (t: number): number => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * (3 - 2 * k); };
/** 0 to 1 with one overshoot. */
export const spring = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * 7.8) * Math.exp(-t * 5) * (1 - t));

/** The riddle snakes: nobody can own this look, so nobody mistakes them for a rival or for themselves. They turn red when the answer was wrong. */
const riddler = (id: string, pattern: number, a: number, b: number, c: number, glow: number): SkinDef => ({ id, name: id, tier: 'starter', price: 0, silhouette: 11, pattern, scale: 1, line: '', palette: { name: id, a, b, c, glow, eye: 0x2b1d14 }, finish: { rough: 0.3, metal: 0, glow: 0.5, sheen: 0.8 } });
registerSkin(riddler('wave', 1, 0x7a45c9, 0xfff1d6, 0xffd45c, 0xb98bff));
registerSkin(riddler('wave-angry', 17, 0xd7263d, 0x3a1420, 0xffb04a, 0xff5a1f));
