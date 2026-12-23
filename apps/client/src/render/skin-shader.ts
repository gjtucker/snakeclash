/**
 * One skin shader for every snake. All variety comes from per-instance data (pattern id, palette, finish),
 * so 24 snakes with 24 different skins are still one body draw call.
 */
import { PATTERN_GLSL } from './patterns.ts';

export const SPINE_N = 96;

/** Per-snake data sits in a small float texture (8 texels per snake), because WebGL allows only 16 vertex attributes. */
export const DATA_N = 8;
export const ROW_DATA = /* glsl */ `
attribute float iRow;
uniform highp sampler2D uData;
vec4 iA; // row, radius, length in radii, pattern id
vec4 iB; // color a, pattern scale
vec4 iC; // color b, roughness
vec4 iD; // color c, metalness
vec4 iE; // glow color, glow strength
vec4 iF; // hurt flash, brightness pulse, sheen, seed
vec4 iG; // look x, look y, lid 0 open..1 shut, jaw 0..1
vec4 iH; // brow -1 worried..1 fierce, tongue 0..1, smile, spare
void loadRow() {
  int r = int(iRow + 0.5);
  iA = texelFetch(uData, ivec2(0, r), 0); iB = texelFetch(uData, ivec2(1, r), 0); iC = texelFetch(uData, ivec2(2, r), 0); iD = texelFetch(uData, ivec2(3, r), 0);
  iE = texelFetch(uData, ivec2(4, r), 0); iF = texelFetch(uData, ivec2(5, r), 0); iG = texelFetch(uData, ivec2(6, r), 0); iH = texelFetch(uData, ivec2(7, r), 0);
}
`;
export const SKIN_ATTRS = /* glsl */ `
${ROW_DATA}
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; flat varying vec4 vD; flat varying vec4 vE; flat varying vec4 vF;
varying vec2 vPat;
#define PASS_SKIN loadRow(); vA = iA; vB = iB; vC = iC; vD = iD; vE = iE; vF = iF;
`;

export const BODY_VERTEX_HEAD = /* glsl */ `
uniform highp sampler2D uSpine;
vec4 spineAt(float s, float row) {
  float x = clamp(s, 0.0, ${(SPINE_N - 1).toFixed(1)}); float f = min(floor(x), ${(SPINE_N - 2).toFixed(1)});
  ivec2 p = ivec2(int(f), int(row + 0.5));
  return mix(texelFetch(uSpine, p, 0), texelFetch(uSpine, p + ivec2(1, 0), 0), x - f);
}
vec3 bodyNormal; vec3 bodyPos;
void bendBody(float t, float ang, float row, float radius) {
  float s = t * ${(SPINE_N - 1).toFixed(1)};
  vec4 c = spineAt(s, row);
  vec3 T = spineAt(s - 1.0, row).xyz - spineAt(s + 1.0, row).xyz;
  T = dot(T, T) > 1e-8 ? normalize(T) : vec3(1.0, 0.0, 0.0);
  vec3 side = normalize(cross(T, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0));
  vec3 up = cross(side, T);
  vec3 n = side * sin(ang) + up * cos(ang);
  float r = radius * c.w;
  bodyNormal = n;
  bodyPos = c.xyz + (side * sin(ang) + up * cos(ang) * 0.9) * r;
}
`;

export const SKIN_FRAGMENT_HEAD = /* glsl */ `
uniform float uTime;
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; flat varying vec4 vD; flat varying vec4 vE; flat varying vec4 vF;
varying vec2 vPat;
${PATTERN_GLSL}
vec3 skinEmit; float skinRough; float skinMetal;
vec3 skinColor(vec2 p) {
  float t = uTime + vF.w * 7.0;
  vec4 m = pattern(int(vA.w + 0.5), vec2(p.x * vB.w, p.y), t, vF.w);
  vec3 col = mix(mix(vB.rgb, vC.rgb, clamp(m.x, 0.0, 1.0)), vD.rgb, clamp(m.y, 0.0, 1.0));
  // Paler belly, darker spine seam: gives the tube a drawn, carved look.
  float belly = smoothstep(0.62, 0.9, abs(p.y));
  col = mix(col, mix(col, vec3(1.0, 0.95, 0.84), 0.55), belly);
  skinEmit = vE.rgb * vE.w * m.z;
  skinRough = clamp(vC.w + m.w * 0.35, 0.05, 1.0);
  skinMetal = vD.w;
  return col;
}
void finishSkin(inout vec3 col) {
  col *= 1.0 + vF.y;
  skinEmit += col * max(vF.y, 0.0) * 0.6;
  // Hurt: at most a soft pulse, never a strobe.
  col = mix(col, vec3(1.0, 0.42, 0.34), vF.x * 0.75); skinEmit += vec3(0.5, 0.1, 0.06) * vF.x;
}
`;
