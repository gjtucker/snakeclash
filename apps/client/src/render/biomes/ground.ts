import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import type { BiomeLook } from './looks.ts';
import type { WorldUniforms } from './mats.ts';

const HEAD = /* glsl */ `
uniform vec3 g0; uniform vec3 g1; uniform vec3 g2; uniform vec3 g3; uniform vec3 g4; uniform vec3 g5; uniform float uEdge; uniform float uTime; uniform float uLamps; uniform float uWet;
uniform sampler2D uNoise; uniform sampler2D uCells; uniform sampler2D uTrack; uniform vec2 uSun; uniform vec4 uTurn; uniform vec4 uDust; uniform vec4 uMist; uniform vec4 uPetal;
varying vec3 vW; float gRough; vec3 gGlow; float gPrint;
vec4 nz(vec2 p, float tile) { return texture2D(uNoise, p / tile); }
vec4 cl(vec2 p, float size) { return texture2D(uCells, p / (16.0 * size)); }
float line(float d, float w) { float f = fwidth(d) + 1e-4; return smoothstep(w + f, w - f, d); }
/** sunlit side of soft hills: positive where the ground faces the sun */
float slope(vec2 p, float tile, float e) { return nz(p - uSun * e, tile).r - nz(p, tile).r; }
`;
/** One painter per biome. p = world floor position, q = the same turned for this round's layout, a and b = big and medium noise. */
const PAINT: Record<BiomeId, string> = {
  // Mown felt lawn with clover beds and a court of stepping stones.
  clover: `
    float s = q.x / 7.0 + (a.g - 0.5) * 0.35, band = smoothstep(-0.03, 0.03, abs(fract(s) - 0.5) - 0.25);
    vec3 c = mix(g0, g1, band);
    c *= 0.93 + 0.14 * nz(vec2(q.x, q.y * 0.3 + band * 3.0), 11.0).a;
    float bv = a.r * 0.6 + b.g * 0.25 + b.b * 0.15; vec4 k = cl(p, 0.78); vec2 o = k.ba * 2.0 - 1.0; float an = atan(o.y, o.x) + k.g * 9.0, lo = length(o);
    c = mix(c, g2, smoothstep(0.5, 0.58, bv) * 0.6);
    float leaf = line(lo, 0.2 + 0.13 * abs(cos(an * 1.5))) * step(0.5, bv + (k.g - 0.5) * 0.1);  // three-leaf prints
    c = mix(c, mix(g2 * 0.86, g1, 0.25 + 0.5 * k.g) * (0.9 + 0.5 * lo + 0.35 * dot(o, uSun)), leaf * 0.85);
    k = cl(p + 9.0, 1.45); vec2 m = p - (k.ba * 2.0 - 1.0) * 1.45; vec4 w = nz(m, 64.0); vec2 mq = turn(m); float r = length(m);
    float ring = abs(r - 27.0 - (w.r - 0.5) * 9.0), arm = min(abs(mq.x + (w.g - 0.5) * 8.0), abs(mq.y + (w.r - 0.5) * 8.0)) + step(r, 9.0) * 9.0, plaza = step(r, 5.2) * step(3.0, r);
    float way = max(step(min(ring, arm), 1.25), plaza);
    float stone = way * line(-k.r, -0.17);
    c *= 1.0 - 0.13 * way * (1.0 - stone);
    c = mix(c, mix(g5, g4, k.g) * (0.98 + 0.13 * dot(k.ba * 2.0 - 1.0, uSun) + 0.06 * (nz(p, 5.0).a - 0.5)), stone * 0.88);
    gPrint = 0.35 * (1.0 - stone);`,
  // Wind-combed sand: long crests with a lit and a shaded side, fine ripples between them.
  dunes: `
    float u = q.x / 9.5 + (a.r - 0.5) * 1.5 + (b.g - 0.5) * 0.3, f = fract(u), w = fwidth(u);
    float soft = 0.3 + 0.7 * smoothstep(0.38, 0.6, a.g), lee = smoothstep(0.0, w * 1.5 + 0.004, f) * smoothstep(0.42, 0.0, f);   // shade just behind each crest
    vec3 c = mix(g0, g1, smoothstep(0.45, 1.0, f) * soft); c = mix(c, g2, lee * 0.95 * soft); c = mix(c, g3, smoothstep(0.93, 0.985, f) * soft * 0.45);
    float rp = sin(q.x * 3.6 + a.r * 30.0 + b.g * 14.0 + sin(q.y * 0.7 + b.r * 12.0) * 0.8), patchy = smoothstep(0.12, 0.5, f) * smoothstep(0.98, 0.85, f) * smoothstep(0.3, 0.52, b.r * 0.6 + a.g * 0.4);
    c *= 1.0 + 0.085 * rp * patchy; c *= 0.96 + 0.08 * nz(p, 9.0).a;
    float gr = nz(p, 13.0).a; c = mix(c, g3, smoothstep(0.8, 0.86, gr) * 0.35);
    gPrint = 1.0;`,
  // Packed snow in big plates; thin seams show the blue ice below.
  floe: `
    float s1 = slope(p, 46.0, 1.6), s2 = nz(q * vec2(1.0, 0.28) - uSun * 0.5, 24.0).b - nz(q * vec2(1.0, 0.28), 24.0).b;
    vec3 c = mix(g0, g1, clamp(0.55 + s1 * 5.0 + s2 * 1.1, 0.0, 1.0)); c = mix(c, g2, clamp(-s1 * 4.0 - s2 * 0.6 - 0.12, 0.0, 0.75));
    vec4 k = cl(p + (b.rg - 0.5) * 5.0, 12.0); float open = smoothstep(0.42, 0.56, a.g);
    float seam = line(k.r, 0.034 + 0.016 * open) * (0.3 + 0.7 * open);
    c = mix(c, g5, smoothstep(0.1, 0.0, k.r) * 0.35 * open); c = mix(c, g4, seam); c = mix(c, g3, line(abs(k.r - 0.05 * open - 0.045), 0.009) * 0.5 * open); gRough = mix(gRough, 0.3, seam);
    float gl = nz(p, 10.0).a; gGlow += vec3(0.7, 0.85, 1.0) * smoothstep(0.83, 0.88, gl) * (0.5 + 0.5 * sin(uTime * 1.6 + gl * 400.0 + p.x)) * 0.22;
    gPrint = 1.1;`,
  // Cushions of moss on dark clay, with faint glowing threads running through the soil.
  hollow: `
    float mv = a.r * 0.55 + b.g * 0.3 + b.b * 0.15; vec4 k = cl(p + (b.rb - 0.5) * 1.6, 1.25), k2 = cl(p + 5.0, 0.6);
    float moss = smoothstep(0.445, 0.475, mv + (k.r - 0.25) * 0.06), deep = smoothstep(0.47, 0.6, mv); vec2 o = k.ba * 2.0 - 1.0; float dome = 1.0 - smoothstep(0.1, 0.72, length(o));
    vec3 soil = mix(g2, g4, 0.25 + b.r * 0.8) * (0.9 + 0.2 * nz(p, 8.0).a);
    soil = mix(soil, g4 * 1.35, line(length(k2.ba * 2.0 - 1.0), 0.15 + 0.14 * k2.g) * step(0.6, k2.g) * 0.45); soil *= 1.0 - 0.28 * smoothstep(0.4, 0.46, mv) ;
    vec3 green = mix(g0, g1, deep * 0.6 + (k.g - 0.5) * 0.35) * (0.8 + 0.2 * dome + 0.22 * dot(o, uSun) + 0.12 * k.r) * (0.9 + 0.2 * nz(p, 4.0).b);
    vec3 c = mix(soil, green, moss); 
    float v = abs(nz(p + 31.0, 52.0).g - 0.5), th = smoothstep(0.013, 0.002, v) * smoothstep(0.5, 0.62, a.r);
    gGlow += g5 * th * (0.22 + 0.14 * sin(uTime * 0.9 + a.g * 30.0 + p.x * 0.4)) * (0.5 + 0.7 * uLamps); 
    gPrint = 0.55;`,
  // Sand steps left by the falling tide; the lowest step is wet and wears a line of foam.
  tidepool: `
    float h = a.r * 0.62 + a.g * 0.26 + b.r * 0.12, hv = h * 13.0, lv = floor(hv), f = fract(hv), w = fwidth(hv);
    float t = clamp((lv - 3.0) / 5.0, 0.0, 1.0);
    vec3 c = mix(mix(g2, g0, 0.4), g1, t);
    c *= 1.0 - 0.13 * smoothstep(0.7, 1.0, f); c = mix(c, g5, line(abs(f - 0.05), 0.035) * 0.28);
    float rp = sin(dot(q, vec2(2.6, 1.2)) + b.g * 30.0 + a.r * 30.0); c *= 1.0 + 0.028 * rp * smoothstep(0.35, 0.7, b.b);
    float wet = smoothstep(6.5, 5.7, hv + 0.12 * sin(uTime * 0.7 + p.x * 0.3)); c = mix(c, mix(g2 * 0.95, g4, 0.62), wet * 0.72); gRough = mix(gRough, 0.32, wet);
    float lace = line(abs(hv - 6.2 + 0.12 * sin(uTime * 0.7 + p.x * 0.3) + (nz(p, 7.0).b - 0.5) * 0.35), 0.055 + 0.05 * nz(p, 5.0).b); c = mix(c, g5, lace * 0.75);
    vec4 k = cl(p, 1.1); c = mix(c, mix(g5, vec3(0.75, 0.5, 0.42), step(0.5, fract(k.g * 13.0))), line(length((k.ba * 2.0 - 1.0) * vec2(1.0, 1.5)), 0.085) * step(0.8, k.g) * 0.6);
    c *= 0.965 + 0.07 * nz(p, 9.0).a; gPrint = 0.9 * (1.0 - 0.5 * wet);`,
  // Terracotta slabs between rings of slate, embers breathing in some of the joints.
  ember: `
    vec4 k = cl(q, 3.3), kb = cl(p, 1.5); vec2 way = unturn(k.ba * 2.0 - 1.0), m = p - way * 3.3; float r = length(m) + (nz(m, 90.0).r - 0.5) * 7.0;
    float slate = step(min(abs(r - 19.0), min(abs(r - 37.0), abs(r - 54.0))), 2.5);   // whole slabs give way to rings of small slate
    float joint = k.r; way = mix(way, kb.ba * 2.0 - 1.0, slate); k = mix(k, kb, slate);
    vec3 c = mix(g0, g1, k.g); c = mix(c, g2 * (0.85 + 0.3 * k.g), slate);
    float seam = max(line(k.r, 0.06), line(joint, 0.066)), bevel = smoothstep(0.24, 0.07, k.r); c *= 1.0 + 0.16 * bevel * dot(normalize(way + 1e-4), uSun); c *= 0.93 + 0.14 * nz(p, 12.0).b;
    c = mix(c, g3, smoothstep(0.62, 0.7, nz(p, 30.0).b) * 0.12);
    c = mix(c, g4, seam * 0.62); float hot = smoothstep(0.53, 0.68, a.g);
    gGlow += g5 * (line(joint, 0.06) * 0.9 + smoothstep(0.24, 0.0, joint) * 0.2) * hot * (0.5 + 0.28 * sin(uTime * 0.8 + a.r * 22.0)) * (0.45 + 0.6 * uLamps);
    gPrint = 0.22;`,
};
const TAIL = /* glsl */ `
vec2 turn(vec2 p) { return vec2(uTurn.x * p.x + uTurn.y * p.y, -uTurn.y * p.x + uTurn.x * p.y) + uTurn.zw; }
vec2 unturn(vec2 p) { return vec2(uTurn.x * p.x - uTurn.y * p.y, uTurn.y * p.x + uTurn.x * p.y); }
`;
const FINISH = (R: string): string => /* glsl */ `
  // grooves left by snakes
  float t0 = texture2D(uTrack, p * 0.0078125 + 0.5).r, t1 = texture2D(uTrack, (p + uSun * 0.55) * 0.0078125 + 0.5).r;
  c *= 1.0 - 0.13 * gPrint * smoothstep(0.05, 0.7, t0) + 0.26 * gPrint * clamp(t0 - t1, -0.5, 0.5);
  // weather
  if (uDust.a > 0.0) { float d = smoothstep(0.62 - uDust.a * 0.45, 0.72 - uDust.a * 0.3, b.r * 0.6 + b.b * 0.4) * (1.0 - 0.55 * smoothstep(0.1, 0.8, t0)); c = mix(c, uDust.rgb, d * uDust.a); gGlow *= 1.0 - d * 0.6; }
  if (uPetal.a > 0.0) { vec4 k5 = cl(p + 3.0, 0.8); vec2 o = k5.ba * 2.0 - 1.0; float an = k5.g * 40.0; o = vec2(cos(an) * o.x - sin(an) * o.y, sin(an) * o.x + cos(an) * o.y); c = mix(c, uPetal.rgb * (0.9 + 0.2 * fract(k5.g * 17.0)), line(length(o * vec2(1.0, 1.9)), 0.17) * step(0.76, k5.g) * uPetal.a); }
  if (uWet > 0.0) { float pud = smoothstep(0.5, 0.62, b.g * 0.6 + a.r * 0.4); c *= 1.0 - uWet * (0.14 + 0.1 * pud); gRough = mix(gRough, 0.28, uWet * pud);
    vec4 k6 = cl(p, 1.9); float ph = fract(uTime * 0.9 + k6.g * 7.0), rr = length(k6.ba * 2.0 - 1.0); c += uWet * 0.11 * line(abs(rr - ph * 0.42), 0.022) * (1.0 - ph); }
  if (uMist.a > 0.0) { float mi = nz(p + uTime * vec2(0.7, 0.3), 88.0).r * 0.6 + nz(p - uTime * vec2(0.4, -0.5), 47.0).g * 0.4; c = mix(c, uMist.rgb, smoothstep(0.4, 0.72, mi) * uMist.a); }
  float rad = length(p), out1 = smoothstep(uEdge - 0.1, uEdge + 1.4, rad) * step(uEdge, ${R} - 0.5);
  c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(0.52, 0.5, 0.56), out1 * 0.8); gGlow *= 1.0 - out1 * 0.7;
  c *= 1.0 - 0.24 * smoothstep(uEdge - 5.0, uEdge + 0.3, rad);
`;

/** The same floor paint, shrunk for one island of the home map. `hAt` = its middle, `hPaint` = 0 bare clay .. 1 fully painted. */
export function islandMaterial(id: BiomeId, look: BiomeLook, u: WorldUniforms, own: Record<string, { value: unknown }>, path: string): THREE.MeshStandardMaterial {
  const lin = (h: number): { value: THREE.Color } => ({ value: new THREE.Color(h) }), cols = { g0: lin(look.ground[0]), g1: lin(look.ground[1]), g2: lin(look.ground[2]), g3: lin(look.speck), g4: lin(look.extra[0]), g5: lin(look.extra[1]), gCliff: lin(look.cliff) };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.25 });
  m.customProgramCacheKey = () => 'island-' + id;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, cols, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRim; varying vec3 vW; varying float vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vRim = aRim;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${TAIL}\nuniform vec2 hAt; uniform float hPaint; uniform vec3 gCliff; varying float vRim;
        vec3 paintGround(vec2 p) { vec2 q = turn(p); vec4 a = nz(p + uTurn.zw, 76.0), b = nz(p - uTurn.zw, 27.0); gPrint = 1.0;\n${PAINT[id]}\n return max(c, 0.0); }\n${path}`)
      .replace('#include <color_fragment>', `gRough = 0.95; gGlow = vec3(0.0); vec2 hp = (vW.xz - hAt) * 2.1 + hAt * 9.0; vec3 gc = paintGround(hp);
        float grey = dot(gc, vec3(0.3, 0.59, 0.11)); gc = mix(mix(vec3(grey), vec3(0.62, 0.52, 0.4) * (0.55 + grey), 0.35), gc, hPaint); gGlow *= hPaint;
        gc = paintPath(gc, vW.xz); vec4 cn = nz(vec2(atan(vW.z - hAt.y, vW.x - hAt.x) * 9.0, vW.y * 2.0), 9.0); vec3 cl0 = gCliff * (0.8 + 0.45 * smoothstep(0.3, 0.7, cn.b)) * (1.0 - 0.3 * line(abs(fract(vW.y * 0.9 + cn.r * 0.5) - 0.5), 0.05));
        float lipY = smoothstep(-0.34, -0.22, vW.y + (cn.a - 0.5) * 0.3); gc = mix(cl0, gc * (1.0 - 0.14 * smoothstep(0.88, 1.0, vRim)), lipY); gGlow *= lipY; diffuseColor.rgb *= gc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;');
  };
  return m;
}

export function makeGround(id: BiomeId, look: BiomeLook, u: WorldUniforms): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const lin = (h: number): { value: THREE.Color } => ({ value: new THREE.Color(h) }), own = { g0: lin(look.ground[0]), g1: lin(look.ground[1]), g2: lin(look.ground[2]), g3: lin(look.speck), g4: lin(look.extra[0]), g5: lin(look.extra[1]) };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.25 });
  m.customProgramCacheKey = () => 'ground-' + id;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${TAIL}\nvec3 paintGround(vec2 p) { vec2 q = turn(p); vec4 a = nz(p + uTurn.zw, 76.0), b = nz(p - uTurn.zw, 27.0); gPrint = 1.0;\n${PAINT[id]}\n${FINISH(ARENA.radius.toFixed(1))}\n return max(c, 0.0); }`)
      .replace('#include <color_fragment>', 'gRough = 0.95; gGlow = vec3(0.0); diffuseColor.rgb = paintGround(vW.xz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;');
  };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(ARENA.radius + 0.6, 96).rotateX(-Math.PI / 2), m); mesh.receiveShadow = true;
  return mesh;
}
