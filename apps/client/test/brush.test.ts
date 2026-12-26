import { describe, expect, it } from 'vitest';
import { BRUSH_GIFTS, PACKS, vipSkin } from '@snake/content';
import { brushWaiting, openBrushGift, parseBrush, readBrush, takeBrushLink } from '../src/game/brush.ts';
import { newProgress } from '../src/game/progress.ts';
import { SaveStore } from '../src/save/store.ts';
class Box { m = new Map<string, string>(); getItem(k: string): string | null { return this.m.get(k) ?? null; } setItem(k: string, v: string): void { this.m.set(k, v); } removeItem(k: string): void { this.m.delete(k); } }
describe('brushing gifts', () => {
  it('reads what BrushQuest writes and ignores anything else', () => {
    // the same line is checked in BrushQuest's snake.test.js
    expect(parseBrush('{"id":"abc","earned":3}')).toEqual({ id: 'abc', earned: 3 });
    for (const bad of [null, '', '{', 'null', '[]', '7', '{"id":"","earned":3}', '{"id":"a"}', '{"id":"a","earned":-1}', '{"id":"a","earned":1.5}', '{"id":"a","earned":"9"}', '{"id":"a","earned":1e99}']) expect(parseBrush(bad)).toBeNull();
  });
  it('opens each gift once, in order', () => {
    const p = newProgress(), c = { id: 'a', earned: 4 };
    expect(openBrushGift(p, c)?.coins).toBe(BRUSH_GIFTS[0]!.coins); expect(openBrushGift(p, c)).toMatchObject({ cakes: 1, boosters: 2 }); expect(openBrushGift(p, c)?.gems).toBe(5); expect(brushWaiting(p, c)).toBe(1);
    expect(openBrushGift(p, c)?.pack).toBe('appetite'); expect(p).toMatchObject({ coins: 20, cakes: 1, boosters: 2, gems: 5, packs: { appetite: 1, scales: 0 } });
    expect(brushWaiting(p, c)).toBe(0); expect(openBrushGift(p, c)).toBeNull(); expect(openBrushGift(p, { id: 'a', earned: 5 })?.coins).toBe(20);
  });
  it('multiplies coins like every other coin, and gives coins when upgrades are full', () => {
    const p = newProgress(); p.skins.push(vipSkin(1).id); for (const d of PACKS) p.packs[d.id] = d.max; p.brush = { ...p.brush, id: 'a', opened: 3 };
    expect(openBrushGift(p, { id: 'a', earned: 4 })).toMatchObject({ coins: 600, pack: null }); expect(p.packs.appetite).toBe(200);
  });
  it('gives nothing without BrushQuest, and counts a new counter from its start', () => {
    const p = newProgress(); p.brush = { ...p.brush, id: 'old', opened: 9 };
    expect(brushWaiting(p, null)).toBe(0); expect(openBrushGift(p, null)).toBeNull(); expect(brushWaiting(p, { id: 'old', earned: 2 })).toBe(0); expect(brushWaiting(p, { id: 'new', earned: 2 })).toBe(2);
  });
  it('takes the counter from a link where storage is not shared', () => {
    // the same link is checked in BrushQuest's snake.test.js
    const p = newProgress(); expect(readBrush(p, null)).toBeNull(); expect(takeBrushLink(p, '#brush=abc.3')).toBe(true); expect(readBrush(p, null)).toEqual({ id: 'abc', earned: 3 });
    openBrushGift(p, readBrush(p, null)); expect(brushWaiting(p, readBrush(p, null))).toBe(2);
    takeBrushLink(p, '#brush=abc.2'); expect(brushWaiting(p, readBrush(p, null))).toBe(2); takeBrushLink(p, '#brush=abc.5'); expect(brushWaiting(p, readBrush(p, null))).toBe(4);
    expect(readBrush(p, { id: 'box', earned: 1 })).toEqual({ id: 'box', earned: 1 });
    for (const bad of ['', '#', '#brush=', '#brush=abc', '#brush=abc.', '#brush=.3', '#brush=a<b.3', '#brush=abc.-1', '#brush=abc.9999999', '#save=abc.3']) expect(takeBrushLink(p, bad)).toBe(false);
  });
  it('survives a save, and starting over does not hand the gifts out again', () => {
    const box = new Box(), a = new SaveStore(box); Object.assign(a.data.progress.brush, { id: 'a', opened: 6 }); a.data.progress.coins = 50; a.save();
    const b = new SaveStore(box); expect(b.data.progress.brush.opened).toBe(6); b.wipe(); expect(b.data.progress.coins).toBe(0); expect(new SaveStore(box).data.progress.brush).toMatchObject({ id: 'a', opened: 6 });
  });
});
