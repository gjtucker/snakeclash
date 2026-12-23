import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA, type BiomeId } from '@snake/content';
import { Rng, type Zone } from '@snake/sim';
import type { Quality } from './quality.ts';

/** Colors and light of one biome at one time of day. */
export interface BiomeLook {
  ground: [number, number, number]; speck: number; rim: number; cliff: number; table: number;
  sun: number; sunPower: number; sunDir: [number, number, number]; sky: number; bounce: number; ambient: number; fog: number;
  food: number[];
}
const FRUIT = [0xff5a4a, 0xffb627, 0xff8fb1, 0x7bd15a, 0x4fb8ff, 0xffe27a, 0xc77dff];
export const LOOKS: Record<BiomeId, BiomeLook> = {
  clover: { ground: [0x7fa267, 0x93b376, 0x6c9159], speck: 0xb8cf93, rim: 0xc9a06a, cliff: 0x9c6b3f, table: 0x5d8a7a, sun: 0xffe3b0, sunPower: 3.0, sunDir: [-0.55, 1, -0.42], sky: 0xcfe6ff, bounce: 0xb8a070, ambient: 0.95, fog: 0x7fa99a, food: FRUIT },
  dunes: { ground: [0xd9b27c, 0xe4c292, 0xc99e68], speck: 0xf3dcb0, rim: 0xb5713f, cliff: 0x98552f, table: 0x8c5a4a, sun: 0xffd08a, sunPower: 3.1, sunDir: [-0.75, 0.8, -0.3], sky: 0xffe6c8, bounce: 0xd09a60, ambient: 0.85, fog: 0xc99873, food: [0xe8432e, 0x2aa8a0, 0x8a4fd0, 0x3f7fe0, 0xff7bac, 0x5fae3e] },
  floe: { ground: [0xc3d7e2, 0xd6e5ec, 0xadc7d6], speck: 0xf4fbff, rim: 0x8fb4cc, cliff: 0x6b93b4, table: 0x54748f, sun: 0xffe2c4, sunPower: 2.5, sunDir: [-0.6, 0.85, 0.3], sky: 0xc6dcff, bounce: 0xa8c2dc, ambient: 1.0, fog: 0x9fbdd2, food: [0xff5a4a, 0xff9d2e, 0xe0479e, 0x35a06a, 0x6d5bd0, 0xffcf3d] },
  hollow: { ground: [0x5f7358, 0x6f8565, 0x4f624c], speck: 0x93a878, rim: 0x7a5a44, cliff: 0x573d33, table: 0x33473f, sun: 0xffc98f, sunPower: 1.9, sunDir: [-0.4, 0.9, -0.6], sky: 0x9fb4d8, bounce: 0x7d8a5c, ambient: 0.95, fog: 0x4c6157, food: [0xffc14a, 0xff7d5c, 0x8ef0c8, 0xffa0d0, 0xa8e05f, 0x8fd0ff] },
  tidepool: { ground: [0xcdb996, 0xdccaa8, 0xb9a583], speck: 0xf2e6cc, rim: 0xd98f78, cliff: 0xb8685c, table: 0x2f8d95, sun: 0xfff0cf, sunPower: 3.0, sunDir: [-0.35, 1, -0.55], sky: 0xc9f0ff, bounce: 0x9fc7b4, ambient: 0.95, fog: 0x5fa9ab, food: [0xff4f5e, 0xff9a3c, 0x7a52d6, 0x1f8fd6, 0xff86b8, 0x4bb36a] },
  ember: { ground: [0x9a6a58, 0xab7a64, 0x855848], speck: 0xd19a78, rim: 0x5c4a4c, cliff: 0x443538, table: 0x5a3038, sun: 0xffb377, sunPower: 2.8, sunDir: [-0.8, 0.75, -0.2], sky: 0xffcbb0, bounce: 0xa8584a, ambient: 0.85, fog: 0x8a5450, food: [0xffd23d, 0x59d0c0, 0xff8a3d, 0xb4e051, 0xff9fc4, 0x7fb8ff] },
};

export interface BiomeScene {
  group: THREE.Group; look: BiomeLook;
  update(time: number, dt: number, edge: number, zones: readonly Zone[], px: number, py: number): void;
  dispose(): void;
}

/** Paints a geometry with one color so many props can share a single vertex-colored material. */
export function tint(g: THREE.BufferGeometry, hex: number, shade = 0): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.getAttribute('position').count, a = new Float32Array(n * 3), p = g.getAttribute('position');
  g.computeBoundingBox(); const lo = g.boundingBox!.min.y, hi = g.boundingBox!.max.y;
  for (let i = 0; i < n; i++) { const k = 1 - shade * (1 - (p.getY(i) - lo) / Math.max(0.001, hi - lo)); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry { return mergeGeometries(list)!; }

const GROUND_FRAG = /* glsl */ `
uniform vec3 g0; uniform vec3 g1; uniform vec3 g2; uniform vec3 g3; uniform float uEdge; uniform float uTime; varying vec3 vW;
float gh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
vec3 groundColor(vec2 p) {
  float a = gn(p * 0.055 + 3.0) * 0.65 + gn(p * 0.17) * 0.35, b = gn(p * 0.09 + 40.0);
  vec3 c = mix(g0, g1, smoothstep(0.42, 0.62, a));
  c = mix(c, g2, smoothstep(0.58, 0.72, b) * 0.8);
  c *= 0.965 + 0.07 * gn(p * 7.0);                                        // felt grain
  float s = gh(floor(p * 1.1)); vec2 q = fract(p * 1.1) - 0.5 - (vec2(gh(floor(p * 1.1) + 7.0), gh(floor(p * 1.1) + 13.0)) - 0.5) * 0.6;
  c = mix(c, g3, step(0.86, s) * smoothstep(0.13, 0.09, length(q)) * 0.55);  // scattered flecks
  float r = length(p);
  c *= mix(1.0, 0.45, smoothstep(uEdge - 0.4, uEdge + 1.6, r) * step(uEdge, ${(ARENA.radius - 0.5).toFixed(1)}));
  c *= 1.0 - 0.2 * smoothstep(uEdge - 7.0, uEdge, r);
  return c;
}`;

type PropMaker = (rng: Rng) => THREE.BufferGeometry;
const ico = (r: number, d = 1): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, d);
const cyl = (a: number, b: number, h: number, n = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(a, b, h, n);
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry => { g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };

/** Big shapes for the rim and small ones for the floor, two or three of each per biome. */
const RIM: Record<BiomeId, PropMaker[]> = {
  clover: [
    () => merge([tint(at(cyl(0.5, 0.8, 3.4), 0, 1.7, 0), 0x8a5a36, 0.3), tint(at(ico(2.5, 2), 0, 5, 0), 0x5f9a4c, 0.35), tint(at(ico(1.7, 2), 1.7, 4, 0.6), 0x74ad57, 0.35), tint(at(ico(1.5, 2), -1.5, 4.3, -0.4), 0x4f8a45, 0.35)]),
    () => merge([tint(at(ico(1.7, 2), 0, 0.9, 0), 0x6fa352, 0.4), tint(at(ico(1.2, 2), 1.4, 0.7, 0.5), 0x86b660, 0.4), tint(at(ico(0.28), 0.4, 2.4, 0.6), 0xff8fb1), tint(at(ico(0.28), -0.6, 2.2, 0.8), 0xffd45c), tint(at(ico(0.28), 1.6, 1.7, 1.1), 0xff8fb1)]),
  ],
  dunes: [
    () => merge([tint(at(cyl(1.6, 2.2, 2.2, 7), 0, 1.1, 0), 0xc88a55, 0.35), tint(at(cyl(1.1, 1.5, 1.8, 7), 0.2, 3.1, 0), 0xdb9f68, 0.25), tint(at(cyl(1.7, 1.3, 0.6, 7), 0.2, 4.3, 0), 0xe7b57f)]),
    () => merge([tint(at(new THREE.CapsuleGeometry(0.65, 2.6, 4, 10), 0, 1.9, 0), 0x5e9a72, 0.3), tint(at(new THREE.CapsuleGeometry(0.4, 1, 4, 8), 1.05, 2.3, 0), 0x6cab80, 0.2), tint(at(new THREE.CapsuleGeometry(0.34, 0.7, 4, 8), -0.95, 1.8, 0), 0x6cab80, 0.2), tint(at(ico(0.35), 0, 3.95, 0), 0xff7f6b)]),
  ],
  floe: [
    () => merge([tint(at(cyl(0.3, 0.4, 1.2), 0, 0.6, 0), 0x6d5245), tint(at(new THREE.ConeGeometry(1.9, 2.2, 9), 0, 2, 0), 0x4d7f7a, 0.3), tint(at(new THREE.ConeGeometry(1.5, 1.9, 9), 0, 3.3, 0), 0x5b918b, 0.3), tint(at(new THREE.ConeGeometry(1.0, 1.5, 9), 0, 4.5, 0), 0xf4fbff, 0.12)]),
    () => merge([tint(at(new THREE.OctahedronGeometry(1.5), 0, 1.4, 0, 0.2, 0.1).scale(0.7, 1.7, 0.7), 0x9fd3ee, 0.25), tint(at(new THREE.OctahedronGeometry(1), 1.2, 0.8, 0.4, 0, -0.4).scale(0.7, 1.5, 0.7), 0xc4e8f7, 0.25)]),
  ],
  hollow: [
    () => merge([tint(at(cyl(0.6, 0.9, 3), 0, 1.5, 0), 0xe6d3b0, 0.35), tint(at(new THREE.SphereGeometry(2.2, 18, 9, 0, 6.3, 0, 1.6), 0, 2.7, 0).scale(1, 1, 1), 0xd96f4a, 0.3), tint(at(ico(0.35), 0.9, 4.5, 0.7), 0xffe2a8), tint(at(ico(0.3), -1.1, 4.2, 0.6), 0xffe2a8), tint(at(ico(0.25), 0.1, 4.8, 1.0), 0xffe2a8)]),
    () => merge([tint(at(cyl(1.1, 1.6, 3.4, 9), 0, 1.7, 0, 0.1), 0x6a4b3a, 0.35), tint(at(cyl(0.35, 0.6, 2.2, 7), 1.2, 3, 0, 0, -0.9), 0x7a5844), tint(at(ico(1.0, 2), -0.4, 3.6, 0), 0x6d8a55, 0.3)]),
  ],
  tidepool: [
    () => merge([tint(at(cyl(0.35, 0.6, 2.4), 0, 1.2, 0), 0xff7f7a, 0.2), tint(at(cyl(0.25, 0.35, 1.8), 0.7, 2.6, 0, 0, -0.6), 0xff928a), tint(at(cyl(0.25, 0.35, 1.8), -0.7, 2.7, 0.2, 0, 0.6), 0xff928a), tint(at(ico(0.45), 1.3, 3.4, 0), 0xffb3a6), tint(at(ico(0.45), -1.3, 3.5, 0.2), 0xffb3a6), tint(at(ico(0.4), 0, 2.6, 0), 0xffb3a6)]),
    () => merge([tint(at(ico(1.6, 1), 0, 0.7, 0), 0x8a8f86, 0.35), tint(at(new THREE.ConeGeometry(0.8, 1.6, 10), 0.5, 2.2, 0.2, 0.2, -0.3), 0xf4dcb8, 0.2), tint(at(ico(0.5, 1), -1, 1.6, 0.6), 0x5fb3a4)]),
  ],
  ember: [
    () => merge([tint(at(cyl(0.9, 1.4, 4.4, 6), 0, 2.2, 0), 0x55474b, 0.3), tint(at(cyl(0.7, 1, 3, 6), 1.4, 1.5, 0.5), 0x64555a, 0.3), tint(at(cyl(0.6, 0.9, 2.1, 6), -1.2, 1, 0.4), 0x4a3d42, 0.3)]),
    () => merge([tint(at(cyl(1.5, 1.0, 1.7, 12), 0, 0.85, 0), 0xc4623f, 0.25), tint(at(cyl(1.65, 1.65, 0.35, 12), 0, 1.8, 0), 0xd97a52), tint(at(ico(1.2, 1), 0, 2.4, 0), 0xffa24d, 0.3)]),
  ],
};
const FLOOR: Record<BiomeId, PropMaker[]> = {
  clover: [() => merge([0, 1, 2].map((i) => tint(at(new THREE.SphereGeometry(0.34, 8, 5), Math.cos(i * 2.1) * 0.34, 0.06, Math.sin(i * 2.1) * 0.34).scale(1, 0.35, 1), 0x5c9350))), () => merge([tint(at(cyl(0.05, 0.05, 0.5, 5), 0, 0.25, 0), 0x6a9a4e), ...[0, 1, 2, 3, 4].map((i) => tint(at(new THREE.SphereGeometry(0.15, 6, 4), Math.cos(i * 1.257) * 0.2, 0.5, Math.sin(i * 1.257) * 0.2), 0xfff3e0)), tint(at(ico(0.12), 0, 0.55, 0), 0xe9b949)])],
  dunes: [() => tint(at(ico(0.45, 0), 0, 0.12, 0).scale(1, 0.6, 1), 0xb98a5c, 0.3), () => merge([0, 1, 2, 3].map((i) => tint(at(new THREE.ConeGeometry(0.07, 0.7, 4), Math.cos(i * 1.6) * 0.15, 0.3, Math.sin(i * 1.6) * 0.15, 0.3 * Math.sin(i), 0.3 * Math.cos(i)), 0xa89a5c)))],
  floe: [() => tint(at(new THREE.SphereGeometry(0.7, 10, 6), 0, 0, 0).scale(1, 0.35, 0.8), 0xeaf4f9, 0.15), () => tint(at(new THREE.OctahedronGeometry(0.35), 0, 0.2, 0, 0.3, 0.4), 0x9ccbe4, 0.2)],
  hollow: [() => merge([tint(at(cyl(0.1, 0.13, 0.4, 6), 0, 0.2, 0), 0xe9dcc0), tint(at(new THREE.SphereGeometry(0.32, 10, 5, 0, 6.3, 0, 1.6), 0, 0.35, 0), 0xc9764f, 0.2)]), () => merge([0, 1, 2].map((i) => tint(at(new THREE.ConeGeometry(0.12, 0.8, 4), Math.cos(i * 2) * 0.2, 0.3, Math.sin(i * 2) * 0.2, 0.6 * Math.sin(i * 2), -0.6 * Math.cos(i * 2)), 0x5b7c4e, 0.3)))],
  tidepool: [() => merge([0, 1, 2, 3, 4].map((i) => tint(at(new THREE.CapsuleGeometry(0.13, 0.4, 3, 6), Math.cos(i * 1.257) * 0.3, 0.08, Math.sin(i * 1.257) * 0.3, 1.57, 0).applyMatrix4(new THREE.Matrix4()), 0xe58a5e))), () => tint(at(new THREE.SphereGeometry(0.42, 10, 6), 0, 0.05, 0).scale(1, 0.45, 0.8), 0x9b9a8c, 0.3)],
  ember: [() => tint(at(new THREE.DodecahedronGeometry(0.42), 0, 0.12, 0).scale(1, 0.6, 1), 0x604b4b, 0.3), () => merge([0, 1, 2].map((i) => tint(at(new THREE.ConeGeometry(0.1, 0.65, 5), Math.cos(i * 2.1) * 0.16, 0.28, Math.sin(i * 2.1) * 0.16), i ? 0xc98246 : 0xe39a4e, 0.4)))],
};

export function buildBiome(id: BiomeId, visit: number, quality: Quality, seed: number): BiomeScene {
  void visit;
  const look = LOOKS[id], group = new THREE.Group(), rng = new Rng(seed ^ 0x51ab), trash: { dispose(): void }[] = [];
  const R = ARENA.radius, lin = (h: number): THREE.Color => new THREE.Color(h);
  const u = { g0: { value: lin(look.ground[0]) }, g1: { value: lin(look.ground[1]) }, g2: { value: lin(look.ground[2]) }, g3: { value: lin(look.speck) }, uEdge: { value: R as number }, uTime: { value: 0 } };
  const gm = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.25 });
  gm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND_FRAG}`).replace('#include <color_fragment>', 'diffuseColor.rgb = groundColor(vW.xz);');
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R + 0.6, 96).rotateX(-Math.PI / 2), gm); ground.receiveShadow = true; group.add(ground);

  // The tray: a rounded wooden (or stone) lip and a cliff that falls to the table.
  const rimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.35 });
  const prof: THREE.Vector2[] = [[R - 0.1, -0.2], [R + 0.1, 0.5], [R + 0.7, 0.85], [R + 1.5, 0.95], [R + 7.6, 0.75], [R + 9.2, 0.1], [R + 9.8, -1.6], [R + 9.0, -5], [R + 7.0, -9], [R + 3, -13]].map(([a, b]) => new THREE.Vector2(a, b));
  const lathe = new THREE.LatheGeometry(prof, 120), lp = lathe.getAttribute('position'), lc = new Float32Array(lp.count * 3), c1 = lin(look.rim), c2 = lin(look.cliff), c3 = lin(look.ground[2]), t = new THREE.Color();
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (r > R + 2 && y > -0.5) t.copy(c3).lerp(c1, 0.35); else if (y < -0.5) t.copy(c2).multiplyScalar(0.75 + 0.25 * Math.sin(a * 23) ** 2); else t.copy(c1);
    if (r > R + 6) { const k = 1 + 0.025 * Math.sin(a * 9 + 1) + 0.018 * Math.sin(a * 17); lp.setX(i, x * k); lp.setZ(i, z * k); }
    lc[i * 3] = t.r; lc[i * 3 + 1] = t.g; lc[i * 3 + 2] = t.b;
  }
  lathe.setAttribute('color', new THREE.BufferAttribute(lc, 3)); lathe.computeVertexNormals();
  const rim = new THREE.Mesh(lathe, rimMat); rim.receiveShadow = true; group.add(rim); trash.push(lathe, rimMat, gm, ground.geometry);

  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.35, flatShading: false });
  const place = (make: PropMaker, n: number, pos: () => [number, number, number, number], shadow: boolean): void => {
    const g = make(rng); g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, propMat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const [x, y, z, s] = pos(); q.setFromAxisAngle(up, rng.range(0, 6.28)); m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * rng.range(0.85, 1.2), s)); mesh.setMatrixAt(i, m);
      const b = rng.range(0.88, 1.08); mesh.setColorAt(i, col.setRGB(b, b, b));
    }
    mesh.castShadow = shadow && quality.shadow > 0; mesh.receiveShadow = shadow; mesh.computeBoundingSphere(); group.add(mesh); trash.push(g, mesh);
  };
  for (const make of RIM[id]) place(make, Math.round(34 * quality.props), () => { const a = rng.range(0, 6.283), r = R + rng.range(3.4, 7.4); return [Math.cos(a) * r, 0.6, Math.sin(a) * r, rng.range(0.7, 1.35)]; }, true);
  for (const make of FLOOR[id]) place(make, Math.round(130 * quality.props), () => { const a = rng.range(0, 6.283), r = (R - 2) * Math.sqrt(rng.next()); return [Math.cos(a) * r, 0, Math.sin(a) * r, rng.range(0.7, 1.3)]; }, false);

  // Boss fence: a ring of posts that closes in with the arena edge.
  const post = merge([tint(at(cyl(0.34, 0.42, 1.7, 8), 0, 0.6, 0), look.rim, 0.35), tint(at(ico(0.42, 1), 0, 1.6, 0), 0xffb627)]); post.computeVertexNormals();
  const fence = new THREE.InstancedMesh(post, propMat, 72), fm = new THREE.Matrix4(); fence.frustumCulled = false; fence.visible = false; group.add(fence); trash.push(post, fence, propMat);

  // Tall grass and other zones: flat painted discs plus tufts.
  const zoneMeshes: THREE.Object3D[] = []; let zoneCount = -1;
  const buildZones = (zones: readonly Zone[]): void => {
    for (const z of zoneMeshes) group.remove(z); zoneMeshes.length = 0;
    const add = (o: THREE.Object3D): void => { group.add(o); zoneMeshes.push(o); };
    const tuft: [number, number, number][] = [];
    for (const z of zones) {
      const col = { grass: 0x4f8447, vent: 0xf6deb0, ice: 0x9ed4ef, puff: 0x7d4f3f, current: 0x57b7b8, geyser: 0x4b3335 }[z.kind];
      const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: col, roughness: z.kind === 'ice' ? 0.08 : 0.9, transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: z.kind === 'ice' ? 0.8 : 0.3, polygonOffset: true, polygonOffsetFactor: -2 }));
      disc.position.set(z.x, 0.025, z.y); disc.receiveShadow = true; add(disc);
      if (z.kind === 'grass') { const n = Math.round(z.r * z.r * 2.2); for (let i = 0; i < n; i++) { const a = rng.range(0, 6.283), r = z.r * Math.sqrt(rng.next()); tuft.push([z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, rng.range(0.7, 1.25)]); } }
    }
    if (tuft.length) {
      const g = merge([0, 1, 2, 3].map((i) => tint(at(new THREE.ConeGeometry(0.13, 1.7, 4), Math.cos(i * 1.6) * 0.16, 0.8, Math.sin(i * 1.6) * 0.16, 0.22 * Math.sin(i * 1.6), -0.22 * Math.cos(i * 1.6)), i % 2 ? 0x6ea355 : 0x5a9049, 0.45))); g.computeVertexNormals();
      const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.3 });
      mt.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uTime: u.uTime, uP: uPlayer }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uP;').replace('#include <project_vertex>', 'vec4 iw = instanceMatrix * vec4(0.0,0.0,0.0,1.0); float sway = sin(uTime * 1.7 + iw.x * 0.5 + iw.z * 0.3) * 0.1 * position.y; vec2 away = iw.xz - uP; float dd = length(away); transformed.xz += sway + normalize(away + 0.001) * smoothstep(3.0, 0.5, dd) * position.y * 0.75;\n#include <project_vertex>'); };
      const mesh = new THREE.InstancedMesh(g, mt, tuft.length); tuft.forEach(([x, y, s], i) => mesh.setMatrixAt(i, fm.makeScale(s, s, s).setPosition(x, 0, y))); mesh.castShadow = false; mesh.receiveShadow = true; mesh.computeBoundingSphere(); add(mesh);
    }
  };
  const uPlayer = { value: new THREE.Vector2() };
  return {
    group, look,
    update(time, _dt, edge, zones, px, py) {
      u.uTime.value = time; u.uEdge.value = edge; uPlayer.value.set(px, py);
      if (zones.length !== zoneCount) { zoneCount = zones.length; buildZones(zones); }
      fence.visible = edge < R - 0.5;
      if (fence.visible) { for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.2832; fence.setMatrixAt(i, fm.makeTranslation(Math.cos(a) * (edge + 0.5), 0, Math.sin(a) * (edge + 0.5))); } fence.instanceMatrix.needsUpdate = true; }
    },
    dispose() { for (const d of trash) d.dispose(); },
  };
}
