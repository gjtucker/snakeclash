import * as THREE from 'three';
import { SILHOUETTE_NAMES } from '@snake/content';
import { HeadBuilder, Part, type PartCode, type PieceOptions } from './head-builder.ts';

type V3 = [number, number, number];
const { skin, b: B, c: C, a: A, ivory, ink, glow, belly } = Part;
const ball = (w = 10, h = 7): THREE.BufferGeometry => new THREE.SphereGeometry(1, w, h);
const rod = (r0: number, r1: number, h: number, n = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n);
/** Profile from the bottom up along the outside; a surface that should face down or inward runs the other way. */
const lathe = (pts: [number, number][], n = 16): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const ring = (r: number, t: number, n = 18): THREE.BufferGeometry => new THREE.TorusGeometry(r, t, 6, n).rotateX(Math.PI / 2);

/** A tapered tube through points. `flat` squashes it against `up`, so it can be an ear, a petal or a horn. */
export function tube(pts: V3[], r: (t: number) => number, seg = 8, rad = 7, flat = 1, up: V3 = [0, 1, 0]): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pos: number[] = [], ix: number[] = [], U = new THREE.Vector3(...up), c = new THREE.Vector3(), T = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPoint(t, c); curve.getTangent(t, T);
    const side = new THREE.Vector3().crossVectors(T, U).normalize(), n = new THREE.Vector3().crossVectors(side, T), k = Math.max(0.004, r(t));
    for (let j = 0; j < rad; j++) { const a = (j / rad) * Math.PI * 2, x = Math.cos(a) * k, y = Math.sin(a) * k * flat; pos.push(c.x + side.x * x + n.x * y, c.y + side.y * x + n.y * y, c.z + side.z * x + n.z * y); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + ((j + 1) % rad); ix.push(a, a + rad, b, b, a + rad, b + rad); }
  const e = pos.length / 3; curve.getPoint(1, c); pos.push(c.x, c.y, c.z); for (let j = 0; j < rad; j++) ix.push(seg * rad + ((j + 1) % rad), seg * rad + j, e);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const horn = (r: number) => (t: number): number => r * (1 - t) ** 0.7 + 0.02;
export const leafCurve = (r: number, at = 0.45) => (t: number): number => r * Math.sin(Math.PI * Math.min(1, t < at ? (t / at) * 0.5 : 0.5 + ((t - at) / (1 - at)) * 0.5)) ** 0.75 + 0.03;

interface Fan { n: number; r0: number; r1: (t: number) => number; /** half angle, PI = full circle */ half: number; /** how far the edge sweeps back */ lean: number; pleat?: number; thick?: number }
/** A collar around the neck: the middle of the fan points up. */
function fan(o: Fan): THREE.BufferGeometry {
  const pos: number[] = [], ix: number[] = [], th = o.thick ?? 0.09, W = 4;
  for (let i = 0; i <= o.n; i++) {
    const t = i / o.n, a = (t * 2 - 1) * o.half, R = o.r1(t), p = i % 2 ? (o.pleat ?? 0) : 0;
    for (const [r, d] of [[o.r0, 0], [R, p], [R, p - th], [o.r0, -th]] as const) pos.push(d - (r - o.r0) * o.lean, Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = 0; i < o.n; i++) for (let k = 0; k < 3; k++) { const a = i * W + k, b = a + W; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
/** A flat cut-out with soft edges, drawn in x (forward) and y (up). */
export function cut(pts: [number, number][], thick = 0.16): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(...pts[0]!); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 4 }).translate(0, 0, -thick / 2);
}
const around = (n: number, f: (a: number, i: number) => void, from = 0, to = Math.PI * 2, closed = true): void => { for (let i = 0; i < n; i++) f(from + ((to - from) * i) / (closed ? n : n - 1), i); };
const H = (): HeadBuilder => new HeadBuilder();
/** The same piece on both sides, given for the right side (z > 0). */
const both = (h: HeadBuilder, make: () => THREE.BufferGeometry, part: PartCode, o: PieceOptions = {}): HeadBuilder => h.pair(make, part, o);

// ---- 0-19: the shared heads, also used by the numbered collection ----
function pebble(): HeadBuilder { return H().skull().eyes().nostrils(); }
function sprout(): HeadBuilder {
  const h = H().skull({ snout: 0.1, w: 1.28 }).eyes(0.5).nostrils().add(rod(0.07, 0.1, 0.5), B, { at: [-0.35, 1.1, 0], sway: true });
  return both(both(h, () => tube([[-0.35, 1.3, 0.05], [-0.42, 1.6, 0.55], [-0.6, 1.5, 1.35]], leafCurve(0.42), 7, 8, 0.24), B, { sway: true }), () => tube([[-0.36, 1.42, 0.2], [-0.42, 1.68, 0.55], [-0.56, 1.6, 1.1]], leafCurve(0.09), 5, 5, 0.6), C, { sway: true });
}
function finlet(): HeadBuilder {
  const h = H().skull({ snout: 0.45, l: 1.5 }).eyes(0.44).nostrils(1.3, 0.24).add(cut([[0.35, 0], [-0.75, 1.15], [-1.15, 1.1], [-0.95, 0]], 0.18), B, { at: [-0.2, 0.75, 0] });
  return both(h, () => cut([[0.35, 0], [-0.55, 1.05], [-1.05, 1.05], [-0.8, 0]], 0.13), B, { at: [-0.3, 0.05, 0.95], rot: [1.15, 0, 0] });
}
function lopper(): HeadBuilder {
  const pts = (k: number, l: number): V3[] => [[-0.25, 0.75, 0.42], [-0.62, 1.45 + k, 0.72], [-1.35, 1.5 + k, 1.12], [-2.05 * l, 0.95 + k, 1.4]];
  const h = H().skull({ snout: 0.12, w: 1.2, cheeks: 0.2 }).eyes(0.48).nostrils(1.3, 0.22, 0.12, 0.09);
  both(h, () => tube(pts(0, 1), leafCurve(0.42, 0.62), 9, 8, 0.4), skin, { sway: true });
  return both(h, () => tube(pts(0.15, 0.94), leafCurve(0.22, 0.62), 9, 6, 0.5), C, { sway: true });
}
function cubby(): HeadBuilder {
  const h = H().skull({ snout: 0.1, w: 1.26, cheeks: 0.18 }).eyes(0.45).add(ball(8, 6), ink, { at: [1.34, 0.22, 0], scale: [0.14, 0.13, 0.22] });
  both(h, () => ball(12, 8), B, { at: [-0.5, 1.0, 1.0], scale: [0.3, 0.68, 0.68], rot: [0.5, -0.35, 0.35] });
  return both(h, () => ball(9, 6), C, { at: [-0.31, 1.08, 0.98], scale: [0.2, 0.44, 0.44], rot: [0.5, -0.35, 0.35] });
}
function ramble(): HeadBuilder {
  const pts: V3[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = 1.9 + t * 6.0, r = 0.78 * (1 - t * 0.62); pts.push([-0.55 + Math.cos(a) * r, 0.42 + Math.sin(a) * r, 0.62 + t * 0.95]); }
  const h = H().skull({ snout: 0.05, w: 1.18 }).eyes(0.44, [0.52, 0.5, 0.58]).nostrils(1.24, 0.24, 0.2, 0.08);
  both(h, () => tube(pts, (t) => 0.33 * (1 - t * 0.72), 20, 8, 1, [0, 0, 1]), ivory);
  return h.add(ball(10, 6), B, { at: [-0.1, 0.92, 0], scale: [0.45, 0.2, 0.42] });
}
function thicket(): HeadBuilder {
  const h = H().skull({ snout: 0.35, l: 1.46, w: 1.1 }).eyes(0.45).add(ball(8, 6), ink, { at: [1.36, 0.16, 0], scale: [0.13, 0.13, 0.2] });
  both(h, () => tube([[-0.25, 0.75, 0.35], [-0.75, 1.35, 0.85], [-0.75, 1.75, 1.45], [-0.2, 2.0, 1.85]], horn(0.17), 9, 6), ivory);
  both(h, () => tube([[-0.68, 1.25, 0.76], [-0.15, 1.55, 1.0], [0.12, 1.85, 1.12]], horn(0.13), 5, 6), ivory);
  both(h, () => tube([[-0.8, 1.6, 1.2], [-1.3, 1.85, 1.35], [-1.6, 2.1, 1.65]], horn(0.13), 5, 6), ivory);
  return both(h, () => tube([[-0.35, 0.55, 0.8], [-0.7, 0.75, 1.3], [-0.95, 0.7, 1.75]], leafCurve(0.24), 5, 7, 0.45), B, { sway: true });
}
function ruffle(): HeadBuilder {
  const sc = (r: number, d: number) => (t: number): number => r + d * Math.abs(Math.sin(t * Math.PI * 9));
  return H().skull({ snout: 0.4, w: 1.12 }).eyes(0.46).nostrils()
    .add(fan({ n: 36, r0: 0.75, r1: sc(1.85, 0.24), half: 2.35, lean: 0.42, pleat: 0.1 }), B, { at: [-0.55, 0, 0] })
    .add(fan({ n: 27, r0: 0.75, r1: sc(1.45, 0.12), half: 2.25, lean: 0.4, pleat: 0.08, thick: 0.04 }), C, { at: [-0.44, 0, 0] });
}
function buttoncap(): HeadBuilder {
  const h = H().skull({ snout: 0.05, l: 1.34, w: 1.14 }).eyes(0.46, [0.72, 0.46, 0.58]).nostrils(1.24, 0.12, 0.16);
  const o: PieceOptions = { at: [-0.62, 0.72, 0], rot: [0, 0, 0.42] };
  h.add(lathe([[1.5, 0.02], [1.62, 0.14], [1.5, 0.42], [1.12, 0.8], [0.6, 1.02], [0.001, 1.1]], 20), B, o).add(lathe([[0.001, 0.1], [0.9, 0.12], [1.52, 0.03]], 20), belly, o);
  const dot = (a: number, r: number, y: number, s: number): void => { const k = 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r; h.add(ball(8, 5), C, { at: [-0.62 + x * Math.cos(k) - y * Math.sin(k), 0.72 + x * Math.sin(k) + y * Math.cos(k), z], scale: s, rot: [0, 0, k] }); };
  dot(0, 0.05, 1.0, 0.3); around(5, (a, i) => dot(a, 1.1, 0.7, i % 2 ? 0.2 : 0.26), 0.5, 0.5 + Math.PI * 2); return h;
}
function whirligig(): HeadBuilder {
  const h = H().skull({ snout: 0.15, w: 1.24 }).eyes(0.47).nostrils().add(lathe([[0.82, -0.05], [0.74, 0.2], [0.42, 0.52], [0.001, 0.62]], 14), B, { at: [-0.5, 0.68, 0], rot: [0, 0, 0.2] })
    .add(ring(0.82, 0.1), C, { at: [-0.5, 0.66, 0], rot: [0, 0, 0.2] }).add(rod(0.06, 0.06, 0.55, 6), ink, { at: [-0.65, 1.5, 0] });
  around(3, (a) => { h.add(tube([[-0.65, 1.78, 0], [-0.65 + Math.cos(a) * 0.6, 1.8, Math.sin(a) * 0.6], [-0.65 + Math.cos(a) * 1.25, 1.84, Math.sin(a) * 1.25]], leafCurve(0.27, 0.68), 6, 7, 0.24), C, { spin: [-0.65, 0, 4.2] }); });
  return h.add(ball(8, 6), B, { at: [-0.65, 1.84, 0], scale: 0.17 });
}
function bowknot(): HeadBuilder {
  const h = H().skull({ snout: 0.12, w: 1.24, cheeks: 0.18 }).eyes(0.49).nostrils(1.3, 0.24, 0.14);
  both(h, () => tube([[-0.65, 1.05, 0.05], [-0.62, 1.2, 0.6], [-0.7, 1.3, 1.15], [-0.7, 1.28, 1.5]], (t) => 0.16 + 0.54 * Math.min(1, t * 1.25) ** 1.2 * (t > 0.85 ? 1 - (t - 0.85) * 2.4 : 1), 9, 9, 0.42), B, { sway: true });
  both(h, () => tube([[-0.68, 1.36, 0.45], [-0.72, 1.55, 0.95], [-0.72, 1.55, 1.2]], leafCurve(0.24, 0.6), 5, 7, 0.3), C, { sway: true });
  both(h, () => tube([[-0.75, 1.0, 0.1], [-1.35, 1.12, 0.42], [-1.95, 0.95, 0.68]], (t) => 0.1 + 0.2 * t, 6, 6, 0.3), B, { sway: true });
  return h.add(ball(10, 7), C, { at: [-0.65, 1.14, 0], scale: [0.32, 0.27, 0.27] });
}
function cowl(): HeadBuilder {
  const hood = (k: number) => (): THREE.BufferGeometry => tube([[0.35, 0.05, 0], [-0.4, 0.3, 0], [-1.3, 0.34, 0], [-2.3, 0.05, 0]], (t) => (0.75 + 1.35 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.1) * k, 12, 14, 0.3);
  const h = H().skull({ snout: 0.4, l: 1.4, w: 1.05 }).eyes(0.44).nostrils().add(hood(1)(), skin).add(hood(1.09)(), C, { at: [-0.02, -0.1, 0], scale: [1.02, 0.7, 1] });
  return both(h, () => ball(9, 6), B, { at: [-1.15, 0.72, 0.95], scale: [0.42, 0.12, 0.34], rot: [0.34, 0, 0] });
}
function nutbeak(): HeadBuilder {
  const beak = (p: THREE.Vector3): void => { const f = (p.x + 1) / 2; p.y = p.y * (1 - f * f * 0.75) - f * f * 0.34; p.z *= 1 - f * f * 0.86; };
  const h = H().skull({ snout: 0, l: 1.14, w: 1.2, h: 1.04 }).eyes(0.5, [0.32, 0.5, 0.68]);
  h.add(ball(14, 10), C, { at: [1.35, 0.2, 0], scale: [0.98, 0.5, 0.72] }, beak).add(ball(10, 7), B, { at: [1.18, -0.24, 0], scale: [0.7, 0.24, 0.52], jaw: 1 }, beak).nostrils(1.3, 0.6, 0.2, 0.08);
  for (const z of [-0.62, 0, 0.62]) h.add(tube([[-0.45, 0.85, z * 0.25], [-0.95, 1.4, z * 0.7], [-1.6 + Math.abs(z) * 0.35, 1.5, z * 1.35]], leafCurve(0.24, 0.65), 6, 7, 0.4), z ? B : C, { sway: true });
  return h;
}
function sunburst(): HeadBuilder {
  const h = H().skull({ snout: 0.2, w: 1.16 }).eyes(0.46).nostrils().add(new THREE.TorusGeometry(1.08, 0.2, 7, 22), B, { at: [-0.6, 0, 0], rot: [0, Math.PI / 2, 0] });
  around(9, (a, i) => { const r = i % 2 ? 0.95 : 1.2, s = Math.sin(a), k = Math.cos(a); h.add(tube([[-0.6, k * 1.05, s * 1.05], [-0.8, k * (1.05 + r * 0.55), s * (1.05 + r * 0.55)], [-1.15, k * (1.1 + r), s * (1.1 + r)]], horn(i % 2 ? 0.24 : 0.31), 5, 6), i % 2 ? B : C); }, -2.0, 2.0, false); return h;
}
function quiff(): HeadBuilder {
  const h = H().skull({ snout: 0.3, w: 1.16 }).eyes(0.47).nostrils();
  around(5, (_a, i) => { const z = (i - 2) / 2, l = 1 - Math.abs(z) * 0.18; h.add(tube([[0.1, 0.85, z * 0.2], [-0.35, 1.65 * l + 0.1, z * 0.6], [-1.15 * l, 1.95 * l, z * 1.2], [-1.75 * l, 1.6 * l, z * 1.75]], leafCurve(0.26, 0.72), 8, 7, 0.36), i % 2 ? C : B, { sway: true }); }); return h;
}
function paddle(): HeadBuilder {
  const h = H().skull({ snout: -0.05, l: 1.1, w: 1.16, h: 1.06 }).eyes(0.48, [0.28, 0.62, 0.6]);
  const bill = (p: THREE.Vector3): void => { p.z *= 0.72 + 0.34 * (p.x + 1) / 2; p.y += Math.max(0, p.x) ** 2 * 0.3; };
  h.add(ball(14, 8), C, { at: [1.3, 0.02, 0], scale: [0.95, 0.24, 1.15] }, bill).add(ball(12, 6), B, { at: [1.2, -0.24, 0], scale: [0.85, 0.16, 1.02], jaw: 1 }, bill).nostrils(1.25, 0.28, 0.24, 0.08);
  for (const [x, z] of [[0, 0], [-0.25, 0.2], [-0.25, -0.2]] as const) h.add(tube([[x - 0.1, 0.95, z], [x - 0.4, 1.45, z * 1.5], [x - 0.95, 1.5, z * 2.6]], leafCurve(0.17, 0.5), 5, 6, 0.6), B, { sway: true });
  return h;
}
function conch(): HeadBuilder {
  const pts: V3[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = -0.5 + t * 11, r = 0.98 * (1 - t) ** 1.05; pts.push([-0.72 + Math.cos(a) * r, 0.78 + t * 0.95, Math.sin(a) * r]); }
  const h = H().skull({ snout: 0.2, w: 1.14 }).eyes(0.46, [0.62, 0.5, 0.58]).nostrils();
  h.add(tube(pts, (t) => 0.52 * (1 - t) ** 0.8 + 0.07, 30, 9), B);
  const top = pts.map(([x, y, z], i): V3 => { const t = i / 14; return [x + (x + 0.72) * 0.22, y + (0.52 * (1 - t) ** 0.8) * 0.86, z * 1.22]; });
  return h.add(tube(top, (t) => 0.13 * (1 - t * 0.6), 26, 5), C);
}
function mothling(): HeadBuilder {
  const h = H().skull({ snout: 0.05, l: 1.22, w: 1.16 }).eyes(0.53, [0.42, 0.46, 0.64]);
  // Feather antennae, swept out to the sides so the eyes stay clear.
  const stalk: V3[] = [[-0.05, 0.9, 0.35], [0.05, 1.5, 0.8], [0.3, 1.8, 1.45], [0.8, 1.7, 2.1]], plume: V3[] = [[0.02, 1.36, 0.72], [0.18, 1.72, 1.15], [0.48, 1.84, 1.65], [0.95, 1.66, 2.25]];
  both(h, () => tube(plume, (t) => (0.12 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) ** 0.8) * (0.8 + 0.2 * Math.cos(t * 44)), 21, 6, 0.3), C, { sway: true });
  both(h, () => tube(stalk, (t) => 0.13 - t * 0.05, 9, 5), B, { sway: true });
  around(8, (a) => { h.add(ball(8, 6), belly, { at: [-0.78, Math.cos(a) * 0.92, Math.sin(a) * 1.02], scale: [0.36, 0.42, 0.42] }); }, -1.9, 1.9, false); return h;
}
function lancer(): HeadBuilder {
  const h = H().skull({ snout: 0.3, l: 1.4, w: 1.1 }).eyes(0.46, [0.36, 0.5, 0.62]).nostrils(1.28, 0.12);
  h.add(tube([[0.6, 0.6, 0], [1.6, 1.05, 0], [2.6, 1.5, 0]], horn(0.33), 8, 8), ivory);
  for (let i = 0; i < 4; i++) { const t = 0.17 + i * 0.19; h.add(new THREE.TorusGeometry(0.33 * (1 - t) ** 0.7 + 0.02, 0.06, 5, 10).rotateY(Math.PI / 2), C, { at: [0.6 + t * 2, 0.6 + t * 0.9, 0], rot: [0, 0, 0.62] }); }
  both(h, () => tube([[-0.35, 0.7, 0.6], [-0.7, 1.1, 0.95], [-1.15, 1.2, 1.3]], leafCurve(0.27, 0.45), 6, 7, 0.45), B, { sway: true });
  for (const z of [0, 0.35, -0.35]) h.add(tube([[-0.2, 0.9, z * 0.5], [-0.75, 1.2, z], [-1.5, 0.95, z * 1.7]], leafCurve(0.24, 0.5), 6, 7, 0.55), C, { sway: true });
  return h;
}
function anvil(): HeadBuilder {
  const h = H().skull({ snout: 0.05, l: 1.05, w: 0.98 }, skin).nostrils(1.0, 0.3, 0.5, 0.08);
  h.add(ball(18, 10), skin, { at: [0.42, 0.18, 0], scale: [0.62, 0.42, 2.0] }, (p) => { p.x += Math.abs(p.z) * -0.25 + 0.12; p.z *= 1; });
  both(h, () => ball(9, 6), B, { at: [0.2, 0.18, 1.72], scale: [0.5, 0.42, 0.36] });
  return h.eyes(0.46, [0.36, 0.42, 1.5]).add(cut([[0.3, 0], [-0.4, 0.85], [-0.8, 0.85], [-0.7, 0]], 0.16), C, { at: [-0.35, 0.72, 0] });
}

// ---- 20-29: one head per Legendary ----
function lanternjaw(): HeadBuilder { // a lamp on a fishing rod
  const h = H().skull({ snout: -0.12, l: 1.36, w: 1.28, cheeks: 0.2 }).eyes(0.42, [0.3, 0.62, 0.72]);
  h.add(tube([[-0.35, 0.85, 0], [0.0, 1.75, 0], [0.9, 2.1, 0], [1.65, 1.75, 0]], (t) => 0.13 - t * 0.06, 9, 6), B).add(ball(12, 9), glow, { at: [1.75, 1.45, 0], scale: 0.4 }).add(lathe([[0.3, -0.06], [0.24, 0.12], [0.001, 0.2]], 10), C, { at: [1.72, 1.78, 0] });
  for (let i = 0; i < 6; i++) { const a = -0.95 + i * 0.38; h.add(new THREE.ConeGeometry(0.09, 0.3, 5), ivory, { at: [Math.cos(a) * 1.22, -0.02, Math.sin(a) * 1.2], jaw: 1 }); }
  both(h, () => cut([[0.35, 0], [0.0, 1.0], [-0.35, 0.75], [-0.6, 0.95], [-0.8, 0.5], [-0.7, 0]], 0.1), C, { at: [-0.35, 0.05, 1.02], rot: [1.2, 0, 0], sway: true }); return h;
}
function kindlecrest(): HeadBuilder { // swept plumes with lit tips
  const h = H().skull({ snout: 0.5, l: 1.5, w: 1.1 }).eyes(0.45).nostrils(1.35, 0.22);
  around(7, (_a, i) => { const z = (i - 3) / 3, l = 1 - Math.abs(z) * 0.28; const p: V3[] = [[-0.1, 0.8 - Math.abs(z) * 0.3, z * 0.55], [-0.75, 1.5 * l, z * 0.95], [-1.7 * l, 1.55 * l, z * 1.35], [-2.5 * l, 1.05 * l + 0.2, z * 1.6]]; h.add(tube(p, leafCurve(0.25, 0.4), 8, 6, 0.42), i % 2 ? C : B, { sway: true }); h.add(ball(7, 5), glow, { at: p[3]!, scale: 0.15, sway: true }); });
  return both(h, () => tube([[0.95, 0.1, 0.5], [0.9, 0.0, 1.1], [0.3, -0.05, 1.7]], horn(0.1), 5, 5), C, { sway: true });
}
function teapot(): HeadBuilder { // the nose is the spout
  const h = H().skull({ snout: 0, l: 1.18, w: 1.3, h: 1.08, cheeks: 0.12 }).eyes(0.44, [0.48, 0.42, 0.74]);
  h.add(tube([[0.8, 0.22, 0], [1.55, 0.3, 0], [1.85, 0.85, 0], [2.2, 1.2, 0]], (t) => 0.36 - 0.17 * t + (t > 0.9 ? 0.07 : 0), 9, 9), B).add(rod(0.2, 0.2, 0.04, 9), ink, { at: [2.22, 1.22, 0], rot: [0, 0, -0.75] });
  h.add(lathe([[0.84, 0], [0.8, 0.1], [0.42, 0.36], [0.001, 0.44]], 16), B, { at: [-0.35, 0.84, 0] }).add(ring(0.84, 0.09), C, { at: [-0.35, 0.86, 0] }).add(ball(9, 7), C, { at: [-0.35, 1.42, 0], scale: 0.24 });
  return both(h, () => new THREE.TorusGeometry(0.56, 0.14, 7, 16, Math.PI * 1.25), C, { at: [-0.55, 0.35, 1.32], rot: [Math.PI / 2 - 0.35, 0, -0.9] });
}
function rosewindow(): HeadBuilder { // a round window standing behind the head
  const h = H().skull({ snout: 0.3, w: 1.12 }).eyes(0.46).nostrils(), at: V3 = [-0.85, 0.55, 0], tilt = 0.6;
  const put = (g: THREE.BufferGeometry, part: PartCode): void => { h.add(g.rotateY(Math.PI / 2).rotateZ(tilt), part, { at }); };
  put(new THREE.TorusGeometry(1.72, 0.17, 7, 26), A); put(new THREE.TorusGeometry(0.62, 0.11, 6, 16), A);
  around(8, (a, i) => { put(new THREE.CylinderGeometry(0.42, 0.14, 0.95, 5).scale(1, 1, 0.22).translate(0, 1.15, 0).rotateZ(a), i % 2 ? B : C); put(new THREE.BoxGeometry(0.11, 1.1, 0.16).translate(0, 1.15, 0).rotateZ(a + Math.PI / 8), A); });
  put(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 12).rotateX(Math.PI / 2), glow); return h;
}
function nightowl(): HeadBuilder { // big discs, tufted brows
  const h = H().skull({ snout: 0, l: 1.16, w: 1.36, h: 1.06, cheeks: 0.1 }).eyes(0.56, [0.62, 0.52, 0.62]);
  both(h, () => ball(16, 8), C, { at: [0.34, 0.5, 0.74], scale: [0.24, 0.86, 0.86], rot: [0, -0.7, 0.55] });
  h.add(tube([[1.0, 0.5, 0], [1.45, 0.34, 0], [1.55, -0.1, 0]], horn(0.27), 5, 7), glow);
  both(h, () => tube([[0.72, 1.05, 0.08], [0.3, 1.32, 0.6], [-0.05, 1.42, 1.15], [-0.1, 1.62, 1.6]], leafCurve(0.32, 0.35), 7, 7, 0.6), B, { sway: true });
  return both(h, () => tube([[-0.4, 0.75, 0.75], [-0.85, 0.7, 1.3], [-1.5, 0.45, 1.6]], leafCurve(0.4, 0.45), 6, 8, 0.45), B, { sway: true });
}
function monarch(): HeadBuilder { // butterfly wings for ears
  const h = H().skull({ snout: 0.15, w: 1.14 }).eyes(0.5).nostrils();
  both(h, () => tube([[-0.35, 0.75, 0.35], [-0.35, 1.25, 1.05], [-0.7, 1.55, 1.95]], leafCurve(0.82, 0.68), 9, 10, 0.1), B, { sway: true });
  both(h, () => tube([[-0.7, 0.6, 0.45], [-1.2, 0.95, 1.0], [-1.65, 1.1, 1.5]], leafCurve(0.6, 0.62), 8, 9, 0.12), B, { sway: true });
  both(h, () => tube([[-0.42, 1.12, 0.75], [-0.42, 1.44, 1.25], [-0.62, 1.62, 1.7]], leafCurve(0.46, 0.65), 6, 8, 0.12), C, { sway: true });
  both(h, () => ball(8, 5), glow, { at: [-1.35, 1.13, 1.15], scale: [0.24, 0.1, 0.24] });
  return both(h, () => tube([[0.05, 0.95, 0.2], [0.2, 1.65, 0.4], [0.05, 2.1, 0.8]], (t) => 0.06 + (t > 0.85 ? 0.1 : 0), 7, 5), ink, { sway: true });
}
function regatta(): HeadBuilder { // a paper boat's rigging
  const h = H().skull({ snout: 0.55, l: 1.62, w: 1.14, h: 0.9 }).eyes(0.45, [0.5, 0.48, 0.56]).nostrils(1.45, 0.16, 0.15);
  h.add(rod(0.07, 0.09, 2.3, 7), ivory, { at: [-0.55, 1.75, 0], rot: [0, 0, 0.12] });
  h.add(tube([[-0.5, 1.0, -1.25], [-0.15, 1.45, -0.62], [0.0, 1.62, 0], [-0.15, 1.45, 0.62], [-0.5, 1.0, 1.25]], () => 0.07, 8, 5), ivory);
  const sail = new THREE.PlaneGeometry(2.3, 1.45, 6, 3); const p = sail.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, 0.5 * (1 - (x / 1.15) ** 2) * (1 - (y / 0.95) ** 2) - 0.35 * y - 0.35, y + 2.0, x * (1 - y * 0.16)); }
  sail.computeVertexNormals(); const back = sail.clone(); const ix = back.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } back.computeVertexNormals();
  h.add(sail, B, { at: [-0.35, -0.3, 0] }).add(back, C, { at: [-0.37, -0.3, 0] });
  h.add(cut([[0, 0], [-0.9, 0.22], [0, 0.45]], 0.05), glow, { at: [-0.72, 2.6, 0], sway: true });
  return both(h, () => new THREE.TorusGeometry(0.3, 0.1, 6, 12), C, { at: [-0.5, 0.35, 1.12], rot: [0.2, 0, 0] });
}
function prickle(): HeadBuilder { // a potted friend
  const h = H().skull({ snout: 0.05, l: 1.3, w: 1.2, h: 1.02 }).eyes(0.48).nostrils(1.28, 0.2, 0.15);
  both(h, () => tube([[-0.4, 0.55, 0.85], [-0.45, 0.7, 1.45], [-0.45, 1.2, 1.62], [-0.45, 1.75, 1.62]], (t) => 0.3 * (t > 0.93 ? 0.6 : 1), 9, 8), skin);
  around(4, (a) => { both(h, () => new THREE.ConeGeometry(0.06, 0.3, 4), ivory, { at: [-0.45 + Math.cos(a) * 0.36, 1.45, 1.62 + Math.sin(a) * 0.36], rot: [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3] }); });
  around(6, (a) => { h.add(tube([[-0.45, 1.05, 0], [-0.45 + Math.cos(a) * 0.45, 1.3, Math.sin(a) * 0.45], [-0.45 + Math.cos(a) * 0.85, 1.22, Math.sin(a) * 0.85]], leafCurve(0.28, 0.6), 4, 6, 0.35), B, { sway: true }); });
  h.add(ball(9, 6), glow, { at: [-0.45, 1.28, 0], scale: [0.27, 0.2, 0.27] });
  for (const x of [0.75, 0.35]) both(h, () => new THREE.ConeGeometry(0.06, 0.26, 4), ivory, { at: [x - 0.7, 0.8, 0.85], rot: [0.7, 0, 0] }); return h;
}
function gramophone(): HeadBuilder { // sings while it eats
  const h = H().skull({ snout: 0.2, w: 1.22 }).eyes(0.46, [0.56, 0.5, 0.6]).nostrils();
  const bell: [number, number][] = [[0.1, 0], [0.16, 0.5], [0.34, 0.9], [0.75, 1.2], [1.28, 1.36], [1.38, 1.36]], o: PieceOptions = { at: [-0.75, 0.85, 0], rot: [0, 0, -0.42] };
  h.add(lathe(bell.map(([x, y]): [number, number] => [x + 0.04, y - 0.05]), 18), B, o).add(lathe([[1.4, 1.34], ...bell.slice(0, 5).reverse()].map(([x, y]): [number, number] => [x!, y! + 0.02]), 18), C, o);
  h.add(ball(8, 6), glow, { at: [-0.45, 1.4, 0], scale: 0.17 }).add(rod(0.85, 0.95, 0.24, 18), A, { at: [-0.65, 0.78, 0] }).add(ring(0.9, 0.07, 18), C, { at: [-0.65, 0.9, 0] });
  return h.add(tube([[-0.75, 0.75, 0.9], [-0.75, 0.75, 1.35], [-0.45, 0.75, 1.45]], () => 0.08, 5, 5), C).add(ball(7, 5), ivory, { at: [-0.4, 0.75, 1.47], scale: 0.17 });
}
function geode(): HeadBuilder { // split stone, crystals inside
  const h = H().skull({ snout: 0.3, w: 1.16 }).eyes(0.45).nostrils(), gem = (r: number, l: number): THREE.BufferGeometry => { const g = lathe([[0.001, 0], [r * 0.85, 0], [r, l * 0.62], [0.001, l]], 6).toNonIndexed(); g.computeVertexNormals(); return g; };
  const spots: [number, number, number, number, number, PartCode][] = [[-0.25, 0, 0.36, 1.5, 0, glow], [-0.5, 0.45, 0.3, 1.35, 0.6, C], [-0.5, -0.45, 0.3, 1.35, -0.6, C], [-0.75, 0.75, 0.27, 1.5, 1.05, B], [-0.75, -0.75, 0.27, 1.5, -1.05, B], [-0.95, 0.15, 0.3, 1.4, 0.2, B], [-0.45, 0.95, 0.2, 1.15, 1.35, glow], [-0.45, -0.95, 0.2, 1.15, -1.35, glow]];
  for (const [x, z, r, l, rx, part] of spots) h.add(gem(r, l), part, { at: [x, 0.5 - Math.abs(z) * 0.15, z], rot: [rx, 0, 0.55] });
  return both(h, () => gem(0.17, 0.75), C, { at: [0.55, 0.0, 0.95], rot: [1.45, 0, 0.8] });
}

// ---- 30-39: one head per Impossible ----
function carousel(): HeadBuilder { // a turning striped canopy
  const h = H().skull({ snout: 0.2, w: 1.2 }).eyes(0.46, [0.68, 0.42, 0.58]).nostrils(1.3, 0.12), X = -0.72, spin: [number, number, number] = [X, 0, 0.8];
  around(10, (a, i) => { const w = Math.PI / 10, p = (r: number, y: number, k: number): V3 => [X + Math.cos(a + k * w) * r, y, Math.sin(a + k * w) * r], v = [p(1.5, 1.42, -1), p(1.5, 1.42, 1), p(0.08, 2.3, 0), p(1.52, 1.14, -1), p(1.52, 1.14, 1), p(1.54, 1.02, 0)]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setIndex([0, 2, 1, 0, 1, 3, 1, 4, 3, 3, 4, 5]); const n = g.toNonIndexed(); n.computeVertexNormals(); h.add(n, i % 2 ? B : C, { spin }); h.add(ball(6, 4), glow, { at: p(1.55, 1.42, 1), scale: 0.11, spin }); });
  around(5, (a) => { h.add(rod(0.05, 0.05, 0.85, 5), ivory, { at: [X + Math.cos(a) * 1.15, 1.0, Math.sin(a) * 1.15], spin }); });
  return h.add(rod(1.5, 1.4, 0.05, 20), ink, { at: [X, 1.36, 0] }).add(ball(8, 6), glow, { at: [X, 2.38, 0], scale: 0.2 }).add(rod(1.05, 1.2, 0.2, 18), A, { at: [X, 0.68, 0] });
}
function orrery(): HeadBuilder { // planets on brass arms
  const h = H().skull({ snout: 0.25, w: 1.14 }).eyes(0.46).nostrils(), X = -0.85;
  h.add(rod(0.09, 0.14, 0.7, 7), C, { at: [X, 1.15, 0] }).add(ball(12, 9), glow, { at: [X, 1.62, 0], scale: 0.42 });
  const arm = (r: number, a: number, y: number, s: number, part: PartCode, v: number, halo = false): void => { const spin: [number, number, number] = [X, 0, v], x = X + Math.cos(a) * r, z = Math.sin(a) * r; h.add(new THREE.TorusGeometry(r, 0.055, 4, 26).rotateX(Math.PI / 2), C, { at: [X, y, 0] }).add(ball(9, 7), part, { at: [x, y, z], scale: s, spin }); if (halo) h.add(ring(s * 1.55, 0.05, 14), ivory, { at: [x, y, z], spin, rot: [0.3, 0, 0.2] }); };
  arm(0.72, 0.3, 1.55, 0.19, ivory, 1.5); arm(1.12, 2.4, 1.48, 0.27, B, 0.9); arm(1.48, 3.6, 1.62, 0.28, A, 0.55, true); return h;
}
function showfan(): HeadBuilder { // the whole fan, all the time
  const h = H().skull({ snout: 0.5, l: 1.46, w: 1.04 }).eyes(0.45).nostrils(1.3, 0.2);
  around(9, (a, i) => { const s = Math.sin(a), k = Math.cos(a), R = i % 2 ? 1.95 : 2.2, p = (r: number, dx = 0): V3 => [-0.55 - r * 0.42 + dx, 0.35 + k * r * 0.92, s * r]; h.add(tube([p(0.5), p(R * 0.6), p(R)], leafCurve(0.36, 0.8), 5, 6, 0.22, [1, 0.6, 0]), i % 2 ? B : A, { sway: true }); h.add(ball(8, 4), C, { at: p(R * 0.84, 0.08), scale: [0.12, 0.27, 0.27], rot: [0, 0, 0.4], sway: true }).add(ball(6, 4), glow, { at: p(R * 0.84, 0.17), scale: [0.09, 0.14, 0.14], sway: true }); }, -1.75, 1.75, false);
  for (const z of [-0.3, 0, 0.3]) h.add(tube([[-0.05, 0.9, z * 0.3], [0.0, 1.5, z]], () => 0.045, 3, 5), C, { sway: true }).add(ball(7, 5), glow, { at: [0, 1.55, z], scale: 0.12, sway: true }); return h;
}
function cuckoo(): HeadBuilder { // a clock house, always a little early
  const h = H().skull({ snout: 0.1, w: 1.22, l: 1.36 }).eyes(0.46, [0.7, 0.42, 0.6]).nostrils(1.3, 0.12), X = -0.55;
  h.add(new THREE.BoxGeometry(1.15, 1.1, 1.5), A, { at: [X, 1.2, 0] });
  both(h, () => new THREE.BoxGeometry(1.65, 0.16, 1.5), B, { at: [X, 2.02, 0.56], rot: [0.72, 0, 0] });
  both(h, () => new THREE.BoxGeometry(1.75, 0.13, 0.14), C, { at: [X, 1.6, 1.17], rot: [0.72, 0, 0] });
  h.add(rod(0.46, 0.46, 0.1, 18), ivory, { at: [X + 0.6, 1.3, 0], rot: [0, 0, Math.PI / 2 - 0.0] }).add(new THREE.TorusGeometry(0.47, 0.07, 6, 18), C, { at: [X + 0.64, 1.3, 0], rot: [0, Math.PI / 2, 0] });
  h.add(new THREE.BoxGeometry(0.06, 0.36, 0.08), ink, { at: [X + 0.68, 1.44, 0] }).add(new THREE.BoxGeometry(0.06, 0.08, 0.28), ink, { at: [X + 0.68, 1.3, 0.12] });
  h.add(rod(0.16, 0.16, 0.5, 8), C, { at: [X - 0.35, 2.35, 0.45] }).add(ball(8, 6), glow, { at: [X, 2.5, 0], scale: 0.2 });
  return both(h, () => ball(8, 7), C, { at: [X, 0.35, 1.42], scale: [0.18, 0.34, 0.18], sway: true });
}
function moonjelly(): HeadBuilder { // a drifting bell with ribbons
  const h = H().skull({ snout: 0.05, l: 1.24, w: 1.1, h: 0.94 }).eyes(0.48, [0.74, 0.36, 0.58]), at: V3 = [-0.72, 0.58, 0], rot: V3 = [0, 0, 0.34];
  h.add(lathe([[1.38, -0.1], [1.5, -0.02], [1.45, 0.22], [1.15, 0.72], [0.62, 1.06], [0.001, 1.18]], 20), B, { at, rot }).add(lathe([[0.001, 0.05], [1.0, 0.05], [1.4, -0.08]], 16), glow, { at, rot });
  around(10, (a) => { h.add(ball(6, 4), glow, { at: [-0.72 + Math.cos(a) * 1.43 * 0.955 + 0.03, 0.55 + Math.cos(a) * 1.43 * 0.295, Math.sin(a) * 1.46], scale: 0.16 }); });
  around(4, (a) => { h.add(ball(8, 5), C, { at: [-1.1 + Math.cos(a) * 0.42, 1.5 + Math.cos(a) * 0.13, Math.sin(a) * 0.42], scale: [0.24, 0.13, 0.24], rot }); }, 0.78, 0.78 + Math.PI * 2);
  for (const z of [0.55, 1.15]) both(h, () => tube([[-1.3, 0.3, z * 0.8], [-1.9, 0.6, z * 1.1], [-2.4, 0.35, z * 1.1], [-3.0, 0.45, z * 1.4]], (t) => 0.15 * (1 - t * 0.7), 9, 5, 0.6), C, { sway: true }); return h;
}
function lighthouse(): HeadBuilder { // the lamp turns, ships relax
  const h = H().skull({ snout: 0.1, w: 1.26, l: 1.38 }).eyes(0.46, [0.62, 0.48, 0.62]).nostrils(1.3, 0.16), X = -0.5;
  h.add(ball(12, 6), belly, { at: [X, 0.75, 0], scale: [0.95, 0.35, 0.98] });
  for (let i = 0; i < 4; i++) h.add(rod(0.58 - (i + 1) * 0.055, 0.58 - i * 0.055, 0.34, 12), i % 2 ? C : B, { at: [X, 1.05 + i * 0.34, 0] });
  h.add(rod(0.52, 0.45, 0.12, 12), A, { at: [X, 2.28, 0] }).add(rod(0.26, 0.26, 0.4, 8), glow, { at: [X, 2.52, 0] }).add(new THREE.ConeGeometry(0.42, 0.42, 12), B, { at: [X, 2.92, 0] });
  for (const s of [1, -1]) h.add(new THREE.ConeGeometry(0.34, 1.5, 8), glow, { at: [X + s * 0.95, 2.5, 0], rot: [0, 0, s * Math.PI / 2], scale: [0.5, 1, 1], spin: [X, 0, 1.1] });
  both(h, () => ball(8, 5), C, { at: [-0.95, 0.75, 1.0], scale: [0.3, 0.2, 0.26] }); return both(h, () => ball(8, 5), belly, { at: [-0.4, 0.62, 1.1], scale: [0.36, 0.22, 0.28] });
}
function festival(): HeadBuilder { // paper lion with three rows of mane
  const h = H().skull({ snout: -0.1, l: 1.24, w: 1.3, h: 1.04, cheeks: 0.2 }).eyes(0.52, [0.55, 0.56, 0.62]).add(ball(9, 6), C, { at: [1.22, 0.26, 0], scale: [0.24, 0.22, 0.42] });
  const row = (n: number, R: number, x: number, r: number, part: PartCode, half: number): void => around(n, (a) => { const s = Math.sin(a), k = Math.cos(a); h.add(tube([[x, k * 0.9, s * 0.95], [x - 0.28, k * (0.9 + R * 0.6), s * (0.95 + R * 0.6)], [x - 0.75, k * (0.9 + R), s * (0.95 + R)]], leafCurve(r, 0.55), 4, 6, 0.6, [1, 0, 0]), part, { sway: true }); }, -half, half, false);
  row(10, 1.15, -0.55, 0.33, B, 2.0); row(7, 0.8, -0.3, 0.3, C, 1.7);
  both(h, () => ball(9, 6), B, { at: [0.02, 1.12, 0.66], scale: [0.36, 0.17, 0.44], rot: [0.35, 0, 0] });
  h.add(tube([[0.35, 0.95, 0], [0.45, 1.45, 0], [0.1, 1.85, 0]], horn(0.24), 6, 7), ivory); return both(h, () => ball(8, 6), glow, { at: [1.0, 0.02, 0.98], scale: 0.2, sway: true });
}
function crescent(): HeadBuilder { // the moon, worn as a helmet
  const pts: V3[] = []; for (let i = 0; i <= 10; i++) { const a = -2.35 + (i / 10) * 4.7; pts.push([-0.55 - Math.cos(a) * 0.25 + 0.2, 1.05 + Math.cos(a) * -0.95 + 0.72, Math.sin(a) * 1.55]); }
  const h = H().skull({ snout: 0.35, w: 1.14 }).eyes(0.46).nostrils().add(tube(pts, (t) => 0.06 + 0.38 * Math.sin(Math.PI * t), 18, 8, 0.7, [1, 0, 0]), C);
  h.add(lathe([[0.9, -0.1], [0.85, 0.15], [0.5, 0.5], [0.001, 0.62]], 14), B, { at: [-0.5, 0.55, 0] });
  const star = (r: number): THREE.BufferGeometry => cut(Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.5 : r; return [Math.cos(a) * k, Math.sin(a) * k]; }), 0.1).rotateY(Math.PI / 2);
  h.add(star(0.42), glow, { at: [-0.45, 2.15, 0], rot: [0, 0, 0.5], sway: true }); return both(h, () => star(0.24), glow, { at: [-0.95, 0.75, 1.2], rot: [0.2, 0, 0.8] });
}
function orchard(): HeadBuilder { // a treehouse with a light on
  const h = H().skull({ snout: 0.05, l: 1.32, w: 1.2 }).eyes(0.46, [0.66, 0.44, 0.6]).nostrils(1.28, 0.14), X = -0.65;
  h.add(rod(0.2, 0.34, 0.8, 8), A, { at: [X, 1.05, 0] });
  for (const [x, y, z, r, p] of [[0, 1.75, 0, 0.72, B], [-0.35, 1.5, 0.78, 0.6, B], [-0.35, 1.5, -0.78, 0.6, B], [-0.8, 1.6, 0, 0.62, B], [0.2, 1.45, 0.62, 0.42, B], [0.2, 1.45, -0.62, 0.42, B]] as const) h.add(ball(10, 7), p, { at: [X + x, y, z], scale: [r, r * 0.8, r], sway: true });
  for (const [x, y, z] of [[0.45, 1.75, 0.45], [-0.4, 1.95, 0.95], [-0.95, 2.05, -0.35], [0.0, 1.75, -1.1], [0.55, 1.55, -0.75]] as const) h.add(ball(7, 5), C, { at: [X + x, y, z], scale: 0.19, sway: true });
  h.add(new THREE.BoxGeometry(0.62, 0.5, 0.6), ivory, { at: [X + 0.05, 2.42, 0] }).add(new THREE.BoxGeometry(0.06, 0.26, 0.24), glow, { at: [X + 0.37, 2.42, 0] });
  return both(h, () => new THREE.BoxGeometry(0.85, 0.09, 0.62), C, { at: [X + 0.05, 2.78, 0.22], rot: [0.75, 0, 0] });
}
function gateau(): HeadBuilder { // three tiers, five candles, no sharing
  const h = H().skull({ snout: 0.05, w: 1.26, l: 1.34, cheeks: 0.2 }).eyes(0.48, [0.7, 0.44, 0.62]).nostrils(1.28, 0.14, 0.14), X = -0.6;
  const tier = (r: number, y: number, t: number, part: PartCode): void => { h.add(lathe([[r, 0], [r, t - 0.09], [r * 0.93, t], [0.001, t]], 18), part, { at: [X, y, 0] }); around(7, (a) => { h.add(ball(6, 4), C, { at: [X + Math.cos(a) * r, y + t - 0.08, Math.sin(a) * r], scale: [0.17, 0.15, 0.17] }); }); };
  tier(1.28, 0.62, 0.52, B); tier(0.92, 1.12, 0.48, ivory); tier(0.56, 1.58, 0.44, B);
  around(5, (a, i) => { const x = i ? X + Math.cos(a) * 0.36 : X, z = i ? Math.sin(a) * 0.36 : 0; h.add(rod(0.06, 0.06, 0.36, 5), i ? C : ivory, { at: [x, 2.18, z] }).add(ball(6, 5), glow, { at: [x, 2.46, z], scale: [0.09, 0.15, 0.09], sway: true }); }); return h;
}

const BUILDERS = [
  pebble, sprout, finlet, lopper, cubby, ramble, thicket, ruffle, buttoncap, whirligig, bowknot, cowl, nutbeak, sunburst, quiff, paddle, conch, mothling, lancer, anvil,
  lanternjaw, kindlecrest, teapot, rosewindow, nightowl, monarch, regatta, prickle, gramophone, geode, carousel, orrery, showfan, cuckoo, moonjelly, lighthouse, festival, crescent, orchard, gateau,
] as const;
/** index = SkinDef.silhouette. */
export const SILHOUETTES: readonly { name: string; build: () => THREE.BufferGeometry }[] = BUILDERS.map((f, i) => ({ name: SILHOUETTE_NAMES[i]!, build: () => f().build() }));
/** Extra heads (bosses, one-off skins) live at their own indices, 100 and up. */
const extra = new Map<number, () => THREE.BufferGeometry>();
export function registerSilhouette(i: number, build: () => THREE.BufferGeometry): void { extra.set(i, build); }
let cache: (THREE.BufferGeometry | undefined)[] = [];
export function headGeometry(i: number): THREE.BufferGeometry {
  const x = extra.get(i), k = x || (i >= 0 && i < SILHOUETTES.length) ? i : 0;
  return (cache[k] ??= (x ?? SILHOUETTES[k]!.build)());
}
export function dropHeadCache(): void { cache = []; }
