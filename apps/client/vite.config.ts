import { defineConfig, mergeConfig } from 'vite';
import { base, root, title } from './vite.shared.ts';
export default defineConfig(({ command, mode }) => mergeConfig(base(command === 'serve' || mode === 'test'), {
  plugins: [title()],
  server: { host: true, port: 5173, proxy: { '/ws': { target: 'ws://localhost:8787', ws: true }, '/api': 'http://localhost:8787' } },
  build: { outDir: root + '../../dist/client', emptyOutDir: true },
}));
