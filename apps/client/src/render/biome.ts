import * as THREE from 'three';
import { ARENA, type BiomeId } from '@snake/content';
import { Rng, type Snake, type Zone } from '@snake/sim';
import type { Quality } from './quality.ts';
import { makeFence } from './biomes/fence.ts';
import { furnish } from './biomes/furnish.ts';
import { makeGround } from './biomes/ground.ts';
import { makeAir, makeLife } from './biomes/life.ts';
import { lookFor, type BiomeLook } from './biomes/looks.ts';
import { makeUniforms } from './biomes/mats.ts';
import { Tracks } from './biomes/tracks.ts';
import { makeTable, makeTray } from './biomes/tray.ts';
import { ZoneRenderer } from './biomes/zones.ts';

export { LOOKS, lookFor, type BiomeLook } from './biomes/looks.ts';
export { merge, tint } from './biomes/kit.ts';

export interface BiomeScene {
  group: THREE.Group; look: BiomeLook;
  /** px, py: the player. cx, cy, range: what the camera sees (weather follows it). snakes leave tracks and part the grass. */
  update(time: number, dt: number, edge: number, zones: readonly Zone[], px: number, py: number, snakes?: readonly Snake[], cx?: number, cy?: number, range?: number): void;
  dispose(): void;
}
const NONE: readonly Snake[] = [];
/** Seconds a track stays: long in snow and sand, short in springy lawn. */
const HEAL: Record<BiomeId, number> = { clover: 5, dunes: 9, floe: 12, hollow: 6, tidepool: 8, ember: 4 };

/** Builds one arena world. The same biome, visit and seed always give the same place; `zones` keeps props off the zones. */
export function buildBiome(id: BiomeId, visit: number, quality: Quality, seed: number, zones: readonly Zone[] = []): BiomeScene {
  const look = lookFor(id, visit, seed), group = new THREE.Group(), rng = new Rng((seed ^ 0x51ab ^ Math.imul(visit + 1, 0x9e3779b1)) >>> 0), trash: { dispose(): void }[] = [], u = makeUniforms();
  const turn = rng.range(0, Math.PI * 2), sun = Math.hypot(look.sunDir[0], look.sunDir[2]) || 1;
  u.uTurn.value.set(Math.cos(turn), Math.sin(turn), rng.range(-40, 40), rng.range(-40, 40)); u.uSun.value.set(look.sunDir[0] / sun, look.sunDir[2] / sun); u.uLamps.value = look.lamps;
  const c = new THREE.Color(), night = look.hour === 'night' ? 0.55 : 1;
  if (look.weather === 'snow') { c.setHex(0xe4edf3).multiplyScalar(night); u.uDust.value.set(c.r, c.g, c.b, id === 'floe' ? 0.35 : 0.8); }
  if (look.weather === 'ash') { c.setHex(0x9a8d8c).multiplyScalar(night); u.uDust.value.set(c.r, c.g, c.b, 0.5); }
  if (look.weather === 'mist') { c.setHex(look.fog).lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(night); u.uMist.value.set(c.r, c.g, c.b, 0.5); }
  if (look.weather === 'petals') { c.setHex(id === 'hollow' ? 0xb0703c : id === 'dunes' ? 0xdf9a80 : 0xeebdb4); u.uPetal.value.set(c.r, c.g, c.b, 0.6); }
  if (look.weather === 'drizzle') u.uWet.value = 1;

  for (const m of [makeGround(id, look, u), makeTray(id, look, u), makeTable(id, look, u)]) { group.add(m); trash.push(m.geometry, m.material); }
  furnish(id, look, quality, rng, u, zones, group, trash);
  makeLife(id, quality, rng, u, zones, group, trash);
  const air = makeAir(id, look, quality, rng, u); group.add(air.mesh); trash.push(air.mesh.geometry, air.mesh.material);
  const fence = makeFence(id, u); group.add(fence); trash.push(fence.geometry, fence.material);
  const zoneArt = new ZoneRenderer(group, look, u, quality), tracks = new Tracks(HEAL[id]); u.uTrack.value = tracks.tex; trash.push(zoneArt, tracks);
  return {
    group, look,
    update(time, dt, edge, list, px, py, snakes = NONE, cx = px, cy = py, range = 40) {
      u.uTime.value = time; u.uEdge.value = edge; u.uPlayer.value.set(px, py); air.center.set(cx, cy - 3);
      tracks.update(dt, snakes); zoneArt.update(list, cx, cy, range); fence.visible = edge < ARENA.radius - 0.2;
    },
    dispose() { for (const d of trash) d.dispose(); },
  };
}
