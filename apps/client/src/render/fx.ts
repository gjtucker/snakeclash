import * as THREE from 'three';

/** Shapes drawn by the particle shader. */
export const Shape = { dot: 0, star: 1, shard: 2, puff: 3, ring: 4, leaf: 5, drop: 6, spark: 7, square: 8, heart: 9, note: 10, flake: 11 } as const;
const CAP = 2400;

export interface Burst {
  x: number; y: number; z: number; n: number; color: number; color2?: number; speed: number; up?: number; size: number; life: number; shape: number;
  gravity?: number; drag?: number; spread?: number; dirX?: number; dirZ?: number; cone?: number; grow?: number;
}
/** Particles live entirely on the GPU: the CPU writes each one once, at birth. */
export class Fx {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute; private readonly c: THREE.InstancedBufferAttribute; private readonly d: THREE.InstancedBufferAttribute;
  private next = 0; private from = CAP; private to = 0; private time = 0;
  readonly amount: number;
  private readonly mat: THREE.ShaderMaterial;
  private readonly col = new THREE.Color(); private readonly col2 = new THREE.Color();
  constructor(amount: number) {
    this.amount = amount;
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n: string): THREE.InstancedBufferAttribute => { const t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); t.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(n, t); return t; };
    this.a = mk('pA'); this.b = mk('pB'); this.c = mk('pC'); this.d = mk('pD');
    this.geo.instanceCount = CAP;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 pA; attribute vec4 pB; attribute vec4 pC; attribute vec4 pD; uniform float uT;
        varying vec2 vUv; flat varying vec4 vC; flat varying float vS; varying float vK;
        void main() {
          float t = uT - pA.w, k = t / max(pB.w, 0.001);
          vUv = position.xy; vC = pC; vS = floor(pD.w + 0.5); vK = k;
          if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = pD.x; vec3 p = pA.xyz + pB.xyz * (1.0 - exp(-drag * t)) / drag; p.y -= 0.5 * pD.y * t * t; p.y = max(p.y, 0.12);
          float size = abs(pC.w) * (1.0 + pD.z * k) * (pD.z > 0.5 ? 1.0 : 1.0 - k * k) * smoothstep(0.0, 0.06, k + 0.02);
          float r = fract(pA.w * 91.7) * 6.28 + t * (fract(pA.x * 7.3) - 0.5) * 9.0; if (vS == 4.0 || vS == 3.0) r = 0.0;
          vec2 q = vec2(cos(r) * position.x - sin(r) * position.y, sin(r) * position.x + cos(r) * position.y) * size;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          if (pC.w < 0.0) mv = viewMatrix * vec4(p + vec3(q.x, 0.0, q.y), 1.0); else mv.xy += q;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; flat varying vec4 vC; flat varying float vS; varying float vK;
        float heart(vec2 p) { p.y += 0.25; p.x = abs(p.x); return length(p - vec2(0.33, 0.35)) - 0.42 < 0.0 || (p.x + abs(p.y - 0.05) * 0.95 < 0.62 && p.y < 0.35 && p.y > -0.6 + p.x) ? 1.0 : 0.0; }
        void main() {
          vec2 p = vUv; float d = length(p), a = 0.0; vec3 c = vC.rgb;
          if (vS == 0.0) { a = (1.0 - smoothstep(0.8, 0.92, d)); c += 0.35 * (1.0 - smoothstep(0.0, 0.5, length(p - vec2(-0.3, 0.35)))); }
          else if (vS == 1.0) { float g = abs(atan(p.y, p.x)); float n = cos(floor(0.5 + g / 1.2566) * 1.2566 - g) * d; a = 1.0 - smoothstep(0.46, 0.52, n); }
          else if (vS == 2.0) { a = step(abs(p.x) * 1.9 + abs(p.y) * 0.95, 0.9); c *= p.x > 0.0 ? 1.0 : 1.25; }
          else if (vS == 3.0) { a = (1.0 - smoothstep(0.25, 1.0, d)) * 0.55 * (1.0 - vK); }
          else if (vS == 4.0) { a = (1.0 - smoothstep(0.93, 0.98, d)) * smoothstep(mix(0.45, 0.88, vK), mix(0.55, 0.94, vK), d) * (1.0 - vK); }
          else if (vS == 5.0) { a = step(length(vec2(p.x, abs(p.y) + 0.55)), 1.0); c *= abs(p.y) < 0.06 ? 0.8 : 1.0; }
          else if (vS == 6.0) { vec2 q = vec2(p.x * (1.0 + max(0.0, p.y) * 1.4), p.y); a = 1.0 - smoothstep(0.66, 0.75, length(q + vec2(0.0, 0.2))); c += 0.3 * step(length(q - vec2(-0.2, -0.1)), 0.16); }
          else if (vS == 7.0) { a = clamp(0.055 / (abs(p.x * p.y) + 0.03) - 0.25, 0.0, 1.0) * (1.0 - smoothstep(0.4, 1.0, d)); c = mix(c, vec3(1.0), 0.45); }
          else if (vS == 8.0) { a = step(max(abs(p.x), abs(p.y)), 0.62); }
          else if (vS == 9.0) { a = heart(p); }
          else if (vS == 10.0) { a = max(step(length((p - vec2(-0.3, -0.55)) * vec2(0.9, 1.2)), 0.33), step(abs(p.x - 0.0), 0.08) * step(abs(p.y - 0.1), 0.65)); a = max(a, step(abs(p.y - 0.6 + p.x * 0.5), 0.16) * step(abs(p.x - 0.25), 0.3)); }
          else { float g = atan(p.y, p.x); a = (1.0 - smoothstep(0.05, 0.1, abs(sin(g * 3.0)) * d)) * step(d, 0.95); a = max(a, step(d, 0.2)); }
          a *= 1.0 - smoothstep(0.75, 1.0, vK); if (a < 0.02) discard;
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  burst(o: Burst): void {
    const n = Math.max(1, Math.round(o.n * (o.n > 4 ? this.amount : 1)));
    this.col.setHex(o.color); this.col2.setHex(o.color2 ?? o.color);
    for (let i = 0; i < n; i++) {
      const k = this.next * 4; this.next = (this.next + 1) % CAP;
      const base = o.dirX !== undefined ? Math.atan2(o.dirZ!, o.dirX) + (Math.random() - 0.5) * (o.cone ?? 1) : Math.random() * 6.2832, sp = o.speed * (0.45 + Math.random() * 0.75), off = (o.spread ?? 0) * Math.sqrt(Math.random()), oa = Math.random() * 6.2832;
      this.a.array[k] = o.x + Math.cos(oa) * off; this.a.array[k + 1] = o.y; this.a.array[k + 2] = o.z + Math.sin(oa) * off; this.a.array[k + 3] = this.time;
      this.b.array[k] = Math.cos(base) * sp; this.b.array[k + 1] = (o.up ?? 0) * (0.5 + Math.random()); this.b.array[k + 2] = Math.sin(base) * sp; this.b.array[k + 3] = o.life * (0.7 + Math.random() * 0.6);
      const t = Math.random() < 0.5 ? this.col : this.col2;
      this.c.array[k] = t.r; this.c.array[k + 1] = t.g; this.c.array[k + 2] = t.b; this.c.array[k + 3] = o.size * (o.n > 1 ? 0.65 + Math.random() * 0.7 : 1);
      this.d.array[k] = o.drag ?? 2.5; this.d.array[k + 1] = o.gravity ?? 0; this.d.array[k + 2] = o.grow ?? 0; this.d.array[k + 3] = o.shape;
      if (k < this.from) this.from = k; if (k + 4 > this.to) this.to = k + 4;
    }
  }
  clear(): void { (this.b.array as Float32Array).fill(0); this.b.clearUpdateRanges(); this.b.needsUpdate = true; this.from = 0; this.to = CAP * 4; }
  /** Flat ring on the ground that opens outwards. */
  ring(x: number, z: number, radius: number, color: number, life = 0.5): void { this.burst({ x, y: 0.2, z, n: 1, color, speed: 0, size: -radius / 2.2, grow: 1.2, life, shape: Shape.ring }); }
  update(time: number): void {
    this.time = time; this.mat.uniforms.uT!.value = time;
    if (this.to > this.from) { for (const a of [this.a, this.b, this.c, this.d]) { a.clearUpdateRanges(); a.addUpdateRange(this.from, this.to - this.from); a.needsUpdate = true; } this.from = CAP * 4; this.to = 0; }
  }
}
