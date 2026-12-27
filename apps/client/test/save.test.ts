import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveStore, VERSION, checksum, unpack } from '../src/save/store.ts';
class Box { m = new Map<string, string>(); getItem(k: string): string | null { return this.m.get(k) ?? null; } setItem(k: string, v: string): void { this.m.set(k, v); } removeItem(k: string): void { this.m.delete(k); } }
let box: Box; beforeEach(() => { box = new Box(); });
const seal = (d: object): string => { const j = JSON.stringify(d); return checksum(j) + ':' + j; };
describe('the save', () => {
  it('comes back as it was', () => { const a = new SaveStore(box); expect(a.fresh).toBe(true); a.data.progress.coins = 42; a.data.customName = 'Ünal'; a.save(); const b = new SaveStore(box); expect(b.fresh).toBe(false); expect(b.data.progress.coins).toBe(42); expect(b.data.customName).toBe('Ünal'); });
  it('falls back to the older copy when the newest is cut off or edited', () => { const a = new SaveStore(box); a.data.progress.coins = 1; a.save(); a.data.progress.coins = 2; a.save(); const key = [...box.m.keys()].find((k) => box.m.get(k)!.includes('"coins":2'))!; for (const bad of [box.m.get(key)!.slice(0, 500), box.m.get(key)!.replace('"coins":2', '"coins":9'), '', 'junk', '{}']) { box.m.set(key, bad); const b = new SaveStore(box); expect(b.data.progress.coins).toBe(1); if (bad) expect(b.recovered).toBe(true); } });
  it('starts fresh, without a crash, when both copies are gone', () => { box.m.set('snake.save.a', 'x'); box.m.set('snake.save.b', 'y:{'); const s = new SaveStore(box); expect(s.data.progress.world).toBe(1); s.save(); expect(new SaveStore(box).fresh).toBe(false); });
  it('lifts version 1 saves and fills in what is missing', () => { const d = unpack(seal({ version: 1, saved: 5, id: 'a', secret: 'b', progress: { coins: 7, world: 12, skins: ['pip'], stats: { rounds: 3 } }, settings: { music: 0.2 } }))!; expect(d.version).toBe(VERSION); expect(d.progress.coins).toBe(7); expect(d.progress.stats.rounds).toBe(3); expect(d.progress.stats.wins).toBe(0); expect(d.progress.blade).toBe('skin'); expect(d.settings.breaks).toBe(true); expect(d.settings.music).toBe(0.2); });
  it('drops values that make no sense', () => { const d = unpack(seal({ version: 2, progress: { coins: 'many', gems: -5, world: 1e15, skins: [] }, settings: { shake: null } }))!; expect(d.progress.coins).toBe(0); expect(d.progress.gems).toBe(0); expect(d.progress.world).toBe(1e9); expect(d.progress.skins.length).toBe(3); });
  it('drops riddle leftovers from version 2 saves, keeps everything else and the trail they earned', () => {
    const d = unpack(seal({ version: 2, progress: { coins: 9, cakes: 4, world: 30, trail: 'notes', achievements: ['king1', 'riddle1', 'riddle10', 'wrong5'], riddles: { used: ['r1'] }, stats: { rounds: 40, riddles: 12 } }, settings: { riddles: true } }))!;
    expect(d.version).toBe(VERSION); expect(d.progress.coins).toBe(9); expect(d.progress.cakes).toBe(4); expect(d.progress.world).toBe(30); expect(d.progress.trail).toBe('notes'); expect(d.progress.stats.rounds).toBe(40);
    expect(d.progress.achievements).toEqual(['king1', 'combo30']); expect(JSON.stringify(d)).not.toMatch(/riddle/i);
  });
  it('turns the old relaxed switch into a difficulty, and mends one it does not know', () => {
    const at = (version: number, settings: object): string => unpack(seal({ version, progress: {}, settings }))!.settings.difficulty;
    expect(at(3, { relaxed: true })).toBe('relaxed'); expect(at(3, { relaxed: false })).toBe('normal'); expect(at(1, {})).toBe('normal'); expect(at(4, { difficulty: 'hard' })).toBe('hard'); expect(at(4, { difficulty: 'toString' })).toBe('normal');
  });
  it('refuses saves from a newer game', () => { expect(unpack(seal({ version: 99, progress: {}, settings: {} }))).toBeNull(); });
  it('moves by code, and says no to a broken one', () => { const a = new SaveStore(box); a.data.progress.gems = 77; const code = a.exportCode(), b = new SaveStore(new Box()); expect(b.importCode(code)).toBe(true); expect(b.data.progress.gems).toBe(77); for (const bad of ['', 'SC1-', code.slice(0, -9), code.replace('SC1', 'XX1'), 'hello']) expect(b.importCode(bad)).toBe(false); expect(b.data.progress.gems).toBe(77); expect(b.importCode(` ${code.slice(0, 40)}\n${code.slice(40)} `)).toBe(true); });
  it('keeps playing when storage is blocked', () => { const no = { getItem: vi.fn(() => { throw new Error('no'); }), setItem: vi.fn(() => { throw new Error('full'); }), removeItem: vi.fn() }; const s = new SaveStore(no); expect(() => s.save()).not.toThrow(); });
});
