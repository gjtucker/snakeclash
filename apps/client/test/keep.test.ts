import { describe, expect, it } from 'vitest';
import { Round, Rng, hashRound, type RoundConfig } from '@snake/sim';
import { Moves, packRound, unpackRound } from '../src/game/keep.ts';

const names = ['Ann', 'Ben', 'Cleo'], cfg = (o: Partial<RoundConfig> = {}): RoundConfig => ({ seed: 77, world: 4, mode: 'solo', players: [{ name: 'P', skin: 'pip', headStart: true, mods: { food: 1.37, all: 1.1 } }], botNames: names, botSkins: ['pip', 'none'], difficulty: 'relaxed', ...o });
function play(r: Round, m: Moves, steps: number, seed: number): void { const g = new Rng(seed), i = { angle: Number.NaN, dash: false }; for (let k = 0; k < steps; k++) { if (k > 5 && g.chance(0.4)) i.angle = g.range(-Math.PI, Math.PI); i.dash = g.chance(0.1); m.add(i); r.step([i]); } }
function again(raw: string): { round: Round; moves: Moves; hash: number } { const k = unpackRound(raw)!, round = new Round({ ...k.cfg, botNames: names, botSkins: ['pip', 'none'] }), i = { angle: 0, dash: false }; for (let n = 0; n < k.moves.count; n++) { Moves.read(k.moves.at(n), i); round.step([i]); } return { round, moves: k.moves, hash: k.hash }; }

describe('keeping a round', () => {
  it('comes back exactly, in the arena, at the boss and in the crown arena, and goes on the same way', () => {
    for (const [o, steps] of [[{}, 1500], [{ bossAt: 1200 }, 700], [{ mode: 'crown', world: 1, players: [{ name: 'P', skin: 'pip' }] }, 1500]] as [Partial<RoundConfig>, number][]) {
      const r = new Round(cfg(o)), m = new Moves(); play(r, m, steps, 5); const b = again(packRound(r, {}, m)!);
      expect(b.hash).toBe(hashRound(r)); expect(hashRound(b.round)).toBe(hashRound(r));
      play(r, m, 300, 9); play(b.round, b.moves, 300, 9); expect(hashRound(b.round)).toBe(hashRound(r)); expect(b.moves.text()).toBe(m.text());
    }
  });
  it('stores a move to a tenth of a degree', () => { const m = new Moves(), i = { angle: 0, dash: true }; for (const a of [-Math.PI, -1.2345, 0, 2.5, Math.PI]) { i.angle = a; i.dash = true; m.add(i); expect(Math.abs(Math.sin((i.angle - a) / 2))).toBeLessThan(0.001); expect(i.dash).toBe(true); } i.angle = Number.NaN; m.add(i); expect(i.angle).toBeNaN(); });
  it('refuses damaged and incomplete rounds', () => { const r = new Round(cfg()), m = new Moves(); play(r, m, 50, 1); const t = packRound(r, {}, m)!; expect(unpackRound(t.slice(0, -4))).toBeNull(); expect(unpackRound(null)).toBeNull(); expect(unpackRound('nonsense')).toBeNull(); r.step([]); expect(packRound(r, {}, m)).toBeNull(); });
});
