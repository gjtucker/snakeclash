import * as THREE from 'three';
import { cellTexture, noiseTexture } from './textures.ts';

export interface WorldUniforms {
  uTime: { value: number }; uEdge: { value: number }; uLamps: { value: number }; uTrack: { value: THREE.Texture | null }; uNoise: { value: THREE.Texture }; uCells: { value: THREE.Texture };
  uPlayer: { value: THREE.Vector2 }; uSun: { value: THREE.Vector2 }; uTurn: { value: THREE.Vector4 }; uWet: { value: number }; uDust: { value: THREE.Vector4 }; uMist: { value: THREE.Vector4 }; uPetal: { value: THREE.Vector4 };
}
export const makeUniforms = (): WorldUniforms => ({
  uTime: { value: 0 }, uEdge: { value: 60 }, uLamps: { value: 0 }, uTrack: { value: null }, uNoise: { value: noiseTexture() }, uCells: { value: cellTexture() },
  uPlayer: { value: new THREE.Vector2(1e4, 1e4) }, uSun: { value: new THREE.Vector2(-0.7, -0.7) }, uTurn: { value: new THREE.Vector4(1, 0, 0, 0) }, uWet: { value: 0 }, uDust: { value: new THREE.Vector4(1, 1, 1, 0) }, uMist: { value: new THREE.Vector4(1, 1, 1, 0) }, uPetal: { value: new THREE.Vector4(1, 1, 1, 0) },
});
/** Vertex colors from Kit are stored as square roots; this turns them back. */
export const KIT_COLOR = '#include <color_vertex>\n vColor.rgb *= vColor.rgb;';

export interface PropOptions { /** names the shader variant */ key?: string; rough?: number; /** plants bow under passing snakes */ trample?: boolean; /** thin leaves: lit alike from both sides */ doubleSide?: boolean; vertex?: string; vertexHead?: string; /** GLSL that may turn objectNormal */ normal?: string }
/** The one material of all static props: painted vertex colors, wind, lamp light, snow or ash on top. */
export function propMaterial(u: WorldUniforms, o: PropOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.86, envMapIntensity: 0.3, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
  m.customProgramCacheKey = () => 'prop' + (o.trample ? 1 : 0) + (o.key ?? '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aFx; uniform float uTime; uniform sampler2D uTrack; varying vec3 vFx; varying vec2 vTop;\n${o.vertexHead ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.normal ?? ''}`)
      .replace('#include <color_vertex>', KIT_COLOR)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFx = aFx.yzw; vTop = vec2(normal.y, position.y);
        ${o.vertex ?? ''}
        if (aFx.x > 0.0) { float w = aFx.x; float g = sin(uTime * 1.6 + position.x * 0.35 + position.z * 0.2 + aFx.z * 6.28) + 0.4 * sin(uTime * 3.7 + aFx.z * 40.0); transformed.xz += vec2(0.10, 0.06) * g * w;
          ${o.trample ? 'float tr = texture2D(uTrack, position.xz * 0.0078125 + 0.5).r; transformed.y *= 1.0 - 0.8 * smoothstep(0.25, 0.8, tr);' : ''} }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uLamps; uniform vec4 uDust; varying vec3 vFx; varying vec2 vTop;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, uDust.rgb, uDust.a * smoothstep(0.35, 0.8, vTop.x) * 0.9 * (1.0 - vFx.x));')
      .replace('#include <normal_fragment_begin>', o.doubleSide ? 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vFx.x * (0.12 + uLamps * (1.15 + 0.15 * sin(uTime * 2.3 + vFx.y * 50.0)));');
  };
  return m;
}
