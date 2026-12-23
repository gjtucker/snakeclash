/** Pictures of entrances, victory poses, devour effects and crowns. npx tsx tools/acts.ts */
import { launch, serve } from './browser.ts';
const s = await serve(), b = await launch(), p = await b.newPage({ viewport: { width: 460, height: 400 } });
const go = async (skin: string, code: string, name: string): Promise<void> => { await p.goto(`${s.url}?rich&state=round&seed=5&world=1&quality=medium&skin=${skin}&freeze`); await p.waitForFunction('window.__game && window.__game.r'); await p.evaluate(`(() => { const v = window.__game.view, me = window.__game.r.snakes[0]; document.querySelector('.hud').style.display = 'none'; ${code} })()`); await p.waitForTimeout(60); await p.screenshot({ path: `artifacts/shots/act-${name}.png` }); };
// The page keeps drawing, so stop its own loop and draw exact moments instead.
const at = (kind: string, t: number): string => `window.requestAnimationFrame = () => 0; v.render(1, 0.016); v.perform('${kind}', 0); for (let i = 0; i < ${Math.round(t * 60)}; i++) v.render(1, 1 / 60);`;
for (const [skin, t] of [['wobble', 0.8], ['branch', 0.8], ['beacon', 0.7], ['merrygo', 0.8], ['dipper', 0.5], ['piece', 0.75]] as const) await go(skin, at('enter', t), 'in-' + skin);
for (const skin of ['fanclub', 'dipper', 'piece', 'loudpaper', 'wobble', 'beacon', 'latecuckoo', 'moonlanding']) await go(skin, `me.setSize(500); for (let i = 0; i < 40; i++) window.__game.advance(1); window.__game.r.kingId = 0; ${at('pose', 1.2)}`, 'pose-' + skin);
await b.close(); s.stop();
