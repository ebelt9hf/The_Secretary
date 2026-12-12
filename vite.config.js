import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import fs from 'fs';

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
        const assetsDir = resolve(__dirname, 'dist/assets');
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
    buildStart() {
      const assetsDir = resolve(__dirname, 'dist/assets');
      if (fs.existsSync(assetsDir)) {
        fs.rmSync(assetsDir, { recursive: true, force: true });
      }
    }
  };
}

function copyStaticAssets() {
  return {
    name: 'copy-static-assets',
    closeBundle() {
      if (fs.existsSync('js')) {
        fs.cpSync('js', 'dist/js', { recursive: true });
      }
      if (fs.existsSync('css')) {
        fs.cpSync('css', 'dist/css', { recursive: true });
      }
      const assetsDir = 'dist/assets';
      if (!fs.existsSync(assetsDir)) {
        fs.mkdirSync(assetsDir, { recursive: true });
      }
      if (fs.existsSync('icon.svg')) {
        fs.copyFileSync('icon.svg', 'dist/icon.svg');
        fs.copyFileSync('icon.svg', 'dist/assets/icon.svg');
      }
      if (fs.existsSync('icon-192.png')) {
        fs.copyFileSync('icon-192.png', 'dist/icon-192.png');
        fs.copyFileSync('icon-192.png', 'dist/assets/icon-192.png');
      }
      if (fs.existsSync('icon-512.png')) {
        fs.copyFileSync('icon-512.png', 'dist/icon-512.png');
        fs.copyFileSync('icon-512.png', 'dist/assets/icon-512.png');
      }
      if (fs.existsSync('manifest.webmanifest')) {
        fs.copyFileSync('manifest.webmanifest', 'dist/manifest.webmanifest');
      }
      if (fs.existsSync('sw.js')) {
        fs.copyFileSync('sw.js', 'dist/sw.js');
      }
      if (fs.existsSync('dist/app.html')) {
        fs.copyFileSync('dist/app.html', 'dist/index.html');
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

function htmlPartialsPlugin() {
  const includeRegex = /<include\s+src=["']([^"']+)["']\s*(?:\/>|><\/include>)/g;

  function processHtml(html, basePath, depth = 0) {
    if (depth > 10) return html;
    return html.replace(includeRegex, (match, src) => {
      const filePath = resolve(basePath, src);
      if (fs.existsSync(filePath)) {
        const partialContent = fs.readFileSync(filePath, 'utf-8');
        return processHtml(partialContent, basePath, depth + 1);
      }
      console.warn(`[html-partials-plugin] Partial not found: ${src}`);
      return match;
    });
  }

  return {
    name: 'html-partials-plugin',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return processHtml(html, __dirname);
      }
    },
    handleHotUpdate({ file, server }) {
      if (file.includes('/templates/')) {
        server.ws.send({ type: 'full-reload' });
      }
    }
  };
}

export default defineConfig({
  root: '.',
  base: './',
  plugins: [react(), cleanDistAssets(), ...preservePwaAssetsPlugin(), htmlPartialsPlugin(), copyStaticAssets(), devAppHtmlRewrite()],
  build: {
    outDir: 'dist',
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
});
