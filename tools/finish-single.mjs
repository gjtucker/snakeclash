import { readFileSync, renameSync, rmSync, readdirSync, statSync } from 'node:fs';
const from = 'dist/single/index.html', to = 'dist/snake-clash.html', extra = readdirSync('dist/single').filter((f) => f !== 'index.html');
if (extra.length) { console.error('Not a single file, left over:', extra); process.exit(1); }
const html = readFileSync(from, 'utf8'), links = [...html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
if (links.length) { console.error('Points outside itself:', links); process.exit(1); }
renameSync(from, to); rmSync('dist/single', { recursive: true }); console.log(`${to}  ${(statSync(to).size / 1e6).toFixed(2)} MB`);
