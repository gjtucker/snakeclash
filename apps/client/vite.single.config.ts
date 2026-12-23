import { defineConfig, mergeConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { base, root, title } from './vite.shared.ts';
/** Everything in one HTML file that plays from a double click, without a server. */
export default defineConfig(mergeConfig(base(false), {
  plugins: [title(), viteSingleFile({ removeViteModuleLoader: true })], publicDir: false,
  build: { outDir: root + '../../dist/single', emptyOutDir: true, assetsInlineLimit: 100_000_000 },
}));
