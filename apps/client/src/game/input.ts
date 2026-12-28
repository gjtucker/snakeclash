import type { PlayerInput } from '@snake/sim';

export interface KeyMap { up: string; down: string; left: string; right: string; dash: string }
export const DEFAULT_KEYS: KeyMap = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', dash: 'Space' };

/** Turns touch, mouse, keyboard and gamepad into one {angle, dash}. Angles use the sim's axes: 0 = right, +90 degrees = down the screen. */
export class Input {
  readonly out: PlayerInput = { angle: Number.NaN, dash: false };
  keys: KeyMap = { ...DEFAULT_KEYS };
  /** where the player's head is on screen: the mouse steers relative to it */
  headX = 0; headY = 0;
  enabled = false;
  /** drives the thumb ring of the HUD */
  readonly stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
  lastDevice: 'touch' | 'mouse' | 'keys' | 'pad' = 'mouse';
  private readonly held = new Set<string>();
  private touchId = -1; private touchDash = false; private buttonDash = false; private mouseDash = false; private mx = 0; private my = 0; private mouse = false; private idle = 0;
  constructor(target: HTMLElement) {
    target.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        this.lastDevice = 'touch';
        if (this.touchId < 0) { this.touchId = e.pointerId; const s = this.stick; s.on = true; s.x = e.clientX; s.y = e.clientY; s.dx = s.dy = 0; } else this.touchDash = true;
      } else { this.lastDevice = 'mouse'; this.mouse = true; this.mx = e.clientX; this.my = e.clientY; if (e.button === 0) this.mouseDash = true; }
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerId === this.touchId) {
        const s = this.stick; s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
        const d = Math.hypot(s.dx, s.dy), max = 56;
        // The ring trails the thumb, so turning back never needs a long swipe.
        if (d > max) { s.x += (s.dx / d) * (d - max); s.y += (s.dy / d) * (d - max); s.dx *= max / d; s.dy *= max / d; }
        if (d > 9) this.out.angle = Math.atan2(s.dy, s.dx);
      } else if (e.pointerType === 'mouse') { this.mouse = true; this.lastDevice = 'mouse'; this.mx = e.clientX; this.my = e.clientY; }
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerId === this.touchId) { this.touchId = -1; this.stick.on = false; this.touchDash = false; } else if (e.pointerType === 'mouse') this.mouseDash = false; else this.touchDash = false;
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => { this.held.add(e.code); if (this.enabled && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => { this.held.clear(); this.mouseDash = this.touchDash = this.buttonDash = false; });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindDashButton(b: HTMLElement): void {
    b.addEventListener('pointerdown', (e) => { this.buttonDash = true; if (e.pointerType === 'touch') this.lastDevice = 'touch'; e.stopPropagation(); e.preventDefault(); });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(n, () => { this.buttonDash = false; });
  }
  reset(): void { this.idle = 0; this.out.angle = Number.NaN; this.out.dash = false; this.touchId = -1; this.stick.on = false; this.mouseDash = this.touchDash = this.buttonDash = false; this.held.clear(); }
  /** True once somebody who steers by touch has left the screen alone for `limit` seconds. */
  untouched(dt: number, limit: number): boolean {
    this.idle = this.lastDevice !== 'touch' || this.touchId >= 0 || this.touchDash || this.buttonDash ? 0 : this.idle + dt;
    return this.idle > limit;
  }
  poll(): PlayerInput {
    const k = this.held, m = this.keys;
    const x = (k.has(m.right) || k.has('ArrowRight') ? 1 : 0) - (k.has(m.left) || k.has('ArrowLeft') ? 1 : 0);
    const y = (k.has(m.down) || k.has('ArrowDown') ? 1 : 0) - (k.has(m.up) || k.has('ArrowUp') ? 1 : 0);
    let dash = this.touchDash || this.buttonDash || this.mouseDash || k.has(m.dash) || k.has('ShiftLeft') || k.has('ShiftRight');
    if (x || y) { this.out.angle = Math.atan2(y, x); this.lastDevice = 'keys'; this.mouse = false; }
    else if (this.mouse && this.lastDevice === 'mouse') { const dx = this.mx - this.headX, dy = this.my - this.headY; if (dx * dx + dy * dy > 400) this.out.angle = Math.atan2(dy, dx); }
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
      if (ax * ax + ay * ay > 0.12) { this.out.angle = Math.atan2(ay, ax); this.lastDevice = 'pad'; }
      if (p.buttons[0]?.pressed || (p.buttons[7]?.value ?? 0) > 0.3) dash = true;
    }
    this.out.dash = dash;
    return this.out;
  }
}
