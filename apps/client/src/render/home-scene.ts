import * as THREE from 'three';
import { BIOMES, type BiomeId } from '@snake/content';
import { Rng, Snake, biomeVisit, biomeIndex, wrap, type Vec } from '@snake/sim';
import { makeEnvironment } from './env.ts';
import { Fx, Shape } from './fx.ts';
import type { Quality } from './quality.ts';
import { SnakeRenderer } from './snakes.ts';
import { poolMesh } from './biomes/furnish.ts';
import { islandMaterial } from './biomes/ground.ts';
import { Kit } from './biomes/kit.ts';
import { makeAir } from './biomes/life.ts';
import { LOOKS, mixHex, type BiomeLook } from './biomes/looks.ts';
import { makeUniforms, propMaterial } from './biomes/mats.ts';
import { DECOR, MONUMENTS } from './biomes/monuments.ts';
import { FURNITURE, rod } from './biomes/props.ts';

export interface Insets { top: number; right: number; bottom: number; left: number }
export type HomePick = { kind: 'monument'; biome: number } | { kind: 'snake' } | null;

// The map lies along x. Biomes run clover, dunes, floe along the far row and come back hollow, tidepool, ember along the near one, so neighbours on the path follow the order of play.
const DX = 13.4, DZ = 6.9, SIZE = 6.15, TAU = Math.PI * 2;
const AT: readonly (readonly [number, number])[] = [[-DX, -DZ], [0, -DZ], [DX, -DZ], [DX, DZ], [0, DZ], [-DX, DZ]];
const PLOTS = AT.map(([x, z]) => [Math.sign(x) * 0.9, Math.sign(z) * 2.35] as const), PIN_AT = [3.2, 4.4, 6, 8.6] as const;
/** The road: a rounded rectangle through all six islands. */
const LX = 13.9, LZ = 5.3, LR = 4.7;
const outline = (i: number, a: number): number => SIZE * (1 + 0.045 * Math.sin(a * 3 + i * 2.1) + 0.025 * Math.sin(a * 5 + i * 4.3));
const road = (x: number, z: number): number => { const a = Math.abs(x) - (LX - LR), b = Math.abs(z) - (LZ - LR); return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - LR; };
const SIDE_X = 2 * (LX - LR), SIDE_Z = 2 * (LZ - LR), ARC = (LR * Math.PI) / 2, LOOP = 2 * (SIDE_X + SIDE_Z) + 4 * ARC;
/** Point on the road, `d` units along it. It starts on the clover side and runs in biome order. */
function along(d: number, out: Vec): Vec {
  let t = ((d % LOOP) + LOOP) % LOOP; const hx = LX - LR, hz = LZ - LR;
  const arc = (cx: number, cz: number, from: number): Vec => { const a = from + t / LR; out.x = cx + Math.cos(a) * LR; out.y = cz + Math.sin(a) * LR; return out; };
  if (t < SIDE_X) { out.x = -hx + t; out.y = -LZ; return out; } t -= SIDE_X; if (t < ARC) return arc(hx, -hz, -Math.PI / 2); t -= ARC;
  if (t < SIDE_Z) { out.x = LX; out.y = -hz + t; return out; } t -= SIDE_Z; if (t < ARC) return arc(hx, hz, 0); t -= ARC;
  if (t < SIDE_X) { out.x = hx - t; out.y = LZ; return out; } t -= SIDE_X; if (t < ARC) return arc(-hx, hz, Math.PI / 2); t -= ARC;
  if (t < SIDE_Z) { out.x = -LX; out.y = hz - t; return out; } t -= SIDE_Z; return arc(-hx, -hz, Math.PI);
}
/** Where along the road the snake stops to look at you, one spot per biome. */
const STOPS = AT.map(([x, z]) => { let best = 0, d = 1e9; const v = { x: 0, y: 0 }; for (let t = 0; t < LOOP; t += 0.5) { along(t, v); const q = (v.x - x) ** 2 + (v.y - z) ** 2; if (q < d) { d = q; best = t; } } return best; });
const PATH_GLSL = /* glsl */ `
vec3 paintPath(vec3 c, vec2 w) {
  vec2 q = abs(w) - vec2(${(LX - LR).toFixed(3)}, ${(LZ - LR).toFixed(3)}); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${LR.toFixed(3)};
  float e = abs(d) + (nz(w, 5.0).b - 0.5) * 0.35, on = smoothstep(1.32, 1.2, e); vec3 clay = mix(c * 1.1, vec3(0.70, 0.52, 0.32) * (0.72 + 0.5 * dot(c, vec3(0.34))), 0.86);
  c = mix(c, c * 0.72, smoothstep(1.66, 1.3, e)); c = mix(c, clay * (0.93 + 0.14 * nz(w, 3.0).b) * (1.0 - 0.16 * smoothstep(0.9, 1.25, e)), on);
  float s = q.x > 0.0 && q.y > 0.0 ? atan(q.y, q.x) * ${LR.toFixed(3)} : (q.x > q.y ? w.y : w.x); float dash = line(abs(fract(s / 1.15) - 0.5), 0.24) * line(abs(d), 0.085);
  return mix(c, vec3(1.0, 0.95, 0.82) * (0.45 + 0.65 * dot(c, vec3(0.34))), dash * 0.75);
}`;
interface Mood { sun: number; power: number; sky: number; bounce: number; ambient: number; sea: number; deep: number; lamps: number; tone: number; mix: number; dim: number; cloud: number }
/** Light of the whole map; it changes with every lap through the six biomes. */
const MOODS: readonly Mood[] = [
  { sun: 0xffe0a8, power: 2.75, sky: 0xd4e8ff, bounce: 0xc2a27c, ambient: 0.95, sea: 0x57a3a0, deep: 0x33797f, lamps: 0.42, tone: 0xffffff, mix: 0, dim: 1, cloud: 0xfff6e6 },
  { sun: 0xffa872, power: 2.7, sky: 0xd6b8dc, bounce: 0xb08a80, ambient: 0.9, sea: 0x5e8f9c, deep: 0x4a6384, lamps: 0.8, tone: 0xd08a70, mix: 0.1, dim: 0.97, cloud: 0xffdcc8 },
  { sun: 0x9db6ff, power: 1.5, sky: 0x6f8ad8, bounce: 0x5a6078, ambient: 0.95, sea: 0x2c5274, deep: 0x1d3558, lamps: 1, tone: 0x304f94, mix: 0.36, dim: 0.8, cloud: 0x5f74a4 },
  { sun: 0xffeacb, power: 2.6, sky: 0xdcebff, bounce: 0xb8b0a0, ambient: 1, sea: 0x6cb2b4, deep: 0x458c98, lamps: 0.25, tone: 0xdfe8f4, mix: 0.08, dim: 1, cloud: 0xffffff },
];
interface Island { group: THREE.Group; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; paint: { value: number }; pools: THREE.Mesh | null; stage: number; bounce: number; paintGoal: number }
/** Turns an ellipse into a rounded box, so boats follow the coast of the outer islands. */
const square = (a: number): number => 1 / Math.sqrt(Math.sqrt(Math.cos(a) ** 4 + Math.sin(a) ** 4));
const v2: Vec = { x: 0, y: 0 }, v3 = new THREE.Vector3(), aim = new THREE.Vector3();

/** The home screen: a map of six small islands, their monuments, and your own snake going for a walk. */
export class HomeScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(27, 1, 5, 400);
  /** turn off the camera's slow drift and the celebration push */
  reduced = false;
  private readonly gl: THREE.WebGLRenderer; private readonly quality: Quality; private readonly u = makeUniforms(); private readonly trash: { dispose(): void }[] = [];
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.8); private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly islands: Island[] = []; private readonly still: THREE.Group = new THREE.Group(); private readonly props: THREE.MeshStandardMaterial;
  private readonly sea = { sea: { value: new THREE.Color() }, deep: { value: new THREE.Color() }, turned: { value: 0 } };
  private readonly drifters: { o: THREE.Object3D; kind: 'cloud' | 'boat' | 'whale'; phase: number }[] = []; private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly aurora: THREE.Mesh; private readonly beam: THREE.Mesh; private readonly pin: THREE.Group; private air: ReturnType<typeof makeAir> | null = null;
  private readonly fx: Fx; private readonly snakes: SnakeRenderer; private readonly hero = new Snake(); private readonly all: Snake[]; private readonly gen = [1];
  private stages: number[] = [-1, -1, -1, -1, -1, -1]; private world = 0; private here = 0; private mood = -1; private wide = true; private yaw = 0;
  private road = 0; private speed = 0; private rest = 0; private sinceRest = 0; private seen = false; private boopFor = 0;
  private w = 1; private h = 1; private dist = 60; private readonly center = new THREE.Vector3(); private party = 0; private partyAt = 0; private nextBurst = 0;

  constructor(renderer: THREE.WebGLRenderer, quality: Quality) {
    this.gl = renderer; this.quality = quality; const shadow = quality.shadow > 0;
    const env = makeEnvironment(renderer); this.scene.environment = env; this.scene.environmentIntensity = 0.75; this.trash.push(env);
    this.sun.castShadow = shadow; if (shadow) { const n = quality.id === 'high' ? 2048 : 1536; this.sun.shadow.mapSize.set(n, n); const c = this.sun.shadow.camera; c.left = c.bottom = -25; c.right = c.top = 25; c.near = 10; c.far = 120; this.sun.shadow.radius = 4; this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.05; }
    this.props = propMaterial(this.u); this.cloudMat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.4 }); this.trash.push(this.props, this.cloudMat);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.still);
    this.u.uTurn.value.set(1, 0, 0, 0);
    this.makeSea(); this.makeBridges(); BIOMES.forEach((b, i) => this.makeIsland(b.id, i));
    this.aurora = this.makeAurora(); this.beam = this.makeBeam(); this.pin = this.makePin(); this.makeDrifters();
    this.fx = new Fx(quality.particles); this.scene.add(this.fx.mesh); this.trash.push({ dispose: () => { this.fx.mesh.geometry.dispose(); (this.fx.mesh.material as THREE.Material).dispose(); } });
    this.snakes = new SnakeRenderer(quality); this.scene.add(this.snakes.group);
    const s = this.hero; s.kind = 'player'; s.setSize(420, true); s.radius = 0.86; s.length = s.targetLength = 15.5; s.fixedBody = true; s.skin = 'pip'; this.all = [s];
    this.walkTo(STOPS[0]! - 5); this.setWorld(1); this.setMonuments([0, 0, 0, 0, 0, 0]);
  }

  // ---------------------------------------------------------------- building
  private makeSea(): void {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.3 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u, this.sea);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      const isles = AT.map(([x, z], i) => `e = isle(w - vec2(${x.toFixed(2)}, ${z.toFixed(2)}), ${i}.0); d = min(d, e);`).join(' ');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 sea; uniform vec3 deep; uniform float turned; uniform float uTime; uniform float uLamps; uniform vec2 uSun; uniform sampler2D uNoise; uniform sampler2D uCells; varying vec3 vW;
        vec4 nz(vec2 p, float t) { return texture2D(uNoise, p / t); } float line(float d, float w) { float f = min(fwidth(d), 0.4) + 1e-4; return smoothstep(w + f, w - f, d); }
        float isle(vec2 p, float i) { float a = atan(p.y, p.x); return length(p) - ${SIZE.toFixed(2)} * (1.0 + 0.045 * sin(a * 3.0 + i * 2.1) + 0.025 * sin(a * 5.0 + i * 4.3)); }
        float shore(vec2 w) { float d = 1e3, e; ${isles} return d; }
        vec3 seaColor(vec2 w) {
          vec4 a = nz(w, 60.0), b = nz(w, 17.0); float d = shore(w) + (b.r - 0.5) * 1.3; vec3 c = mix(sea * 1.22 + 0.02, sea, smoothstep(0.0, 3.5, d)); c = mix(c, deep, smoothstep(3.0, 26.0, d + (a.r - 0.5) * 14.0));
          c *= 1.0 - 0.1 * smoothstep(-0.8, 1.2, 0.4 - shore(w + uSun * 1.8));
          c = mix(c, vec3(0.93, 0.98, 0.95) * (0.4 + 0.75 * dot(sea, vec3(1.0))), line(abs(d - 0.42 - 0.14 * sin(uTime * 0.9 + a.g * 20.0)), 0.13 + 0.1 * b.b) * 0.85);
          c += 0.055 * line(abs(d - 2.0 - 0.25 * sin(uTime * 0.7 + a.r * 16.0)), 0.07) + 0.035 * line(abs(d - 3.9 - 0.3 * sin(uTime * 0.6 + a.g * 14.0)), 0.06);
          vec2 o = (turned > 0.5 ? vec2(w.y, w.x) : w) / vec2(5.2, 3.1), g = floor(o), f = fract(o) - 0.5; float r = fract(sin(dot(g, vec2(41.3, 289.1))) * 43758.5); f.x += (r - 0.5) * 0.4; float curl = abs(f.y * 3.1 + 0.16 * cos(f.x * 26.0) + 0.05 * sin(uTime + r * 20.0));
          c += 0.07 * line(curl, 0.045) * step(abs(f.x), 0.2) * step(0.55, r) * smoothstep(3.5, 6.0, d); return c; }`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = seaColor(vW.xz);');
    };
    const g = new THREE.CircleGeometry(150, 40).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, m); mesh.position.y = -1.55; mesh.receiveShadow = true; this.scene.add(mesh); this.trash.push(g, m);
  }
  private makeBridges(): void {
    const k = new Kit(), plank = (x: number, z: number, ry: number, len: number): void => k.at(x, 0, z, ry, 1, () => {
      const n = Math.round(len / 0.42); for (let i = 0; i < n; i++) k.box(i % 3 === 1 ? 0xc99e6c : i % 3 ? 0xb98a59 : 0xd6af7d, (i - (n - 1) / 2) * 0.42, -0.02 - Math.abs(i - (n - 1) / 2) * 0.012, 0, 0.37, 0.12, 2.75, { bevel: 0.03, shade: 0.1 });
      for (const s of [-1, 1]) { for (const e of [-1, 1]) { k.tube(0x8a5f40, e * len * 0.48, -1.6, s * 1.5, 0.12, 0.14, 2.4, { seg: 7 }); k.ball(0xf1e4c6, e * len * 0.48, 0.88, s * 1.5, 0.17, 0.15, 0.17, { seg: 8 }); } let px = -len * 0.48, py = 0.62; for (let i = 1; i <= 6; i++) { const t = i / 6, x = -len * 0.48 + len * 0.96 * t, y = 0.62 - 1.1 * t * (1 - t); rod(k, 0xe9d8b4, px, py, s * 1.5, x, y, s * 1.5, 0.05, 0.05, 5); px = x; py = y; } } });
    for (const s of [-1, 1]) { plank(s * DX * 0.5, -LZ, 0, 3.0); plank(s * DX * 0.5, LZ, 0, 3.0); plank(s * LX, 0, Math.PI / 2, 3.0); }
    const g = k.bake(), mesh = new THREE.Mesh(g, this.props); mesh.castShadow = this.quality.shadow > 0; mesh.receiveShadow = true; this.still.add(mesh); this.trash.push(g);
  }
  private makeIsland(id: BiomeId, i: number): void {
    const [x0, z0] = AT[i]!, A = 56, rows = [[0, 0, 0], [0.35, 0, 0.35], [0.7, 0, 0.7], [0.9, 0, 0.9], [0.965, -0.04, 1], [0.995, -0.14, 1], [1, -0.34, 1], [0.985, -0.8, 1], [0.94, -1.3, 1], [0.9, -1.9, 1]] as const, p: number[] = [], rim: number[] = [], ix: number[] = [];
    rows.forEach(([r, y, e]) => { for (let j = 0; j <= A; j++) { const a = (j / A) * TAU, q = outline(i, a) * r; p.push(x0 + Math.cos(a) * q, y, z0 + Math.sin(a) * q); rim.push(e); } });
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < A; j++) { const a = r * (A + 1) + j, b = a + A + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1)); g.setIndex(ix); g.computeVertexNormals();
    // The center ring is degenerate; its normals must still point up.
    const n = g.getAttribute('normal'); for (let j = 0; j <= A * 2 + 1; j++) n.setXYZ(j, 0, 1, 0);
    const paint = { value: 1 }, look = LOOKS[id], mat = islandMaterial(id, look, this.u, { hAt: { value: new THREE.Vector2(x0, z0) }, hPaint: paint }, PATH_GLSL), ground = new THREE.Mesh(g, mat); ground.receiveShadow = true; ground.castShadow = this.quality.shadow > 0; this.still.add(ground); this.trash.push(g, mat);
    const group = new THREE.Group(); group.position.set(x0, 0, z0); this.scene.add(group);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.props); mesh.castShadow = this.quality.shadow > 0; mesh.receiveShadow = true; group.add(mesh);
    this.islands.push({ group, mesh, mat, paint, pools: null, stage: -1, bounce: 0, paintGoal: 1 });
  }
  /** Middle of the monument, relative to its island: always on the side away from the road. */
  private plotAt(i: number): readonly [number, number] { return PLOTS[i]!; }
  private buildIsland(i: number, stage: number): void {
    const id = BIOMES[i]!.id, it = this.islands[i]!, k = new Kit(), rng = new Rng(91 + i * 17), d = DECOR[id], [mx, mz] = this.plotAt(i), face = this.yaw, [x0, z0] = AT[i]!;
    const taken: [number, number, number][] = [[mx, mz, stage === 3 ? 3.3 : 2.7]];
    k.at(mx, 0, mz, face, stage === 0 ? 0.9 : 0.84, () => MONUMENTS[id][stage]!(k, new Rng(5 + i)));
    const free = (x: number, z: number, r: number): boolean => { const a = Math.atan2(z, x); return Math.hypot(x, z) + r * 0.95 < outline(i, a) - 0.2 && Math.abs(road(x + x0, z + z0)) > 1.35 + r && taken.every(([p, q, w]) => (p - x) ** 2 + (q - z) ** 2 > (w + r) ** 2); };
    const put = (p: (k: Kit, r: Rng) => void, r: number, s: number, turned: boolean): void => { for (let t = 0; t < 60; t++) { const a = rng.range(0, TAU), q = SIZE * Math.sqrt(rng.next()), x = Math.cos(a) * q, z = Math.sin(a) * q; if (!free(x, z, r)) continue; taken.push([x, z, r]); k.phase = rng.next(); k.at(x, 0, z, turned ? face + rng.range(-0.5, 0.5) : rng.range(0, TAU), s, () => p(k, rng)); k.phase = 0; return; } };
    // Every stage furnishes the island a little more, so the whole region visibly wakes up.
    for (const p of d.base) put(p, 0.85, rng.range(0.92, 1.12), true);
    for (let s = 0; s < stage; s++) for (const p of d.stages[s]!) put(p, 0.85, rng.range(0.95, 1.1), true);
    for (let n = 0; n < Math.round((9 + stage * 6) * this.quality.props); n++) put(d.tufts[n % d.tufts.length]!, 0.22, rng.range(0.75, 1), false);
    it.mesh.geometry.dispose(); it.mesh.geometry = k.bake(); it.stage = stage; it.paintGoal = [0.72, 0.86, 0.95, 1][stage]!;
    if (it.pools) { it.group.remove(it.pools); it.pools.geometry.dispose(); (it.pools.material as THREE.Material).dispose(); it.pools = null; }
    if (k.pools.length) { for (const p of k.pools) { p.x += x0; p.z += z0; } it.pools = poolMesh(k.pools, this.u); it.group.add(it.pools); }
  }
  private makeAurora(): THREE.Mesh {
    const g = new THREE.PlaneGeometry(1, 1, 60, 1), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: this.u.uTime, uLamps: this.u.uLamps },
      vertexShader: 'uniform float uTime; varying vec2 q; void main() { q = uv; float a = uv.x * 5.4 + 0.5 + uTime * 0.06; float r = 3.3 + 0.55 * sin(uv.x * 17.0 + uTime * 0.8); vec3 p = vec3(cos(a) * r, 5.2 + 0.5 * sin(uv.x * 9.0 + uTime * 0.6) + uv.y * (2.3 + 0.7 * sin(uv.x * 23.0 + uTime)), sin(a) * r); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform float uTime; uniform float uLamps; varying vec2 q; void main() { float b = 0.55 + 0.45 * sin(q.x * 70.0 + sin(q.x * 31.0 + uTime) * 2.0); float a = smoothstep(0.0, 0.18, q.y) * pow(1.0 - q.y, 1.4) * smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x) * (0.45 + 0.55 * b); vec3 c = mix(vec3(0.15, 0.85, 0.6), vec3(0.35, 0.55, 0.95), smoothstep(0.1, 0.9, q.y + 0.2 * sin(q.x * 8.0 + uTime * 0.5))); gl_FragColor = vec4(c * a * (0.45 + 0.5 * uLamps), 1.0); }' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 7; this.islands[2]!.group.add(mesh); this.trash.push(g, m); return mesh;
  }
  private makeBeam(): THREE.Mesh {
    const g = new THREE.CylinderGeometry(1.5, 0.3, 9, 20, 1, true).translate(0, 4.5, 0).rotateZ(-Math.PI / 2 - 0.13), g2 = g.clone().rotateY(Math.PI), both = new THREE.BufferGeometry(), a = g.getAttribute('position'), b = g2.getAttribute('position'), p = new Float32Array(a.count * 6), uv = new Float32Array(a.count * 4), ix: number[] = [];
    p.set(a.array as Float32Array, 0); p.set(b.array as Float32Array, a.count * 3); uv.set(g.getAttribute('uv').array as Float32Array, 0); uv.set(g.getAttribute('uv').array as Float32Array, a.count * 2); for (let q = 0; q < 2; q++) for (let i = 0; i < g.index!.count; i++) ix.push(g.index!.getX(i) + q * a.count);
    both.setAttribute('position', new THREE.BufferAttribute(p, 3)); both.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); both.setIndex(ix); g.dispose(); g2.dispose();
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uLamps: this.u.uLamps }, vertexShader: 'varying float k; void main() { k = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uLamps; varying float k; void main() { gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * pow(1.0 - k, 1.6) * (0.10 + 0.24 * uLamps), 1.0); }' });
    const mesh = new THREE.Mesh(both, m); mesh.visible = false; mesh.renderOrder = 7; this.islands[4]!.group.add(mesh); this.trash.push(both, m); return mesh;
  }
  /** A wooden pointer that bobs over the biome of the world you will play next. */
  private makePin(): THREE.Group {
    const k = new Kit(), red = 0xe9502c; k.cone(red, 0, -0.1, 0, 0.8, 1.25, { rx: Math.PI, seg: 20, shade: 0, tip: red }); k.ball(red, 0, 0.3, 0, 0.95, 0.95, 0.8, { seg: 22, shade: 0.1 });
    k.tube(0xfff4dc, 0, 0.34, 0.6, 0.52, 0.56, 0.24, { rx: Math.PI / 2, seg: 20, shade: 0 }); k.tube(0x2f9e77, 0, 0.34, 0.78, 0.26, 0.28, 0.12, { rx: Math.PI / 2, seg: 16, shade: 0 });
    const g = k.bake(), o = new THREE.Group(), m = new THREE.Mesh(g, this.props); m.castShadow = this.quality.shadow > 0; o.add(m); this.scene.add(o); this.trash.push(g); return o;
  }
  private makeDrifters(): void {
    const puff = (seed: number): THREE.BufferGeometry => { const k = new Kit(), r = new Rng(seed), n = 6; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 1.35, s = 1.75 - Math.abs(i - (n - 1) / 2) * 0.36; k.ball(0xffffff, x, r.range(-0.1, 0.35), r.range(-0.6, 0.6), s * 1.05, s * 0.72, s, { seg: 16, shade: 0 }); } k.ball(0xffffff, 0.4, 0.9, -0.2, 1.5, 1.05, 1.3, { seg: 16, shade: 0 }); return k.bake(); };
    for (let i = 0; i < 6; i++) { const g = puff(i + 3), m = new THREE.Mesh(g, this.cloudMat); m.scale.setScalar(1.15 + (i % 3) * 0.35); this.scene.add(m); this.trash.push(g); this.drifters.push({ o: m, kind: 'cloud', phase: i / 6 }); }
    const f = FURNITURE.tidepool.far[1]![0], boat = new Kit(); boat.at(0, 0, 0, 0, 0.42, () => f(boat, new Rng(1))); const bg = boat.bake(); this.trash.push(bg);
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(bg, this.props); m.castShadow = this.quality.shadow > 0; this.scene.add(m); this.drifters.push({ o: m, kind: 'boat', phase: i / 2 }); }
    const whale = new Kit(); whale.at(0, 0, 0, 0, 0.36, () => FURNITURE.floe.far[1]![0](whale, new Rng(1))); const wg = whale.bake(), w = new THREE.Mesh(wg, this.props); this.scene.add(w); this.trash.push(wg); this.drifters.push({ o: w, kind: 'whale', phase: 0.3 });
  }

  // ---------------------------------------------------------------- what the app sets
  /** Six numbers 0..3, one per biome. Only islands that changed are rebuilt. */
  setMonuments(stages: readonly number[]): void {
    for (let i = 0; i < 6; i++) { const s = Math.max(0, Math.min(3, Math.floor(stages[i] ?? 0))); if (s === this.stages[i]) continue; this.stages[i] = s; this.buildIsland(i, s); if (!this.seen) this.islands[i]!.paint.value = this.islands[i]!.paintGoal; }
    this.aurora.visible = this.stages[2] === 3; this.beam.visible = this.stages[4] === 3;
  }
  setSkin(id: string): void { if (this.hero.skin !== id) { this.hero.skin = id; this.gen[0]!++; } }
  /** The world to play next: marks its island and sets the hour of the map. */
  setWorld(world: number): void {
    if (world === this.world) return; this.world = world; const here = biomeIndex(world), mood = biomeVisit(world) % MOODS.length;
    if (here !== this.here || !this.seen) { this.here = here; if (!this.seen) this.walkTo(STOPS[here]! - 3.5); }
    if (mood !== this.mood) { this.mood = mood; this.applyMood(MOODS[mood]!); }
  }
  private applyMood(m: Mood): void {
    this.sun.color.setHex(m.sun); this.sun.intensity = m.power; this.hemi.color.setHex(m.sky); this.hemi.groundColor.setHex(m.bounce); this.hemi.intensity = m.ambient; this.u.uLamps.value = m.lamps;
    this.sea.sea.value.setHex(m.sea); this.sea.deep.value.setHex(m.deep); this.scene.background = new THREE.Color(m.deep); this.scene.fog = new THREE.Fog(m.deep, 90, 230); this.cloudMat.color.setHex(m.cloud); this.cloudMat.emissive.setHex(m.cloud).multiplyScalar(m.lamps === 1 ? 0.06 : 0.16);
    for (const i of this.islands) i.mat.color.setHex(mixHex(0xffffff, m.tone, m.mix * 1.5)).multiplyScalar(m.dim);
    if (this.air) { this.scene.remove(this.air.mesh); this.air.mesh.geometry.dispose(); this.air.mesh.material.dispose(); }
    const look: BiomeLook = { ...LOOKS.clover, hour: m.lamps === 1 ? 'night' : 'noon', weather: m.lamps === 1 ? 'clear' : 'petals' }; this.air = makeAir(m.lamps >= 0.8 ? 'hollow' : 'clover', look, { ...this.quality, particles: this.quality.particles * 0.55 }, new Rng(3), this.u, 62); this.air.center.set(0, 0); this.scene.add(this.air.mesh);
  }

  /** Frames the whole map inside the free part of the screen. Tall screens look along the map, wide ones across it. */
  resize(w: number, h: number, insets: Insets): void {
    this.w = w; this.h = h; const cw = Math.max(80, w - insets.left - insets.right), ch = Math.max(80, h - insets.top - insets.bottom), wide = cw > ch * 0.95, cam = this.camera, pitch = wide ? 0.84 : 0.92;
    const yaw = wide ? 0 : -Math.PI / 2;
    if (yaw !== this.yaw || !this.seen) { this.yaw = yaw; for (let i = 0; i < 6; i++) if (this.stages[i]! >= 0) this.buildIsland(i, this.stages[i]!); }
    this.wide = wide; this.center.set(0, 0, 0); this.sea.turned.value = wide ? 0 : 1; cam.aspect = w / h; cam.clearViewOffset();
    let lo = 20, hi = 260, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (let n = 0; n < 14; n++) {
      const d = (lo + hi) / 2; this.placeCamera(d, pitch, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); x0 = y0 = 1e9; x1 = y1 = -1e9;
      for (let i = 0; i < 6; i++) for (let a = 0; a < 8; a++) for (const y of [-1, 8.4]) { const high = y > 2, [mx, mz] = this.plotAt(i); v3.set(AT[i]![0] + (high ? mx : Math.cos(a * 0.785) * SIZE * 0.97), y, AT[i]![1] + (high ? mz : Math.sin(a * 0.785) * SIZE * 0.97)).project(cam); const px = (v3.x * 0.5 + 0.5) * w, py = (0.5 - v3.y * 0.5) * h; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      if (x1 - x0 > cw * (wide ? 0.97 : 1.03) || y1 - y0 > ch) lo = d; else hi = d;
    }
    this.dist = hi; this.pitch = pitch; this.placeCamera(hi, pitch, 0, 0);
    const ox = (x0 + x1) / 2 - (insets.left + cw / 2), oy = (y0 + y1) / 2 - (insets.top + ch / 2);
    cam.setViewOffset(w, h, ox, oy, w, h); cam.updateProjectionMatrix();
    // The light always comes from the upper left of the picture.
    const a = yaw; this.sunDir.set(-0.62, 1, -0.42).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); this.sun.position.copy(this.sunDir).multiplyScalar(48); this.u.uSun.value.set(this.sunDir.x, this.sunDir.z).normalize();
  }
  private pitch = 0.9; private readonly sunDir = new THREE.Vector3();
  private placeCamera(d: number, pitch: number, dx: number, dy: number): void {
    const yaw = this.yaw + dx, c = Math.cos(pitch + dy); aim.copy(this.center); this.camera.position.set(aim.x + Math.sin(yaw) * c * d, aim.y + Math.sin(pitch + dy) * d, aim.z + Math.cos(yaw) * c * d); this.camera.lookAt(aim);
  }

  // ---------------------------------------------------------------- life
  private walkTo(d: number): void { this.road = d; const s = this.hero, start = d - s.length - 8; along(start, v2); const x = v2.x, y = v2.y; along(start + 0.1, v2); s.place(x, y, Math.atan2(v2.y - y, v2.x - x)); for (let t = start; t < d; t += 0.15) { along(t, v2); s.moveTo(v2.x, v2.y); } this.steer(d); s.heading = s.desired; }
  /** Moves the hero along the road with a lazy weave. */
  private steer(d: number): void { const s = this.hero, wob = Math.sin(d * 0.55) * 0.34; along(d + 0.4, v2); const ax = v2.x, ay = v2.y; along(d, v2); const l = Math.hypot(ax - v2.x, ay - v2.y) || 1, tx = (ax - v2.x) / l, ty = (ay - v2.y) / l; s.moveTo(v2.x - ty * wob, v2.y + tx * wob); s.desired = Math.atan2(ty, tx) + Math.cos(d * 0.55) * 0.18; }
  private live(dt: number): void {
    const s = this.hero, f = this.snakes.faces[0]!; this.sinceRest += dt; this.boopFor = Math.max(0, this.boopFor - dt);
    if (this.rest > 0) {
      this.rest -= dt; this.speed += (0 - this.speed) * Math.min(1, dt * 5);
      // Turn towards the viewer, as far as a neck goes, and say hello.
      const to = Math.atan2(this.camera.position.z - s.y, this.camera.position.x - s.x), off = Math.max(-1.35, Math.min(1.35, wrap(to - s.desired))), sway = Math.sin(this.u.uTime.value * 1.3) * 0.07; s.heading += wrap(s.desired + off + sway - s.heading) * Math.min(1, dt * 4.5);
      if (f.nextTongue > 1.7) f.nextTongue = 0.42 + ((f.nextTongue * 7.7) % 1) * 1.1; if (f.nextBlink > 1.9) f.nextBlink = 0.6 + ((f.nextBlink * 5.3) % 1) * 1.1;
      if (this.rest <= 0) this.sinceRest = 0;
    } else {
      this.speed += (3.1 - this.speed) * Math.min(1, dt * 1.6); s.heading += wrap(s.desired - s.heading) * Math.min(1, dt * 5);
      const near = Math.abs(((this.road - STOPS[this.here]! + LOOP * 1.5) % LOOP) - LOOP / 2) < 0.4;
      if ((near && this.sinceRest > 6) || this.sinceRest > 14) this.rest = near ? 6.5 : 4;
    }
    this.road += this.speed * dt; if (this.speed > 0.02) this.steer(this.road); else s.moved = 0;
    s.stun = this.rest > 0 ? 1 : 0; if (this.boopFor > 0) f.pop = Math.max(f.pop, Math.sin(this.boopFor * 9) * this.boopFor);
  }
  /** Tapping the snake: it hops, sticks out its tongue and hearts fly. */
  boop(): void { this.boopFor = 0.7; this.rest = Math.max(this.rest, 2.4); const f = this.snakes.faces[0]!; f.nextTongue = 0.42; f.pulse = 1; this.fx.burst({ x: this.hero.x, y: 2, z: this.hero.y, n: 7, color: 0xff8fb1, color2: 0xf2542d, speed: 2.4, up: 4, size: 0.42, life: 1.1, shape: Shape.heart, gravity: 3 }); }
  /** A monument was just built: it springs up, confetti rains, the camera leans in. */
  celebrate(biome: number): void { this.party = 3.4; this.partyAt = biome; this.nextBurst = 0; this.islands[biome]!.bounce = 1; this.islands[biome]!.paint.value = Math.max(0.35, this.islands[biome]!.paintGoal - 0.4); }
  private cheer(dt: number): void {
    if (this.party <= 0) return; this.party -= dt; this.nextBurst -= dt; const [x0, z0] = AT[this.partyAt]!, [mx, mz] = this.plotAt(this.partyAt), x = x0 + mx, z = z0 + mz, first = this.nextBurst < -0.5 || this.party > 3.35;
    if (first) { this.fx.ring(x, z, 6, 0xfff0c0, 0.8); this.fx.burst({ x, y: 0.5, z, n: 26, color: 0xfff4dc, color2: LOOKS[BIOMES[this.partyAt]!.id].ground[1], speed: 7, up: 1.5, size: 0.7, life: 0.9, shape: Shape.puff, spread: 1.5 }); }
    if (this.nextBurst <= 0 && this.party > 0.8) { this.nextBurst = 0.34; const c = [[0xffb627, 0xfff0b0], [0xf2542d, 0xffb39a], [0x1fa7a0, 0xbdf0e4], [0x7fae5c, 0xffe27a]][Math.floor(this.party * 3) % 4]!, a = this.party * 5; this.fx.burst({ x: x + Math.cos(a) * 1.8, y: 4.5, z: z + Math.sin(a) * 1.8, n: 22, color: c[0]!, color2: c[1]!, speed: 4.6, up: 6, size: 0.3, life: 1.7, shape: this.nextBurst * 100 % 2 > 1 ? Shape.star : Shape.square, gravity: 7, drag: 1.6 }); }
  }
  render(time: number, dt: number): void {
    this.seen = true; const u = this.u; u.uTime.value = time;
    this.live(dt); this.cheer(dt);
    for (let i = 0; i < 6; i++) {
      const it = this.islands[i]!; it.bounce = Math.max(0, it.bounce - dt * 0.8); it.paint.value += (it.paintGoal - it.paint.value) * Math.min(1, dt * 1.4);
      const b = it.bounce, t = 1 - b, s = b > 0 && !this.reduced ? (t < 0.25 ? 0.35 + 0.65 * Math.sin((t / 0.25) * 1.57) * 1.0 : 1 + 0.16 * Math.sin((t - 0.25) * 21) * Math.exp(-(t - 0.25) * 7)) : 1; it.mesh.scale.set(1 + (1 - s) * 0.12, s, 1 + (1 - s) * 0.12);
    }
    const [mx, mz] = this.plotAt(2); this.aurora.position.set(mx, 0, mz); const [bx, bz] = this.plotAt(4); this.beam.position.set(bx, 5.15, bz); this.beam.rotation.y = time * 0.55;
    const [px, pz] = this.plotAt(this.here), top = PIN_AT[this.stages[this.here]!]!; this.pin.position.set(AT[this.here]![0] + px, top + 0.9 + Math.sin(time * 2.6) * 0.28, AT[this.here]![1] + pz); this.pin.rotation.set(0, 0, 0); this.pin.rotateY(this.yaw + Math.sin(time * 1.3) * 0.28); this.pin.rotateX(-0.5); this.pin.scale.setScalar(this.wide ? 1.05 : 1.2);
    for (const d of this.drifters) {
      if (d.kind === 'cloud') {
        // On an ellipse in view space; wider towards the viewer, where the cloud's own height would push it over the coast.
        const a = (d.phase + time * 0.0035) * TAU, c = Math.cos(this.yaw), n = Math.sin(this.yaw), near = Math.max(0, Math.sin(a)), sq = square(a), px2 = Math.cos(a) * sq * (this.wide ? 34 : 21), pz2 = Math.sin(a) * sq * (this.wide ? 21 + near * 1.5 : 29 + near * 4);
        d.o.position.set(px2 * c + pz2 * n, 1.6 - near * 1.8 + Math.sin(time * 0.3 + d.phase * 9) * 0.35, -px2 * n + pz2 * c); d.o.rotation.y = this.yaw + Math.sin(d.phase * 20) * 0.3;
      }
      else { const w = d.kind === 'whale', a = d.phase * TAU + time * (w ? -0.02 : 0.028), rx = w ? 25.5 : 23.6, rz = w ? 18 : 16.2; d.o.position.set(Math.cos(a) * rx * square(a), -1.55 + (w ? Math.sin(time * 0.5) * 0.35 - 0.15 : Math.sin(time * 1.4 + d.phase * 8) * 0.07), Math.sin(a) * rz * square(a)); d.o.rotation.set(0, -a - (w ? -Math.PI / 2 : Math.PI / 2), w ? 0 : Math.sin(time * 1.1 + d.phase * 5) * 0.05); }
    }
    const lean = this.reduced ? 0 : 1, push = this.party > 0 && !this.reduced ? Math.min(1, (3.4 - this.party) * 1.6) * Math.min(1, this.party * 1.2) : 0, e = push * push * (3 - 2 * push);
    const [cx, cz] = this.plotAt(this.partyAt); this.center.set((AT[this.partyAt]![0] + cx) * 0.7 * e, 0, (AT[this.partyAt]![1] + cz) * 0.7 * e);
    this.placeCamera(this.dist * (1 - 0.24 * e), this.pitch, Math.sin(time * 0.17) * 0.035 * lean, Math.sin(time * 0.13) * 0.014 * lean);
    this.snakes.update(this.all, this.gen, this.draw(time, dt)); this.fx.update(time);
    this.gl.info.reset(); this.gl.render(this.scene, this.camera);
  }
  private readonly opts = { cx: 0, cy: 0, range: 60, king: -1, me: 0, time: 0, dt: 0, alpha: 1 };
  private draw(time: number, dt: number): typeof this.opts { this.opts.time = time; this.opts.dt = dt; this.opts.king = this.rest > 0 ? 0 : -1; return this.opts; }

  /** What is under a point of the screen (CSS pixels)? */
  pick(x: number, y: number): HomePick {
    const cam = this.camera; cam.updateMatrixWorld(); const px = (p: THREE.Vector3): number => { p.project(cam); const dx = (p.x * 0.5 + 0.5) * this.w - x, dy = (0.5 - p.y * 0.5) * this.h - y; return Math.sqrt(dx * dx + dy * dy); };
    const s = this.hero; let near = px(v3.set(s.x, 0.9, s.y)); for (let d = 1; d < s.length * 0.8; d += 1.2) { s.at(d, v2); near = Math.min(near, px(v3.set(v2.x, 0.8, v2.y))); }
    const unit = this.h / (2 * Math.tan((cam.fov * Math.PI) / 360) * this.dist); if (near < Math.max(24, unit * 1.3)) return { kind: 'snake' };
    let best = -1, d = Math.max(34, unit * 4.4); for (let i = 0; i < 6; i++) { const [mx, mz] = this.plotAt(i); for (const up of [0.5, 2 + this.stages[i]! * 1.2]) { const q = px(v3.set(AT[i]![0] + mx, up, AT[i]![1] + mz)); if (q < d) { d = q; best = i; } } }
    return best < 0 ? null : { kind: 'monument', biome: best };
  }
  dispose(): void {
    for (const t of this.trash) t.dispose(); this.snakes.dispose(); if (this.air) { this.air.mesh.geometry.dispose(); this.air.mesh.material.dispose(); }
    for (const i of this.islands) { i.mesh.geometry.dispose(); if (i.pools) { i.pools.geometry.dispose(); (i.pools.material as THREE.Material).dispose(); } } this.sun.dispose();
  }
}
