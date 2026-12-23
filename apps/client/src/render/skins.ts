import * as THREE from 'three';
import { SKINS, type SkinDef } from '@snake/content';

const byId = new Map<string, SkinDef>(SKINS.map((s) => [s.id, s]));
let resolver: ((id: string) => SkinDef | undefined) | null = null;
/** Adds a skin that is not for sale (bosses, riddle wave). */
export function registerSkin(s: SkinDef): void { byId.set(s.id, s); }
/** Lets the catalog add generated skins (VIP numbers, bosses) without this module knowing about them. */
export function setSkinResolver(f: (id: string) => SkinDef | undefined): void { resolver = f; }
export function skinById(id: string): SkinDef {
  let s = byId.get(id);
  if (!s) { s = resolver?.(id) ?? SKINS[0]!; byId.set(id, s); }
  return s;
}

/** Skin data packed for the GPU: iB..iE without the per-frame parts. */
export interface PackedSkin { def: SkinDef; b: Float32Array }
const packed = new Map<string, PackedSkin>();
const c = new THREE.Color();
export function packSkin(id: string): PackedSkin {
  let p = packed.get(id);
  if (p) return p;
  const def = skinById(id), b = new Float32Array(16), f = def.finish, q = def.palette;
  const put = (hex: number, at: number, w: number): void => { c.setHex(hex); b[at] = c.r; b[at + 1] = c.g; b[at + 2] = c.b; b[at + 3] = w; };
  put(q.a, 0, def.scale); put(q.b, 4, f.rough); put(q.c, 8, f.metal); put(q.glow, 12, f.glow);
  p = { def, b }; packed.set(id, p);
  return p;
}
