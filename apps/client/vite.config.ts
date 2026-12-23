import { defineConfig, mergeConfig } from 'vite';
import { base, pwa, root, title } from './vite.shared.ts';
export default defineConfig(({ command, mode }) => mergeConfig(base(command === 'serve' || mode === 'test'), {
  plugins: [title(), ...(mode === 'test' ? [] : [pwa()])],
  server: { host: true, port: 5173, proxy: { '/ws': { target: 'ws://localhost:8787', ws: true }, '/api': 'http://localhost:8787' } },
  build: { outDir: root + '../../dist/client', emptyOutDir: true },
}));
