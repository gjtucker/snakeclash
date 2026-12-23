/**
 * Boss attacks. One instanced decal per danger zone keeps the hit shape honest: hazard-tape stripes with a filling
 * progress while it warns, a solid painted surface once it is live. On top of that every attack id has its own props.
 */
import * as THREE from 'three';
import { BOSSES, type AttackId } from '@snake/content';
import { TAU, type Hazard } from '@snake/sim';
import type { Viewable } from './view.ts';
import { bolt } from './boss-view.ts';
import { Frame, Kit, Pieces, WHITE, cone, drum, ease, gear, gem, hash, ico, leaf, rod, spring } from './boss-skins.ts';

const ATTACKS: readonly AttackId[] = ['charge', 'burrow', 'shards', 'beam', 'vines', 'mortar', 'gears', 'pistons', 'lightning', 'gust', 'lava', 'meteors'];
/** Live surface of each attack: main color and detail color. */
const SURFACE: readonly (readonly [number, number])[] = [
  [0xd98a35, 0xffe3ac], [0x8a5230, 0x4d2c1c], [0x7fe3ee, 0xffffff], [0xffc94d, 0xffffff], [0x3f8f3c, 0x1f5a2c], [0x4b8a35, 0xff6f91],
  [0xd49a3a, 0x7a4a1c], [0x7d8b95, 0xffc12e], [0xffd83d, 0xffffff], [0x9fc6ea, 0xffffff], [0xff6a1f, 0xffd75c], [0xff7a2e, 0x5a2a20],
];
const CAP = 96, DECALS = 260, ECHOES = 72;

const DECAL_FRAG = /* glsl */ `
varying vec2 p; varying vec2 vW; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC;
uniform float uT; uniform vec3 uWarn; uniform vec3 uHot; uniform vec3 uInk; uniform vec3 uCream; uniform vec3 uMain[12]; uniform vec3 uMore[12];
float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float line(float d, float w) { float e = fwidth(d) + 1e-4; return smoothstep(w + e, w - e, abs(d)); }
float cut(float d) { float e = fwidth(d) * 0.7 + 1e-4; return smoothstep(-e, e, d); }
void main() {
  // vA: kind (0 disc, 1 lane, 2 ring), warn progress, state (0 warn, 1 live, 2 fading mark), half size x. vB: half size y or ring thickness, gap angle, gap half width, gaps
  // vC: attack, ghost, ring radius, pass (0 everything, 1 rim only, 2 surface only, 3 soft hint)
  int id = int(vC.x + 0.5); vec2 q = p * vec2(vA.w, vA.x > 0.5 && vA.x < 1.5 ? vB.x : vA.w); float sd, fill, along = 0.0, half_ = vA.w, state = vA.z, r = length(q), a = 0.0; vec3 c = uInk;
  if (vA.x < 0.5) { sd = vA.w - r; fill = r / vA.w; along = r; }
  else if (vA.x < 1.5) { half_ = vB.x; sd = min(vB.x - abs(q.y), vA.w - abs(q.x)); fill = (p.x + 1.0) * 0.5; along = q.x; }
  else {
    half_ = vB.x; sd = vB.x - abs(r - vC.z); float g = atan(p.y, p.x), near = 9.0;
    for (float k = 0.0; k < 3.0; k++) if (k < vB.w) { float x = g - vB.y - 6.2831853 * k / vB.w; near = min(near, abs(mod(x + 3.14159265, 6.2831853) - 3.14159265)); }
    float open = vB.z - near; fill = 1.0 - near / (3.14159265 / vB.w); along = g * vC.z;
    if (open > 0.0) {                                          // the way out: chevrons that walk through the gap
      float grow = vA.w > vC.z + vB.x + 0.5 ? 1.0 : -1.0, off = r - vC.z, reach = grow > 0.0 ? 11.0 : 4.5; if (abs(off) > reach || r < 1.5) discard;
      float v = fract((off + near * r * 0.9) * 0.42 + uT * 1.3 * (grow > 0.0 ? -1.0 : 1.0));
      a = cut(0.32 - abs(v - 0.5)) * smoothstep(0.0, 0.05, open - 0.06) * smoothstep(reach, reach * 0.35, abs(off)) * (state > 0.5 ? 0.55 : 0.9);
      if (a < 0.02 || near * r > 2.6) discard; gl_FragColor = vec4(mix(uCream, vec3(0.35, 0.85, 0.55), 0.35), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    sd = min(sd, -open * r);
  }
  if (sd < 0.0) discard;
  float k = min(1.0, half_ / 0.9), ink = 1.0 - cut(sd - 0.13 * k), rim = 1.0 - cut(sd - 0.42 * k);
  vec3 m1 = uMain[id], m2 = uMore[id];
  if (state > 1.5) {                                            // what an impact leaves behind: harmless, soft, going away
    float e = sd / vA.w; a = smoothstep(0.0, 0.45, e + (n(vW * 1.6) - 0.5) * 0.35) * 0.55 * (1.0 - vA.y); c = mix(uInk, m1 * 0.35, 0.4);
    if (id == 10) { c = mix(uInk * 1.6, m1, smoothstep(0.55, 0.7, n(vW * 2.2)) * (1.0 - vA.y)); a = (1.0 - vA.y) * cut(sd - vA.y * vA.w * 0.6) * 0.95; }
  } else if (state > 0.5) {
    float t = 0.5; c = m1; a = 0.94;
    if (id == 1) t = cut(0.1 - abs(n(vW * 1.3) - 0.5)) + cut(0.9 - r) ;
    else if (id == 3) t = 0.35 + 0.65 * smoothstep(0.7, 0.0, abs(q.y) / half_) * (0.75 + 0.25 * sin(along * 1.6 - uT * 14.0));
    else if (id == 4) t = cut(sin(along * 2.4 + abs(sd - half_) * 3.0) * 0.5);
    else if (id == 5) t = vA.x < 0.5 && vC.w > 0.5 ? 0.35 * cut(n(vW * 2.4) - 0.6) : cut(0.16 - abs(fract(atan(q.y, q.x) * 0.95493) - 0.5));
    else if (id == 6) t = cut(0.24 - abs(fract(along * 0.5 - uT * 0.0) - 0.5));
    else if (id == 7) t = cut(0.25 - abs(fract((q.x + abs(q.y)) * 0.28) - 0.5)) * 0.85;
    else if (id == 8) t = cut(0.48 + 0.13 * sin(atan(q.y, q.x) * 9.0) - r / vA.w);
    else if (id == 9) t = cut(sin(along * 1.1 - uT * 9.0 + sd * 4.0) * 0.6);
    else if (id == 10) { float f = n(vW * 1.05 + vec2(uT * 0.22, uT * 0.13)) * 0.65 + n(vW * 2.6 - uT * 0.3) * 0.35; t = cut(f - 0.56); c = mix(c, vec3(0.62, 0.09, 0.03), cut(0.42 - f)); }
    else if (id == 11) t = cut(n(vW * 1.5) - 0.62);
    c = mix(c, m2, clamp(t, 0.0, 1.0)); if (id != 10) c = mix(c, uCream, (1.0 - cut(sd - 0.62 * k)) * 0.85); c = mix(c, uHot, rim); c = mix(c, uInk, ink);
    if (vC.w > 1.5 && rim > 0.6) discard; if (vC.w > 0.5 && vC.w < 1.5 && rim < 0.3) discard;
  } else {
    float tape = cut(0.25 - abs(fract((q.x + q.y) * (half_ < 0.5 ? 1.1 : 0.42) - uT * 0.55) - 0.5)), full = cut(vA.y - fill), front = line(fill - vA.y, 0.18 / max(1.0, vA.x > 0.5 && vA.x < 1.5 ? vA.w * 2.0 : vA.w));
    bool falls = id == 5 || id == 8 || id == 11;
    c = mix(uInk, uWarn, tape); a = mix(0.3, 0.72, tape);
    c = mix(c, falls ? mix(uInk, uHot, 0.35 + 0.4 * tape) : mix(uHot, uWarn, tape * 0.4), full * 0.85); a = mix(a, falls ? 0.62 : 0.74, full);
    c = mix(c, uCream, front * 0.9); a = max(a, front * 0.9);
    if (id == 0) { float v = fract((along - abs(q.y) * 0.8) * 0.16 - uT * 1.6); float ch = cut(0.2 - abs(v - 0.5)); c = mix(c, m2, ch); a = max(a * 0.8, ch * 0.9); }
    c = mix(c, uHot, rim); c = mix(c, uInk, ink); a = max(a, max(rim, ink) * 0.95);
    if (vC.w > 2.5) a *= 0.55;
  }
  if (vC.y > 0.5) { float l = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(vec3(l), vec3(0.55, 0.82, 1.0) * (0.25 + l), 0.7); a *= 0.55 + 0.35 * step(0.5, fract((vW.x + vW.y) * 1.2)); }
  if (a < 0.02) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Something that outlives its danger zone: impacts, pistons going back up, cooling lava. Never dangerous. */
interface Echo { t: number; life: number; attack: number; end: boolean; kind: string; x: number; y: number; r: number; ang: number; len: number; w: number; ghost: boolean; seed: number }

interface Props { a: Pieces; b: Pieces; c: Pieces }
const pieces = (k: Kit, cap: number, shadow = false, soft = false): Pieces => new Pieces(k.build(), cap, soft ? 'soft' : 'solid', shadow, soft ? 4 : 0);
const box = (x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z);

function makeProps(i: number, sh: boolean): Props {
  const a = new Kit(), b = new Kit(), c = new Kit(), dirt = (): THREE.BufferGeometry => new THREE.DodecahedronGeometry(0.5), q = Math.PI / 2;
  switch (ATTACKS[i]!) {
    case 'charge':
      a.add(dirt(), 0xe3b877, { flat: true, shade: 0.3, rough: 0.9 }); b.add(ico(1, 1), 0xf3d9a6, { glow: 0.6, rough: 1 }); c.add(dirt(), 0x9c5a30, { flat: true });
      return { a: pieces(a, 72), b: pieces(b, 48, false, true), c: pieces(c, 1) };
    case 'burrow':
      // The mound that hunts: two horn tips give the rider away.
      a.add(new THREE.IcosahedronGeometry(1, 2), 0xb5763f, { scale: [1.35, 0.72, 1.1], flat: true, shade: 0.45, rough: 0.95, warp: (p) => { const k = 1 + 0.1 * Math.sin(p.x * 9 + p.z * 7); p.multiplyScalar(k); } });
      a.pair(() => rod([[0, 0, 0], [0.15, 0.55, 0.35], [0.6, 0.85, 0.45]], 0.2, 0.03, 8, 7), 0xfff0cf, { at: [0.35, 0.45, 0.35], rough: 0.35 }); for (let k = 0; k < 7; k++) a.add(dirt(), 0xcf9355, { at: [Math.cos(k * 0.9) * 1.25, 0.12, Math.sin(k * 0.9) * 1.05], scale: 0.6, flat: true, rough: 0.95 });
      b.add(rod([[0, -0.4, 0], [0.1, 1.2, 0], [0.75, 2.6, 0]], 0.55, 0.04, 10, 8), 0xfff0cf, { rough: 0.35 }).add(new THREE.TorusGeometry(0.46, 0.09, 5, 12).rotateX(q), 0x8a3a22, { at: [0.06, 0.7, 0] }); c.add(dirt(), 0xb9793f, { flat: true, shade: 0.3, rough: 0.95 });
      return { a: pieces(a, 3, sh), b: pieces(b, 48, sh), c: pieces(c, 110, sh) };
    case 'shards':
      a.add(gem(0.34, 1).rotateZ(-q), 0x8ff0f2, { flat: true, glow: 0.35, rough: 0.05 }).add(gem(0.2, 0.55).rotateZ(-q), 0xffffff, { at: [-0.25, 0.24, 0.12], rot: [0, 0.4, 0.3], flat: true, glow: 0.4, rough: 0.05 });
      b.add(new THREE.ConeGeometry(0.5, 1, 7, 1, true).rotateZ(q).translate(-0.5, 0, 0), 0xc8fbff, { glow: 0.6, rough: 0.6 }); c.add(gem(0.2, 0.5), 0xd6ffff, { flat: true, glow: 0.4, rough: 0.05 });
      return { a: pieces(a, 80, sh), b: pieces(b, 80, false, true), c: pieces(c, 24) };
    case 'beam':
      a.add(drum(1, 1, 1, 12).rotateZ(q).translate(0.5, 0, 0), 0xffb62e, { glow: 0.8, rough: 0.9, metal: 0.4 }); b.add(ico(1, 2), 0xffd45c, { glow: 0.85, rough: 1, metal: 0.8 }); c.add(gem(0.35, 1.0), 0xbdf4f5, { flat: true, glow: 0.4, rough: 0.05 });
      return { a: pieces(a, 24, false, true), b: pieces(b, 40, false, true), c: pieces(c, 12, sh) };
    case 'vines':
      a.add(rod([[0, 0.1, -0.62], [0.12, 0.62, -0.25], [-0.1, 0.72, 0.2], [0, 0.08, 0.62]], 0.24, 0.24, 9, 6, 0.06), 0x4b8f3e, { shade: 0.35, rough: 0.6 });
      for (const [z, r, t] of [[-0.3, 0.5, 0], [0.02, -0.7, 0.15], [0.32, 0.55, 0.05]] as const) a.add(cone(0.14, 0.62, 5), 0xfbe6bf, { at: [r * 0.12, 0.72 - Math.abs(z) * 0.4, z], rot: [t, 0, -r], shade: 0.3, rough: 0.4 }); a.add(leaf(0.75, 0.4), 0x7cc653, { at: [0, 0.6, 0.1], rot: [0.3, 0.8, 0.5] });
      for (let k = 0; k < 6; k++) b.add(leaf(0.95, 0.72, 0), 0xff6f91, { at: [0, 1.7, 0], rot: [0, (k / 6) * TAU, 0.5], glow: 0.18, rough: 0.6 }); b.add(ico(0.34, 1), 0xffd45c, { at: [0, 1.95, 0], glow: 0.8 }).add(rod([[0, 0, 0], [0.12, 0.9, 0], [0, 1.7, 0]], 0.24, 0.14, 8, 6), 0x4b8f3e, { shade: 0.4 });
      c.add(leaf(0.8, 0.5), 0x7cc653); return { a: pieces(a, 200, sh), b: pieces(b, 14, sh), c: pieces(c, 24) };
    case 'mortar':
      a.add(new THREE.SphereGeometry(0.8, 10, 8), 0xff6f91, { scale: [1, 1.25, 1], shade: 0.3, rough: 0.4 }); for (let k = 0; k < 4; k++) a.add(leaf(1.3, 0.7), 0x6fbf55, { at: [0, 0.85, 0], rot: [0, k * q, 0.9], rough: 0.6 }); for (let k = 0; k < 6; k++) a.add(cone(0.14, 0.4, 5), 0xfbe6bf, { at: [Math.cos(k * 1.047) * 0.74, 0, Math.sin(k * 1.047) * 0.74], rot: [Math.sin(k * 1.047) * 1.4, 0, -Math.cos(k * 1.047) * 1.4] });
      for (const [x, z, h] of [[0, 0, 1.5], [0.7, 0.2, 1.05], [-0.55, 0.5, 1.15], [0.1, -0.75, 1.0], [-0.65, -0.45, 0.85], [0.55, 0.85, 0.75]] as const) b.add(cone(0.24, h, 6), 0x5f9a45, { at: [x, 0, z], rot: [z * 0.5, 0, -x * 0.5], shade: 0.5, rough: 0.5 }).add(cone(0.1, h * 0.38, 5), 0xfff1d0, { at: [x + x * 0.48 * h * 0.62, h * 0.64, z + z * 0.46 * h * 0.62], rot: [z * 0.5, 0, -x * 0.5], rough: 0.4 });
      c.add(leaf(0.8, 0.5), 0x7cc653).add(ico(0.2, 0), 0xff6f91, { at: [0.2, 0.15, 0] }); return { a: pieces(a, 48, sh), b: pieces(b, 40, sh), c: pieces(c, 110) };
    case 'gears':
      // One rail of the sweeping arm, a toothed rack three units long.
      a.add(box(2.96, 0.5, 1.2), 0xd9a23c, { at: [0, 0.75, 0], shade: 0.3, rough: 0.3, metal: 0.75 }).add(box(2.9, 0.16, 0.5), 0x8a4a24, { at: [0, 1.05, 0], rough: 0.4, metal: 0.6 }); for (const x of [-1.1, -0.37, 0.37, 1.1]) a.add(box(0.4, 0.42, 2.0), 0xb8752f, { at: [x, 0.72, 0], shade: 0.3, rough: 0.35, metal: 0.7 }); a.add(drum(0.2, 0.2, 0.2, 7), 0xffe2a0, { at: [-0.75, 1.15, 0], metal: 0.7, rough: 0.3 }).add(drum(0.2, 0.2, 0.2, 7), 0xffe2a0, { at: [0.75, 1.15, 0], metal: 0.7, rough: 0.3 });
      b.add(gear(2.7, 14, 0.8, 0).rotateX(q), 0xe2ab3c, { at: [0, 0.9, 0], rough: 0.3, metal: 0.8 }).add(gear(1.7, 10, 0.6, 0).rotateX(q), 0xb8602f, { at: [0, 1.5, 0], rough: 0.35, metal: 0.7 }).add(ico(0.75, 2), 0xf2542d, { at: [0, 1.85, 0], glow: 0.5, rough: 0.2 });
      c.add(gear(1.25, 9, 0.6, 0.25), 0xe2ab3c, { rough: 0.3, metal: 0.8 }); return { a: pieces(a, 100, sh), b: pieces(b, 2, sh), c: pieces(c, 10, sh) };
    case 'pistons':
      a.add(box(7.6, 0.8, 6.5), 0x8b99a3, { at: [0, 0.45, 0], shade: 0.35, rough: 0.35, metal: 0.65 }).add(box(6.4, 0.3, 5.2), 0x5f6d78, { at: [0, 0.98, 0], rough: 0.4, metal: 0.6 }).add(drum(1.2, 1.4, 1.2, 14), 0xd9a23c, { at: [0, 1.6, 0], rough: 0.3, metal: 0.8 }).add(drum(0.75, 0.75, 3.4, 12), 0xc3ccd3, { at: [0, 3.4, 0], rough: 0.22, metal: 0.8 });
      for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) a.add(box(0.62, 0.06, 0.95), k % 2 ? 0x2b1d14 : 0xffc12e, { at: [k * 1.0, 0.88, s * 2.95], rough: 0.5 }); for (const x of [-3.3, 3.3]) a.pair(() => drum(0.22, 0.22, 0.2, 7), 0xffe2a0, { at: [x, 0.9, 2.2], metal: 0.6, rough: 0.3 });
      b.add(ico(1, 1), 0xf0e4cf, { glow: 0.55, rough: 1 }); c.add(gear(0.5, 7, 0.2, 0.3), 0xd49a3a, { metal: 0.7, rough: 0.3 }); return { a: pieces(a, 72, sh), b: pieces(b, 72, false, true), c: pieces(c, 40) };
    case 'lightning':
      for (const [x, y, z, r] of [[0, 0.2, 0, 1.0], [1.0, 0, 0.1, 0.72], [-1.0, 0, 0, 0.76], [0.4, 0, 0.6, 0.66], [-0.35, 0.05, -0.55, 0.66]] as const) a.add(new THREE.SphereGeometry(r, 9, 6), 0xffffff, { at: [x, y, z], shade: 0.35, rough: 0.95 });
      b.add(bolt(1, 0.12), 0xffb60f, { glow: 0.9 }).add(bolt(1, 0.07), 0xffe98a, { glow: 1, at: [0.028, 0.03, 0.055] }); c.add(ico(1, 2), 0xfff2a8, { glow: 0.8, rough: 1, metal: 1 }); return { a: pieces(a, 72, sh), b: pieces(b, 72), c: pieces(c, 72, false, true) };
    case 'gust': {
      // A rolling lip of wind, cut like a wave: profile in x-y, one unit along z.
      const s = new THREE.Shape(); s.moveTo(-1.5, 0); s.quadraticCurveTo(-0.2, 0.25, -0.15, 1.35); s.quadraticCurveTo(0.05, 2.0, 0.8, 1.7); s.quadraticCurveTo(1.15, 1.35, 0.75, 1.1); s.quadraticCurveTo(0.8, 1.45, 0.4, 1.35); s.quadraticCurveTo(0.35, 0.4, 0.75, 0); s.closePath();
      a.add(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.5), 0xb9d9f7, { glow: 0.22, shade: 0.5, rough: 0.7 }); b.add(new THREE.SphereGeometry(0.5, 7, 5), 0xffffff, { scale: [0.3, 0.3, 3], glow: 0.8, rough: 0.6 }); c.add(leaf(0.7, 0.4), 0xbcd9a0);
      return { a: pieces(a, 220), b: pieces(b, 90, false, true), c: pieces(c, 60) };
    }
    case 'lava':
      a.add(new THREE.SphereGeometry(0.5, 9, 6), 0xff8a2e, { glow: 0.9, rough: 0.2 }).add(ico(0.14, 0), 0xfff0a8, { at: [-0.16, 0.36, 0.2], glow: 1 }); b.add(ico(1, 1), 0xff7a2e, { glow: 0.5, rough: 1 }); c.add(dirt(), 0x3b2c30, { flat: true, rough: 0.8 });
      return { a: pieces(a, 110), b: pieces(b, 24, false, true), c: pieces(c, 90) };
    default:
      a.add(new THREE.IcosahedronGeometry(1, 1), 0x4a3539, { flat: true, rough: 0.8, warp: (p) => { p.multiplyScalar(1 + 0.14 * Math.sin(p.x * 5 + p.y * 7)); } }); for (let k = 0; k < 7; k++) { const y = 0.8 - k * 0.27, r = Math.sqrt(1 - y * y); a.add(ico(0.34, 1), k % 2 ? 0xffb43d : 0xff6a1f, { at: [Math.cos(k * 2.4) * r * 0.8, y * 0.8, Math.sin(k * 2.4) * r * 0.8], glow: 1.1 }); }
      b.add(new THREE.ConeGeometry(1.05, 4.6, 9, 3, true).translate(0, 2.7, 0), 0xff6a1f, { glow: 0.75, rough: 0.8 }).add(new THREE.ConeGeometry(0.62, 3, 8, 2, true).translate(0, 2.0, 0), 0xffc93d, { glow: 0.85, rough: 0.7 }); c.add(dirt(), 0x54403f, { flat: true, rough: 0.85 }).add(ico(0.26, 0), 0xff7a1f, { at: [0.15, 0.12, 0.1], glow: 1 });
      return { a: pieces(a, 60, sh), b: pieces(b, 60, false, true), c: pieces(c, 110, sh) };
  }
}

const f = new Frame(), CLOUD = new THREE.Color(0x5b6378), CALM = new THREE.Color(0xdfe6f2), GHOST = new THREE.Color(0x8fd0ff), tone = new THREE.Color();

export class HazardRenderer {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh; private readonly mat: THREE.ShaderMaterial; private readonly m: Float32Array;
  private readonly a = new Float32Array(DECALS * 4); private readonly b = new Float32Array(DECALS * 4); private readonly c = new Float32Array(DECALS * 4); private readonly attrs: THREE.InstancedBufferAttribute[] = [];
  private readonly props: (Props | undefined)[] = []; private readonly shadow: boolean; private readonly warm: Pieces;
  private readonly echoes: Echo[] = []; private nextEcho = 0; private n = 0; private time = 0;
  private readonly seen = new Int32Array(CAP).fill(-1); private readonly wasLive = new Uint8Array(CAP); private readonly ghost = new Uint8Array(CAP);
  private readonly mem: Hazard[] = [];
  private mx = 0; private my = 0; private moving = false;

  constructor(shadow = true) {
    this.shadow = shadow;
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (const [name, arr] of [['hA', this.a], ['hB', this.b], ['hC', this.c]] as const) { const t = new THREE.InstancedBufferAttribute(arr, 4); t.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, t); this.attrs.push(t); }
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uT: { value: 0 }, uWarn: { value: new THREE.Color(0xffc531) }, uHot: { value: new THREE.Color(0xd7263d) }, uInk: { value: new THREE.Color(0x2b1d14) }, uCream: { value: new THREE.Color(0xfff4dc) }, uMain: { value: SURFACE.map((s) => new THREE.Color(s[0])) }, uMore: { value: SURFACE.map((s) => new THREE.Color(s[1])) } },
      vertexShader: 'attribute vec4 hA; attribute vec4 hB; attribute vec4 hC; varying vec2 p; varying vec2 vW; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; void main(){ p = position.xz; vA = hA; vB = hB; vC = hC; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: DECAL_FRAG,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, DECALS); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; this.m = this.mesh.instanceMatrix.array as Float32Array; this.group.add(this.mesh);
    this.warm = new Pieces(new Kit().add(ico(1, 2), 0xffffff, { glow: 1, rough: 1, metal: 0.8 }).build(), 40, 'soft', false, 4); this.group.add(this.warm.mesh);
    for (let i = 0; i < ECHOES; i++) this.echoes.push({ t: 9, life: 0, attack: 0, end: false, kind: 'circle', x: 0, y: 0, r: 1, ang: 0, len: 0, w: 0, ghost: false, seed: 0 });
  }
  /** Swaps the danger colors for the color-blind set of the art bible (blue, white, orange). */
  setColorBlind(on: boolean): void { (this.mat.uniforms.uWarn!.value as THREE.Color).setHex(on ? 0xffffff : 0xffc531); (this.mat.uniforms.uHot!.value as THREE.Color).setHex(on ? 0x1b7fbd : 0xd7263d); }
  /** Builds the props of one boss's two attacks ahead of the fight. */
  prepare(boss: string): void { const d = BOSSES.find((x) => x.id === boss); if (d) for (const a of d.attacks) this.kit(ATTACKS.indexOf(a)); }
  private kit(i: number): Props {
    let p = this.props[i]; if (!p) { p = this.props[i] = makeProps(i, this.shadow); this.group.add(p.a.mesh, p.b.mesh, p.c.mesh); }
    return p;
  }

  update(r: Viewable, time: number, dt: number, alpha: number): void {
    this.time = time; this.mat.uniforms.uT!.value = time; this.n = 0;
    const items = r.hazards.items, lag = (1 - alpha) / 30;
    for (const p of this.props) if (p) { p.a.begin(); p.b.begin(); p.c.begin(); } this.warm.begin();
    for (let i = 0; i < items.length && i < CAP; i++) this.track(items, i);
    for (const e of this.echoes) if (e.t < e.life) { e.t += dt; if (e.t < e.life) this.echo(e); }
    // Painter's order: hints, warnings, rims of puddles, their shared surface, then everything else that is live.
    for (let pass = 0; pass < 4; pass++) for (let i = 0; i < items.length && i < CAP; i++) {
      const h = items[i]!; if (!h.alive) continue; const pool = h.kind === 'pool' && h.live;
      if (pass === 0 ? !h.live : pass === 1 || pass === 2 ? pool : h.live && !pool) this.decal(h, this.ghost[i]!, lag, pool ? pass : h.soft ? 3 : 0);
    }
    this.moving = false;
    for (let i = 0; i < items.length && i < CAP; i++) { const h = items[i]!; if (h.alive) this.dress(h, i, this.ghost[i] === 1, lag, r); }
    if (!this.moving && r.boss && !r.boss.snake.hidden) { this.mx = r.boss.snake.x; this.my = r.boss.snake.y; }
    for (const p of this.props) if (p) { p.a.end(); p.b.end(); p.c.end(); } this.warm.end();
    const n = this.n; this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { const im = this.mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; for (const t of this.attrs) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; } }
  }

  // ------------------------------------------------------------ memory

  /** Notices hazards that are born, go live or end, and leaves an echo for the ones that deserve it. */
  private track(items: readonly Hazard[], i: number): void {
    const h = items[i]!, old = this.mem[i] ??= { ...h };
    if (this.seen[i]! >= 0 && (!h.alive || h.id !== this.seen[i])) { if (this.wasLive[i] && !old.soft && old.t > old.warn + old.life - 0.12) this.leave(old, this.ghost[i] === 1, true); this.seen[i] = -1; }
    if (!h.alive) return;
    if (this.seen[i] !== h.id) { this.seen[i] = h.id; this.wasLive[i] = 0; this.ghost[i] = 0; if (!h.soft) for (const o of items) if (o.alive && o.id === h.id - 1 && !o.soft && o.kind === h.kind && o.attack === h.attack && Math.abs(o.x + h.x) < 1e-6 && o.y === h.y && Math.abs(o.vx + h.vx) < 1e-6 && Math.abs(o.spin + h.spin) < 1e-6 && Math.abs(Math.cos(o.ang) + Math.cos(h.ang)) < 1e-5) this.ghost[i] = 1; }
    if (h.live && !this.wasLive[i]) { this.wasLive[i] = 1; if (!h.soft) this.leave(h, this.ghost[i] === 1, false); }
    old.kind = h.kind; old.attack = h.attack; old.x = h.x; old.y = h.y; old.r = h.r; old.ang = h.ang; old.len = h.len; old.w = h.w; old.t = h.t; old.warn = h.warn; old.life = h.life; old.spin = h.spin; old.soft = h.soft; old.id = h.id;
  }
  private leave(h: Hazard, ghost: boolean, end: boolean): void {
    const a = ATTACKS.indexOf(h.attack), circle = h.kind === 'circle';
    if (end ? !(h.attack === 'pistons' || h.kind === 'pool' || h.attack === 'gears') : !circle) return;
    const e = this.echoes[this.nextEcho]!; this.nextEcho = (this.nextEcho + 1) % ECHOES;
    e.t = 0; e.life = end ? (h.kind === 'pool' ? 0.9 : 0.35) : 1.15; e.attack = a; e.end = end; e.kind = h.kind; e.x = h.x; e.y = h.y; e.r = h.r; e.ang = h.ang + (end ? h.spin * h.life : 0); e.len = h.len; e.w = h.w; e.ghost = ghost; e.seed = h.id;
  }

  // ------------------------------------------------------------ ground

  private put(kind: number, prog: number, state: number, sx: number, sy: number, x: number, y: number, ang: number, attack: number, ghost: number, pass: number, ga = 0, gw = 0, gn = 0, R = 0, scaleY = sy): void {
    if (this.n >= DECALS) return; const i = this.n++, o = i * 4, k = i * 16, m = this.m, c = Math.cos(ang), s = Math.sin(ang);
    m[k] = c * sx; m[k + 1] = 0; m[k + 2] = s * sx; m[k + 3] = 0; m[k + 4] = 0; m[k + 5] = 1; m[k + 6] = 0; m[k + 7] = 0; m[k + 8] = -s * scaleY; m[k + 9] = 0; m[k + 10] = c * scaleY; m[k + 11] = 0; m[k + 12] = x; m[k + 13] = 0.06; m[k + 14] = y; m[k + 15] = 1;
    this.a[o] = kind; this.a[o + 1] = prog; this.a[o + 2] = state; this.a[o + 3] = sx; this.b[o] = sy; this.b[o + 1] = ga; this.b[o + 2] = gw; this.b[o + 3] = gn; this.c[o] = attack; this.c[o + 1] = ghost; this.c[o + 2] = R; this.c[o + 3] = pass;
  }
  private decal(h: Hazard, ghost: number, lag: number, pass: number): void {
    const live = h.live ? 1 : 0, lt = Math.max(0, h.t - h.warn - lag), prog = Math.min(1, h.t / h.warn), id = ATTACKS.indexOf(h.attack);
    if (h.kind === 'line') { const a = h.ang + h.spin * lt; this.put(1, prog, live, h.len / 2, h.w, h.x + Math.cos(a) * h.len * 0.5, h.y + Math.sin(a) * h.len * 0.5, a, id, ghost, pass); }
    else if (h.kind === 'ring') { const R = Math.max(0.1, h.r + h.grow * lt), ext = h.grow > 0 ? R + h.w + 12 : R + h.w; this.put(2, prog, live, ext, h.w, h.x, h.y, 0, id, ghost, pass, h.gapA, h.gapW, h.gapN, R, ext); }
    else if (h.kind === 'shot') {
      if (live) this.put(0, prog, 1, h.r, h.r, h.x + h.vx * lt, h.y + h.vy * lt, 0, id, ghost, pass);
      else { const L = 10, a = Math.atan2(h.vy, h.vx); this.put(1, prog, 0, L / 2, h.r * 0.55, h.x + Math.cos(a) * (L / 2 + 1), h.y + Math.sin(a) * (L / 2 + 1), a, id, ghost, 3); }
    } else this.put(0, prog, live, h.r, h.r, h.x, h.y, 0, id, ghost, h.kind === 'pool' && !live ? 3 : pass);
  }

  // ------------------------------------------------------------ props

  private dress(h: Hazard, i: number, gh: boolean, lag: number, r: Viewable): void {
    const id = ATTACKS.indexOf(h.attack), P = this.kit(id), T = this.time, prog = Math.min(1, h.t / h.warn), lt = Math.max(0, h.t - h.warn - lag), left = h.warn - h.t + lag, w = gh ? -1 : 1, soft = gh ? GHOST : WHITE, dim = gh ? 0.55 : 1;
    switch (h.attack) {
      case 'charge':
        if (h.live) break;                                                                            // pebbles along the lane start to jump
        for (let k = 0; k < 30; k++) { const d = 3 + k * 2.1, x = h.x + Math.cos(h.ang) * d, y = h.y + Math.sin(h.ang) * d; if (x * x + y * y > r.edge * r.edge) continue; const s = k % 2 ? 1 : -1, o = s * h.w * (0.45 + 0.65 * hash(k)), hop = Math.abs(Math.sin(T * (9 + 3 * hash(k)) + k)) * 1.3 * prog; f.at(x - Math.sin(h.ang) * o, 0.2 + hop, y + Math.cos(h.ang) * o, k).turnX(hop * 2); const z = (0.5 + 0.6 * hash(k + 5)) * Math.min(1, prog * 3); P.a.put(f, z, z, z, WHITE, w); if (k % 2 === 0) { f.at(x - Math.sin(h.ang) * s * h.w * 1.05, 0.3, y + Math.cos(h.ang) * s * h.w * 1.05); const q = 0.5 + 0.9 * prog; P.b.put(f, q, q * 0.6, q, WHITE, 0.4 * prog); } }
        break;
      case 'burrow':
        if (!h.live && !this.moving && !gh) {
          this.moving = true; const q = ease(prog * 1.15), x = this.mx + (h.x - this.mx) * q, y = this.my + (h.y - this.my) * q, a = Math.atan2(h.y - this.my, h.x - this.mx), wob = Math.sin(T * 22) * 0.05, z = 1.75;
          f.at(x, -0.1 - 0.5 * (1 - Math.min(1, prog * 5)), y, a).turnX(wob); P.a.put(f, z, z * (1 + 0.1 * Math.sin(T * 13)), z, WHITE, 1);
          for (let k = 1; k < 13; k++) { const d = k * 0.95, tx = x - Math.cos(a) * d, ty = y - Math.sin(a) * d; if ((tx - this.mx) * Math.cos(a) + (ty - this.my) * Math.sin(a) < 0) break; f.at(tx + (hash(k) - 0.5) * 1.6, 0.05, ty + (hash(k + 9) - 0.5) * 1.6, k); const s = 1.35 - k * 0.08; P.c.put(f, s, s * 0.6, s, WHITE, 1); }
        }
        break;
      case 'shards': {
        const a = Math.atan2(h.vy, h.vx), spin = T * 7 + i, away = h.live ? h.vx * lt : Math.cos(a) * (2.9 + 0.5 * Math.sin(T * 5 + i)), away2 = h.live ? h.vy * lt : Math.sin(a) * (2.9 + 0.5 * Math.sin(T * 5 + i)), z = h.live ? 1.05 : 0.25 + 0.7 * spring(prog * 1.3 - 0.1);
        f.at(h.x + away, h.live ? 1.0 : 1.4 + 0.25 * Math.sin(T * 6 + i), h.y + away2, a); if (h.live) { P.b.put(f, 3.2, 1.0, 1.0, soft, 0.6 * dim); f.turnX(spin); } P.a.put(f, z * 1.15, z, z, WHITE, w);
        break;
      }
      case 'beam': {
        const a = h.ang + h.spin * lt, y = 1.5, on = h.live ? spring(Math.min(1, lt * 5)) : 0, x0 = h.x + Math.cos(a) * 1.5, y0 = h.y + Math.sin(a) * 1.5;
        f.at(x0, y, y0, a);
        if (h.live) { const fade = Math.min(1, (h.life - lt) * 6), t = h.w * on * fade; P.a.put(f, h.len, t * 1.25, t * 1.25, soft, 0.6 * dim); P.a.put(f, h.len, t * 0.55, t * 0.55, soft, 1 * dim); P.b.put(f, 1.7 + 0.15 * Math.sin(T * 9), 1.7, 1.7, soft, 0.85 * dim); for (let k = 0; k < 5; k++) { const d = ((T * 24 + k * 9) % 45) + 2; f.at(x0 + Math.cos(a) * d, y, y0 + Math.sin(a) * d); const z = 0.6 + 0.5 * hash(k + i); P.b.put(f, z, z, z, soft, 0.5 * dim); } }
        else { P.a.put(f, h.len * ease(prog * 1.6), 0.08, 0.08, soft, 0.7 * dim); const z = 0.3 + 1.1 * prog + 0.1 * Math.sin(T * 12); P.b.put(f, z, z, z, soft, 0.75 * dim); }
        f.at(h.x + Math.cos(a) * 2.4, y, h.y + Math.sin(a) * 2.4, a).turnZ(1.57).turnY(T * 3); const z = 0.7 * Math.min(1, prog * 3); P.c.put(f, z, z, z, WHITE, w);
        break;
      }
      case 'vines': {
        const R = Math.max(0.6, h.r + h.grow * lt), n = Math.max(10, Math.min(46, Math.round((R * TAU) / 1.75))), step = TAU / n, up = h.live ? 1 : 0.25 + 0.75 * ease(prog * 1.2 - 0.1), z = (R * step) / 1.2;
        for (let k = 0; k < n; k++) { const a = h.gapA + (k + 0.5) * step, off = Math.abs(Math.atan2(Math.sin(a - h.gapA), Math.cos(a - h.gapA))); if (off < h.gapW + step * 0.3) continue; f.at(h.x + Math.cos(a) * R, -0.1, h.y + Math.sin(a) * R, a).turnZ(0.1 * Math.sin(T * 6 + k * 1.7)); P.a.put(f, 1.25, up * (1.35 + 0.35 * hash(k + 3)), z * 1.12, WHITE, w); }
        for (let s = -1; s < 2; s += 2) { const a = h.gapA + s * (h.gapW + 0.35 / R); f.at(h.x + Math.cos(a) * R, 0, h.y + Math.sin(a) * R, a).turnZ(0.08 * Math.sin(T * 5 + s)); P.b.put(f, 1.15, up * 1.2, 1.15, WHITE, gh ? -1 : 1 + 0.5 * Math.sin(T * 6)); }
        break;
      }
      case 'mortar':
        if (h.kind === 'circle') { if (!h.live) { const q = Math.max(0, (prog - 0.25) / 0.75), y = 24 * (1 - q * q); f.at(h.x, y + 0.8, h.y, T * 5 + i); const z = Math.min(1, prog * 3) * 1.15; if (prog > 0.25) P.a.put(f, z, z, z, WHITE, w); } }
        else if (h.live) { const z = spring(lt * 2.4) * Math.min(1, (h.life - lt) * 4 + 0.35); f.at(h.x, -0.05, h.y, i * 1.7); P.b.put(f, 1.5, 1.6 * z, 1.5, WHITE, w); }
        break;
      case 'gears': {
        const a = h.ang + h.spin * lt, rise = h.live ? 1 : ease(prog * 1.3 - 0.15), y = -1.5 + 1.5 * rise + (h.live ? 0 : Math.sin(T * 32) * 0.05 * prog), n = Math.floor(h.len / 3);
        for (let k = 1; k <= n; k++) { const d = k * 3 - 0.2; f.at(h.x + Math.cos(a) * d, y, h.y + Math.sin(a) * d, a); P.a.put(f, 1, 1, h.w, WHITE, w); }
        if (P.b.n < 1) { f.at(h.x, y - 0.1, h.y, a); P.b.put(f, 1, 1, 1, WHITE, w); }
        for (let d = 0.52; d < 1; d += 0.43) { f.at(h.x + Math.cos(a) * h.len * d, y + 1.0, h.y + Math.sin(a) * h.len * d, a + Math.PI / 2).turnZ((h.spin > 0 ? 1 : -1) * T * 4); P.c.put(f, 1.05, 1.05, 1.1, WHITE, w); }
        break;
      }
      case 'pistons':
        if (h.live || left < 0.17) this.plates(P, h.x, h.y, h.ang, h.len, h.w, h.live ? 0 : (left / 0.17) * 15, 1, w, r.edge, h.live ? lt / h.life : -1);
        break;
      case 'lightning': {
        const y = 7.4, z = 0.85 * spring(prog * 1.5); tone.copy(CALM).lerp(CLOUD, ease(prog)); f.at(h.x, y + 0.2 * Math.sin(T * 3 + i), h.y, i); P.a.put(f, z, z * 0.85, z, gh ? GHOST : tone, w);
        if (h.live) { f.at(h.x, 0, h.y).turnY(hash(h.id) - 0.5 + (h.id % 2 ? Math.PI : 0)); P.b.put(f, 4.2, y, 5, WHITE, w); }
        break;
      }
      case 'gust': {
        const R = h.r + h.grow * lt, sector = TAU / h.gapN, n = h.live ? Math.max(4, Math.min(17, Math.round((R * (sector - 2 * h.gapW)) / 1.6))) : 4, arc = sector - 2 * h.gapW, step = arc / n, rise = h.live ? Math.min(1, 0.35 + lt * 2.5) * Math.min(1, (h.life - lt) * 5) : 0.35 * prog; if (R > 48) break;
        for (let g = 0; g < h.gapN; g++) for (let k = 0; k < n; k++) { const a = h.gapA + g * sector + h.gapW + (k + 0.5) * step; f.at(h.x + Math.cos(a) * R, 0, h.y + Math.sin(a) * R, a); if (f.px * f.px + f.pz * f.pz > (r.edge + 2) ** 2) continue; const end = Math.min(k, n - 1 - k); P.a.put(f, 0.95, rise * (end === 0 ? 0.62 : end === 1 ? 0.88 : 1.05), R * step * 1.04, WHITE, w); if (k % 3 === 0 && h.live) { f.at(h.x + Math.cos(a) * (R - 1.7), 0.8 + 0.8 * hash(k), h.y + Math.sin(a) * (R - 1.7), a); P.b.put(f, 1, 1, 1.2, soft, 0.6 * dim); if (k % 6 === 0) { f.move(1.6, 0.6, 0).turnX(T * 9 + k).turnZ(T * 7); P.c.put(f, 1, 1, 1, WHITE, w); } } }
        break;
      }
      case 'lava':
        if (h.soft) break;
        if (h.live) { for (let k = 0; k < 2; k++) { const q = (T * (0.7 + 0.5 * hash(h.id + k)) + hash(h.id * 3 + k)) % 1, seed = h.id * 7 + k * 13 + Math.floor(T * (0.7 + 0.5 * hash(h.id + k)) + hash(h.id * 3 + k)), a = hash(seed) * TAU, d = h.r * 0.75 * hash(seed + 1), z = (0.5 + 0.7 * hash(seed + 2)) * (q < 0.8 ? ease(q / 0.8) : 1 + (q - 0.8) * 2) * (q > 0.92 ? 0 : 1); f.at(h.x + Math.cos(a) * d, 0.02, h.y + Math.sin(a) * d); P.a.put(f, z, z * 0.8, z, WHITE, w); } if (h.id % 3 === 0) { const a = hash(h.id) * TAU; f.at(h.x + Math.cos(a) * h.r * 0.6, 0.08 + 0.04 * Math.sin(T * 2 + i), h.y + Math.sin(a) * h.r * 0.6, h.id); P.c.put(f, 0.8, 0.35, 0.7, WHITE, w); } }
        break;
      case 'meteors':
        if (!h.live) { const q = Math.max(0, (prog - 0.2) / 0.8), k = 1 - q * q, y = 26 * k, x = h.x - 9 * k, z0 = h.y - 7 * k, z = h.r * 0.42 * Math.min(1, prog * 3); if (prog > 0.2) { f.at(x, y + 0.6, z0, T * 4).turnX(T * 5 + i); P.a.put(f, z, z, z, WHITE, w); f.at(x, y + 0.6, z0 - z * 0.3).turnZ(0.3).turnX(-1.05); P.b.put(f, z * 1.05, z * (0.9 + 0.12 * Math.sin(T * 25 + i)), z * 1.05, soft, 0.85 * dim); } }
        break;
    }
  }
  private plates(P: Props, x: number, y: number, ang: number, len: number, w: number, up: number, size: number, ghost: number, edge: number, live: number): void {
    const n = Math.round(len / 8.25), step = len / n; for (let k = 0; k < n; k++) { const d = (k + 0.5) * step; f.at(x + Math.cos(ang) * d, up, y + Math.sin(ang) * d, ang); if (Math.sqrt(f.px * f.px + f.pz * f.pz) > edge + 1.5) continue; P.a.put(f, size * 1.02, size, (w / 3.4) * size, WHITE, ghost); if (live >= 0 && ghost > 0) { f.py = 0.5; for (let s = -1; s < 2; s += 2) { f.move(0, 0, s * w * (s > 0 ? 1.15 : 2.3)); P.b.put(f, 3 + live * 2, 0.7 + live, 1 + live * 1.3, WHITE, 0.55 * (1 - live)); } } }
  }

  /** Impacts and exits. Purely decorative, always shorter than about a second. */
  private echo(e: Echo): void {
    const P = this.kit(e.attack), t = e.t, q = t / e.life, w = e.ghost ? -1 : 1, id = e.attack;
    if (e.end) {
      if (e.attack === 7) this.plates(P, e.x, e.y, e.ang, e.len, e.w, 14 * q * q, 1 - 0.6 * q, w, 33, -1);
      else if (e.attack === 6) { const y = -1.6 * ease(q); for (let k = 1; k <= Math.floor(e.len / 3); k++) { const d = k * 3 - 0.2; f.at(e.x + Math.cos(e.ang) * d, y, e.y + Math.sin(e.ang) * d, e.ang); P.a.put(f, 1, 1, e.w, WHITE, w); } }
      else if (e.attack === 10) this.put(0, q, 2, e.r, e.r, e.x, e.y, 0, id, e.ghost ? 1 : 0, 0);
      return;
    }
    if (id === 1 || id === 11 || id === 8 || id === 5) this.put(0, q, 2, e.r * 1.02, e.r * 1.02, e.x, e.y, 0, id, e.ghost ? 1 : 0, 0);
    if (id === 1) for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + e.seed, up = t < 0.5 ? spring(t * 2.6) : 1 - ease((t - 0.5) / 0.4); if (up <= 0) break; f.at(e.x + Math.cos(a) * e.r * 0.68, -1.6 * (1 - up), e.y + Math.sin(a) * e.r * 0.68, a); P.b.put(f, 0.85, 1.15 * up, 0.85, WHITE, w); }
    if (id === 1 || id === 5 || id === 11) { const n = id === 1 ? 14 : 8; for (let k = 0; k < n; k++) { const s = e.seed * 17 + k, a = hash(s) * TAU, v = 3 + 6 * hash(s + 1), vy = 9 + 9 * hash(s + 2), air = vy / 15, run = Math.min(t, air), y = vy * t - 15 * t * t, z = (0.5 + 0.8 * hash(s + 3)) * Math.min(1, (e.life - t) * 3); f.at(e.x + Math.cos(a) * (e.r * 0.3 + v * run), Math.max(0.15, y), e.y + Math.sin(a) * (e.r * 0.3 + v * run), a).turnX(run * 8 + k).turnZ(run * 6); P.c.put(f, z, z, z, WHITE, w); } }
    if (id === 8 && t < 0.3 && t > 0.0) { f.at(e.x, 0.5, e.y); const z = e.r * (0.55 + t * 1.5); P.c.put(f, z, z * 0.55, z, e.ghost ? GHOST : WHITE, 0.55 * (1 - t / 0.3)); }
    if (id === 11 && t < 0.35) { f.at(e.x, 0.6, e.y); const z = e.r * (0.5 + t * 1.8); this.warm.put(f, z, z * 0.6, z, BLAST, 0.6 * (1 - t / 0.35)); }
  }
}
const BLAST = new THREE.Color(0xffb45c);
