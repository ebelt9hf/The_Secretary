// @ts-nocheck
import { appChromeStoreBridge } from '../store/appChromeStore';
/**
 * Workspace mounting, folder picker, landing screen, and electron open-note handling.
 * Replaces legacy `js/app-workspace.js`.
 */

// Workspace lifecycle: start screen, folder picker, opening a workspace, and loading its data.

export const SECRETARY_FOLDER_PICKER_ID = 'secretary-last-folder';
globalThis.rememberedFolderHandle = null;
let _resumableFolderHandle = null; // the folder behind the start screen's resume button

/**
 * When opening a folder or the demo from the landing screen. After signing out, the app would
 * otherwise still use the locked vault and drop every save. A folder that belongs to a vault
 * switches back to it when its settings are loaded.
 */
export function useFolderStorage() {
  if (typeof settings === 'object' && settings) {
    settings.storageEngine = 'filesystem';
    try { saveLocalSettings(); } catch (e) {}
  }
  if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.setStorageEngine === 'function') {
    StorageAPI.setStorageEngine('filesystem');
  }
  if (window.FirebaseSyncService?.state) {
    window.FirebaseSyncService.state.engine = 'filesystem';
    window.FirebaseSyncService.state.status = window.FirebaseSyncService.STATUS?.DISCONNECTED || 'disconnected';
  }
}

export function getPreferredFolderStartInHandle() {
  return rootHandle || globalThis.rememberedFolderHandle || null;
}

export async function showSecretaryFolderPicker(startInHandle = null) {
  if (window.AppBridge?.fs) {
    const res = await window.AppBridge.fs.selectFolder();
    if (res) return res;
    if (window.AppBridge.fs.hasNativeFS()) {
      const err = new Error('Folder selection canceled');
      err.name = 'AbortError';
      throw err;
    }
  }
  const options = { mode: 'readwrite' };
  const preferredHandle = startInHandle || getPreferredFolderStartInHandle();
  if (preferredHandle) {
    options.startIn = preferredHandle;
  }

  try {
    return await window.showDirectoryPicker({ ...options, id: SECRETARY_FOLDER_PICKER_ID });
  } catch (e) {
    if (e.name === 'AbortError') throw e;

    // If the error was not an abort, it might be due to an invalid/stale startIn handle.
    // Try to open the picker without the startIn option.
    const cleanOptions = { mode: 'readwrite' };
    try {
      return await window.showDirectoryPicker({ ...cleanOptions, id: SECRETARY_FOLDER_PICKER_ID });
    } catch (fallbackErr) {
      if (fallbackErr && fallbackErr.name === 'AbortError') throw fallbackErr;
      try {
        return await window.showDirectoryPicker({ mode: 'readwrite' });
      } catch (lastErr) {
        throw lastErr;
      }
    }
  }
}

export function updateStartupProgress(pct, stepText) {
  const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
  const { startScreen } = SecretaryUI;
  startScreen.set('isProgressVisible', true);
  startScreen.set('progressPercent', clampedPct);
  if (stepText) startScreen.set('progressText', stepText);

  // Mirror startup progress to native Windows taskbar
  if (clampedPct >= 100) {
    window.AppBridge?.setProgressBar(-1);
  } else {
    window.AppBridge?.setProgressBar(clampedPct / 100);
  }
}

export function setLandingBusy(isBusy, message = '') {
  const { startScreen } = SecretaryUI;
  startScreen.set('isBusy', !!isBusy);
  startScreen.set('statusText', isBusy ? (message || (typeof t === 'function' ? t('common.loading') : 'Loading…')) : '');
  startScreen.set('isProgressVisible', !!isBusy);
}

export function setStartupState(nextState) {
  startupState = nextState;
  const base = (typeof rootHandle !== 'undefined' && rootHandle?.name) || settings?.folder?.last || '';
  if (!base) return;
  SecretaryUI.startScreen.set('workspaceLabel', startupState === 'BOOT_HYDRATING' ? `${base} · Indexing...` : base);
}

// The first workspace that this window opens can be the one of the other windows, such as after a reload
globalThis._hasOpenedWorkspace = false;

/** Mount a directory handle: load data and switch to the main screen. */
// ═══ App Init ═══
/** With `usesFolderStorage`, the app leaves the vault once the desktop app has accepted the folder. */
export async function mountFolder(handle, { usesFolderStorage = false } = {}) {
  if (rootHandle) await StorageAPI.closeOtherWindows?.();
  _isMountingFolder = true;
  if (typeof showLandingStep === 'function') {
    showLandingStep('welcome');
  }
  if (typeof perfTelemetry !== 'undefined' && perfTelemetry?.startup) {
    perfTelemetry.startup.mountStartedAt = performance.now();
  }
  setLandingBusy(true, typeof t === 'function' ? t('landing.loadingFolder') : 'Loading folder…');
  updateStartupProgress(5, (typeof t === 'function' ? t('landing.loadingFolder') : null) || 'Loading folder…');
  setStartupState('BOOT_MINIMAL');

  const storage = typeof StorageAPI !== 'undefined' ? StorageAPI : null;
  if (rootHandle) await storage?.flushPendingSaves?.();
  window.CalendarSyncService?.stopAutoSync?.(); // starts again after loading

  // Reset folder-scoped runtime caches before loading a new workspace folder. From here on, timers
  // must not save a list until the new workspace's data is in it.
  storage?.blockListSavesUntilLoaded?.();
  storage?.clearNoteCache?.();
  manifest = [];
  todosManifest = [];
  plannerEvents = [];
  colleaguesDb = null;
  metadataBuffer = [];
  metadataById = new Map();
  metadataByPath = new Map();
  metadataShardIndexCache = null;
  metadataHydrationProgress = { done: 0, total: 0, running: false };
  plannerLoadState = 'idle';
  noteContentCache = {};
  notePreviewCache = {};
  globalThis.collaborativeDataCache = {};
  htmlLRUCache = new Map();
  previewLRUCache = new Map();
  collabLRUCache = new Map();

  rootHandle = handle;
  try {
    if (window.AppBridge?.fs?.setWorkspacePath) {
      // Without a path, the desktop app must not go on with the previous folder.
      const opened = await window.AppBridge.fs.setWorkspacePath(handle?.path || null, { isTemporary: isDemoOpen(), isReopened: Boolean(globalThis._hasOpenedWorkspace) }).catch(() => null);
      if (!opened && window.AppBridge.fs.hasNativeFS?.()) {
        // The desktop app still writes to the previous folder.
        storage?.closeWorkspace?.();
        throw new Error(handle?.path || handle?.name);
      }
      // Loads that started until now have read the previous folder.
      storage?.blockListSavesUntilLoaded?.();
    }
    if (usesFolderStorage) useFolderStorage();
    globalThis._hasOpenedWorkspace = true;
    globalThis.rememberedFolderHandle = handle;
    if (typeof settings !== 'undefined' && settings) {
      if (!settings.folder) settings.folder = {};
      settings.folder.last = handle?.name || '';
      if (handle?.path) {
        settings.folder.path = handle.path;
      }
    }
    if (handle?.path) {
      window.folderPath = handle.path;
      window.currentWorkspacePath = handle.path;
      if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.setDetectedWorkspacePath === 'function') {
        CalendarSyncService.setDetectedWorkspacePath(handle.path);
      }
    }
    saveLocalSettings();
    if (typeof clearTopicMemoryCaches === 'function') clearTopicMemoryCaches();
    const mount = storage?.startLoad?.();
    const isSuperseded = () => {
      if (!storage?.isWorkspaceLeft?.(mount)) return false;
      if (!rootHandle) _isMountingFolder = false; // closed, not replaced by another workspace
      return true;
    };
    // Saving todos merges them with the stored ones, so it is safe before they are loaded. Note
    // windows never load them, but can add some.
    storage?.allowListSaves?.('todos');

    // Set up cross-window sync channel
    if (typeof _syncChannel !== 'undefined' && _syncChannel) { try { _syncChannel.close(); } catch(e) {} }
    if (typeof BroadcastChannel !== 'undefined' && typeof _syncChannel !== 'undefined') {
      _syncChannel = new BroadcastChannel('secretary-sync');
      if (typeof handleSyncMessage === 'function') {
        _syncChannel.onmessage = handleSyncMessage;
      }
    }
    
    if (typeof _unsubscribeElectronSync !== 'undefined' && typeof _unsubscribeElectronSync === 'function') {
      try { _unsubscribeElectronSync(); } catch(e) {}
      _unsubscribeElectronSync = null;
    }
    if (window.AppBridge?.sync && typeof handleSyncMessage === 'function') {
      const unsub = window.AppBridge.sync.onMessage((msg) => {
        handleSyncMessage({ data: msg });
      });
      if (typeof _unsubscribeElectronSync !== 'undefined') {
        _unsubscribeElectronSync = unsub;
      }
    }
    SecretaryUI.startScreen.set('workspaceLabel', handle.name);

    const isVirtualWorkspace = Boolean(handle?.isVirtual || handle?.isDemo || handle?.name === 'Demo Workspace (Sandbox)');
    if (isVirtualWorkspace) {
      if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
      if (window.StorageAPI) window.StorageAPI.setStorageEngine('filesystem');
      if (window.FirebaseSyncService?.state) {
        window.FirebaseSyncService.state.engine = 'filesystem';
        window.FirebaseSyncService.state.status = window.FirebaseSyncService.STATUS?.DISCONNECTED || 'disconnected';
      }
    }

    // Critical path: settings & storageEngine first, then auto-unlock if firebase, then metadata/manifest.
    try { await loadSettingsFromFolder(); } catch (e) { /* ignore */ }
    if (isVirtualWorkspace) {
      if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
      if (window.StorageAPI) window.StorageAPI.setStorageEngine('filesystem');
      if (window.FirebaseSyncService?.state) {
        window.FirebaseSyncService.state.engine = 'filesystem';
        window.FirebaseSyncService.state.status = window.FirebaseSyncService.STATUS?.DISCONNECTED || 'disconnected';
      }
    }
    if (!isVirtualWorkspace && settings && settings.storageEngine === 'firebase') {
      if (window.StorageAPI) window.StorageAPI.setStorageEngine('firebase');
      if (window.FirebaseSyncService) {
        try {
          await window.FirebaseSyncService.loadPersistedVaultMeta();
          if (settings.rememberPassphrase === true && typeof window.FirebaseSyncService.getSavedPassphrase === 'function') {
            const savedPass = await window.FirebaseSyncService.getSavedPassphrase();
            if (savedPass) {
              await window.FirebaseSyncService.unlockVault(savedPass);
            }
          }
        } catch (e) {
          console.warn('Initial auto-unlock failed:', e);
        }
        try { await storage?.sendLockedEdits?.(); } catch (e) { console.warn('Edits made while the vault was locked are sent later', e); }
      }
    }
    if (isSuperseded()) return;
    await loadManifest();
    if (isSuperseded()) return;

    // Dedicated note window fast-path: immediately display main screen and load note without blocking on heavy main app assets
    const isFocused = _isFocusedMode || (typeof isFocusedNoteWindow === 'function' && isFocusedNoteWindow()) || (location.hash && !location.hash.includes('tab=') && (location.hash.includes('note=') || location.hash.includes('path=') || location.hash.includes('preloaded=true')));
    if (isFocused) {
      _isFocusedMode = true;
      document.body.classList.add('focused-note-mode');
      if (typeof SecretaryUI !== 'undefined' && SecretaryUI.navigation) {
        SecretaryUI.navigation.set('screen', 'main');
      }
      setLandingBusy(false);
      _isMountingFolder = false;
      if (location.hash && location.hash.length > 1) {
        await applyHashState();
      }
      if (typeof loadPlanner === 'function') {
        loadPlanner().catch(e => console.warn('Background planner load failed in focused mode:', e));
      }
      return;
    }

    // Standalone Secretary Companion Window fast-path: immediately display chat without full app loading or notes preload
    const isSecretaryCompanion = document.body.classList.contains('secretary-window-standalone') ||
                                 document.body.classList.contains('chat-window-mode') ||
                                 (location.hash && location.hash.includes('chat-window=true'));
    if (isSecretaryCompanion) {
      document.body.classList.add('chat-window-mode');
      if (typeof SecretaryUI !== 'undefined' && SecretaryUI.navigation) {
        SecretaryUI.navigation.set('screen', 'main');
      }
      setLandingBusy(false);

      // Lightweight index for tasks/context attachments without scanning/preloading note contents
      try { await loadTodosManifest({ nonDoneOnly: true }); } catch (e) {}

      // Restore chat history from workspace folder
      try {
        if (window.AIChatController && typeof window.AIChatController.loadChatHistoryFromFolder === 'function') {
          await window.AIChatController.loadChatHistoryFromFolder();
        }
      } catch (e) {
        console.warn('Failed restoring chat history on mount', e);
      }

      if (window.AIChatController && typeof window.AIChatController.render === 'function') {
        window.AIChatController.render();
      }

      const floating = document.getElementById('floating-secretary-chat');
      if (floating) floating.classList.add('is-open');
      _isMountingFolder = false;
      return;
    }

    updateStartupProgress(15, t('landing.loadingWorkspace') || 'Loading workspace…');

    await loadTodosManifest({ nonDoneOnly: true });
    if (isSuperseded()) return;
    updateStartupProgress(40, t('landing.loadingWorkspace') || 'Loading workspace…');

    if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    try { await loadPlanner(); } catch(e) { console.warn('Planner load failed', e); }
    if (isSuperseded()) return;
    updateStartupProgress(75, t('landing.loadingWorkspace') || 'Loading workspace…');

    try {
      if (typeof ensureColleaguesWorkspaceReady === 'function') {
        await ensureColleaguesWorkspaceReady();
      }
    } catch (e) {
      console.warn('Colleagues load/migration failed', e);
    }
    if (isSuperseded()) return;
    try { await runFirstStartSetupIfNeeded(); } catch (e) { console.warn('First-run setup skipped', e); }

    updateStartupProgress(100, t('landing.readyProgress') || 'Ready!');

    try {
      if (location.hash && location.hash.length > 1) {
        await applyHashState();
      } else {
        await switchTab('planner');
      }
      if (typeof renderPlanner === 'function' && activeTab === 'planner') {
        renderPlanner();
      }
    } catch (routeErr) {
      console.warn('Post-startup route/tab initialization error:', routeErr);
      if (typeof switchTab === 'function') {
        try { await switchTab('planner'); } catch (e) {}
      }
    } finally {
      _isMountingFolder = false;
      if (typeof SecretaryUI !== 'undefined' && SecretaryUI.navigation) {
        SecretaryUI.navigation.set('screen', 'main');
      }
      setLandingBusy(false);
    }
    if (!_isFocusedMode) {
      if (typeof setupGroupNavResize === 'function') setupGroupNavResize();
      if (typeof updateSubRowVisibility === 'function') updateSubRowVisibility();
    }
    if (typeof perfTelemetry !== 'undefined' && perfTelemetry?.startup) {
      perfTelemetry.startup.plannerVisibleMs = Math.round(performance.now() - (perfTelemetry.startup.mountStartedAt || performance.now()));
    }

    // Determine whether this is a brand-new empty workspace folder vs an existing folder
    let isNewWorkspaceFolder = false;
    try {
      const noteCount = (manifest && manifest.length) || 0;
      const todoCount = (typeof todosManifest !== 'undefined' && todosManifest && todosManifest.length) || 0;
      const folderName = (handle && handle.name) ? handle.name : 'default';
      const folderInitKey = 'secretary_folder_init_' + folderName;
      const isFolderInitInStorage = localStorage.getItem(folderInitKey) === 'true';
      const isFolderInitInSettings = settings && settings.folderInitialized === true;

      if (noteCount === 0 && todoCount === 0 && !isFolderInitInStorage && !isFolderInitInSettings) {
        isNewWorkspaceFolder = true;
      }
    } catch (e) {
      console.warn('Error checking if new workspace folder:', e);
    }

    // ensure prefs UI shows current folder
    try { renderPrefs(); } catch(e){}

    toast(t('common.folderLoaded', { folder: handle.name, count: manifest.length, noteWord: word('note', manifest.length) }));

    setStartupState('BOOT_HYDRATING');
    if (typeof perfTelemetry !== 'undefined' && perfTelemetry?.startup) {
      perfTelemetry.startup.hydrationStartedAt = performance.now();
    }
    queueBackgroundHydration(isNewWorkspaceFolder);
  } catch (e) {
    _isMountingFolder = false;
    setLandingBusy(false);
    throw e;
  }
  setLandingBusy(false);
}

export function queueBackgroundHydration(isNewWorkspaceFolder = false) {
  const storage = typeof StorageAPI !== 'undefined' ? StorageAPI : null;
  const load = storage?.startLoad?.();
  const isOutdated = () => Boolean(storage?.isWorkspaceLeft?.(load));
  setTimeout(async () => {
    try {
      if (isOutdated()) return;
      // Preload only notes from the last 4 weeks in the background (older notes load on demand)
      if (typeof StorageAPI !== 'undefined' && StorageAPI) {
        try {
          if (typeof StorageAPI.preloadRecentNotes === 'function') {
            await Promise.race([
              StorageAPI.preloadRecentNotes({ weeks: 4, maxNotes: 200 }),
              new Promise((_, reject) => setTimeout(() => reject(new Error('preloadRecentNotes timeout')), 15000))
            ]);
          }
        } catch (preloadErr) {
          console.warn('Background recent notes preload encountered timeout or error:', preloadErr);
        }
      }
      try {
        if (typeof preloadAllWorkstreamMemories === 'function') {
          await preloadAllWorkstreamMemories();
          if (isOutdated()) return;
        } else if (window.WorkstreamMemoryEngine && typeof window.WorkstreamMemoryEngine.preloadAllWorkstreamMemories === 'function') {
          await window.WorkstreamMemoryEngine.preloadAllWorkstreamMemories();
        }
      } catch (e) {
        console.warn('Failed preloading workstream memories in background', e);
      }
      try {
        if (window.AIChatController && typeof window.AIChatController.loadChatHistoryFromFolder === 'function') {
          await window.AIChatController.loadChatHistoryFromFolder();
        }
      } catch (e) {
        console.warn('Failed restoring chat history in background', e);
      }
      if (isOutdated()) return;
      await ensureNoteStoragePaths();
      if (isOutdated()) return;
      if (typeof ensureTodosManifestFullyLoaded === 'function') {
        await ensureTodosManifestFullyLoaded();
      }
      if (isOutdated()) return;
      await hydrateMetadataFromManifestIncremental({ chunkSize: 100, maxAgeDays: 28 });
      if (isOutdated()) return;
      if (typeof indexCollaborativeData === 'function') {
        await indexCollaborativeData({ maxAgeDays: 28 });
      }
      if (isOutdated()) return;
      await migrateFavicons();
    } catch (e) {
      console.warn('Background hydration failed', e);
    } finally {
      if (isOutdated()) return;
      try { renderFilterChips(); } catch (e) {}
      try { renderBoard(); } catch (e) {}
      if (activeTab === 'planner') {
        try { renderPlanner(); } catch (e) {}
      }
      if (activeTab === 'chat' && window.AIChatController) {
        try { window.AIChatController.render(); } catch (e) {}
      }
      if (typeof perfTelemetry !== 'undefined' && perfTelemetry?.startup) {
        perfTelemetry.startup.hydrationDurationMs = Math.round(performance.now() - (perfTelemetry.startup.hydrationStartedAt || performance.now()));
      }
      setStartupState('BOOT_READY');

      if (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.init === 'function') {
        try { CalendarSyncService.init(); } catch (calErr) { console.warn('Failed to init CalendarSyncService:', calErr); }
      }

      // Trigger start-of-day onboarding wizard ONLY if a NEW folder is opened (or if folder is unknown/uninitialized)
      setTimeout(() => {
        if (isOutdated()) return;
        try {
          const folderName = (rootHandle && rootHandle.name) ? rootHandle.name : 'default';
          const isFolderInitInStorage = localStorage.getItem('secretary_folder_init_' + folderName) === 'true';
          const isFolderInitInSettings = settings && settings.folderInitialized === true;
          const isFolderUnknownOrNew = isNewWorkspaceFolder || !isFolderInitInStorage || !isFolderInitInSettings || !(settings && settings.firstRunSetupDone);

          if (isFolderUnknownOrNew) {
            try { localStorage.setItem('secretary_folder_init_' + folderName, 'true'); } catch (ex) {}
            if (typeof settings === 'object' && settings) {
              settings.folderInitialized = true;
              if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
            }
            if (typeof SetupWizardController !== 'undefined') {
              SetupWizardController.open();
            } else if (typeof TutorialController !== 'undefined') {
              TutorialController.startDayOnboarding();
            }
          }

          // Check and handle storageEngine mode & startup prompts
          const isVirtualWorkspace = Boolean(rootHandle?.isVirtual || rootHandle?.isDemo || rootHandle?.name === 'Demo Workspace (Sandbox)');
          if (isVirtualWorkspace) {
            if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
            if (window.StorageAPI) window.StorageAPI.setStorageEngine('filesystem');
          } else if (typeof settings === 'object' && settings) {
            if (settings.storageEngine === 'firebase') {
              if (window.StorageAPI) window.StorageAPI.setStorageEngine('firebase');
              if (window.FirebaseSyncService && !window.FirebaseSyncService.state.isUnlocked) {
                window.FirebaseSyncService.loadPersistedVaultMeta().then(async () => {
                  let autoUnlocked = false;
                  if (typeof window.FirebaseSyncService.purgeLegacyPassphraseStorage === 'function') {
                    window.FirebaseSyncService.purgeLegacyPassphraseStorage();
                  }
                  if (settings.rememberPassphrase === true && typeof window.FirebaseSyncService.getSavedPassphrase === 'function') {
                    try {
                      const savedPass = await window.FirebaseSyncService.getSavedPassphrase();
                      if (savedPass) {
                        const success = await window.FirebaseSyncService.unlockVault(savedPass);
                        if (success) {
                          autoUnlocked = true;
                          if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
                          await reloadListsFromVault();
                        } else {
                          // Passphrase was incorrect or changed on another device: clear stale saved passphrase
                          await window.FirebaseSyncService.clearSavedPassphrase();
                        }
                      }
                    } catch (e) {
                      console.warn('Auto-unlock with saved passphrase failed:', e);
                    }
                  }
                  if (!autoUnlocked) {
                    window.FirebaseSyncService.state.status = window.FirebaseSyncService.STATUS.LOCKED;
                    if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
                    setTimeout(() => {
                      if (typeof openModal === 'function') openModal('modal-cloud-sync-unlock');
                    }, 500);
                  }
                });
              }
            } else if (!settings.disableCloudSyncPrompt && !settings.storageEngine && !isNewWorkspaceFolder) {
              setTimeout(() => {
                if (typeof openModal === 'function') openModal('modal-cloud-sync-setup');
              }, 600);
            }
          }
        } catch (e) {
          console.warn('Onboarding trigger failed:', e);
        }
      }, 400);
    }
  }, 0);
}

export function _withStartupTimeout(promise, ms, fallbackValue) {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallbackValue), ms);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/** Return true if a workspace (including Demo) is currently mounting or already active. */
export function _hasActiveOrMountingWorkspace() {
  if (typeof _isMountingFolder !== 'undefined' && _isMountingFolder) return true;
  if (typeof rootHandle !== 'undefined' && rootHandle) return true;
  if (typeof window !== 'undefined' && window.rootHandle) return true;
  if (typeof startupState !== 'undefined' && startupState !== 'BOOT_MINIMAL') return true;
  if (typeof document !== 'undefined') {
    const isStandalone = document.body && (
      document.body.classList.contains('note-window-standalone') ||
      document.body.classList.contains('secretary-window-standalone')
    );
    if (
      !isStandalone &&
      typeof SecretaryUI !== 'undefined' &&
      SecretaryUI.navigation?.get('screen') === 'main'
    ) {
      return true;
    }
  }
  return false;
}

/** On page load: check IDB for a saved handle and surface the Resume button. */
export async function checkSavedFolder() {
  if (_hasActiveOrMountingWorkspace()) return;
  try {
    if (window.initTranslationsPromise) {
      await _withStartupTimeout(window.initTranslationsPromise, 4000, null);
    }
    if (_hasActiveOrMountingWorkspace()) return;
    if (typeof applyLocalizedUI === 'function') {
      try { applyLocalizedUI(); } catch (e) { console.warn('applyLocalizedUI failed on startup', e); }
    }
    if (window.AppBridge?.fs && typeof window.AppBridge.fs.getWorkspacePath === 'function') {
      try {
        const ws = await _withStartupTimeout(window.AppBridge.fs.getWorkspacePath(), 4000, null);
        if (_hasActiveOrMountingWorkspace()) return;
        if (ws) {
          await (window.mountFolder || mountFolder)(ws);
          return;
        }
      } catch (e) {
        console.warn('Failed getting workspace path', e);
      }
    }
    if (_hasActiveOrMountingWorkspace()) return;
    if (settings && settings.storageEngine === 'firebase') {
      await (window.mountFolder || mountFolder)({ name: 'Firebase Cloud Vault' });
      return;
    }
    // If opened as a popup or new tab from an active Secretary window, inherit the folder handle
    if (window.opener && !window.opener.closed) {
      try {
        if (window.opener.rootHandle) {
          if (_hasActiveOrMountingWorkspace()) return;
          if (window.opener.settings && typeof settings === 'object') {
            if (typeof deepMerge === 'function') {
              deepMerge(settings, window.opener.settings);
            } else {
              Object.assign(settings, window.opener.settings);
            }
          }
          await (window.mountFolder || mountFolder)(window.opener.rootHandle);
          return;
        }
      } catch (e) {
        console.warn('Failed accessing opener rootHandle', e);
      }
    }

    let handle = null;
    try {
      handle = await _withStartupTimeout(loadHandleIDB(), 5000, null);
    } catch (e) {
      if (!_hasActiveOrMountingWorkspace()) setLandingBusy(false);
      return;
    }
    if (_hasActiveOrMountingWorkspace()) return;
    if (!handle) {
      setLandingBusy(false);
      return;
    }

    rememberedFolderHandle = handle;
    if (typeof settings === 'object' && settings) {
      if (!settings.folder) settings.folder = {};
      settings.folder.last = handle.name;
      saveLocalSettings();
    }

    // Try to auto-mount if permission already survived the refresh or if running in Electron / focused note mode.
    try {
      const isElectronEnv = !!(window.AppBridge?.isElectron);
      let perm = 'prompt';
      if (typeof handle.queryPermission === 'function') {
        perm = await _withStartupTimeout(handle.queryPermission({ mode: 'readwrite' }), 3000, 'prompt');
      }
      if (_hasActiveOrMountingWorkspace()) return;
      const isCompanion = document.body.classList.contains('secretary-window-standalone') ||
                          document.body.classList.contains('chat-window-mode') ||
                          (location.hash && location.hash.includes('chat-window=true'));
      const isVirtual = Boolean(handle?.isVirtual || handle?.isDemo || handle?.name === 'Demo Workspace (Sandbox)');
      if (perm === 'granted' || isElectronEnv || isVirtual || ((_isFocusedMode || isCompanion) && perm === 'granted')) {
        updateStartupProgress(3, (typeof t === 'function' ? t('landing.loadingFolder') : null) || 'Loading folder…');
        await _withStartupTimeout(saveHandleIDB(handle), 3000, null);
        if (_hasActiveOrMountingWorkspace()) return;
        await (window.mountFolder || mountFolder)(handle);
        return;
      }
    } catch (e) {
      console.warn('Auto-resume failed', e);
    }

    if (_hasActiveOrMountingWorkspace()) return;
    setLandingBusy(false);
    // fallback: show resume button — permission will be requested on click (requires gesture)
    _resumableFolderHandle = handle;
    SecretaryUI.startScreen.set('resumeFolderName', handle.name);
  } catch (e) {
    console.warn('checkSavedFolder failed:', e);
    if (!_hasActiveOrMountingWorkspace()) {
      setLandingBusy(false);
    }
  }
}

/** Reopens the folder of the resume button. Must run on a click: the browser asks for permission. */
export async function resumeSavedFolder() {
  const handle = _resumableFolderHandle;
  if (!handle) return;
  try {
    let perm = 'prompt';
    if (typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm === 'granted') {
      updateStartupProgress(3, (typeof t === 'function' ? t('landing.loadingFolder') : null) || 'Loading folder…');
      await saveHandleIDB(handle);
      await (window.mountFolder || mountFolder)(handle, { usesFolderStorage: true });
      return;
    }
  } catch (e) {
    if (e.name !== 'AbortError') console.warn('Resume permission request failed', e);
  }

  try {
    const pickedHandle = await (window.showSecretaryFolderPicker || showSecretaryFolderPicker)(handle);
    await (window.mountFolder || mountFolder)(pickedHandle, { usesFolderStorage: true });
    await saveHandleIDB(pickedHandle);
  } catch (e) {
    if (e.name !== 'AbortError') toast(t('common.couldNotResume', { message: e.message }), true);
  }
}
window.resumeSavedFolder = resumeSavedFolder;

/** The "open a local folder" button of the start screen. */
export async function openLocalFolderFromLanding() {
  if (typeof isLocalFolderOptionAvailable === 'function' ? !isLocalFolderOptionAvailable() : (typeof window.showDirectoryPicker === 'undefined' && !window.AppBridge?.fs?.hasNativeFS())) {
    if (typeof window.copyWebAppUrl === 'function') {
      window.copyWebAppUrl();
    }
    const msg = (typeof isSafariBrowser === 'function' && isSafariBrowser())
      ? (typeof t === 'function' ? t('landing.safariUnsupportedToast') : 'Local folder storage is not supported in Safari. Please choose a Cloud Vault option or use Google Chrome or the Desktop App.')
      : (typeof t === 'function' ? t('landing.chromeOnly') : 'Direct disk storage requires Chrome, Edge, or Desktop App.');
    if (typeof showToast === 'function') {
      showToast(msg);
    } else if (typeof toast === 'function') {
      toast(msg, true);
    }
    return;
  }
  try {
    const handle = await (window.showSecretaryFolderPicker || showSecretaryFolderPicker)();
    await (window.mountFolder || mountFolder)(handle, { usesFolderStorage: true });
    await saveHandleIDB(handle);   // remember for next time
  } catch (err) {
    if (err.name !== 'AbortError') toast(t('common.couldNotOpenFolder', { message: err.message }), true);
  }
}
window.openLocalFolderFromLanding = openLocalFolderFromLanding;

let _urlCopiedTimer = null;

export function copyWebAppUrl() {
  const url = window.location.href.split('#')[0];
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      SecretaryUI.startScreen.set('isUrlCopied', true);
      clearTimeout(_urlCopiedTimer);
      _urlCopiedTimer = setTimeout(() => SecretaryUI.startScreen.set('isUrlCopied', false), 2500);
    }).catch(() => {});
  }
}
window.copyWebAppUrl = copyWebAppUrl;

export function openCustomFirebaseSetupFromLanding() {
  if (typeof openModal === 'function') {
    openModal('modal-cloud-sync-setup');
  } else if (typeof window.openModal === 'function') {
    window.openModal('modal-cloud-sync-setup');
  }
  SecretaryUI.cloudSync.set('isCustomConfigOpen', true);
  if (typeof switchSyncSetupTab === 'function') switchSyncSetupTab('signup');
  if (typeof setCloudSyncStep === 'function') setCloudSyncStep('config');
  if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
  const textarea = document.getElementById('sync-custom-firebase-json');
  if (textarea) setTimeout(() => textarea.focus(), 150);
}
window.openCustomFirebaseSetupFromLanding = openCustomFirebaseSetupFromLanding;

export function openManagedFirebaseSetupFromLanding() {
  if (typeof openModal === 'function') {
    openModal('modal-cloud-sync-setup');
  } else if (typeof window.openModal === 'function') {
    window.openModal('modal-cloud-sync-setup');
  }
  SecretaryUI.cloudSync.set('isCustomConfigOpen', false);
  if (typeof switchSyncSetupTab === 'function') switchSyncSetupTab('signup');
  globalThis._cloudSyncCameFromConfig = false;
  if (window.FirebaseSyncService?.requiresInviteCode?.()) {
    if (typeof setCloudSyncStep === 'function') setCloudSyncStep('invite');
  } else {
    if (typeof setCloudSyncStep === 'function') setCloudSyncStep('intent');
  }
  if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
  const emailInput = document.getElementById('sync-setup-email');
  if (emailInput) setTimeout(() => emailInput.focus(), 150);
}
window.openManagedFirebaseSetupFromLanding = openManagedFirebaseSetupFromLanding;

export function isLocalFilesystemSupported() {
  if (typeof window === 'undefined') return false;
  if (window.AppBridge?.fs?.hasNativeFS && window.AppBridge.fs.hasNativeFS()) return true;
  return typeof window.showDirectoryPicker === 'function' || typeof window.showDirectoryPicker === 'object';
}
window.isLocalFilesystemSupported = isLocalFilesystemSupported;

export function isSafariBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const vendor = navigator.vendor || '';
  return (/^((?!chrome|android).)*safari/i.test(ua) || vendor.includes('Apple')) && !ua.includes('Electron');
}
window.isSafariBrowser = isSafariBrowser;

export function isLocalFolderOptionAvailable() {
  return isLocalFilesystemSupported() && !isSafariBrowser();
}
window.isLocalFolderOptionAvailable = isLocalFolderOptionAvailable;

export function renderBrowserCompatibilityOptions() {
  if (_hasActiveOrMountingWorkspace()) return;
  if (!document.getElementById('screen-connect')) return;

  SecretaryUI.startScreen.set('isBusy', false);
  SecretaryUI.startScreen.set('statusText', '');

  const setupStep = document.getElementById('landing-step-setup');
  // If the 2-step setup layout exists, the 3 storage options belong on Step 2 (landing-step-setup),
  // NEVER on the top screen (landing-step-welcome).
  if (setupStep) {
    appChromeStoreBridge?.setBrowserCompatVisible?.(false);
    return;
  }

  appChromeStoreBridge?.setBrowserCompatVisible?.(true);
}
window.renderBrowserCompatibilityOptions = renderBrowserCompatibilityOptions;

export function showLandingStep(step) {
  SecretaryUI.startScreen.set('step', step === 'setup' ? 'setup' : 'welcome');
}
window.showLandingStep = showLandingStep;

export function changeLandingLanguage(langCode) {
  const normalized = normalizeLanguageCode(langCode);
  if (typeof setLanguage === 'function') {
    setLanguage(normalized);
  } else {
    appLanguage = normalized;
    if (typeof applyLocalizedUI === 'function') applyLocalizedUI();
  }
  if (typeof settings !== 'undefined') {
    settings.language = normalized;
    if (typeof saveLocalSettings === 'function') saveLocalSettings();
  }
}
window.changeLandingLanguage = changeLandingLanguage;

export function setFocusedMode(enabled) {
  _isFocusedMode = Boolean(enabled);
  if (typeof document !== 'undefined' && document.body && enabled) {
    document.body.classList.add('focused-note-mode');
  }
}
window.setFocusedMode = setFocusedMode;

export async function handleElectronOpenNote({ noteId, path } = {}) {
  setFocusedMode(true);
  if (typeof SecretaryUI !== 'undefined' && SecretaryUI.navigation) {
    SecretaryUI.navigation.set('screen', 'main');
  }

  const targetHash = noteId
    ? `#note=${encodeURIComponent(noteId)}`
    : (path ? `#path=${encodeURIComponent(path)}` : '');
  if (targetHash && location.hash !== targetHash) {
    try {
      history.replaceState(null, '', targetHash);
    } catch (e) {
      _isApplyingHash = true;
      location.hash = targetHash;
      setTimeout(() => { _isApplyingHash = false; }, 80);
    }
  }

  if (!rootHandle && !_isMountingFolder && window.checkSavedFolderPromise) {
    try {
      await Promise.race([
        window.checkSavedFolderPromise,
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    } catch (e) {}
  }
  if (!rootHandle && window.AppBridge?.fs) {
    try {
      const ws = await window.AppBridge.fs.getWorkspacePath();
      if (ws) await (window.mountFolder || mountFolder)(ws);
    } catch (e) {}
  }

  let targetNote = (noteId ? getNoteById(noteId) : null)
    || (path ? (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null) : null)
    || (noteId ? (typeof getNoteByPath === 'function' ? getNoteByPath(noteId) : null) : null);

  if (!targetNote && (noteId || path)) {
    try {
      await loadManifest();
      targetNote = (noteId ? getNoteById(noteId) : null)
        || (path ? (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null) : null)
        || (noteId ? (typeof getNoteByPath === 'function' ? getNoteByPath(noteId) : null) : null);
    } catch (e) {}
  }

  const resolvedPath =
    targetNote?.path ||
    path ||
    (noteId && noteId.includes('/') ? noteId : (noteId ? getCanonicalNotePath(noteId) : null));
  if (resolvedPath) {
    try {
      await openNoteOverlay(resolvedPath, null, null, false, null, { sameWindow: true });
    } catch (e) {
      console.error('Failed to open note overlay in dedicated window:', resolvedPath, e);
    }
    if (currentNote && window.AppBridge?.noteWindow?.notifyActiveNote) {
      window.AppBridge.noteWindow.notifyActiveNote(currentNote.id, currentNote.path);
    }
  }
  if (window.electronAPI?.notifyNoteWindowReady) {
    window.electronAPI.notifyNoteWindowReady();
  }
}
window.handleElectronOpenNote = handleElectronOpenNote;


export function installWorkspaceModule(): void {
  globalThis.rememberedFolderHandle = null;
  _resumableFolderHandle = null;
  globalThis._hasOpenedWorkspace = false;
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    useFolderStorage,
    getPreferredFolderStartInHandle,
    showSecretaryFolderPicker,
    updateStartupProgress,
    setLandingBusy,
    setStartupState,
    mountFolder,
    queueBackgroundHydration,
    _withStartupTimeout,
    _hasActiveOrMountingWorkspace,
    checkSavedFolder,
    resumeSavedFolder,
    openLocalFolderFromLanding,
    copyWebAppUrl,
    openCustomFirebaseSetupFromLanding,
    openManagedFirebaseSetupFromLanding,
    isLocalFilesystemSupported,
    isSafariBrowser,
    isLocalFolderOptionAvailable,
    renderBrowserCompatibilityOptions,
    showLandingStep,
    changeLandingLanguage,
    setFocusedMode,
    handleElectronOpenNote,
    SECRETARY_FOLDER_PICKER_ID
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
