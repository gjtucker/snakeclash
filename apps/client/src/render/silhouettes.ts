import * as THREE from 'three';
import { HeadBuilder, Part } from './head-builder.ts';
/** index = SkinDef.silhouette. */
export const SILHOUETTES: readonly { name: string; build: () => THREE.BufferGeometry }[] = [
  { name: 'Pebble', build: () => new HeadBuilder().skull().eyes().nostrils().build() },
  { name: 'Sprout', build: () => new HeadBuilder().skull({ snout: 0.1, w: 1.28 }).eyes(0.5).nostrils().add(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 8), Part.b, { at: [-0.1, 1.15, 0] }).pair(() => new THREE.SphereGeometry(1, 12, 8), Part.b, { at: [-0.12, 1.42, 0.28], scale: [0.2, 0.08, 0.34], rot: [0.5, 0, 0] }).build() },
  { name: 'Finlet', build: () => new HeadBuilder().skull({ snout: 0.4, l: 1.5 }).eyes(0.44).nostrils(1.3, 0.24).add(new THREE.ConeGeometry(0.62, 0.95, 4, 4), Part.b, { at: [-0.45, 1.0, 0], scale: [1, 1, 0.22], rot: [0, 0, 0.5] }).build() },
];
/** Extra heads (bosses, one-off skins) live at their own indices, 100 and up. */
const extra = new Map<number, () => THREE.BufferGeometry>();
export function registerSilhouette(i: number, build: () => THREE.BufferGeometry): void { extra.set(i, build); }
let cache: (THREE.BufferGeometry | undefined)[] = [];
export function headGeometry(i: number): THREE.BufferGeometry {
  const x = extra.get(i), k = x || (i >= 0 && i < SILHOUETTES.length) ? i : 0;
  return (cache[k] ??= (x ?? SILHOUETTES[k]!.build)());
}
export function dropHeadCache(): void { cache = []; }
