import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Browser } from 'playwright';
/** The installed Chrome if there is one, else Playwright's own. */
export async function launch(): Promise<Browser> {
  const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'];
  const errors: string[] = [];
  for (const o of [{}, { executablePath: '/opt/pw-browsers/chromium' }, { channel: 'chrome' as const }]) {
    try { return await chromium.launch({ args, ...o }); } catch (e) { errors.push(String(e).split('\n')[0]!); }
  }
  throw new Error('No Chrome found. Install Google Chrome or run "npx playwright install chromium".\n' + errors.join('\n'));
}
export async function serve(port: number, mode = 'development'): Promise<{ url: string; stop: () => void }> {
  const p: ChildProcess = spawn('npx', ['vite', '--config', 'apps/client/vite.config.ts', '--port', String(port), '--strictPort', '--mode', mode], { stdio: 'pipe', detached: true });
  let out = ''; p.stdout!.on('data', (d) => { out += d; }); p.stderr!.on('data', (d) => { out += d; });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) return { url, stop: () => { try { process.kill(-p.pid!); } catch { /* already gone */ } } }; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('dev server did not start\n' + out);
}
