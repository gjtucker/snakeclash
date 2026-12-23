import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import { Kit } from './kit.ts';
import { propMaterial, type WorldUniforms } from './mats.ts';
import { lantern } from './props.ts';

const POSTS = 60;
/** One post at x = 0 plus the piece that reaches to the next post: parts tagged 1 are stretched along x, where -0.5..0.5 spans the gap. z points at the arena. */
const MODEL: Record<BiomeId, (k: Kit) => void> = {
  clover: (k) => { k.box(0xf3e8cf, 0, 0, 0, 0.42, 1.75, 0.42, { bevel: 0.08 }); k.ball(0xd98b83, 0, 1.95, 0, 0.28, 0.28, 0.28, { seg: 10 }); for (const y of [0.45, 1.05]) k.box(0xf3e8cf, 0.5, y, 0, 1, 0.17, 0.14, { tag: 1 }); for (let i = 1; i < 7; i++) { k.box(i % 2 ? 0xf6eedb : 0xe9dcc0, i / 7, 0.1, 0.12, 0.085, 1.2, 0.09, { tag: 1 }); k.cone(i % 2 ? 0xf6eedb : 0xe9dcc0, i / 7, 1.3, 0.12, 0.06, 0.2, { seg: 4, tag: 1 }); } k.dome(0x6d9c56, 0.05, 0, 0.35, 0.5, 0.4, 0.35, { seg: 9, tip: 0x9cc074 }); },
  dunes: (k) => { k.box(0xc48d5c, 0, 0, 0, 0.75, 0.35, 0.75, { bevel: 0.08 }); k.box(0xdcae7a, 0, 0.3, 0, 0.5, 1.35, 0.5, { bevel: 0.08 }); k.box(0xc48d5c, 0, 1.6, 0, 0.72, 0.25, 0.72, { bevel: 0.08 }); k.cone(0xb9714a, 0, 1.85, 0, 0.35, 0.42, { seg: 4 }); for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, y = 1.35 - 2.2 * t * (1 - t); k.box(i % 2 ? 0xb9604a : 0xeedcb4, t, y - 0.38, 0, 1 / 8, 0.42, 0.07, { tag: 1 }); } },
  floe: (k) => { k.gem(0x9ccfe6, 0, -0.1, 0, 0.46, 2.4, { tip: 0xe6f7fd, rz: 0.08 }); k.gem(0xb7deee, 0.5, -0.1, 0.1, 0.3, 1.5, { tip: 0xe6f7fd, rz: -0.25 }); for (let i = 0; i < 4; i++) k.gem(i % 2 ? 0x9ccfe6 : 0xc4e6f3, 0.2 + i * 0.2, -0.1, (i % 2) * 0.2, 0.09, 0.85 + (i % 3) * 0.35, { tag: 1, tip: 0xeefaff }); k.dome(0xeaf3f7, 0.5, 0, 0.1, 0.52, 0.42, 0.5, { tag: 1, seg: 12 }); },
  hollow: (k) => { k.tube(0x6a4f3f, 0, 0, 0, 0.22, 0.42, 1.9, { seg: 7, rz: 0.12, lump: 0.05 }); k.tube(0x6a4f3f, -0.2, 1.6, 0, 0.08, 0.17, 0.8, { rz: -0.7, seg: 6 }); lantern(k, 0.32, 1.25, 0.1, 0.34, 0x5b4335, 0xffcf8a); for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6, s = Math.sin(t * 6.28 + j * 3.14); k.ball(j ? 0x5c4437 : 0x73584a, t, 0.75 + s * 0.42, s * 0.16, 0.12, 0.16, 0.16, { seg: 7, tag: 1 }); k.cone(0x8d7059, t, 0.75 + s * 0.42, 0.1, 0.03, 0.42, { rx: 0.9, seg: 5, tag: 1 }); } k.dome(0x6f8a58, 0, 0, 0.2, 0.62, 0.3, 0.45, { seg: 9 }); },
  tidepool: (k) => { k.tube(0x9a7452, 0, 0, 0, 0.27, 0.32, 1.75, { seg: 9 }); k.tube(0xf3e8d2, 0, 1.0, 0, 0.3, 0.3, 0.3, { seg: 9 }); k.dome(0x7d5b40, 0, 1.75, 0, 0.29, 0.2); for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; k.ball(i % 3 === 1 ? 0xc96f5c : 0xf0e3c6, t, 1.18 - 2.4 * t * (1 - t), 0, 0.075, i % 3 === 1 ? 0.25 : 0.1, i % 3 === 1 ? 0.25 : 0.1, { seg: 8, tag: 1 }); } k.dome(0xd98579, 0.1, 0, 0.3, 0.35, 0.5, 0.3, { seg: 8 }); k.ball(0x7f8480, -0.35, 0.12, 0.2, 0.35, 0.25, 0.3, { seg: 8 }); },
  ember: (k) => { k.tube(0x5c4d51, 0, 0, 0, 0.42, 0.5, 1.55, { seg: 6 }); k.tube(0x7d6a6b, 0, 1.5, 0, 0.56, 0.45, 0.22, { seg: 6 }); k.solidFlame(0, 1.68, 0, 0.55); for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; k.ring(0x463a3e, t, 1.25 - 2.6 * t * (1 - t), 0, 0.12, 0.04, { seg: 8, rx: i % 2 ? 1.57 : 0, tag: 1 }); } k.box(0x6b5a5d, 0.5, 0, 0, 1, 0.42, 0.5, { tag: 1 }); },
};
/** The ring that closes in before the boss. The shader puts the posts on the edge, so the CPU only sends one number. */
export function makeFence(id: BiomeId, u: WorldUniforms): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material> {
  const k = new Kit(); MODEL[id](k); const baked = k.bake(), g = new THREE.InstancedBufferGeometry(); g.index = baked.index; for (const n of ['position', 'normal', 'color', 'aFx']) g.setAttribute(n, baked.getAttribute(n));
  g.setAttribute('iN', new THREE.InstancedBufferAttribute(Float32Array.from({ length: POSTS }, (_, i) => i), 1)); g.instanceCount = POSTS;
  const m = propMaterial(u, { key: 'fence', vertexHead: 'attribute float iN; uniform float uEdge;', normal: `{ float a = (iN + 0.5) * ${((Math.PI * 2) / POSTS).toFixed(6)}; vec3 n0 = objectNormal; objectNormal = vec3(-sin(a) * n0.x - cos(a) * n0.z, n0.y, cos(a) * n0.x - sin(a) * n0.z); }`, vertex: `
    float rr = uEdge + 0.75, a = (iN + 0.5) * ${((Math.PI * 2) / POSTS).toFixed(6)}, gap = rr * ${((Math.PI * 2) / POSTS).toFixed(6)}, rise = smoothstep(${(ARENA.radius - 0.2).toFixed(1)}, ${(ARENA.radius - 3).toFixed(1)}, uEdge); vec3 o = transformed; o.yz *= 1.35; if (aFx.w > 0.5) o.x *= gap; else o.x *= 1.35;
    o.z += o.x * gap / (2.0 * rr) * step(0.5, aFx.w); o.y = o.y * rise - (1.0 - rise) * 0.6; vec2 cs = vec2(cos(a), sin(a)); transformed = vec3(cs.x * rr - cs.y * o.x - cs.x * o.z, o.y, cs.y * rr + cs.x * o.x - cs.y * o.z);` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true; return mesh;
}
