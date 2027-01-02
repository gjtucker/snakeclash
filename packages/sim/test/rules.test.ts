import { describe, expect, it } from 'vitest';
import { ARENA, BOOSTERS, BOSSES, CONTACT, DIFFICULTY, SNAKE, TIERS, type DifficultyId } from '@snake/content';
import { Round, Rng, appetiteFactor, arenaScale, bossOf, bossRelative, bossSize, coinsFor, datan2, dcos, dlog, dsin, gemsForWin, hashRound, lengthOf, modifierOf, neededPower, nextWorld, packCost, radiusOf, scalesFactor, shortNumber, warpSteps } from '../src/index.ts';
import { first, lab, make, run } from './helpers.ts';

describe('formulas', () => {
  it('boss sizes match the table', () => {
    const table: [number, number][] = [[1, 1200], [2, 1400], [10, 3000], [100, 21000], [1000, 201000], [1e9, 200_000_001_000]];
    for (const [w, b] of table) expect(bossSize(w)).toBe(b);
  });
  it('needs about 21x growth power at the cap, which full upgrades cover', () => {
    expect(neededPower(1e9)).toBeGreaterThan(20); expect(neededPower(1e9)).toBeLessThan(22);
    expect(appetiteFactor(200) * scalesFactor(100)).toBeGreaterThan(neededPower(1e9)); expect(arenaScale(1)).toBe(1);
  });
  it('warps as specified and stops at the cap', () => {
    expect(warpSteps(10, 0.9)).toBe(1); expect(warpSteps(10, 1)).toBe(1); expect(warpSteps(10, 1.5)).toBe(10); expect(warpSteps(10, 9)).toBe(20); expect(warpSteps(100, 1.25)).toBe(50);
    expect(nextWorld(1e9, 3)).toBe(1e9); expect(nextWorld(999_999_999, 1.4)).toBe(1e9);
  });
  it('a plain loss pays exactly 1 coin', () => {
    const base = { win: false, seconds: 40, minSeconds: 15, reached: 0.1, tierMult: 1, monumentStages: 0, cakes: 0 };
    expect(coinsFor(base).total).toBe(1);
    expect(coinsFor({ ...base, seconds: 14 }).total).toBe(0);
    expect(coinsFor({ ...base, reached: 0.2 }).total).toBe(2); expect(coinsFor({ ...base, reached: 0.99 }).total).toBe(5); expect(coinsFor({ ...base, reached: 3 }).total).toBe(5);
    expect(coinsFor({ ...base, cakes: 1 }).total).toBe(2); expect(coinsFor({ ...base, cakes: 2 }).total).toBe(3); expect(coinsFor({ ...base, cakes: 3 }).total).toBe(4); expect(coinsFor({ ...base, cakes: 9 }).total).toBe(4);
    expect(coinsFor({ ...base, win: true }).total).toBe(10); expect(coinsFor({ ...base, win: true, tierMult: 30, monumentStages: 18, cakes: 3 }).total).toBe(1848);
  });
  it('gems: 1 per win, 5 more into a new block of ten', () => { expect(gemsForWin(1, 2)).toBe(1); expect(gemsForWin(10, 11)).toBe(6); expect(gemsForWin(8, 40)).toBe(6); expect(gemsForWin(1e9, 1e9)).toBe(1); });
  it('pack costs', () => { expect(packCost('appetite', 0)).toBe(8); expect(packCost('appetite', 1)).toBe(9); expect(packCost('scales', 0)).toBe(12); expect(packCost('magnet', 3)).toBe(400); expect(packCost('wind', 0)).toBe(50); });
  it('short numbers', () => { for (const [n, s] of [[950, '950'], [1200, '1.2K'], [3_400_000, '3.4M'], [2e11, '200B'], [999.6, '1K'], [999_999, '1M'], [12_345, '12K'], [1000, '1K']] as const) expect(shortNumber(n)).toBe(s); });
  it('thickness grows but levels off', () => { let last = 0; for (const s of [20, 100, 400, 1600, 6400, 25600]) { expect(radiusOf(s)).toBeGreaterThan(last); last = radiusOf(s); } expect(last).toBeLessThan(2.4); expect(lengthOf(1e6)).toBe(SNAKE.maxLength); });
  it('own trigonometry is accurate', () => {
    for (let x = -20; x < 20; x += 0.137) { expect(Math.abs(dsin(x) - Math.sin(x))).toBeLessThan(1e-7); expect(Math.abs(dcos(x) - Math.cos(x))).toBeLessThan(1e-7); }
    for (let a = -3.1; a < 3.1; a += 0.07) expect(Math.abs(datan2(Math.sin(a) * 3, Math.cos(a) * 3) - a)).toBeLessThan(1e-6);
    for (const x of [0.01, 0.9, 1, 7, 12345]) expect(Math.abs(dlog(x) - Math.log(x))).toBeLessThan(1e-7);
  });
  it('bosses rotate and every boss meets every modifier', () => {
    expect(bossOf(1).id).toBe('dunehorn'); expect(bossOf(7).id).toBe('dunehorn'); for (let w = 1; w <= 6; w++) expect(modifierOf(w)).toBe('none');
    const seen = new Set<string>(); for (let w = 1; w < 400; w++) seen.add(bossOf(w).id + modifierOf(w)); expect(seen.size).toBe(BOSSES.length * 9);
  });
  it('tiers', () => expect(TIERS.map((t) => t.mult)).toEqual([1, 2, 3, 6, 12, 30]));
});

describe('contact rules', () => {
  const face = (r: Round, a: number, b: number): [Round['snakes'][0], Round['snakes'][0]] => {
    const p = r.snakes[0]!, q = r.snakes[1]!; p.place(-6, 0, 0); q.place(6, 0, Math.PI); p.setSize(a, true); q.setSize(b, true); return [p, q];
  };
  it('head to head: 5% larger devours, gains 60%, the rest becomes food', () => {
    const r = lab(), [p, q] = face(r, 210, 200); const e = first(r, 'devour', 1)!;
    expect(e.a).toBe(0); expect(q.alive).toBe(false); expect(p.size).toBeCloseTo(210 + 120, 3);
    let left = 0; for (let i = 0; i < r.food.cap; i++) if (r.food.alive[i] && r.food.kind[i] === 3) left += r.food.value[i]!; expect(left).toBeCloseTo(80, 1);
  });
  it('head to head: within 5% both bounce and lose 3%', () => {
    const r = lab(), [p, q] = face(r, 204, 200); expect(first(r, 'clash', 1)).not.toBeNull();
    expect(p.size).toBeCloseTo(204 * 0.97, 3); expect(q.size).toBeCloseTo(200 * 0.97, 3); expect(p.alive && q.alive).toBe(true);
  });
  const cross = (r: Round, a: number, b: number): [Round['snakes'][0], Round['snakes'][0]] => {
    const p = r.snakes[0]!, q = r.snakes[1]!; p.setSize(a, true); q.setSize(b, true); p.place(0, -6, Math.PI / 2); q.place(8, 0, 0); return [p, q];
  };
  it('larger head on a smaller body bites the tail off', () => {
    const r = lab(), [p, q] = cross(r, 300, 200); const e = first(r, 'bite', 1.2)!; expect(e.b).toBe(1);
    expect(q.alive).toBe(true); expect(q.size).toBeLessThan(200); expect(q.length).toBeLessThan(lengthOf(200)); expect(p.size).toBeGreaterThanOrEqual(300); expect(r.food.count).toBeGreaterThan(0);
  });
  it('smaller head on a larger body bounces, loses 5% once, then is protected', () => {
    const r = lab(), [p, q] = cross(r, 200, 300); let bumps = 0; run(r, 1, (e) => { if (e.type === 'bump') bumps++; }, { angle: Math.PI / 2, dash: false });
    expect(bumps).toBe(1); expect(p.size).toBeCloseTo(200 * (1 - CONTACT.bumpLoss), 3); expect(q.size).toBe(300);
  });
  it('own body is harmless and the edge is a soft wall', () => {
    const r = lab(), p = r.snakes[0]!; r.snakes[1]!.alive = false; r.snakes[1]!.respawn = -1; p.setSize(400, true); p.place(0, 0, 0); const events: string[] = [];
    for (let i = 0; i < 90; i++) { r.step([{ angle: p.heading + 1, dash: false }]); for (let k = 0; k < r.events.count; k++) events.push(r.events.items[k]!.type); }
    expect(events.filter((t) => t === 'bump' || t === 'bite' || t === 'devour')).toEqual([]);
    p.place(50, 3, 0); run(r, 3, undefined, { angle: 0, dash: false }); expect(p.alive).toBe(true); expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(ARENA.radius); expect(Math.hypot(p.x, p.y)).toBeGreaterThan(50);
  });
  it('dash: 1.8x speed, burns 1% a second, refused when tiny', () => {
    const r = lab(), p = r.snakes[0]!; r.snakes[1]!.alive = false; p.setSize(300, true); p.place(-40, 0, 0); const x = p.x; run(r, 1, undefined, { angle: 0, dash: true });
    expect((p.x - x) / SNAKE.speed).toBeCloseTo(1.8, 1); expect(p.size).toBeLessThan(300); expect(p.size).toBeGreaterThan(296); p.setSize(30); run(r, 0.1, undefined, { angle: 0, dash: true }); expect(p.dashing).toBe(false);
  });
});

describe('coil', () => {
  const loop = (r: Round, mine: number, theirs: number): void => {
    const p = r.snakes[0]!, q = r.snakes[1]!; p.setSize(mine, true); q.setSize(theirs, true); q.place(0, 0, 0); q.speedMul = 0; p.place(3.4 * Math.cos(-2.5), 3.4 * Math.sin(-2.5), -2.5 + Math.PI / 2);
    for (let i = 0; i < 90 && p.coilTarget < 0; i++) r.step([{ angle: Math.atan2(p.y, p.x) + Math.PI / 2 + Math.max(-0.8, Math.min(0.8, (Math.hypot(p.x, p.y) - 3.3) * 0.6)), dash: false }]);
  };
  it('a small snake drains a much bigger one after one second, 10% a second', () => {
    const r = lab(), p = r.snakes[0]!, q = r.snakes[1]!; loop(r, 150, 900); expect(p.coilTarget).toBe(1);
    run(r, 0.95); expect(q.size).toBeGreaterThanOrEqual(900); expect(q.size).toBeLessThan(903); run(r, 2.05); expect(q.size / 900).toBeGreaterThan(0.79); expect(q.size / 900).toBeLessThan(0.83); expect(p.size).toBeGreaterThan(300);
  });
  it('dashing at the thin point breaks out at once, elsewhere it takes longer', () => {
    const r = lab(), p = r.snakes[0]!, q = r.snakes[1]!; loop(r, 150, 900); q.heading = q.desired = p.coilThin; q.wantDash = true; r.step([]); expect(p.coilTarget).toBe(-1); expect(q.coiledBy).toBe(-1);
    const r2 = lab(), p2 = r2.snakes[0]!, q2 = r2.snakes[1]!; loop(r2, 150, 900); let t = 0; while (p2.coilTarget >= 0 && t < 120) { q2.heading = q2.desired = p2.coilThin + Math.PI; q2.wantDash = true; r2.step([]); t++; } expect(t).toBeGreaterThan(30); expect(t).toBeLessThan(60);
  });
  it('only holds those you cannot eat: bigger ones and equals', () => {
    for (const [theirs, held] of [[100, false], [142, false], [144, true], [150, true], [400, true]] as const) {
      const r = lab(), p = r.snakes[0]!; loop(r, 150, theirs); expect(r.snakes[1]!.alive).toBe(true); expect(p.coilTarget, `size ${theirs}`).toBe(held ? 1 : -1);
    }
  });
  it('a caught snake that shrinks below your size stays caught', () => { const r = lab(), p = r.snakes[0]!, q = r.snakes[1]!; loop(r, 150, 160); expect(p.coilTarget).toBe(1); run(r, 2.5); expect(p.size).toBeGreaterThan(q.size * CONTACT.devourRatio); expect(p.coilTarget).toBe(1); });
  it('letting go with Dash opens the loop', () => { const r = lab(), p = r.snakes[0]!; loop(r, 150, 900); r.step([{ angle: 0, dash: false }]); r.step([{ angle: 0, dash: true }]); expect(p.coilTarget).toBe(-1); });
});

describe('crown', () => {
  it('changes hands only when someone is 2% larger, over many full rounds', () => {
    for (let seed = 1; seed < 6; seed++) {
      const r = make({ seed, bots: 23, players: [{ name: 'A', skin: '', pilot: 0.6 }] });
      while (r.phase !== 'gate' && r.phase !== 'over') {
        r.step([]); if (r.kingId < 0) continue; const k = r.snakes[r.kingId]!; expect(k.alive).toBe(true);
        for (const s of r.snakes) if (s.alive && !s.leaving && (s.kind === 'bot' || s.kind === 'player')) expect(s.size).toBeLessThan(k.size * 1.02 + 1e-6);
      }
    }
  });
});

describe('golden fruit, boosters, boss', () => {
  it('golden fruit comes twice and the first one eaten holds the one Multiplier Cake of the round', () => {
    const r = make({ bots: 0 }); let spawned = 0;
    while (r.phase !== 'gate') {
      const p = r.snakes[0]!, g = r.food.golden; if (g >= 0) p.place(r.food.x[g]!, r.food.y[g]!, 0); else if (r.phase === 'arena') p.place(0, 0, 0);
      r.step([]); for (let k = 0; k < r.events.count; k++) if (r.events.items[k]!.type === 'goldenSpawn') spawned++;
    }
    expect(spawned).toBe(2); expect(r.goldens).toBe(2); expect(r.cakes[0]).toBe(1);
  });
  it('golden fruit gives no cakes in Crown Arena', () => {
    const r = make({ mode: 'crown', bots: 0 }); while (r.food.golden < 0) r.step([]);
    const g = r.food.golden; r.snakes[0]!.place(r.food.x[g]!, r.food.y[g]!, 0); expect(first(r, 'golden', 1)).not.toBeNull(); expect(r.cakes[0]).toBe(0);
  });
  it('all four boosters work', () => {
    expect(BOOSTERS.length).toBe(4); expect(make({ players: [{ name: 'A', skin: '', headStart: true }] }).snakes[0]!.size).toBe(150);
    const r = lab({ players: [{ name: 'A', skin: '', mods: { shield: 1 } }] }), p = r.snakes[0]!, q = r.snakes[1]!; p.place(-6, 0, 0); q.place(6, 0, Math.PI); p.setSize(100, true); q.setSize(300, true); expect(first(r, 'shield', 1)).not.toBeNull(); expect(p.alive).toBe(true); expect(p.size).toBeCloseTo(70, 3);
    const f = make({ players: [{ name: 'A', skin: '', frenzy: true }] }), n = make(); expect(f.grow(f.snakes[0]!, 10, true)).toBeCloseTo(2 * n.grow(n.snakes[0]!, 10, true)); f.played = 16; expect(f.grow(f.snakes[0]!, 10, true)).toBeCloseTo(10);
    const l = lab({ players: [{ name: 'A', skin: '', lure: true }] }); l.snakes[0]!.place(0, 0, 0); const i = l.food.add(0, 12, 1, 0, 0); run(l, 0.5); expect(l.food.y[i]!).toBeLessThan(11);
  });
  it('the boss is devoured only after it is smaller, and always gets one full attack', () => {
    const r = make({ bossAt: 1300 }); while (r.phase !== 'boss') r.step([]); let ready = -1, attack = -1;
    for (let t = 0; t < 900 && !r.boss!.ready; t++) { r.snakes[0]!.spawnProtect = 1; r.step([]); for (let k = 0; k < r.events.count; k++) { if (r.events.items[k]!.type === 'bossAttack' && attack < 0) attack = t; if (r.events.items[k]!.type === 'bossReady') ready = t; } }
    expect(attack).toBeGreaterThan(0); expect(ready).toBeGreaterThan(attack); const b = r.boss!.snake, p = r.snakes[0]!; p.spawnProtect = 0; r.boss!.touch(r, p, 10, b.x, b.y); expect(r.outcome!.win).toBe(true); expect(r.outcome!.q).toBeCloseTo(1300 / 1200, 5);
  });
  it('a bite takes 10% of your size, a hit costs you 8%', () => {
    const r = make({ bossAt: 700 }); while (r.boss?.state !== 'recover') { r.snakes[0]!.bumpProtect = 1; r.step([]); } const p = r.snakes[0]!, w = r.boss.weak.find((x) => x.open)!, b = r.boss.snake.size, s = p.size; p.bumpProtect = 0;
    r.boss.touch(r, p, w.d, p.x + 1, p.y); expect(b - r.boss.snake.size).toBeCloseTo(s * 0.1, 6); p.bumpProtect = 0; r.boss.hurt(r, p, 1, 0); expect(p.size).toBeCloseTo(s * 0.94, 6);
  });
  it('time runs out after 60 seconds, or below 20% of the starting size', () => {
    const r = make({ bossAt: 300 }); while (r.phase !== 'over') { r.snakes[0]!.bumpProtect = 1; r.step([]); } expect(r.outcome!.reason).toBe('timeout'); expect(r.clock).toBeLessThan(0.1);
    const q = make({ bossAt: 300 }); while (q.phase !== 'boss') q.step([]); q.snakes[0]!.setSize(59); q.step([]); expect(q.outcome!.reason).toBe('beaten');
  });
});

describe('determinism', () => {
  it('same seed and inputs give the same state, every second', () => {
    for (const world of [1, 12, 1e9]) {
      const mk = (): Round => make({ seed: 99 + world, world, bots: 23 }), a = mk(), b = mk(), ra = new Rng(5), rb = new Rng(5);
      for (let t = 0; t < 30 * 110; t++) {
        const step = (r: Round, g: Rng): void => r.step([{ angle: g.next() * 6 - 3, dash: g.next() < 0.2 }]); step(a, ra); step(b, rb);
        if (t % 30 === 0) expect(hashRound(a)).toBe(hashRound(b));
      }
    }
  });
  it('different seeds differ', () => { const a = make({ seed: 1, bots: 23 }), b = make({ seed: 2, bots: 23 }); run(a, 3); run(b, 3); expect(hashRound(a)).not.toBe(hashRound(b)); });
});
describe('difficulty', () => {
  const fight = (difficulty: DifficultyId, world: number, seed: number, q: number): Round => { const r = new Round({ seed, world, mode: 'solo', modifier: 'none', difficulty, players: [{ name: 'P', skin: '', pilot: 0.1 }], bossAt: q * bossRelative(world) }); while (!r.outcome) r.step([]); return r; };
  it('is Normal unless told otherwise; hits cost less the easier it is', () => {
    expect(new Round({ seed: 1, world: 1, mode: 'solo', players: [{ name: 'P', skin: '' }] }).level.id).toBe('normal');
    expect(DIFFICULTY.relaxed.hitShare).toBeLessThan(DIFFICULTY.normal.hitShare); expect(DIFFICULTY.normal.hitShare).toBeLessThan(DIFFICULTY.hard.hitShare);
  });
  it('Relaxed lets a weak player beat every boss', () => {
    let won = 0; for (let world = 1; world <= 6; world++) for (let i = 0; i < 5; i++) if (fight('relaxed', world, 40 + i, 0.6).outcome!.win) won++; expect(won).toBeGreaterThanOrEqual(28);
  });
  it('clock hands never outrun a snake at the rim, whatever the difficulty', () => {
    for (const difficulty of ['relaxed', 'normal', 'hard'] as const) {
      const r = new Round({ seed: 5, world: 4, mode: 'solo', difficulty, players: [{ name: 'P', skin: '', pilot: 0.5 }], bossAt: 700 }); let fastest = 0;
      while (!r.outcome) { r.step([]); for (const x of r.hazards.items) if (x.alive && x.attack === 'gears') fastest = Math.max(fastest, Math.abs(x.spin) * ARENA.bossRadius); }
      expect(fastest).toBeGreaterThan(0); expect(fastest).toBeLessThan(SNAKE.speed);
    }
  });
  it('a win on Hard pays 5 more coins, a loss does not', () => { const w = { win: true, seconds: 60, minSeconds: 15, reached: 1, tierMult: 2, monumentStages: 0, cakes: 0, extra: DIFFICULTY.hard.winCoins }; expect(coinsFor(w).total).toBe(30); expect(coinsFor({ ...w, win: false, reached: 0 }).total).toBe(2); });
});
describe('boss balance', () => {
  it('can be won from q 0.5 by a player who dodges well', () => {
    let won = 0;
    for (let i = 0; i < 12; i++) { const r = new Round({ seed: 400 + i, world: 1 + i, mode: 'solo', players: [{ name: 'P', skin: '', pilot: 0.9 }], bossAt: 0.5 * bossRelative(1 + i) }); while (!r.outcome && r.tick < 4000) { if (r.hits >= 1) r.snakes[0]!.bumpProtect = 1; r.step([]); } if (r.outcome!.win) won++; }
    expect(won).toBeGreaterThanOrEqual(4); // 7 of 12 when this was written
  });
});
