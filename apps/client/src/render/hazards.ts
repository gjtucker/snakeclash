import * as THREE from 'three';
import type { Hazard } from '@snake/sim';
import type { Viewable } from './view.ts';

/** Draws every boss danger zone in one instanced call: striped while it warns, solid once it is live. */
export class HazardRenderer {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh; private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute;
  private readonly mat: THREE.ShaderMaterial; private readonly m = new THREE.Matrix4();
  readonly weak: THREE.InstancedMesh;
  constructor() {
    const N = 96, g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    g.setAttribute('hA', this.a); g.setAttribute('hB', this.b);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { uT: { value: 0 }, uWarn: { value: new THREE.Color(0xffd23d) }, uHot: { value: new THREE.Color(0xff4a2e) } },
      vertexShader: 'attribute vec4 hA; attribute vec4 hB; varying vec2 p; flat varying vec4 vA; flat varying vec4 vB; void main(){ p = position.xz; vA = hA; vB = hB; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; flat varying vec4 vA; flat varying vec4 vB; uniform float uT; uniform vec3 uWarn; uniform vec3 uHot;
        // vA: kind, warn progress 0..1, live 0/1, size x; vB: size y / ring inner, gap angle, gap half width, gap count
        void main() {
          float edge = 0.0, a = 0.0, prog = 0.0; vec2 q = p * vec2(vA.w, vB.x);
          if (vA.x < 0.5) { float d = length(p); if (d > 1.0) discard; edge = smoothstep(1.0 - 0.35 / vA.w, 1.0 - 0.18 / vA.w, d); prog = step(d, vA.y); }
          else if (vA.x < 1.5) { edge = smoothstep(vB.x - 0.32, vB.x - 0.16, abs(q.y)); prog = step((p.x + 1.0) * 0.5, vA.y); }
          else {
            float r = length(p) * vA.w, w = vB.x, R = vA.w - w; float off = abs(r - R); if (off > w) discard; edge = smoothstep(w - 0.3, w - 0.12, off); prog = 1.0;
            float g = atan(p.y, p.x); for (float k = 0.0; k < vB.w; k++) { float x = g - vB.y - 6.2831853 * k / vB.w; x = abs(mod(x + 3.14159265, 6.2831853) - 3.14159265); if (x < vB.z) discard; }
          }
          float stripe = smoothstep(0.45, 0.55, abs(fract((q.x + q.y) * 0.45 - uT * 0.9) - 0.5) * 2.0);
          vec3 c; if (vA.z > 0.5) { c = mix(uHot, vec3(1.0, 0.86, 0.5), edge * 0.9); a = 0.86; } else { c = mix(uWarn, uHot, prog * 0.65 + 0.2); a = 0.16 + 0.2 * stripe + 0.22 * prog + 0.55 * edge; }
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, N); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.group.add(this.mesh);
    this.weak = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffa21f, emissiveIntensity: 1.5, roughness: 0.2 }), 4); this.weak.frustumCulled = false; this.group.add(this.weak);
  }
  update(r: Viewable, time: number, _dt: number, alpha: number): void {
    this.mat.uniforms.uT!.value = time;
    let n = 0;
    for (const h of r.hazards.items) if (h.alive) this.put(h, n++, alpha);
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; this.b.needsUpdate = true; }
    const b = r.boss; let k = 0;
    if (b && b.snake.alive && !b.snake.hidden && r.phase === 'boss') {
      const p = { x: 0, y: 0 };
      for (const w of b.weak) if (w.open) { b.snake.at(w.d + (1 - alpha) * b.snake.moved, p); const s = b.snake.radiusAt(w.d) * (0.62 + 0.1 * Math.sin(time * 7)); this.weak.setMatrixAt(k++, this.m.makeScale(s, s, s).setPosition(p.x, b.snake.radius * 1.55, p.y)); }
    }
    this.weak.count = k; this.weak.visible = k > 0; if (k) this.weak.instanceMatrix.needsUpdate = true;
  }
  private put(h: Hazard, i: number, alpha: number): void {
    const A = this.a.array, B = this.b.array, o = i * 4, live = h.live ? 1 : 0, t = Math.max(0, h.t - h.warn) - (1 - alpha) / 30, prog = Math.min(1, h.t / h.warn), lt = Math.max(0, t);
    let x = h.x, y = h.y, sx = h.r, sy = h.r, ang = 0, kind = 0;
    B[o] = 1; B[o + 1] = 0; B[o + 2] = 0; B[o + 3] = 0;
    if (h.kind === 'line') { ang = h.ang + h.spin * lt; x += Math.cos(ang) * h.len * 0.5; y += Math.sin(ang) * h.len * 0.5; sx = h.len / 2; sy = h.w; kind = 1; B[o] = sy; }
    else if (h.kind === 'ring') { const R = Math.max(0.1, h.r + h.grow * lt); sx = sy = R + h.w; kind = 2; B[o] = h.w; B[o + 1] = h.gapA; B[o + 2] = h.gapW; B[o + 3] = h.gapN; }
    else if (h.kind === 'shot') { if (live) { x += h.vx * lt; y += h.vy * lt; } else { const L = 9 * prog; ang = Math.atan2(h.vy, h.vx); x += Math.cos(ang) * (L / 2 + 1); y += Math.sin(ang) * (L / 2 + 1); sx = L / 2 + 0.01; sy = 0.3; kind = 1; B[o] = sy; } }
    else B[o] = sy;
    A[o] = kind; A[o + 1] = prog; A[o + 2] = live; A[o + 3] = sx;
    const c = Math.cos(ang), s = Math.sin(ang);
    this.m.set(c * sx, 0, -s * sy, x, 0, 1, 0, 0.06 + i * 0.0012, s * sx, 0, c * sy, y, 0, 0, 0, 1);
    this.mesh.setMatrixAt(i, this.m);
  }
}
