import * as THREE from 'three';
import { Snake } from '@snake/sim';
import { BladeRenderer, type BladeItem } from './blades.ts';
import { makeEnvironment } from './env.ts';
import { Fx } from './fx.ts';
import { QUALITY, type QualityId } from './quality.ts';
import { skinById } from './skins.ts';
import { SnakeRenderer } from './snakes.ts';
import { TrailRenderer, trailState } from './trails.ts';

/** Which trail and blade to show. Left out = the skin's own, null = none. */
export interface Dress { trail?: string | null; blade?: string | null }
export interface StillOptions extends Dress {
  /** page color behind the snake; left out = transparent with a soft shadow */
  backdrop?: number;
  /** close = only the head, for pickers and avatars */
  framing?: 'full' | 'head';
  /** moment of the animation in seconds */
  time?: number;
}
export interface PreviewOptions extends Dress { canvas?: HTMLCanvasElement; width?: number; height?: number; backdrop?: number; pixelRatio?: number }

type P = readonly [number, number];
/** Shop pose, tail to head, in body radii: one lazy S with the face toward the camera. */
const POSE: readonly P[] = [[3.9, -4.4], [1.2, -4.9], [-2.1, -4.3], [-3.7, -2.3], [-2.4, -0.5], [0.4, -0.35], [2.9, 0.15], [3.6, 1.9], [2.1, 3.25], [0.3, 3.55]];
const LENGTH = 21;
/** The moving preview: a shorter snake on a closed loop that never crosses itself. `wide` stretches the loop for wide stages. */
const LIVE_LENGTH = 17.5;
const loopAt = (a: number, wide: number, out: { x: number; y: number }): void => { const r = 3.75 * (1 + 0.17 * Math.sin(a * 3)); out.x = Math.cos(a) * r * wide; out.y = Math.sin(a) * r; };

/** One WebGL context for every preview and shop tile on the page: they are drawn here and copied out as pictures. */
class Studio {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene(); private readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 120);
  private readonly snakes: SnakeRenderer; private readonly blades: BladeRenderer;
  private readonly catcher: THREE.Mesh; private readonly mat: THREE.Mesh; private readonly paint: THREE.MeshStandardMaterial;
  private readonly gen = [0]; private readonly item: BladeItem = { slot: 0, blade: '', length: LENGTH, radius: 1, palette: skinById('pip').palette };
  private readonly items = [this.item]; private readonly tail = { x: 0, y: 0 };
  private w = 0; private h = 0; private lost = false;

  constructor(q: QualityId) {
    const quality = QUALITY[q];
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    const r = this.renderer; r.setPixelRatio(1); r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); r.domElement.addEventListener('webglcontextrestored', () => { this.lost = false; });
    this.scene.environment = makeEnvironment(r); this.scene.environmentIntensity = 0.75;
    const sun = new THREE.DirectionalLight(0xffe6be, 3); sun.position.set(-11, 21, -7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    const c = sun.shadow.camera; c.left = c.bottom = -10; c.right = c.top = 10; c.near = 4; c.far = 50;
    this.scene.add(sun, new THREE.HemisphereLight(0xdceaff, 0xc4a878, 0.95));
    const flat = new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2);
    this.catcher = new THREE.Mesh(flat, new THREE.ShadowMaterial({ color: 0x3a2413, opacity: 0.3 })); this.catcher.receiveShadow = true;
    this.paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.3 }); this.mat = new THREE.Mesh(flat, this.paint); this.mat.receiveShadow = true;
    this.snakes = new SnakeRenderer({ ...quality, shadow: 1024, rings: Math.max(72, quality.rings) }); this.blades = new BladeRenderer(this.snakes);
    this.scene.add(this.catcher, this.mat, this.snakes.group, this.blades.group);
  }
  /** Draws one snake and leaves the picture in `renderer.domElement`. False when the context is gone. */
  draw(s: Snake, face: Snapshot, w: number, h: number, o: StillOptions, dt: number, time: number): boolean {
    if (this.lost) return false;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); }
    const def = skinById(s.skin), f = this.snakes.faces[0]!, solid = o.backdrop !== undefined;
    this.gen[0] = face.gen; f.gen = face.gen; f.seed = 0.37; f.wave = face.wave; f.nextBlink = face.blink; f.nextTongue = face.tongue; f.lastHeading = s.heading; f.roll = 0;
    f.smile = 0.5; f.brow = 0; f.lookX = face.lookX; f.lookY = 0.1; f.jaw = 0;
    this.mat.visible = solid; this.catcher.visible = !solid; if (solid) this.paint.color.setHex(o.backdrop!);
    this.snakes.update([s], this.gen, { cx: 0, cy: 0, range: 60, king: -1, me: -1, time, dt, alpha: 1 });
    face.wave = f.wave;
    const blade = o.blade === undefined ? def.blade : o.blade, trail = o.trail === undefined ? def.trail : o.trail;
    this.item.blade = blade ?? ''; this.item.length = s.length; this.item.radius = s.radius; this.item.palette = def.palette; this.blades.update(this.items, blade ? 1 : 0, time);
    const wake = trail && dt > 0 ? (face.wake ??= makeWake()) : null;
    if (wake && trail) { s.at(s.length, this.tail); const t = this.tail, x = t.x, z = t.y; s.at(s.length - 0.6, this.tail); wake.trails.emit(trail, x, z, Math.atan2(t.y - z, t.x - x), s.radius, true, false, dt, face.trail); wake.fx.update(time); this.scene.add(wake.fx.mesh); }
    const aspect = w / h, cam = this.camera; cam.aspect = aspect;
    if (o.framing === 'head') { const x = this.snakes.headX[0]!, z = this.snakes.headZ[0]!; const k = def.silhouette >= 100 ? 1.5 : 1; cam.position.set(x, 13.5 * k, z + 9 * k); cam.lookAt(x, 0.9, z - 0.1); }
    else { const d = Math.max(1, 1.02 / aspect) * (dt > 0 ? 1.1 : 1), y = 21.8 * d, z = 14.9 * d; cam.position.set(0, y, z); cam.lookAt(0, 0.4, -0.2); }
    cam.updateProjectionMatrix(); this.renderer.render(this.scene, cam); if (wake) this.scene.remove(wake.fx.mesh);
    return true;
  }
}
interface Snapshot { gen: number; wave: number; blink: number; tongue: number; lookX: number; trail: { acc: number; n: number }; wake?: Wake }
/** Every live preview keeps its own particles, so they never turn up in another picture. */
interface Wake { fx: Fx; trails: TrailRenderer }
const makeWake = (): Wake => { const fx = new Fx(1); return { fx, trails: new TrailRenderer(fx) }; };
let studio: Studio | null = null, gens = 1;
const shared = (): Studio => (studio ??= new Studio('high'));

function newSnake(length: number): Snake { const s = new Snake(); s.id = 0; s.radius = 1; s.length = s.targetLength = length; s.presence = 1; s.alive = true; return s; }
let posed: Snake | null = null; const face: Snapshot = { gen: 0, wave: 2.2, blink: 2, tongue: 2, lookX: 0.1, trail: trailState() };
function shopPose(): Snake {
  if (posed) return posed;
  const s = newSnake(LENGTH), curve = new THREE.CatmullRomCurve3(POSE.map(([x, y]) => new THREE.Vector3(x, 0, y))), v = new THREE.Vector3();
  curve.getPointAt(0, v); const t = curve.getTangentAt(0); s.place(v.x, v.z, Math.atan2(t.z, t.x));
  for (let i = 1; i <= 400; i++) { curve.getPointAt(i / 400, v); s.moveTo(v.x, v.z); }
  curve.getTangentAt(1, t); s.heading = Math.atan2(t.z, t.x) - 0.55; s.moved = 0;
  return (posed = s);
}
/** Paints one posed frame of a skin into a 2D canvas (its own width and height). Cheap enough to call for a shop tile when it scrolls into view. */
export function renderSkinThumb(target: HTMLCanvasElement, id: string, o: StillOptions = {}): boolean {
  const g = target.getContext('2d'), st = shared(), s = shopPose(); s.skin = id;
  if (!g || !st.draw(s, { ...face }, target.width, target.height, o, 0, o.time ?? 1.7)) return false;
  g.clearRect(0, 0, target.width, target.height); g.drawImage(st.renderer.domElement, 0, 0); return true;
}

/** A live preview: the snake slithers round a loop, with its trail and blade. Any number of them share one WebGL context. */
export class SkinPreview {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D; private readonly s = newSnake(LIVE_LENGTH); private readonly o: PreviewOptions; private readonly ratio: number;
  private readonly face: Snapshot = { gen: ++gens, wave: 0, blink: 1.5, tongue: 1, lookX: 0, trail: trailState() };
  private raf = 0; private last = 0; private a = 0; private time = 0; private wide = 1.1; private readonly p = { x: 0, y: 0 };
  constructor(o: PreviewOptions = {}) {
    this.o = { ...o }; this.canvas = o.canvas ?? document.createElement('canvas'); this.ratio = o.pixelRatio ?? Math.min(2, window.devicePixelRatio || 1);
    this.g = this.canvas.getContext('2d')!; this.s.skin = 'pip'; this.resize(o.width ?? 320, o.height ?? 320);
  }
  /** CSS pixels. Wide stages get a wider lap. */
  resize(width: number, height: number): void {
    const c = this.canvas, w = Math.round(width * this.ratio), h = Math.round(height * this.ratio); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.wide = Math.max(1.1, Math.min(1.75, (width / Math.max(1, height)) * 0.95));
    const goal = this.a; this.a = goal - Math.PI * 2; loopAt(this.a, this.wide, this.p); this.s.place(this.p.x, this.p.y, 0); while (this.a < goal) this.walk(0.02);
    const x = this.s.x, y = this.s.y; this.walk(0.01); this.s.heading = Math.atan2(this.s.y - y, this.s.x - x);
  }
  setSkin(id: string, dress: Dress = {}): void { this.s.skin = id; this.o.trail = dress.trail; this.o.blade = dress.blade; }
  /** Draws the current moment once; use it instead of start() for reduced motion. */
  still(): boolean { return renderSkinThumb(this.canvas, this.s.skin, this.o); }
  start(): void {
    if (this.raf) return; this.last = performance.now(); const tick = (t: number): void => { this.raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t; this.frame(dt); }; this.raf = requestAnimationFrame(tick); }
  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }
  get running(): boolean { return this.raf !== 0; }
  /** One animation step; start() calls this by itself. */
  frame(dt: number): void {
    this.time += dt; const x = this.s.x, y = this.s.y; this.walk(dt * 0.62); this.s.moved = 0;
    const f = this.face; f.blink = f.blink < 0 ? 1.6 + Math.random() * 3 : f.blink - dt; f.tongue = f.tongue < 0 ? 2 + Math.random() * 3 : f.tongue - dt; f.lookX = Math.sin(this.time * 0.8) * 0.35;
    if (dt > 0) this.s.heading = Math.atan2(this.s.y - y, this.s.x - x);
    const st = shared(), c = this.canvas; if (c.width < 1 || c.height < 1 || !st.draw(this.s, f, c.width, c.height, this.o, dt, this.time)) return;
    this.g.clearRect(0, 0, c.width, c.height); this.g.drawImage(st.renderer.domElement, 0, 0);
  }
  private walk(da: number): void { const n = Math.max(1, Math.ceil(da / 0.02)); for (let i = 0; i < n; i++) { this.a += da / n; loopAt(this.a, this.wide, this.p); this.s.moveTo(this.p.x, this.p.y); } }
  dispose(): void { this.stop(); const w = this.face.wake; if (w) { w.fx.mesh.geometry.dispose(); (w.fx.mesh.material as THREE.Material).dispose(); this.face.wake = undefined; } }
}
