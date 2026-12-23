import { useCallback, useEffect, useState } from 'react';
import { getScreenMainElement } from '../store/appChromeStore';
import { getNoteEditOverlayElement } from '../store/noteEditorHostStore';
import { getTodoEditOverlayElement } from '../store/todosOverlaysStore';

export type WindowSurfaceTone = 'dark' | 'light';

export interface WindowManagerState {
  isMaximized: boolean;
  surfaceTone: WindowSurfaceTone;
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
}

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
  const screenMain = getScreenMainElement();
  if (screenMain && screenMain.classList.contains('active')) {
    return true;
  }
  const noteOverlay = getNoteEditOverlayElement();
  if (
    noteOverlay &&
    (noteOverlay.classList.contains('active') ||
      (noteOverlay.style.display && noteOverlay.style.display !== 'none'))
  ) {
    return true;
  }
  const todoOverlay = getTodoEditOverlayElement();
  if (
    todoOverlay &&
    (todoOverlay.classList.contains('active') ||
      (todoOverlay.style.display && todoOverlay.style.display !== 'none'))
  ) {
    return true;
  }
  return false;
}

/**
 * React hook managing platform environment classes, Electron window maximize/fullscreen
 * state synchronization, titlebar double-click maximize, Windows system accent color sync,
 * and reactive dark/light header contrast observation.
 */
export function useWindowManager(): WindowManagerState {
  const [isMaximized, setIsMaximized] = useState(false);
  const [surfaceTone, setSurfaceTone] = useState<WindowSurfaceTone>(() =>
    hasDarkHeaderSurface() ? 'dark' : 'light',
  );

  const minimize = useCallback(() => {
    window.AppBridge?.windowControls?.minimize?.();
  }, []);

  const toggleMaximize = useCallback(() => {
    window.AppBridge?.windowControls?.toggleMaximize?.();
  }, []);

  const close = useCallback(() => {
    void window.AppBridge?.windowControls?.close?.();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const bridge = window.AppBridge;

    const cleanups: Array<() => void> = [];
    const syncSurfaceTone = () => {
      setSurfaceTone(hasDarkHeaderSurface() ? 'dark' : 'light');
    };

    // 1. Apply environment classes on <html> and <body>
    if (bridge?.isElectron) {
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

    const controls = bridge?.windowControls;

    // 2. Fullscreen body class & contrast sync
    if (controls?.onFullscreenChange) {
      const unlistenFs = controls.onFullscreenChange((isFullScreen) => {
        if (isFullScreen) {
          document.body?.classList.add('is-fullscreen');
        } else {
          document.body?.classList.remove('is-fullscreen');
        }
        syncSurfaceTone();
      });
      if (typeof unlistenFs === 'function') {
        cleanups.push(unlistenFs);
      }
    }

    // 3. Windows / Linux Electron maximize state sync
    if ((bridge?.isWin || bridge?.isLinux) && bridge?.isElectron && controls) {
      let cancelled = false;
      const unlistenMax = controls.onMaximizeChange?.((nextMaximized) => {
        if (!cancelled) {
          setIsMaximized(Boolean(nextMaximized));
        }
      });
      if (typeof unlistenMax === 'function') {
        cleanups.push(unlistenMax);
      }
      controls
        .isMaximized?.()
        .then((nextMaximized) => {
          if (!cancelled) {
            setIsMaximized(Boolean(nextMaximized));
          }
        })
        .catch(() => {});
      cleanups.push(() => {
        cancelled = true;
      });
    }

    // 4. Windows system accent color sync
    if (bridge?.isWin && bridge?.isElectron && controls?.getSystemAccentColor) {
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
      const currentBridge = window.AppBridge;
      if (currentBridge?.isElectron && currentBridge.windowControls?.toggleMaximize) {
        currentBridge.windowControls.toggleMaximize();
      }
    };
    document.addEventListener('dblclick', onDblClick);
    cleanups.push(() => document.removeEventListener('dblclick', onDblClick));

    // 6. Header contrast observer
    if (document.body && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        syncSurfaceTone();
      });
      try {
        observer.observe(document.body, {
          attributes: true,
          attributeFilter: ['class', 'style'],
          subtree: false,
        });
        for (const el of [
          getScreenMainElement(),
          getNoteEditOverlayElement(),
          getTodoEditOverlayElement(),
        ]) {
          if (el) {
            observer.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
          }
        }
        cleanups.push(() => observer.disconnect());
      } catch {}
    }

    syncSurfaceTone();

    return () => {
      for (const cleanupFn of cleanups) {
        try {
          cleanupFn();
        } catch {}
      }
    };
  }, []);

  return {
    isMaximized,
    surfaceTone,
    minimize,
    toggleMaximize,
    close,
  };
}
