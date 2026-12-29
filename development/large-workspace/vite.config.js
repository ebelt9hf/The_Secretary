// The app as in vite.config.js, but it opens the large test workspace by itself. `--host` in the npm
// script also makes it reachable for a phone in the same network.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import appConfig from '../../vite.config.js';

export default defineConfig((env) => mergeConfig(appConfig(env), {
  root: fileURLToPath(new URL('../../', import.meta.url)),
  cacheDir: 'node_modules/.vite-large-workspace',
  plugins: [{
    name: 'open-large-workspace',
    transformIndexHtml: () => [{
      tag: 'script',
      attrs: { type: 'module', src: '/development/large-workspace/open.js' },
      injectTo: 'body',
    }],
  }],
  server: { port: 5180, strictPort: true, open: false },
}));
