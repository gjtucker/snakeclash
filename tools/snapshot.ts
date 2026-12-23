/** Builds a frozen copy with test hooks, for reviewers. npx tsx tools/snapshot.ts <dir> */
import { build } from 'vite';
import { base, title } from '../apps/client/vite.shared.ts';
await build({ ...base(true), configFile: false, logLevel: 'error', plugins: [title()], build: { target: 'es2022', outDir: process.argv[2]!, emptyOutDir: true, reportCompressedSize: false } });
