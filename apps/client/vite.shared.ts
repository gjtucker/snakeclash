import { fileURLToPath } from 'node:url';
import type { Plugin, UserConfig } from 'vite';
import { GAME_TITLE } from '../../packages/content/src/title.ts';
export const root = fileURLToPath(new URL('.', import.meta.url));
export const title = (): Plugin => ({ name: 'game-title', transformIndexHtml: (html) => html.replaceAll('%GAME_TITLE%', GAME_TITLE) });
/** Test hooks (URL options, window.__game) exist only when this is true: dev server and `--mode test` builds. */
export const base = (hooks: boolean): UserConfig => ({ root, define: { __HOOKS__: JSON.stringify(hooks) }, build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 } });
