import type { Dress, SkinPreview } from '../render/skin-preview.ts';
type Kit = typeof import('../render/skin-preview.ts');
/** Skin pictures for menus. The renderer behind them loads the first time a menu needs it. */
export class Previews {
  private kit: Kit | null = null; private loading: Promise<Kit> | null = null; private live: SkinPreview | null = null;
  private readonly queue: { id: string; c: HTMLCanvasElement; framing: 'full' | 'head' }[] = []; private busy = false; private readonly done = new Map<string, ImageBitmap>();
  private load(): Promise<Kit> { return (this.loading ??= import('../render/skin-preview.ts').then((m) => (this.kit = m))); }
  /** A still of a skin, painted when its tile scrolls into view, two per frame so menus stay quick. */
  still(id: string, size = 104, framing: 'full' | 'head' = 'full'): HTMLCanvasElement {
    const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = c.height = Math.round(size * k); c.className = 'thumb';
    const had = this.done.get(id + framing + c.width); if (had) { c.getContext('2d')!.drawImage(had, 0, 0); return c; }
    const see = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; see.disconnect(); this.queue.push({ id, c, framing }); void this.load().then(() => this.work()); }, { rootMargin: '160px' }); see.observe(c); return c;
  }
  private work(): void {
    if (this.busy) return; this.busy = true;
    const step = (): void => {
      for (let i = 0; i < 2; i++) {
        const j = this.queue.shift(); if (!j) { this.busy = false; return; }
        if (!j.c.isConnected || !this.kit!.renderSkinThumb(j.c, j.id, { framing: j.framing })) continue;
        const key = j.id + j.framing + j.c.width; void createImageBitmap(j.c).then((b) => { this.done.set(key, b); if (this.done.size > 220) { const old = this.done.keys().next().value!; this.done.get(old)!.close(); this.done.delete(old); } });
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** Puts the one moving preview into `box`. */
  stage(id: string, box: HTMLElement, w: number, h: number, dress: Dress = {}, calm = false): void {
    void this.load().then((m) => { const p = (this.live ??= new m.SkinPreview()); w = Math.min(w, box.clientWidth || w); h = Math.min(h, box.clientHeight > 60 ? box.clientHeight : h); p.resize(w, h); p.canvas.className = 'live'; p.canvas.style.width = w + 'px'; p.canvas.style.height = h + 'px'; box.append(p.canvas); p.setSkin(id, dress); if (calm) p.frame(0.4); else p.start(); });
  }
  pause(): void { this.live?.stop(); }
}
