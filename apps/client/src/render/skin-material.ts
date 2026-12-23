import * as THREE from 'three';
import { BODY_VERTEX_HEAD, ROW_DATA, SKIN_ATTRS, SKIN_FRAGMENT_HEAD } from './skin-shader.ts';

export interface SkinUniforms { uSpine: { value: THREE.Texture }; uData: { value: THREE.Texture }; uTime: { value: number } }

/** Lacquered body material: vertices are bent along the spine texture, colors come from the pattern library. */
export function makeBodyMaterial(u: SkinUniforms): { main: THREE.Material; depth: THREE.Material } {
  const main = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0, envMapIntensity: 0.9 });
  main.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_ATTRS}\n${BODY_VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', 'PASS_SKIN\nbendBody(position.x, position.y, iA.x, iA.y); vPat = vec2(position.x * iA.z, position.y / 3.14159265);\nvec3 objectNormal = bodyNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = bodyPos;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKIN_FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = skinColor(vPat); finishSkin(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += skinEmit; finishLight(totalEmissiveRadiance, diffuseColor.rgb, clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0));');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${ROW_DATA}\n${BODY_VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', 'loadRow(); bendBody(position.x, position.y, iA.x, iA.y); vec3 transformed = bodyPos;');
  };
  return { main, depth };
}

const HEAD_VERTEX = /* glsl */ `
attribute vec2 aKind; attribute vec3 aEye;
#define aPart aKind.x
#define aJaw aKind.y
 attribute vec2 aPat;
uniform float uTime;
flat varying float vPart; varying vec3 vEye; flat varying vec4 vG; flat varying vec4 vH;
vec3 headBend(vec3 p, bool dir) {
  // the jaw hinge sits at the back of the mouth; upper part (aJaw < 0) lifts, lower part drops
  float a = iG.w * (aJaw > 0.0 ? -0.62 : aJaw < 0.0 ? 0.4 : 0.0);
  float c = cos(a), s = sin(a); vec3 q = dir ? p : p - vec3(-0.35, -0.12, 0.0);
  q = vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z);
  return dir ? q : q + vec3(-0.35, -0.12, 0.0);
}
// Soft pieces (aJaw -2) nod a little, wheels (aJaw -3) turn around the axle kept in aEye.
vec3 headLive(vec3 p, bool dir) {
  if (aJaw < -2.5) { float a = uTime * aEye.y, c = cos(a), s = sin(a); vec2 o = dir ? vec2(0.0) : aEye.xz, q = p.xz - o; p.xz = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + o; }
  else if (aJaw < -1.5 && !dir) { float k = max(0.0, length(p - vec3(-0.1, 0.5, 0.0)) - 0.55), w = uTime * 2.3 + iF.w * 20.0; p.y += sin(w + p.x * 1.4) * 0.07 * k; p.z += sin(w * 0.8 + p.x) * 0.06 * k; }
  return p;
}
`;
const HEAD_FRAGMENT = /* glsl */ `
flat varying float vPart; varying vec3 vEye; flat varying vec4 vG; flat varying vec4 vH;
uniform vec3 uEyeTint;
void headColor(inout vec3 col) {
  int part = int(vPart + 0.5);
  if (part == 0) { col = skinColor(vPat); }
  else { skinEmit = vec3(0.0); skinRough = 0.35; skinMetal = 0.0; col = vB.rgb; }
  if (part == 1) {
    skinFinish = 0.0;
    vec3 e = normalize(vEye);
    // eye space: x forward, y up, z outward
    vec3 look = normalize(vec3(0.62, 0.62 + vG.y * 0.35, 0.22 + vG.x * 0.5));
    float d = dot(e, look), w = fwidth(d) + 1e-4;
    col = vec3(1.0, 0.985, 0.94);
    float iris = smoothstep(0.70 - w, 0.70 + w, d);
    // A dark pupil in a slim tinted iris, with one big and one small catch light.
    float pupil = smoothstep(0.775 - w, 0.775 + w, d);
    col = mix(col, mix(vec3(0.2, 0.1, 0.05), vE.rgb * 0.45, 0.35), iris); col = mix(col, vec3(0.022, 0.014, 0.012), pupil);
    float hd = dot(e, normalize(look + vec3(0.02, 0.4, -0.3))), h2 = dot(e, normalize(look + vec3(0.12, -0.36, 0.14)));
    float shine = smoothstep(0.98 - w, 0.98 + w, hd) + 0.55 * smoothstep(0.991 - w, 0.991 + w, h2);
    col = mix(col, vec3(1.0), min(shine, 1.0)); skinEmit += vec3(0.5) * shine;
    float brow = vH.x * (e.x * 0.75 - 0.1);
    float lid = mix(1.25, -0.9, vG.z) - brow * 0.55, ly = e.y * 0.82 - e.x * 0.25;
    float shut = smoothstep(lid - 0.02, lid + 0.02, ly + max(0.0, brow) * 0.2);
    float low = (1.0 - smoothstep(-0.02, 0.02, ly + 1.12 - vH.z * 0.55));
    col = mix(col, vB.rgb * 0.86, max(shut, low));
    skinRough = mix(0.14, 0.35, max(shut, low));
  } else if (part == 2) { col = vD.rgb; skinRough = vC.w; skinMetal = vD.w; }
  else if (part == 3) { col = vC.rgb; skinRough = vC.w; skinMetal = vD.w; }
  else if (part == 4) { col = vec3(0.36, 0.06, 0.09); skinRough = 0.6; }
  else if (part == 5) { col = vec3(0.93, 0.27, 0.33); skinRough = 0.4; }
  else if (part == 6) { col = vE.rgb; skinEmit = vE.rgb * (0.7 + 0.3 * sin(uTime * 3.0 + vF.w * 20.0)) * max(vE.w, 0.35); }
  else if (part == 7) { col = vec3(0.12, 0.08, 0.06); skinRough = 0.5; }
  else if (part == 8) { col = mix(vB.rgb, vec3(1.0, 0.95, 0.84), 0.5); }
  else if (part == 9) { col = vec3(1.0, 0.95, 0.83); skinRough = 0.4; }
  else if (part == 10) { col = vB.rgb; skinRough = vC.w; skinMetal = vD.w; }
}
`;
/** Heads: one InstancedMesh per silhouette. `aPart` picks the material of each piece, eyes are painted by the shader. */
export function makeHeadMaterial(u: SkinUniforms): { main: THREE.Material; depth: THREE.Material } {
  const main = new THREE.MeshStandardMaterial({ roughness: 0.25, envMapIntensity: 0.9 });
  const bend = 'vec3 hp = headLive(position, false); if (aPart > 4.5 && aPart < 5.5) { hp.x = 0.5 + (hp.x - 0.5) * iH.y; hp.z *= iH.y > 0.01 ? 1.0 : 0.0; hp.y += sin(uTime * 22.0 + hp.x * 3.0) * 0.12 * (hp.x - 0.5) * iH.y; } vec3 transformed = headBend(hp, false);';
  main.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_ATTRS}\n${HEAD_VERTEX}`)
      .replace('#include <beginnormal_vertex>', 'PASS_SKIN\nvPart = aPart; vEye = aEye; vG = iG; vH = iH; vPat = aPat;\nvec3 objectNormal = headBend(headLive(normal, true), true);')
      .replace('#include <begin_vertex>', bend);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKIN_FRAGMENT_HEAD}\n${HEAD_FRAGMENT}`)
      .replace('#include <color_fragment>', 'headColor(diffuseColor.rgb); finishSkin(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += skinEmit; finishLight(totalEmissiveRadiance, diffuseColor.rgb, clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0));');
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ROW_DATA}\n${HEAD_VERTEX}`).replace('#include <begin_vertex>', 'loadRow(); ' + bend);
  };
  return { main, depth };
}
