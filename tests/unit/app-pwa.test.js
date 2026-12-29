import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, render, renderHook, cleanup } from '@testing-library/react';
import { resetToastStore, useToastState } from '../../src/store/toastStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { appChromeStoreBridge } from '../../src/store/appChromeStore';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { TopbarNav } from '../../src/components/TopbarNav';
import '../helpers/load-app-state.js';

describe('Progressive Web App (PWA) Implementation (tests/unit/app-pwa.test.js)', () => {
  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.t = (key) => key;
    globalThis.showToast = vi.fn();

    loadScriptsIntoGlobal([
      'js/app-platform.js',
      'js/app-pwa.js'
    ]);
  });

  beforeEach(() => {
    document.body.innerHTML = `
      <button id="btn-install-app" style="display:none;"></button>
      <button id="btn-landing-install" style="display:none;"></button>
      <button id="btn-prefs-pwa-install" style="display:none;"></button>
      <span id="prefs-pwa-installed-status" style="display:none;"></span>
    `;

    // Reset PwaManager state
    window.AppBridge.isElectron = false;
    window.PwaManager.setDeferredPrompt(null);
  });

  it('explains the installation on an iPhone as information, long enough to read', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToastState((state) => state));
    act(() => window.PwaManager.showIOSInstallInstructions());
    expect(result.current).toMatchObject({ visible: true, isError: false });
    act(() => vi.advanceTimersByTime(8000));
    expect(result.current.visible).toBe(true);
    act(() => resetToastStore());
    vi.useRealTimers();
  });

  it('validates manifest.webmanifest syntax, structure, and required PWA fields', () => {
    const manifestPath = path.resolve(__dirname, '../../manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const raw = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(raw);

    expect(manifest.name).toBe('Secretary');
    expect(manifest.short_name).toBe('Secretary');
    expect(manifest.start_url).toBe('./app.html');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#1e1b4b');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const icon192 = manifest.icons.find((i) => i.sizes === '192x192');
    const icon512 = manifest.icons.find((i) => i.sizes === '512x512');
    expect(icon192).toBeDefined();
    expect(icon512).toBeDefined();

    const pkgPath = path.resolve(__dirname, '../../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    // Ensures browser installation registers authentic app version instead of defaulting to 1.0
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.version).not.toBe('1.0');
  });

  it('verifies app.html contains link to manifest.webmanifest and theme-color meta tags', () => {
    const appHtmlPath = path.resolve(__dirname, '../../app.html');
    const appHtml = fs.readFileSync(appHtmlPath, 'utf-8');

    expect(appHtml).toContain('<link rel="manifest" href="manifest.webmanifest">');
    expect(appHtml).toContain('<meta name="theme-color" content="#1e1b4b">');
    expect(appHtml).toContain('<link rel="apple-touch-icon" href="icon-192.png">');
    expect(appHtml).toContain('/src/main.tsx');

    document.body.innerHTML = '';
    const topbarMount = render(React.createElement(TopbarNav));
    const connectMount = render(React.createElement(ConnectScreen));
    const prefsMount = render(React.createElement(PrefsPanel));
    try {
      expect(document.getElementById('btn-install-app')).not.toBeNull();
      expect(document.getElementById('btn-landing-install')).not.toBeNull();
      expect(document.getElementById('btn-prefs-pwa-install')).not.toBeNull();
      expect(document.getElementById('prefs-pwa-installed-status')).not.toBeNull();
    } finally {
      prefsMount.unmount();
      connectMount.unmount();
      topbarMount.unmount();
      cleanup();
      document.body.innerHTML = '';
    }
  });

  it('verifies sw.js exists and defines install and fetch event listeners', () => {
    const swPath = path.resolve(__dirname, '../../sw.js');
    expect(fs.existsSync(swPath)).toBe(true);

    const swContent = fs.readFileSync(swPath, 'utf-8');
    expect(swContent).toContain("addEventListener('install'");
    expect(swContent).toContain("addEventListener('fetch'");
    expect(swContent).toContain("addEventListener('activate'");
  });

  it('disables PWA installability and hides buttons when running inside Electron', () => {
    window.AppBridge.isElectron = true;

    // Simulate deferredPrompt available
    const mockPrompt = {
      preventDefault: vi.fn(),
      prompt: vi.fn(),
      userChoice: Promise.resolve({ outcome: 'accepted' })
    };
    window.PwaManager.setDeferredPrompt(mockPrompt);

    expect(window.PwaManager.isInstallable()).toBe(false);
    expect(document.getElementById('btn-install-app').style.display).toBe('none');
    expect(document.getElementById('btn-landing-install').style.display).toBe('none');
  });

  it('shows install buttons when a beforeinstallprompt event is captured in browser', () => {
    window.AppBridge.isElectron = false;
    const setPwaState = vi.spyOn(appChromeStoreBridge, 'setPwaState').mockImplementation(() => {});

    const mockPrompt = {
      preventDefault: vi.fn(),
      prompt: vi.fn(),
      userChoice: Promise.resolve({ outcome: 'accepted' })
    };

    window.PwaManager.setDeferredPrompt(mockPrompt);

    expect(window.PwaManager.isInstallable()).toBe(true);
    expect(window.PwaManager.canPrompt).toBe(true);
    expect(setPwaState).toHaveBeenLastCalledWith({ installable: true, standalone: false });
  });

  it('invokes deferredPrompt.prompt() and hides buttons on successful installation', async () => {
    window.AppBridge.isElectron = false;

    const promptSpy = vi.fn();
    const mockPrompt = {
      preventDefault: vi.fn(),
      prompt: promptSpy,
      userChoice: Promise.resolve({ outcome: 'accepted' })
    };

    window.PwaManager.setDeferredPrompt(mockPrompt);
    expect(window.PwaManager.canPrompt).toBe(true);

    const result = await window.PwaManager.promptInstall();

    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(result.outcome).toBe('accepted');
    expect(window.PwaManager.canPrompt).toBe(false);
    expect(document.getElementById('btn-install-app').style.display).toBe('none');
  });

  it('handles appinstalled event by resetting prompt and hiding buttons', () => {
    window.AppBridge.isElectron = false;
    const setPwaState = vi.spyOn(appChromeStoreBridge, 'setPwaState').mockImplementation(() => {});
    const mockPrompt = { prompt: vi.fn(), userChoice: Promise.resolve({}) };
    window.PwaManager.setDeferredPrompt(mockPrompt);

    expect(setPwaState).toHaveBeenLastCalledWith({ installable: true, standalone: false });

    // Trigger appinstalled window event
    window.dispatchEvent(new Event('appinstalled'));

    expect(window.PwaManager.canPrompt).toBe(false);
    expect(setPwaState).toHaveBeenLastCalledWith({ installable: false, standalone: false });
  });

  it('ensures dist/app.html references root manifest.webmanifest to prevent Chrome start_url 404 in assets directory', () => {
    const distHtmlPath = path.resolve(__dirname, '../../dist/app.html');
    if (!fs.existsSync(distHtmlPath)) {
      return; // Skip if dist hasn't been built yet
    }
    const distHtml = fs.readFileSync(distHtmlPath, 'utf-8');

    // Regression check: Vite bundling manifest into assets/ causes Chrome to resolve start_url ("./app.html")
    // relative to manifest URL, requesting "/assets/app.html" which 404s and aborts PWA installation.
    expect(distHtml).not.toMatch(/href=["']\.\/assets\/manifest-[^"']+\.webmanifest["']/);
    expect(distHtml).toMatch(/<link\s+rel=["']manifest["']\s+href=["']\.\/manifest\.webmanifest["']/);
  });

  it('ensures sw.js CACHE_NAME matches package.json version and precaches root shell assets', () => {
    const swPath = path.resolve(__dirname, '../../sw.js');
    const pkgPath = path.resolve(__dirname, '../../package.json');
    const swContent = fs.readFileSync(swPath, 'utf-8');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

    expect(swContent).toContain(`secretary-pwa-v${pkg.version}`);
    expect(swContent).toContain("'./app.html'");
    expect(swContent).toContain("'./manifest.webmanifest'");
  });

  it('ensures sw.js fetch logic provides fallback when server returns 404 for app.html', () => {
    const swPath = path.resolve(__dirname, '../../sw.js');
    const swContent = fs.readFileSync(swPath, 'utf-8');

    // sw.js must handle 404 responses for app shell and fall back to cached app.html
    expect(swContent).toMatch(/response\.status === 404[\s\S]*app\.html/);
  });

  it('configures display_override with window-controls-overlay and standalone fallback in manifest.webmanifest', () => {
    const manifestPath = path.resolve(__dirname, '../../manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    expect(manifest.display_override).toEqual(['window-controls-overlay', 'standalone']);
    expect(manifest.display).toBe('standalone');
  });

  it('toggles is-pwa-wco class based on navigator.windowControlsOverlay.visible in browser and disables in Electron', () => {
    const originalWco = navigator.windowControlsOverlay;
    try {
      Object.defineProperty(navigator, 'windowControlsOverlay', {
        configurable: true,
        value: { visible: true, addEventListener: vi.fn() }
      });

      window.AppBridge.isElectron = false;
      expect(window.PwaManager.syncWindowControlsOverlay()).toBe(true);
      expect(document.documentElement.classList.contains('is-pwa-wco')).toBe(true);
      expect(document.body.classList.contains('is-pwa-wco')).toBe(true);

      // Inside Electron, WCO class must never be active even if navigator property exists
      window.AppBridge.isElectron = true;
      expect(window.PwaManager.syncWindowControlsOverlay()).toBe(false);
      expect(document.documentElement.classList.contains('is-pwa-wco')).toBe(false);
      expect(document.body.classList.contains('is-pwa-wco')).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'windowControlsOverlay', {
        configurable: true,
        value: originalWco
      });
      document.documentElement.classList.remove('is-pwa-wco');
      document.body.classList.remove('is-pwa-wco');
    }
  });

  it('treats window-controls-overlay display-mode as standalone so install buttons remain hidden', () => {
    const originalMatchMedia = window.matchMedia;
    try {
      window.AppBridge.isElectron = false;
      window.matchMedia = vi.fn((query) => ({
        matches: query === '(display-mode: window-controls-overlay)',
        media: query
      }));

      expect(window.PwaManager.isStandalone).toBe(true);
      expect(window.PwaManager.isInstallable()).toBe(false);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('syncs meta[name="theme-color"] to dark (#090e18) and light (#1e1b4b) topbar colors as fallback', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', '#1e1b4b');
    document.head.appendChild(meta);

    try {
      expect(window.PwaManager.syncThemeColor('dark')).toBe('#090e18');
      expect(meta.getAttribute('content')).toBe('#090e18');

      expect(window.PwaManager.syncThemeColor('light')).toBe('#1e1b4b');
      expect(meta.getAttribute('content')).toBe('#1e1b4b');
    } finally {
      meta.remove();
    }
  });
});
