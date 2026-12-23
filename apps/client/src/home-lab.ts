/**
 * Dev page for worlds: draws single frames on request, so screenshots are cheap and repeatable.
 * home-lab.html?stages=3,2,1,0,1,2&world=1&skin=pip&live   the home map (live = keep animating)
 * window.__lab.arena({ biome, visit, seed, steps, at, size, edge }) shows an arena instead (used by tools/biomes).
 */
import { SKINS } from '@snake/content';
import { Round } from '@snake/sim';
import { HomeScene } from './render/home-scene.ts';
import type { QualityId } from './render/quality.ts';
import { GameView } from './render/view.ts';

interface ArenaShot { biome: number; visit?: number; seed?: number; steps?: number; /** where to look: a zone number, 'rim' + degrees, or a spot */ at?: number | string | [number, number]; size?: number; edge?: number; until?: 'boss'; time?: number; timer?: number; ice?: boolean }
const q = new URLSearchParams(location.search), canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const view = new GameView(canvas, (q.get('quality') as QualityId | null) ?? 'medium'), r = view.renderer;
let home: HomeScene | null = null, round: Round | null = null, time = Number(q.get('t') ?? 3);
const numbers = (s: string): number[] => s.split(',').map(Number);
/** The same free space the app leaves for its buttons. */
const inset = (): { top: number; right: number; bottom: number; left: number } => ({ top: 70, right: 0, bottom: innerHeight > innerWidth * 1.05 ? 250 : 130, left: 0 });

const lab = {
  renderer: r, view,
  get home(): HomeScene | null { return home; },
  /** Draws `n` frames of `dt` seconds. */
  frame(n = 1, dt = 0.1): void {
    for (let i = 0; i < n; i++) {
      time += dt;
      if (round) { view.resize(innerWidth, innerHeight); view.render(1, dt); } else if (home) { r.setSize(innerWidth, innerHeight, false); home.resize(innerWidth, innerHeight, inset()); r.info.reset(); home.render(time, dt); }
    }
  },
  arena(o: ArenaShot): void {
    const seed = o.seed ?? 3, world = (o.visit ?? 0) * 30 + 1 + o.biome * 5;
    round = new Round({ seed, world, mode: 'solo', players: [{ name: 'You', skin: q.get('skin') ?? 'pip', pilot: 0.9 }], botSkins: SKINS.map((s) => s.id), biome: o.biome, modifier: o.ice ? 'frost' : undefined, bossAt: o.until === 'boss' ? 700 : undefined });
    for (let i = 0; i < (o.steps ?? 700); i++) round.step([{ angle: Number.NaN, dash: false }]);
    const me = round.snakes[0]!; me.alive = true; if (o.size) me.setSize(o.size, true);
    let x = me.x, y = me.y;
    if (typeof o.at === 'number') { const z = round.zones[o.at % Math.max(1, round.zones.length)]; if (z) { x = z.x + z.r * 0.2; y = z.y + z.r * 0.95; if (o.timer !== undefined) z.timer = o.timer; } }
    else if (typeof o.at === 'string') { const a = (Number(o.at.slice(3)) * Math.PI) / 180, e = (o.edge ?? round.edge) - 5; x = Math.cos(a) * e; y = Math.sin(a) * e; }
    else if (o.at) [x, y] = o.at;
    if (o.at !== undefined) { me.place(x, y, -0.4); for (let i = 1; i <= 60; i++) { const h = -0.4 + Math.sin(i * 0.13) * 0.9; me.heading = h; me.moveTo(me.x + Math.cos(h) * 0.12, me.y + Math.sin(h) * 0.12); } }
    if (o.edge) round.edge = o.edge;
    if (o.ice) round.zones.push({ kind: 'ice', x: x + 5, y: y - 3, r: 3.4, angle: 0, timer: 0, life: 6 });
    view.time = o.time ?? 20; view.load(round, seed); lab.frame(1, 1); lab.frame(2, 0.6);
  },
  /** Draw calls and triangles of the world alone (the frame with it minus the frame without it). */
  cost(): string { const b = (view as unknown as { biome: { group: { visible: boolean } } }).biome.group, a = [r.info.render.calls, r.info.render.triangles]; b.visible = false; lab.frame(1, 0); const c = [r.info.render.calls, r.info.render.triangles]; b.visible = true; lab.frame(1, 0); const parts: string[] = []; (view as unknown as { biome: { group: { children: { visible: boolean; geometry?: { index: { count: number } | null; instanceCount?: number }; castShadow: boolean }[] } } }).biome.group.children.forEach((m, i) => { if (!m.geometry) return; const n = ((m.geometry.index?.count ?? 0) / 3) * (Number.isFinite(m.geometry.instanceCount) ? m.geometry.instanceCount! : 1); if (m.visible && n > 6000) parts.push(`${i}${m.castShadow ? 's' : ''}:${Math.round(n / 100) / 10}k`); }); console.warn(parts.join(' ')); return `world ${a[0]! - c[0]!} calls ${a[1]! - c[1]!} tris, whole ${a[0]} calls ${a[1]} tris`; },
  map(stages: number[], world: number, skin: string, t = 6): void { round = null; home ??= new HomeScene(r, view.quality); home.setMonuments(stages); home.setWorld(world); home.setSkin(skin); const draw = r.render; r.render = () => {}; lab.frame(Math.ceil(t / 0.1), 0.1); r.render = draw; lab.frame(2, 0.05); },
};
declare global { interface Window { __lab: typeof lab } }
window.__lab = lab;
if (!q.has('empty')) {
  const mock = document.querySelector('#mock')!; if (q.has('mock')) mock.className = 'on';
  if (q.has('biome')) lab.arena({ biome: Number(q.get('biome')), visit: Number(q.get('visit') ?? 0), seed: Number(q.get('seed') ?? 3) });
  else lab.map(numbers(q.get('stages') ?? '0,1,2,3,1,2'), Number(q.get('world') ?? 1), q.get('skin') ?? 'pip', 0.2);
  if (q.has('live')) { let last = performance.now(); const loop = (t: number): void => { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (round) for (let i = 0; i < 1; i++) round.step([{ angle: Number.NaN, dash: false }]); lab.frame(1, dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  canvas.addEventListener('pointerdown', (e) => { const hit = home?.pick(e.clientX, e.clientY); console.log(JSON.stringify(hit)); if (hit?.kind === 'monument') home!.celebrate(hit.biome); });
  addEventListener('resize', () => lab.frame(1, 0));
}
