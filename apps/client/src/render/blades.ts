import * as THREE from 'three';
import type { Palette } from '@snake/content';
import type { SnakeRenderer } from './snakes.ts';
import { cut, leafCurve, tube } from './silhouettes.ts';

export const MAX_PIECES = 18;
const CAP = 432; // 24 snakes x 18 pieces

/** One dressed snake this frame. Keep these objects and refill them: update() is called every frame. */
export interface BladeItem { slot: number; blade: string; length: number; radius: number; palette: Palette }

interface Kind {
  make: () => THREE.BufferGeometry;
  /** top = one line along the spine, alt = left, right, left..., pair = both sides at once */
  row: 'top' | 'alt' | 'pair';
  /** angle down from the spine for alt and pair */
  side: number;
  /** distance between pieces in body radii */
  gap: number;
  color: 'b' | 'c'; size?: number; wave?: number; flap?: number; clear?: number;
}
type Part = [THREE.BufferGeometry, number];
/** Merges plain solids; the second number is brightness, so one instance color gives two tones. */
function join(parts: Part[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const [g0, tone] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals();
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(tone, tone, tone); }
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const ball = (r: number, w = 8, h = 6): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);
/** Local axes: +x toward the head, +y away from the body, z sideways. 1 unit = body radius. Side pieces lean up, so from the camera nothing sticks out more than about half a body radius. */
const KINDS: Readonly<Record<string, Kind>> = {
  leaflets: { row: 'pair', side: 0.85, size: 1.4, gap: 1.7, color: 'c', wave: 0.12, make: () => join([[tube([[0.2, -0.08, 0], [-0.1, 0.26, 0], [-0.62, 0.42, 0]], leafCurve(0.25, 0.5), 6, 7, 0.36), 1], [tube([[0.12, 0.04, 0], [-0.1, 0.31, 0], [-0.5, 0.45, 0]], leafCurve(0.05, 0.5), 4, 4), 0.62]]) },
  ribbons: { row: 'pair', side: 0.62, size: 1.35, gap: 3.1, color: 'c', wave: 0.22, make: () => join([[tube([[0.12, 0.02, 0], [-0.25, 0.26, 0.04], [-0.62, 0.22, -0.02], [-0.95, 0.38, 0.03]], (t) => 0.13 + 0.15 * t, 8, 8, 0.24), 1], [ball(0.19), 0.7]]) },
  studs: { row: 'top', side: 0, size: 1.25, gap: 1.05, color: 'c', make: () => join([[new THREE.CylinderGeometry(0.27, 0.32, 0.12, 12).translate(0, 0.02, 0), 0.62], [ball(0.21, 10, 6).scale(1, 0.85, 1).translate(0, 0.08, 0), 1]]) },
  sharkfins: { row: 'top', side: 0, size: 1.55, gap: 2.2, color: 'b', wave: 0.05, make: () => join([[cut([[0.5, -0.12], [-0.25, 0.56], [-0.5, 0.52], [-0.34, -0.12]], 0.1), 1]]) },
  ridge: { row: 'alt', side: 0.2, size: 1.4, gap: 0.92, color: 'c', make: () => join([[cut([[0.38, -0.1], [0.3, 0.22], [0.02, 0.52], [-0.28, 0.24], [-0.36, -0.1]], 0.12), 1]]) },
  sunshards: { row: 'alt', side: 0.55, size: 1.6, gap: 0.95, color: 'c', make: () => join([[new THREE.ConeGeometry(0.22, 0.72, 5).translate(0, 0.24, 0).rotateZ(0.5), 1]]) },
  caps: { row: 'alt', side: 0.6, size: 1.4, gap: 1.15, color: 'c', wave: 0.08, make: () => join([[new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6).translate(0, 0.12, 0), 1.25], [new THREE.SphereGeometry(0.31, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 0.8, 1).translate(0, 0.28, 0), 1], [ball(0.08, 6, 4).translate(0.05, 0.52, 0), 0.6]]) },
  pennants: { row: 'top', side: 0, size: 1.5, gap: 2, color: 'c', wave: 0.1, flap: 0.35, make: () => join([[new THREE.CylinderGeometry(0.04, 0.05, 0.72, 6).translate(0, 0.24, 0), 0.5], [cut([[0, 0.24], [0, 0.6], [-0.72, 0.42]], 0.05), 1], [ball(0.075, 6, 4).translate(0, 0.62, 0), 0.7]]) },
  frills: { row: 'pair', side: 0.85, size: 1.35, gap: 1.35, color: 'b', wave: 0.1, make: () => join([[tube([[0, -0.1, 0], [-0.08, 0.2, 0], [-0.2, 0.4, 0]], (t) => 0.2 + 0.3 * t - (t > 0.8 ? (t - 0.8) * 1.3 : 0), 5, 8, 0.24, [0, 0, 1]), 1]]) },
  paddles: { row: 'pair', side: 0.95, size: 1.4, gap: 2.6, color: 'b', flap: 0.3, make: () => join([[tube([[0.05, -0.1, 0], [0, 0.2, 0], [-0.12, 0.56, 0]], (t) => 0.12 + 0.26 * t * t - (t > 0.85 ? (t - 0.85) * 1.2 : 0), 6, 8, 0.36, [0, 0, 1]), 1]]) },
  quills: { row: 'pair', side: 0.5, size: 1.35, gap: 1.25, color: 'c', wave: 0.06, make: () => join([[tube([[0.12, -0.08, 0], [-0.25, 0.32, 0], [-0.95, 0.52, 0]], (t) => 0.13 * (1 - t) + 0.02, 5, 6), 1]]) },
  bows: { row: 'top', side: 0, size: 1.6, gap: 2.6, color: 'c', wave: 0.06, make: () => {
    const loop = (s: number): THREE.BufferGeometry => tube([[0, 0.14, 0.02 * s], [0, 0.2, 0.28 * s], [0, 0.18, 0.56 * s]], (t) => 0.07 + 0.3 * t - (t > 0.9 ? (t - 0.9) * 1.6 : 0), 5, 8, 0.3);
    const end = (s: number): THREE.BufferGeometry => tube([[0, 0.12, 0.03 * s], [-0.26, 0.12, 0.13 * s], [-0.56, 0.06, 0.2 * s]], (t) => 0.06 + 0.07 * t, 4, 6, 0.3);
    return join([[loop(1), 1], [loop(-1), 1], [end(1), 0.78], [end(-1), 0.78], [ball(0.13).translate(0, 0.18, 0), 0.6]]);
  } },
  icicles: { row: 'pair', side: 0.75, size: 1.6, gap: 1.35, color: 'c', make: () => join([[new THREE.ConeGeometry(0.17, 0.74, 5).translate(0, 0.26, 0).rotateZ(0.55), 1], [new THREE.ConeGeometry(0.11, 0.44, 5).translate(0, 0.16, 0).rotateZ(-0.1).translate(0.24, 0, 0), 0.8]]) },
  gossamer: { row: 'pair', side: 0.6, size: 1.5, gap: 2, color: 'c', flap: 0.45, clear: 0.72, make: () => join([[tube([[0.1, -0.05, 0], [-0.15, 0.32, 0], [-0.62, 0.6, 0]], leafCurve(0.3, 0.66), 7, 8, 0.12), 1], [tube([[0, -0.05, 0], [-0.35, 0.16, 0], [-0.75, 0.22, 0]], leafCurve(0.2, 0.62), 6, 7, 0.14), 0.75]]) },
};
export const BLADE_IDS: readonly string[] = Object.keys(KINDS);

interface Batch { mesh: THREE.InstancedMesh; kind: Kind; count: number }
/** Fins, ribbons and edges along the bodies. One draw call per blade type in view. */
export class BladeRenderer {
  readonly group = new THREE.Group();
  private readonly batches = new Map<string, Batch>();
  private readonly snakes: SnakeRenderer; private readonly shadows: boolean;
  private readonly at = new Float32Array(6);
  private readonly m = new THREE.Matrix4(); private readonly col = new THREE.Color();
  private readonly X = new THREE.Vector3(); private readonly Y = new THREE.Vector3(); private readonly Z = new THREE.Vector3();
  constructor(snakes: SnakeRenderer, shadows = true) { this.snakes = snakes; this.shadows = shadows; }

  private batch(id: string): Batch | null {
    const old = this.batches.get(id); if (old) return old;
    const kind = KINDS[id]; if (!kind) return null;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, envMapIntensity: 0.9, transparent: kind.clear !== undefined, opacity: kind.clear ?? 1, side: THREE.FrontSide });
    const mesh = new THREE.InstancedMesh(kind.make(), mat, CAP); mesh.frustumCulled = false; mesh.castShadow = this.shadows && kind.clear === undefined; mesh.receiveShadow = this.shadows;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, this.col); mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh); const b = { mesh, kind, count: 0 }; this.batches.set(id, b); return b;
  }
  /** Call after SnakeRenderer.update(): pieces sit on the bodies as they were just drawn. */
  update(items: readonly BladeItem[], count: number, time: number): void {
    for (const b of this.batches.values()) b.count = 0;
    for (let i = 0; i < count; i++) {
      const it = items[i]!; if (this.snakes.rowOf[it.slot]! < 0) continue;
      const b = this.batch(it.blade); if (b) this.dress(b, it, time);
    }
    for (const b of this.batches.values()) {
      b.mesh.count = b.count; b.mesh.visible = b.count > 0;
      if (b.count) { b.mesh.instanceMatrix.needsUpdate = true; b.mesh.instanceColor!.needsUpdate = true; }
    }
  }
  private dress(b: Batch, it: BladeItem, time: number): void {
    const k = b.kind, R = it.radius, L = it.length / R, from = 2.7, to = L * 0.8, both = k.row === 'pair', per = both ? 2 : 1;
    const n = Math.min(MAX_PIECES / per, Math.max(1, Math.floor((to - from) / k.gap) + 1)), gap = n > 1 ? Math.max(k.gap, (to - from) / (n - 1)) : 0;
    this.col.setHex(k.color === 'c' ? it.palette.c : it.palette.b);
    for (let i = 0; i < n; i++) {
      const d = from + i * gap; if (!this.snakes.bodyAt(it.slot, d / L, this.at)) return;
      const w = this.at[3]!, size = R * (0.35 + 0.65 * Math.min(1, w)) * (k.size ?? 1) * Math.min(1, 0.6 + i * 0.25);
      const sway = (k.wave ?? 0) * Math.sin(time * 3.2 - i * 0.8 + it.slot) + (k.flap ?? 0) * Math.sin(time * 4.2 - i * 0.7 + it.slot);
      for (let j = 0; j < per; j++) {
        const s = both ? (j ? -1 : 1) : k.row === 'alt' ? (i % 2 ? -1 : 1) : 1;
        this.place(b, s * k.side, R * w, size, s * sway);
      }
    }
  }
  private place(b: Batch, angle: number, r: number, size: number, sway: number): void {
    if (b.count >= CAP) return;
    const a = this.at, dx = a[4]!, dz = a[5]!, s = Math.sin(angle), c = Math.cos(angle);
    // side = right of the direction of travel
    const sx = -dz, sz = dx, px = a[0]! + sx * s * r * 0.94, py = a[1]! + c * r * 0.86, pz = a[2]! + sz * s * r * 0.94;
    const s2 = Math.sin(angle + sway), c2 = Math.cos(angle + sway);
    this.X.set(dx, 0, dz).multiplyScalar(size); this.Y.set(sx * s2, c2, sz * s2).multiplyScalar(size); this.Z.set(sx * c2, -s2, sz * c2).multiplyScalar(size);
    this.m.makeBasis(this.X, this.Y, this.Z).setPosition(px, py, pz);
    b.mesh.setMatrixAt(b.count, this.m); b.mesh.setColorAt(b.count, this.col); b.count++;
  }
  dispose(): void { for (const b of this.batches.values()) { b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); b.mesh.dispose(); } }
}
