import * as THREE from 'three';
import { applyAct, type Act } from './show.ts';
import { TAU, wrap, type Snake, type Vec } from '@snake/sim';
import { DATA_N, SPINE_N } from './skin-shader.ts';
import { makeBodyMaterial, makeHeadMaterial, type SkinUniforms } from './skin-material.ts';
import { headGeometry } from './silhouettes.ts';
import { packSkin } from './skins.ts';
import type { Quality } from './quality.ts';

export const MAX_ROWS = 40;
const HEAD_CAP = 24;

/** Everything about a snake that only the eye cares about. */
export class Face {
  lookX = 0; lookY = 0; blink = 0; nextBlink = 1; jaw = 0; jawGoal = 0; brow = 0; browGoal = 0; smile = 0; smileGoal = 0.2;
  tongue = 0; nextTongue = 2; pop = 0; flash = 0; pulse = 0; lift = 0; gen = -1; roll = 0; lastHeading = 0; wave = Math.random() * 10; seed = Math.random();
  readonly bulgeAt = new Float32Array(4).fill(-1); readonly bulgeSize = new Float32Array(4);
  swallow(size: number): void {
    let k = 0; for (let i = 0; i < 4; i++) { if (this.bulgeAt[i]! < 0) { k = i; break; } if (this.bulgeAt[i]! > this.bulgeAt[k]!) k = i; }
    this.bulgeAt[k] = 0; this.bulgeSize[k] = size;
  }
  reset(): void { this.jaw = this.jawGoal = this.pop = this.flash = this.pulse = this.lift = 0; this.bulgeAt.fill(-1); }
}

interface HeadBatch { mesh: THREE.InstancedMesh; rows: THREE.InstancedBufferAttribute; count: number }
export interface DrawOptions { cx: number; cy: number; range: number; king: number; me: number; time: number; dt: number; alpha: number; seesFood?: (s: Snake) => Vec | null }

const v: Vec = { x: 0, y: 0 };
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();

export class SnakeRenderer {
  readonly group = new THREE.Group();
  readonly faces: Face[] = [];
  readonly uniforms: SkinUniforms;
  /** head transforms of the last frame, for crowns, trails and labels: x, height, y, heading, radius per slot */
  readonly headX = new Float32Array(MAX_ROWS); readonly headY = new Float32Array(MAX_ROWS); readonly headZ = new Float32Array(MAX_ROWS); readonly headA = new Float32Array(MAX_ROWS);
  readonly shown = new Uint8Array(MAX_ROWS);
  /** texture row of each slot this frame, -1 when it is not drawn */
  readonly rowOf = new Int8Array(MAX_ROWS).fill(-1);
  private readonly spine: Float32Array; private readonly tex: THREE.DataTexture;
  private readonly body: THREE.Mesh; private readonly geo: THREE.InstancedBufferGeometry;
  private readonly data: Float32Array; private readonly dataTex: THREE.DataTexture;
  private readonly heads = new Map<number, HeadBatch>();
  private readonly headMat: ReturnType<typeof makeHeadMaterial>;
  private readonly shadows: boolean;
  private readonly sx = new Float32Array(SPINE_N); private readonly sy = new Float32Array(SPINE_N);

  constructor(quality: Quality) {
    this.shadows = quality.shadow > 0;
    this.spine = new Float32Array(SPINE_N * MAX_ROWS * 4);
    this.tex = new THREE.DataTexture(this.spine, SPINE_N, MAX_ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.data = new Float32Array(DATA_N * MAX_ROWS * 4);
    this.dataTex = new THREE.DataTexture(this.data, DATA_N, MAX_ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.dataTex.minFilter = this.dataTex.magFilter = THREE.NearestFilter;
    this.uniforms = { uSpine: { value: this.tex }, uData: { value: this.dataTex }, uTime: { value: 0 } };

    const g = new THREE.InstancedBufferGeometry(), R = quality.rings, A = quality.radial, p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) p.push(i / R, -Math.PI + (j / A) * Math.PI * 2, 0);
    for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3));
    g.setIndex(ix);
    g.setAttribute('iRow', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX_ROWS }, (_, i) => i), 1));
    g.instanceCount = 0;
    this.geo = g;
    const mat = makeBodyMaterial(this.uniforms);
    this.body = new THREE.Mesh(g, mat.main); this.body.customDepthMaterial = mat.depth;
    this.body.frustumCulled = false; this.body.castShadow = this.body.receiveShadow = this.shadows;
    this.group.add(this.body);
    this.headMat = makeHeadMaterial(this.uniforms);
    for (let i = 0; i < MAX_ROWS; i++) this.faces.push(new Face());
  }

  /** the one snake that is arriving or celebrating */
  readonly act: Act = { slot: -1, kind: 'enter', id: '', t: 0, heading: 0, on: false };
  private batch(sil: number): HeadBatch {
    let b = this.heads.get(sil);
    if (b) return b;
    const g = headGeometry(sil).clone(), rows = new THREE.InstancedBufferAttribute(new Float32Array(HEAD_CAP), 1); rows.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iRow', rows);
    const mesh = new THREE.InstancedMesh(g, this.headMat.main, HEAD_CAP);
    mesh.customDepthMaterial = this.headMat.depth; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = this.shadows;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    b = { mesh, rows, count: 0 }; this.heads.set(sil, b);
    return b;
  }

  update(snakes: readonly Snake[], gen: readonly number[], o: DrawOptions): void {
    this.uniforms.uTime.value = o.time;
    for (const b of this.heads.values()) b.count = 0;
    let row = 0;
    for (let i = 0; i < snakes.length && i < MAX_ROWS; i++) {
      const s = snakes[i]!, f = this.faces[i]!;
      this.shown[i] = 0; this.rowOf[i] = -1;
      if (f.gen !== gen[i]) { f.gen = gen[i]!; f.reset(); f.lastHeading = s.heading; }
      if (!s.alive || s.hidden) continue;
      this.animate(s, f, snakes, o);
      const reach = o.range + s.length;
      if ((s.x - o.cx) ** 2 + (s.y - o.cy) ** 2 > reach * reach) continue;
      if (this.writeSpine(s, f, row, o)) { this.writeInstance(s, f, row, o); this.shown[i] = 1; this.rowOf[i] = row; row++; }
    }
    this.geo.instanceCount = row;
    this.body.visible = row > 0;
    if (row) {
      this.tex.needsUpdate = true; this.dataTex.needsUpdate = true;
    }
    for (const b of this.heads.values()) {
      b.mesh.count = b.count; b.mesh.visible = b.count > 0;
      if (!b.count) continue;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.rows.needsUpdate = true;
    }
  }

  /** Drawn body of a slot at t (0 = neck, 1 = tail tip): x, height, z, thickness factor, direction toward the head (x, z). */
  bodyAt(slot: number, t: number, out: Float32Array): boolean {
    const row = this.rowOf[slot]!; if (row < 0) return false;
    const f = Math.max(0, Math.min(SPINE_N - 1.001, t * (SPINE_N - 1))), i = Math.floor(f), k = f - i, a = (row * SPINE_N + i) * 4, sp = this.spine;
    for (let j = 0; j < 4; j++) out[j] = sp[a + j]! + (sp[a + 4 + j]! - sp[a + j]!) * k;
    const p = Math.max(0, i - 1), n = Math.min(SPINE_N - 1, i + 2), dx = sp[(row * SPINE_N + p) * 4]! - sp[(row * SPINE_N + n) * 4]!, dz = sp[(row * SPINE_N + p) * 4 + 2]! - sp[(row * SPINE_N + n) * 4 + 2]!, l = Math.sqrt(dx * dx + dz * dz) || 1;
    out[4] = dx / l; out[5] = dz / l;
    return true;
  }

  private animate(s: Snake, f: Face, all: readonly Snake[], o: DrawOptions): void {
    const dt = o.dt, k = Math.min(1, dt * 9);
    // Who holds this snake's attention? The nearest head, else food, else the road.
    let lx = 0, ly = 0, fear = 0, near = 14 + s.radius * 3, hungry = 0;
    for (let i = 0; i < all.length; i++) {
      const n = all[i]!; if (n === s || !n.alive || n.hidden || n.kind === 'wave') continue;
      const dx = n.x - s.x, dy = n.y - s.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > near) continue;
      near = d; const a = wrap(Math.atan2(dy, dx) - s.heading);
      lx = Math.sin(a); ly = Math.cos(a) * 0.4;
      const bigger = n.size > s.size * 1.05; fear = bigger ? 1 - d / 16 : 0; hungry = !bigger && Math.abs(a) < 1 && d < 7 + s.radius ? 1 : 0;
    }
    if (near > 9 && o.seesFood) { const t = o.seesFood(s); if (t) { const a = wrap(Math.atan2(t.y - s.y, t.x - s.x) - s.heading); lx = Math.sin(a); ly = 0.1; } }
    f.lookX += (lx - f.lookX) * k; f.lookY += (ly - f.lookY) * k;
    const caught = s.coiledBy >= 0, king = o.king === s.id;
    f.browGoal = caught ? -1 : s.kind === 'boss' ? 0.9 : s.hostile ? 1 : fear > 0.35 ? -0.9 : hungry ? 0.8 : king ? 0.35 : 0;
    f.smileGoal = caught || fear > 0.35 ? 0 : king ? 0.9 : 0.35;
    f.brow += (f.browGoal - f.brow) * k; f.smile += (f.smileGoal - f.smile) * k;
    f.jawGoal = caught ? 0.45 + 0.2 * Math.sin(o.time * 18) : hungry ? 0.75 : 0;
    if (f.jaw > f.jawGoal) f.jaw = Math.max(f.jawGoal, f.jaw - dt * 5); else f.jaw += (f.jawGoal - f.jaw) * Math.min(1, dt * 14);
    f.nextBlink -= dt; if (f.nextBlink < 0) f.nextBlink = 1.6 + Math.random() * 3.6;
    f.blink = f.nextBlink < 0.13 ? 1 : fear > 0.35 || caught ? -0.12 : s.brain === 'sleepy' ? 0.62 : 0.14;
    f.nextTongue -= dt; if (f.nextTongue < 0) f.nextTongue = 2.2 + Math.random() * 4;
    f.tongue = f.nextTongue < 0.42 && f.jaw < 0.2 ? Math.sin((f.nextTongue / 0.42) * Math.PI) : f.jaw > 0.3 ? 0.35 : 0;
    f.pop = Math.max(0, f.pop - dt * 5); f.flash += ((s.hurtFlash > 0 ? 1 : 0) - f.flash) * Math.min(1, dt * 12); f.pulse = Math.max(0, f.pulse - dt * 2.4);
    f.lift += ((s.coilTarget >= 0 ? 1 : 0) - f.lift) * Math.min(1, dt * 6);
    const turn = wrap(s.heading - f.lastHeading) / Math.max(dt, 1e-3); f.lastHeading = s.heading;
    f.roll += (Math.max(-1, Math.min(1, turn * 0.12)) - f.roll) * k;
    f.wave += dt * (s.dashing ? 17 : 9) * (s.stun > 0 ? 0.2 : 1);
    const speed = 13 + s.length * 0.75;
    for (let i = 0; i < 4; i++) if (f.bulgeAt[i]! >= 0) { f.bulgeAt[i]! += dt * speed; if (f.bulgeAt[i]! > s.length) f.bulgeAt[i] = -1; }
  }

  private writeSpine(s: Snake, f: Face, row: number, o: DrawOptions): boolean {
    const lag = (1 - o.alpha) * s.moved, L = s.length, R = s.radius, at0 = row * SPINE_N * 4, sp = this.spine;
    const sink = (1 - s.presence) * (R * 2.6), amp = R * 0.13;
    let seen = false; const range2 = o.range * o.range;
    let ax = 0, ay = 0;
    // Bounces leave corners in the path. Averaging over about one body radius turns them into bends.
    const sx = this.sx, sy = this.sy, soft = Math.min(L * 0.06, R * 0.9);
    for (let i = 0; i < SPINE_N; i++) {
      const d = lag + (i / (SPINE_N - 1)) * L, w = Math.min(soft, i === 0 ? 0 : d - lag);
      s.at(d, v); let x = v.x * 2, y = v.y * 2;
      s.at(d - w, v); x += v.x; y += v.y; s.at(d + w, v); x += v.x; y += v.y; s.at(d - w * 0.5, v); x += v.x; y += v.y; s.at(d + w * 0.5, v); x += v.x; y += v.y;
      sx[i] = x / 6; sy[i] = y / 6;
    }
    for (let i = 0; i < SPINE_N; i++) {
      const t = i / (SPINE_N - 1), d = t * L, k = at0 + i * 4;
      let x = sx[i]!, y = sy[i]!;
      if (i > 0) {
        // A light travelling wave: the body slithers instead of sliding like a rope.
        const dx = x - ax, dy = y - ay, l = Math.sqrt(dx * dx + dy * dy) || 1, w = Math.sin(f.wave - (d / R) * 0.95) * amp * Math.min(1, d / (R * 4));
        ax = x; ay = y; x -= (dy / l) * w; y += (dx / l) * w;
      } else { ax = x; ay = y; }
      if (!seen && (x - o.cx) ** 2 + (y - o.cy) ** 2 < range2) seen = true;
      let w = t < 0.55 ? 1 : 1 - 0.96 * ((t - 0.55) / 0.45) ** 1.7;
      w *= 0.94 + 0.06 * Math.min(1, d / (R * 2));
      for (let b = 0; b < 4; b++) if (f.bulgeAt[b]! >= 0) { const g = (d - f.bulgeAt[b]!) / (R * 1.7); w += f.bulgeSize[b]! * Math.exp(-g * g) * (1 - 0.6 * t); }
      if (s.coilTarget >= 0 && s.coilTime > 1) w *= 1 + 0.07 * Math.sin(o.time * 16 - d * 0.6);
      sp[k] = x; sp[k + 2] = y;
      sp[k + 1] = R * 0.82 * Math.max(0.3, w) + f.lift * R * 1.5 * Math.exp(-((d - 9) ** 2) / 50) - sink * (1 + t * 0.6);
      sp[k + 3] = w;
    }
    if (this.act.on && this.act.slot === s.id) { this.act.heading = applyAct(this.act, sp, at0, R, L, s.heading); return true; }
    return seen;
  }

  private writeInstance(s: Snake, f: Face, row: number, o: DrawOptions): void {
    const p = packSkin(s.skin), R = s.radius, me = s.id === o.me, D = this.data, k = row * DATA_N * 4;
    const pulse = f.pulse * 0.45 + (o.king === s.id ? 0.05 + 0.04 * Math.sin(o.time * 2.5) : 0) + (s.dashing ? 0.16 : 0), seed = f.seed;
    D[k] = row; D[k + 1] = R; D[k + 2] = s.length / R; D[k + 3] = p.def.pattern;
    D.set(p.b, k + 4);
    D[k + 20] = f.flash; D[k + 21] = pulse; D[k + 22] = p.def.finish.sheen + (me ? 0.15 : 0); D[k + 23] = seed;
    D[k + 24] = f.lookX; D[k + 25] = f.lookY; D[k + 26] = f.blink; D[k + 27] = f.jaw;
    D[k + 28] = f.brow; D[k + 29] = f.tongue; D[k + 30] = f.smile; D[k + 31] = 0;
    const sp = this.spine, at = row * SPINE_N * 4;
    const h = this.batch(p.def.silhouette);
    if (h.count >= HEAD_CAP) return;
    const n = h.count++, heading = this.act.on && this.act.slot === s.id ? this.act.heading : s.heading;
    h.rows.array[n] = row;
    const size = R * (1.12 + 0.16 * f.pop);
    e.set(f.roll * 0.3, -heading, f.jaw * 0.12 + 0.04 * Math.sin(o.time * 3 + seed * 9), 'YZX'); q.setFromEuler(e);
    pos.set(sp[at]! + Math.cos(heading) * R * 0.35, sp[at + 1]! + R * 0.24, sp[at + 2]! + Math.sin(heading) * R * 0.35);
    sc.set(size * (s.dashing ? 1.08 : 1), size, size);
    m.compose(pos, q, sc); h.mesh.setMatrixAt(n, m);
    this.headX[s.id] = pos.x; this.headY[s.id] = pos.y; this.headZ[s.id] = pos.z; this.headA[s.id] = heading;
  }

  dispose(): void {
    this.geo.dispose(); this.tex.dispose(); this.dataTex.dispose(); (this.body.material as THREE.Material).dispose(); this.headMat.main.dispose(); this.headMat.depth.dispose();
    for (const b of this.heads.values()) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
  }
}
export const FULL_TURN = TAU;
