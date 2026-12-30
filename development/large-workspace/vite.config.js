// The app as in vite.config.js, but it opens the large test workspace by itself. `--host` in the npm
// scripts also makes it reachable for a phone in the same network.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';

// Before the app's configuration reads it: a test build must never be taken for a release
process.env.SECRETARY_OUT_DIR = 'dist-large-workspace';
const { default: appConfig } = await import('../../vite.config.js');

export default defineConfig((env) => mergeConfig(appConfig(env), {
  root: fileURLToPath(new URL('../../', import.meta.url)),
  cacheDir: 'node_modules/.vite-large-workspace',
  plugins: [{
    name: 'open-large-workspace',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { path }) => (path.endsWith('app.html') ? {
        // Never talks to the real cloud
        html: html.replace(/<script src="js\/firebase-(bundle|config)\.js[^>]*><\/script>/g, ''),
        tags: [
          // The app must not open the vault of the last visit by itself, before the stand-in is ready
          { tag: 'script', children: "localStorage.removeItem('secretaryLocalSettings');", injectTo: 'head-prepend' },
          { tag: 'script', attrs: { type: 'module', src: '/development/large-workspace/open.js' }, injectTo: 'head' },
        ],
      } : html),
    },
  }],
  build: { target: 'es2022' },
  server: { port: 5180, strictPort: true, open: false },
  preview: { port: 5181, strictPort: true, open: false },
}));
