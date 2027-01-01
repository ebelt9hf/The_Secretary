import { closeElectronWindow, getElectronApi } from '../services/platformGateway';
import { returnToMainWindow } from '../services/dialogWindows';
import { isNoteEditOverlayOpen } from '../store/noteEditorHostStore';
import { getMainNoteSession, getOwnNoteSessions, runInNoteSession } from '../services/noteSessions';
import { isAnyNote, saveAllNotes } from '../services/noteWindows';
import { getTopbarMainRowElement } from '../store/appChromeStore';
import {
  hasActiveDialog,
  registerLegacyDialogOverlay,
  unregisterLegacyDialogOverlay,
} from '../store/dialogStore';
import {
  closeAppModal,
  getRegisteredModalElement,
  isAppModalActive,
  openAppModal,
} from '../store/modalStore';
/**
 * Window close, save-on-exit, and cloud exit confirmation.
 * Replaces legacy `js/app-exit.js`.
 */

interface CloseProgressController {
  (): void;
  update: (nextMessage?: string, percentage?: number) => void;
  close: () => void;
}

interface FirebaseSyncServiceExitLike {
  state?: {
    engine?: string;
    status?: string;
    syncTimer?: unknown;
  };
  hasPendingCloudWrites?: () => boolean;
  leaveEditsToMainWindow?: () => void;
  flushQueue?: () => Promise<void>;
  purgeLocalSessionAndQuit?: (confirmed?: boolean) => Promise<void>;
}

interface StorageApiExitLike {
  getStorageEngine?: () => string;
  hasUnsentEdits?: () => Promise<boolean>;
  flushPendingSaves: () => Promise<void>;
  getSyncQueue: () => unknown[];
}

declare const _isFocusedMode: boolean;
declare const StorageAPI: StorageApiExitLike;

declare function t(key: string, vars?: Record<string, string | number>): string;
declare function showConfirmDialog(
  msg: string,
  opts?: {
    confirmLabel?: string;
    confirmTooltip?: string;
    cancelLabel?: string;
    cancelTooltip?: string;
    isDanger?: boolean;
  },
): Promise<boolean>;
declare function _withStartupTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback?: T): Promise<T>;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function saveTodosManifest(): Promise<void>;
declare function savePlanner(): Promise<void>;
declare function confirmLosingUnsentChanges(): Promise<boolean>;
declare function hasUnsavedNoteOverlayChanges(): boolean;
declare function isSaveInProgress(): boolean;
declare function autoSaveNote(opts?: { silent?: boolean; isFinal?: boolean }): Promise<boolean>;
declare function finalizeSaves(progress: CloseProgressController): Promise<void>;

type AppExitGlobal = typeof globalThis & {
  _isExiting?: boolean;
  _isClosePromptActive?: boolean;
};

type AppExitWindow = Window & {
  FirebaseSyncService?: FirebaseSyncServiceExitLike;
  StorageAPI?: StorageApiExitLike;
  showCloudExitConfirmDialog?: () => Promise<string>;
  showConfirmDialog?: typeof showConfirmDialog;
  saveThisWindowToQuit?: () => Promise<'saved' | 'lossAccepted' | false>;
  closeOtherWindowsToQuit?: () => Promise<boolean>;
  executeSaveAndExitWithProgressBar?: (options?: ExitProgressOptions) => Promise<boolean>;
  showAppCloseProgressDialog?: (message?: string) => CloseProgressController;
  resolveCloudExitDialog?: (choice?: string) => void;
  handleMainWindowCloseRequest?: (options?: { isConfirmed?: boolean }) => Promise<boolean>;
};

interface ExitProgressOptions {
  purgeLocal?: boolean;
  isSyncing?: boolean;
  isLossAccepted?: boolean;
  isUnsentLossAccepted?: boolean;
}

const gExit = globalThis as AppExitGlobal;
const wExit = (): AppExitWindow => window as unknown as AppExitWindow;

// Closing the app: saving, cloud exit dialog, and progress.

const hasUnsavedNotes = (): boolean =>
  typeof hasUnsavedNoteOverlayChanges === 'function' && isAnyNote(() => hasUnsavedNoteOverlayChanges());

/** Tells how many notes close with the app, or is empty if none has a window of its own. */
export function openNotesWarning(): string {
  const own = getOwnNoteSessions().length;
  if (own === 0) return '';
  const isMainOpen = runInNoteSession(getMainNoteSession(), isNoteEditOverlayOpen);
  return t('confirm.closeOpenNotes', { count: own + (isMainOpen ? 1 : 0) });
}

// ── App Close Confirmation & Saving Progress ──
if (typeof gExit._isExiting === 'undefined') gExit._isExiting = false;
if (typeof gExit._isClosePromptActive === 'undefined') gExit._isClosePromptActive = false;

let _cloudExitResolver: ((choice: string) => void) | null = null;
let _isClosingCloudExitModal = false;
let _activeCloseProgressOverlay: HTMLElement | null = null;

export function resolveCloudExitDialog(choice = 'cancel'): void {
  if (_isClosingCloudExitModal) return;
  _isClosingCloudExitModal = true;
  try {
    closeAppModal('modal-cloud-exit-confirm');
    if (typeof _cloudExitResolver === 'function') {
      const res = _cloudExitResolver;
      _cloudExitResolver = null;
      res(choice || 'cancel');
    }
  } finally {
    _isClosingCloudExitModal = false;
  }
}
wExit().resolveCloudExitDialog = resolveCloudExitDialog;

export function showCloudExitConfirmDialog(): Promise<string> {
  return new Promise<string>(resolve => {
    const modal = getRegisteredModalElement('modal-cloud-exit-confirm');
    if (modal) {
      _cloudExitResolver = (choice: string) => {
        _cloudExitResolver = null;
        resolve(choice || 'cancel');
      };
      openAppModal('modal-cloud-exit-confirm');
    } else {
      const overlay = document.createElement('div');
      overlay.className = 'dialog-overlay';
      const box = document.createElement('div');
      box.className = 'dialog-box';
      const title = document.createElement('h3');
      title.textContent = (typeof t === 'function' ? t('confirm.cloudExitTitle') : null) || 'Close Secretary (Cloud Mode)';
      box.appendChild(title);
      const msg = document.createElement('div');
      msg.className = 'dialog-message';
      msg.textContent = (typeof t === 'function' ? t('confirm.cloudExitSubtitle') : null) || 'Choose how to handle local working copies on this device:';
      box.appendChild(msg);

      const actions = document.createElement('div');
      actions.className = 'dialog-actions';

      let cleanup = (): void => {};

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn';
      cancelBtn.textContent = (typeof t === 'function' ? t('confirm.closeAppCancel') : null) || 'Cancel';
      cancelBtn.onclick = () => { cleanup(); resolve('cancel'); };
      actions.appendChild(cancelBtn);

      const purgeBtn = document.createElement('button');
      purgeBtn.className = 'btn btn-danger';
      purgeBtn.textContent = (typeof t === 'function' ? t('confirm.cloudExitPurgeBtn') : null) || 'Close & Delete Local Copies';
      purgeBtn.onclick = () => { cleanup(); resolve('close_and_delete'); };
      actions.appendChild(purgeBtn);

      const keepBtn = document.createElement('button');
      keepBtn.className = 'btn btn-save';
      keepBtn.textContent = (typeof t === 'function' ? t('confirm.cloudExitKeepBtn') : null) || 'Close';
      keepBtn.onclick = () => { cleanup(); resolve('close'); };
      actions.appendChild(keepBtn);

      box.appendChild(actions);
      overlay.appendChild(box);
      registerLegacyDialogOverlay(overlay);
      document.body.appendChild(overlay);

      const keyHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') { cleanup(); resolve('cancel'); }
      };
      cleanup = () => {
        document.removeEventListener('keydown', keyHandler);
        unregisterLegacyDialogOverlay(overlay);
        overlay.remove();
      };
      document.addEventListener('keydown', keyHandler);
      overlay.addEventListener('click', (e: MouseEvent) => {
        if (e.target === overlay) { cleanup(); resolve('cancel'); }
      });
    }
  });
}
wExit().showCloudExitConfirmDialog = showCloudExitConfirmDialog;

/** Resolves to false if another window could not save and the user wants to keep it. */
export async function closeOtherWindowsToQuit(): Promise<boolean> {
  try {
    return await getElectronApi()?.closeOtherWindowsToQuit?.({
      message: t('confirm.closeUnsavedWindow'),
      quitLabel: t('confirm.closeUnsavedWindowConfirm'),
      stayLabel: t('confirm.closeAppCancel')
    }) !== false;
  } catch (e) {
    console.error('Closing the other windows failed:', e);
    return true; // it must always be possible to quit
  }
}

/** Asks whether to quit although changes cannot be saved. */
export function confirmQuitWithoutSaving(): Promise<boolean> {
  return showConfirmDialog(t('confirm.closeUnsavedWindow'), {
    confirmLabel: t('confirm.closeUnsavedWindowConfirm'),
    cancelLabel: t('confirm.closeAppCancel'),
    isDanger: true
  });
}

/**
 * Resolves to 'saved', to 'lossAccepted' if the user quits although this window cannot save its changes,
 * or to false if they want to keep them.
 */
export async function saveThisWindowToQuit(): Promise<'saved' | 'lossAccepted' | false> {
  // A save that hangs must not keep the app from quitting
  const isSaved = await _withStartupTimeout(saveBeforeWindowCloses(), 15000, false).catch((e) => {
    console.warn('Saving before quitting failed:', e);
    return false;
  });
  if (isSaved) return 'saved';
  return (await confirmQuitWithoutSaving()) ? 'lossAccepted' : false;
}

/** Saves the lists again before quitting. Resolves to false if one could not be saved. */
export async function saveListsToQuit(): Promise<boolean> {
  let isSaved = true;
  const saves = [
    () => (typeof saveManifest === 'function' ? saveManifest({ force: true }) : null),
    () => (typeof saveTodosManifest === 'function' ? saveTodosManifest() : null),
    () => (typeof savePlanner === 'function' ? savePlanner() : null),
  ];
  for (const save of saves) {
    try {
      await save();
    } catch (e) {
      console.warn('Saving a list before quitting failed:', e);
      isSaved = false;
    }
  }
  return isSaved;
}

/** With `isConfirmed`, it saves and quits without asking first, for example to restart with an update. */
export async function handleMainWindowCloseRequest({ isConfirmed = false }: { isConfirmed?: boolean } = {}): Promise<boolean> {
  if (gExit._isExiting) return true;
  if (gExit._isClosePromptActive) {
    const isPromptVisible =
      hasActiveDialog() ||
      Boolean(_activeCloseProgressOverlay) ||
      isAppModalActive('modal-cloud-exit-confirm');
    if (isPromptVisible) return false;
    gExit._isClosePromptActive = false;
  }

  const w = wExit();
  const bridge = w.AppBridge as {
    isStandaloneChildWindow?: () => boolean;
    windowControls?: { closeAppConfirmed?: () => void };
  } | undefined;

  const isFocusedStandalone = ((typeof _isFocusedMode !== 'undefined' && _isFocusedMode) || document.body.classList.contains('focused-note-mode')) &&
    !(typeof location !== 'undefined' && location.hash && location.hash.includes('tab='));
  const isStandalone = isFocusedStandalone || (!getTopbarMainRowElement() && (
    (bridge?.isStandaloneChildWindow && bridge.isStandaloneChildWindow()) ||
    document.body.classList.contains('note-window-standalone') ||
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode') ||
    document.body.classList.contains('focus-pip-mode') ||
    (typeof location !== 'undefined' && location.pathname && (location.pathname.includes('secretary-window') || location.pathname.includes('note-window')))
  ));

  if (isStandalone) {
    if (getElectronApi()?.closeWindow) {
      closeElectronWindow();
    } else {
      window.close();
    }
    return true;
  }

  const isCloudMode = (w.FirebaseSyncService && w.FirebaseSyncService.state && w.FirebaseSyncService.state.engine === 'firebase') ||
                      (w.StorageAPI && typeof w.StorageAPI.getStorageEngine === 'function' && w.StorageAPI.getStorageEngine() === 'firebase');

  gExit._isClosePromptActive = true;
  if (getOwnNoteSessions().length > 0) returnToMainWindow();
  let exitAction = 'close';
  try {
    if (isConfirmed) {
      exitAction = 'close';
    } else if (isCloudMode) {
      const cloudDialogFn = typeof w.showCloudExitConfirmDialog === 'function' ? w.showCloudExitConfirmDialog : showCloudExitConfirmDialog;
      exitAction = await cloudDialogFn();
    } else {
      const confirmMessage = (typeof t === 'function' ? t('confirm.closeApp') : null) || 'Are you sure you want to close Secretary? All open windows will be closed.';
      const confirmLabel = (typeof t === 'function' ? t('confirm.closeAppConfirm') : null) || 'Close Secretary';
      const confirmTooltip = (typeof t === 'function' ? t('confirm.closeAppConfirmTooltip') : null) || confirmLabel;
      const cancelLabel = (typeof t === 'function' ? t('confirm.closeAppCancel') : null) || (typeof t === 'function' ? t('editor.cancel') : 'Cancel');
      const cancelTooltip = (typeof t === 'function' ? t('confirm.closeAppCancelTooltip') : null) || cancelLabel;

      const notesWarning = openNotesWarning();
      const confirmFn = typeof w.showConfirmDialog === 'function' ? w.showConfirmDialog : showConfirmDialog;
      const confirmed = await confirmFn(notesWarning ? `${confirmMessage}\n\n${notesWarning}` : confirmMessage, {
        confirmLabel,
        confirmTooltip,
        cancelLabel,
        cancelTooltip,
        isDanger: true
      });
      exitAction = confirmed ? 'close' : 'cancel';
    }
  } catch (err) {
    console.error('Error during close confirmation dialog:', err);
    exitAction = 'cancel';
  } finally {
    gExit._isClosePromptActive = false;
  }

  if (exitAction === 'cancel') {
    return false;
  }

  const purgeLocal = exitAction === 'close_and_delete';
  let isLossAccepted = false;
  let isUnsentLossAccepted = false;
  gExit._isExiting = true; // ignore further requests to close meanwhile
  try {
    const saveWinFn = typeof w.saveThisWindowToQuit === 'function' ? w.saveThisWindowToQuit : saveThisWindowToQuit;
    const saved = await saveWinFn();
    if (!saved) return false;
    isLossAccepted = saved === 'lossAccepted';
    const closeOthersFn = typeof w.closeOtherWindowsToQuit === 'function' ? w.closeOtherWindowsToQuit : closeOtherWindowsToQuit;
    if (!(await closeOthersFn())) return false;
    if (purgeLocal) {
      if (!(await confirmLosingUnsentChanges())) return false;
      isUnsentLossAccepted = !!(await StorageAPI.hasUnsentEdits?.());
    }
  } finally {
    gExit._isExiting = false;
  }

  const hasUnsavedOverlay = hasUnsavedNotes();
  const savingInProgress = typeof isSaveInProgress === 'function' && isSaveInProgress();
  const isSyncing = !!(
    w.FirebaseSyncService && (
      (typeof w.FirebaseSyncService.hasPendingCloudWrites === 'function' && w.FirebaseSyncService.hasPendingCloudWrites()) ||
      w.FirebaseSyncService.state?.status === 'syncing' ||
      w.FirebaseSyncService.state?.syncTimer !== null
    )
  );

  if (hasUnsavedOverlay || savingInProgress || purgeLocal || isSyncing) {
    const execFn = typeof w.executeSaveAndExitWithProgressBar === 'function' ? w.executeSaveAndExitWithProgressBar : executeSaveAndExitWithProgressBar;
    return (await execFn({ purgeLocal, isSyncing, isLossAccepted, isUnsentLossAccepted })) !== false;
  } else {
    gExit._isExiting = true;
    const electron = getElectronApi();
    if (electron?.closeAppConfirmed) {
      electron.closeAppConfirmed();
    } else if (bridge?.windowControls?.closeAppConfirmed) {
      bridge.windowControls.closeAppConfirmed();
    } else {
      window.close();
    }
  }
  return true;
}
wExit().handleMainWindowCloseRequest = handleMainWindowCloseRequest;

/** Every step has a time limit. Resolves to false if the user stays because something could not be saved. */
export async function executeSaveAndExitWithProgressBar(options: ExitProgressOptions = {}): Promise<boolean> {
  let isStaying = false;
  gExit._isExiting = true;
  const w = wExit();
  const isSyncingMode = !!(options.isSyncing || (w.FirebaseSyncService && (
    (typeof w.FirebaseSyncService.hasPendingCloudWrites === 'function' && w.FirebaseSyncService.hasPendingCloudWrites()) ||
    w.FirebaseSyncService.state?.status === 'syncing' ||
    w.FirebaseSyncService.state?.syncTimer !== null
  )));

  const initialMsg = isSyncingMode
    ? ((typeof t === 'function' ? t('sync.statusSyncing') : null) || 'Syncing changes with cloud...')
    : ((typeof t === 'function' ? t('editor.closingAppMessage') : null) || 'Please wait while all changes are saved to disk...');

  const progressFn = typeof w.showAppCloseProgressDialog === 'function' ? w.showAppCloseProgressDialog : showAppCloseProgressDialog;
  let progress = progressFn(initialMsg);
  progress.update(initialMsg, 15);

  try {
    progress.update((typeof t === 'function' ? t('editor.closingSaveStep') : null) || 'Saving notes...', 35);

    if (hasUnsavedNotes()) await _withStartupTimeout(saveAllNotes(), 5000);
    progress.update((typeof t === 'function' ? t('editor.closingSaveStep') : null) || 'Saving notes...', 60);

    if (!(await _withStartupTimeout(saveListsToQuit(), 9000, false)) && !options.isLossAccepted) {
      progress.close();
      isStaying = !(await confirmQuitWithoutSaving());
      if (isStaying) return false;
      progress = progressFn(initialMsg);
    }

    if (typeof finalizeSaves === 'function') {
      await finalizeSaves(progress);
    }

    if (w.FirebaseSyncService) {
      const hasPending = typeof w.FirebaseSyncService.hasPendingCloudWrites === 'function' && w.FirebaseSyncService.hasPendingCloudWrites();
      const inFlightSync = w.FirebaseSyncService.state?.status === 'syncing' || w.FirebaseSyncService.state?.syncTimer !== null;
      if (hasPending || inFlightSync) {
        const isOnline = typeof navigator !== 'undefined' && navigator.onLine !== undefined ? navigator.onLine : true;
        if (isOnline) {
          progress.update((typeof t === 'function' ? t('sync.statusSyncing') : null) || 'Syncing changes with cloud...', 80);
          try {
            if (typeof w.FirebaseSyncService.flushQueue === 'function') {
              // What is not sent in time stays in this device's journal
              await _withStartupTimeout(w.FirebaseSyncService.flushQueue(), 8000);
            }
          } catch (e) {
            console.warn('Failed to flush cloud queue on exit:', e);
          }
          const syncStart = Date.now();
          while (w.FirebaseSyncService.state?.status === 'syncing' && Date.now() - syncStart < 3000) {
            await new Promise(r => setTimeout(r, 100));
          }
        }
      }
    }

    if (options.purgeLocal && !options.isUnsentLossAccepted && w.FirebaseSyncService?.hasPendingCloudWrites?.()) {
      progress.close();
      isStaying = !(await confirmLosingUnsentChanges());
      if (isStaying) return false;
      progress = progressFn(initialMsg);
    }

    if (options.purgeLocal && w.FirebaseSyncService && typeof w.FirebaseSyncService.purgeLocalSessionAndQuit === 'function') {
      progress.update((typeof t === 'function' ? t('confirm.cloudExitPurgeOptionTitle') : null) || 'Deleting local copies...', 95);
      try {
        // Everything was sent above, or the user accepted to lose it.
        await _withStartupTimeout(w.FirebaseSyncService.purgeLocalSessionAndQuit(true), 15000);
      } catch (e) {
        console.warn('Failed to purge local session on exit:', e);
      }
    }

    progress.update((typeof t === 'function' ? t('editor.closingAppFinished') : null) || 'All changes saved!', 100);
    await new Promise(resolve => setTimeout(resolve, 350));
  } catch (err) {
    console.error('Error finalizing saves on close:', err);
  } finally {
    progress.close();
    gExit._isExiting = false;
    const electron = getElectronApi();
    const bridge = w.AppBridge as { windowControls?: { closeAppConfirmed?: () => void } } | undefined;
    if (isStaying) {
      // Keep the app open
    } else if (electron?.closeAppConfirmed) {
      electron.closeAppConfirmed();
    } else if (bridge?.windowControls?.closeAppConfirmed) {
      bridge.windowControls.closeAppConfirmed();
    } else {
      window.close();
    }
  }
  return true;
}

window.addEventListener('beforeunload', (e: BeforeUnloadEvent) => {
  const w = wExit();
  const bridge = w.AppBridge as { isStandaloneChildWindow?: () => boolean } | undefined;
  const isFocusedStandalone = ((typeof _isFocusedMode !== 'undefined' && _isFocusedMode) || document.body.classList.contains('focused-note-mode')) &&
    !(typeof location !== 'undefined' && location.hash && location.hash.includes('tab='));
  const isStandalone = isFocusedStandalone || (!getTopbarMainRowElement() && (
    (bridge?.isStandaloneChildWindow && bridge.isStandaloneChildWindow()) ||
    document.body.classList.contains('note-window-standalone') ||
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode') ||
    document.body.classList.contains('focus-pip-mode') ||
    (typeof location !== 'undefined' && location.pathname && (location.pathname.includes('secretary-window') || location.pathname.includes('note-window')))
  ));
  if (isStandalone) {
    const hasUnsavedNote = typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges();
    if (hasUnsavedNote && typeof autoSaveNote === 'function') {
      autoSaveNote({ silent: true, isFinal: true }).catch(() => {});
    }
    return;
  }

  const hasUnsavedNote = hasUnsavedNotes();
  // The note windows close with this one. The browser only lets us ask with its own words.
  const hasNoteWindows = !getElectronApi() && getOwnNoteSessions().length > 0;
  const isSaving = typeof isSaveInProgress === 'function' && isSaveInProgress();
  const hasCloudPending = w.FirebaseSyncService && (
    (typeof w.FirebaseSyncService.hasPendingCloudWrites === 'function' && w.FirebaseSyncService.hasPendingCloudWrites()) ||
    w.FirebaseSyncService.state?.status === 'syncing' ||
    w.FirebaseSyncService.state?.syncTimer !== null
  );
  if (isSaving || hasUnsavedNote || hasNoteWindows || hasCloudPending) {
    if (gExit._isExiting) return;
    if (hasUnsavedNote) void saveAllNotes();
    e.preventDefault();
    e.returnValue = '';

    // The browser asks, and this page only goes on if the user stays. The desktop app does not ask.
    if (!getElectronApi()) return;
    setTimeout(() => {
      const stillPending = w.FirebaseSyncService && (
        (typeof w.FirebaseSyncService.hasPendingCloudWrites === 'function' && w.FirebaseSyncService.hasPendingCloudWrites()) ||
        w.FirebaseSyncService.state?.status === 'syncing' ||
        w.FirebaseSyncService.state?.syncTimer !== null
      );
      if ((typeof isSaveInProgress === 'function' && isSaveInProgress()) || 
          hasUnsavedNotes() ||
          stillPending) {
        executeSaveAndExitWithProgressBar({ isSyncing: !!stillPending });
      }
    }, 150);
  }
});

if (getElectronApi()?.onMainWindowCloseRequest) {
  getElectronApi()!.onMainWindowCloseRequest!(() => {
    handleMainWindowCloseRequest();
  });
}

/** Resolves to false if this window has changes that could not be saved. */
export async function saveBeforeWindowCloses({ sendToCloud = false }: { sendToCloud?: boolean } = {}): Promise<boolean> {
  if (!(await saveAllNotes())) return false;
  await StorageAPI.flushPendingSaves();
  if (StorageAPI.getSyncQueue().length > 0) return false;
  const sync = wExit().FirebaseSyncService;
  if (sendToCloud && sync?.hasPendingCloudWrites?.()) {
    // What is not sent in time stays in this device's journal
    await _withStartupTimeout(sync.flushQueue?.() ?? Promise.resolve(), 8000).catch((e) => console.warn('Sending the last changes failed:', e));
  }
  sync?.leaveEditsToMainWindow?.();
  return true;
}

if (getElectronApi()?.onRequestSave) {
  let isLossAccepted = false;
  let isAsking = false;
  getElectronApi()!.onRequestSave!(async (request?: unknown) => {
    const { sendToCloud, isClosedByUser } = (request as { sendToCloud?: boolean; isClosedByUser?: boolean } | undefined) || {};
    let isSaved = false;
    try {
      isSaved = await saveBeforeWindowCloses({ sendToCloud });
    } catch (e) {
      console.warn('Saving before the window closes failed:', e);
    }
    getElectronApi()?.notifySaveComplete?.(isSaved || (Boolean(isClosedByUser) && isLossAccepted));
    if (isSaved || !isClosedByUser || isLossAccepted || isAsking) return;
    // Only this window closes, but the question is the same as when the app quits
    isAsking = true;
    isLossAccepted = await confirmQuitWithoutSaving().finally(() => { isAsking = false; });
    if (isLossAccepted) closeElectronWindow();
  });
}

export function showAppCloseProgressDialog(message?: string): CloseProgressController {
  if (_activeCloseProgressOverlay && _activeCloseProgressOverlay.parentNode) {
    _activeCloseProgressOverlay.parentNode.removeChild(_activeCloseProgressOverlay);
  }
  _activeCloseProgressOverlay = null;

  const overlay = document.createElement('div');
  overlay.id = 'app-close-progress-overlay';
  overlay.className = 'dialog-overlay planner-progress-overlay';
  overlay.style.zIndex = '100020';

  const box = document.createElement('div');
  box.className = 'dialog-box planner-progress-dialog';

  const title = document.createElement('div');
  title.className = 'planner-progress-title';
  title.textContent = (typeof t === 'function' ? t('editor.closingAppTitle') : null) || 'Saving in progress';

  const body = document.createElement('div');
  body.className = 'planner-progress-message';
  body.textContent = message || ((typeof t === 'function' ? t('editor.closingAppMessage') : null) || 'Please wait while all changes are saved to disk...');

  const spinner = document.createElement('div');
  spinner.className = 'planner-progress-spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const barContainer = document.createElement('div');
  barContainer.className = 'planner-progress-bar-container';
  barContainer.style.width = '100%';
  barContainer.style.height = '6px';
  barContainer.style.background = 'var(--card-border, #e2e8f0)';
  barContainer.style.borderRadius = '3px';
  barContainer.style.overflow = 'hidden';
  barContainer.style.marginTop = '0.5rem';

  const barFill = document.createElement('div');
  barFill.className = 'planner-progress-bar-fill';
  barFill.style.width = '0%';
  barFill.style.height = '100%';
  barFill.style.background = 'var(--accent, #4f46e5)';
  barFill.style.borderRadius = '3px';
  barFill.style.transition = 'width 0.25s ease';

  barContainer.appendChild(barFill);

  box.appendChild(spinner);
  box.appendChild(title);
  box.appendChild(body);
  box.appendChild(barContainer);
  overlay.appendChild(box);
  _activeCloseProgressOverlay = overlay;
  document.body.appendChild(overlay);

  let isClosed = false;
  const watchdogTimer = setTimeout(() => {
    if (!isClosed) {
      console.warn('[showAppCloseProgressDialog] Watchdog timer fired: auto-dismissing app close progress');
      controller.close();
    }
  }, 10000);

  const controller: CloseProgressController = Object.assign(
    () => controller.close(),
    {
      update(nextMessage?: string, percentage?: number) {
        if (body) body.textContent = nextMessage || body.textContent;
        if (barFill && percentage !== undefined) {
          barFill.style.width = percentage + '%';
          const bridge = typeof window !== 'undefined' ? (window.AppBridge as { setProgressBar?: (progress: number) => void } | undefined) : undefined;
          if (typeof percentage === 'number' && bridge?.setProgressBar) {
            try { bridge.setProgressBar(Math.min(1, Math.max(0, percentage / 100))); } catch (e) {}
          }
        }
      },
      close() {
        if (isClosed) return;
        isClosed = true;
        clearTimeout(watchdogTimer);
        const bridge = typeof window !== 'undefined' ? (window.AppBridge as { setProgressBar?: (progress: number) => void } | undefined) : undefined;
        if (bridge?.setProgressBar) {
          try { bridge.setProgressBar(-1); } catch (e) {}
        }
        if (_activeCloseProgressOverlay === overlay) _activeCloseProgressOverlay = null;
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }
    }
  );

  return controller;
}


export function installAppExitModule(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    resolveCloudExitDialog,
    showCloudExitConfirmDialog,
    closeOtherWindowsToQuit,
    confirmQuitWithoutSaving,
    saveThisWindowToQuit,
    saveListsToQuit,
    handleMainWindowCloseRequest,
    executeSaveAndExitWithProgressBar,
    saveBeforeWindowCloses,
    showAppCloseProgressDialog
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
