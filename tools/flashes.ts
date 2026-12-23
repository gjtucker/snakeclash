/**
 * Counts flashes in the drawn picture, after WCAG 2.3.1: a flash is a pair of opposite changes of relative luminance of at least 0.1 with the darker side below 0.8.
 * It is a problem when a quarter of the picture flashes more than three times within one second. npx tsx tools/flashes.ts
 */
import { launch, serve } from './browser.ts';
const s = await serve(), b = await launch(); let failed = false;
const CASES = [...['dunehorn', 'vitrelle', 'briar', 'mainspring', 'galehusk', 'cindermaw'].map((x) => [x, `state=boss&autoplay=0.9&seed=6&q=1&boss=${x}&world=3`]), ['coils and devouring', 'state=round&autoplay=0.9&seed=4&world=1&seconds=20'], ['Crown Arena', 'state=arena&autoplay=0.9&seed=4&seconds=20']] as const;
for (const [name, q] of CASES) {
  const p = await b.newPage({ viewport: { width: 256, height: 384 } }); await p.goto(`${s.url}?rich&quality=low&freeze&${q}`); await p.waitForFunction('window.__game && window.__game.r');
  const [worst, share, frames] = (await p.evaluate(`(() => { const g = window.__game, gl = g.view.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), N = 12, lin = (v) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, T = Array.from({ length: 256 }, (_, i) => lin(i));
    const ext = new Float64Array(N * N), dir = new Int8Array(N * N), hits = Array.from({ length: N * N }, () => []); let worst = 0, share = 0, f = 0;
    for (; f < 900; f++) { g.advance(1); g.view.render(1, 1 / 30); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); const sum = new Float64Array(N * N), n = new Float64Array(N * N);
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4, c = ((y * N / H) | 0) * N + ((x * N / W) | 0); sum[c] += 0.2126 * T[px[i]] + 0.7152 * T[px[i + 1]] + 0.0722 * T[px[i + 2]]; n[c]++; }
      let many = 0; for (let c = 0; c < N * N; c++) { const v = sum[c] / n[c]; if (!f) { ext[c] = v; continue; } const d = v - ext[c];
        if (Math.abs(d) >= 0.1 && Math.min(v, ext[c]) < 0.8 && Math.sign(d) !== dir[c]) { dir[c] = Math.sign(d); hits[c].push(f); ext[c] = v; } else if (Math.sign(d) === dir[c]) ext[c] = v;
        while (hits[c].length && hits[c][0] <= f - 30) hits[c].shift(); const k = Math.floor(hits[c].length / 2); worst = Math.max(worst, k); if (k > 3) many++; } share = Math.max(share, many / (N * N)); if (g.r.phase === 'over' && f > 300) break; }
    return [worst, share, f]; })()`)) as number[];
  if (share! >= 0.25) failed = true; console.log(`${name.padEnd(20)} ${(frames! / 30).toFixed(0)} s: most flashes in a second in any spot ${worst}; share of the picture over three a second ${(100 * share!).toFixed(1)}% (limit 25%)`); await p.close();
}
await b.close(); s.stop(); process.exit(failed ? 1 : 0);
