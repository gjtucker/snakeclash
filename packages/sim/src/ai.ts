/** Bots and the test pilot. They see only what is near, decide a few times a second, and make mistakes. */
import { BOT, CONTACT, SNAKE, TICK_RATE } from '@snake/content';
import { PI, clamp, datan2, dcos, dsin, wrap } from './dmath.ts';
import { FoodKind } from './food.ts';
import { HazardPool } from './boss.ts';
import type { Round } from './round.ts';
import type { Snake, Vec } from './snake.ts';

const p1: Vec = { x: 0, y: 0 };

export function think(r: Round, s: Snake): void {
  const k = s.skill, rng = r.rng;
  s.thinkAt = r.tick + Math.round(10 - 6 * k) + rng.int(3);
  s.wantDash = false;
  switch (s.brain) {
    case 'sleepy': s.desired = wrap(s.heading + 0.22); return;
    case 'wave': waveThink(r, s); return;
    case 'minion': { const p = r.snakes[0]!; p.at(p.length * 0.4, p1); s.thinkAt = r.tick + 6; s.desired = datan2(p1.y - s.y, p1.x - s.x); return; }
    case 'none': return;
  }
  if (s.coiledBy >= 0) { struggle(r, s); return; }
  if (s.coilTarget >= 0) return;
  if (r.phase === 'boss' || r.phase === 'gate') { if (s.brain === 'pilot') fight(r, s); return; }
  if (r.phase === 'over') return;
  forage(r, s);
}

function waveThink(r: Round, s: Snake): void {
  const p = r.snakes[0]!, dx = p.x - s.x, dy = p.y - s.y, d = Math.sqrt(dx * dx + dy * dy), to = datan2(dy, dx);
  s.thinkAt = r.tick + 8;
  if (s.hostile) { s.desired = datan2(p.y + dsin(p.heading) * 3 - s.y, p.x + dcos(p.heading) * 3 - s.x); return; }
  // Wander where the player can see them, never on a collision course.
  s.desired = d > 17 ? to : d < 8 ? wrap(to + PI * 0.75) : wrap(s.heading + 0.35 * ((s.answer & 1) * 2 - 1));
}

function struggle(r: Round, s: Snake): void {
  s.thinkAt = r.tick + 4;
  const by = r.snakes[s.coiledBy]!;
  // It takes a moment to understand what is going on.
  if (by.coilTime < 1.5 - 1.05 * s.skill) return;
  if (r.rng.chance(0.25 + 0.6 * s.skill)) { s.desired = by.coilThin; s.wantDash = Math.abs(wrap(s.heading - by.coilThin)) < 0.9 || r.rng.chance(0.2); }
  else { s.desired = r.rng.range(-PI, PI); s.wantDash = true; }
}

function forage(r: Round, s: Snake): void {
  const k = s.skill, rng = r.rng, g = r.bodyGrid, pilot = s.brain === 'pilot';
  const V = 15 + 7 * k + s.radius * 2;
  if (s.lapse > 0) s.lapse -= 0.25; else if (rng.chance((1 - k) * 0.05)) s.lapse = rng.range(0.4, 1.4);
  let fx = 0, fy = 0, fear = 0, closest = 1e9;
  let prey: Snake | null = null, preyScore = 0, coilT: Snake | null = null, coilD = 1e9;
  const brave = s.brain === 'coward' ? 0.97 : CONTACT.devourRatio;
  const c0 = g.col(s.x - V), c1 = g.col(s.x + V), r0 = g.col(s.y - V), r1 = g.col(s.y + V);
  for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
    for (let j = g.first[x + y * g.size]!; j >= 0; j = g.next[j]!) {
      if (r.segDist[j] !== 0) continue;
      const o = r.snakes[r.segSnake[j]!]!;
      if (o === s || o.leaving || o.coilTarget === s.id) continue;
      const ox = o.x - s.x, oy = o.y - s.y, d = Math.sqrt(ox * ox + oy * oy);
      if (d > V) continue;
      if (o.kind === 'wave') { if (pilot && !o.hostile) { if (r.riddleState === 'wave') riddleMind(r, s, o); } else if (!pilot) continue; if (!o.hostile) continue; }
      if (r.concealed(o)) continue;
      const seen = o.size * (1 + rng.range(-0.12, 0.12) * (1 - k));
      if (seen >= s.size * brave && s.lapse <= 0) {
        const facing = 0.5 + 0.5 * dcos(wrap(datan2(-oy, -ox) - o.heading));
        const w = ((1 - d / V) ** 2) * (0.45 + facing) * (s.brain === 'coward' ? 1.5 : 1);
        fx -= (ox / d) * w; fy -= (oy / d) * w; fear += w; if (d < closest) closest = d;
      } else if (s.size >= seen * CONTACT.devourRatio && o.spawnProtect <= 0 && !(o.kind === 'player' && r.cfg.mode === 'solo' && r.played < BOT.truce)) {
        const greed = pilot ? 0.25 + 0.95 * k : BOT.greed * (s.brain === 'hunter' ? 2 : s.brain === 'crown' ? 1.2 : 0.5);
        const sc = (greed * Math.sqrt(o.size / s.size) * (o.id === s.goalId ? 1.3 : 1)) / (d + 5);
        if (sc > preyScore) { preyScore = sc; prey = o; }
      }
      if ((s.brain === 'coiler' || (pilot && k > 0.55)) && o.size > s.size * 0.6 && d < 9 && d < coilD && s.coilCooldown <= 0 && s.length > 14) { coilD = d; coilT = o; }
    }
  }

  let gx = s.goalX, gy = s.goalY, dash = false, aim = Number.NaN;
  if (coilT && (coilT.size >= s.size * 0.95 || s.brain === 'coiler') && rng.chance(0.55 + 0.4 * k)) {
    // Run rings around it: hold a tight orbit in whichever direction we already lean.
    const o = coilT, phi = datan2(s.y - o.y, s.x - o.x), side = dsin(wrap(s.heading - phi)) >= 0 ? 1 : -1;
    const goal = o.radius + s.radius + 1.5, lead = o.x === s.x ? 0 : 1;
    aim = wrap(phi + side * (PI / 2 + clamp((coilD - goal) * 0.4, -0.9, 1.1))) * lead;
    dash = s.size > SNAKE.dashMinSize * 1.3; s.thinkAt = r.tick + 3;
  } else if (fear > 0.13 - (pilot ? 0.07 * k : 0)) {
    aim = datan2(fy, fx);
    const rr = Math.sqrt(s.x * s.x + s.y * s.y);
    if (rr > r.edge - 9) aim = aim + clamp(wrap(datan2(-s.y, -s.x) - aim), -1.1, 1.1);
    dash = closest < 7.5 + s.radius && rng.chance(0.35 + 0.6 * k);
  } else if (prey && preyScore > (pilot ? 0.07 : 0.06)) {
    const o = prey, d = Math.sqrt((o.x - s.x) ** 2 + (o.y - s.y) ** 2), lead = clamp(d / 14, 0, 1.1) * (0.4 + 0.6 * k) * SNAKE.speed;
    s.goalId = o.id; gx = o.x + dcos(o.heading) * lead; gy = o.y + dsin(o.heading) * lead;
    aim = datan2(gy - s.y, gx - s.x);
    dash = d < 10 && s.size > SNAKE.dashMinSize * 1.5 && rng.chance((s.brain === 'hunter' ? 0.5 : 0.25) + 0.35 * k);
  } else {
    s.goalId = -1;
    const f = r.food, gold = f.golden;
    if (gold >= 0 && (s.brain === 'crown' || pilot || s.id % 3 === 0) && (f.x[gold]! - s.x) ** 2 + (f.y[gold]! - s.y) ** 2 < (24 + 20 * k) ** 2) { gx = f.x[gold]!; gy = f.y[gold]!; }
    else findFood(r, s);
    if (gold < 0 || (gx === s.goalX && gy === s.goalY)) { gx = s.goalX; gy = s.goalY; }
    aim = datan2(gy - s.y, gx - s.x);
  }
  if (pilot && s.mood > 0 && r.riddleState === 'wave' && fear < 0.5) { aim = datan2(s.goalY - s.y, s.goalX - s.x); s.mood--; }
  aim += rng.range(-1, 1) * (1 - k) * (pilot ? 0.75 : 0.35);
  s.desired = steerClear(r, s, aim);
  s.wantDash = dash;
}

/** The pilot reads riddles too: skill decides how often it knows the answer. */
function riddleMind(r: Round, s: Snake, o: Snake): void {
  if (s.mood < 0) return;
  if (s.mood === 0) {
    const knows = r.rng.chance(0.45 + 0.5 * s.skill);
    s.goalId = knows ? r.cfg.riddle!.correct : r.rng.int(r.cfg.riddle!.choices);
    if (!knows && r.rng.chance(0.4)) { s.mood = -1; return; }
    s.mood = 60;
  }
  const t = r.snakes[r.waveBase + clamp(s.goalId, 0, 3)]!;
  if (t.alive) { s.goalX = t.x; s.goalY = t.y; } else if (o.alive) s.mood = -1;
}

function findFood(r: Round, s: Snake): void {
  const f = r.food, g = f.grid, V = 9 + 5 * s.skill + s.radius;
  let best = 0, bx = 0, by = 0;
  const c0 = g.col(s.x - V), c1 = g.col(s.x + V), r0 = g.col(s.y - V), r1 = g.col(s.y + V);
  for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
    // Judge a whole cell at once: a clump of food is worth a detour.
    let sum = 0, near = 1e9, nx = 0, ny = 0;
    for (let j = g.first[x + y * g.size]!; j >= 0; j = g.next[j]!) {
      if (!f.alive[j] || f.kind[j] === FoodKind.golden) continue;
      const dx = f.x[j]! - s.x, dy = f.y[j]! - s.y, d = dx * dx + dy * dy;
      sum += f.value[j]!; if (d < near) { near = d; nx = f.x[j]!; ny = f.y[j]!; }
    }
    if (sum === 0) continue;
    const d = Math.sqrt(near), turn = Math.abs(wrap(datan2(ny - s.y, nx - s.x) - s.heading));
    // Things beside the neck cannot be reached without a full circle.
    if (d < 3.2 && turn > 1.1) continue;
    const score = (sum / (d + 2.5 + turn * 3.2)) * (1 - (1 - s.skill) * 0.7 * r.rng.next());
    if (score > best) { best = score; bx = nx; by = ny; }
  }
  if (best > 0) { s.goalX = bx; s.goalY = by; return; }
  if ((s.goalX - s.x) ** 2 + (s.goalY - s.y) ** 2 < 16 || r.rng.chance(0.05)) { const a = r.rng.range(-PI, PI), q = r.rng.range(0, r.edge * 0.75); s.goalX = dcos(a) * q; s.goalY = dsin(a) * q; }
}

const FAN = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3];
/** Keeps the nose out of bigger bodies: tries headings near the wanted one and takes the cheapest. */
function steerClear(r: Round, s: Snake, aim: number): number {
  if (r.rng.chance((1 - s.skill) * 0.12)) return aim;
  let best = aim, cost = 1e9;
  for (let i = 0; i < FAN.length; i++) {
    const a = aim + FAN[i]!;
    let c = Math.abs(FAN[i]!) * 0.8;
    for (let k = 1; k <= 3; k++) {
      const d = s.radius + k * 1.9;
      c += blocked(r, s, s.x + dcos(a) * d, s.y + dsin(a) * d) * (4 - k) * 1.6;
    }
    if (c < cost) { cost = c; best = a; }
    if (i === 0 && c === 0) break;
  }
  return best;
}
function blocked(r: Round, s: Snake, x: number, y: number): number {
  const g = r.bodyGrid;
  if (x * x + y * y > (r.edge - 0.5) ** 2) return 0.6;
  const q = s.radius + 1.3, c0 = g.col(x - q), c1 = g.col(x + q), r0 = g.col(y - q), r1 = g.col(y + q);
  let v = 0;
  for (let b = r0; b <= r1; b++) for (let a = c0; a <= c1; a++) for (let j = g.first[a + b * g.size]!; j >= 0; j = g.next[j]!) {
    const o = r.snakes[r.segSnake[j]!]!;
    if (o === s || o.kind === 'wave' || o.id === s.coilTarget) continue;
    const dx = g.gx[j]! - x, dy = g.gy[j]! - y, rr = s.radius * 0.8 + o.radius + 0.35;
    if (dx * dx + dy * dy > rr * rr) continue;
    // Crossing a smaller snake is allowed and even profitable, but only hunters go looking for it.
    v = Math.max(v, o.size >= s.size ? 1 : s.brain === 'hunter' ? -0.12 : s.brain === 'pilot' ? 0.12 : 0.55);
  }
  return v;
}

/** Boss fight: score a fan of headings by how soon each one meets a hazard and how well it serves the goal. */
function fight(r: Round, s: Snake): void {
  const k = s.skill, b = r.boss, rng = r.rng;
  s.thinkAt = r.tick + Math.round(7 - 5 * k);
  if (!b || b.snake.hidden && b.state === 'enter') { s.desired = wrap(s.heading + 0.12); return; }
  const body = b.snake;
  if (s.lapse > 0) s.lapse -= 0.2; else if (rng.chance((1 - k) * 0.09)) s.lapse = rng.range(0.5, 1.5);
  let gx = 0, gy = 0, want = 0.35;
  if (b.exposed) {
    let near = 1e9;
    const steps = b.ready ? 12 : b.weak.length;
    for (let i = 0; i < steps; i++) {
      if (!b.ready && !b.weak[i]!.open) continue;
      body.at(b.ready ? (body.length * i) / 12 : b.weak[i]!.d - 1.5, p1);
      const d = (p1.x - s.x) ** 2 + (p1.y - s.y) ** 2;
      if (d < near) { near = d; gx = p1.x; gy = p1.y; }
    }
    if (near < 1e9) want = 1.4;
  }
  if (want < 1) { // keep a sensible distance and stay beside the body, ready for the next opening
    body.at(body.length * 0.6, p1);
    const a = datan2(s.y - p1.y, s.x - p1.x); gx = p1.x + dcos(a) * 8; gy = p1.y + dsin(a) * 8;
  }
  // Rings and turning arms are solved by position, not by reflex: head for the gap, or travel along between two arms.
  for (const h of r.hazards.items) {
    if (!h.alive || h.soft || h.t < 0.6 - 0.42 * k || s.lapse > 0) continue;
    if (h.kind === 'ring') {
      const d = Math.sqrt((s.x - h.x) ** 2 + (s.y - h.y) ** 2), R = h.r + h.grow * Math.max(0, h.t - h.warn);
      if (h.grow < 0 ? d > R + 1 : d < R - 1) continue;
      const me = datan2(s.y - h.y, s.x - h.x); let off = 9;
      for (let g = 0; g < h.gapN; g++) { const o = wrap(h.gapA + (2 * PI * g) / h.gapN - me); if (Math.abs(o) < Math.abs(off)) off = o; }
      const a = me + off, q = h.grow < 0 ? R + 3 : Math.max(d, 6);
      gx = h.x + dcos(a) * q; gy = h.y + dsin(a) * q; want = 2.4;
      break;
    }
    if (h.kind === 'line' && h.spin !== 0) {
      const me = datan2(s.y - h.y, s.x - h.x), d = Math.sqrt((s.x - h.x) ** 2 + (s.y - h.y) ** 2), dir = h.spin > 0 ? 1 : -1;
      const now = h.ang + h.spin * Math.max(0, h.t - h.warn), lead = wrap((me - now) * dir);
      // only the arm that is coming at us counts
      if (lead < 0 || lead > 2.2) continue;
      if (lead < 1.0) { const a = me + dir * 0.7, q = clamp(d, 5, 13); gx = h.x + dcos(a) * q; gy = h.y + dsin(a) * q; want = 2.2; }
    }
  }
  const to = datan2(gy - s.y, gx - s.x);
  let best = s.heading, top = -1e9;
  const blind = s.lapse > 0, wobble = (1 - k) * 0.5;
  for (let i = 0; i < 16; i++) {
    const a = -PI + (i * PI) / 8, turn = Math.abs(wrap(a - s.heading));
    let score = want * dcos(wrap(a - to)) - turn * 0.1 + rng.range(0, wobble);
    if (!blind) for (let t = 1; t <= 4; t++) {
      const time = t * 0.3, far = SNAKE.speed * Math.max(0, time - turn * 0.12);
      const x = s.x + dcos(a) * far, y = s.y + dsin(a) * far;
      if (x * x + y * y > (r.edge - 1) ** 2) score -= 0.5;
      for (const h of r.hazards.items) {
        if (!h.alive || h.t < 0.6 - 0.42 * k) continue;
        if (h.soft) { if (h.kind === 'line' && lineNear(h.x, h.y, h.ang, h.len, x, y) < h.w + s.radius + 0.8) score -= 1.1 * k; continue; }
        if (HazardPool.covers(h, x, y, s.radius * 0.7 + 0.5 * k, time)) score -= (5 - t) * 0.8;
      }
      if (!b.ready && !b.exposed && !body.hidden) { const dx = body.x - x, dy = body.y - y; if (dx * dx + dy * dy < (body.radius + s.radius + 1.6) ** 2) score -= 1.5; }
    }
    if (score > top) { top = score; best = a; }
  }
  s.desired = best;
  s.wantDash = top < -1.2 && k > 0.35 && rng.chance(k);
}
function lineNear(x: number, y: number, ang: number, len: number, px: number, py: number): number {
  const c = dcos(ang), s = dsin(ang), t = clamp((px - x) * c + (py - y) * s, 0, len);
  return Math.sqrt((px - x - c * t) ** 2 + (py - y - s * t) ** 2);
}
export const THINKS_PER_SECOND = TICK_RATE / 7;
