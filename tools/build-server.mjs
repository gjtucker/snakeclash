// Bundles the server with everything it needs into dist/server/main.mjs: node dist/server/main.mjs is all it takes to run it.
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url)), out = root + 'dist/server/main.mjs';
await build({
  absWorkingDir: root, entryPoints: ['apps/server/src/main.ts'], outfile: out, bundle: true, platform: 'node', target: 'node22', format: 'esm', minifySyntax: true, legalComments: 'eof',
  // ws is CommonJS and asks for these two small native helpers only if they happen to be there.
  external: ['bufferutil', 'utf-8-validate'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
console.log(`dist/server/main.mjs  ${(statSync(out).size / 1024).toFixed(0)} KB`);
