import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/figtree/wght.css';
import './ui/style.css';
import './ui/menus.css';
import { GAME_TITLE } from '@snake/content';
import { GameAudio } from './audio/index.ts';
import { App } from './app/app.ts';
import { SaveStore, safeStorage } from './save/store.ts';

document.title = GAME_TITLE;
const canvas = document.querySelector<HTMLCanvasElement>('#view')!, ui = document.querySelector<HTMLElement>('#ui')!;
function begin(): void {
  const app = new App(canvas, ui, new GameAudio(), new SaveStore(safeStorage()));
  let last = performance.now();
  const loop = (t: number): void => { requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; app.frame(t / 1000, dt); };
  if (__HOOKS__) void import('./app/hooks.ts').then((m) => { m.install(app); requestAnimationFrame(loop); }); else { app.start(); requestAnimationFrame(loop); }
}
try { begin(); } catch (e) {
  // No WebGL2: say so instead of showing an empty page.
  console.warn(e); ui.innerHTML = '<div class="nogl"><h1></h1><p>This browser cannot draw the game. Try a newer browser, or turn on hardware graphics.</p></div>'; ui.querySelector('h1')!.textContent = GAME_TITLE;
}
if (__PWA__ && 'serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* private windows: the game still works online */ }); });
