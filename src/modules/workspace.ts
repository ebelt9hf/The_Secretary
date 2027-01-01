import { getClipboard } from '../services/dialogWindows';
import {
  appChromeStoreBridge,
  getLandingStepSetupElement,
  getScreenConnectElement,
} from '../store/appChromeStore';
import { getFloatingChatWindowEl } from '../store/chatPanelStore';
import { focusCloudDialogElement } from '../store/cloudSyncDialogsStore';
import { openAppModal } from '../store/modalStore';
import { notifyNoteWindowReady } from '../services/platformGateway';
import { navigationRepository } from '../store/navigationStore';
import { cloudSyncRepository } from '../store/ui/cloudSyncRepository';
import { startScreenRepository } from '../store/ui/startScreenRepository';
import { setPlannerEvents } from '../store/domain/plannerDataStore';
import { setTodos } from '../store/domain/todosStore';
import { setNotes } from '../store/domain/notesStore';
/**
 * Workspace mounting, folder picker, landing screen, and electron open-note handling.
 * Replaces legacy `js/app-workspace.js`.
 */

// Workspace lifecycle: start screen, folder picker, opening a workspace, and loading its data.

interface WorkspaceFolderHandle {
  name: string;
  path?: string;
  isVirtual?: boolean;
  isDemo?: boolean;
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState | string>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState | string>;
}

interface WorkspaceSettings {
  storageEngine?: string;
  folder?: {
    last?: string;
    path?: string;
  };
  rememberPassphrase?: boolean;
  folderInitialized?: boolean;
  firstRunSetupDone?: boolean;
  disableCloudSyncPrompt?: boolean;
  language?: string;
  [key: string]: unknown;
}

interface WorkspaceNoteEntry {
  readonly id: string;
  readonly path: string;
  readonly [key: string]: unknown;
}

interface WorkspaceStorageAPI {
  setStorageEngine?: (engine: string) => void;
  closeOtherWindows?: () => Promise<void>;
  flushPendingSaves?: () => Promise<void>;
  blockListSavesUntilLoaded?: () => void;
  clearNoteCache?: () => void;
  closeWorkspace?: () => void;
  startLoad?: () => unknown;
  isWorkspaceLeft?: (token: unknown) => boolean;
  allowListSaves?: (listName: string) => void;
  sendLockedEdits?: () => Promise<void>;
  preloadRecentNotes?: (opts?: { weeks?: number; maxNotes?: number }) => Promise<void>;
}

interface WorkspaceFirebaseSyncService {
  STATUS?: {
    DISCONNECTED?: string;
    LOCKED?: string;
    [key: string]: string | undefined;
  };
  state?: {
    engine?: string;
    status?: string;
    isUnlocked?: boolean;
    [key: string]: unknown;
  };
  loadPersistedVaultMeta: () => Promise<void>;
  getSavedPassphrase?: () => Promise<string | null>;
  unlockVault: (passphrase: string) => Promise<boolean>;
  purgeLegacyPassphraseStorage?: () => void;
  clearSavedPassphrase: () => Promise<void>;
}

interface WorkspaceAppBridge {
  isElectron?: boolean;
  setProgressBar?: (progress: number) => void;
  fs?: {
    selectFolder: () => Promise<WorkspaceFolderHandle | null>;
    hasNativeFS: () => boolean;
    setWorkspacePath?: (
      path: string | null,
      opts?: { isTemporary?: boolean; isReopened?: boolean },
    ) => Promise<boolean>;
    getWorkspacePath?: () => Promise<WorkspaceFolderHandle | null>;
  };
  sync?: {
    onMessage: (cb: (msg: unknown) => void) => () => void;
  };
  noteWindow?: {
    notifyActiveNote?: (noteId: string, path: string) => void;
  };
}

interface WorkspaceWindow {
  offerVaultLogin?: () => Promise<boolean>;
  AppBridge?: WorkspaceAppBridge;
  FirebaseSyncService?: WorkspaceFirebaseSyncService;
  StorageAPI?: WorkspaceStorageAPI;
  CalendarSyncService?: {
    stopAutoSync?: () => void;
    setDetectedWorkspacePath?: (path: string) => void;
    init?: () => void;
  };
  AIChatController?: {
    loadChatHistoryFromFolder?: () => Promise<void>;
    render?: () => void;
  };
  WorkstreamMemoryEngine?: {
    preloadAllWorkstreamMemories?: () => Promise<void>;
  };
  showDirectoryPicker?: (options?: {
    mode?: string;
    id?: string;
    startIn?: unknown;
  }) => Promise<WorkspaceFolderHandle>;
  folderPath?: string;
  currentWorkspacePath?: string;
  rootHandle?: WorkspaceFolderHandle | null;
  initTranslationsPromise?: Promise<unknown>;
  checkSavedFolderPromise?: Promise<unknown>;
  mountFolder?: typeof mountFolder;
  showSecretaryFolderPicker?: typeof showSecretaryFolderPicker;
  resumeSavedFolder?: typeof resumeSavedFolder;
  openLocalFolderFromLanding?: typeof openLocalFolderFromLanding;
  copyWebAppUrl?: typeof copyWebAppUrl;
  openCustomFirebaseSetupFromLanding?: typeof openCustomFirebaseSetupFromLanding;
  openManagedFirebaseSetupFromLanding?: typeof openManagedFirebaseSetupFromLanding;
  openVaultSignInFromLanding?: typeof openVaultSignInFromLanding;
  isLocalFilesystemSupported?: typeof isLocalFilesystemSupported;
  isSafariBrowser?: typeof isSafariBrowser;
  isLocalFolderOptionAvailable?: typeof isLocalFolderOptionAvailable;
  renderBrowserCompatibilityOptions?: typeof renderBrowserCompatibilityOptions;
  showLandingStep?: typeof showLandingStep;
  changeLandingLanguage?: typeof changeLandingLanguage;
  setFocusedMode?: typeof setFocusedMode;
  handleElectronOpenNote?: typeof handleElectronOpenNote;
  opener?: (Window & {
    closed?: boolean;
    rootHandle?: WorkspaceFolderHandle | null;
    settings?: WorkspaceSettings;
  }) | null;
}

interface WorkspaceGlobalScope {
  rememberedFolderHandle?: WorkspaceFolderHandle | null;
  _hasOpenedWorkspace?: boolean;
  collaborativeDataCache?: Record<string, unknown>;
  _cloudSyncCameFromConfig?: boolean;
}

declare let settings: WorkspaceSettings;
declare let rootHandle: WorkspaceFolderHandle | null;
declare let rememberedFolderHandle: WorkspaceFolderHandle | null;
declare let startupState: string;
declare let _isMountingFolder: boolean;
declare let _isFocusedMode: boolean;
declare let _isApplyingHash: boolean;
declare let _syncChannel: BroadcastChannel | null;
declare let _unsubscribeElectronSync: (() => void) | null;
declare const manifest: unknown[];
declare const todosManifest: unknown[];
declare const plannerEvents: unknown[];
declare let colleaguesDb: unknown;
declare let metadataBuffer: unknown[];
declare let metadataById: Map<unknown, unknown>;
declare let metadataByPath: Map<unknown, unknown>;
declare let metadataShardIndexCache: unknown;
declare let metadataHydrationProgress: { done: number; total: number; running: boolean };
declare let plannerLoadState: string;
declare let noteContentCache: Record<string, unknown>;
declare let notePreviewCache: Record<string, unknown>;
declare let htmlLRUCache: Map<unknown, unknown>;
declare let previewLRUCache: Map<unknown, unknown>;
declare let collabLRUCache: Map<unknown, unknown>;
declare let activeTab: string;
declare let appLanguage: string;
declare const currentNote: WorkspaceNoteEntry | null;
declare let perfTelemetry: {
  startup?: {
    mountStartedAt?: number;
    plannerVisibleMs?: number;
    hydrationStartedAt?: number;
    hydrationDurationMs?: number;
  };
};

declare const StorageAPI: WorkspaceStorageAPI;
declare const CalendarSyncService: {
  setDetectedWorkspacePath?: (path: string) => void;
  init?: () => void;
};
declare const SetupWizardController: { open: () => void };
declare const TutorialController: { startDayOnboarding: () => void };

declare function saveLocalSettings(): void;
declare function saveFolderSettingsDebounced(): void;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function word(name: string, count: number): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showToast(msg: string): void;
declare function isDemoOpen(): boolean;
declare function clearTopicMemoryCaches(): void;
declare function handleSyncMessage(event: { data: unknown }): void;
declare function loadSettingsFromFolder(): Promise<void>;
declare function loadManifest(): Promise<void>;
declare function isFocusedNoteWindow(): boolean;
declare function applyHashState(): Promise<void>;
declare function loadPlanner(): Promise<void>;
declare function loadTodosManifest(opts?: { nonDoneOnly?: boolean }): Promise<void>;
declare function rebuildCollaborativeAggregates(): void;
declare function ensureColleaguesWorkspaceReady(): Promise<void>;
declare function runFirstStartSetupIfNeeded(): Promise<void>;
declare function switchTab(tab: string): Promise<void>;
declare function renderPlanner(): void;
declare function setupGroupNavResize(): void;
declare function updateSubRowVisibility(): void;
declare function renderPrefs(): void;
declare function preloadAllWorkstreamMemories(): Promise<void>;
declare function ensureNoteStoragePaths(): Promise<void>;
declare function ensureTodosManifestFullyLoaded(): Promise<void>;
declare function hydrateMetadataFromManifestIncremental(opts?: {
  chunkSize?: number;
  maxAgeDays?: number;
}): Promise<void>;
declare function indexCollaborativeData(opts?: { maxAgeDays?: number }): Promise<void>;
declare function migrateFavicons(): Promise<void>;
declare function renderFilterChips(): void;
declare function renderBoard(): void;
declare function updateCloudSyncUI(): void;
declare function reloadListsFromVault(): Promise<void>;
declare function applyLocalizedUI(): void;
declare function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): void;
declare function loadHandleIDB(): Promise<WorkspaceFolderHandle | null>;
declare function saveHandleIDB(handle: WorkspaceFolderHandle): Promise<void>;
declare function switchSyncSetupTab(tab: string): void;
declare function setCloudSyncStep(step: string): void;
declare function selectCloudSyncIntent(intent: 'connect' | 'create'): void;
declare function updateCustomFirebaseStatusUI(): void;
declare function normalizeLanguageCode(code: string): string;
declare function setLanguage(code: string): void;
declare function getNoteById(id: string): WorkspaceNoteEntry | null;
declare function getNoteByPath(path: string): WorkspaceNoteEntry | null;
declare function getCanonicalNotePath(id: string): string;
declare function openNoteOverlay(
  path: string,
  arg2: null,
  arg3: null,
  arg4: boolean,
  arg5: null,
  opts?: { sameWindow?: boolean },
): Promise<void>;

const win = (): WorkspaceWindow => window as unknown as WorkspaceWindow;
const g = (): WorkspaceGlobalScope => globalThis as unknown as WorkspaceGlobalScope;

function getErrorName(err: unknown): string {
  return err && typeof err === 'object' && 'name' in err
    ? String((err as { name?: unknown }).name || '')
    : '';
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message?: unknown }).message || '');
  }
  return String(err ?? '');
}

export const SECRETARY_FOLDER_PICKER_ID = 'secretary-last-folder';
g().rememberedFolderHandle = null;
let _resumableFolderHandle: WorkspaceFolderHandle | null = null; // the folder behind the start screen's resume button

/**
 * When opening a folder or the demo from the landing screen. After signing out, the app would
 * otherwise still use the locked vault and drop every save. A folder that belongs to a vault
 * switches back to it when its settings are loaded.
 */
export function useFolderStorage(): void {
  if (typeof settings === 'object' && settings) {
    settings.storageEngine = 'filesystem';
    try { saveLocalSettings(); } catch {}
  }
  if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.setStorageEngine === 'function') {
    StorageAPI.setStorageEngine('filesystem');
  }
  const fb = win().FirebaseSyncService;
  if (fb?.state) {
    fb.state.engine = 'filesystem';
    fb.state.status = fb.STATUS?.DISCONNECTED || 'disconnected';
  }
}

export function getPreferredFolderStartInHandle(): WorkspaceFolderHandle | null {
  return rootHandle || g().rememberedFolderHandle || null;
}

export async function showSecretaryFolderPicker(
  startInHandle: WorkspaceFolderHandle | null = null,
): Promise<WorkspaceFolderHandle | undefined> {
  const fsBridge = win().AppBridge?.fs;
  if (fsBridge) {
    const res = await fsBridge.selectFolder();
    if (res) return res;
    if (fsBridge.hasNativeFS()) {
      const err = new Error('Folder selection canceled');
      err.name = 'AbortError';
      throw err;
    }
  }
  const options: { mode: string; startIn?: unknown } = { mode: 'readwrite' };
  const preferredHandle = startInHandle || getPreferredFolderStartInHandle();
  if (preferredHandle) {
    options.startIn = preferredHandle;
  }

  const pickDir = win().showDirectoryPicker;
  if (!pickDir) {
    throw new Error('Directory picker unavailable');
  }

  try {
    return await pickDir({ ...options, id: SECRETARY_FOLDER_PICKER_ID });
  } catch (e: unknown) {
    if (getErrorName(e) === 'AbortError') throw e;

    // If the error was not an abort, it might be due to an invalid/stale startIn handle.
    // Try to open the picker without the startIn option.
    const cleanOptions = { mode: 'readwrite' };
    try {
      return await pickDir({ ...cleanOptions, id: SECRETARY_FOLDER_PICKER_ID });
    } catch (fallbackErr: unknown) {
      if (getErrorName(fallbackErr) === 'AbortError') throw fallbackErr;
      return await pickDir({ mode: 'readwrite' });
    }
  }
}

export function updateStartupProgress(pct: number, stepText?: string): void {
  const clampedPct = Math.min(100, Math.max(0, Math.round(pct)));
  startScreenRepository.set('isProgressVisible', true);
  startScreenRepository.set('progressPercent', clampedPct);
  if (stepText) startScreenRepository.set('progressText', stepText);

  // Mirror startup progress to native Windows taskbar
  if (clampedPct >= 100) {
    win().AppBridge?.setProgressBar?.(-1);
  } else {
    win().AppBridge?.setProgressBar?.(clampedPct / 100);
  }
}

export function setLandingBusy(isBusy: boolean, message = ''): void {
  startScreenRepository.set('isBusy', !!isBusy);
  startScreenRepository.set('statusText', isBusy ? (message || (typeof t === 'function' ? t('common.loading') : 'Loading…')) : '');
  startScreenRepository.set('isProgressVisible', !!isBusy);
}

export function setStartupState(nextState: string): void {
  startupState = nextState;
  const base = (typeof rootHandle !== 'undefined' && rootHandle?.name) || settings?.folder?.last || '';
  if (!base) return;
  startScreenRepository.set('workspaceLabel', startupState === 'BOOT_HYDRATING' ? `${base} · Indexing...` : base);
}

// The first workspace that this window opens can be the one of the other windows, such as after a reload
g()._hasOpenedWorkspace = false;

/** Mount a directory handle: load data and switch to the main screen. */
// ═══ App Init ═══
/** With `usesFolderStorage`, the app leaves the vault once the desktop app has accepted the folder. */
export async function mountFolder(
  handle: WorkspaceFolderHandle,
  { usesFolderStorage = false }: { usesFolderStorage?: boolean } = {},
): Promise<void> {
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
  win().CalendarSyncService?.stopAutoSync?.(); // starts again after loading

  // Reset folder-scoped runtime caches before loading a new workspace folder. From here on, timers
  // must not save a list until the new workspace's data is in it.
  storage?.blockListSavesUntilLoaded?.();
  storage?.clearNoteCache?.();
  setNotes([]);
  setTodos([]);
  setPlannerEvents([]);
  colleaguesDb = null;
  metadataBuffer = [];
  metadataById = new Map();
  metadataByPath = new Map();
  metadataShardIndexCache = null;
  metadataHydrationProgress = { done: 0, total: 0, running: false };
  plannerLoadState = 'idle';
  noteContentCache = {};
  notePreviewCache = {};
  g().collaborativeDataCache = {};
  htmlLRUCache = new Map();
  previewLRUCache = new Map();
  collabLRUCache = new Map();

  rootHandle = handle;
  try {
    const fsBridge = win().AppBridge?.fs;
    if (fsBridge?.setWorkspacePath) {
      // Without a path, the desktop app must not go on with the previous folder.
      const opened = await fsBridge.setWorkspacePath(handle?.path || null, {
        isTemporary: isDemoOpen(),
        isReopened: Boolean(g()._hasOpenedWorkspace),
      }).catch(() => null);
      if (!opened && fsBridge.hasNativeFS?.()) {
        // The desktop app still writes to the previous folder.
        storage?.closeWorkspace?.();
        throw new Error(handle?.path || handle?.name);
      }
      // Loads that started until now have read the previous folder.
      storage?.blockListSavesUntilLoaded?.();
    }
    if (usesFolderStorage) useFolderStorage();
    g()._hasOpenedWorkspace = true;
    g().rememberedFolderHandle = handle;
    if (typeof settings !== 'undefined' && settings) {
      if (!settings.folder) settings.folder = {};
      settings.folder.last = handle?.name || '';
      if (handle?.path) {
        settings.folder.path = handle.path;
      }
    }
    if (handle?.path) {
      win().folderPath = handle.path;
      win().currentWorkspacePath = handle.path;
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
    if (typeof _syncChannel !== 'undefined' && _syncChannel) { try { _syncChannel.close(); } catch {} }
    if (typeof BroadcastChannel !== 'undefined' && typeof _syncChannel !== 'undefined') {
      _syncChannel = new BroadcastChannel('secretary-sync');
      if (typeof handleSyncMessage === 'function') {
        _syncChannel.onmessage = handleSyncMessage;
      }
    }

    if (typeof _unsubscribeElectronSync !== 'undefined' && typeof _unsubscribeElectronSync === 'function') {
      try { _unsubscribeElectronSync(); } catch {}
      _unsubscribeElectronSync = null;
    }
    const syncBridge = win().AppBridge?.sync;
    if (syncBridge && typeof handleSyncMessage === 'function') {
      const unsub = syncBridge.onMessage((msg: unknown) => {
        handleSyncMessage({ data: msg });
      });
      if (typeof _unsubscribeElectronSync !== 'undefined') {
        _unsubscribeElectronSync = unsub;
      }
    }
    startScreenRepository.set('workspaceLabel', handle.name);

    const isVirtualWorkspace = Boolean(handle?.isVirtual || handle?.isDemo || handle?.name === 'Demo Workspace (Sandbox)');
    if (isVirtualWorkspace) {
      if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
      win().StorageAPI?.setStorageEngine?.('filesystem');
      const fb = win().FirebaseSyncService;
      if (fb?.state) {
        fb.state.engine = 'filesystem';
        fb.state.status = fb.STATUS?.DISCONNECTED || 'disconnected';
      }
    }

    // Critical path: settings & storageEngine first, then auto-unlock if firebase, then metadata/manifest.
    try { await loadSettingsFromFolder(); } catch { /* ignore */ }
    if (isVirtualWorkspace) {
      if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
      win().StorageAPI?.setStorageEngine?.('filesystem');
      const fb = win().FirebaseSyncService;
      if (fb?.state) {
        fb.state.engine = 'filesystem';
        fb.state.status = fb.STATUS?.DISCONNECTED || 'disconnected';
      }
    }
    if (!isVirtualWorkspace && settings && settings.storageEngine === 'firebase') {
      win().StorageAPI?.setStorageEngine?.('firebase');
      const fb = win().FirebaseSyncService;
      if (fb) {
        try {
          await fb.loadPersistedVaultMeta();
          if (settings.rememberPassphrase === true && typeof fb.getSavedPassphrase === 'function') {
            const savedPass = await fb.getSavedPassphrase();
            if (savedPass) {
              await fb.unlockVault(savedPass);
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
      navigationRepository.set('screen', 'main');
      setLandingBusy(false);
      _isMountingFolder = false;
      if (location.hash && location.hash.length > 1) {
        await applyHashState();
      }
      if (typeof loadPlanner === 'function') {
        loadPlanner().catch((e: unknown) => console.warn('Background planner load failed in focused mode:', e));
      }
      return;
    }

    // Standalone Secretary Companion Window fast-path: immediately display chat without full app loading or notes preload
    const isSecretaryCompanion = document.body.classList.contains('secretary-window-standalone') ||
                                 document.body.classList.contains('chat-window-mode') ||
                                 (location.hash && location.hash.includes('chat-window=true'));
    if (isSecretaryCompanion) {
      document.body.classList.add('chat-window-mode');
      navigationRepository.set('screen', 'main');
      setLandingBusy(false);

      // Lightweight index for tasks/context attachments without scanning/preloading note contents
      try { await loadTodosManifest({ nonDoneOnly: true }); } catch {}

      // Restore chat history from workspace folder
      try {
        const aiChat = win().AIChatController;
        if (aiChat && typeof aiChat.loadChatHistoryFromFolder === 'function') {
          await aiChat.loadChatHistoryFromFolder();
        }
      } catch (e) {
        console.warn('Failed restoring chat history on mount', e);
      }

      const aiChat = win().AIChatController;
      if (aiChat && typeof aiChat.render === 'function') {
        aiChat.render();
      }

      const floating = getFloatingChatWindowEl();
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
    } catch (routeErr) {
      console.warn('Post-startup route/tab initialization error:', routeErr);
      if (typeof switchTab === 'function') {
        try { await switchTab('planner'); } catch (e) {}
      }
    } finally {
      _isMountingFolder = false;
      navigationRepository.set('screen', 'main');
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
        const wsMemo = win().WorkstreamMemoryEngine;
        if (typeof preloadAllWorkstreamMemories === 'function') {
          await preloadAllWorkstreamMemories();
          if (isOutdated()) return;
        } else if (wsMemo && typeof wsMemo.preloadAllWorkstreamMemories === 'function') {
          await wsMemo.preloadAllWorkstreamMemories();
        }
      } catch (e) {
        console.warn('Failed preloading workstream memories in background', e);
      }
      try {
        const aiChat = win().AIChatController;
        if (aiChat && typeof aiChat.loadChatHistoryFromFolder === 'function') {
          await aiChat.loadChatHistoryFromFolder();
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
    } catch (e) {
      console.warn('Background hydration failed', e);
    } finally {
      if (isOutdated()) return;
      try { renderBoard(); } catch (e) {} // also draws the planner, if that is open
      if (activeTab === 'chat' && win().AIChatController) {
        try { win().AIChatController?.render?.(); } catch {}
      }
      if (typeof perfTelemetry !== 'undefined' && perfTelemetry?.startup) {
        perfTelemetry.startup.hydrationDurationMs = Math.round(performance.now() - (perfTelemetry.startup.hydrationStartedAt || performance.now()));
      }
      setStartupState('BOOT_READY');
      // Can take long with many notes, and nothing waits for it
      migrateFavicons().catch((e) => console.warn('Favicon migration failed', e));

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
          const isVirtualWorkspace = Boolean(rootHandle?.isVirtual || rootHandle?.isDemo || rootHandle?.name === 'Demo Workspace (Sandbox)');
          // The demo is set up already, and its settings are not kept
          const isFolderUnknownOrNew = !isVirtualWorkspace && (isNewWorkspaceFolder || !isFolderInitInStorage || !isFolderInitInSettings || !(settings && settings.firstRunSetupDone));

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
          if (isVirtualWorkspace) {
            if (typeof settings === 'object' && settings) settings.storageEngine = 'filesystem';
            win().StorageAPI?.setStorageEngine?.('filesystem');
          } else if (typeof settings === 'object' && settings) {
            if (settings.storageEngine === 'firebase') {
              win().StorageAPI?.setStorageEngine?.('firebase');
              const fb = win().FirebaseSyncService;
              if (fb && !fb.state?.isUnlocked) {
                fb.loadPersistedVaultMeta().then(async () => {
                  let autoUnlocked = false;
                  if (typeof fb.purgeLegacyPassphraseStorage === 'function') {
                    fb.purgeLegacyPassphraseStorage();
                  }
                  if (settings.rememberPassphrase === true && typeof fb.getSavedPassphrase === 'function') {
                    try {
                      const savedPass = await fb.getSavedPassphrase();
                      if (savedPass) {
                        const success = await fb.unlockVault(savedPass);
                        if (success) {
                          autoUnlocked = true;
                          if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
                          await reloadListsFromVault();
                          await win().offerVaultLogin?.();
                        } else {
                          // Passphrase was incorrect or changed on another device: clear stale saved passphrase
                          await fb.clearSavedPassphrase();
                        }
                      }
                    } catch (e) {
                      console.warn('Auto-unlock with saved passphrase failed:', e);
                    }
                  }
                  if (!autoUnlocked) {
                    if (fb.state) {
                      fb.state.status = fb.STATUS?.LOCKED || 'locked';
                    }
                    if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
                    setTimeout(() => {
                      openAppModal('modal-cloud-sync-unlock');
                    }, 500);
                  }
                });
              }
            } else if (!settings.disableCloudSyncPrompt && !settings.storageEngine && !isNewWorkspaceFolder) {
              setTimeout(() => {
                openAppModal('modal-cloud-sync-setup');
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

export function _withStartupTimeout<T>(promise: Promise<T> | T, ms: number, fallbackValue: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallbackValue), ms);
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/** Return true if a workspace (including Demo) is currently mounting or already active. */
export function _hasActiveOrMountingWorkspace(): boolean {
  if (typeof _isMountingFolder !== 'undefined' && _isMountingFolder) return true;
  if (typeof rootHandle !== 'undefined' && rootHandle) return true;
  if (typeof window !== 'undefined' && win().rootHandle) return true;
  if (typeof startupState !== 'undefined' && startupState !== 'BOOT_MINIMAL') return true;
  if (typeof document !== 'undefined') {
    const isStandalone = document.body && (
      document.body.classList.contains('note-window-standalone') ||
      document.body.classList.contains('secretary-window-standalone')
    );
    if (
      !isStandalone &&
      navigationRepository.get('screen') === 'main'
    ) {
      return true;
    }
  }
  return false;
}

/** On page load: check IDB for a saved handle and surface the Resume button. */
export async function checkSavedFolder(): Promise<void> {
  if (_hasActiveOrMountingWorkspace()) return;
  try {
    const initTranslations = win().initTranslationsPromise;
    if (initTranslations) {
      await _withStartupTimeout(initTranslations, 4000, null);
    }
    if (_hasActiveOrMountingWorkspace()) return;
    if (typeof applyLocalizedUI === 'function') {
      try { applyLocalizedUI(); } catch (e) { console.warn('applyLocalizedUI failed on startup', e); }
    }
    const fsBridge = win().AppBridge?.fs;
    if (fsBridge && typeof fsBridge.getWorkspacePath === 'function') {
      try {
        const ws = await _withStartupTimeout(fsBridge.getWorkspacePath(), 4000, null);
        if (_hasActiveOrMountingWorkspace()) return;
        if (ws) {
          await (win().mountFolder || mountFolder)(ws);
          return;
        }
      } catch (e) {
        console.warn('Failed getting workspace path', e);
      }
    }
    if (_hasActiveOrMountingWorkspace()) return;
    if (settings && settings.storageEngine === 'firebase') {
      await (win().mountFolder || mountFolder)({ name: 'Firebase Cloud Vault' });
      return;
    }
    // If opened as a popup or new tab from an active Secretary window, inherit the folder handle
    const openerWin = win().opener;
    if (openerWin && !openerWin.closed) {
      try {
        if (openerWin.rootHandle) {
          if (_hasActiveOrMountingWorkspace()) return;
          if (openerWin.settings && typeof settings === 'object') {
            if (typeof deepMerge === 'function') {
              deepMerge(settings, openerWin.settings);
            } else {
              Object.assign(settings, openerWin.settings);
            }
          }
          await (win().mountFolder || mountFolder)(openerWin.rootHandle);
          return;
        }
      } catch (e) {
        console.warn('Failed accessing opener rootHandle', e);
      }
    }

    let handle: WorkspaceFolderHandle | null = null;
    try {
      handle = await _withStartupTimeout(loadHandleIDB(), 5000, null);
    } catch {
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
      const isElectronEnv = !!(win().AppBridge?.isElectron);
      let perm: string = 'prompt';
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
        await (win().mountFolder || mountFolder)(handle);
        return;
      }
    } catch (e) {
      console.warn('Auto-resume failed', e);
    }

    if (_hasActiveOrMountingWorkspace()) return;
    setLandingBusy(false);
    // fallback: show resume button — permission will be requested on click (requires gesture)
    _resumableFolderHandle = handle;
    startScreenRepository.set('resumeFolderName', handle.name);
  } catch (e) {
    console.warn('checkSavedFolder failed:', e);
    if (!_hasActiveOrMountingWorkspace()) {
      setLandingBusy(false);
    }
  }
}

/** Reopens the folder of the resume button. Must run on a click: the browser asks for permission. */
export async function resumeSavedFolder(): Promise<void> {
  const handle = _resumableFolderHandle;
  if (!handle) return;
  try {
    let perm: string = 'prompt';
    if (typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm === 'granted') {
      updateStartupProgress(3, (typeof t === 'function' ? t('landing.loadingFolder') : null) || 'Loading folder…');
      await saveHandleIDB(handle);
      await (win().mountFolder || mountFolder)(handle, { usesFolderStorage: true });
      return;
    }
  } catch (e: unknown) {
    if (getErrorName(e) !== 'AbortError') console.warn('Resume permission request failed', e);
  }

  try {
    const pickedHandle = await (win().showSecretaryFolderPicker || showSecretaryFolderPicker)(handle);
    if (!pickedHandle) return;
    await (win().mountFolder || mountFolder)(pickedHandle, { usesFolderStorage: true });
    await saveHandleIDB(pickedHandle);
  } catch (e: unknown) {
    if (getErrorName(e) !== 'AbortError') toast(t('common.couldNotResume', { message: getErrorMessage(e) }), true);
  }
}
win().resumeSavedFolder = resumeSavedFolder;

/** The "open a local folder" button of the start screen. */
export async function openLocalFolderFromLanding(): Promise<void> {
  if (typeof isLocalFolderOptionAvailable === 'function' ? !isLocalFolderOptionAvailable() : (typeof win().showDirectoryPicker === 'undefined' && !win().AppBridge?.fs?.hasNativeFS())) {
    if (typeof win().copyWebAppUrl === 'function') {
      win().copyWebAppUrl?.();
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
    const handle = await (win().showSecretaryFolderPicker || showSecretaryFolderPicker)();
    if (!handle) return;
    await (win().mountFolder || mountFolder)(handle, { usesFolderStorage: true });
    await saveHandleIDB(handle);   // remember for next time
  } catch (err: unknown) {
    if (getErrorName(err) !== 'AbortError') toast(t('common.couldNotOpenFolder', { message: getErrorMessage(err) }), true);
  }
}
win().openLocalFolderFromLanding = openLocalFolderFromLanding;

let _urlCopiedTimer: ReturnType<typeof setTimeout> | null = null;

export function copyWebAppUrl(): void {
  const url = window.location.href.split('#')[0];
  if (getClipboard()?.writeText) {
    getClipboard().writeText(url).then(() => {
      startScreenRepository.set('isUrlCopied', true);
      if (_urlCopiedTimer) clearTimeout(_urlCopiedTimer);
      _urlCopiedTimer = setTimeout(() => startScreenRepository.set('isUrlCopied', false), 2500);
    }).catch(() => {});
  }
}
win().copyWebAppUrl = copyWebAppUrl;

export function openCustomFirebaseSetupFromLanding(): void {
  openAppModal('modal-cloud-sync-setup');
  cloudSyncRepository.set('isCustomConfigOpen', true);
  if (typeof switchSyncSetupTab === 'function') switchSyncSetupTab('signup');
  if (typeof setCloudSyncStep === 'function') setCloudSyncStep('config');
  if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
  focusCloudDialogElement('sync-custom-firebase-json', 150);
}
win().openCustomFirebaseSetupFromLanding = openCustomFirebaseSetupFromLanding;

export function openManagedFirebaseSetupFromLanding(): void {
  openAppModal('modal-cloud-sync-setup');
  cloudSyncRepository.set('isCustomConfigOpen', false);
  if (typeof switchSyncSetupTab === 'function') switchSyncSetupTab('signup');
  g()._cloudSyncCameFromConfig = false;
  if (typeof setCloudSyncStep === 'function') setCloudSyncStep('intent');
  if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
  focusCloudDialogElement('sync-setup-email', 150);
}
win().openManagedFirebaseSetupFromLanding = openManagedFirebaseSetupFromLanding;

/** For people who have a vault already: straight to the sign-in form. */
export function openVaultSignInFromLanding(): void {
  openManagedFirebaseSetupFromLanding();
  selectCloudSyncIntent('connect');
}
win().openVaultSignInFromLanding = openVaultSignInFromLanding;

export function isLocalFilesystemSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const fsBridge = win().AppBridge?.fs;
  if (fsBridge?.hasNativeFS && fsBridge.hasNativeFS()) return true;
  return typeof win().showDirectoryPicker === 'function' || typeof win().showDirectoryPicker === 'object';
}
win().isLocalFilesystemSupported = isLocalFilesystemSupported;

export function isSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const vendor = navigator.vendor || '';
  return (/^((?!chrome|android).)*safari/i.test(ua) || vendor.includes('Apple')) && !ua.includes('Electron');
}
win().isSafariBrowser = isSafariBrowser;

export function isLocalFolderOptionAvailable(): boolean {
  return isLocalFilesystemSupported() && !isSafariBrowser();
}
win().isLocalFolderOptionAvailable = isLocalFolderOptionAvailable;

export function renderBrowserCompatibilityOptions(): void {
  if (_hasActiveOrMountingWorkspace()) return;
  if (!getScreenConnectElement()) return;

  startScreenRepository.set('isBusy', false);
  startScreenRepository.set('statusText', '');

  const setupStep = getLandingStepSetupElement();
  // If the 2-step setup layout exists, the 3 storage options belong on Step 2 (landing-step-setup),
  // NEVER on the top screen (landing-step-welcome).
  if (setupStep) {
    appChromeStoreBridge?.setBrowserCompatVisible?.(false);
    return;
  }

  appChromeStoreBridge?.setBrowserCompatVisible?.(true);
}
win().renderBrowserCompatibilityOptions = renderBrowserCompatibilityOptions;

export function showLandingStep(step: string): void {
  startScreenRepository.set('step', step === 'setup' ? 'setup' : 'welcome');
}
win().showLandingStep = showLandingStep;

export function changeLandingLanguage(langCode: string): void {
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
win().changeLandingLanguage = changeLandingLanguage;

export function setFocusedMode(enabled: boolean): void {
  _isFocusedMode = Boolean(enabled);
  if (typeof document !== 'undefined' && document.body && enabled) {
    document.body.classList.add('focused-note-mode');
  }
}
win().setFocusedMode = setFocusedMode;

export async function handleElectronOpenNote({ noteId, path }: { noteId?: string; path?: string } = {}): Promise<void> {
  setFocusedMode(true);
  navigationRepository.set('screen', 'main');

  const targetHash = noteId
    ? `#note=${encodeURIComponent(noteId)}`
    : (path ? `#path=${encodeURIComponent(path)}` : '');
  if (targetHash && location.hash !== targetHash) {
    try {
      history.replaceState(null, '', targetHash);
    } catch {
      _isApplyingHash = true;
      location.hash = targetHash;
      setTimeout(() => { _isApplyingHash = false; }, 80);
    }
  }

  const checkSavedPromise = win().checkSavedFolderPromise;
  if (!rootHandle && !_isMountingFolder && checkSavedPromise) {
    try {
      await Promise.race([
        checkSavedPromise,
        new Promise<void>((r) => setTimeout(r, 2000)),
      ]);
    } catch {}
  }
  const fsBridge = win().AppBridge?.fs;
  if (!rootHandle && fsBridge?.getWorkspacePath) {
    try {
      const ws = await fsBridge.getWorkspacePath();
      if (ws) await (win().mountFolder || mountFolder)(ws);
    } catch {}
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
    } catch {}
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
    if (currentNote && win().AppBridge?.noteWindow?.notifyActiveNote) {
      win().AppBridge?.noteWindow?.notifyActiveNote?.(currentNote.id, currentNote.path);
    }
  }
  notifyNoteWindowReady();
}
win().handleElectronOpenNote = handleElectronOpenNote;


export function installWorkspaceModule(): void {
  g().rememberedFolderHandle = null;
  _resumableFolderHandle = null;
  g()._hasOpenedWorkspace = false;
  const target = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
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
      target[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
