import * as THREE from 'three';
import { ARENA, BIOMES } from '@snake/content';
import { FoodKind, biomeVisit, bossOf, type Round, type Snake, type Vec } from '@snake/sim';
import { buildBiome, type BiomeScene } from './biome.ts';
import { makeEnvironment } from './env.ts';
import { FoodRenderer } from './food.ts';
import { Fx } from './fx.ts';
import { QUALITY, type Quality, type QualityId } from './quality.ts';
import { MAX_ROWS, SnakeRenderer } from './snakes.ts';
import { BladeRenderer, type BladeItem } from './blades.ts';
import { TrailRenderer, trailState } from './trails.ts';
import { packSkin } from './skins.ts';
import { ENTER_SECONDS, entranceFx, entranceProp, moveProp } from './show.ts';
import { HazardRenderer } from './hazards.ts';
import { BossView } from './boss-view.ts';
import { makeCrown, makeGolden } from './treasures.ts';

/** The parts of a Round the renderer reads. NetRound provides the same fields online. */
export type Viewable = Pick<Round, 'snakes' | 'gen' | 'food' | 'zones' | 'hazards' | 'edge' | 'kingId' | 'phase' | 'boss' | 'world' | 'biomeIndex' | 'modifier' | 'cfg'>;

const v3 = new THREE.Vector3();
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 1, 260);
  readonly fx: Fx;
  readonly snakes: SnakeRenderer;
  quality: Quality;
  time = 0;
  shake = 0; shakeScale = 1; reduced = false;
  /** 1 = normal; below 1 pushes in for special moments */
  punch = 0;
  focusId = 0;
  private biome: BiomeScene | null = null; private food: FoodRenderer | null = null;
  readonly hazards: HazardRenderer; readonly bosses: BossView;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3); private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private crown: THREE.Object3D; private readonly crowns = new Map<string, THREE.Object3D>(); private prop: THREE.Object3D | null = null; private readonly golden: THREE.Object3D;
  private crownDrop = 0; private crownOwner = -1;
  private cx = 0; private cy = 0; private dist = 30; private ready = false; private w = 1; private h = 1;
  private readonly foodSeen: Vec = { x: 0, y: 0 };
  round: Viewable | null = null;

  constructor(canvas: HTMLCanvasElement, q: QualityId) {
    this.quality = QUALITY[q];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality.antialias, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = this.quality.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.scene.environment = makeEnvironment(r); this.scene.environmentIntensity = 0.75;
    this.sun.castShadow = this.quality.shadow > 0; this.sun.shadow.mapSize.set(this.quality.shadow || 512, this.quality.shadow || 512); this.sun.shadow.radius = 4; this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.snakes = new SnakeRenderer(this.quality); this.scene.add(this.snakes.group);
    this.fx = new Fx(this.quality.particles); this.scene.add(this.fx.mesh);
    this.hazards = new HazardRenderer(this.quality.shadow > 0); this.scene.add(this.hazards.group);
    this.bosses = new BossView(this.snakes, this.fx, this.quality); this.scene.add(this.bosses.group);
    this.blades = new BladeRenderer(this.snakes, this.quality.shadow > 0); this.scene.add(this.blades.group); this.trails = new TrailRenderer(this.fx);
    this.crown = makeCrown(); this.crowns.set('classic', this.crown); this.golden = makeGolden(); this.scene.add(this.crown, this.golden);
  }
  resize(w: number, h: number): void {
    this.w = w; this.h = h; this.stale = false; if (this.drop) { this.drop = 0; this.camera.clearViewOffset(); }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * this.resolution);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  load(round: Viewable, seed: number): void {
    this.round = round; this.seed = seed;
    if (this.biome) { this.scene.remove(this.biome.group); this.biome.dispose(); }
    if (this.food) { this.scene.remove(this.food.group); this.food.dispose(); }
    this.snakes.act.on = false; this.dropProp(); this.fx.clear();
    this.biome = buildBiome(BIOMES[round.biomeIndex]!.id, biomeVisit(round.world), this.quality, seed, round.zones); this.scene.add(this.biome.group);
    const l = this.biome.look;
    this.food = new FoodRenderer(round.food.cap, l); this.scene.add(this.food.group);
    this.scene.background = new THREE.Color(l.table); this.scene.fog = new THREE.Fog(l.fog, 70, 170);
    this.sun.color.set(l.sun); this.sun.intensity = l.sunPower; this.hemi.color.set(l.sky); this.hemi.groundColor.set(l.bounce); this.hemi.intensity = l.ambient;
    this.ready = false; this.crownOwner = -1; this.shake = 0; this.punch = 0;
    const foe = round.cfg.boss ?? bossOf(round.world).id; this.bosses.prepare(foe); this.hazards.prepare(foe);
  }
  /** what a snake wears on top of its skin; null = just the skin */
  dress: (s: Snake) => { trail?: string | null; blade?: string | null } | null = () => null;
  private readonly blades: BladeRenderer; private readonly trails: TrailRenderer; private readonly tail = new Float32Array(6);
  private readonly worn: BladeItem[] = []; private readonly trailing = Array.from({ length: MAX_ROWS }, trailState);
  private resolution = 1; private seed = 1;
  /** Extra factor on the pixel ratio, for keeping frames short. */
  setResolution(k: number): void { this.resolution = k; this.stale = true; }
  /** Resizing wipes the picture, so a change made between two frames waits for the next one to be drawn. */
  private stale = false; private drop = 0;
  setQuality(q: QualityId): void {
    if (this.quality.id === q) return; this.quality = QUALITY[q]; const s = this.quality.shadow;
    this.renderer.shadowMap.enabled = s > 0; this.sun.castShadow = s > 0;
    if (s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true; });
    this.stale = true; if (this.round) this.load(this.round, this.seed);
  }
  addShake(k: number): void { this.shake = Math.min(1, this.shake + k * this.shakeScale); }

  /** Where a world point lands on screen, in CSS pixels. */
  project(x: number, y: number, z: number, out: { x: number; y: number; ok: boolean }): void {
    v3.set(x, y, z).project(this.camera);
    out.x = (v3.x * 0.5 + 0.5) * this.w; out.y = (-v3.y * 0.5 + 0.5) * this.h; out.ok = v3.z < 1;
  }
  private readonly lookForFood = (s: Snake): Vec | null => {
    const f = this.round!.food, g = f.grid, c = g.col(s.x + Math.cos(s.heading) * 3) + g.col(s.y + Math.sin(s.heading) * 3) * g.size, j = g.first[c]!;
    if (j < 0) return null;
    this.foodSeen.x = f.x[j]!; this.foodSeen.y = f.y[j]!; return this.foodSeen;
  };

  render(alpha: number, dt: number): void {
    const r = this.round; if (!r) return;
    if (this.stale) this.resize(this.w, this.h);
    this.time += dt;
    const me = r.snakes[this.focusId]!;
    // Camera: a high angle that backs off smoothly as you grow, with a little look-ahead.
    const lag = (1 - alpha) * me.moved, hx = me.x - Math.cos(me.heading) * lag, hy = me.y - Math.sin(me.heading) * lag;
    const boss = r.phase === 'boss' && r.boss && r.boss.snake.alive, narrow = Math.min(1, this.w / this.h);
    // On a phone held sideways the boss bar takes the top fifth, so the picture sits a little lower.
    const low = this.h <= 460, drop = low && (r.phase === 'boss' || r.phase === 'over') && r.boss ? Math.round(this.h * 0.09) : 0;
    if (drop !== this.drop) { this.drop = drop; if (drop) this.camera.setViewOffset(this.w, this.h, 0, -drop, this.w, this.h); else this.camera.clearViewOffset(); }
    let goal = (17 + me.radius * 11) * (narrow < 0.8 ? 1.42 : 1.12);
    let tx = hx + Math.cos(me.heading) * (2.2 + me.radius), ty = hy + Math.sin(me.heading) * (2.2 + me.radius);
    if (boss) {
      const b = r.boss!.snake, st = r.boss!.state, phone = narrow < 0.8, dx = Math.abs(b.x - hx), dy = Math.abs(b.y - hy);
      goal = Math.max(goal, phone ? 46 : 38); let w = 0.12;
      if (!b.hidden) {
        // Keep its face in the picture: back off while that helps, and lean toward it. When it is too far away for that, the player comes first.
        w = 0.44; goal = Math.min(phone ? 66 : 52, Math.max(goal, (dx + 6) / (0.52 * this.camera.aspect), (dy + 7) / 0.74));
      }
      if (st === 'enter') goal *= 1.2;
      const lx = goal * 0.23 * this.camera.aspect, ly = goal * 0.27;
      tx = Math.max(hx - lx, Math.min(hx + lx, hx * (1 - w) + b.x * w)); ty = Math.max(hy - ly, Math.min(hy + ly, hy * (1 - w) + b.y * w));
    }
    // Arriving and swallowing are the two moments to see both faces: aim between them and back off until they fit.
    if (r.boss && (boss ? r.boss.state === 'enter' || r.boss.ready : r.phase === 'over' && r.boss.state === 'gone')) {
      const b = r.boss.snake, dx = Math.abs(b.x - hx) + 7, dy = Math.abs(b.y - hy) + 9; tx = (hx + b.x) / 2; ty = (hy + b.y) / 2; goal = Math.min(narrow < 0.8 ? 80 : 60, Math.max(goal, dx / (0.48 * this.camera.aspect), dy / (low ? 0.6 : 0.72)));
    }
    if (r.phase === 'gate') goal *= 1.12;
    if (!this.ready) { this.cx = tx; this.cy = ty; this.dist = goal * 1.35; this.ready = true; }
    const k = 1 - Math.exp(-dt * 6);
    this.cx += (tx - this.cx) * k; this.cy += (ty - this.cy) * k; this.dist += (goal - this.dist) * (1 - Math.exp(-dt * 2.2));
    this.shake = Math.max(0, this.shake - dt * 1.9); this.punch *= Math.exp(-dt * 7);
    const s2 = this.reduced ? 0 : this.shake * this.shake * 1.5, d = this.dist * (1 - this.punch * 0.12), pitch = 0.98;
    const sx = Math.sin(this.time * 47) * s2, sy = Math.sin(this.time * 53 + 2) * s2;
    this.camera.position.set(this.cx + sx, Math.sin(pitch) * d + sy, this.cy + Math.cos(pitch) * d);
    this.camera.lookAt(this.cx + sx * 0.6, 0, this.cy - (narrow < 0.8 ? 1.5 : 0.5));
    const range = this.dist * 0.42 * Math.max(1, this.camera.aspect) + 6;
    const sun = this.biome!.look.sunDir;
    if (this.quality.shadow) {
      const S = range * 1.05, c = this.sun.shadow.camera; if (Math.abs(c.right - S) > 1) { c.left = c.bottom = -S; c.right = c.top = S; c.near = 10; c.far = 170; c.updateProjectionMatrix(); }
      // Snap the light to shadow texels so edges do not crawl while the camera moves.
      const tex = (2 * S) / this.quality.shadow; v3.set(Math.round(this.cx / tex) * tex, 0, Math.round(this.cy / tex) * tex);
    } else v3.set(this.cx, 0, this.cy);
    this.sun.target.position.copy(v3); this.sun.position.set(v3.x + sun[0] * 60, sun[1] * 60, v3.z + sun[2] * 60);

    const cx = this.cx, cy = this.cy - 2;
    this.snakes.update(r.snakes, r.gen, { cx, cy, range, king: r.kingId, me: this.focusId, time: this.time, dt, alpha, seesFood: this.lookForFood });
    this.wear(r, dt);
    this.food!.update(r.food, alpha, this.time, cx, cy, range + 3);
    this.biome!.update(this.time, dt, r.edge, r.zones, hx, hy, r.snakes, cx, cy, range);
    this.bosses.update(r, this.time, dt); this.hazards.update(r, this.time, dt, alpha);
    this.updateTreasures(r, dt); this.playAct(dt);
    this.fx.update(this.time);
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  /** Starts the entrance or victory pose a skin comes with. Nothing happens for skins without one. */
  perform(kind: 'enter' | 'pose', slot: number): void {
    const s = this.round?.snakes[slot], def = s && packSkin(s.skin).def, id = kind === 'enter' ? def?.entrance : def?.pose ?? 'bow'; if (!s || !def || !id || (this.reduced && kind === 'enter')) return;
    const a = this.snakes.act; a.on = true; a.kind = kind; a.slot = slot; a.id = id; a.t = 0; a.heading = s.heading; this.dropProp();
    if (kind === 'enter') { const c = [def.palette.a, def.palette.b, def.palette.c]; this.prop = entranceProp(id, c); if (this.prop) this.scene.add(this.prop); if (id !== 'comet' && id !== 'parachute') entranceFx(this.fx, id, s.x, s.y, c); }
  }
  private dropProp(): void { if (!this.prop) return; this.scene.remove(this.prop); const m = this.prop as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); this.prop = null; }
  private playAct(dt: number): void {
    const a = this.snakes.act; if (!a.on) return; const s = this.round!.snakes[a.slot]!, was = a.t; a.t += dt; if (a.kind !== 'enter') return;
    const land = a.id === 'comet' ? 0.88 : 1.35; if (was < land && a.t >= land && (a.id === 'comet' || a.id === 'parachute')) { const p = packSkin(s.skin).def.palette; entranceFx(this.fx, a.id, s.x, s.y, [p.a, p.b, p.c]); if (a.id === 'comet') this.addShake(0.7); }
    if (this.prop) moveProp(a.id, this.prop, a.t, a.id === 'parachute' ? this.snakes.headX[a.slot]! : s.x, this.snakes.headY[a.slot]!, a.id === 'parachute' ? this.snakes.headZ[a.slot]! : s.y, s.heading, s.radius);
    if (a.t > ENTER_SECONDS + 0.5) { a.on = false; this.dropProp(); }
  }
  /** Trails and blades of every snake in view: what `dress` says, else what the skin comes with. */
  private wear(r: Viewable, dt: number): void {
    let n = 0; const t = this.tail;
    for (let i = 0; i < r.snakes.length && i < MAX_ROWS; i++) {
      const s = r.snakes[i]!; if (!this.snakes.shown[i] || s.kind === 'boss' || s.kind === 'wave') continue;
      const def = packSkin(s.skin).def, d = this.dress(s), blade = d?.blade === undefined ? def.blade : d.blade, trail = d?.trail === undefined ? def.trail : d.trail;
      if (blade) { const it = (this.worn[n] ??= { slot: 0, blade: '', length: 1, radius: 1, palette: def.palette }); it.slot = i; it.blade = blade; it.length = s.length; it.radius = s.radius; it.palette = def.palette; n++; }
      if (trail && s.presence > 0.95 && this.snakes.bodyAt(i, 1, t)) this.trails.emit(trail, t[0]!, t[2]!, Math.atan2(t[5]!, t[4]!), s.radius, s.moved > 0.02, s.dashing, dt, this.trailing[i]!);
    }
    this.blades.update(this.worn, n, this.time);
  }
  private updateTreasures(r: Viewable, dt: number): void {
    const f = r.food, g = f.golden;
    this.golden.visible = g >= 0;
    if (g >= 0) { this.golden.position.set(f.x[g]!, 1.5 + Math.sin(this.time * 2.2) * 0.25, f.y[g]!); this.golden.rotation.y = this.time * 1.2; const s = Math.min(1, f.age[g]! * 2.5); this.golden.scale.setScalar(s * (f.kind[g] === FoodKind.golden ? 1 : 0)); }
    const k = r.kingId;
    if (k !== this.crownOwner) { this.crownOwner = k; this.crownDrop = 1; }
    this.crownDrop = Math.max(0, this.crownDrop - dt * 1.6);
    const s = k >= 0 ? r.snakes[k]! : null, on = !!s && s.alive && this.snakes.shown[k] === 1 && (r.phase === 'arena' || r.phase === 'countdown');
    this.crown.visible = false; if (!on) return;
    const style = packSkin(s.skin).def.crown ?? 'classic'; let cr = this.crowns.get(style); if (!cr) { cr = makeCrown(style); this.crowns.set(style, cr); this.scene.add(cr); } this.crown = cr; cr.visible = true;
    const t = 1 - this.crownDrop, fall = this.reduced ? 0 : t < 0.55 ? (1 - (t / 0.55) ** 2) * 7 : Math.abs(Math.sin((t - 0.55) * 14)) * 1.2 * (1 - t), R = s.radius, a = this.snakes.headA[k]!;
    this.crown.position.set(this.snakes.headX[k]! - Math.cos(a) * R * 0.55, this.snakes.headY[k]! + R * 0.98 + fall, this.snakes.headZ[k]! - Math.sin(a) * R * 0.55);
    this.crown.scale.setScalar(R * 0.92); this.crown.rotation.set(0, -a, 0.12 + Math.sin(this.time * 9) * 0.03, 'YZX');
  }
  get cameraX(): number { return this.cx; }
  get cameraY(): number { return this.cy; }
  get cameraDist(): number { return this.dist; }
  dispose(): void { this.snakes.dispose(); this.blades.dispose(); this.biome?.dispose(); this.renderer.dispose(); }
}
export const EDGE = ARENA.radius;
