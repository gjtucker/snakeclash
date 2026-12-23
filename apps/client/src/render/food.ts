import * as THREE from 'three';
import { FoodKind, type Food } from '@snake/sim';
import type { BiomeLook } from './biome.ts';

/** Food as small glazed sweets and fruit. One instanced mesh per shape. */
export class FoodRenderer {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = []; private readonly counts: number[] = [];
  private readonly colors: THREE.Color[] = [];
  private readonly time = { value: 0 };
  constructor(cap: number, look: BiomeLook) {
    const mat = (rough: number, glow: number): THREE.Material => {
      const mm = new THREE.MeshStandardMaterial({ roughness: rough, envMapIntensity: 0.7 });
      mm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`); };
      return mm;
    };
    const berry = new THREE.IcosahedronGeometry(0.34, 2); berry.scale(1, 0.86, 1);
    const drop = new THREE.OctahedronGeometry(0.46, 0); drop.scale(0.85, 1.1, 0.85);
    const chunk = new THREE.IcosahedronGeometry(0.46, 1); chunk.scale(1, 0.8, 1);
    const shapes: [THREE.BufferGeometry, THREE.Material][] = [[berry, mat(0.35, 0.18)], [drop, mat(0.18, 0.3)], [chunk, mat(0.3, 0.32)]];
    for (const [g, mt] of shapes) {
      const mesh = new THREE.InstancedMesh(g, mt, cap); mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(mesh); this.counts.push(0); this.group.add(mesh);
    }
    for (const c of look.food) this.colors.push(new THREE.Color(c));
  }
  update(f: Food, alpha: number, time: number, cx: number, cy: number, range: number): void {
    this.time.value = time; this.counts.fill(0);
    const r2 = range * range;
    for (let i = 0; i < f.cap; i++) {
      if (!f.alive[i] || f.kind[i] === FoodKind.golden) continue;
      const x = f.ox[i]! + (f.x[i]! - f.ox[i]!) * alpha, y = f.oy[i]! + (f.y[i]! - f.oy[i]!) * alpha, dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const kind = f.kind[i]!, m = kind === FoodKind.pellet ? 0 : kind === FoodKind.cluster ? 1 : 2, mesh = this.meshes[m]!, n = this.counts[m]!++;
      const age = f.age[i]!, grow = age < 0.28 ? (age / 0.28) * (1.5 - 0.5 * (age / 0.28)) : 1;
      const s = grow * (kind === FoodKind.remains || kind === FoodKind.hot ? Math.min(1.7, 0.75 + f.value[i]! * 0.018) : 0.9 + (f.tint[i]! % 7) * 0.05);
      const spin = time * (m === 1 ? 1.6 : 0.4) + i, c = Math.cos(spin) * s, sn = Math.sin(spin) * s, a = mesh.instanceMatrix.array, o = n * 16;
      a[o] = c; a[o + 1] = 0; a[o + 2] = -sn; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = sn; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0;
      a[o + 12] = x; a[o + 13] = 0.42 + Math.sin(time * 2.4 + i * 1.7) * 0.09 + (f.pull[i]! >= 0 ? 0.3 : 0) + (age < 0.4 ? Math.sin((age / 0.4) * Math.PI) * 1.1 : 0); a[o + 14] = y; a[o + 15] = 1;
      const col = this.colors[f.tint[i]! % this.colors.length]!, ca = mesh.instanceColor!.array;
      ca[n * 3] = col.r; ca[n * 3 + 1] = col.g; ca[n * 3 + 2] = col.b;
    }
    for (let m = 0; m < 3; m++) {
      const mesh = this.meshes[m]!, n = this.counts[m]!; mesh.count = n; mesh.visible = n > 0;
      if (!n) continue;
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.clearUpdateRanges(); mesh.instanceColor!.addUpdateRange(0, n * 3); mesh.instanceColor!.needsUpdate = true;
    }
  }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } }); }
}
