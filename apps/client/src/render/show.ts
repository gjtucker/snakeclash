import * as THREE from 'three';
import { merge, tint } from './biome.ts';
import { Shape, type Burst, type Fx } from './fx.ts';
import { SPINE_N } from './skin-shader.ts';

/** The extras expensive skins come with: how they arrive, how they celebrate, what a meal looks like. Looks only, the sim knows nothing of them. */
export interface Act { slot: number; kind: 'enter' | 'pose'; id: string; t: number; heading: number; on: boolean }
export const ENTER_SECONDS = 1.5;

const TAU = Math.PI * 2, ease = (t: number): number => t * t * (3 - 2 * t), clamp = (x: number): number => Math.max(0, Math.min(1, x));
const pt = { x: 0, z: 0, y: 0 };
/** Where the body goes in a pose: t 0 = head, 1 = tail tip, in units of body radius around the middle. */
function poseAt(id: string, t: number, time: number, long: number): void {
  pt.y = 0;
  switch (id) {
    case 'spiral': { const a = Math.sqrt(0.06 + t) * TAU * Math.min(2.4, 0.9 + long / 40) + time * 1.4, r = 1.2 + Math.sqrt(0.02 + t) * Math.min(9, 2.4 + long * 0.13); pt.x = Math.cos(a) * r; pt.z = Math.sin(a) * r; pt.y = 2.2 * (1 - t) ** 3; break; }
    case 'heart': { const a = (t * 0.94 + 0.03) * TAU, k = long / 105 * (1 + 0.05 * Math.sin(time * 6)); pt.x = 16 * Math.sin(a) ** 3 * k; pt.z = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k; break; }
    case 'nap': { const a = t * TAU * 1.35 + 0.6, r = 1.6 + t * long * 0.1; pt.x = Math.cos(a) * r; pt.z = Math.sin(a) * r; pt.y = 0.12 * Math.sin(time * 2.2) * (1 - t); break; }
    case 'encore': { pt.x = (t - 0.5) * long * 0.62; pt.z = Math.sin(t * TAU * 1.5 + time * 6) * 2.6; pt.y = Math.max(0, Math.sin(time * 6 - t * 9)) * 1.3; break; }
    case 'flex': { const w = 1 - Math.exp(-t * 9); pt.x = (0.5 - t) * long * 0.7; pt.z = Math.sin(w * 3.1) * 1.2; pt.y = (1 - w) * (2.6 + Math.sin(time * 5) * 0.5) + Math.exp(-((t - 0.45) ** 2) * 60) * (1.2 + 0.5 * Math.sin(time * 8)); break; }
    default: { const dip = Math.max(0, Math.sin(time * 3.4)); pt.x = (0.5 - t) * long * 0.62; pt.z = Math.sin(t * 5) * 2.4 * t; pt.y = Math.max(0, 1 - t * 5) * 3.2 * (1 - dip * 0.92); break; }
  }
}
/** Bends the drawn body of the acting snake. Returns the heading for its head. */
export function applyAct(a: Act, sp: Float32Array, at0: number, R: number, L: number, heading: number): number {
  if (a.kind === 'enter') {
    const k = clamp(a.t / ENTER_SECONDS), left = 1 - k;
    for (let i = 0; i < SPINE_N; i++) {
      const j = at0 + i * 4, t = i / (SPINE_N - 1); let y = 0;
      if (a.id === 'sprout') y = -Math.max(0, 1.1 - k * 2 + t * 0.9) * 5 * R;
      else if (a.id === 'cannon') y = Math.max(0, Math.sin(clamp(k * 1.15 + t * 0.1) * Math.PI)) * 9 * (1 - t * 0.5);
      else if (a.id === 'comet') y = 34 * Math.max(0, 1 - k * 1.7) ** 1.4 * (1 + t * 0.5);
      else if (a.id === 'giftbox') { const w = ease(clamp(k * 2 - 0.7)), hx = sp[at0]!, hz = sp[at0 + 2]!, a2 = t * 14; sp[j] = hx + Math.cos(a2) * R * 1.2 * (1 - w) + (sp[j]! - hx) * w; sp[j + 2] = hz + Math.sin(a2) * R * 1.2 * (1 - w) + (sp[j + 2]! - hz) * w; y = Math.sin(clamp(k * 2 - 0.7) * Math.PI) * 3; }
      else if (a.id === 'parachute') y = left ** 1.5 * 16 + Math.sin(a.t * 5 + t * 2) * left * 0.5;
      sp[j + 1]! += y;
    }
    return heading;
  }
  const w = ease(clamp(a.t / 0.55)), long = Math.min(75, L / R), mx = sp[at0]!, mz = sp[at0 + 2]!;
  for (let i = 0; i < SPINE_N; i++) { const j = at0 + i * 4; poseAt(a.id, i / (SPINE_N - 1), a.t, long); sp[j]! += (mx + pt.x * R - sp[j]!) * w; sp[j + 2]! += (mz + pt.z * R - sp[j + 2]!) * w; sp[j + 1]! += pt.y * R * w; }
  const n = at0 + 4 * 2; return Math.atan2(sp[at0 + 2]! - sp[n + 2]!, sp[at0]! - sp[n]!);
}

/** Things an entrance needs on stage. */
export function entranceProp(id: string, colors: readonly number[]): THREE.Object3D | null {
  const [A, B, C] = colors as [number, number, number], P: THREE.BufferGeometry[] = [];
  if (id === 'parachute') { for (let i = 0; i < 10; i++) { P.push(tint(new THREE.SphereGeometry(3.2, 4, 8, (i / 10) * TAU, TAU / 10, 0, Math.PI * 0.42).translate(0, 3.6, 0), i % 2 ? A : C)); const a = (i / 10) * TAU; P.push(tint(new THREE.CylinderGeometry(0.03, 0.03, 5, 4).translate(0, 2.5, 0).rotateZ(-0.62).rotateY(-a), 0x2b1d14)); } }
  else if (id === 'cannon') P.push(tint(new THREE.CylinderGeometry(1.1, 1.5, 4.4, 18, 1, true).rotateZ(-0.7).translate(0, 1.8, 0), A), tint(new THREE.TorusGeometry(1.15, 0.24, 8, 20).rotateY(Math.PI / 2).rotateZ(0.87).translate(1.42, 3.5, 0), C), tint(new THREE.TorusGeometry(1, 0.28, 8, 18).translate(-0.2, 1, 1.3), B), tint(new THREE.TorusGeometry(1, 0.28, 8, 18).translate(-0.2, 1, -1.3), B));
  else if (id === 'curtain') for (const s of [-1, 1]) for (let i = 0; i < 7; i++) P.push(tint(new THREE.CylinderGeometry(0.42, 0.5, 6, 8).translate(0, 3, s * (0.5 + i * 0.72)), i % 2 ? A : B));
  else if (id === 'giftbox') P.push(tint(new THREE.BoxGeometry(3.6, 2.6, 3.6).translate(0, 1.3, 0), A), tint(new THREE.BoxGeometry(3.7, 2.65, 0.6).translate(0, 1.32, 0), C), tint(new THREE.BoxGeometry(0.6, 2.65, 3.7).translate(0, 1.32, 0), C), tint(new THREE.TorusGeometry(0.6, 0.18, 8, 14).translate(0.55, 3.2, 0), C), tint(new THREE.TorusGeometry(0.6, 0.18, 8, 14).translate(-0.55, 3.2, 0), C));
  if (!P.length) return null;
  const g = merge(P); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, transparent: true })); m.castShadow = true; return m;
}
export function moveProp(id: string, o: THREE.Object3D, t: number, x: number, y: number, z: number, heading: number, R: number): void {
  const k = clamp(t / ENTER_SECONDS), out = clamp((t - ENTER_SECONDS * 0.75) / 0.5), m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
  o.position.set(x, 0, z); o.rotation.set(0, -heading, 0); o.scale.setScalar(Math.max(0.6, R)); m.opacity = 1 - out;
  if (id === 'parachute') { o.position.y = y; o.rotation.z = Math.sin(t * 4) * 0.12 + out * 1.2; }
  else if (id === 'curtain') { o.scale.z *= 1 + ease(k) * 2.4; o.position.x += Math.cos(heading) * 1.6; o.position.z += Math.sin(heading) * 1.6; }
  else if (id === 'giftbox') { const p = clamp((k - 0.35) * 5); o.scale.y *= 1 - p * 0.75 + Math.max(0, Math.sin(k * 40)) * 0.08 * (1 - p); m.opacity = 1 - clamp((k - 0.4) * 4); }
  else if (id === 'cannon') { o.position.x -= Math.cos(heading) * 3; o.position.z -= Math.sin(heading) * 3; o.scale.x *= 1 - Math.max(0, 0.3 - k) * 0.9; }
}
export function entranceFx(fx: Fx, id: string, x: number, z: number, colors: readonly number[]): void {
  const [a, b, c] = colors as [number, number, number], go = (o: Partial<Burst>): void => fx.burst({ x, y: 1, z, n: 30, color: a, color2: c, speed: 9, up: 9, size: 0.34, life: 1, shape: Shape.square, gravity: 13, ...o });
  if (id === 'sprout') { go({ color: 0x7a5236, color2: 0xa87a4c, shape: Shape.dot, up: 12 }); go({ color: 0x4c9a4a, color2: 0x9fd06a, shape: Shape.leaf, n: 18 }); }
  else if (id === 'cannon') { go({ color: 0xfff1d6, shape: Shape.puff, size: 1.6, n: 16, grow: 1, gravity: 0 }); go({}); }
  else if (id === 'comet') { go({ color: 0xffb627, color2: 0xf2542d, shape: Shape.star, speed: 14 }); fx.ring(x, z, 12, 0xffb627, 0.7); }
  else if (id === 'parachute') go({ shape: Shape.puff, color: 0xe7cfa0, color2: 0xfff1d6, n: 14, size: 1.1, grow: 1, up: 2, gravity: 0 }); else go({ color2: b });
}
/** One extra flourish on every snake eaten. */
export function devourFx(fx: Fx, id: string, x: number, z: number, R: number, colors: readonly number[]): void {
  const [a, b, c] = colors as [number, number, number], go = (o: Partial<Burst>): void => fx.burst({ x, y: 1.2, z, n: 24, color: a, color2: c, speed: 9, up: 9, size: 0.34 * R, life: 1.1, shape: Shape.square, gravity: 12, ...o });
  switch (id) {
    case 'swirl': for (let i = 0; i < 16; i++) { const g = i * 0.72, d = 5.5 * R * (1 - i / 17); go({ x: x + Math.cos(g) * d, z: z + Math.sin(g) * d, n: 1, dirX: -Math.cos(g - 0.9), dirZ: -Math.sin(g - 0.9), cone: 0.1, speed: 7, up: 1, gravity: 0, shape: Shape.puff, size: R * 0.9, color: i % 2 ? a : c, life: 0.8 }); } fx.ring(x, z, 5 * R, a, 0.6); break;
    case 'stars': go({ shape: Shape.star, color: 0xffd45c, color2: 0xfff1d6, size: 0.5 * R }); break;
    case 'bubbles': go({ shape: Shape.ring, color: 0xdff6ff, color2: c, up: 7, gravity: -3, size: 0.7 * R, life: 1.6, speed: 4 }); break;
    case 'petals': go({ shape: Shape.leaf, up: 11, gravity: 7, drag: 3.5, life: 1.7, size: 0.4 * R }); break;
    case 'sparks': go({ shape: Shape.spark, color: 0xdff6ff, color2: a, speed: 16, up: 5, size: 0.6 * R, life: 0.6 }); break;
    case 'coins': go({ shape: Shape.dot, color: 0xffb627, color2: 0xffe08a, up: 14, gravity: 24, size: 0.36 * R }); break;
    case 'ink': go({ shape: Shape.drop, color: 0x231a3a, color2: a, size: 0.55 * R, speed: 11 }); go({ n: 7, shape: Shape.puff, color: 0x231a3a, size: 1.7 * R, grow: 1, up: 1, gravity: 0, speed: 4 }); break;
    case 'shards': go({ shape: Shape.shard, speed: 13, size: 0.5 * R, color2: b }); break;
    default: go({ n: 18 }); go({ n: 18, color: 0x1fa7a0, color2: 0xffd45c });
  }
}
/** Crown shapes. Base sits at y 0 with radius about 0.65. */
export function crownShape(id: string): THREE.BufferGeometry[] {
  const P: THREE.BufferGeometry[] = [], around = (n: number, f: (a: number, i: number) => void): void => { for (let i = 0; i < n; i++) f((i / n) * TAU, i); }, band = (color: number, h = 0.3): void => { P.push(tint(new THREE.TorusGeometry(0.62, 0.13, 8, 28).rotateX(Math.PI / 2), color), tint(new THREE.CylinderGeometry(0.68, 0.62, h, 28, 1, true).translate(0, h / 2, 0), color), tint(new THREE.CylinderGeometry(0.64, 0.58, h, 28, 1, true).scale(-1, 1, 1).translate(0, h / 2, 0), color)); };
  const at = (g: THREE.BufferGeometry, a: number, r: number, y: number, color: number): void => { P.push(tint(g.rotateY(-a).translate(Math.cos(a) * r, y, Math.sin(a) * r), color)); };
  switch (id) {
    case 'laurel': P.push(tint(new THREE.TorusGeometry(0.66, 0.07, 6, 28).rotateX(Math.PI / 2).translate(0, 0.15, 0), 0x6b8f3a)); around(14, (a, i) => at(new THREE.SphereGeometry(0.3, 8, 6).scale(0.35, 1, 0.55).rotateX(0.6), a, 0.7, 0.32 + (i % 2) * 0.12, i % 2 ? 0xffc02e : 0xd9a324)); break;
    case 'candles': band(0xff9dbb, 0.4); around(6, (a, i) => { at(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), a, 0.62, 0.68, i % 2 ? 0xfff1d6 : 0x59c3c3); at(new THREE.SphereGeometry(0.13, 8, 8).scale(0.8, 1.5, 0.8), a, 0.62, 1.15, 0xffc83d); }); break;
    case 'icicle': band(0x8fd3ee, 0.25); around(9, (a, i) => at(new THREE.ConeGeometry(0.15, i % 3 ? 0.65 : 1.15, 5), a, 0.64, i % 3 ? 0.55 : 0.8, i % 3 ? 0xbfe9f8 : 0xf3fcff)); break;
    case 'gears': band(0xc98a3a, 0.35); around(5, (a, i) => { at(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 8).rotateZ(Math.PI / 2), a, 0.7, 0.6, i % 2 ? 0xd9a05a : 0xa9b4bb); at(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 8).rotateZ(Math.PI / 2), a, 0.72, 0.6, 0x4a2c1a); }); break;
    case 'halo': P.push(tint(new THREE.TorusGeometry(0.8, 0.09, 8, 32).rotateX(Math.PI / 2).translate(0, 0.75, 0), 0xffe28a)); around(7, (a) => at(new THREE.OctahedronGeometry(0.2, 0), a, 0.8, 0.8, 0xfff6d2)); break;
    case 'tophat': P.push(tint(new THREE.CylinderGeometry(1, 1, 0.1, 24), 0x2b1d14), tint(new THREE.CylinderGeometry(0.62, 0.56, 1.1, 20).translate(0, 0.55, 0), 0x3a2433), tint(new THREE.CylinderGeometry(0.62, 0.6, 0.24, 20).scale(1.03, 1, 1.03).translate(0, 0.2, 0), 0xf2542d)); around(5, (a) => at(new THREE.ConeGeometry(0.17, 0.4, 5), a, 0.5, 1.28, 0xffc02e)); break;
    case 'coral': band(0xf2795f, 0.2); around(6, (a, i) => { at(new THREE.CylinderGeometry(0.07, 0.12, 0.8, 7).rotateZ(-0.15), a, 0.66, 0.55, 0xff8a6a); at(new THREE.CylinderGeometry(0.05, 0.08, 0.4, 6).rotateX(0.7), a, 0.7, 0.75, 0xffa98a); at(new THREE.SphereGeometry(0.11, 8, 6), a, 0.72, 1, i % 2 ? 0xfff1d6 : 0xffd45c); }); break;
    default: return [];
  }
  return P;
}
