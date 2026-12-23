/** Triangles of every prop, heaviest first: npx tsx tools/biomes/weigh.ts [biome] */
import { BIOMES } from '@snake/content';
import { Rng } from '@snake/sim';
import { Kit } from '../../apps/client/src/render/biomes/kit.ts';
import { FURNITURE } from '../../apps/client/src/render/biomes/props.ts';

for (const b of BIOMES) {
  if (process.argv[2] && process.argv[2] !== b.id) continue;
  const f = FURNITURE[b.id], out: [string, number][] = [];
  const weigh = (name: string, p: (k: Kit, r: Rng) => void): void => { const k = new Kit(); p(k, new Rng(1)); out.push([name, (k.bake().index?.count ?? 0) / 3]); };
  f.big.forEach((p, i) => weigh('big' + i, p)); f.rim.forEach((p, i) => weigh('rim' + i, p)); f.sets.forEach((p, i) => weigh('set' + i, p));
  f.floor.forEach(([p, n], i) => weigh(`floor${i} x${n}`, p)); f.far.forEach(([p], i) => weigh('far' + i, p)); weigh('lamp', f.lamp); weigh('floorLamp', f.floorLamp);
  console.log(b.id, out.sort((x, y) => y[1] - x[1]).map(([n, t]) => `${n}:${t}`).join('  '));
}
