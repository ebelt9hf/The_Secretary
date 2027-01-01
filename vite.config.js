import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import fs from 'fs';
import { keepNoteSession } from './development/keep-note-session.js';

// The large test workspace builds the app into a folder of its own
const OUT_DIR = process.env.SECRETARY_OUT_DIR || 'dist';

function preservePwaAssetsPlugin() {
  const MANIFEST_PLACEHOLDER = '<!-- __VITE_PWA_MANIFEST_PLACEHOLDER__ -->';
  const ICON_PLACEHOLDER = '<!-- __VITE_PWA_ICON_PLACEHOLDER__ -->';
  const APPLE_ICON_PLACEHOLDER = '<!-- __VITE_PWA_APPLE_ICON_PLACEHOLDER__ -->';

  return [
    {
      name: 'preserve-pwa-assets-pre',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html
            .replace(/<link\s+rel=["']manifest["'][^>]*>/i, MANIFEST_PLACEHOLDER)
            .replace(/<link\s+rel=["']icon["'][^>]*>/i, ICON_PLACEHOLDER)
            .replace(/<link\s+rel=["']apple-touch-icon["'][^>]*>/i, APPLE_ICON_PLACEHOLDER);
        }
      }
    },
    {
      name: 'preserve-pwa-assets-post',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html
            .replace(MANIFEST_PLACEHOLDER, '<link rel="manifest" href="./manifest.webmanifest">')
            .replace(ICON_PLACEHOLDER, '<link rel="icon" type="image/svg+xml" href="./icon.svg">')
            .replace(APPLE_ICON_PLACEHOLDER, '<link rel="apple-touch-icon" href="./icon-192.png">');
        }
      },
      closeBundle() {
        const assetsDir = resolve(__dirname, `${OUT_DIR}/assets`);
        if (fs.existsSync(assetsDir)) {
          const files = fs.readdirSync(assetsDir);
          for (const file of files) {
            if (file.startsWith('manifest-') && file.endsWith('.webmanifest')) {
              try { fs.unlinkSync(resolve(assetsDir, file)); } catch (e) {}
            }
          }
        }
      }
    }
  ];
}

function cleanDistAssets() {
  return {
    name: 'clean-dist-assets',
    apply: 'build',
    buildStart() {
      // Files that were removed from the project must not stay in the next release
      for (const folder of ['assets', 'js', 'css']) {
        fs.rmSync(resolve(__dirname, OUT_DIR, folder), { recursive: true, force: true });
      }
    }
  };
}

function copyStaticAssets() {
  return {
    name: 'copy-static-assets',
    closeBundle() {
      if (fs.existsSync('js')) {
        fs.cpSync('js', `${OUT_DIR}/js`, { recursive: true });
      }
      if (fs.existsSync('css')) {
        fs.cpSync('css', `${OUT_DIR}/css`, { recursive: true });
      }
      const assetsDir = `${OUT_DIR}/assets`;
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }
      if (fs.existsSync('icon.svg')) {
        fs.copyFileSync('icon.svg', `${OUT_DIR}/icon.svg`);
        fs.copyFileSync('icon.svg', `${OUT_DIR}/assets/icon.svg`);
      }
      if (fs.existsSync('icon-192.png')) {
        fs.copyFileSync('icon-192.png', `${OUT_DIR}/icon-192.png`);
        fs.copyFileSync('icon-192.png', `${OUT_DIR}/assets/icon-192.png`);
      }
      if (fs.existsSync('icon-512.png')) {
        fs.copyFileSync('icon-512.png', `${OUT_DIR}/icon-512.png`);
        fs.copyFileSync('icon-512.png', `${OUT_DIR}/assets/icon-512.png`);
      }
      if (fs.existsSync('manifest.webmanifest')) {
        fs.copyFileSync('manifest.webmanifest', `${OUT_DIR}/manifest.webmanifest`);
      }
      if (fs.existsSync('sw.js')) {
        fs.copyFileSync('sw.js', `${OUT_DIR}/sw.js`);
      }
      if (fs.existsSync(`${OUT_DIR}/app.html`)) {
        fs.copyFileSync(`${OUT_DIR}/app.html`, `${OUT_DIR}/index.html`);
      }
    }
  };
}

function devAppHtmlRewrite() {
  return {
    name: 'dev-app-html-rewrite',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/' || req.url === '/index.html') {
          req.url = '/app.html';
        }
        next();
      });
    }
  };
}

// Vite puts one script of its own into the page during development. This lets exactly that script
// through, so development and the browser tests run under the same strict policy as the released app.
const DEV_SCRIPT_NONCE = 'vite-dev';

function allowViteDevScript() {
  return {
    name: 'allow-vite-dev-script',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(/(script-src(?:-elem)? 'self')/g, `$1 'nonce-${DEV_SCRIPT_NONCE}'`);
    }
  };
}

export default defineConfig(({ command }) => ({
  root: '.',
  base: './',
  plugins: [react(), keepNoteSession(), cleanDistAssets(), ...preservePwaAssetsPlugin(), copyStaticAssets(), devAppHtmlRewrite(), allowViteDevScript()],
  html: command === 'serve' ? { cspNonce: DEV_SCRIPT_NONCE } : {},
  build: {
    outDir: OUT_DIR,
    emptyOutDir: false,
    rolldownOptions: {
      input: {
        main: resolve(__dirname, 'app.html'),
        noteWindow: resolve(__dirname, 'note-window.html'),
        secretaryWindow: resolve(__dirname, 'secretary-window.html')
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'react-modals', test: /src[\\/]components[\\/]modals[\\/]/, priority: 20 },
            { name: 'react-editors', test: /src[\\/]components[\\/](note-editor|todo-editor|daily-review)[\\/]/, priority: 20 },
            { name: 'react-prefs', test: /src[\\/]components[\\/]prefs[\\/]/, priority: 20 },
            { name: 'react-ui', test: /src[\\/]components[\\/]ui[\\/]/, priority: 15 },
          ]
        }
      }
    }
  },
  server: {
    port: 5173,
    open: '/app.html'
  }
}));
