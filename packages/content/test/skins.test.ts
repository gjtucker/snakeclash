import { describe, expect, it } from 'vitest';
import { SKINS, VIP, skinForId, vipParts, vipPrice, vipSkin } from '../src/index.ts';
import { checkSkins } from '../../../tools/skins/check.ts';
import { BLADE_IDS } from '../../../apps/client/src/render/blades.ts';
import { PATTERN_COUNT } from '../../../apps/client/src/render/patterns.ts';
import { SILHOUETTES } from '../../../apps/client/src/render/silhouettes.ts';
import { TRAIL_IDS } from '../../../apps/client/src/render/trails.ts';
import { BLADES, PATTERN_NAMES, SILHOUETTE_NAMES, TRAILS } from '../src/index.ts';

describe('skin collection', () => {
  it('passes every catalog rule', () => { expect(checkSkins()).toEqual([]); });
  it('has exactly 20,000 different combinations', () => {
    const seen = new Set(Array.from({ length: VIP.count }, (_, n) => Object.values(vipParts(n)).join('/')));
    expect(seen.size).toBe(20000);
  });
  it('prices follow the formula', () => {
    expect([vipPrice(0), vipPrice(4217), vipPrice(19999)]).toEqual([371, 371 + Math.floor((4217 * 230) / 20000), 600]);
    expect(SKINS.some((s) => s.price >= 17 && s.price <= 39)).toBe(false);
  });
  it('gives the same skin for the same number', () => {
    expect(vipSkin(4217)).toEqual(skinForId('vip-04217')); expect(vipSkin(4217).name).toMatch(/ No\. 04,217$/); expect(() => vipSkin(20000)).toThrow(RangeError);
  });
  it('every index and cosmetic id has something to draw', () => {
    expect(PATTERN_COUNT).toBe(PATTERN_NAMES.length); expect(SILHOUETTES.map((s) => s.name)).toEqual([...SILHOUETTE_NAMES]);
    expect([...TRAIL_IDS].sort()).toEqual(TRAILS.map((t) => t.id).sort()); expect([...BLADE_IDS].sort()).toEqual(BLADES.map((b) => b.id).sort());
  });
  it('heads stay light enough for phones and have no broken points', () => {
    for (const s of SILHOUETTES) { const g = s.build(); expect(g.index!.count / 3, s.name).toBeLessThanOrEqual(3500); expect(Array.from(g.getAttribute('position').array).every(Number.isFinite), s.name).toBe(true); }
  });
});
