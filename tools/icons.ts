/** Paints the app icons from icon.svg. npx tsx tools/icons.ts */
import { readFileSync } from 'node:fs';
import { launch } from './browser.ts';
const b = await launch(), svg = readFileSync('apps/client/public/icon.svg', 'utf8');
for (const s of [192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`); await p.screenshot({ path: `apps/client/public/icon-${s}.png` }); }
await b.close();
