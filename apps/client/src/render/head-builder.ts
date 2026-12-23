import * as THREE from 'three';

/** What a piece of a head is painted with. See HEAD_FRAGMENT in skin-material.ts. */
export const Part = { skin: 0, eye: 1, c: 2, b: 3, mouth: 4, tongue: 5, glow: 6, ink: 7, belly: 8, ivory: 9, a: 10 } as const;
export type PartCode = (typeof Part)[keyof typeof Part];
type V3 = [number, number, number];
export interface PieceOptions { at?: V3; rot?: V3; scale?: V3 | number; /** 1 = lower jaw, -1 = upper head (default), 0 = fixed */ jaw?: number;
  /** soft piece that nods in the wind */ sway?: boolean;
  /** turns around a vertical axle at [x, z], radians per second */ spin?: [number, number, number] }
export interface HeadShape {
  /** half length, half height, half width of the skull in body radii */
  l: number; h: number; w: number;
  /** 0 round .. 1 pointed snout; negative = wider at the front (duckbill) */
  snout: number;
  /** extra width at the cheeks */
  cheeks: number;
}
export const DEFAULT_SHAPE: HeadShape = { l: 1.42, h: 0.98, w: 1.22, snout: 0.25, cheeks: 0.12 };

/** Collects simple solids into one head geometry. Local axes: +x forward, +y up, z sideways, 1 unit = body radius. */
export class HeadBuilder {
  private pos: number[] = []; private nor: number[] = []; private part: number[] = []; private jaw: number[] = []; private eye: number[] = []; private pat: number[] = [];
  private index: number[] = [];

  /** Adds any geometry. `warp` may push points around before the transform. */
  add(g: THREE.BufferGeometry, part: PartCode, o: PieceOptions = {}, warp?: (p: THREE.Vector3) => void): this {
    if (!g.index) { const n = g.getAttribute('position').count; g.setIndex([...Array(n).keys()]); }
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    if (warp) { for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); warp(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); }
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    const s = o.scale ?? 1, sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), sc);
    const nm = new THREE.Matrix3().getNormalMatrix(m), base = this.pos.length / 3, flip = m.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(n, i); const ex = v.x, ey = v.y, ez = v.z;
      v.applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      this.part.push(part); this.jaw.push(o.spin ? -3 : o.sway ? -2 : o.jaw ?? -1);
      if (o.spin) this.eye.push(o.spin[0], o.spin[2], o.spin[1]); else this.eye.push(ex, ey, flip ? -ez : ez);
      this.pat.push(-v.x * 1.0, Math.atan2(v.z, v.y) / Math.PI);
    }
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i) + base, b = ix.getX(i + 1) + base, c = ix.getX(i + 2) + base;
      if (flip) this.index.push(a, c, b); else this.index.push(a, b, c);
    }
    g.dispose();
    return this;
  }
  /** Adds a piece and its mirror image across the middle. */
  pair(make: () => THREE.BufferGeometry, part: PartCode, o: PieceOptions = {}, warp?: (p: THREE.Vector3) => void): this {
    const at = o.at ?? [0, 0, 0], rot = o.rot ?? [0, 0, 0], s = o.scale ?? 1, sc: V3 = typeof s === 'number' ? [s, s, s] : s;
    this.add(make(), part, { ...o, at, rot, scale: sc }, warp);
    this.add(make(), part, { ...o, at: [at[0], at[1], -at[2]], rot: [-rot[0], -rot[1], rot[2]], scale: [sc[0], sc[1], -sc[2]] }, warp);
    return this;
  }
  /** Skull, lower jaw, mouth and tongue. */
  skull(shape: Partial<HeadShape> = {}, part: PartCode = Part.skin): this {
    const s = { ...DEFAULT_SHAPE, ...shape };
    const form = (k: number, cut: number, up: boolean) => (p: THREE.Vector3): void => {
      const f = Math.max(0, p.x), b = Math.max(0, -p.x);
      const w = 1 - s.snout * f * f * 0.85 + s.cheeks * Math.exp(-((p.x + 0.15) ** 2) * 5) - b * b * 0.12;
      let y = p.y; if (up ? y < cut : y > cut) y = cut + (y - cut) * 0.12;
      p.set(p.x * s.l * k, y * s.h * (1 - f * f * 0.32) * k, p.z * s.w * w * k);
    };
    this.add(new THREE.SphereGeometry(1, 24, 15), part, {}, form(1, -0.18, true));
    this.add(new THREE.SphereGeometry(1, 18, 9), Part.belly, { jaw: 1, at: [-0.04, 0, 0] }, form(0.95, -0.2, false));
    this.add(new THREE.SphereGeometry(1, 10, 6), Part.mouth, { jaw: 0, at: [0.12, -0.16, 0] }, form(0.82, -0.05, false));
    this.add(new THREE.BoxGeometry(1.5, 0.07, 0.17, 4, 1, 1), Part.tongue, { jaw: 0, at: [s.l * 0.62 + 0.75, -0.2, 0] }, (p) => { if (p.x > 0.4) p.z *= 1 + (p.x - 0.4) * 2.4; });
    return this;
  }
  /** Eyeballs are plain spheres; the shader paints pupils, lids and brows on them. */
  eyes(size = 0.46, at: V3 = [0.42, 0.52, 0.62]): this {
    return this.pair(() => new THREE.SphereGeometry(1, 16, 12), Part.eye, { at, scale: size });
  }
  nostrils(x = 1.22, y = 0.3, z = 0.22, r = 0.07): this { return this.pair(() => new THREE.SphereGeometry(r, 6, 4), Part.ink, { at: [x, y, z] }); }
  cone(part: PartCode, r: number, h: number, o: PieceOptions, bend = 0): this {
    return this.add(new THREE.ConeGeometry(r, h, 9, 4), part, o, (p) => { const k = (p.y / h + 0.5); p.x -= bend * k * k; });
  }
  horns(part: PartCode, r: number, h: number, o: PieceOptions, bend = 0): this {
    return this.pair(() => new THREE.ConeGeometry(r, h, 9, 4), part, o, (p) => { const k = (p.y / h + 0.5); p.x -= bend * k * k; });
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.part.flatMap((p, i) => [p, this.jaw[i]!]), 2));
    g.setAttribute('aEye', new THREE.Float32BufferAttribute(this.eye, 3));
    g.setAttribute('aPat', new THREE.Float32BufferAttribute(this.pat, 2));
    g.setIndex(this.index);
    return g;
  }
}
