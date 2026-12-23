// Runs every check side by side and prints one line each. npm run verify
import { spawn } from 'node:child_process';
const JOBS = [
  ['Types', 'npx tsc -p tsconfig.json --noEmit'], ['Lint', 'npx eslint .'], ['Unit tests', 'npx vitest run --reporter=dot'], ['Determinism', 'npx tsx tools/determinism.ts'],
  ['Economy', 'npx tsx tools/economy/run.ts 40 --strict'], ['Skins', 'npx tsx tools/skins/check.ts'], ['Riddles', 'npx tsx tools/check-riddles.ts'],
];
const t0 = Date.now(), wide = Number(process.env.JOBS ?? 4), todo = [...JOBS]; let bad = 0;
const run = ([name, cmd]) => new Promise((ok) => { const t = Date.now(); let out = ''; const p = spawn(cmd, { shell: true, env: { ...process.env, FORCE_COLOR: '0' } }); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('exit', (c) => { const s = ((Date.now() - t) / 1000).toFixed(1).padStart(5), lines = out.trim().split('\n').filter((l) => l.trim()); if (c) bad++; const last = name === 'Unit tests' ? lines.find((l) => /^\s*Tests /.test(l))?.trim() ?? '' : lines.at(-1) ?? ''; console.log(`${c ? 'FAIL' : 'ok  '} ${name.padEnd(12)} ${s}s  ${c ? '' : last.slice(0, 110)}`); if (c || name === 'Economy') console.log(lines.slice(-(c ? 60 : 11)).map((l) => '     ' + l).join('\n')); ok(); }); });
await Promise.all(Array.from({ length: wide }, async () => { for (let j = todo.shift(); j; j = todo.shift()) await run(j); }));
console.log(`${bad ? `${bad} CHECKS FAILED` : 'All checks passed'} in ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(bad ? 1 : 0);
