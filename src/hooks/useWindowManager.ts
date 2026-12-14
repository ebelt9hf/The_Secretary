import { useEffect } from 'react';

export function hasDarkHeaderSurface(): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  if (
    document.body.classList.contains('focused-note-mode') ||
    document.body.classList.contains('note-window-standalone') ||
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode') ||
    document.body.classList.contains('daily-review-active')
  ) {
    return true;
  }
  const screenMain = document.getElementById('screen-main');
  if (screenMain && screenMain.classList.contains('active')) {
    return true;
  }
  const noteOverlay = document.getElementById('note-edit-overlay');
  if (
    noteOverlay &&
    (noteOverlay.classList.contains('active') ||
      (noteOverlay.style.display && noteOverlay.style.display !== 'none'))
  ) {
    return true;
  }
  const todoOverlay = document.getElementById('todo-edit-overlay');
  if (
    todoOverlay &&
    (todoOverlay.classList.contains('active') ||
      (todoOverlay.style.display && todoOverlay.style.display !== 'none'))
  ) {
    return true;
  }
  return false;
}

export function updateWindowControlsContrast(): void {
  if (typeof document === 'undefined') return;
  const winControls = document.getElementById('win-controls');
  if (!winControls) return;
  const isDark = hasDarkHeaderSurface();
  winControls.classList.toggle('on-dark-header', isDark);
  winControls.classList.toggle('on-light-surface', !isDark);
}

/**
 * React hook managing platform environment classes, Electron window controls
 * (#win-min, #win-max, #win-close), titlebar double-click maximize,
 * Windows system accent color sync, and dark/light header contrast observation.
 */
export function useWindowManager(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const bridge = window.AppBridge;
    if (!bridge) return;

    const cleanups: Array<() => void> = [];

    // 1. Apply environment classes on <html> and <body>
    if (bridge.isElectron) {
      document.documentElement?.classList.add('is-electron');
      document.body?.classList.add('is-electron');
      if (bridge.isMac) {
        document.documentElement?.classList.add('is-electron-mac');
        document.body?.classList.add('is-electron-mac');
      } else if (bridge.isWin) {
        document.documentElement?.classList.add('is-electron-win');
        document.body?.classList.add('is-electron-win');
      } else if (bridge.isLinux) {
        document.documentElement?.classList.add('is-electron-linux');
        document.body?.classList.add('is-electron-linux');
      }
    }

    const controls = bridge.windowControls;

    // 2. Fullscreen body class & contrast sync
    if (controls?.onFullscreenChange) {
      const unlistenFs = controls.onFullscreenChange((isFullScreen) => {
        if (isFullScreen) {
          document.body?.classList.add('is-fullscreen');
        } else {
          document.body?.classList.remove('is-fullscreen');
        }
        updateWindowControlsContrast();
      });
      if (typeof unlistenFs === 'function') {
        cleanups.push(unlistenFs);
      }
    }

    // 3. Windows / Linux custom titlebar buttons & maximize state
    if ((bridge.isWin || bridge.isLinux) && bridge.isElectron && controls) {
      const winControls = document.getElementById('win-controls');
      const minBtn = document.getElementById('win-min');
      const maxBtn = document.getElementById('win-max');
      const closeBtn = document.getElementById('win-close');

      const onMinClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        controls.minimize?.();
      };
      const onMaxClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        controls.toggleMaximize?.();
      };
      const onCloseClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        void controls.close?.();
      };

      if (minBtn) {
        minBtn.addEventListener('click', onMinClick);
        cleanups.push(() => minBtn.removeEventListener('click', onMinClick));
      }
      if (maxBtn) {
        maxBtn.addEventListener('click', onMaxClick);
        cleanups.push(() => maxBtn.removeEventListener('click', onMaxClick));
      }
      if (closeBtn) {
        closeBtn.addEventListener('click', onCloseClick);
        cleanups.push(() => closeBtn.removeEventListener('click', onCloseClick));
      }

      const setMaxState = (isMaximized: boolean) => {
        if (winControls) winControls.classList.toggle('is-maximized', !!isMaximized);
        if (maxBtn) {
          const key = isMaximized ? 'window.restore' : 'window.maximize';
          const translated = typeof window.t === 'function' ? window.t(key) : '';
          const label = translated || (isMaximized ? 'Restore window' : 'Maximize window');
          maxBtn.title = label;
          maxBtn.setAttribute('data-i18n-title', key);
          maxBtn.setAttribute('aria-label', label);
        }
      };

      const unlistenMax = controls.onMaximizeChange?.(setMaxState);
      if (typeof unlistenMax === 'function') {
        cleanups.push(unlistenMax);
      }
      controls
        .isMaximized?.()
        .then(setMaxState)
        .catch(() => {});
    }

    // 4. Windows system accent color sync
    if (bridge.isWin && bridge.isElectron && controls?.getSystemAccentColor) {
      controls
        .getSystemAccentColor()
        .then((color) => {
          if (color && document.documentElement) {
            document.documentElement.style.setProperty('--win-system-accent', color);
          }
        })
        .catch(() => {});

      const unlistenAccent = controls.onSystemAccentColorChanged?.((color) => {
        if (color && document.documentElement) {
          document.documentElement.style.setProperty('--win-system-accent', color);
        }
      });
      if (typeof unlistenAccent === 'function') {
        cleanups.push(unlistenAccent);
      }
    }

    // 5. Titlebar double-click to maximize in Electron
    const onDblClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const header = target.closest(
        '.topbar-main-row, .overlay-header, .floating-chat-header, .daily-review-header',
      );
      if (!header) return;
      if (
        target.closest(
          'button, input, select, textarea, a, .tab-item, [role="button"], .win-controls',
        )
      ) {
        return;
      }
      if (bridge.isElectron && controls?.toggleMaximize) {
        controls.toggleMaximize();
      }
    };
    document.addEventListener('dblclick', onDblClick);
    cleanups.push(() => document.removeEventListener('dblclick', onDblClick));

    // 6. Header contrast observer
    if (document.body && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        updateWindowControlsContrast();
      });
      try {
        observer.observe(document.body, {
          attributes: true,
          attributeFilter: ['class', 'style'],
          subtree: false,
        });
        const screenMain = document.getElementById('screen-main');
        if (screenMain) {
          observer.observe(screenMain, { attributes: true, attributeFilter: ['class', 'style'] });
        }
        const noteOverlay = document.getElementById('note-edit-overlay');
        if (noteOverlay) {
          observer.observe(noteOverlay, { attributes: true, attributeFilter: ['class', 'style'] });
        }
        cleanups.push(() => observer.disconnect());
      } catch {}
    }

    updateWindowControlsContrast();

    return () => {
      for (const cleanupFn of cleanups) {
        try {
          cleanupFn();
        } catch {}
      }
    };
  }, []);
}
