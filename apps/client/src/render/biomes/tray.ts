import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import type { BiomeLook } from './looks.ts';
import type { WorldUniforms } from './mats.ts';

const R = ARENA.radius;
/** Height of the table, sea or mist around the tray. */
export const TABLE_Y = -13;

/** lip: the raised edge snakes slide along. side: the cliff below. `ar` runs along the rim in world units, y is height. */
const LIP: Record<BiomeId, string> = {
  clover: 'float n = ar / 3.4, id = floor(n), e = min(fract(n), 1.0 - fract(n)); vec3 lip = mix(cRim, vec3(0.8, 0.72, 0.57), step(0.5, fract(id * 0.5)) * 0.8); lip *= 0.92 + 0.12 * nz(vec2(ar * 0.35, r * 4.0), 9.0).a; lip *= 1.0 - 0.4 * line(e, 0.012); vec3 side = cCliff * (0.86 + 0.2 * nz(vec2(ar * 0.12, y * 2.2), 9.0).b) * (1.0 - 0.35 * line(abs(fract(y / 2.6) - 0.5), 0.03));',
  dunes: 'float row = 0.0, n = ar / 4.2, id = floor(n), e = min(fract(n), 1.0 - fract(n)); vec3 lip = cRim * (1.02 + 0.16 * h1(id)); lip *= 1.0 - 0.38 * line(e, 0.01); lip *= 0.93 + 0.12 * nz(vec2(ar, r * 2.0), 11.0).b; float st = y * 0.8 + nz(vec2(ar, y), 40.0).r * 2.4; vec3 side = cCliff * (0.82 + 0.34 * smoothstep(0.3, 0.7, abs(fract(st * 0.5) - 0.5) * 2.0));',
  floe: 'float n = ar / 5.0 + (nz(vec2(ar, r), 30.0).r - 0.5), id = floor(n), e = min(fract(n), 1.0 - fract(n)); vec3 lip = mix(cRim, vec3(0.86, 0.94, 0.98), 0.45 + 0.35 * h1(id)); lip *= 1.0 - 0.22 * line(e, 0.012); vec3 side = mix(cCliff, vec3(0.72, 0.88, 0.95), smoothstep(-9.0, 0.0, y) * 0.6) * (0.86 + 0.22 * nz(vec2(ar, y * 0.25), 20.0).b);',
  hollow: 'float n = nz(vec2(ar * 0.35, r * 2.0), 14.0).b; vec3 lip = mix(cRim, cRim * 0.62, smoothstep(0.42, 0.6, n)); lip = mix(lip, cTop * 1.05, smoothstep(0.52, 0.66, nz(vec2(ar, r), 33.0).r)); vec3 side = cCliff * (0.72 + 0.5 * smoothstep(0.35, 0.65, nz(vec2(ar, y * 0.16), 16.0).b));',
  tidepool: 'float n = nz(vec2(ar, r), 21.0).b; vec3 lip = mix(cRim, vec3(0.93, 0.8, 0.7), smoothstep(0.45, 0.62, n)); lip *= 0.93 + 0.14 * nz(vec2(ar, r), 6.0).a; vec3 side = cCliff * (0.84 + 0.3 * nz(vec2(ar, y), 17.0).b); side = mix(side, vec3(0.35, 0.55, 0.5), smoothstep(-9.0, -11.5, y));',
  ember: 'vec4 k = cl(vec2(ar, r * 1.0), 2.0); float n = ar / 2.7, id = floor(n), e = min(fract(n), 1.0 - fract(n)); vec3 lip = cRim * (0.86 + 0.34 * h1(id)); lip *= 1.0 - 0.45 * line(e, 0.02); vec3 side = cCliff * (0.7 + 0.5 * h1(floor(ar / 2.2))) * (1.0 - 0.3 * line(min(fract(ar / 2.2), 1.0 - fract(ar / 2.2)), 0.05)); glow += vec3(1.0, 0.36, 0.1) * smoothstep(-6.0, -12.5, y) * 0.7;',
};
/** Height of the tray's planted top at a distance from the middle. */
export const rimTop = (r: number, a: number): number => (r < R + 5 ? 0.72 + ((r - R - 2.1) / 2.9) * 0.14 : 0.86 - ((r - R - 5) / 2.8) * 0.2) + 0.16 * Math.sin(a * 23) * Math.sin(a * 11);
export function makeTray(id: BiomeId, look: BiomeLook, u: WorldUniforms): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const prof = [[R - 0.1, -0.2], [R - 0.05, 0.42], [R + 0.18, 0.74], [R + 0.55, 0.9], [R + 1.5, 0.95], [R + 1.75, 0.86], [R + 2.1, 0.72], [R + 5, 0.86], [R + 7.8, 0.66], [R + 9.2, 0.05], [R + 9.9, -1.6], [R + 9.2, -5], [R + 7.4, -9], [R + 6.2, TABLE_Y - 0.4]].reverse().map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(prof, 144), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (r > R + 2.05) { const k = 1 + (0.022 * Math.sin(a * 7 + 1) + 0.016 * Math.sin(a * 13) + 0.008 * Math.sin(a * 29)) * Math.min(1, (r - R - 2) / 5 + (y < 0 ? 1 : 0)); p.setX(i, x * k); p.setZ(i, z * k); if (y > 0.5) p.setY(i, y + 0.16 * Math.sin(a * 23) * Math.sin(a * 11)); }
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  const lin = (h: number): { value: THREE.Color } => ({ value: new THREE.Color(h) }), own = { cRim: lin(look.rim), cCliff: lin(look.cliff), cTop: lin(id === 'ember' ? look.ground[2] : id === 'hollow' ? look.ground[0] : look.ground[0]), cTop2: lin(id === 'ember' ? look.ground[0] : look.ground[1]) };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.84, envMapIntensity: 0.3 });
  m.customProgramCacheKey = () => 'tray-' + id;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 cRim; uniform vec3 cCliff; uniform vec3 cTop; uniform vec3 cTop2; uniform vec4 uDust; uniform sampler2D uNoise; uniform sampler2D uCells; varying vec3 vW; vec3 glow;
      vec4 nz(vec2 p, float t) { return texture2D(uNoise, p / t); } vec4 cl(vec2 p, float s) { return texture2D(uCells, p / (16.0 * s)); } float h1(float n) { return fract(sin(n * 91.7) * 4375.3); }
      float line(float d, float w) { float f = min(fwidth(d), 0.2) + 1e-4; return smoothstep(w + f, w - f, d); }
      vec3 trayColor(vec3 w) {
        float r = length(w.xz), y = w.y, ar = (atan(w.z, w.x) + 3.14159265) * ${R.toFixed(1)}; glow = vec3(0.0);
        ${LIP[id]}
        vec4 a = nz(w.xz, 40.0); vec3 top = mix(cTop, cTop2, smoothstep(0.4, 0.62, a.r)) * (0.92 + 0.16 * nz(w.xz, 9.0).a);
        vec3 c = mix(lip, top, smoothstep(${(R + 1.68).toFixed(2)}, ${(R + 1.8).toFixed(2)}, r) * step(0.0, y));
        c = mix(side, c, smoothstep(-0.5 - a.g, 0.1 - a.g * 0.4, y)); c *= mix(0.55, 1.0, smoothstep(${(TABLE_Y - 1).toFixed(1)}, -3.0, y));
        c *= 1.0 - 0.3 * smoothstep(${(R + 0.2).toFixed(1)}, ${(R - 0.05).toFixed(2)}, r) ;
        c = mix(c, uDust.rgb, uDust.a * step(0.0, y) * smoothstep(0.35, 0.6, a.b) * 0.9);
        return c;
      }`).replace('#include <color_fragment>', 'diffuseColor.rgb = trayColor(vW);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
  return mesh;
}

/** What the tray stands on. p = world position, r = distance from the middle, a and b = big and medium noise. */
const TABLE: Record<BiomeId, string> = {
  // A painted plank table in the toymaker's shop.
  clover: 'float n = p.x / 13.0, id = floor(n), e = min(fract(n), 1.0 - fract(n)); c = cT * (0.88 + 0.2 * h1(id)); c *= 0.9 + 0.2 * nz(vec2(p.x * 1.2, p.y * 0.09), 17.0).b; c *= 1.0 - 0.45 * line(e, 0.012); c = mix(c, vec3(0.62, 0.43, 0.27), smoothstep(0.68, 0.72, nz(vec2(p.x, p.y * 0.4), 31.0).b) * 0.55);',
  // An endless sea of dunes.
  dunes: 'float u = p.x / 31.0 + p.y / 90.0 + (a.r - 0.5) * 2.4, f = fract(u); float lit = smoothstep(0.0, 0.6, f) * smoothstep(0.0, 0.03, 1.0 - f); c = cT * mix(0.74, 1.12, lit); c *= 1.0 + 0.04 * sin(dot(p, vec2(1.3, 0.8)) + a.g * 30.0);',
  // Dark water with drifting plates of ice.
  floe: 'vec4 k = cl(p + vec2(uTime * 0.12, a.r * 9.0), 13.0); c = cT * (0.8 + 0.35 * b.r); c += 0.06 * line(abs(nz(p + uTime * 0.5, 30.0).r - 0.5), 0.012); float ice = step(0.36, k.g) * line(-k.r, -0.2); float ed = step(0.36, k.g) * line(-k.r, -0.13); c = mix(c, cT * 1.5 + 0.06, ed * (1.0 - ice)); c = mix(c, vec3(0.74, 0.85, 0.92) * (0.88 + 0.2 * b.b) * cL, ice);',
  // Mist pooling between dark tree tops.
  hollow: 'float m = nz(p + uTime * vec2(0.6, 0.2), 80.0).r * 0.6 + nz(p - uTime * vec2(0.3, 0.5), 41.0).g * 0.4; vec4 k = cl(p, 7.0); c = cT * (0.55 + 0.6 * smoothstep(0.0, 0.8, k.r)); c = mix(c, vec3(0.36, 0.5, 0.48) * cL, smoothstep(0.36, 0.66, m) * 0.85);',
  // Shallow sea, turquoise near the reef and deeper further out.
  tidepool: 'c = mix(cT * 1.5 + vec3(0.03, 0.1, 0.09), cT * 0.78, smoothstep(68.0, 118.0, r + (a.r - 0.5) * 40.0)); vec4 k = cl(p + (b.rg - 0.5) * 7.0 + uTime * 0.5, 5.5); c += 0.10 * line(k.r, 0.05 + 0.05 * sin(uTime * 0.7 + k.g * 6.0)); float fo = r - 67.5 - (a.g - 0.5) * 7.0 - 1.1 * sin(uTime * 0.6 + a.r * 9.0); c = mix(c, vec3(0.93, 0.98, 0.95) * cL, max(line(abs(fo - 1.0), 0.45 * b.b + 0.12), line(abs(fo - 4.6 - b.r * 3.0), 0.2 * b.g + 0.03) * 0.6));',
  // Cooled crust on slow lava.
  ember: 'vec4 k = cl(p + (b.rg - 0.5) * 6.0 + vec2(uTime * 0.16, 0.0), 9.0); c = cT * (0.8 + 0.5 * k.g) * (0.85 + 0.3 * b.b); c *= 0.8 + 0.3 * smoothstep(0.0, 0.5, k.r); float hot = smoothstep(0.32, 0.6, a.g); glow = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.62, 0.2), line(k.r, 0.05)) * (line(k.r, 0.1) * 0.85 + smoothstep(0.45, 0.0, k.r) * 0.22) * (0.35 + 0.65 * hot) * (0.85 + 0.15 * sin(uTime * 0.7 + k.g * 9.0));',
};
export function makeTable(id: BiomeId, look: BiomeLook, u: WorldUniforms, radius = 230): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.25 }), light = look.hour === 'night' ? 0.5 : look.hour === 'dusk' && id !== 'ember' ? 0.85 : 1;
  const own = { cT: { value: new THREE.Color(look.table) }, cL: { value: light } };
  m.customProgramCacheKey = () => 'table-' + id;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 cT; uniform float cL; uniform float uTime; uniform vec2 uSun; uniform sampler2D uNoise; uniform sampler2D uCells; varying vec3 vW; vec3 glow;
      vec4 nz(vec2 p, float t) { return texture2D(uNoise, p / t); } vec4 cl(vec2 p, float s) { return texture2D(uCells, p / (16.0 * s)); } float h1(float n) { return fract(sin(n * 91.7) * 4375.3); }
      float line(float d, float w) { float f = min(fwidth(d), 0.3) + 1e-4; return smoothstep(w + f, w - f, d); }
      vec3 tableColor(vec2 p) { float r = length(p); vec4 a = nz(p, 150.0), b = nz(p, 60.0); vec3 c; glow = vec3(0.0); ${TABLE[id]}
        float sh = length(p + uSun * 11.0); c *= 1.0 - 0.45 * smoothstep(80.0, 66.0, sh); glow *= 1.0; return c; }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = tableColor(vW.xz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  const mesh = new THREE.Mesh(new THREE.RingGeometry(R - 2, radius, 48, 1).rotateX(-Math.PI / 2), m); mesh.position.y = TABLE_Y;
  return mesh;
}
