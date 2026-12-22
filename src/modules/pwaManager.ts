import { appChromeStoreBridge } from '../store/appChromeStore';
/**
 * Progressive Web App (PWA) Manager (ES module migrated from `js/app-pwa.js`).
 */

interface BeforeInstallPromptEventLike {
  preventDefault?: () => void;
  prompt: () => void;
  userChoice: Promise<{ outcome?: string }>;
}

const THEME_COLORS = {
  light: '#1e1b4b',
  dark: '#090e18',
};

export function createPwaManager() {
  let deferredPrompt: BeforeInstallPromptEventLike | null = null;
  let isRegistered = false;
  let wcoListenerBound = false;

  const PwaManager = {
    get isElectron(): boolean {
      const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as {
        AppBridge?: { isElectron?: boolean };
        electronAPI?: { isElectron?: boolean };
      };
      return Boolean(
        g.AppBridge?.isElectron ||
          g.electronAPI?.isElectron ||
          (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)),
      );
    },

    get isStandalone(): boolean {
      if (typeof window === 'undefined') return false;
      const displayModeStandalone = Boolean(
        window.matchMedia &&
          (window.matchMedia('(display-mode: standalone)').matches ||
            window.matchMedia('(display-mode: window-controls-overlay)').matches),
      );
      const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : undefined;
      return displayModeStandalone || Boolean(nav?.standalone === true);
    },

    get isWindowControlsOverlay(): boolean {
      if (this.isElectron || typeof navigator === 'undefined') return false;
      const nav = navigator as Navigator & { windowControlsOverlay?: { visible?: boolean } };
      return Boolean(nav.windowControlsOverlay?.visible);
    },

    get isIOS(): boolean {
      if (typeof navigator === 'undefined') return false;
      const win = typeof window !== 'undefined' ? (window as Window & { MSStream?: unknown }) : undefined;
      return /iPad|iPhone|iPod/.test(navigator.userAgent) && !win?.MSStream;
    },

    get canPrompt(): boolean {
      return Boolean(deferredPrompt);
    },

    get deferredPrompt(): BeforeInstallPromptEventLike | null {
      return deferredPrompt;
    },

    setDeferredPrompt(e: BeforeInstallPromptEventLike | null): void {
      deferredPrompt = e;
      this.updateUI();
    },

    isInstallable(): boolean {
      if (this.isElectron || this.isStandalone) return false;
      return Boolean(deferredPrompt) || this.isIOS;
    },

    syncWindowControlsOverlay(): boolean {
      if (typeof document === 'undefined') return false;
      const active = this.isWindowControlsOverlay;
      document.documentElement?.classList.toggle('is-pwa-wco', active);
      document.body?.classList.toggle('is-pwa-wco', active);
      return active;
    },

    syncThemeColor(resolvedTheme?: string): string | null {
      if (typeof document === 'undefined') return null;
      let resolved = resolvedTheme;
      if (resolved !== 'dark' && resolved !== 'light') {
        const attr = document.documentElement?.getAttribute('data-theme');
        if (attr === 'dark' || attr === 'light') {
          resolved = attr;
        } else if (typeof window !== 'undefined' && window.matchMedia) {
          resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        } else {
          resolved = 'light';
        }
      }
      const color = resolved === 'dark' ? THEME_COLORS.dark : THEME_COLORS.light;
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', color);
      }
      return color;
    },

    init(): void {
      if (typeof window === 'undefined') return;

      if (this.isElectron) {
        this.syncWindowControlsOverlay();
        this.updateUI();
        return;
      }

      this.syncWindowControlsOverlay();
      this.syncThemeColor();

      const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & {
            windowControlsOverlay?: { addEventListener?: (t: string, fn: () => void) => void };
          })
        : undefined;
      if (!wcoListenerBound && nav?.windowControlsOverlay?.addEventListener) {
        wcoListenerBound = true;
        nav.windowControlsOverlay.addEventListener('geometrychange', () => {
          this.syncWindowControlsOverlay();
          this.updateUI();
        });
      }

      if (this.isStandalone) {
        void this.registerServiceWorker();
        this.updateUI();
        return;
      }

      window.addEventListener('beforeinstallprompt', (e) => {
        try {
          e.preventDefault();
        } catch {
          // ignore
        }
        deferredPrompt = e as unknown as BeforeInstallPromptEventLike;
        this.updateUI();
        window.dispatchEvent(new CustomEvent('secretary:pwa-installable', { detail: { canPrompt: true } }));
      });

      window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        this.updateUI();
        window.dispatchEvent(new CustomEvent('secretary:pwa-installed'));
      });

      void this.registerServiceWorker();
      this.updateUI();
    },

    async registerServiceWorker(): Promise<void> {
      if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
      if (isRegistered || this.isElectron) return;

      if ('serviceWorker' in navigator) {
        const isSecure =
          window.location.protocol === 'https:' ||
          window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1';

        if (isSecure) {
          try {
            const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
            isRegistered = true;
            registration.addEventListener('updatefound', () => {
              const installingWorker = registration.installing;
              if (installingWorker) {
                installingWorker.addEventListener('statechange', () => {
                  if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    console.log('[Secretary PWA] New update available.');
                  }
                });
              }
            });
          } catch (err) {
            console.warn(
              '[Secretary PWA] Service worker registration notice:',
              err instanceof Error ? err.message : err,
            );
          }
        }
      }
    },

    async promptInstall(): Promise<{ outcome?: string; error?: unknown }> {
      if (this.isElectron || this.isStandalone) {
        return { outcome: 'unsupported' };
      }

      if (deferredPrompt) {
        try {
          deferredPrompt.prompt();
          const choiceResult = await deferredPrompt.userChoice;
          deferredPrompt = null;
          this.updateUI();
          return choiceResult;
        } catch (err) {
          console.error('[Secretary PWA] Error displaying install prompt:', err);
          return { outcome: 'dismissed', error: err };
        }
      }

      if (this.isIOS) {
        this.showIOSInstallInstructions();
        return { outcome: 'ios_instructions' };
      }

      return { outcome: 'unavailable' };
    },

    showIOSInstallInstructions(): void {
      if (typeof window === 'undefined') return;
      const msg =
        typeof window.t === 'function'
          ? window.t('pwa.iosInstructions')
          : "To install Secretary on iOS, tap the Share button in Safari and select 'Add to Home Screen'.";
      const win = window as unknown as { showToast?: (m: string, d?: number) => void };
      if (typeof win.showToast === 'function') {
        win.showToast(msg, 6000);
      } else {
        alert(msg);
      }
    },

    updateUI(): void {
      const shouldShow = this.isInstallable();
      if (typeof window !== 'undefined') {
        appChromeStoreBridge?.setPwaState?.({
          installable: shouldShow,
          standalone: Boolean(this.isStandalone),
        });
      }
    },
  };

  return PwaManager;
}

export function installPwaManager() {
  const manager = createPwaManager();
  if (typeof window !== 'undefined') {
    (window as unknown as { PwaManager: typeof manager }).PwaManager = manager;
    manager.init();
  }
  return manager;
}
