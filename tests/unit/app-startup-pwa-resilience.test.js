import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPwaManager } from '../../src/modules/pwaManager';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

/**
 * Unit Tests: PWA & Startup Resilience
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - openIDB() rejects on `onblocked` and on open timeout instead of hanging indefinitely.
 *    - loadHandleIDB() resolves to null when IndexedDB open is blocked or times out.
 *    - checkSavedFolder() clears landing busy state (setLandingBusy(false)) when mountFolder throws or when queryPermission stalls.
 *    - PwaManager.init() registers the service worker even when running in standalone PWA mode.
 *    - sw.js same-origin offline fallback checks ignoreSearch and returns Response.error() rather than undefined.
 * 2. Regression Target:
 *    - Fails if #screen-connect remains stuck in `.loading` with `#startup-progress-wrap` hidden during PWA startup stalls or errors.
 * 3. Coverage Overlap & Redundancy:
 *    - Distinct from app-pwa.test.js (install prompt/WCO) and app-startup-screen-ui.test.js (CSS centering/FOUC).
 * 4. Production Code Footprint:
 *    - Zero test-only code; exercises authentic functions in js/app-fs.js, js/app-workspace.js, js/app-pwa.js, and sw.js.
 */
describe('PWA & Startup Resilience', () => {
  const rootDir = path.resolve(process.cwd());

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('rejects openIDB on blocked event and resolves loadHandleIDB to null without hanging', async () => {
    vi.useFakeTimers();
    const { loadHandleIDB } = await import('../../src/modules/fs');
    const mockReq = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
    const origIndexedDB = globalThis.indexedDB;
    globalThis.indexedDB = {
      open: vi.fn(() => mockReq)
    };
    try {
      const loadPromise = loadHandleIDB();
      expect(globalThis.indexedDB.open).toHaveBeenCalledWith('secretary-app', 1);
      expect(typeof mockReq.onblocked).toBe('function');

      mockReq.onblocked();
      const result = await loadPromise;
      expect(result).toBeNull();
    } finally {
      globalThis.indexedDB = origIndexedDB;
    }
  });

  it('times out openIDB when IndexedDB neither succeeds nor errors', async () => {
    vi.useFakeTimers();
    const { openIDB } = await import('../../src/modules/fs');
    const mockReq = { onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
    const origIndexedDB = globalThis.indexedDB;
    globalThis.indexedDB = {
      open: vi.fn(() => mockReq)
    };
    try {
      const openPromise = openIDB();
      const assertion = expect(openPromise).rejects.toThrow('Timed out opening IndexedDB');
      await vi.advanceTimersByTimeAsync(4100);
      await assertion;
    } finally {
      globalThis.indexedDB = origIndexedDB;
    }
  });

  it('recovers landing screen from loading state when mountFolder throws during checkSavedFolder', async () => {
    const appInitCode = fs.readFileSync(path.join(rootDir, 'src/modules/workspace.ts'), 'utf8').replace(/^export /gm, '');
    const startIdx = appInitCode.indexOf('function _withStartupTimeout');
    const endIdx = appInitCode.indexOf('/** Reopens the folder of the resume button.');
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);
    const compiledSnippet = transformSync('function win() { return window; }\n' + appInitCode.slice(startIdx, endIdx), { loader: 'ts' }).code;

    const setLandingBusy = vi.fn();
    const sandbox = {
      console,
      setTimeout,
      clearTimeout,
      Promise,
      Error,
      window: {
        initTranslationsPromise: Promise.resolve(),
        AppBridge: { fs: { getWorkspacePath: vi.fn().mockResolvedValue(null) }, isElectron: false },
        opener: null
      },
      document: {
        body: { classList: { contains: () => false } },
        getElementById: () => null
      },
      navigationRepository: { get: vi.fn(() => 'connect'), set: vi.fn() },
      location: { hash: '' },
      settings: { storageEngine: 'firebase', folder: {} },
      applyLocalizedUI: vi.fn(),
      setLandingBusy,
      mountFolder: vi.fn().mockRejectedValue(new Error('Simulated mount failure')),
      loadHandleIDB: vi.fn().mockResolvedValue(null),
      saveHandleIDB: vi.fn().mockResolvedValue(undefined),
      saveLocalSettings: vi.fn(),
      updateStartupProgress: vi.fn(),
      rememberedFolderHandle: null,
      _isFocusedMode: false,
      t: (k) => k
    };
    vm.createContext(sandbox);
    vm.runInContext(compiledSnippet, sandbox);

    await sandbox.checkSavedFolder();
    expect(sandbox.mountFolder).toHaveBeenCalledWith({ name: 'Firebase Cloud Vault' });
    expect(setLandingBusy).toHaveBeenCalledWith(false);
  });

  it('falls back to resume button when handle.queryPermission stalls past startup timeout', async () => {
    vi.useFakeTimers();
    const appInitCode = fs.readFileSync(path.join(rootDir, 'src/modules/workspace.ts'), 'utf8').replace(/^export /gm, '');
    const startIdx = appInitCode.indexOf('function _withStartupTimeout');
    const endIdx = appInitCode.indexOf('/** Reopens the folder of the resume button.');
    const compiledSnippet = transformSync('function win() { return window; }\n' + appInitCode.slice(startIdx, endIdx), { loader: 'ts' }).code;

    const setLandingBusy = vi.fn();
    const startScreen = { set: vi.fn() };

    const sandbox = {
      console,
      setTimeout,
      clearTimeout,
      Promise,
      Error,
      window: {
        initTranslationsPromise: Promise.resolve(),
        AppBridge: { fs: null, isElectron: false },
        opener: null
      },
      document: {
        body: { classList: { contains: () => false } },
        getElementById: () => null
      },
      navigationRepository: { get: vi.fn(() => 'connect'), set: vi.fn() },
      startScreenRepository: startScreen,
      location: { hash: '' },
      settings: { storageEngine: 'filesystem', folder: {} },
      applyLocalizedUI: vi.fn(),
      setLandingBusy,
      mountFolder: vi.fn(),
      loadHandleIDB: vi.fn().mockResolvedValue({
        name: 'MyNotes',
        queryPermission: () => new Promise(() => {})
      }),
      saveHandleIDB: vi.fn(),
      saveLocalSettings: vi.fn(),
      updateStartupProgress: vi.fn(),
      rememberedFolderHandle: null,
      _isFocusedMode: false,
      t: (k) => k
    };
    vm.createContext(sandbox);
    vm.runInContext(compiledSnippet, sandbox);

    const runPromise = sandbox.checkSavedFolder();
    await vi.advanceTimersByTimeAsync(3100);
    await runPromise;

    expect(sandbox.mountFolder).not.toHaveBeenCalled();
    expect(setLandingBusy).toHaveBeenCalledWith(false);
    expect(startScreen.set).toHaveBeenCalledWith('resumeFolderName', 'MyNotes');
  });

  it('registers service worker in PwaManager.init even when running in standalone mode', () => {
    const registerSpy = vi.fn().mockResolvedValue({ addEventListener: vi.fn() });
    const origMatchMedia = window.matchMedia;
    const origSw = navigator.serviceWorker;
    const origLoc = window.location;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => ({ matches: true }),
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { protocol: 'https:', hostname: 'example.github.io' },
    });

    try {
      const pwa = createPwaManager();
      pwa.init();
      expect(pwa.isStandalone).toBe(true);
      expect(registerSpy).toHaveBeenCalledWith('./sw.js', { scope: './' });
    } finally {
      Object.defineProperty(window, 'matchMedia', { configurable: true, value: origMatchMedia });
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: origSw });
      Object.defineProperty(window, 'location', { configurable: true, value: origLoc });
    }
  });

  it('ensures sw.js offline fallback uses ignoreSearch and returns Response.error() instead of undefined', () => {
    const swCode = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
    expect(swCode).toContain('ignoreSearch: true');
    expect(swCode).toContain('Response.error()');
  });
});
