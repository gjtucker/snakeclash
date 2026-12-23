import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import type { Rng, Zone } from '@snake/sim';
import type { Quality } from '../quality.ts';
import { Kit } from './kit.ts';
import { KIT_COLOR, type WorldUniforms } from './mats.ts';
import type { BiomeLook } from './looks.ts';

const R = ARENA.radius;
/** fly: wanders in loops, wings beat. crawl: runs, stops, dodges the player. peek: pops up from one spot, hides when you come. glide: a big bird's shadow. roll: tumbles with the wind. */
type Motion = 'fly' | 'crawl' | 'peek' | 'glide' | 'roll';
interface Critter { motion: Motion; n: number; size: number; make: (k: Kit) => void; /** where: floor, or walking the rim */ rim?: boolean; speed?: number; height?: number }

// In every model x is forward. `tag` 1 = wing or leg.
const wings = (k: Kit, c: number, tip: number, l: number, w: number): void => { for (const s of [-1, 1]) { k.disc(c, 0.12, 0.01, s * l * 0.55, w, l * 0.55, { tag: 1, seg: 9 }); k.disc(tip, 0.16, 0.014, s * l * 0.62, w * 0.45, l * 0.25, { tag: 1, seg: 7 }); k.disc(tip, -w * 0.75, 0, s * l * 0.42, w * 0.7, l * 0.4, { tag: 1, seg: 8 }); } };
const butterfly = (c: number, tip: number) => (k: Kit): void => { k.ball(0x5a4238, 0, 0, 0, 0.36, 0.07, 0.07, { seg: 6 }); wings(k, c, tip, 0.62, 0.32); };
const bee = (k: Kit): void => { for (let i = 0; i < 4; i++) k.ball(i % 2 ? 0x5a4030 : 0xe8bb58, 0.2 - i * 0.14, 0, 0, 0.12, 0.17 - Math.abs(i - 1.4) * 0.03, 0.17 - Math.abs(i - 1.4) * 0.03, { seg: 7, shade: 0.1 }); wings(k, 0xf6f1e4, 0xf6f1e4, 0.32, 0.12); };
const legs = (k: Kit, c: number, n: number, w: number, l: number): void => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.ball(c, (i - (n - 1) / 2) * w, 0.1, s * l, 0.05, 0.05, 0.17, { tag: 1, seg: 5, rx: s * 0.4 }); };
const lizard = (c: number, d: number) => (k: Kit): void => { k.ball(c, 0, 0.13, 0, 0.42, 0.13, 0.17, { seg: 9, tip: d }); k.ball(c, 0.5, 0.16, 0, 0.2, 0.12, 0.15, { seg: 8, tip: d }); for (let i = 0; i < 4; i++) k.ball(c, -0.45 - i * 0.2, 0.09, Math.sin(i) * 0.06, 0.16, 0.08 - i * 0.014, 0.09 - i * 0.017, { seg: 6 }); for (const s of [-1, 1]) k.ball(0x2b1d14, 0.56, 0.25, s * 0.09, 0.035, 0.04, 0.035, { seg: 5 }); legs(k, c, 2, 0.45, 0.24); };
const crab = (k: Kit): void => { const c = 0xc97058; k.ball(c, 0, 0.2, 0, 0.26, 0.17, 0.36, { seg: 10, tip: 0xe79a7c }); for (const s of [-1, 1]) { k.ball(c, 0.32, 0.24, s * 0.38, 0.17, 0.11, 0.13, { seg: 8 }); k.ball(0xf4ead8, 0.18, 0.42, s * 0.12, 0.06, 0.06, 0.06, { seg: 6, shade: 0 }); k.ball(0x2b1d14, 0.23, 0.43, s * 0.12, 0.03, 0.03, 0.03, { seg: 5 }); } legs(k, c, 3, 0.2, 0.42); };
const penguin = (k: Kit): void => { k.ball(0x46586a, 0, 0.5, 0, 0.32, 0.5, 0.34, { seg: 11 }); k.ball(0xf2efe6, 0.1, 0.44, 0, 0.27, 0.42, 0.27, { seg: 10, shade: 0.05 }); k.ball(0x46586a, 0.02, 1.02, 0, 0.25, 0.25, 0.25, { seg: 10 }); k.ball(0xf2efe6, 0.13, 1.0, 0, 0.17, 0.16, 0.17, { seg: 8, shade: 0 }); k.cone(0xdf9a4c, 0.26, 1.0, 0, 0.06, 0.18, { rz: -1.57, seg: 6 }); for (const s of [-1, 1]) { k.ball(0x2b1d14, 0.26, 1.08, s * 0.1, 0.035, 0.045, 0.03, { seg: 5 }); k.ball(0x46586a, -0.02, 0.52, s * 0.35, 0.12, 0.3, 0.05, { rx: s * -0.3, seg: 6 }); k.ball(0xdf9a4c, 0.1, 0.05, s * 0.14, 0.17, 0.05, 0.1, { seg: 6, tag: 1 }); } };
const seal = (k: Kit): void => { k.disc(0x3a6d8c, 0, 0.03, 0, 0.95, 0.95, { seg: 18, tag: 0.5 }); k.ring(0xe6eff4, 0, 0.05, 0, 1.0, 0.15, { seg: 18, tag: 0.5 }); k.ball(0x7d8e9b, 0, 0.35, 0, 0.42, 0.62, 0.42, { seg: 11 }); k.ball(0x7d8e9b, 0.08, 0.92, 0, 0.36, 0.33, 0.36, { seg: 11, tip: 0x9babb6 }); for (const s of [-1, 1]) { k.ball(0xdfe4e4, 0.38, 0.84, s * 0.1, 0.13, 0.1, 0.12, { seg: 7, shade: 0 }); k.ball(0x231a18, 0.33, 1.02, s * 0.17, 0.065, 0.08, 0.06, { seg: 6 }); } k.ball(0x33292a, 0.48, 0.92, 0, 0.06, 0.05, 0.07, { seg: 6 }); };
const meerkat = (k: Kit): void => { k.disc(0x7d5a3c, 0, 0.03, 0, 0.42, 0.42, { seg: 14, tag: 0.5 }); k.ring(0xd9b27f, 0, 0.04, 0, 0.5, 0.13, { seg: 14, tag: 0.5 }); k.ball(0xb98d5c, 0, 0.35, 0, 0.2, 0.5, 0.2, { seg: 9 }); k.ball(0xead3a8, 0.09, 0.35, 0, 0.14, 0.4, 0.14, { seg: 8 }); k.ball(0xc39a68, 0.05, 0.92, 0, 0.21, 0.17, 0.18, { seg: 9 }); k.ball(0xc39a68, 0.24, 0.88, 0, 0.1, 0.07, 0.07, { seg: 7 }); for (const s of [-1, 1]) { k.ball(0x4a3426, 0.16, 0.96, s * 0.11, 0.06, 0.05, 0.05, { seg: 6 }); k.ball(0x8a6442, -0.04, 1.04, s * 0.16, 0.05, 0.06, 0.05, { seg: 5 }); } k.ball(0x2b1d14, 0.34, 0.9, 0, 0.03, 0.03, 0.03, { seg: 5 }); };
const tumble = (k: Kit): void => { for (let i = 0; i < 6; i++) k.ring(i % 2 ? 0xa8854f : 0xc2a066, 0, 0, 0, 0.42, 0.035, { rx: i * 0.9, rz: i * 1.7, seg: 10 }); };
const gull = (k: Kit): void => k.solidGull();
const snail = (k: Kit): void => { k.ball(0xb9a283, 0, 0.08, 0, 0.42, 0.08, 0.14, { seg: 8 }); k.ball(0x9c6b4c, -0.08, 0.27, 0, 0.24, 0.24, 0.16, { seg: 10, tip: 0xd0a070 }); k.ring(0xd9b88c, -0.08, 0.27, 0, 0.15, 0.04, { rx: 1.57, seg: 10 }); for (const s of [-1, 1]) { k.tube(0xb9a283, 0.32, 0.1, s * 0.06, 0.02, 0.02, 0.25, { rz: -0.4, seg: 4 }); k.ball(0x4a3a30, 0.42, 0.33, s * 0.06, 0.035, 0.035, 0.035, { seg: 5 }); } };

const LIFE: Record<BiomeId, Critter[]> = {
  clover: [{ motion: 'fly', n: 14, size: 0.85, make: butterfly(0xf0dfb8, 0xd99a72), speed: 1, height: 1.7 }, { motion: 'fly', n: 14, size: 0.85, make: bee, speed: 1.7, height: 1.2 }, { motion: 'crawl', n: 8, size: 0.75, make: snail, speed: 0.12 }],
  dunes: [{ motion: 'crawl', n: 12, size: 1, make: lizard(0x9c7a58, 0xc9a47a), speed: 1 }, { motion: 'roll', n: 10, size: 1.1, make: tumble }, { motion: 'peek', n: 12, size: 1, make: meerkat }],
  floe: [{ motion: 'crawl', n: 12, size: 1, make: penguin, rim: true, speed: 0.5 }, { motion: 'peek', n: 11, size: 1, make: seal }, { motion: 'glide', n: 3, size: 1.5, make: gull, speed: 0.8 }],
  hollow: [{ motion: 'fly', n: 16, size: 0.75, make: butterfly(0xcfc6a8, 0x9fb594), speed: 0.8, height: 1.6 }, { motion: 'crawl', n: 12, size: 0.85, make: snail, speed: 0.14 }],
  tidepool: [{ motion: 'crawl', n: 16, size: 0.95, make: crab, speed: 0.8 }, { motion: 'glide', n: 6, size: 1.5, make: gull, speed: 1 }],
  ember: [{ motion: 'crawl', n: 12, size: 1, make: lizard(0x5e4a4d, 0xc07648), speed: 0.9 }, { motion: 'fly', n: 10, size: 0.7, make: butterfly(0xe0a05c, 0xa85c44), speed: 1.1, height: 2 }],
};
const MOVE: Record<Motion, string> = {
  fly: `float T = uTime * iB.x + iA.z * 60.0; vec2 c0 = way(T), c1 = way(T + 0.12); vec2 d = normalize(c1 - c0 + 1e-5); float hop = iB.y + 0.45 * sin(T * 2.3) + 0.2 * sin(T * 5.1);
    if (aFx.w > 0.75) { float f = sin(uTime * (16.0 + 10.0 * iB.x) + iA.z * 50.0) * 0.95 + 0.25; p = vec3(p.x, abs(p.z) * sin(f), p.z * cos(f)); }
    base = vec3(iA.x + c0.x, hop, iA.y + c0.y); dir = d;`,
  crawl: `float T = uTime * 0.42 + iA.z * 40.0, k = floor(T), s = k + smoothstep(0.0, 0.55, fract(T)), mv = smoothstep(0.0, 0.05, fract(T)) * smoothstep(0.6, 0.5, fract(T)); s *= iB.x * 0.9;
    vec2 at0, at1;
    if (iB.z > 0.5) { float a0 = iA.z * 6.283 + s * 0.05, rr = ${(R + 2.6).toFixed(1)} + sin(iA.z * 80.0) * 0.3; at0 = vec2(cos(a0), sin(a0)) * rr; at1 = vec2(cos(a0 + 0.01), sin(a0 + 0.01)) * rr; } else { at0 = iA.xy + way(s) * 0.8; at1 = iA.xy + way(s + 0.05) * 0.8; }
    vec2 d = normalize(at1 - at0 + 1e-5), fl = at0 - uPlayer; float fd = length(fl), scare = smoothstep(5.5, 1.0, fd) * (1.0 - iB.z); at0 += fl / (fd + 0.01) * scare * 3.2; d = normalize(mix(d, fl / (fd + 0.01), scare));
    if (aFx.w > 0.75) p.y += max(0.0, sin(uTime * 26.0 + p.x * 20.0 + sign(p.z) * 1.57)) * 0.09 * max(mv, scare);
    if (iB.z > 0.5) { float w = sin(uTime * 9.0 + iA.z * 9.0) * 0.14 * mv; p.z += p.y * w; }
    base = vec3(at0.x, iB.z > 0.5 ? 0.72 : 0.0, at0.y); dir = d;`,
  peek: `float T = uTime * 0.13 + iA.z * 20.0, up = smoothstep(0.1, 0.16, fract(T)) * smoothstep(0.85, 0.8, fract(T)) * smoothstep(5.0, 8.5, length(iA.xy - uPlayer));
    if (aFx.w < 0.25) { p.y = max(p.y - (1.0 - up) * 1.35, -0.4); if (p.y < 0.0) p.xz *= 0.2; } float a = iA.z * 6.3 + 0.7 * sin(uTime * 0.6 + iA.z * 9.0) * (aFx.w < 0.25 ? 1.0 : 0.0); base = vec3(iA.x, 0.0, iA.y); dir = vec2(cos(a), sin(a));`,
  glide: `float a = uTime * 0.09 * iB.x * (iA.z > 0.5 ? 1.0 : -1.0) + iA.z * 40.0, rr = 16.0 + 34.0 * fract(iA.z * 7.0); vec2 c = iA.xy * 0.4; base = vec3(c.x + cos(a) * rr, 0.06, c.y + sin(a) * rr); dir = vec2(-sin(a), cos(a)) * (iA.z > 0.5 ? 1.0 : -1.0);
    p.z *= 0.88 + 0.12 * sin(uTime * 2.2 + iA.z * 30.0) * step(0.2, sin(uTime * 0.31 + iA.z * 9.0));`,
  roll: `float T = uTime * (2.4 + iA.z * 1.6); vec2 wd = normalize(vec2(0.9, 0.42)); float along = mod(dot(iA.xy, wd) + T + ${R.toFixed(1)}, ${(R * 2).toFixed(1)}) - ${R.toFixed(1)}, side = dot(iA.xy, vec2(-wd.y, wd.x)) * 0.8 + sin(T * 0.3 + iA.z * 9.0) * 2.0;
    float g = -T * 2.0; p = vec3(cos(g) * p.x - sin(g) * p.y, sin(g) * p.x + cos(g) * p.y, p.z); n = vec3(cos(g) * n.x - sin(g) * n.y, sin(g) * n.x + cos(g) * n.y, n.z); base = vec3(wd.x * along - wd.y * side, 0.45 + 0.7 * abs(sin(T * 0.9 + iA.z * 5.0)), wd.y * along + wd.x * side); if (length(base.xz) > ${(R - 1).toFixed(1)}) p *= 0.0; dir = wd;`,
};
/** Small animals. The CPU places them once; the vertex shader does the rest. */
export function makeLife(id: BiomeId, quality: Quality, rng: Rng, u: WorldUniforms, zones: readonly Zone[], parent: THREE.Group, trash: { dispose(): void }[]): void {
  for (const c of LIFE[id]) {
    const kit = new Kit(); c.make(kit); const baked = kit.bake(), g = new THREE.InstancedBufferGeometry(), n = Math.max(3, Math.round(c.n * Math.min(1, quality.props * 1.2)));
    g.index = baked.index; for (const name of ['position', 'normal', 'color', 'aFx']) g.setAttribute(name, baked.getAttribute(name));
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let t = 0; t < 12; t++) { const an = rng.range(0, 6.283), r = (R - 7) * Math.sqrt((i + rng.next()) / n); x = Math.cos(an) * r; y = Math.sin(an) * r; if (c.motion !== 'peek' || zones.every((z) => (z.x - x) ** 2 + (z.y - y) ** 2 > (z.r + 1.6) ** 2)) break; } a.set([x, y, rng.next(), c.size * rng.range(0.85, 1.15)], i * 4); b.set([(c.speed ?? 1) * rng.range(0.85, 1.15), c.height ?? 0, c.rim ? 1 : 0, 0], i * 4); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    const shade = c.motion === 'glide', m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: shade, opacity: shade ? 0.15 : 1, depthWrite: !shade, side: c.motion === 'fly' ? THREE.DoubleSide : THREE.FrontSide });
    m.customProgramCacheKey = () => 'life-' + c.motion;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aFx; attribute vec4 iA; attribute vec4 iB; uniform float uTime; uniform vec2 uPlayer; vec3 cP; vec3 cN;
        vec2 way(float t) { float s = iA.z * 30.0; return vec2(sin(t * 0.31 + s) * 4.2 + sin(t * 0.83 + s * 2.0) * 1.7, cos(t * 0.27 + s * 1.3) * 4.2 + cos(t * 0.71 + s * 0.7) * 1.9); }
        void critter() { vec3 p = position, n = normal, base; vec2 dir; ${MOVE[c.motion]}
          p *= iA.w; cP = vec3(dir.x * p.x - dir.y * p.z, p.y, dir.y * p.x + dir.x * p.z) + base; cN = vec3(dir.x * n.x - dir.y * n.z, n.y, dir.y * n.x + dir.x * n.z); }`)
        .replace('#include <beginnormal_vertex>', 'critter(); vec3 objectNormal = cN;').replace('#include <begin_vertex>', 'vec3 transformed = cP;').replace('#include <color_vertex>', KIT_COLOR);
    };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = shade ? 4 : 0; parent.add(mesh); trash.push(g, m, baked);
  }
}

// ---------------------------------------------------------------- things in the air
/** kind: 0 seed fluff, 1 flake, 2 petal or leaf, 3 glow, 4 streak, 5 drop, 6 ash */
interface Mote { n: number; kind: number; color: number; color2: number; size: number; fall: number; wind: [number, number]; wobble: number; glow: number; alpha: number }
const AIR: Record<BiomeId, Mote> = {
  clover: { n: 46, kind: 0, color: 0xfffaf0, color2: 0xfff2d6, size: 0.19, fall: 0.12, wind: [0.9, 0.35], wobble: 1, glow: 0, alpha: 0.85 },
  dunes: { n: 70, kind: 4, color: 0xffedcb, color2: 0xf6d9a8, size: 0.09, fall: 0.05, wind: [9, 4], wobble: 0.6, glow: 0, alpha: 0.4 },
  floe: { n: 60, kind: 1, color: 0xffffff, color2: 0xe9f5ff, size: 0.13, fall: 0.5, wind: [0.8, 0.3], wobble: 0.8, glow: 0, alpha: 0.8 },
  hollow: { n: 70, kind: 3, color: 0xffd772, color2: 0xb9f08a, size: 0.2, fall: -0.04, wind: [0.25, 0.1], wobble: 2.2, glow: 1, alpha: 0.95 },
  tidepool: { n: 34, kind: 3, color: 0xffffff, color2: 0xd8fff6, size: 0.1, fall: -0.25, wind: [0.5, 0.2], wobble: 0.7, glow: 0.6, alpha: 0.55 },
  ember: { n: 80, kind: 3, color: 0xffa24a, color2: 0xff6a2c, size: 0.13, fall: -1.1, wind: [0.7, 0.25], wobble: 0.9, glow: 1, alpha: 0.95 },
};
const FALLING: Partial<Record<BiomeLook['weather'], Mote>> = {
  drizzle: { n: 170, kind: 5, color: 0xe4f1fb, color2: 0xcfe2f0, size: 0.05, fall: 17, wind: [1.5, 0.6], wobble: 0, glow: 0, alpha: 0.42 },
  petals: { n: 110, kind: 2, color: 0xf4c3bd, color2: 0xf9e2d2, size: 0.17, fall: 0.85, wind: [1.5, 0.7], wobble: 1.4, glow: 0, alpha: 0.95 },
  snow: { n: 210, kind: 1, color: 0xffffff, color2: 0xf0f8ff, size: 0.14, fall: 1.5, wind: [0.9, 0.4], wobble: 0.9, glow: 0, alpha: 0.9 },
  ash: { n: 130, kind: 6, color: 0xd8ccc8, color2: 0xa99a98, size: 0.12, fall: 0.8, wind: [0.9, 0.3], wobble: 1, glow: 0, alpha: 0.75 },
  mist: { n: 40, kind: 0, color: 0xffffff, color2: 0xf0f4f8, size: 0.1, fall: 0.05, wind: [0.6, 0.2], wobble: 0.8, glow: 0, alpha: 0.5 },
};
/** Fluff, sparks, fireflies and weather: billboards that wrap around the camera, one draw call. */
export function makeAir(id: BiomeId, look: BiomeLook, quality: Quality, rng: Rng, u: WorldUniforms, box = 46): { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; center: THREE.Vector2 } {
  const list = [AIR[id], FALLING[look.weather]].filter((m): m is Mote => !!m), total = list.reduce((s, m) => s + Math.round(m.n * quality.particles), 0), a = new Float32Array(total * 4), b = new Float32Array(total * 4), c = new Float32Array(total * 4), d = new Float32Array(total * 4), col = new THREE.Color();
  let i = 0;
  for (const m of list) for (let j = Math.round(m.n * quality.particles); j > 0; j--, i++) {
    a.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4); b.set([m.wind[0], -m.fall, m.wind[1], m.wobble], i * 4);
    let hex = rng.next() < 0.5 ? m.color : m.color2; if (id === 'hollow' && m.kind === 2) hex = rng.next() < 0.5 ? 0xc98a4e : 0xb5653f; if (id === 'dunes' && m.kind === 2) hex = rng.next() < 0.5 ? 0xe79a86 : 0xf4e2c0;
    col.setHex(hex); c.set([col.r, col.g, col.b, m.alpha], i * 4); d.set([m.size * rng.range(0.7, 1.35), m.kind, m.glow, 0], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [n, v] of [['mA', a], ['mB', b], ['mC', c], ['mD', d]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(v, 4)); g.instanceCount = total;
  const center = new THREE.Vector2(), mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: u.uTime, uAt: { value: center }, uBox: { value: box }, uDim: { value: look.hour === 'night' ? 0.62 : 0.95 } },
    vertexShader: `attribute vec4 mA; attribute vec4 mB; attribute vec4 mC; attribute vec4 mD; uniform float uTime; uniform vec2 uAt; uniform float uBox; varying vec2 q; varying vec4 c; flat varying float kind; varying float glow;
      void main() { kind = mD.y; c = mC; glow = mD.z; q = position.xy; vec3 v = mB.xyz * (0.75 + 0.5 * mA.w); float H = 9.0, t = uTime;
        vec3 p = vec3(mA.x * uBox, mA.y * H, mA.z * uBox) + v * t; p.x += sin(t * 0.9 + mA.w * 40.0) * mB.w; p.z += cos(t * 0.7 + mA.w * 70.0) * mB.w; p.y += sin(t * 1.1 + mA.w * 20.0) * mB.w * 0.3;
        vec2 lo = uAt - uBox * 0.5; p.xz = lo + mod(p.xz - lo, uBox); p.y = mod(p.y, H); float fade = smoothstep(0.0, 1.2, p.y) * smoothstep(H, H - 1.5, p.y); if (kind == 5.0) fade = 1.0; vec2 e = abs(p.xz - uAt) / (uBox * 0.5); fade *= smoothstep(1.0, 0.85, max(e.x, e.y)); p.y += 0.15;
        float s = mD.x; if (kind == 3.0) fade *= 0.35 + 0.65 * smoothstep(-0.2, 0.7, sin(t * (1.2 + mA.w * 1.7) + mA.x * 50.0));
        c.a *= fade; vec4 mv = viewMatrix * vec4(p, 1.0);
        if (kind == 4.0 || kind == 5.0) { vec3 dv = normalize((viewMatrix * vec4(v, 0.0)).xyz); vec2 ax = normalize(dv.xy + 1e-5); float l = kind == 5.0 ? 0.55 : 1.1; mv.xy += ax * q.y * l + vec2(-ax.y, ax.x) * q.x * s; }
        else { float r = kind == 2.0 || kind == 6.0 ? t * (1.0 + mA.w * 2.0) + mA.x * 30.0 : mA.x * 30.0 + t * 0.4; vec2 z = q * s * (kind == 3.0 ? 2.2 : 1.0); if (kind == 2.0) z.y *= 0.35 + 0.65 * abs(sin(t * 2.0 + mA.w * 30.0)); mv.xy += vec2(cos(r) * z.x - sin(r) * z.y, sin(r) * z.x + cos(r) * z.y); }
        gl_Position = projectionMatrix * mv; if (c.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `uniform float uDim; varying vec2 q; varying vec4 c; flat varying float kind; varying float glow;
      void main() { float d = length(q), a;
        if (kind == 0.0) { float g = atan(q.y, q.x); a = max(smoothstep(0.28, 0.2, d), smoothstep(1.0, 0.6, d) * (0.35 + 0.65 * smoothstep(0.55, 0.9, abs(cos(g * 5.0))))); }
        else if (kind == 1.0) a = smoothstep(1.0, 0.35, d);
        else if (kind == 2.0) a = smoothstep(1.0, 0.9, length(vec2(q.x, abs(q.y) + 0.45)));
        else if (kind == 3.0) a = smoothstep(0.36, 0.26, d) + 0.42 * pow(max(0.0, 1.0 - d), 2.0);
        else if (kind == 4.0 || kind == 5.0) a = smoothstep(1.0, 0.0, abs(q.y)) * smoothstep(1.0, 0.4, abs(q.x));
        else a = smoothstep(1.0, 0.8, abs(q.x) + abs(q.y) * 0.8);
        a = min(a, 1.0) * c.a; if (a < 0.01) discard; vec3 k = c.rgb * mix(uDim, 1.0, glow); if (kind == 3.0) k = mix(k, vec3(1.0, 0.98, 0.9), 0.6 * smoothstep(0.3, 0.1, d));
        gl_FragColor = vec4(k, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - glow * 0.75)); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, center };
}
