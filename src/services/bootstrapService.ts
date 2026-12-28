import { getSettings } from '../store/domain/settingsStore';
import { setFloatingChatOpenStore } from '../store/appChromeStore';
import { getFloatingChatWindowEl } from '../store/chatPanelStore';
import { startAppUpdateChecks } from './appUpdate';

/**
 * Application startup & lifecycle bootstrap service (Step 3.5b).
 * Replaces the legacy `js/app-init.js` entry script once React and classic globals are ready.
 */

interface BootstrapGlobals {
  loadLocalSettings?: () => void;
  applySettings?: () => void;
  bindResponsiveLayoutHooks?: () => void;
  checkPendingEmailLinkAuth?: () => Promise<void> | void;
  _hasActiveOrMountingWorkspace?: () => boolean;
  isLocalFolderOptionAvailable?: () => boolean;
  mountFolder?: (handle: { name: string }) => Promise<void> | void;
  renderBrowserCompatibilityOptions?: () => void;
  renderFocusPipHud?: () => void;
  checkSavedFolder?: () => Promise<void> | void;
  checkSavedFolderPromise?: Promise<unknown>;
  applyHashState?: () => Promise<void> | void;
  setFocusedMode?: (enabled: boolean) => void;
  handleElectronOpenNote?: (payload: { noteId?: string; path?: string }) => Promise<void> | void;
  updateCloudSyncUI?: (status?: unknown) => void;
  renderAppVersionBanner?: (status?: unknown) => void;
  createNote?: () => void;
  openNoteEditModal?: (note: unknown, isNew: boolean) => void;
  switchTab?: (tab: string) => void;
  FirebaseSyncService?: {
    onStatusChange?: (cb: (status: unknown) => void) => void;
    onVersionChange?: (cb: (status: unknown) => void) => void;
    listenAppVersion?: () => void;
  };
  AppBridge?: {
    fs?: { hasNativeFS?: () => boolean };
    onAppAction?: (cb: (action: string) => void) => void;
  };
  electronAPI?: {
    onOpenNote?: (cb: (payload: { noteId?: string; path?: string }) => void) => void;
    onAppAction?: (cb: (action: string) => void) => void;
  };
  showDirectoryPicker?: unknown;
}

let _bootstrapped = false;

export function initHashRouting(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const g = window as unknown as BootstrapGlobals;
  if (g._hasActiveOrMountingWorkspace?.()) return;

  const hash = window.location.hash || '';
  const isCompanion =
    hash.includes('chat-window=true') ||
    document.body.classList.contains('secretary-window-standalone');
  if (isCompanion) {
    document.body.classList.add('chat-window-mode');
    setFloatingChatOpenStore(true);
    setTimeout(() => {
      const floating = getFloatingChatWindowEl();
      if (floating) floating.classList.add('is-open');
    }, 50);
  }
  if (hash.includes('focus-pip=true')) {
    document.body.classList.add('focus-pip-mode');
    setTimeout(() => {
      g.renderFocusPipHud?.();
    }, 100);
  }
  const isPreloaded = hash.includes('preloaded=true');
  const m = !hash.includes('tab=') ? hash.match(/[#&](note|path)=([^&]+)/) : null;
  if (m || isPreloaded) {
    g.setFocusedMode?.(true);
  }
}

export function startSecretaryApp(): void {
  if (typeof window === 'undefined' || _bootstrapped) return;
  _bootstrapped = true;

  const g = window as unknown as BootstrapGlobals;

  g.loadLocalSettings?.();
  g.applySettings?.();
  g.bindResponsiveLayoutHooks?.();
  void g.checkPendingEmailLinkAuth?.();

  const hasLocalFolderOption =
    typeof g.isLocalFolderOptionAvailable === 'function'
      ? g.isLocalFolderOptionAvailable()
      : typeof g.showDirectoryPicker !== 'undefined' || Boolean(g.AppBridge?.fs?.hasNativeFS?.());

  if (!g._hasActiveOrMountingWorkspace?.() && !hasLocalFolderOption) {
    const storedSettings = getSettings() as { storageEngine?: string } | undefined;
    if (storedSettings?.storageEngine === 'firebase') {
      void g.mountFolder?.({ name: 'Firebase Cloud Vault' });
    } else {
      g.renderBrowserCompatibilityOptions?.();
    }
  }

  initHashRouting();

  if (hasLocalFolderOption && typeof g.checkSavedFolder === 'function') {
    g.checkSavedFolderPromise = Promise.resolve(g.checkSavedFolder());
  }

  window.addEventListener('hashchange', () => {
    const hash = window.location.hash || '';
    if (hash && !hash.includes('tab=') && (hash.includes('note=') || hash.includes('path='))) {
      g.setFocusedMode?.(true);
    }
    void g.applyHashState?.();
  });

  if (g.electronAPI?.onOpenNote) {
    g.electronAPI.onOpenNote((payload) => {
      void g.handleElectronOpenNote?.(payload);
    });
  }

  if (g.FirebaseSyncService) {
    g.FirebaseSyncService.onStatusChange?.((status) => {
      g.updateCloudSyncUI?.(status);
    });
    g.FirebaseSyncService.onVersionChange?.((versionStatus) => {
      g.renderAppVersionBanner?.(versionStatus);
    });
    g.FirebaseSyncService.listenAppVersion?.();
  }

  const isMainWindow = !['note-window-standalone', 'secretary-window-standalone'].some((name) => document.body.classList.contains(name));
  if (isMainWindow) startAppUpdateChecks();

  const listenAction = g.AppBridge?.onAppAction || g.electronAPI?.onAppAction;
  if (listenAction) {
    listenAction((action) => {
      if (action === 'new-note') {
        if (typeof g.createNote === 'function') {
          g.createNote();
        } else if (typeof g.openNoteEditModal === 'function') {
          g.openNoteEditModal(null, true);
        }
      } else if (action === 'planner') {
        g.switchTab?.('planner');
      }
    });
  }
}

export function resetBootstrapForTest(): void {
  _bootstrapped = false;
}
