import * as THREE from 'three';
import type { ZoneKind } from '@snake/content';
import { Rng, type Zone } from '@snake/sim';
import type { Quality } from '../quality.ts';
import { Kit } from './kit.ts';
import type { BiomeLook } from './looks.ts';
import { propMaterial, type WorldUniforms } from './mats.ts';
import { around } from './props.ts';

const CAP = 24, KINDS: readonly ZoneKind[] = ['grass', 'vent', 'ice', 'puff', 'current', 'geyser'], TAU = Math.PI * 2;
const PUFF_REST = 13;

/** Floor paint of every zone kind. l = offset from the middle in world units, d = 0 middle .. 1 edge, T = timer. The wobble of the edge averages out to the true radius. */
const DECAL = /* glsl */ `
  vec2 l = vL * vZ.z; float R = vZ.z, T = vT.y; vec2 w = vZ.xy + l; vec4 a = nz(w, 40.0), b = nz(w, 14.0);
  float raw = length(vL), d = raw + (b.b - 0.5) * 0.13 + (a.b - 0.5) * 0.07, an = atan(l.y, l.x), in1 = smoothstep(1.0, 0.975, d), A = 0.0; vec3 c = vec3(0.0); int kind = int(vZ.w + 0.5);
  zRough = 0.9; zGlow = vec3(0.0);
  if (kind == 0) { // tall grass: a shaded bed with a feathered border
    float hair = nz(vec2(an * 9.0, raw * 5.0), 9.0).a; float e = d + (hair - 0.5) * 0.16; c = zA * (0.62 + 0.3 * b.r + 0.12 * nz(w, 4.0).b); A = smoothstep(1.02, 0.94, e) * 0.86;
  } else if (kind == 1) { // wind vent: spiral streaks racing outwards from a dark mouth
    float s1 = an / 6.28318 * 4.0 + log(raw + 0.06) * 1.25, sp = abs(fract(s1 - uTime * 1.1) - 0.5) * 2.0, s2 = abs(fract(s1 * 2.0 + 0.3 - uTime * 2.6) - 0.5) * 2.0;
    c = zA * (0.9 + 0.12 * b.r); float str = smoothstep(0.62, 0.86, sp) * smoothstep(0.1, 0.35, raw) * smoothstep(1.0, 0.72, raw), thin = smoothstep(0.8, 0.94, s2) * smoothstep(0.25, 0.5, raw) * smoothstep(1.0, 0.8, raw);
    c = mix(c, vec3(1.0, 0.95, 0.83), max(str * 0.72, thin * 0.8)); c = mix(c, zB, smoothstep(0.17, 0.14, raw)); c = mix(c, zB * 1.7, line(abs(raw - 0.17), 0.018)); c = mix(c, vec3(1.0, 0.95, 0.83), line(abs(d - 0.96), 0.018) * 0.7); A = in1 * 0.9;
  } else if (kind == 2) { // ice: glossy blue with cracks and a frosted border
    vec4 k = cl(w + (a.rg - 0.5) * 3.0, 2.9), k2 = cl(w * 1.3 + 7.0, 1.2); c = mix(vec3(0.17, 0.42, 0.62), vec3(0.32, 0.62, 0.78), smoothstep(0.3, 0.7, a.r) * 0.7 + 0.3 * k.g);
    float cr = line(k.r, 0.05) * (0.3 + 0.6 * step(0.35, fract(k.g * 7.0))); c = mix(c, vec3(0.92, 0.98, 1.0), cr * 0.85); c = mix(c, vec3(0.8, 0.94, 1.0), line(k2.r, 0.06) * 0.16 * step(0.6, k.g));
    float gl = sin(dot(w, vec2(0.55, -0.4)) + a.g * 7.0); c += vec3(0.1, 0.13, 0.14) * smoothstep(0.86, 0.99, gl); float frost = smoothstep(0.8, 1.0, d + (b.g - 0.5) * 0.1); c = mix(c, vec3(0.93, 0.98, 1.0), frost * 0.9); zRough = mix(0.07, 0.8, frost); A = in1 * mix(0.94, 0.85, frost) * vT.z;
  } else if (kind == 3) { // lantern cap: a ring of light where the bump counts
    float ready = T <= 0.0 ? 1.0 : 0.35 * (1.0 - T / 13.0); c = zA * (0.6 + 0.3 * b.r); A = in1 * 0.8;
    float ring = line(abs(raw - 0.74), 0.028) * step(0.36, fract(an / 6.28318 * 16.0 + uTime * 0.05)); zGlow += vec3(1.0, 0.66, 0.26) * (ring * (0.25 + 0.75 * ready) + 0.32 * ready * smoothstep(1.0, 0.45, raw)); A = max(A, ring);
    c *= 1.0 - 0.5 * smoothstep(0.75, 0.4, length(vL + uSun * 0.16));
  } else if (kind == 4) { // current: foam lines and chevrons running along the angle
    vec2 dir = vec2(cos(vT.x), sin(vT.x)); float f = dot(l, dir), s = dot(l, vec2(-dir.y, dir.x)); c = mix(vec3(0.08, 0.36, 0.4), vec3(0.2, 0.54, 0.54), smoothstep(0.35, 0.65, a.r) * 0.6 + smoothstep(0.55, 1.0, d) * 0.6);
    vec4 k = cl(vec2(f * 0.6 - uTime * 1.6, s) + (b.rg - 0.5) * 2.0, 1.5); c += 0.09 * line(k.r, 0.07);
    float st = nz(vec2(f * 0.16 - uTime * 0.72, s * 1.05), 9.0).b; float ln = smoothstep(0.6, 0.66, st) * smoothstep(0.98, 0.7, raw); c = mix(c, vec3(0.62, 0.86, 0.84), ln * 0.6);
    float ch = abs(s) / R; float cv = abs(fract((f + abs(s) * 0.75) / 3.3 - uTime * 1.27) - 0.5); c = mix(c, vec3(0.97, 1.0, 0.97), line(cv, 0.085) * smoothstep(0.42, 0.36, ch) * smoothstep(0.92, 0.7, raw) * 0.85);
    float lace = line(abs(d - 0.955 + 0.012 * sin(uTime * 1.3 + an * 5.0)), 0.02 + 0.02 * b.g); c = mix(c, vec3(0.98, 1.0, 0.97), lace); zRough = 0.4; A = smoothstep(1.0, 0.98, d) * 0.92;
  } else { // geyser: scorched rock, joints light up as it gets ready
    float up = clamp(1.0 - T / 2.0, 0.0, 1.0), beat = 0.5 + 0.5 * sin(uTime * (5.0 + 16.0 * up)), after = smoothstep(9.4, 11.0, T); vec4 k = cl(w + (b.rg - 0.5), 1.35); c = zA * (0.5 + 0.35 * k.g) * (0.8 + 0.3 * smoothstep(0.0, 0.4, k.r)); A = in1 * 0.92;
    float heat = 0.16 + up * (0.75 + 0.35 * beat) + after * 0.8; zGlow += mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.42, 0.06), up) * (line(k.r, 0.1) * heat * smoothstep(1.0, 0.7, d) + up * up * (0.3 + 0.35 * beat) * smoothstep(0.9, 0.1, raw)); zGlow += vec3(1.0, 0.62, 0.22) * line(abs(raw - 0.95), 0.022) * (0.12 + up * beat);
  }`;

interface Prop3D { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; z: THREE.InstancedBufferAttribute; t: THREE.InstancedBufferAttribute; count: number }
/** Models are built for a zone of radius 1. `phase` tells copies inside one model apart, `tag` picks the moving parts. */
const MODELS: Partial<Record<ZoneKind, { build: (k: Kit, look: BiomeLook) => void; vertex: string; glow?: string }>> = {
  vent: {
    build: (k) => {
      around(3, 0.95, (x, z, a, i) => { k.phase = i / 3; k.tube(0xf1e4c6, x, 0, z, 0.013, 0.018, 0.34, { seg: 5 }); for (let j = 0; j < 4; j++) { const b = (j / 4) * TAU; k.at(x, 0.34, z, -a, 1, () => k.ball(j % 2 ? 0xc9705a : 0xf1e4c6, 0.035, Math.sin(b) * 0.075, Math.cos(b) * 0.075, 0.012, 0.05, 0.085, { rx: -b + 0.5, seg: 6, tag: 1, shade: 0 })); } k.ball(0xe2b45c, x * 1.04, 0.34, z * 1.04, 0.025, 0.025, 0.025, { seg: 6 }); });
      for (let i = 0; i < 5; i++) { k.phase = i / 5 + 0.02; for (let j = 0; j < 9; j++) { const a = j * 0.13, w = Math.sin(((j + 0.5) / 9) * Math.PI); k.ball(0xfff3d9, Math.cos(a), 0, Math.sin(a), 0.05, 0.012 + 0.012 * w, 0.028 * w + 0.004, { ry: -a + 1.57, seg: 5, tag: 0.5, shade: 0 }); } }
    },
    vertex: `float R = iZ.z; if (aFx.w > 0.75) { float a = floor(aFx.z * 3.0 + 0.5) * 2.0944; vec3 hub = vec3(cos(a) * 0.95, 0.34, sin(a) * 0.95), tn = vec3(-sin(a), 0.0, cos(a)); vec3 o = transformed - hub; float u = dot(o, tn), v = o.y, g = uTime * 7.0 + a; transformed = hub + o - tn * u - vec3(0.0, v, 0.0) + tn * (cos(g) * u - sin(g) * v) + vec3(0.0, sin(g) * u + cos(g) * v, 0.0); }
      else if (aFx.w > 0.25) { float q = fract(uTime * 0.55 + aFx.z), a = q * 5.5 + aFx.z * 40.0, rr = 0.22 + 0.72 * q, th = sin(q * 3.14159); vec2 o = transformed.xz; float len = length(o); o = o / len * (rr + (len - 1.0) * th); transformed = vec3(cos(a) * o.x - sin(a) * o.y, transformed.y * th + 0.04 + 0.16 * q, sin(a) * o.x + cos(a) * o.y); }
      transformed = transformed * R + vec3(iZ.x, 0.0, iZ.y);`,
  },
  ice: {
    build: (k) => { const r = new Rng(5); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r.range(-0.2, 0.2), n = i % 3 === 0 ? 3 : 1; for (let j = 0; j < n; j++) k.gem(j % 2 ? 0x9fd0e6 : 0xb9e0ef, Math.cos(a + j * 0.09) * 0.99, -0.02, Math.sin(a + j * 0.09) * 0.99, r.range(0.018, 0.034), r.range(0.07, 0.17), { rx: r.range(-0.3, 0.3), rz: r.range(-0.4, 0.4), tip: 0xe9f8fd }); k.dome(0xeaf3f7, Math.cos(a + 0.3) * 1.0, -0.01, Math.sin(a + 0.3) * 1.0, r.range(0.05, 0.1), 0.035, 0.05, { ry: -a, seg: 8 }); } },
    vertex: 'float g = iT.z; transformed = vec3(transformed.x, transformed.y * g, transformed.z) * iZ.z + vec3(iZ.x, 0.0, iZ.y);',
  },
  puff: {
    build: (k) => {
      k.lathe(0xe2d2b2, 'zstem', [[0.24, 0], [0.17, 0.14], [0.16, 0.34], [0.2, 0.46]], 0, 0, 0, 1, { seg: 14, shade: 0.4 }); k.lathe(0xc9744a, 'zcap', [[0.16, 0.36], [0.56, 0.34], [0.64, 0.42], [0.6, 0.6], [0.42, 0.78], [0.18, 0.86], [0, 0.87]], 0, 0, 0, 1, { seg: 24, shade: 0.3, tip: 0xe39a62, glow: 0.16 });
      around(7, 0.44, (x, z, _a, i) => k.ball(0xffe7b8, x * (i % 2 ? 1 : 1.2), i % 2 ? 0.755 : 0.62, z * (i % 2 ? 1 : 1.2), 0.085, 0.045, 0.085, { glow: 1, seg: 8, shade: 0 })); k.ball(0xffe7b8, 0.03, 0.865, 0.03, 0.11, 0.035, 0.11, { glow: 1, seg: 10, shade: 0 }); around(10, 0.6, (x, z, _a, i) => { if (i % 2) k.ball(0xffd08a, x, 0.27, z, 0.035, 0.05, 0.035, { glow: 1, seg: 6, shade: 0 }); });
      around(5, 0.9, (x, z, a, i) => { const s = 0.7 + (i % 3) * 0.25; k.tube(0xe2d2b2, x, 0, z, 0.02 * s, 0.028 * s, 0.09 * s, { seg: 5 }); k.dome(0xb8694a, x, 0.075 * s, z, 0.07 * s, 0.05 * s, 0.07 * s, { seg: 8, tip: 0xe0a070, ry: a }); }, 0.3);
    },
    vertex: `float T = iT.y, since = ${PUFF_REST.toFixed(1)} - T, full = T <= 0.0 ? 1.0 : 0.0, sq = full > 0.5 ? 1.0 + 0.035 * sin(uTime * 2.4 + iT.w) : mix(0.34, 0.86, smoothstep(0.5, 13.0, since)) + exp(-since * 3.2) * sin(since * 20.0) * 0.28 - exp(-since * 14.0) * 0.1;
      if (length(position.xz) < 0.78) { transformed.y *= sq; transformed.xz *= 1.0 + (1.0 - sq) * 0.42; } vFx.x *= mix(0.12 + 0.3 * clamp(since / 13.0, 0.0, 1.0), 1.0 + 0.15 * sin(uTime * 2.4 + iT.w), full); transformed = transformed * iZ.z + vec3(iZ.x, 0.0, iZ.y);`,
  },
  current: {
    build: (k) => { for (let i = 0; i < 4; i++) { k.phase = (i + 0.5) / 4; const c = [0xf4ead4, 0xe6b7a2, 0xf4ead4, 0xf0d59a][i]!; k.solidBoat(c); } },
    vertex: `float id = aFx.z, la = (fract(id * 2.37 + iT.w) - 0.5) * 1.15, ch = sqrt(max(0.05, 0.9 - la * la)), q = fract(uTime * 4.2 / (2.0 * iZ.z * ch) + id * 1.7 + iT.w), al = (q * 2.0 - 1.0) * ch, s = smoothstep(0.0, 0.1, q) * smoothstep(1.0, 0.9, q); vec2 dv = vec2(cos(iT.x), sin(iT.x));
      vec3 o = transformed * s * 1.15; float ro = 0.14 * sin(uTime * 3.0 + id * 30.0); o.y += o.z * ro + 0.05; vec2 at0 = (dv * al + vec2(-dv.y, dv.x) * la) * iZ.z; transformed = vec3(dv.x * o.x - dv.y * o.z, o.y, dv.y * o.x + dv.x * o.z) + vec3(iZ.x + at0.x, 0.03 * sin(uTime * 3.7 + id * 9.0), iZ.y + at0.y);`,
  },
  geyser: {
    build: (k) => {
      const r = new Rng(9); k.lathe(0x5a4649, 'zvent', [[0.5, -0.02], [0.4, 0.09], [0.3, 0.17], [0.23, 0.185], [0.19, 0.13], [0.17, 0.03]], 0, 0, 0, 1, { seg: 14, lump: 0.05, shade: 0.35, tip: 0x8d6f68 }); k.disc(0xff7a1e, 0, 0.07, 0, 0.2, 0.2, { seg: 14, glow: 1 });
      around(8, 0.47, (x, z, a) => k.rock(r.next() > 0.5 ? 0x5c4a4e : 0x6d5759, x * r.range(0.95, 1.2), 0.02, z * r.range(0.95, 1.2), r.range(0.08, 0.13), r.range(0.06, 0.1), r.range(0.08, 0.12), { ry: a, shade: 0.4, tip: 0x92787a })); around(9, 0.95, (x, z, a) => k.rock(0x5c4a4e, x, 0, z, r.range(0.035, 0.06), 0.035, 0.05, { ry: a, tip: 0x8a7072 }), 0.2);
      for (let i = 0; i < 6; i++) { k.phase = i / 6 + 0.02; k.ball(0xd9bfb2, 0, 0, 0, 0.15, 0.13, 0.15, { seg: 9, tag: 0.5, shade: 0.35 }); }
    },
    vertex: `float up = clamp(1.0 - iT.y / 2.0, 0.0, 1.0), after = smoothstep(9.8, 11.0, iT.y); if (aFx.w > 0.25) { float q = fract(uTime * (0.45 + 0.5 * up) + aFx.z), k = sin(q * 3.14159) * (0.42 + 0.6 * max(up, after)); transformed = transformed * k + vec3(sin(aFx.z * 40.0) * 0.3 * (0.3 + q) + q * q * 0.35, 0.14 + q * (0.45 + 0.6 * max(up, after)), cos(aFx.z * 40.0) * 0.26 * (0.3 + q)); }
      else { transformed.y *= 1.0 + up * 0.16 * sin(uTime * 30.0); vFx.x *= 0.45 + 1.6 * up + after; } transformed = transformed * iZ.z + vec3(iZ.x, 0.0, iZ.y);`,
  },
};

/** Draws every zone of a round. Positions and timers are read from the sim each frame; models are made the first time a kind shows up. */
export class ZoneRenderer {
  private readonly parent: THREE.Group; private readonly look: BiomeLook; private readonly u: WorldUniforms; private readonly quality: Quality;
  private readonly z = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); private readonly t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly decal: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>; private readonly props = new Map<ZoneKind, Prop3D>();
  private grass: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material> | null = null; private grassKey = 0;
  /** clumps of each grass zone: zone index -> range in `clumps`; only zones near the view are sent to the GPU */
  private clumps = new Float32Array(0); private ranges: { x: number; y: number; r: number; from: number; to: number }[] = []; private near = -1;
  constructor(parent: THREE.Group, look: BiomeLook, u: WorldUniforms, quality: Quality) {
    this.parent = parent; this.look = look; this.u = u; this.quality = quality;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.z.setUsage(THREE.DynamicDrawUsage); this.t.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iZ', this.z); g.setAttribute('iT', this.t); g.instanceCount = 0;
    const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -1 }), lin = (h: number): { value: THREE.Color } => ({ value: new THREE.Color(h) });
    const own = { zA: lin(look.ground[2]), zB: lin(look.cliff) };
    m.customProgramCacheKey = () => 'zone-decal';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, own);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iZ; attribute vec4 iT; varying vec2 vL; flat varying vec4 vZ; flat varying vec4 vT;').replace('#include <begin_vertex>', 'vL = position.xz * 1.12; vZ = iZ; vT = iT; vec3 transformed = vec3(iZ.x + vL.x * iZ.z, 0.028, iZ.y + vL.y * iZ.z);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 zA; uniform vec3 zB; uniform float uTime; uniform vec2 uSun; uniform sampler2D uNoise; uniform sampler2D uCells; varying vec2 vL; flat varying vec4 vZ; flat varying vec4 vT; float zRough; vec3 zGlow;
        vec4 nz(vec2 p, float t) { return texture2D(uNoise, p / t); } vec4 cl(vec2 p, float s) { return texture2D(uCells, p / (16.0 * s)); } float line(float d, float w) { float f = min(fwidth(d), 0.2) + 1e-4; return smoothstep(w + f, w - f, d); }`)
        .replace('#include <color_fragment>', `${DECAL}\n if (A < 0.01) discard; diffuseColor = vec4(c, A);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = zRough;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += zGlow;');
    };
    this.decal = new THREE.Mesh(g, m); this.decal.frustumCulled = false; this.decal.receiveShadow = true; this.decal.renderOrder = 2; parent.add(this.decal);
  }
  private model(kind: ZoneKind): Prop3D | null {
    const have = this.props.get(kind); if (have) return have;
    const def = MODELS[kind]; if (!def) return null;
    const kit = new Kit(); def.build(kit, this.look); const baked = kit.bake(), g = new THREE.InstancedBufferGeometry(); g.index = baked.index; for (const n of ['position', 'normal', 'color', 'aFx']) g.setAttribute(n, baked.getAttribute(n));
    const z = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); z.setUsage(THREE.DynamicDrawUsage); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iZ', z); g.setAttribute('iT', t);
    const m = propMaterial(this.u, { key: 'zone-' + kind, vertexHead: 'attribute vec4 iZ; attribute vec4 iT;', vertex: def.vertex, rough: kind === 'ice' ? 0.25 : 0.8 });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.parent.add(mesh);
    const p = { mesh, z, t, count: 0 }; this.props.set(kind, p); return p;
  }
  /** Tall clumps, thickest at the border so the edge of the hiding place is easy to see. */
  private growGrass(zones: readonly Zone[]): void {
    if (this.grass) { this.parent.remove(this.grass); this.grass.geometry.dispose(); } else { const m = propMaterial(this.u, { key: 'grass', doubleSide: true, vertexHead: 'attribute vec4 iG;', rough: 0.9, vertex: `
      vec2 at0 = iG.xy; float t0 = texture2D(uTrack, at0 * 0.0078125 + 0.5).r; vec2 dn = vec2(texture2D(uTrack, (at0 + vec2(1.1, 0.0)) * 0.0078125 + 0.5).r - texture2D(uTrack, (at0 - vec2(1.1, 0.0)) * 0.0078125 + 0.5).r, texture2D(uTrack, (at0 + vec2(0.0, 1.1)) * 0.0078125 + 0.5).r - texture2D(uTrack, (at0 - vec2(0.0, 1.1)) * 0.0078125 + 0.5).r);
      float ca = cos(iG.w * 6.283), sa = sin(iG.w * 6.283); transformed = vec3(ca * transformed.x - sa * transformed.z, transformed.y, sa * transformed.x + ca * transformed.z) * iG.z;
      float lie = smoothstep(0.12, 0.6, max(t0, length(dn))); float h = transformed.y; vec2 push = normalize(-dn + vec2(ca, sa) * 0.12) * lie; transformed.xz += push * h * 0.95; transformed.y = h * (1.0 - 0.62 * lie);
      transformed.xz += vec2(0.13, 0.08) * h * (sin(uTime * 1.7 + at0.x * 0.4 + at0.y * 0.25) + 0.35 * sin(uTime * 4.1 + iG.w * 30.0)); transformed += vec3(at0.x, 0.0, at0.y); vFx.y = iG.w;` }); this.grass = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m); this.grass.frustumCulled = false; this.grass.receiveShadow = true; }
    const kit = new Kit(), r = new Rng(77), g = new THREE.InstancedBufferGeometry(), at: number[] = [], [base, tip] = [new THREE.Color(this.look.ground[2]).multiplyScalar(0.72).getHex(), new THREE.Color(this.look.ground[1]).lerp(new THREE.Color(0xdbe08e), 0.16).getHex()];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + r.range(-0.3, 0.3), q = r.range(0.02, 0.26); kit.blade(i % 3 ? base : tip, Math.cos(a) * q, 0, Math.sin(a) * q, 0.22, r.range(1.15, 1.75), 0.4, { ry: Math.PI / 2 - a, tip, shade: 0.35 }, false); }
    kit.cone(0xf0dfae, 0.06, 1.5, 0.05, 0.07, 0.4, { seg: 4, shade: 0 });
    this.ranges = []; for (const z of zones) if (z.kind === 'grass') {
      const from = at.length / 4;
      const rim = Math.round(z.r * 5.2), n = Math.round(z.r * z.r * 1.75 * Math.min(1, this.quality.props + 0.1)), s = new Rng(Math.round(z.x * 91 + z.y * 37) >>> 0);
      for (let i = 0; i < rim; i++) { const a = ((i + s.range(-0.25, 0.25)) / rim) * TAU, q = z.r - 0.3 + s.range(-0.22, 0.12); at.push(z.x + Math.cos(a) * q, z.y + Math.sin(a) * q, s.range(0.62, 0.95), s.next()); }
      for (let i = 0; i < n; i++) { const a = i * 2.39996 + s.range(-0.2, 0.2), q = (z.r - 0.7) * Math.sqrt((i + 0.5) / n); at.push(z.x + Math.cos(a) * q + s.range(-0.2, 0.2), z.y + Math.sin(a) * q + s.range(-0.2, 0.2), s.range(0.8, 1.2), s.next()); }
      this.ranges.push({ x: z.x, y: z.y, r: z.r, from, to: at.length / 4 });
    }
    const baked = kit.bake(); g.index = baked.index; for (const n of ['position', 'normal', 'color', 'aFx']) g.setAttribute(n, baked.getAttribute(n)); this.clumps = new Float32Array(at); this.near = -1; const ia = new THREE.InstancedBufferAttribute(new Float32Array(at.length), 4); ia.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iG', ia); this.grass.geometry = g; this.parent.add(this.grass);
  }
  private cullGrass(cx: number, cy: number, range: number): void {
    let near = 0; for (let i = 0; i < this.ranges.length; i++) { const q = this.ranges[i]!; if ((q.x - cx) ** 2 + (q.y - cy) ** 2 < (range + q.r) ** 2) near |= 1 << i; }
    if (near === this.near) return; this.near = near;
    const g = this.grass!.geometry, a = g.getAttribute('iG') as THREE.InstancedBufferAttribute; let n = 0;
    for (let i = 0; i < this.ranges.length; i++) if (near & (1 << i)) { const q = this.ranges[i]!; (a.array as Float32Array).set(this.clumps.subarray(q.from * 4, q.to * 4), n * 4); n += q.to - q.from; }
    a.needsUpdate = true; g.instanceCount = n;
  }
  update(zones: readonly Zone[], cx: number, cy: number, range: number): void {
    let n = 0, key = 0; for (const p of this.props.values()) p.count = 0;
    for (let i = 0; i < zones.length && n < CAP; i++, n++) {
      const z = zones[i]!, k = n * 4, pop = z.life > 0 ? Math.min(1, z.life * 1.2) * Math.min(1, Math.max(0.05, (8 - z.life) * 3)) : 1, seed = ((z.x * 7.31 + z.y * 3.17) % 1 + 1) % 1;
      this.z.array[k] = z.x; this.z.array[k + 1] = z.y; this.z.array[k + 2] = z.r; this.z.array[k + 3] = KINDS.indexOf(z.kind); this.t.array[k] = z.angle; this.t.array[k + 1] = z.timer; this.t.array[k + 2] = pop; this.t.array[k + 3] = seed;
      if (z.kind === 'grass') { key += z.x * 3.7 + z.y * 1.3 + z.r + 1; continue; }
      const p = this.model(z.kind); if (!p) continue;
      const q = p.count++ * 4; for (let j = 0; j < 4; j++) { p.z.array[q + j] = this.z.array[k + j]!; p.t.array[q + j] = this.t.array[k + j]!; }
    }
    this.decal.geometry.instanceCount = n; this.decal.visible = n > 0; if (n) { this.z.needsUpdate = true; this.t.needsUpdate = true; }
    for (const p of this.props.values()) { p.mesh.visible = p.count > 0; p.mesh.geometry.instanceCount = p.count; if (p.count) { p.z.needsUpdate = true; p.t.needsUpdate = true; } }
    if (key !== this.grassKey) { this.grassKey = key; if (key) this.growGrass(zones); }
    if (this.grass) { if (key) this.cullGrass(cx, cy, range); this.grass.visible = key !== 0 && this.near !== 0; }
  }
  dispose(): void {
    this.decal.geometry.dispose(); this.decal.material.dispose(); for (const p of this.props.values()) { p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
    if (this.grass) { this.grass.geometry.dispose(); this.grass.material.dispose(); }
  }
}
