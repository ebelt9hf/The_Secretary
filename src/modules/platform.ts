/**
 * Platform & Application Runtime (Electron + Browser Dual-Mode).
 * Replaces legacy `js/app-platform.js`.
 */

import { canShareNoteWindows, findNoteWindow, focusNoteWindow, openNoteWindow } from '../services/noteWindows';
import { isInNoteWindow } from '../services/noteSessions';
import {
  getScreenMainElement,
  getTopbarMainRowElement,
  getWindowControlsRefs,
} from '../store/appChromeStore';
import { isMacSafariWebApp, noteWindowFeatures, takeReservedNoteWindow } from '../services/noteWindowReservation';
import { getNoteEditOverlayElement } from '../store/noteEditorHostStore';
import { getTodoEditOverlayElement } from '../store/todosOverlaysStore';

const host = (): Record<string, any> => (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, any>;

export function createAppBridge() {
  const g = host();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const AppBridge: Record<string, any> = {
    _isElectron: undefined as boolean | undefined,
    _platform: undefined as string | undefined,

    get isElectron(): boolean {
      return !!(
        g.electronAPI?.isElectron ||
        (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) ||
        this._isElectron
      );
    },
    set isElectron(val: boolean) {
      this._isElectron = val;
    },
    get platform(): string {
      if (g.electronAPI?.platform) return g.electronAPI.platform;
      if (this._platform) return this._platform;
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const plat = typeof navigator !== 'undefined' ? navigator.platform : '';
      if (/Mac/i.test(ua) || /Mac/i.test(plat)) return 'darwin';
      if (/Win/i.test(ua) || /Win/i.test(plat)) return 'win32';
      return 'linux';
    },
    set platform(val: string) {
      this._platform = val;
    },
    get isMac(): boolean {
      return this.platform === 'darwin';
    },
    get isWin(): boolean {
      return this.platform === 'win32';
    },
    get isLinux(): boolean {
      return this.platform === 'linux';
    },

    windowControls: {
      minimize() {
        g.electronAPI?.minimizeWindow?.();
      },
      maximize() {
        g.electronAPI?.maximizeWindow?.();
      },
      unmaximize() {
        g.electronAPI?.unmaximizeWindow?.();
      },
      hide() {
        g.electronAPI?.hideWindow?.();
      },
      _lastToggle: 0,
      toggleMaximize() {
        const now = Date.now();
        if (now - (this._lastToggle || 0) < 300) return;
        this._lastToggle = now;
        if (g.electronAPI?.toggleMaximizeWindow) {
          g.electronAPI.toggleMaximizeWindow();
        } else if (typeof document !== 'undefined' && document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        } else if (typeof document !== 'undefined' && document.documentElement?.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      },
      async close() {
        const w = host();
        if (w._isDeleting) {
          if (g.electronAPI?.closeWindow) {
            g.electronAPI.closeWindow();
            return true;
          }
          try {
            w.close?.();
            return true;
          } catch {
            return false;
          }
        }
        const isFocusedStandalone =
          (w._isFocusedMode || (typeof document !== 'undefined' && document.body?.classList.contains('focused-note-mode'))) &&
          !(typeof location !== 'undefined' && location.hash && location.hash.includes('tab='));
        const isStandaloneChild =
          isFocusedStandalone ||
          (typeof document !== 'undefined' &&
            !getTopbarMainRowElement() &&
            (Boolean(AppBridge.isStandaloneChildWindow?.()) ||
              document.body?.classList.contains('note-window-standalone') ||
              document.body?.classList.contains('secretary-window-standalone') ||
              document.body?.classList.contains('chat-window-mode') ||
              document.body?.classList.contains('focus-pip-mode') ||
              (typeof location !== 'undefined' &&
                location.pathname &&
                (location.pathname.includes('secretary-window') || location.pathname.includes('note-window')))));

        if (!isStandaloneChild && typeof w.handleMainWindowCloseRequest === 'function') {
          return await w.handleMainWindowCloseRequest();
        }

        try {
          if (typeof w.hasUnsavedNoteOverlayChanges === 'function' && w.hasUnsavedNoteOverlayChanges()) {
            if (typeof w.autoSaveNote === 'function') {
              await Promise.race([
                w.autoSaveNote({ silent: true, isFinal: true }),
                new Promise((r) => setTimeout(r, 2500)),
              ]);
            }
          }
        } catch (e) {
          console.warn('Pre-close note save error:', e);
        }
        if (g.electronAPI?.closeWindow) {
          g.electronAPI.closeWindow();
          return true;
        }
        try {
          w.close?.();
          return true;
        } catch {
          return false;
        }
      },
      closeAppConfirmed() {
        if (g.electronAPI?.closeAppConfirmed) {
          g.electronAPI.closeAppConfirmed();
        } else {
          try {
            host().close?.();
          } catch {}
        }
      },
      isMaximized() {
        if (g.electronAPI?.isWindowMaximized) {
          return Promise.resolve(g.electronAPI.isWindowMaximized());
        }
        return Promise.resolve(typeof document !== 'undefined' ? !!document.fullscreenElement : false);
      },
      onMaximizeChange(callback: (maximized: boolean) => void) {
        if (typeof callback !== 'function') return () => {};
        let unlistenIpc: (() => void) | null = null;
        if (g.electronAPI?.onWindowMaximizeChange) {
          unlistenIpc = g.electronAPI.onWindowMaximizeChange(callback);
        }
        const domHandler = () => {
          if (!g.electronAPI?.onWindowMaximizeChange && typeof document !== 'undefined') {
            callback(!!document.fullscreenElement);
          }
        };
        if (typeof document !== 'undefined') {
          document.addEventListener('fullscreenchange', domHandler);
        }
        return () => {
          if (typeof unlistenIpc === 'function') {
            try {
              unlistenIpc();
            } catch {}
          }
          if (typeof document !== 'undefined') {
            document.removeEventListener('fullscreenchange', domHandler);
          }
        };
      },
      onFullscreenChange(callback: (fs: boolean) => void) {
        if (typeof callback !== 'function') return () => {};
        let unlistenIpc: (() => void) | null = null;
        if (g.electronAPI?.onFullscreenChange) {
          unlistenIpc = g.electronAPI.onFullscreenChange(callback);
        }
        const domHandler = () => {
          if (!g.electronAPI?.onFullscreenChange && typeof document !== 'undefined') {
            callback(!!document.fullscreenElement);
          }
        };
        if (typeof document !== 'undefined') {
          document.addEventListener('fullscreenchange', domHandler);
        }
        return () => {
          if (typeof unlistenIpc === 'function') {
            try {
              unlistenIpc();
            } catch {}
          }
          if (typeof document !== 'undefined') {
            document.removeEventListener('fullscreenchange', domHandler);
          }
        };
      },
      getSystemAccentColor() {
        if (g.electronAPI?.getSystemAccentColor) {
          return g.electronAPI.getSystemAccentColor();
        }
        return Promise.resolve(null);
      },
      onSystemAccentColorChanged(callback: (color: string) => void) {
        if (typeof callback !== 'function') return () => {};
        if (g.electronAPI?.onSystemAccentColorChanged) {
          return g.electronAPI.onSystemAccentColorChanged(callback);
        }
        return () => {};
      },
      setProgressBar(progress: number, options?: unknown) {
        if (g.electronAPI?.setProgressBar) {
          g.electronAPI.setProgressBar(progress, options);
        }
      },
      onAppAction(callback: (action: string, ...args: unknown[]) => void) {
        if (typeof callback !== 'function') return () => {};
        if (g.electronAPI?.onAppAction) {
          return g.electronAPI.onAppAction(callback);
        }
        return () => {};
      },
    },

    windowManager: {
      isInitialized: false,
      _dblClickBound: false,

      init() {
        this.applyEnvironmentClasses();
        this.setupWindowControls();
        this.setupTitlebarDblClick();
        this.setupContrastObserver();
        this.setupSystemAccentSync();
        this.updateContrast();
        this.isInitialized = true;
      },

      setupSystemAccentSync() {
        if (AppBridge.isWin && AppBridge.isElectron && AppBridge.windowControls?.getSystemAccentColor) {
          AppBridge.windowControls
            .getSystemAccentColor()
            .then((color: string | null) => {
              if (color && typeof document !== 'undefined') {
                document.documentElement?.style.setProperty('--win-system-accent', color);
              }
            })
            .catch(() => {});

          AppBridge.windowControls.onSystemAccentColorChanged((color: string) => {
            if (color && typeof document !== 'undefined') {
              document.documentElement?.style.setProperty('--win-system-accent', color);
            }
          });
        }
      },

      applyEnvironmentClasses() {
        if (typeof document === 'undefined' || (!document.documentElement && !document.body)) return;
        if (AppBridge.isElectron) {
          document.documentElement?.classList.add('is-electron');
          document.body?.classList.add('is-electron');
          if (AppBridge.isMac) {
            document.documentElement?.classList.add('is-electron-mac');
            document.body?.classList.add('is-electron-mac');
          } else if (AppBridge.isWin) {
            document.documentElement?.classList.add('is-electron-win');
            document.body?.classList.add('is-electron-win');
          } else if (AppBridge.isLinux) {
            document.documentElement?.classList.add('is-electron-linux');
            document.body?.classList.add('is-electron-linux');
          }
        }
      },

      setupWindowControls() {
        if (!AppBridge.windowControls || typeof document === 'undefined') return;
        const w = host();

        AppBridge.windowControls.onFullscreenChange((isFullScreen: boolean) => {
          if (isFullScreen) {
            document.body?.classList.add('is-fullscreen');
          } else {
            document.body?.classList.remove('is-fullscreen');
          }
          this.updateContrast();
        });

        if ((AppBridge.isWin || AppBridge.isLinux) && AppBridge.isElectron) {
          const {
            controlsEl: winControls,
            minBtn,
            maxBtn,
            closeBtn,
          } = getWindowControlsRefs() as {
            controlsEl: HTMLElement | null;
            minBtn: (HTMLButtonElement & { _bound?: boolean }) | null;
            maxBtn: (HTMLButtonElement & { _bound?: boolean }) | null;
            closeBtn: (HTMLButtonElement & { _bound?: boolean }) | null;
          };

          if (minBtn && !minBtn._bound) {
            minBtn._bound = true;
            minBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              AppBridge.windowControls.minimize();
            });
          }
          if (maxBtn && !maxBtn._bound) {
            maxBtn._bound = true;
            maxBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              AppBridge.windowControls.toggleMaximize();
            });
          }
          if (closeBtn && !closeBtn._bound) {
            closeBtn._bound = true;
            closeBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              AppBridge.windowControls.close();
            });
          }

          const setMaxState = (isMaximized: boolean) => {
            if (winControls) winControls.classList.toggle('is-maximized', !!isMaximized);
            if (maxBtn) {
              const key = isMaximized ? 'window.restore' : 'window.maximize';
              const label = typeof w.t === 'function' ? w.t(key) : isMaximized ? 'Restore window' : 'Maximize window';
              maxBtn.title = label;
              maxBtn.setAttribute('data-i18n-title', key);
              maxBtn.setAttribute('aria-label', label);
            }
          };

          AppBridge.windowControls.onMaximizeChange(setMaxState);
          AppBridge.windowControls.isMaximized().then(setMaxState).catch(() => {});
        }
      },

      setupTitlebarDblClick() {
        if (typeof document === 'undefined') return;
        if (this._dblClickBound) return;
        this._dblClickBound = true;
        document.addEventListener('dblclick', (e) => {
          const target = e.target as Element | null;
          const header = target?.closest('.topbar-main-row, .overlay-header, .floating-chat-header, .daily-review-header');
          if (!header) return;
          if (target?.closest('button, input, select, textarea, a, .tab-item, [role="button"], .win-controls')) {
            return;
          }
          if (AppBridge.isElectron && AppBridge.windowControls?.toggleMaximize) {
            AppBridge.windowControls.toggleMaximize();
          }
        });
      },

      hasDarkHeader() {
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
          (noteOverlay.classList.contains('active') || (noteOverlay.style.display && noteOverlay.style.display !== 'none'))
        ) {
          return true;
        }
        const todoOverlay = getTodoEditOverlayElement();
        if (
          todoOverlay &&
          (todoOverlay.classList.contains('active') || (todoOverlay.style.display && todoOverlay.style.display !== 'none'))
        ) {
          return true;
        }
        return false;
      },

      updateContrast() {
        if (typeof document === 'undefined') return;
        const winControls = getWindowControlsRefs().controlsEl;
        if (!winControls) return;
        const isDark = this.hasDarkHeader();
        winControls.classList.toggle('on-dark-header', isDark);
        winControls.classList.toggle('on-light-surface', !isDark);
      },

      setupContrastObserver() {
        if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') return;
        const observer = new MutationObserver(() => {
          this.updateContrast();
        });
        try {
          observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['class', 'style'],
            subtree: false,
          });
          const screenMain = getScreenMainElement();
          if (screenMain) {
            observer.observe(screenMain, { attributes: true, attributeFilter: ['class', 'style'] });
          }
          const noteOverlay = getNoteEditOverlayElement();
          if (noteOverlay) {
            observer.observe(noteOverlay, { attributes: true, attributeFilter: ['class', 'style'] });
          }
        } catch {}
      },
    },

    fs: {
      hasNativeFS() {
        return !!(g.electronAPI?.readFile || g.electronAPI?.selectFolder);
      },
      async selectFolder() {
        if (g.electronAPI?.selectFolder) {
          return await g.electronAPI.selectFolder();
        }
        return null;
      },
      async getWorkspacePath() {
        if (g.electronAPI?.getWorkspacePath) {
          return await g.electronAPI.getWorkspacePath();
        }
        return null;
      },
      async setWorkspacePath(folderPath: string, options?: unknown) {
        if (g.electronAPI?.setWorkspacePath) {
          return await g.electronAPI.setWorkspacePath(folderPath, options);
        }
        return null;
      },
      async readFile(relativePath: string) {
        if (g.electronAPI?.readFile) {
          return await g.electronAPI.readFile(relativePath);
        }
        return null;
      },
      async readAsset(relativePath: string) {
        if (g.electronAPI?.readAsset) {
          return await g.electronAPI.readAsset(relativePath);
        }
        return null;
      },
      async writeFile(relativePath: string, content: string) {
        if (g.electronAPI?.writeFile) {
          return await g.electronAPI.writeFile(relativePath, content);
        }
        return null;
      },
      async deleteFile(relativePath: string) {
        if (g.electronAPI?.deleteFile) {
          return await g.electronAPI.deleteFile(relativePath);
        }
        return null;
      },
      async fileExists(relativePath: string) {
        if (g.electronAPI?.fileExists) {
          return await g.electronAPI.fileExists(relativePath);
        }
        return null;
      },
      async listFiles(subDir: string) {
        if (g.electronAPI?.listFiles) {
          return await g.electronAPI.listFiles(subDir);
        }
        return null;
      },
    },

    calendarSync: {
      isSupported() {
        return !!(g.electronAPI && typeof g.electronAPI.runCalendarSyncScript === 'function');
      },
      async getSyncScriptPath(workspacePath = '') {
        if (g.electronAPI && typeof g.electronAPI.getSyncScriptPath === 'function') {
          return await g.electronAPI.getSyncScriptPath(workspacePath);
        }
        return null;
      },
      async runLocalSyncScript(workspacePath = '') {
        if (g.electronAPI && typeof g.electronAPI.runCalendarSyncScript === 'function') {
          return await g.electronAPI.runCalendarSyncScript(workspacePath);
        }
        throw new Error('Local calendar sync execution is only available in desktop environment');
      },
    },

    sync: {
      broadcast(msg: unknown) {
        if (g.electronAPI?.broadcastSync) {
          try {
            g.electronAPI.broadcastSync(msg);
          } catch {}
        }
      },
      onMessage(callback: (msg: unknown) => void) {
        if (typeof callback !== 'function') return () => {};
        if (g.electronAPI?.onSyncMessage) {
          return g.electronAPI.onSyncMessage(callback);
        }
        return () => {};
      },
    },

    noteWindow: {
      _cachedOpenNotes: new Set<string>(),
      _listeners: new Set<(notes: string[]) => void>(),
      _initialized: false,
      _channel: null as BroadcastChannel | null,

      init() {
        if (this._initialized) return;
        this._initialized = true;

        if (g.electronAPI?.getOpenNotes) {
          g.electronAPI
            .getOpenNotes()
            .then((notes: string[]) => {
              if (Array.isArray(notes)) {
                this._cachedOpenNotes = new Set(notes);
                this._notifyListeners();
              }
            })
            .catch(() => {});
        }

        if (g.electronAPI?.onOpenNotesChanged) {
          g.electronAPI.onOpenNotesChanged((notes: string[]) => {
            if (Array.isArray(notes)) {
              this._cachedOpenNotes = new Set(notes);
              this._notifyListeners();
            }
          });
        }

        if (typeof BroadcastChannel !== 'undefined') {
          try {
            this._channel = new BroadcastChannel('secretary-open-notes');
            this._channel.onmessage = (e: MessageEvent) => {
              if (e.data?.type === 'OPEN_NOTE_ANNOUNCE') {
                if (e.data.noteId) this._cachedOpenNotes.add(e.data.noteId);
                if (e.data.path) this._cachedOpenNotes.add(this._norm(e.data.path));
                this._notifyListeners();
              } else if (e.data?.type === 'CLOSE_NOTE_ANNOUNCE') {
                if (e.data.noteId) this._cachedOpenNotes.delete(e.data.noteId);
                if (e.data.path) this._cachedOpenNotes.delete(this._norm(e.data.path));
                this._notifyListeners();
              }
            };
          } catch {}
        }
      },

      _norm(p: string) {
        if (!p) return '';
        return String(p).replace(/\\/g, '/').replace(/^\/+/, '').trim();
      },

      _notifyListeners() {
        const notes = Array.from(this._cachedOpenNotes) as string[];
        for (const cb of Array.from(this._listeners) as Array<(notes: string[]) => void>) {
          try {
            cb(notes);
          } catch (err) {
            console.warn('AppBridge.noteWindow listener error:', err);
          }
        }
      },

      async getOpenNotes() {
        if (g.electronAPI?.getOpenNotes) {
          try {
            const list = await g.electronAPI.getOpenNotes();
            if (Array.isArray(list)) {
              this._cachedOpenNotes = new Set(list);
            }
          } catch {}
        }
        return Array.from(this._cachedOpenNotes);
      },

      isNoteOpen(noteId: string, path: string) {
        const targetId = noteId && typeof noteId === 'string' ? noteId.trim() : '';
        const targetPath = this._norm(path);
        if (findNoteWindow({ id: targetId, path: targetPath })) return true;
        if (targetId && this._cachedOpenNotes.has(targetId)) return true;
        if (targetPath && this._cachedOpenNotes.has(targetPath)) return true;
        return false;
      },

      onOpenNotesChanged(callback: (notes: string[]) => void) {
        if (typeof callback !== 'function') return () => {};
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
      },

      open(noteId: string, path: string) {
        if (canShareNoteWindows()) {
          if (focusNoteWindow({ id: noteId, path })) return true;
          return openNoteWindow(() => host().openNoteOverlay(path || noteId, null, null, false, null, { sameWindow: true }));
        }
        if (g.electronAPI?.openNoteWindow) {
          g.electronAPI.openNoteWindow(noteId, path);
          return true;
        }
        try {
          const url = new URL(g.location.href);
          if (noteId) {
            url.hash = `note=${encodeURIComponent(noteId)}`;
          } else if (path) {
            url.hash = `path=${encodeURIComponent(path)}`;
          }
          const reserved = takeReservedNoteWindow();
          if (reserved) {
            reserved.location.replace(url.toString());
            return true;
          }
          const openedWin = isMacSafariWebApp()
            ? g.open(url.toString(), '_blank', noteWindowFeatures())
            : g.open(url.toString(), '_blank');
          return openedWin !== null;
        } catch (e) {
          console.warn('AppBridge.noteWindow.open failed', e);
          return false;
        }
      },

      /** A note window that shares this app was closed. */
      notifyNoteClosed(noteId: string, path: string) {
        try {
          this._channel?.postMessage({ type: 'CLOSE_NOTE_ANNOUNCE', noteId, path });
        } catch {}
        this._notifyListeners();
      },

      notifyActiveNote(noteId: string, path: string) {
        const w = host();
        if (isInNoteWindow()) this._notifyListeners();
        const isStandalone =
          isInNoteWindow() ||
          typeof document !== 'undefined' &&
          (document.body.classList.contains('note-window-standalone') || w._isFocusedMode || AppBridge.isFocusedNoteMode());
        if (isStandalone) {
          if (g.electronAPI?.notifyActiveNoteChanged && !isInNoteWindow()) {
            g.electronAPI.notifyActiveNoteChanged(noteId, path);
          }
          if (this._channel) {
            try {
              this._channel.postMessage({
                type: 'OPEN_NOTE_ANNOUNCE',
                noteId: noteId || '',
                path: path || '',
              });
            } catch {}
          }
        }
      },
    },

    chatWindow: {
      open() {
        if (g.electronAPI?.openChatWindow) {
          g.electronAPI.openChatWindow();
          return true;
        }
        try {
          const url = new URL(g.location.href);
          url.hash = 'chat-window=true';
          g.open(url.toString(), '_blank', 'noopener,width=480,height=720');
          return true;
        } catch (e) {
          console.warn('AppBridge.chatWindow.open failed', e);
          return false;
        }
      },
    },

    focusWindow: {
      openPip() {
        if (g.electronAPI?.openFocusPipWindow) {
          g.electronAPI.openFocusPipWindow();
          return true;
        }
        try {
          const url = new URL(g.location.href);
          url.hash = 'focus-pip=true';
          g.open(url.toString(), '_blank', 'noopener,width=320,height=150');
          return true;
        } catch (e) {
          console.warn('AppBridge.focusWindow.openPip failed', e);
          return false;
        }
      },
    },

    dialogs: {
      async showSaveDialog(options: unknown) {
        if (g.electronAPI?.showSaveDialog) {
          return await g.electronAPI.showSaveDialog(options);
        }
        return null;
      },
    },

    omnibar: {
      onTrigger(callback: () => void) {
        if (typeof callback !== 'function') return;
        if (g.electronAPI?.onOmnibarTrigger) {
          g.electronAPI.onOmnibarTrigger(callback);
        }
      },
    },

    theme: {
      notifyChanged(theme: string) {
        if (g.electronAPI?.notifyThemeChanged) {
          try {
            g.electronAPI.notifyThemeChanged(theme);
          } catch {}
        }
      },
    },

    isFocusedNoteMode() {
      const w = host();
      if (w._isFocusedMode) return true;
      if (typeof document !== 'undefined' && document.body?.classList?.contains('focused-note-mode')) return true;
      if (typeof location !== 'undefined' && location.hash) {
        const hash = location.hash.replace(/^#/, '');
        if (
          hash.startsWith('note=') ||
          hash.startsWith('path=') ||
          hash.startsWith('preloaded=true') ||
          hash === 'preloaded=true'
        ) {
          return true;
        }
      }
      return false;
    },

    isStandaloneChildWindow() {
      if (typeof document !== 'undefined' && document.body) {
        if (
          document.body.classList.contains('note-window-standalone') ||
          document.body.classList.contains('secretary-window-standalone') ||
          document.body.classList.contains('chat-window-mode') ||
          document.body.classList.contains('focus-pip-mode') ||
          document.body.classList.contains('focused-note-mode')
        ) {
          return true;
        }
        if (getTopbarMainRowElement()) {
          return false;
        }
      }
      if (typeof location !== 'undefined') {
        if (
          location.pathname &&
          (location.pathname.includes('secretary-window') || location.pathname.includes('note-window'))
        ) {
          return true;
        }
        if (location.hash && (location.hash.includes('chat-window') || location.hash.includes('focus-pip'))) {
          return true;
        }
      }
      return false;
    },

    isNoteModal() {
      return !this.isFocusedNoteMode();
    },

    notifications: {
      async isSupported() {
        if (g.electronAPI?.showNotification) return true;
        if (typeof Notification !== 'undefined') return true;
        return false;
      },
      async requestPermission() {
        if (typeof Notification !== 'undefined' && Notification.requestPermission) {
          try {
            return await Notification.requestPermission();
          } catch {
            return 'denied';
          }
        }
        return 'granted';
      },
      show(title: string, options: { body?: string; icon?: string } = {}) {
        if (g.electronAPI?.showNotification) {
          try {
            g.electronAPI.showNotification(title, options);
            return true;
          } catch {}
        }
        if (typeof Notification !== 'undefined') {
          if (Notification.permission === 'granted') {
            try {
              new Notification(title, {
                body: options.body || '',
                icon: options.icon || undefined,
              });
              return true;
            } catch (e) {
              console.warn('Native browser notification error', e);
            }
          } else if (Notification.permission !== 'denied' && Notification.requestPermission) {
            Notification.requestPermission().then((p) => {
              if (p === 'granted') {
                try {
                  new Notification(title, {
                    body: options.body || '',
                    icon: options.icon || undefined,
                  });
                } catch {}
              }
            });
          }
        }
        return false;
      },
    },
  };

  AppBridge.getSystemAccentColor = (...args: unknown[]) => AppBridge.windowControls.getSystemAccentColor(...args);
  AppBridge.onSystemAccentColorChanged = (...args: unknown[]) =>
    AppBridge.windowControls.onSystemAccentColorChanged(...args);
  AppBridge.setProgressBar = (...args: unknown[]) => AppBridge.windowControls.setProgressBar(...args);
  AppBridge.onAppAction = (...args: unknown[]) => AppBridge.windowControls.onAppAction(...args);

  return AppBridge;
}

export function installPlatformModule(): void {
  const g = host();
  const AppBridge = createAppBridge();
  g.AppBridge = AppBridge;
  g.AppWindowManager = AppBridge.windowManager;
  g.isElectron = () => AppBridge.isElectron;
  g.isFocusedNoteWindow = () => AppBridge.isFocusedNoteMode();
  g.isNoteEditorModal = () => AppBridge.isNoteModal();

  try {
    const _runNoteWindowInit =
      typeof g.__onSecretaryReactMounted === 'function' ? g.__onSecretaryReactMounted : (fn: () => void) => fn();
    _runNoteWindowInit(() => {
      AppBridge.noteWindow.init();
    });
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const initLegacyWindowManager = () => {
        if (!g.__SECRETARY_REACT_MOUNTED__) {
          AppBridge.windowManager.init();
        }
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLegacyWindowManager);
      } else {
        initLegacyWindowManager();
      }

      const handleUnload = () => {
        if (g.currentNote && AppBridge.isFocusedNoteMode() && AppBridge.noteWindow._channel) {
          try {
            AppBridge.noteWindow._channel.postMessage({
              type: 'CLOSE_NOTE_ANNOUNCE',
              noteId: g.currentNote.id || '',
              path: g.currentNote.path || '',
            });
          } catch {}
        }
      };
      window.addEventListener('pagehide', handleUnload);
      window.addEventListener('beforeunload', handleUnload);
    }
  } catch {}
}
