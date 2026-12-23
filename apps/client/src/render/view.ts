import * as THREE from 'three';
import { ARENA, BIOMES } from '@snake/content';
import { FoodKind, biomeVisit, type Round, type Snake, type Vec } from '@snake/sim';
import { buildBiome, type BiomeScene } from './biome.ts';
import { makeEnvironment } from './env.ts';
import { FoodRenderer } from './food.ts';
import { Fx } from './fx.ts';
import { QUALITY, type Quality, type QualityId } from './quality.ts';
import { SnakeRenderer } from './snakes.ts';
import { HazardRenderer } from './hazards.ts';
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
  private readonly hazards: HazardRenderer;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3); private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly crown: THREE.Object3D; private readonly golden: THREE.Object3D;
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
    this.hazards = new HazardRenderer(); this.scene.add(this.hazards.group);
    this.crown = makeCrown(); this.golden = makeGolden(); this.scene.add(this.crown, this.golden);
  }
  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  load(round: Viewable, seed: number): void {
    this.round = round;
    if (this.biome) { this.scene.remove(this.biome.group); this.biome.dispose(); }
    if (this.food) this.scene.remove(this.food.group);
    this.biome = buildBiome(BIOMES[round.biomeIndex]!.id, biomeVisit(round.world), this.quality, seed); this.scene.add(this.biome.group);
    const l = this.biome.look;
    this.food = new FoodRenderer(round.food.cap, l); this.scene.add(this.food.group);
    this.scene.background = new THREE.Color(l.table); this.scene.fog = new THREE.Fog(l.fog, 70, 170);
    this.sun.color.set(l.sun); this.sun.intensity = l.sunPower; this.hemi.color.set(l.sky); this.hemi.groundColor.set(l.bounce); this.hemi.intensity = l.ambient;
    this.ready = false; this.crownOwner = -1; this.shake = 0; this.punch = 0;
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
    this.time += dt;
    const me = r.snakes[this.focusId]!;
    // Camera: a high angle that backs off smoothly as you grow, with a little look-ahead.
    const lag = (1 - alpha) * me.moved, hx = me.x - Math.cos(me.heading) * lag, hy = me.y - Math.sin(me.heading) * lag;
    const boss = r.phase === 'boss' && r.boss && r.boss.snake.alive, narrow = Math.min(1, this.w / this.h);
    let goal = (17 + me.radius * 11) * (narrow < 0.8 ? 1.42 : 1.12);
    let tx = hx + Math.cos(me.heading) * (2.2 + me.radius), ty = hy + Math.sin(me.heading) * (2.2 + me.radius);
    if (boss) { goal = Math.max(goal, narrow < 0.8 ? 46 : 38); const b = r.boss!.snake; tx = hx * 0.72 + b.x * 0.2; ty = hy * 0.72 + b.y * 0.2; }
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
    this.food!.update(r.food, alpha, this.time, cx, cy, range + 3);
    this.biome!.update(this.time, dt, r.edge, r.zones, hx, hy);
    this.hazards.update(r, this.time, dt, alpha);
    this.updateTreasures(r, dt);
    this.fx.update(this.time);
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  private updateTreasures(r: Viewable, dt: number): void {
    const f = r.food, g = f.golden;
    this.golden.visible = g >= 0;
    if (g >= 0) { this.golden.position.set(f.x[g]!, 1.5 + Math.sin(this.time * 2.2) * 0.25, f.y[g]!); this.golden.rotation.y = this.time * 1.2; const s = Math.min(1, f.age[g]! * 2.5); this.golden.scale.setScalar(s * (f.kind[g] === FoodKind.golden ? 1 : 0)); }
    const k = r.kingId;
    if (k !== this.crownOwner) { this.crownOwner = k; this.crownDrop = 1; }
    this.crownDrop = Math.max(0, this.crownDrop - dt * 1.6);
    const s = k >= 0 ? r.snakes[k]! : null, on = !!s && s.alive && this.snakes.shown[k] === 1 && (r.phase === 'arena' || r.phase === 'countdown');
    this.crown.visible = on;
    if (!on) return;
    const t = 1 - this.crownDrop, fall = this.reduced ? 0 : t < 0.55 ? (1 - (t / 0.55) ** 2) * 7 : Math.abs(Math.sin((t - 0.55) * 14)) * 1.2 * (1 - t), R = s.radius, a = this.snakes.headA[k]!;
    this.crown.position.set(this.snakes.headX[k]! - Math.cos(a) * R * 0.55, this.snakes.headY[k]! + R * 0.98 + fall, this.snakes.headZ[k]! - Math.sin(a) * R * 0.55);
    this.crown.scale.setScalar(R * 0.92); this.crown.rotation.set(0, -a, 0.12 + Math.sin(this.time * 9) * 0.03, 'YZX');
  }
  get cameraX(): number { return this.cx; }
  get cameraY(): number { return this.cy; }
  get cameraDist(): number { return this.dist; }
  dispose(): void { this.snakes.dispose(); this.biome?.dispose(); this.renderer.dispose(); }
}
export const EDGE = ARENA.radius;
