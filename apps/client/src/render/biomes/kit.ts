import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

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

/** Finish of one part: rotation, darkening towards the bottom, wind, lamp light, and `tag` (free for each shader). */
export interface Part { rx?: number; ry?: number; rz?: number; shade?: number; tip?: number; sway?: number; glow?: number; tag?: number; seg?: number; bevel?: number; lump?: number }
export interface Pool { x: number; y: number; z: number; r: number; color: number }

class Bin {
  pos = new Float32Array(3072); nor = new Int8Array(4096); col = new Uint8Array(4096); fx = new Uint8Array(4096); ix = new Uint32Array(6144); v = 0; i = 0;
  room(v: number, i: number): void {
    if ((this.v + v) * 3 > this.pos.length) {
      const n = Math.max(this.pos.length / 3 * 2, this.v + v), grow = <T extends Float32Array | Int8Array | Uint8Array>(a: T, b: T): T => { b.set(a); return b; };
      this.pos = grow(this.pos, new Float32Array(n * 3)); this.nor = grow(this.nor, new Int8Array(n * 4)); this.col = grow(this.col, new Uint8Array(n * 4)); this.fx = grow(this.fx, new Uint8Array(n * 4));
    }
    if (this.i + i > this.ix.length) { const a = new Uint32Array(Math.max(this.ix.length * 2, this.i + i)); a.set(this.ix); this.ix = a; }
  }
}
interface Prim { p: Float32Array; n: Float32Array; ix: ArrayLike<number>; lo: number; hi: number }
const prims = new Map<string, Prim>();
function prim(key: string, make: () => THREE.BufferGeometry): Prim {
  let g = prims.get(key);
  if (!g) {
    const b = make(), p = b.getAttribute('position').array as Float32Array, n = b.getAttribute('normal').array as Float32Array;
    let lo = Infinity, hi = -Infinity; for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]!); hi = Math.max(hi, p[i]!); }
    g = { p, n, ix: b.index ? b.index.array : Uint32Array.from({ length: p.length / 3 }, (_, i) => i), lo, hi }; prims.set(key, g);
  }
  return g;
}
const M = new THREE.Matrix4(), L = new THREE.Matrix4(), N = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color();
const lumpy = (x: number, y: number, z: number): number => Math.sin(x * 2.9 + y * 1.7) * Math.sin(y * 3.1 + z * 2.3) + 0.6 * Math.sin(z * 4.7 - x * 3.7);

/**
 * Builds the static world: every call bakes one painted solid into the current bin.
 * One bin = one draw call, so hundreds of parts cost nothing at run time and bins can be culled.
 */
export class Kit {
  readonly bins = new Map<string, Bin>();
  readonly pools: Pool[] = [];
  private bin: Bin; private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()]; private depth = 0;
  /** 0..1 number stored in every vertex, so props sway and flicker out of step */
  phase = 0;
  constructor() { this.bin = this.into('main'); }
  into(name: string): Bin { let b = this.bins.get(name); if (!b) { b = new Bin(); this.bins.set(name, b); } this.bin = b; return b; }
  at(x: number, y: number, z: number, ry: number, s: number, make: () => void, rx = 0, rz = 0): void {
    const top = this.stack[this.depth]!, next = this.stack[++this.depth] ?? (this.stack[this.depth] = new THREE.Matrix4());
    next.multiplyMatrices(top, L.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, s, s)));
    make(); this.depth--;
  }
  /** A light pool on the floor below a lamp. */
  pool(color: number, r: number, x = 0, y = 0.05, z = 0): void { V.set(x, y, z).applyMatrix4(this.stack[this.depth]!); this.pools.push({ x: V.x, y: V.y, z: V.z, r, color }); }

  solid(g: Prim, hex: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: Part = {}): void {
    const n = g.p.length / 3, b = this.bin; b.room(n, g.ix.length);
    L.compose(P.set(x, y, z), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), S.set(sx, sy, sz));
    M.multiplyMatrices(this.stack[this.depth]!, L); N.getNormalMatrix(M);
    C.setHex(hex); C2.setHex(o.tip ?? hex);
    const shade = o.shade ?? 0.22, span = Math.max(1e-4, g.hi - g.lo), sway = (o.sway ?? 0) * 255, glow = (o.glow ?? 0) * 255, tag = (o.tag ?? 0) * 255, ph = this.phase * 255, lump = o.lump ?? 0;
    for (let i = 0; i < n; i++) {
      const k = i * 3, h = (g.p[k + 1]! - g.lo) / span, v = b.v + i;
      let q = 1; if (lump) q += lump * lumpy(g.p[k]! + x, g.p[k + 1]! + y, g.p[k + 2]! + z);
      V.set(g.p[k]! * q, g.p[k + 1]! * q, g.p[k + 2]! * q).applyMatrix4(M); b.pos[v * 3] = V.x; b.pos[v * 3 + 1] = V.y; b.pos[v * 3 + 2] = V.z;
      V.set(g.n[k]!, g.n[k + 1]!, g.n[k + 2]!).applyMatrix3(N).normalize(); b.nor[v * 4] = V.x * 127; b.nor[v * 4 + 1] = V.y * 127; b.nor[v * 4 + 2] = V.z * 127;
      const d = 1 - shade * (1 - h);
      // Square roots keep dark tones smooth in 8 bits; the shader squares them again.
      b.col[v * 4] = 255 * Math.sqrt((C.r + (C2.r - C.r) * h) * d); b.col[v * 4 + 1] = 255 * Math.sqrt((C.g + (C2.g - C.g) * h) * d); b.col[v * 4 + 2] = 255 * Math.sqrt((C.b + (C2.b - C.b) * h) * d); b.col[v * 4 + 3] = 255;
      b.fx[v * 4] = sway * h; b.fx[v * 4 + 1] = glow; b.fx[v * 4 + 2] = ph; b.fx[v * 4 + 3] = tag;
    }
    for (let i = 0; i < g.ix.length; i++) b.ix[b.i + i] = b.v + g.ix[i]!;
    b.v += n; b.i += g.ix.length;
  }
  /** Ellipsoid around a center. */
  ball(c: number, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o: Part = {}): void { const s = o.seg ?? 12; this.solid(prim('b' + s, () => new THREE.SphereGeometry(1, s, Math.max(3, Math.round(s * 0.6)))), c, x, y, z, rx, ry, rz, o); }
  /** Upper half of a ball standing on y: caps, bushes, pebbles, snow heaps. */
  dome(c: number, x: number, y: number, z: number, r: number, h = r, d = r, o: Part = {}): void { const s = o.seg ?? 12; this.solid(prim('d' + s, () => new THREE.SphereGeometry(1, s, Math.max(2, Math.round(s * 0.36)), 0, Math.PI * 2, 0, Math.PI / 2)), c, x, y, z, r, h, d, o); }
  /** Faceted rock. */
  rock(c: number, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o: Part = {}): void { this.solid(prim('r', () => new THREE.DodecahedronGeometry(1)), c, x, y, z, rx, ry, rz, { lump: 0.08, ...o }); }
  /** Six-sided crystal standing on y. */
  gem(c: number, x: number, y: number, z: number, r: number, h: number, o: Part = {}): void {
    this.solid(prim('g', () => { const g = mergeGeometries([new THREE.CylinderGeometry(1, 0.72, 0.7, 6, 1, true).toNonIndexed().translate(0, 0.35, 0), new THREE.ConeGeometry(1, 0.3, 6, 1, true).toNonIndexed().translate(0, 0.85, 0)])!; g.computeVertexNormals(); return g; }), c, x, y, z, r, h, r, o);
  }
  /** Box standing on y. */
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Part = {}): void {
    const b = o.bevel ?? 0;
    if (b <= 0) this.solid(prim('x', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), c, x, y, z, w, h, d, o);
    else { const q = (v: number): number => Math.max(0.05, Math.round(v * 20) / 20), W = q(w), H = q(h), D = q(d); this.solid(prim(`rb${W},${H},${D},${b}`, () => new RoundedBoxGeometry(W, H, D, 2, Math.min(b, W / 2, H / 2, D / 2)).translate(0, H / 2, 0)), c, x, y, z, 1, 1, 1, o); }
  }
  /** Tapered cylinder standing on y. */
  tube(c: number, x: number, y: number, z: number, top: number, bottom: number, h: number, o: Part = {}): void { const s = o.seg ?? 9, t = Math.round((top / Math.max(top, bottom)) * 20) / 20, b = Math.round((bottom / Math.max(top, bottom)) * 20) / 20, m = Math.max(top, bottom); this.solid(prim(`t${s},${t},${b}`, () => new THREE.CylinderGeometry(t, b, 1, s).translate(0, 0.5, 0)), c, x, y, z, m, h, m, o); }
  cone(c: number, x: number, y: number, z: number, r: number, h: number, o: Part = {}): void { const s = o.seg ?? 9; this.solid(prim('c' + s, () => new THREE.ConeGeometry(1, 1, s).translate(0, 0.5, 0)), c, x, y, z, r, h, r, o); }
  ring(c: number, x: number, y: number, z: number, r: number, thick: number, o: Part = {}): void { const s = o.seg ?? 20, t = Math.round((thick / r) * 40) / 40; this.solid(prim(`o${s},${t}`, () => new THREE.TorusGeometry(1, t, 6, s).rotateX(Math.PI / 2)), c, x, y, z, r, r, r, o); }
  /** Half hoop standing on y, for arches and handles. */
  arch(c: number, x: number, y: number, z: number, r: number, thick: number, o: Part = {}): void { const s = o.seg ?? 14, t = Math.round((thick / r) * 40) / 40; this.solid(prim(`a${s},${t}`, () => new THREE.TorusGeometry(1, t, 7, s, Math.PI)), c, x, y, z, r, r, r, o); }
  /** Flat disc lying on y. */
  disc(c: number, x: number, y: number, z: number, rx: number, rz = rx, o: Part = {}): void { const s = o.seg ?? 14; this.solid(prim('f' + s, () => new THREE.CircleGeometry(1, s).rotateX(-Math.PI / 2)), c, x, y, z, rx, 1, rz, { shade: 0, ...o }); }
  /** Flat rectangle lying on y. */
  tile(c: number, x: number, y: number, z: number, w: number, d: number, o: Part = {}): void { this.solid(prim('p', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), c, x, y, z, w, 1, d, { shade: 0, ...o }); }
  lathe(c: number, key: string, pts: readonly (readonly [number, number])[], x: number, y: number, z: number, s: number, o: Part = {}): void { const n = o.seg ?? 18; this.solid(prim(`l${key}${n}`, () => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n)), c, x, y, z, s, s, s, o); }
  /** Curved leaf or grass blade: a bent, tapering strip that faces the sky so it never turns black. */
  blade(c: number, x: number, y: number, z: number, w: number, h: number, bend: number, o: Part = {}, twoSided = true): void {
    this.solid(prim((twoSided ? 'bl' : 'b1') + bend.toFixed(1), () => {
      const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [];
      for (const [t, k] of [[0, 1], [0.45, 0.85], [0.8, 0.5]] as const) p.push(-k * 0.5, t, t * t * bend, k * 0.5, t, t * t * bend);
      p.push(0, 1, bend); for (let i = 0; i < 7; i++) n.push(0, 0.95, 0.3);
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6, ...(twoSided ? [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5] : [])]); return g;
    }), c, x, y, z, w, h, h, { shade: 0.5, ...o });
  }
  /** One gore of a striped cone (parasols, tents). */
  wedge(c: number, x: number, y: number, z: number, r: number, h: number, i: number, n: number): void {
    this.solid(prim('w' + n, () => { const g = new THREE.ConeGeometry(1, 1, 2, 3, true, 0, (Math.PI * 2) / n).translate(0, 0.5, 0); const p = g.getAttribute('position'); for (let k = 0; k < p.count; k++) { const t = 1 - p.getY(k); p.setY(k, 1 - t ** 1.25); } g.computeVertexNormals(); return g; }), c, x, y, z, r, h, r, { ry: (i / n) * Math.PI * 2, shade: 0.12 });
  }
  /** Teardrop fire: glows and leans in the wind. */
  solidFlame(x: number, y: number, z: number, s: number): void {
    const pts = [[0, 0], [0.42, 0.12], [0.5, 0.42], [0.3, 0.9], [0.1, 1.35], [0, 1.6]] as const;
    this.lathe(0xff7a30, 'flame', pts, x, y, z, s, { seg: 9, glow: 1, sway: 1, shade: 0, tip: 0xffa040 }); this.lathe(0xffe08a, 'flame', pts, x, y + 0.02, z + s * 0.22, s * 0.6, { seg: 8, glow: 1, sway: 0.7, shade: 0 });
  }
  /** Broken piece of a pot: a curved flake. */
  solidShard(c: number, x: number, y: number, z: number, s: number, ry: number): void { this.solid(prim('sh', () => new THREE.SphereGeometry(1, 4, 3, 0, 1.5, 0.3, 0.9).translate(-0.3, -0.72, -0.3)), c, x, y, z, s, s * 0.7, s, { ry, shade: 0.1 }); this.solid(prim('tri', () => new THREE.CircleGeometry(1, 3).rotateX(-Math.PI / 2)), c, x, y + 0.03, z, s * 0.8, 1, s * 0.55, { ry, shade: 0 }); }
  /** Folded paper boat, bow along x, about one unit long. */
  solidBoat(c: number): void {
    this.solid(prim('boat', () => { const p = [[-0.55, 0.3, 0], [0.55, 0.3, 0], [0, 0, 0.13], [0, 0, -0.13], [0, 0.24, 0.24], [0, 0.24, -0.24], [0, 0.55, 0], [-0.26, 0.2, 0], [0.26, 0.2, 0]] as const, f = [[0, 2, 4], [2, 1, 4], [0, 5, 3], [3, 5, 1], [0, 3, 2], [3, 1, 2], [7, 4, 6], [4, 8, 6], [7, 6, 5], [5, 6, 8], [0, 4, 7], [4, 1, 8], [0, 7, 5], [5, 8, 1]], v: number[] = []; for (const t of f) for (const i of t) v.push(...p[i]!); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; }), c, 0, 0, 0, 1, 1, 1, { shade: 0.15 });
  }
  /** Outline of a gliding gull on the floor, beak along x. */
  solidGull(): void {
    this.solid(prim('gull', () => { const half = [[0.62, 0], [0.42, 0.1], [0.36, 0.5], [0.44, 1.0], [0.18, 1.7], [-0.32, 2.35], [0.0, 1.45], [0.02, 0.9], [-0.08, 0.42], [-0.18, 0.13], [-0.55, 0.12], [-0.85, 0.3], [-0.8, 0]] as const, q = [...half, ...[...half].reverse().slice(1, -1).map(([a, b]) => [a, -b] as const)]; return new THREE.ShapeGeometry(new THREE.Shape(q.map(([a, b]) => new THREE.Vector2(a, b)))).rotateX(-Math.PI / 2); }), 0x000000, 0, 0, 0, 1, 1, 1, { shade: 0 });
  }
  /** Triangular sail, seen from both sides. */
  sail(c: number, x: number, y: number, z: number, w: number, h: number): void {
    this.solid(prim('sail', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 0.42, 0.42, 0.18, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.42, 0.42, 0.18], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, -1, 0, 0.3, -1, 0, 0.3, -1, 0, 0.3, -1], 3)); g.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3, 5, 4, 7, 6, 5, 7, 4, 6, 7]); return g; }), c, x, y, z, w, h, Math.abs(w), { shade: 0.1, sway: 0.4 });
  }
  bake(name = 'main'): THREE.BufferGeometry {
    const b = this.bins.get(name)!, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.v * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(b.col.slice(0, b.v * 4), 4, true)); g.setAttribute('aFx', new THREE.BufferAttribute(b.fx.slice(0, b.v * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(b.v < 65536 ? Uint16Array.from(b.ix.subarray(0, b.i)) : b.ix.slice(0, b.i), 1)); g.computeBoundingSphere();
    return g;
  }
  get empty(): boolean { return this.bin.v === 0; }
}
