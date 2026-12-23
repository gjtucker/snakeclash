import * as THREE from 'three';
/** A tiny photo studio: warm dome, two long softboxes and a cool window. Gives lacquer something to reflect. */
export function makeEnvironment(r: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 p; void main(){ float h = normalize(p).y; vec3 c = mix(vec3(0.42,0.30,0.20), vec3(0.62,0.66,0.72), smoothstep(-0.3,0.5,h)); gl_FragColor = vec4(c * 0.85, 1.0); }',
  }));
  s.add(dome);
  const box = (w: number, h: number, x: number, y: number, z: number, c: number, k: number): void => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    b.position.set(x, y, z); b.lookAt(0, 0, 0); s.add(b);
  };
  box(14, 3.2, -7, 11, -5, 0xfff0d8, 9);
  box(9, 2, 8, 10, 3, 0xe8f1ff, 5);
  box(5, 5, 0, 6, 14, 0xffd9b0, 1.6);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.02).texture;
  g.dispose();
  return t;
}
