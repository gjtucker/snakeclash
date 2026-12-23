/** Where the triangles go: draws one frame with parts hidden in turn. npx tsx tools/tris.ts [query] */
import { launch, serve } from './browser.ts';
const s = await serve(), b = await launch();
for (const [n, size] of [['phone', { width: 390, height: 844 }], ['desk', { width: 1280, height: 720 }]] as const) {
  const p = await b.newPage({ viewport: size }); await p.goto(s.url + (process.argv[2] ?? '?rich&state=round&autoplay=0.6&seed=4&world=3&quality=medium&freeze')); await p.waitForFunction('window.__game && window.__game.r'); await p.waitForTimeout(1500);
  console.log(n, await p.evaluate(`(() => { const v = window.__game.view, i = v.renderer.info, out = {}; i.autoReset = false; const d = () => { i.reset(); v.renderer.render(v.scene, v.camera); return i.render.triangles; }; const all = d(); out.all = all; out.calls = i.render.calls; v.sun.castShadow = false; v.renderer.shadowMap.needsUpdate = true; out.noShadow = d(); v.sun.castShadow = true; const rows = []; v.scene.traverse((m) => { if (!m.isMesh || !m.visible) return; m.visible = false; const t = all - d(); m.visible = true; if (t > 3000) rows.push([t, m.name || m.parent?.name || m.type, m.count ?? 1, (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, m.castShadow]); }); out.rows = rows.sort((a, b) => b[0] - a[0]).slice(0, 22).map((r) => r.join(' ')); return out; })()`));
}
await b.close(); s.stop();
