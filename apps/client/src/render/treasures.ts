import * as THREE from 'three';
import { merge, tint } from './biome.ts';
import { crownShape } from './show.ts';

const gold = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.75, envMapIntensity: 1.5, emissive: 0x6b3f00, emissiveIntensity: 0.55 });
export function makeCrown(id = 'classic'): THREE.Object3D {
  const parts: THREE.BufferGeometry[] = crownShape(id);
  if (!parts.length) {
  parts.push(tint(new THREE.TorusGeometry(0.62, 0.13, 8, 28).rotateX(Math.PI / 2), 0xffc02e));
  const band = new THREE.CylinderGeometry(0.7, 0.6, 0.5, 28, 1, true).translate(0, 0.22, 0); parts.push(tint(band, 0xffb21c), tint(new THREE.CylinderGeometry(0.66, 0.56, 0.5, 28, 1, true).scale(-1, 1, 1).translate(0, 0.22, 0), 0xe08a10));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
    parts.push(tint(new THREE.ConeGeometry(0.24, 0.62, 6).translate(x * 0.68, 0.68, z * 0.68), 0xffc02e), tint(new THREE.SphereGeometry(0.13, 10, 8).translate(x * 0.7, 1.02, z * 0.7), 0xffe28a));
    parts.push(tint(new THREE.SphereGeometry(0.1, 8, 6).translate(Math.cos(a + 0.52) * 0.68, 0.22, Math.sin(a + 0.52) * 0.68), i % 2 ? 0xf2542d : 0x1fa7a0));
  }
  }
  const g = merge(parts), mat = gold(); g.computeVertexNormals(); if (id !== 'classic') { mat.metalness = 0.15; mat.roughness = 0.35; mat.emissiveIntensity = 0.12; }
  const m = new THREE.Mesh(g, mat); m.castShadow = true; const o = new THREE.Group(); o.add(m); o.visible = false; return o;
}
/** The golden fruit: a pear-apple with a leaf, bigger than anything else you can eat. */
export function makeGolden(): THREE.Object3D {
  const pts = [[0, -0.85], [0.5, -0.8], [0.9, -0.35], [0.92, 0.1], [0.6, 0.55], [0.38, 0.8], [0.12, 0.92], [0, 0.86]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = merge([tint(new THREE.LatheGeometry(pts, 28), 0xffc12e, 0.25), tint(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6).rotateZ(-0.2).translate(0.05, 1.1, 0), 0x6b4226), tint(new THREE.SphereGeometry(0.4, 10, 6).scale(1, 0.18, 0.5).rotateZ(0.35).translate(0.42, 1.2, 0), 0x4c9a4a)]); g.computeVertexNormals();
  const o = new THREE.Group(), m = new THREE.Mesh(g, gold()); m.castShadow = true; o.add(m);
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.85, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd45c, transparent: true, opacity: 0.55, depthWrite: false })); halo.position.y = -1.4; o.add(halo);
  o.visible = false; return o;
}
