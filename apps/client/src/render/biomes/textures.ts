import * as THREE from 'three';
import { SpatialHash } from './hash.ts';

const N = 256;
let noise: THREE.DataTexture | null = null, cells: THREE.DataTexture | null = null;
const finish = (d: Uint8Array, n = N): THREE.DataTexture => {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
};
/** Tileable noise shared by all worlds: R and G soft hills (8 per tile), B medium (24), A fine grain (96). One fetch replaces dozens of hashes on a phone. */
export function noiseTexture(): THREE.DataTexture {
  if (noise) return noise;
  const d = new Uint8Array(N * N * 4), h = new SpatialHash(11);
  const layer = (x: number, y: number, p: number, s: number): number => { const u = (x / N) * p, v = (y / N) * p, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (k: number, l: number): number => h.at(k % p, l % p, s); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    d[k] = 255 * (layer(x, y, 8, 1) * 0.6 + layer(x, y, 16, 2) * 0.28 + layer(x, y, 32, 3) * 0.12); d[k + 1] = 255 * (layer(x, y, 8, 4) * 0.6 + layer(x, y, 16, 5) * 0.28 + layer(x, y, 32, 6) * 0.12);
    d[k + 2] = 255 * (layer(x, y, 24, 7) * 0.65 + layer(x, y, 48, 8) * 0.35); d[k + 3] = 255 * (layer(x, y, 96, 9) * 0.6 + layer(x, y, 128, 10) * 0.4);
  }
  return (noise = finish(d));
}
/** Tileable cell map, 16 cells per tile: R distance to the nearest seam, G a number per cell, BA the way to the cell's middle. Paving, cobbles, cracks and cushions all come from it. */
export function cellTexture(): THREE.DataTexture {
  if (cells) return cells;
  const W = 512, G = 16, d = new Uint8Array(W * W * 4), h = new SpatialHash(29), P = G + 6, X = new Float32Array(P * P), Y = new Float32Array(P * P), I = new Float32Array(P * P);
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const a = (i - 3 + G) % G, b = (j - 3 + G) % G, k = j * P + i; X[k] = i - 2.5 + (h.at(a, b, 1) - 0.5) * 0.7; Y[k] = j - 2.5 + (h.at(a, b, 2) - 0.5) * 0.7; I[k] = h.at(a, b, 3); }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = ((x + 0.5) / W) * G, v = ((y + 0.5) / W) * G, c = (Math.floor(v) + 3) * P + Math.floor(u) + 3; let best = 9, m = 0;
    for (let b = -P; b <= P; b += P) for (let a = -1; a <= 1; a++) { const k = c + b + a, p = X[k]! - u, q = Y[k]! - v, e = p * p + q * q; if (e < best) { best = e; m = k; } }
    const bx = X[m]!, by = Y[m]!; let edge = 9;
    for (let b = -2 * P; b <= 2 * P; b += P) for (let a = -2; a <= 2; a++) { const k = c + b + a; if (k === m) continue; const ex = X[k]! - bx, ey = Y[k]! - by, e = (((bx + X[k]!) / 2 - u) * ex + ((by + Y[k]!) / 2 - v) * ey) / Math.sqrt(ex * ex + ey * ey); if (e < edge) edge = e; }
    const k = (y * W + x) * 4; d[k] = Math.min(255, 510 * Math.max(0, edge)); d[k + 1] = 255 * I[m]!; d[k + 2] = Math.max(0, Math.min(255, 127.5 + (u - bx) * 127)); d[k + 3] = Math.max(0, Math.min(255, 127.5 + (v - by) * 127));
  }
  return (cells = finish(d, W));
}
