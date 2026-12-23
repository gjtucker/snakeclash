import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import { Rng, type Zone } from '@snake/sim';
import type { Quality } from '../quality.ts';
import { Kit, type Pool } from './kit.ts';
import { propMaterial, type WorldUniforms } from './mats.ts';
import { FURNITURE, type Prop } from './props.ts';
import { TABLE_Y, rimTop } from './tray.ts';
import type { BiomeLook } from './looks.ts';

const R = ARENA.radius, SECTORS = 12, GRID = 3, TAU = Math.PI * 2;

/** Soft round lights (additive) and shadows (color 0) painted on the floor, all in one draw call. */
export function poolMesh(pools: readonly Pool[], u: WorldUniforms): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry(), n = pools.length, a = new Float32Array(n * 4), c = new Float32Array(n * 3), col = new THREE.Color();
  pools.forEach((p, i) => { a.set([p.x, p.y, p.z, p.r], i * 4); col.setHex(p.color); c.set([col.r, col.g, col.b], i * 3); });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { uTime: u.uTime, uLamps: u.uLamps },
    vertexShader: 'attribute vec4 iP; attribute vec3 iC; varying vec2 q; varying vec3 c; varying float k; void main() { q = position.xz; c = iC; k = fract(iP.x * 3.7 + iP.z); gl_Position = projectionMatrix * viewMatrix * vec4(iP.xyz + position * iP.w, 1.0); }',
    fragmentShader: `uniform float uTime; uniform float uLamps; varying vec2 q; varying vec3 c; varying float k; void main() { float d = length(q), a = clamp(1.0 - d, 0.0, 1.0); a = a * a * (3.0 - 2.0 * a);
      if (c.r + c.g + c.b < 0.001) { gl_FragColor = vec4(0.0, 0.0, 0.0, a * 0.42); return; }
      a *= max(0.0, uLamps - 0.1) * 0.5 * (0.93 + 0.07 * sin(uTime * 2.7 + k * 40.0)); gl_FragColor = vec4(c * a, a * 0.12); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}

/** Bakes all furniture of a world into a few culled chunks. */
export function furnish(id: BiomeId, look: BiomeLook, quality: Quality, rng: Rng, u: WorldUniforms, zones: readonly Zone[], parent: THREE.Group, trash: { dispose(): void }[]): void {
  const k = new Kit(), f = FURNITURE[id], shadow = quality.shadow > 0;
  k.bins.clear();
  const put = (bin: string, p: Prop, x: number, y: number, z: number, ry: number, s: number): void => { k.into(bin); k.phase = rng.next(); k.at(x, y, z, ry, s, () => p(k, rng)); k.phase = 0; };
  // The rim: a landmark, then two or three fillers, all the way round, turned towards the arena.
  const slots = quality.id === 'low' ? 28 : 40, shift = rng.range(0, TAU), first = rng.int(f.big.length); let fill = 0;
  const onRim = (p: Prop, a: number, r: number, s: number): void => { const n = Math.floor((((a % TAU) + TAU) % TAU) / TAU * SECTORS); put('r' + n, p, Math.cos(a) * r, rimTop(r, a) - 0.08, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)) + rng.range(-0.25, 0.25), s); };
  for (let i = 0; i < slots; i++) {
    const a = shift + ((i + rng.range(-0.14, 0.14)) / slots) * TAU, step = TAU / slots;
    if (i % 4 === 3) onRim(f.lamp, a, R + 3.1, 1.1); else onRim(f.big[(first + i) % f.big.length]!, a, R + rng.range(4.6, 5.3), rng.range(1.05, 1.28));
    for (let j = 0; j < 3; j++) onRim(f.rim[fill++ % f.rim.length]!, a + step * (0.33 + j * 0.19 + rng.range(-0.04, 0.04)), R + (j === 1 ? rng.range(6, 7.4) : rng.range(3.2, 5.2)), rng.range(0.72, 1.02));
  }
  // Scenes and lamps cast shadows (2 x 2 bins); the hundreds of ankle-high plants and pebbles do not (3 x 3 bins).
  // Little scenes and lamps on the floor, well apart from each other and from the zones.
  const spots: [number, number, number][] = zones.map((z) => [z.x, z.y, z.r + 2.2]);
  const spot = (gap: number, max: number, tries: number): [number, number] | null => { for (let t = 0; t < tries; t++) { const a = rng.range(0, TAU), r = max * Math.sqrt(rng.next()), x = Math.cos(a) * r, y = Math.sin(a) * r; if (spots.every(([p, q, w]) => (p - x) ** 2 + (q - y) ** 2 > (w + gap) ** 2)) return [x, y]; } return null; };
  const onFloor = (p: Prop, x: number, z: number, s: number, flat = false): void => { const w = flat ? GRID : 2, c = (v: number): number => Math.max(0, Math.min(w - 1, Math.floor(((v + R) / (2 * R)) * w))); put((flat ? 'g' : 'f') + (c(x) * w + c(z)), p, x, 0, z, rng.range(0, TAU), s); };
  const off = rng.int(f.sets.length);
  for (let i = 0; i < 17; i++) { const q = spot(3, R - 6, 30); if (!q) continue; spots.push([q[0], q[1], 7.5]); onFloor(f.sets[(off + i) % f.sets.length]!, q[0], q[1], rng.range(0.92, 1.1)); }
  for (let i = 0; i < (look.lamps > 0.5 ? 18 : 9); i++) { const q = spot(1, R - 4, 24); if (!q) continue; spots.push([q[0], q[1], 6]); onFloor(f.floorLamp, q[0], q[1], 1); }
  for (const s of spots) s[2] = s[2] > 7 ? 2.7 : s[2] === 6 ? 0.6 : s[2] - 2;
  for (const [p, n] of f.floor) for (let i = 0; i < Math.round(n * quality.props * 1.45); i++) { const q = spot(0.3, R - 1.2, 6); if (q) onFloor(p, q[0], q[1], rng.range(0.8, 1.25), true); }
  // Big friendly shapes on the table, so the outside is never empty.
  const start = rng.range(0, TAU);
  f.far.forEach(([p, s], i) => { const a = start + ((i + rng.range(-0.2, 0.2)) / f.far.length) * TAU, r = R + rng.range(24, 34), x = Math.cos(a) * r, z = Math.sin(a) * r, n = Math.floor((((a % TAU) + TAU) % TAU) / TAU * 3); put('o' + n, p, x, TABLE_Y, z, rng.range(0, TAU), s * 1.15); k.pools.push({ x: x - look.sunDir[0] * 3, y: TABLE_Y + 0.12, z: z - look.sunDir[2] * 3, r: 12 * s, color: 0 }); });

  const mat = propMaterial(u), low = propMaterial(u, { trample: true }); trash.push(mat, low);
  for (const [name, bin] of k.bins) {
    if (!bin.v) continue;
    const g = k.bake(name), kind = name[0], mesh = new THREE.Mesh(g, kind === 'f' || kind === 'g' ? low : mat);
    mesh.castShadow = shadow && kind !== 'o' && kind !== 'g'; mesh.receiveShadow = kind !== 'o'; mesh.matrixAutoUpdate = false; parent.add(mesh); trash.push(g);
  }
  // Pools on the rim float just above its bumps.
  for (const p of k.pools) if (p.y > 0.3) p.y += 0.22;
  const pools = poolMesh(k.pools, u); parent.add(pools); trash.push(pools.geometry, pools.material);
}
