// @ts-nocheck
/**
 * Cloud account auth, vault unlock, passphrase rotation, logoff, and account deletion.
 * Replaces legacy `js/app-cloud-account.js`.
 */
import { openMigrationProgress } from "../store/migrationProgressStore";
import { getCloudDialog, setCloudSyncValue, updateCloudDialog } from "./cloudSetup";

// Cloud account and vault: changing storage, unlocking, signing in and out, passphrase, and deletion.

export function isDemoOpen() {
  return Boolean(rootHandle?.isVirtual || rootHandle?.isDemo);
}

/** False in the demo and in a workspace that exists only in the cloud vault. */
export function hasWorkspaceFolder() {
  return Boolean(rootHandle?.path || rootHandle?.getDirectoryHandle) && !isDemoOpen();
}

/**
 * Runs an action that changes where the open workspace is stored, then opens the workspace again,
 * so that nothing from the previous place stays in memory. If the action fails, all stays as it was.
 */
export async function changeWorkspaceStorage(action) {
  const resumeListSaves = await StorageAPI.pauseListSaves();
  let result;
  try {
    result = await action();
    await StorageAPI.writeSettings(settings); // opening the folder reads them
  } catch (e) {
    resumeListSaves();
    throw e;
  }
  await (window.mountFolder || mountFolder)(rootHandle);
  return result;
}

export async function changeStorageEngineUI(engine) {
  const isToFirebase = engine === 'firebase';
  if (isToFirebase && !window.FirebaseSyncService?.state?.isUnlocked) {
    openModal('modal-cloud-sync-setup');
    setCloudSyncStep('intent');
    return;
  }
  if (!isToFirebase && rootHandle && !hasWorkspaceFolder()) {
    if (!isDemoOpen()) showToast(t('sync.noWorkspaceFolder'), true);
    updateCloudSyncUI();
    return;
  }
  const switchEngine = async () => {
    settings.storageEngine = isToFirebase ? 'firebase' : 'filesystem';
    StorageAPI.setStorageEngine(settings.storageEngine);
  };
  try {
    if (hasWorkspaceFolder()) await changeWorkspaceStorage(switchEngine);
    else await switchEngine();
    showToast(t(isToFirebase ? 'sync.switchedToFirebase' : 'sync.switchedToFs'));
  } catch (e) {
    console.error('Changing the storage failed:', e);
    showToast(t('common.saveFailed', { message: e.message }), true);
  }
  updateCloudSyncUI();
}
window.changeStorageEngineUI = changeStorageEngineUI;

export async function triggerSyncNowUI() {
  if (window.FirebaseSyncService) {
    if (await window.FirebaseSyncService.isCloudVaultDeleted?.().catch(() => false)) {
      await askAboutDeletedCloudData();
      return;
    }
    await window.FirebaseSyncService.flushQueue();
    updateCloudSyncUI();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.syncedToast') : 'Synced with cloud');
  }
}
window.triggerSyncNowUI = triggerSyncNowUI;

export async function rememberPassphraseAfterSetup(pass) {
  const svc = window.FirebaseSyncService;
  if (!svc || typeof svc.savePassphraseLocally !== 'function') return false;
  const saved = await svc.savePassphraseLocally(pass);
  if (!saved && typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.passphraseStorageUnavailable') : 'Secure passphrase storage is not available on this device', true);
  }
  return saved;
}

export function showMigrationProgressDialog(title, initialMsg) {
  if (typeof openMigrationProgress === 'function') {
    return openMigrationProgress(title, initialMsg);
  }
  return {
    update() {},
    close() {}
  };
}
window.showMigrationProgressDialog = showMigrationProgressDialog;

let _syncConflictResolver = null;

export function answerSyncConflict(answer) {
  const resolve = _syncConflictResolver;
  _syncConflictResolver = null;
  resolve?.(answer);
}

export function selectConflictStrategyUI(strategy) {
  updateCloudDialog('conflict', { strategy });
}
window.selectConflictStrategyUI = selectConflictStrategyUI;

export function showSyncConflictModalUI(conflictInfo) {
  return new Promise((resolve) => {
    _syncConflictResolver = resolve;
    updateCloudDialog('conflict', { info: conflictInfo, strategy: 'merge' });
    if (typeof openModal === 'function') openModal('modal-sync-conflict-resolution');
  });
}
window.showSyncConflictModalUI = showSyncConflictModalUI;

export function applySyncConflictResolutionUI({ strategy = 'merge', priority = 'local' } = {}) {
  const chosenStrategy = strategy === 'merge'
    ? (priority === 'remote' ? 'merge_remote_priority' : 'merge_local_priority')
    : strategy;
  answerSyncConflict({ cancelled: false, strategy: chosenStrategy });
  if (typeof closeModal === 'function') closeModal('modal-sync-conflict-resolution');
}
window.applySyncConflictResolutionUI = applySyncConflictResolutionUI;

export function cancelSyncConflictModalUI() {
  if (typeof closeModal === 'function') closeModal('modal-sync-conflict-resolution');
  answerSyncConflict({ cancelled: true });
}
window.cancelSyncConflictModalUI = cancelSyncConflictModalUI;

/**
 * Loads the open workspace's lists again from the vault, after it was unlocked, linked or changed
 * on another device. Edits made while it was locked are sent first.
 */
export async function reloadListsFromVault() {
  if (typeof rootHandle === 'undefined' || !rootHandle) return;
  if (StorageAPI.getStorageEngine() !== 'firebase' || !window.FirebaseSyncService?.state?.isUnlocked) return;
  const load = StorageAPI.startLoad();
  const loadLists = async () => {
    await loadManifest();
    await loadTodosManifest();
    await loadPlanner();
    await loadColleaguesDb();
    await window.AIChatController?.loadChatHistoryFromFolder?.();
    if (typeof clearTopicMemoryCaches === 'function') {
      clearTopicMemoryCaches();
      await preloadAllWorkstreamMemories();
    }
  };
  await StorageAPI.flushPendingSaves();
  await StorageAPI.sendLockedEdits();
  if (StorageAPI.isLoadOutdated(load)) return;
  await loadSettingsFromFolder(); // those in memory were read while the vault was locked
  if (StorageAPI.isLoadOutdated(load)) return;
  await loadLists();
  // Edits made in the meantime
  if (await StorageAPI.sendLockedEdits()) await loadLists();
  if (StorageAPI.isLoadOutdated(load)) return;

  if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderFilterChips === 'function') renderFilterChips();
  if (activeTab === 'planner' && typeof renderPlanner === 'function') renderPlanner();
  if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') renderTeamPanel();
  if (activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
  hydrateMetadataFromManifestIncremental({ chunkSize: 100, maxAgeDays: 28 }).catch((e) => console.warn('Note indexing failed', e));
}

let _vaultListsReloadTimer = null;
export function scheduleVaultListsReload() {
  clearTimeout(_vaultListsReloadTimer);
  _vaultListsReloadTimer = setTimeout(() => {
    if (_isMountingFolder) scheduleVaultListsReload();
    else reloadListsFromVault().catch((e) => console.warn('Reloading the lists from the vault failed', e));
  }, 300);
}
window.scheduleVaultListsReload = scheduleVaultListsReload;

let _isSubmittingCloudSync = false;

// Set while signing in waits for the unlock dialog: { vaultMeta, resolve }
let _passphraseRequest = null;

/** Unlocks the vault with the unlock dialog. Resolves to the passphrase, or to null if the user cancels. */
export function unlockVaultWithDialog(vaultMeta, isWrongPassphrase) {
  return new Promise((resolve) => {
    _passphraseRequest = { vaultMeta, resolve };
    openModal('modal-cloud-sync-unlock');
    updateCloudDialog('unlock', { error: isWrongPassphrase ? t('sync.incorrectPassphrase') : '' });
  });
}

export function answerPassphraseRequest(pass) {
  const request = _passphraseRequest;
  _passphraseRequest = null;
  request?.resolve(pass);
  return Boolean(request);
}

/** The vault was locked, because another device changed its passphrase. */
export function askForChangedPassphrase() {
  const rotateModal = document.getElementById('modal-cloud-sync-password-rotate');
  if (rotateModal?.classList.contains('active')) closeModal('modal-cloud-sync-password-rotate');
  openModal('modal-cloud-sync-unlock');
  showUnlockError();
  updateCloudSyncUI();
}
window.askForChangedPassphrase = askForChangedPassphrase;

export function showUnlockError() {
  const { isPassphraseChanged } = window.FirebaseSyncService.state;
  updateCloudDialog('unlock', { error: t(isPassphraseChanged ? 'sync.passphraseChangedElsewhere' : 'sync.incorrectPassphrase') });
}

/** Shows a generated passphrase before it is used, so that the user can keep or change it. Null if cancelled. */
export async function askNewVaultPassphrase() {
  let pass = window.FirebaseSyncService.generateDefaultPassphrase();
  do {
    pass = await showPromptDialog(t('sync.newPassphrasePrompt'), pass, { okLabel: t('common.ok') });
    if (pass === null) return null;
    pass = CryptoEngine.cleanPassphrase(pass);
    if (pass.length < 10) showToast(t('sync.passphraseTooShort'), true);
  } while (pass.length < 10);
  return pass;
}

/**
 * After signing in: unlocks the account's vault, or creates one only if the account has none. With
 * `canAsk`, a missing or wrong passphrase is asked for. Resolves to the passphrase used, or to null
 * if the user cancelled. If the vault was deleted from the cloud, the user decides about this device's
 * copy: only if they want it in the cloud again, the vault stays open. `onQuestion` is called before that.
 */
export async function openAccountVault(pass, { canAsk = false, onQuestion = null } = {}) {
  const sync = window.FirebaseSyncService;
  const cloudMeta = await sync.readAccountVaultMeta?.();
  const isDeleted = cloudMeta === null && Boolean(await sync.isCloudVaultDeleted?.());
  if (canAsk && pass.length < 10 && !cloudMeta && !(await sync.loadPersistedVaultMeta())) {
    pass = await askNewVaultPassphrase();
    if (!pass) return null;
  }
  let isUnlocked = false;
  try {
    isUnlocked = Boolean(pass) && await sync.unlockVault(pass, cloudMeta);
  } catch (e) {
    if (e?.message !== 'No vault metadata found') throw e;
    await sync.setupVault(pass);
    return pass;
  }
  if (!isUnlocked) {
    if (!canAsk) throw new Error(t('sync.incorrectPassphrase'));
    pass = await unlockVaultWithDialog(cloudMeta, Boolean(pass));
    if (!pass) return null;
  }
  if (isDeleted) {
    onQuestion?.();
    const answer = await askAboutDeletedCloudData();
    if (answer === 'upload') return pass;
    if (!answer && StorageAPI.getStorageEngine() !== 'firebase') sync.lockVault(); // asks again after the next sign-in
    return null;
  }
  if (cloudMeta === null) await sync.publishVaultMeta();
  return pass;
}

// ── Cloud data deleted on another device ──
let _deletedCloudDataQuestion = null;

/**
 * The vault must be unlocked. Asks what to do with this device's copy and does it. Resolves to 'folder',
 * 'browser', 'deleted' or 'upload', or to null if nothing has changed.
 */
export function askAboutDeletedCloudData() {
  _deletedCloudDataQuestion ??= _answerDeletedCloudData().finally(() => { _deletedCloudDataQuestion = null; });
  return _deletedCloudDataQuestion;
}
window.askAboutDeletedCloudData = askAboutDeletedCloudData;

/** While the app is used. Only the main window asks. */
window.noticeDeletedCloudData = (message) => {
  const isMainWindow = !_isFocusedMode && !document.body.matches('.secretary-window-standalone, .chat-window-mode');
  if (isMainWindow) askAboutDeletedCloudData();
  else showToast(message, true);
};

export async function _answerDeletedCloudData() {
  const sync = window.FirebaseSyncService;
  sync._isDeletionNoticed = true;
  closeModal('modal-cloud-sync-setup');
  const canUseFolder = hasWorkspaceFolder() || isLocalFolderOptionAvailable();
  const choice = await showChoiceDialog(t('sync.deletedQuestion', await sync.countLocalData()), [
    { value: 'keep', label: t('sync.deletedKeep'), description: t(canUseFolder ? 'sync.deletedKeepFolderHint' : 'sync.deletedKeepBrowserHint') },
    { value: 'delete', label: t('sync.deletedDelete'), description: t('sync.deletedDeleteHint'), isDanger: true },
    { value: 'upload', label: t('sync.deletedUpload'), description: t('sync.deletedUploadHint') },
  ], { title: t('sync.deletedTitle'), cancelLabel: t('sync.deletedLater') });
  try {
    if (choice === 'keep') return await (canUseFolder ? moveDeletedVaultToFolder() : keepDeletedVaultInBrowser());
    if (choice === 'delete') return await deleteVaultOfThisDevice();
    if (choice === 'upload') {
      await sync.restoreCloudVault();
      showToast(t('sync.deletedUploading'));
      return 'upload';
    }
  } catch (e) {
    if (e?.name !== 'AbortError') {
      console.error('Deciding about the deleted cloud data failed:', e);
      await showAlertDialog(e.message);
    }
  } finally {
    updateCloudSyncUI();
  }
  return null;
}

/** Copies the vault into its folder, or into one that the user picks, and stops using the cloud. */
export async function moveDeletedVaultToFolder() {
  const sync = window.FirebaseSyncService;
  // The folder of another workspace must not get the vault's data
  const isVaultFolder = StorageAPI.getStorageEngine() === 'firebase' && hasWorkspaceFolder();
  const previous = rootHandle;
  const picked = isVaultFolder ? null : await (window.showSecretaryFolderPicker || showSecretaryFolderPicker)();
  if (!(await closeOtherWindowsUI())) return null;
  const progress = (window.showMigrationProgressDialog || showMigrationProgressDialog)(t('sync.revertProgressTitle'), t('sync.revertProgressStarting'));
  const copyVault = async () => {
    await StorageAPI.sendLockedEdits();
    const result = await StorageAPI.revertToFilesystem((step) => progress.update(step.message, step.percent), { isCloudDeleted: true });
    await sync.forgetDeletedVault();
    delete settings.vaultMeta;
    delete settings.vaultOwner;
    delete settings.vaultId;
    settings.storageEngine = 'filesystem';
    return result;
  };
  try {
    await sync.waitForDownload(15000);
    await StorageAPI.flushPendingSaves();
    if (isVaultFolder) await changeWorkspaceStorage(copyVault);
    else await _copyVaultToNewFolder(picked, previous, copyVault);
  } finally {
    progress.close();
  }
  showToast(t('sync.deletedKeptInFolder', { folder: rootHandle.name }));
  return 'folder';
}

/** If it fails, the previous workspace is opened again. */
export async function _copyVaultToNewFolder(folder, previous, copyVault) {
  const nativeFS = window.AppBridge?.fs;
  const engine = StorageAPI.getStorageEngine();
  if (previous) {
    // Nothing of the open workspace may get into the new folder
    if (currentNote) await closeNoteOverlay({ forceCloseAll: true, skipSave: true });
    StorageAPI.clearNoteCache();
    StorageAPI.closeWorkspace();
  }
  try {
    rootHandle = folder;
    const opened = await nativeFS?.setWorkspacePath?.(folder.path || null, { isTemporary: false, isReopened: false });
    if (!opened && nativeFS?.hasNativeFS?.()) throw new Error(t('common.couldNotOpenFolder', { message: folder.name }));
    for (const file of ['secretary-settings.json', 'notes/manifest.json', 'todos/manifest.json', 'planner.json']) {
      if (await fileExists(file)) throw new Error(t('sync.deletedFolderInUse'));
    }
    await copyVault();
    await StorageAPI.writeSettings(settings); // opening the folder reads them
  } catch (e) {
    rootHandle = null;
    StorageAPI.setStorageEngine(engine);
    if (previous) await (window.mountFolder || mountFolder)(previous);
    else await nativeFS?.setWorkspacePath?.(null, { isTemporary: false, isReopened: false });
    throw e;
  }
  await (window.mountFolder || mountFolder)(folder);
  await saveHandleIDB(folder);
}

/** For browsers that cannot write to folders. */
export async function keepDeletedVaultInBrowser() {
  const sync = window.FirebaseSyncService;
  await sync.keepDeletedVaultLocally();
  const wantsCopy = await (window.showConfirmDialog || showConfirmDialog)(t('sync.deletedKeptInBrowser'), {
    confirmLabel: t('sync.deletedDownload'),
    cancelLabel: t('sync.deletedNoDownload')
  });
  if (wantsCopy) {
    const data = await sync.exportToFilesystem({ keepLocalVault: true });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `secretary-copy-${formatLocalDateValue(new Date())}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return 'browser';
}

export async function deleteVaultOfThisDevice() {
  const isConfirmed = await (window.showConfirmDialog || showConfirmDialog)(t('sync.deletedDeleteConfirm'), {
    confirmLabel: t('sync.deletedDelete'),
    cancelLabel: t('editor.cancel'),
    isDanger: true
  });
  if (!isConfirmed || !(await closeOtherWindowsUI())) return null;
  const sync = window.FirebaseSyncService;
  // Signing in can happen while a folder is open that has nothing to do with the vault
  const isOtherWorkspaceOpen = hasWorkspaceFolder() && StorageAPI.getStorageEngine() !== 'firebase';
  await StorageAPI.flushPendingSaves();
  await sync.deleteLocalVault();
  await sync.signOut();
  if (!isOtherWorkspaceOpen) await StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true, keepOtherAccounts: true });
  showToast(t('sync.deletedDone'));
  return 'deleted';
}

/**
 * Call before the open folder is moved into the vault: other programs may work with its files.
 * Resolves to false if the user wants to stay on the folder.
 */
export async function confirmMovingFolderToVault() {
  if (!hasWorkspaceFolder() || StorageAPI.getStorageEngine() === 'firebase') return true;
  await StorageAPI.flushPendingSaves();
  if (!(await StorageAPI.hasFolderData())) return true;
  return await (window.showConfirmDialog || showConfirmDialog)(t('sync.moveFolderPrompt'), {
    confirmLabel: t('sync.moveFolderConfirm'),
    cancelLabel: t('sync.stayOnFolder')
  });
}

/**
 * After signing in or linking while a folder is open: merges its data into the vault and goes on
 * there, so that nothing disappears. Resolves to false if the user wants to stay on the folder.
 */
export async function moveOpenWorkspaceToVault(pass) {
  if (isDemoOpen()) {
    await StorageAPI.closeOtherWindows();
    settings.storageEngine = 'firebase';
    await (window.mountFolder || mountFolder)({ name: 'Firebase Cloud Vault' });
    return true;
  }
  const isFolderInUse = hasWorkspaceFolder() && StorageAPI.getStorageEngine?.() !== 'firebase';
  let conflict = null;
  if (isFolderInUse) {
    await StorageAPI.flushPendingSaves();
    await window.FirebaseSyncService.waitForDownload?.(15000);
  }
  try {
    conflict = await window.StorageAPI?.detectSyncConflict?.();
  } catch (e) {
    console.warn('[CloudSync] detectSyncConflict error:', e);
  }
  if (!conflict?.hasConflict && !isFolderInUse) return true;

  let strategy = 'merge_local_priority';
  if (conflict?.hasConflict) {
    closeModal('modal-cloud-sync-setup');
    const resolution = await (window.showSyncConflictModalUI || showSyncConflictModalUI)(conflict);
    if (!resolution || resolution.cancelled) return false;
    strategy = resolution.strategy;
  } else {
    closeModal('modal-cloud-sync-setup');
    if (!(await confirmMovingFolderToVault())) {
      updateCloudSyncUI();
      return false;
    }
  }
  const progressDialog = (window.showMigrationProgressDialog || showMigrationProgressDialog)(t('sync.reconcileProgressTitle'), t('sync.migrationProgressCollecting'));
  const merge = () => window.StorageAPI.reconcileLocalAndCloudVault(pass, strategy, {}, (prog) => {
    progressDialog.update(prog.message, prog.percent);
  });
  try {
    if (hasWorkspaceFolder()) await changeWorkspaceStorage(merge);
    else await merge();
    progressDialog.update(t('sync.reconcileSuccessToast'), 100);
    await new Promise(r => setTimeout(r, 180));
  } finally {
    progressDialog.close();
  }
  return true;
}

/** The desktop app's last folder if it was used with the unlocked vault, so that signing in again keeps them together. */
export async function getFolderOfVault() {
  const nativeFS = window.AppBridge?.fs;
  const folder = await nativeFS?.getWorkspacePath?.();
  if (!folder) return null;
  try {
    const { storageEngine, vaultOwner } = JSON.parse(await nativeFS.readFile('secretary-settings.json'));
    return storageEngine === 'firebase' && vaultOwner && vaultOwner === VaultIDBStorage.getAccount()?.userId ? folder : null;
  } catch (e) {
    return null;
  }
}

export async function finalizeCloudSyncSessionUI({
  pass = '',
  rememberPass = false,
  toastMessage = '',
  closeModalId = 'modal-cloud-sync-setup',
  notificationMsg = ''
} = {}) {
  if (rememberPass && pass && typeof (window.rememberPassphraseAfterSetup || rememberPassphraseAfterSetup) === 'function') {
    try {
      await (window.rememberPassphraseAfterSetup || rememberPassphraseAfterSetup)(pass);
    } catch (e) {
      console.warn('[CloudSync] Failed to remember passphrase:', e);
    }
  }

  if (closeModalId && typeof closeModal === 'function') {
    closeModal(closeModalId);
  }

  if (typeof SecretaryUI !== 'undefined' && SecretaryUI.navigation?.get('screen') === 'connect' && (typeof rootHandle === 'undefined' || !rootHandle)) {
    try {
      if (typeof (window.mountFolder || mountFolder) === 'function') {
        await (window.mountFolder || mountFolder)(await getFolderOfVault() || { name: 'Firebase Cloud Vault' });
      }
    } catch (mountErr) {
      console.error('[CloudSync] mountFolder error during finalize:', mountErr);
    }
  } else {
    await reloadListsFromVault();
  }

  if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
  if (typeof renderBoard === 'function') renderBoard();

  if (toastMessage) {
    if (typeof showToast === 'function') {
      showToast(toastMessage);
    } else if (typeof toast === 'function') {
      toast(toastMessage);
    }
  }

  if (notificationMsg && window.AppBridge?.notifications?.showNotification) {
    try {
      const appTitle = (typeof t === 'function' ? t('app.name') : '') || 'Secretary';
      window.AppBridge.notifications.showNotification(appTitle, { body: notificationMsg });
    } catch (e) {}
  }
}
window.finalizeCloudSyncSessionUI = finalizeCloudSyncSessionUI;

/** Takes what the user entered in the setup dialog. `mode` is 'signin', 'signup', 'link' or 'guest'. */
export async function submitCloudSyncSetup({
  mode = 'signin',
  email: typedEmail = '',
  accountPassword = '',
  passphrase = '',
  syncCode: typedSyncCode = '',
  customConfigJson = '',
  isRemembered: rememberPass = false,
  isNotShownAgain = false
} = {}) {
  if (_isSubmittingCloudSync) return;
  _isSubmittingCloudSync = true;

  const notify = (msg, isError = false) => {
    if (typeof showToast === 'function') {
      showToast(msg, isError);
    } else if (typeof toast === 'function') {
      toast(msg, isError);
    } else {
      console.warn('[Toast]', msg);
    }
  };

  updateCloudDialog('setup', { isSubmitting: true });

  try {
    // Auto-apply custom Firebase configuration if user pasted JSON into the custom config area
    if (customConfigJson.trim()) {
      const parsed = window.FirebaseSyncService?.parseFirebaseConfigString?.(customConfigJson);
      if (parsed && parsed.apiKey) {
        window.FirebaseSyncService.setCustomFirebaseConfig(parsed);
        if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
      }
    }

    // Enforce invite code limit for Etienne Firebase
    if (window.FirebaseSyncService?.requiresInviteCode?.()) {
      notify(typeof t === 'function' ? t('sync.inviteCodeRequired') : 'An invite code is required to use Etienne\'s Cloud Vault', true);
      if (typeof setCloudSyncStep === 'function') setCloudSyncStep('invite');
      return;
    }

    const email = typedEmail.trim();
    const authPass = accountPassword.trim();
    const pass = window.CryptoEngine?.cleanPassphrase ? window.CryptoEngine.cleanPassphrase(passphrase) : passphrase.trim();
    const syncCode = typedSyncCode.trim();

    if (isNotShownAgain && typeof settings !== 'undefined') {
      settings.disableCloudSyncPrompt = true;
    }

    // Form Validations
    if (mode === 'signin' || mode === 'signup') {
      if (!email || !email.includes('@')) {
        notify(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
        return;
      }
      if (!authPass || authPass.length < 6) {
        notify(typeof t === 'function' ? t('sync.accountPasswordTooShort') : 'Account password must be at least 6 characters', true);
        return;
      }
    }

    if (!pass || pass.length < 10) {
      notify(typeof t === 'function' ? t('sync.passphraseTooShort') : 'Master passphrase must be at least 10 characters long', true);
      return;
    }

    if (mode === 'link' && !syncCode) {
      notify(typeof t === 'function' ? t('sync.syncCodeRequired') : 'Please enter a valid Sync Code', true);
      return;
    }

    if (mode === 'signin') {
      const progressDialog = typeof (window.showMigrationProgressDialog || showMigrationProgressDialog) === 'function' ? (window.showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.signInProgressTitle') : 'Sign In & Vault Synchronization',
        typeof t === 'function' ? t('sync.signInProgressAuthenticating') : 'Authenticating cloud account…'
      ) : null;

      try {
        if (progressDialog) progressDialog.update(typeof t === 'function' ? t('sync.signInProgressAuthenticating') : 'Authenticating cloud account…', 20);

        // 1. Authenticate with Firebase Email & Password
        if (window.FirebaseSyncService?.signInWithEmail) {
          try {
            await window.FirebaseSyncService.signInWithEmail(email, authPass);
          } catch (authErr) {
            const errMsg = String(authErr?.message || authErr?.code || authErr || '');
            if ((errMsg.includes('user-not-found') || errMsg.includes('auth/invalid-credential')) && window.FirebaseSyncService?.signUpWithEmail) {
              try {
                await window.FirebaseSyncService.signUpWithEmail(email, authPass);
              } catch {
                throw authErr;
              }
            } else {
              throw authErr;
            }
          }
        }

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.signInProgressDecrypting') : 'Decrypting encrypted vault…', 50);
        }

        // 2. Unlock or initialize vault with Master Passphrase
        if (!(await openAccountVault(pass, { onQuestion: () => progressDialog?.close() }))) return;

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.linkingFinalizing') : 'Finalizing synchronization…', 95);
        }

        // 3. Bring the open folder's data along
        if (hasWorkspaceFolder()) progressDialog?.close(); // it would cover the question
        if (!(await moveOpenWorkspaceToVault(pass))) return;

        if (typeof settings !== 'undefined' && settings) {
          settings.storageEngine = 'firebase';
          if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
        }

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.signInSuccessToast') : 'Signed in successfully! Encrypted vault connected.', 100);
          await new Promise(r => setTimeout(r, 180));
          progressDialog.close();
        }

        await finalizeCloudSyncSessionUI({
          pass,
          rememberPass,
          toastMessage: typeof t === 'function' ? t('sync.signInSuccessToast') : 'Signed in successfully! Encrypted vault connected.',
          closeModalId: 'modal-cloud-sync-setup'
        });
      } finally {
        if (progressDialog) progressDialog.close();
      }
    } else if (mode === 'signup') {
      // 1. Create account with Firebase Email & Password
      if (window.FirebaseSyncService?.signUpWithEmail) {
        try {
          await window.FirebaseSyncService.signUpWithEmail(email, authPass);
        } catch (authErr) {
          const errMsg = String(authErr?.message || authErr?.code || authErr || '');
          if (errMsg.includes('email-already-in-use') && window.FirebaseSyncService?.signInWithEmail) {
            await window.FirebaseSyncService.signInWithEmail(email, authPass);
          } else {
            throw authErr;
          }
        }
      }

      // 2. Initialize vault & migrate local notes
      if (typeof closeModal === 'function') closeModal('modal-cloud-sync-setup');
      if (!(await confirmMovingFolderToVault())) return;
      const progressDialog = (window.showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.migrationProgressTitle') : 'Migrating to Cloud Vault…',
        typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local notes and documents…'
      );

      try {
        if (window.StorageAPI) {
          await window.StorageAPI.migrateToFirebase(pass, { syncCode: syncCode || null }, (prog) => {
            progressDialog.update(prog.message, prog.percent);
          });
        }
        progressDialog.update(typeof t === 'function' ? t('sync.signUpSuccessToast') : 'Account created successfully! Vault initialized.', 100);
        await new Promise(r => setTimeout(r, 180));
      } finally {
        progressDialog.close();
      }

      await finalizeCloudSyncSessionUI({
        pass,
        rememberPass,
        toastMessage: typeof t === 'function' ? t('sync.signUpSuccessToast') : 'Account created successfully! Vault initialized.',
        closeModalId: null
      });
    } else if (mode === 'link') {
      const progressDialog = typeof (window.showMigrationProgressDialog || showMigrationProgressDialog) === 'function' ? (window.showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.linkingProgressTitle') : 'Linking Cloud Vault',
        typeof t === 'function' ? t('sync.linkingConnecting') : 'Connecting to cloud vault…'
      ) : null;

      try {
        // Linking switches to the vault. Stay on the open folder until its data is merged.
        const isFolderInUse = hasWorkspaceFolder() && StorageAPI.getStorageEngine() !== 'firebase';
        const stayOnFolder = isFolderInUse ? await StorageAPI.pauseListSaves() : null;
        try {
          await window.FirebaseSyncService.linkExistingVault(syncCode, pass, {}, (msg, pct) => {
            if (progressDialog) progressDialog.update(msg, pct);
          });
        } finally {
          stayOnFolder?.();
        }
        if (isFolderInUse) progressDialog?.close(); // it would cover the question
        if ((isFolderInUse || isDemoOpen()) && !(await moveOpenWorkspaceToVault(pass))) return;
        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.linkSuccess') : 'Device linked successfully! Encrypted notes synchronized.', 100);
          await new Promise(r => setTimeout(r, 180));
          progressDialog.close();
        }
        await finalizeCloudSyncSessionUI({
          pass,
          rememberPass,
          toastMessage: typeof t === 'function' ? t('sync.linkSuccess') : 'Device linked successfully! Encrypted notes synchronized.',
          closeModalId: 'modal-cloud-sync-setup'
        });
      } finally {
        if (progressDialog) progressDialog.close();
      }
    } else {
      // guest or legacy new mode
      if (typeof closeModal === 'function') closeModal('modal-cloud-sync-setup');
      if (!(await confirmMovingFolderToVault())) return;
      const progressDialog = (window.showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.migrationProgressTitle') : 'Migrating to Cloud Vault…',
        typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local notes and documents…'
      );

      try {
        if (window.StorageAPI) {
          await window.StorageAPI.migrateToFirebase(pass, { syncCode: syncCode || null }, (prog) => {
            progressDialog.update(prog.message, prog.percent);
          });
        }
        progressDialog.update(typeof t === 'function' ? t('sync.migrationProgressFinalizing') : 'Migration complete!', 100);
        await new Promise(r => setTimeout(r, 180));
      } finally {
        progressDialog.close();
      }

      const successMsg = typeof t === 'function'
        ? t('sync.migrationSuccessDetailed')
        : "Migration complete! All data is encrypted in the cloud. Local files moved to '_migrated_to_cloud_backup' (safe to delete).";

      await finalizeCloudSyncSessionUI({
        pass,
        rememberPass,
        toastMessage: successMsg,
        closeModalId: null,
        notificationMsg: successMsg
      });
    }
  } catch (err) {
    console.error('[CloudSync] Setup failed:', err);
    const msg = String(err?.message || err?.code || err || '');
    if (err?.code === 'vault-unreadable' || err?.code === 'vault-not-saved') {
      showCloudSyncDiagnosticError('network', msg);
    } else if (msg.includes('passphrase') || msg.includes('decrypt') || msg.includes('Incorrect') || msg.includes('MAC') || msg.includes('cipher')) {
      showCloudSyncDiagnosticError('passphrase', msg);
    } else if (msg.includes('sync-code') || msg.includes('Sync Code') || msg.includes('pairing') || msg.includes('Vault not found')) {
      showCloudSyncDiagnosticError('syncCode', msg);
    } else if (msg.includes('network') || msg.includes('permission-denied') || msg.includes('offline') || msg.includes('database')) {
      showCloudSyncDiagnosticError('network', msg);
    } else {
      showCloudSyncDiagnosticError('auth', msg);
    }
    notify((typeof t === 'function' ? t('sync.setupFailed') : 'Setup failed') + ': ' + msg, true);
  } finally {
    _isSubmittingCloudSync = false;
    updateCloudDialog('setup', { isSubmitting: false });
  }
}
window.submitCloudSyncSetup = submitCloudSyncSetup;

/** After signing in without the setup form: goes on in the unlocked vault. */
export async function continueInVault(pass, { rememberPass, toastMessage }) {
  if (!(await moveOpenWorkspaceToVault(pass))) return;
  settings.storageEngine = 'firebase';
  if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
  await finalizeCloudSyncSessionUI({ pass, rememberPass, toastMessage, closeModalId: null });
}

export async function submitCloudSyncGoogle({ passphrase = '', isRemembered: rememberPass = false } = {}) {
  clearCloudSyncDiagnosticError();
  if (window.FirebaseSyncService?.requiresInviteCode?.()) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.inviteCodeRequired') : 'An invite code is required to use Etienne\'s Cloud Vault', true);
    }
    if (typeof setCloudSyncStep === 'function') setCloudSyncStep('invite');
    return;
  }
  const typedPass = window.CryptoEngine?.cleanPassphrase ? window.CryptoEngine.cleanPassphrase(passphrase) : passphrase.trim();

  try {
    await window.FirebaseSyncService.signInWithGoogle();
    closeModal('modal-cloud-sync-setup');
    const pass = await openAccountVault(typedPass, { canAsk: true });
    if (pass) await continueInVault(pass, { rememberPass, toastMessage: t('sync.googleSignInSuccessToast') });
  } catch (err) {
    console.error('Google Sign-In failed:', err);
    const msg = String(err?.message || err?.code || err || '');
    showCloudSyncDiagnosticError('auth', msg);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Setup failed') + ': ' + msg, true);
    }
  }
}
window.submitCloudSyncGoogle = submitCloudSyncGoogle;

export async function submitCloudSyncMagicLink({ email: typedEmail = '', passphrase = '' } = {}) {
  if (window.FirebaseSyncService?.requiresInviteCode?.()) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.inviteCodeRequired') : 'An invite code is required to use Etienne\'s Cloud Vault', true);
    }
    if (typeof setCloudSyncStep === 'function') setCloudSyncStep('invite');
    return;
  }
  const email = typedEmail.trim();

  if (!email || !email.includes('@')) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
    }
    document.getElementById('sync-setup-email')?.focus();
    return;
  }

  if (passphrase && typeof sessionStorage !== 'undefined') {
    try {
      const encPass = btoa(encodeURIComponent(passphrase));
      sessionStorage.setItem('secretary_magic_link_pending_pass', encPass);
    } catch (e) {}
  }

  try {
    if (window.FirebaseSyncService?.sendSignInLink) {
      await window.FirebaseSyncService.sendSignInLink(email);
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.magicLinkSentToast') : 'Sign-in link sent! Please check your email inbox.', false);
      }
    }
  } catch (err) {
    console.error('Send magic link failed:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Setup failed') + ': ' + (err.message || ''), true);
    }
  }
}
window.submitCloudSyncMagicLink = submitCloudSyncMagicLink;

export async function checkPendingEmailLinkAuth() {
  if (typeof window === 'undefined' || !window.location) return;
  if (window.FirebaseSyncService?.isSignInWithEmailLink?.(window.location.href)) {
    try {
      let email = typeof localStorage !== 'undefined' ? localStorage.getItem('secretary_email_link_email') : null;
      if (!email) {
        email = window.prompt(typeof t === 'function' ? t('sync.emailPromptForMagicLink') : 'Please enter your email to confirm sign-in:');
      }
      if (email) {
        await window.FirebaseSyncService.signInWithEmailLink(email, window.location.href);
        const rawPendingPass = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('secretary_magic_link_pending_pass') : null) ||
                            (typeof localStorage !== 'undefined' ? localStorage.getItem('secretary_magic_link_pending_pass') : null);
        let pendingPass = rawPendingPass;
        if (rawPendingPass) {
          try {
            pendingPass = decodeURIComponent(atob(rawPendingPass));
          } catch (_) {
            pendingPass = rawPendingPass;
          }
        }
        try { sessionStorage?.removeItem('secretary_magic_link_pending_pass'); } catch (e) {}
        try { localStorage?.removeItem('secretary_magic_link_pending_pass'); } catch (e) {}
        if (window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        const pass = await openAccountVault(pendingPass || '', { canAsk: true });
        if (pass) await continueInVault(pass, { rememberPass: Boolean(pendingPass), toastMessage: t('sync.magicLinkSuccessToast') });
      }
    } catch (err) {
      console.warn('Failed to complete email link sign-in:', err);
      if (typeof showToast === 'function') {
        showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Sign-in failed') + ': ' + (err.message || ''), true);
      }
    }
  }
}
window.checkPendingEmailLinkAuth = checkPendingEmailLinkAuth;

export async function handleLogOffUI() {
  // Not by rootHandle: a vault has one as well
  const isDataSavedLocally = StorageAPI.getStorageEngine() !== 'firebase';

  if (document.getElementById('modal-logoff-confirm') && typeof openModal === 'function') {
    updateCloudDialog('logOff', { isFolderNoteVisible: Boolean(_getFolderThatStays()), isKeepCacheVisible: !isDataSavedLocally });
    openModal('modal-logoff-confirm');
    return true;
  }

  if (isDataSavedLocally) {
    if (typeof openModal === 'function' && document.getElementById('modal-logoff-local-warning')) {
      openModal('modal-logoff-local-warning');
    }
    if (typeof showToast === 'function') {
      const msg = typeof t === 'function'
        ? t('confirm.logOffNotPossibleToast')
        : 'Cannot log off: Data is saved locally on this machine';
      showToast(msg, true);
    }
    return false;
  }

  return await confirmStandardSignOutUI();
}
window.handleLogOffUI = handleLogOffUI;

/** Save what is still pending while the vault is open, then sign out and lock it. */
export async function signOutAndLockVault() {
  const sync = window.FirebaseSyncService;
  if (!sync) return;
  await StorageAPI.flushPendingSaves?.();
  if (sync.hasPendingCloudWrites?.()) await _withStartupTimeout(sync.flushQueue(), 10000);
  await sync.signOut();
  if (typeof sync.lockVault === 'function') sync.lockVault();
}

/** Resolves to false, and tells the user, if another window has changes that it cannot save. */
export async function closeOtherWindowsUI() {
  try {
    await StorageAPI.closeOtherWindows?.();
    return true;
  } catch (e) {
    showToast(e.message, true);
    return false;
  }
}

export async function confirmStandardSignOutUI() {
  try {
    if (typeof closeModal === 'function') {
      closeModal('modal-logoff-confirm');
      closeModal('modal-logoff-local-warning');
    }
    if (!(await closeOtherWindowsUI())) return false;
    await signOutAndLockVault();
    StorageAPI.closeWorkspace();

    if (typeof SecretaryUI !== 'undefined') {
      SecretaryUI.navigation?.set('screen', 'connect');
      SecretaryUI.startScreen?.set('isBusy', false);
    }
    if (typeof showLandingStep === 'function') {
      showLandingStep('welcome');
    }
    if (typeof updateCloudSyncUI === 'function') {
      updateCloudSyncUI();
    }
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.signOutSuccessToast') : 'Signed out from cloud account');
    }
    return true;
  } catch (err) {
    console.error('Sign out failed:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Sign out failed') + ': ' + (err.message || ''), true);
    }
    return false;
  }
}
window.confirmStandardSignOutUI = confirmStandardSignOutUI;

/**
 * Call before deleting this device's data: sends what has not reached the vault yet. If something
 * remains, the user decides. Resolves to false if the data must be kept.
 */
export async function confirmLosingUnsentChanges() {
  const sync = window.FirebaseSyncService;
  // What they save later would be deleted without the question
  if (!(await closeOtherWindowsUI())) return false;
  try {
    await StorageAPI.flushPendingSaves();
    if (sync?.state?.isUnlocked) await StorageAPI.sendLockedEdits();
    if (sync?.hasPendingCloudWrites?.()) await _withStartupTimeout(sync.flushQueue(), 10000);
  } catch (e) {
    console.warn('Sending the remaining changes failed:', e);
  }
  if (!(await StorageAPI.hasUnsentEdits?.())) return true;
  return await (window.showConfirmDialog || showConfirmDialog)(t('confirm.unsentChanges'), {
    confirmLabel: t('confirm.unsentChangesDelete'),
    cancelLabel: t('editor.cancel'),
    isDanger: true
  });
}

/** The name of the folder whose files stay when the local data is deleted, or '' in a vault or the demo. */
export function _getFolderThatStays() {
  return StorageAPI.getStorageEngine?.() === 'filesystem' && hasWorkspaceFolder() ? rootHandle.name : '';
}

export async function confirmLogOffWithLocalWipeUI() {
  try {
    if (typeof closeModal === 'function') {
      closeModal('modal-logoff-confirm');
      closeModal('modal-logoff-local-warning');
    }
    if (!(await confirmLosingUnsentChanges())) return false;
    const folder = _getFolderThatStays();
    try { await signOutAndLockVault(); } catch (e) {}

    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.wipeAllLocalData === 'function') {
      await StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true });
    }

    if (typeof showToast === 'function') {
      showToast(folder ? t('confirm.logOffFolderKeptToast', { folder }) : t('confirm.logOffWipedSuccessToast'));
    }
    return true;
  } catch (err) {
    console.error('Log off and wipe failed:', err);
    if (typeof showToast === 'function') {
      showToast(((typeof t === 'function' ? t('sync.setupFailed') : null) || 'Sign out failed') + ': ' + (err.message || ''), true);
    }
    return false;
  }
}
window.confirmLogOffWithLocalWipeUI = confirmLogOffWithLocalWipeUI;

export function openDeleteUserConfirmModalUI() {
  updateCloudDialog('deleteUser', { confirmation: '', isFolderNoteVisible: Boolean(_getFolderThatStays()) });
  if (typeof openModal === 'function') {
    openModal('modal-delete-user-confirm');
    setTimeout(() => document.getElementById('delete-user-confirm-input')?.focus(), 60);
  }
}
window.openDeleteUserConfirmModalUI = openDeleteUserConfirmModalUI;

/** `confirmation` is what the user typed. Nothing is deleted unless it is DELETE. */
export async function confirmDeleteUserAndDataUI({ confirmation = '' } = {}) {
  if (confirmation.trim() !== 'DELETE') return false;
  if (!(await closeOtherWindowsUI())) return false;

  updateCloudDialog('deleteUser', { isDeleting: true });

  try {
    const folder = _getFolderThatStays();
    await StorageAPI.flushPendingSaves?.();
    const isAccountDeleted = await window.FirebaseSyncService.deleteUserAccountAndCloudVault();
    await StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true, keepOtherAccounts: true });

    if (typeof closeModal === 'function') {
      closeModal('modal-delete-user-confirm');
    }

    if (typeof showToast === 'function') {
      const message = isAccountDeleted
        ? (folder ? 'confirm.deleteUserFolderKeptToast' : 'confirm.deleteUserSuccessToast')
        : (folder ? 'confirm.logOffFolderKeptToast' : 'confirm.logOffWipedSuccessToast');
      showToast(t(message, { folder }));
    }
    return true;
  } catch (err) {
    console.error('Delete user and data failed:', err);
    await showAlertDialog(err.message);
    return false;
  } finally {
    updateCloudDialog('deleteUser', { isDeleting: false });
  }
}
window.confirmDeleteUserAndDataUI = confirmDeleteUserAndDataUI;

export async function signOutCloudAccountUI() {
  return await (window.handleLogOffUI || handleLogOffUI)();
}
window.signOutCloudAccountUI = signOutCloudAccountUI;

export async function linkCloudSyncGoogleUI() {
  try {
    if (!window.FirebaseSyncService) return;
    await window.FirebaseSyncService.linkGoogle();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.googleLinkedSuccess') : 'Google account linked successfully!');
    }
    updateCloudSyncUI();
  } catch (err) {
    console.error('Failed to link Google account:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Account linking failed') + ': ' + (err.message || ''), true);
    }
  }
}
window.linkCloudSyncGoogleUI = linkCloudSyncGoogleUI;

export function openLinkEmailModalUI() {
  updateCloudDialog('linkEmail', { email: window.FirebaseSyncService?.getAuthUser()?.email || '' });
  if (typeof openModal === 'function') {
    openModal('modal-cloud-link-email');
  }
}
window.openLinkEmailModalUI = openLinkEmailModalUI;

let _isSubmittingLinkEmail = false;

export async function submitLinkEmailUI({ email: typedEmail = '', password = '' } = {}) {
  if (_isSubmittingLinkEmail) return;
  _isSubmittingLinkEmail = true;
  const email = typedEmail.trim();

  try {
    if (!email || !email.includes('@')) {
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
      }
      return;
    }
    if (!password || password.length < 6) {
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.accountPasswordTooShort') : 'Password must be at least 6 characters', true);
      }
      return;
    }

    if (!window.FirebaseSyncService) return;
    await window.FirebaseSyncService.linkEmail(email, password);
    if (typeof closeModal === 'function') {
      closeModal('modal-cloud-link-email');
    }
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailLinkedSuccess') : 'Email and password linked successfully!');
    }
    updateCloudSyncUI();
  } catch (err) {
    console.error('Failed to link email/password:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Account linking failed') + ': ' + (err.message || ''), true);
    }
  } finally {
    _isSubmittingLinkEmail = false;
  }
}
window.submitLinkEmailUI = submitLinkEmailUI;

export async function sendMagicLinkForCurrentAccountUI() {
  const user = window.FirebaseSyncService ? window.FirebaseSyncService.getAuthUser() : null;
  if (!user || !user.email) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailRequired') : 'No email address associated with account', true);
    }
    return;
  }
  try {
    await window.FirebaseSyncService.sendSignInLink(user.email);
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.magicLinkSentToast') : 'Sign-in link sent to your email inbox!');
    }
  } catch (err) {
    console.error('Failed to send magic link:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Failed') + ': ' + (err.message || ''), true);
    }
  }
}
window.sendMagicLinkForCurrentAccountUI = sendMagicLinkForCurrentAccountUI;

export async function unlinkEmailAccountUI() {
  if (!window.FirebaseSyncService) return;
  const confirmed = typeof window.confirm === 'function'
    ? window.confirm(
        typeof t === 'function'
          ? t('sync.unlinkEmailConfirmPrompt')
          : 'Are you sure you want to unlink your email address from this account?'
      )
    : true;
  if (!confirmed) return;

  try {
    await window.FirebaseSyncService.unlinkEmail();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.unlinkEmailSuccess') : 'Email address unlinked successfully');
    }
    updateCloudSyncUI();
  } catch (err) {
    console.warn('Unlink email failed:', err);
    const isOnlyProvider = err && (err.code === 'auth/no-such-provider' || err.message?.includes('only') || err.message?.includes('provider'));
    const msg = isOnlyProvider
      ? (typeof t === 'function' ? t('sync.unlinkEmailOnlyProviderWarning') : 'Cannot unlink email because it is your only sign-in method. Add another sign-in method first or delete the account.')
      : ((typeof t === 'function' ? t('sync.unlinkEmailFailed') : 'Failed to unlink email address') + ': ' + (err.message || ''));
    if (typeof showToast === 'function') {
      showToast(msg, true);
    }
  }
}
window.unlinkEmailAccountUI = unlinkEmailAccountUI;

export async function unlinkAuthProviderUI(providerId) {
  try {
    if (!window.FirebaseSyncService) return;
    await window.FirebaseSyncService.unlinkProvider(providerId);
    updateCloudSyncUI();
  } catch (err) {
    console.error('Failed to unlink provider:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Failed to unlink') + ': ' + (err.message || ''), true);
    }
  }
}
window.unlinkAuthProviderUI = unlinkAuthProviderUI;

export function openPasswordResetModalUI(email = '') {
  updateCloudDialog('passwordReset', { email: email || '', message: null });
  if (typeof openModal === 'function') {
    openModal('modal-cloud-password-reset');
  }
}
window.openPasswordResetModalUI = openPasswordResetModalUI;

export function openPasswordResetFromSetupUI(email = '') {
  openPasswordResetModalUI(email);
}
window.openPasswordResetFromSetupUI = openPasswordResetFromSetupUI;

let _isSubmittingPasswordReset = false;

export async function submitPasswordResetUI({ email: typedEmail = '' } = {}) {
  if (_isSubmittingPasswordReset) return;
  _isSubmittingPasswordReset = true;

  const email = typedEmail.trim();
  const showMessage = (text, isError) => updateCloudDialog('passwordReset', { message: { text, isError } });

  try {
    if (!email || !email.includes('@')) {
      showMessage(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
      return;
    }

    if (window.FirebaseSyncService) {
      await window.FirebaseSyncService.sendPasswordReset(email);
      const sentText = typeof t === 'function' ? t('sync.resetEmailSentToast') : 'Password reset email sent! Check your inbox.';
      showMessage(sentText, false);
      if (typeof showToast === 'function') showToast(sentText);
      setTimeout(() => {
        if (typeof closeModal === 'function') closeModal('modal-cloud-password-reset');
      }, 2000);
    }
  } catch (err) {
    showMessage((typeof t === 'function' ? t('sync.resetEmailFailedToast') : 'Failed to send reset email') + ': ' + (err.message || ''), true);
  } finally {
    _isSubmittingPasswordReset = false;
  }
}
window.submitPasswordResetUI = submitPasswordResetUI;

/** Shows or hides the form for an own Firebase project, and goes to its step. */
export function toggleCustomFirebaseSetupUI() {
  const isOpen = !window.SecretaryUI?.cloudSync.get('isCustomConfigOpen');
  setCloudSyncValue('isCustomConfigOpen', isOpen);
  if (isOpen) {
    if (globalThis._cloudSyncCurrentStep !== 'config') (window.setCloudSyncStep || setCloudSyncStep)('config');
    updateCustomFirebaseStatusUI();
  }
}
window.toggleCustomFirebaseSetupUI = toggleCustomFirebaseSetupUI;

export function updateCustomFirebaseStatusUI() {
  updateCloudDialog('setup', { backend: getCloudBackend() });
  const customCfg = window.FirebaseSyncService?.getCustomFirebaseConfig?.();
  if (customCfg && !window.SecretaryUI?.cloudSync.get('customConfigJson')) {
    setCloudSyncValue('customConfigJson', JSON.stringify(customCfg, null, 2));
  }
}
window.updateCustomFirebaseStatusUI = updateCustomFirebaseStatusUI;

export function resetCustomFirebaseConfigUI() {
  window.FirebaseSyncService?.clearCustomFirebaseConfig?.();
  setCloudSyncValue('customConfigJson', '');
  updateCustomFirebaseStatusUI();
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.customFirebaseReset') : "Reverted to Etienne's Firebase project.");
  }
}
window.resetCustomFirebaseConfigUI = resetCustomFirebaseConfigUI;

/** With `isRemembered: false`, a passphrase that was saved on this device is removed. */
export async function submitCloudSyncUnlock({ passphrase = '', isRemembered } = {}) {
  const pass = window.CryptoEngine?.cleanPassphrase ? window.CryptoEngine.cleanPassphrase(passphrase) : passphrase.trim();
  if (!pass) return;

  const success = _passphraseRequest
    ? await window.FirebaseSyncService.unlockVault(pass, _passphraseRequest.vaultMeta)
    : await window.FirebaseSyncService.unlockVault(pass);
  if (success) {
    if (isRemembered) {
      const saved = await window.FirebaseSyncService.savePassphraseLocally(pass);
      if (!saved && typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.passphraseStorageUnavailable') : 'Secure passphrase storage is not available on this device', true);
      }
    } else if (isRemembered === false) {
      const cleared = await window.FirebaseSyncService.clearSavedPassphrase();
      if (!cleared && typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.passphraseClearFailed') : 'Could not remove the saved passphrase', true);
      }
    }

    // Closing the dialog cancels a request that is still open
    const isRequested = answerPassphraseRequest(pass);
    updateCloudDialog('unlock', { error: '' });
    if (typeof closeModal === 'function') closeModal('modal-cloud-sync-unlock');
    updateCloudSyncUI();
    if (isRequested) return;
    await reloadListsFromVault();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.unlockedToast') : 'Vault unlocked');
  } else {
    showUnlockError();
  }
}
window.submitCloudSyncUnlock = submitCloudSyncUnlock;

export async function cancelCloudSyncUnlock() {
  if (typeof closeModal === 'function') {
    closeModal('modal-cloud-sync-unlock');
  }
  answerPassphraseRequest(null);
  // When the vault is locked and engine is firebase, the user cannot work in this instance without the passphrase.
  // Take them back to the welcome/workspace selection screen so they can choose a local folder or another workspace.
  if (window.FirebaseSyncService?.state?.engine === 'firebase' && !window.FirebaseSyncService?.state?.isUnlocked) {
    if (typeof handleLogOffUI === 'function') {
      await (window.handleLogOffUI || handleLogOffUI)();
    } else {
      if (typeof SecretaryUI !== 'undefined') {
        SecretaryUI.navigation?.set('screen', 'connect');
        SecretaryUI.startScreen?.set('isBusy', false);
      }
      if (typeof showLandingStep === 'function') {
        showLandingStep('welcome');
      }
      if (typeof updateCloudSyncUI === 'function') {
        updateCloudSyncUI();
      }
    }
  }
}
window.cancelCloudSyncUnlock = cancelCloudSyncUnlock;

export async function toggleRememberPassphraseUI(checked) {
  const svc = window.FirebaseSyncService;
  const toast = (key, fallback, isError) => {
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t(key) : fallback, !!isError);
  };
  if (!svc) return;

  if (!checked) {
    const cleared = await svc.clearSavedPassphrase();
    // Deletion failed: do not claim success; reflect that a copy may remain.
    setCloudSyncValue('isPassphraseRemembered', !cleared);
    if (cleared) toast('sync.passphraseForgotten', 'Saved passphrase removed from this device');
    else toast('sync.passphraseClearFailed', 'Could not remove the saved passphrase', true);
    return;
  }

  const isAvailable = await svc.isPassphraseStorageAvailable();
  setCloudSyncValue('isPassphraseRemembered', false);
  if (!isAvailable) {
    toast('sync.passphraseStorageUnavailable', 'Secure passphrase storage is not available on this device', true);
    return;
  }
  // The passphrase is not kept in memory: ask for it again, and persist only after a successful unlock.
  if (typeof openModal === 'function') openModal('modal-cloud-sync-unlock');
  updateCloudDialog('unlock', { isRemembered: true });
}
window.toggleRememberPassphraseUI = toggleRememberPassphraseUI;

export async function refreshRememberPassphraseControl() {
  const svc = window.FirebaseSyncService;
  if (svc?.state?.engine !== 'firebase' || typeof svc.isPassphraseStorageAvailable !== 'function') {
    setCloudSyncValue('isRememberPassphraseVisible', false);
    return;
  }
  try {
    const available = Boolean(await svc.isPassphraseStorageAvailable());
    setCloudSyncValue('isRememberPassphraseVisible', available);
    if (available) setCloudSyncValue('isPassphraseRemembered', Boolean(await svc.hasSavedPassphrase()));
  } catch (e) {
    console.warn('Failed to refresh remember-passphrase control', e);
    setCloudSyncValue('isRememberPassphraseVisible', false);
  }
}
window.refreshRememberPassphraseControl = refreshRememberPassphraseControl;

export function openPassphraseRotateUI() {
  const svc = window.FirebaseSyncService;
  const isFirebase = svc?.state?.engine === 'firebase';
  if (!isFirebase) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.rotateRequiresCloudVault') : 'Changing the passphrase is only available when the encrypted Firebase Cloud Vault is active.', true);
    }
    return;
  }
  if (typeof openModal !== 'function') return;
  // The passphrase of a locked vault cannot be changed: unlock first instead of failing inside the rotate modal.
  openModal(svc?.state?.isUnlocked ? 'modal-cloud-sync-password-rotate' : 'modal-cloud-sync-unlock');
}
window.openPassphraseRotateUI = openPassphraseRotateUI;

let _isRotatingPassphrase = false;

export async function submitCloudSyncPasswordRotate({ currentPassphrase, newPassphrase, confirmedPassphrase } = {}) {
  const clean = (s) => (window.CryptoEngine?.cleanPassphrase ? window.CryptoEngine.cleanPassphrase(s) : (typeof s === 'string' ? s.trim() : ''));
  const oldPass = clean(currentPassphrase || '');
  const newPass = clean(newPassphrase || '');
  const confirmPass = clean(confirmedPassphrase || '');
  const showError = (error) => updateCloudDialog('rotate', { error });

  if (window.FirebaseSyncService?.state?.engine !== 'firebase') {
    showError(typeof t === 'function' ? t('sync.rotateRequiresCloudVault') : 'Changing the passphrase is only available when the encrypted Firebase Cloud Vault is active.');
    return;
  }
  if (!window.FirebaseSyncService?.state?.isUnlocked) {
    if (typeof closeModal === 'function') closeModal('modal-cloud-sync-password-rotate');
    if (typeof openModal === 'function') openModal('modal-cloud-sync-unlock');
    return;
  }

  if (!oldPass || !newPass) {
    showError(typeof t === 'function' ? t('sync.fillAllFields') : 'Please fill in all fields');
    return;
  }
  if (newPass.length < 10) {
    showError(typeof t === 'function' ? t('sync.passphraseTooShort') : 'New passphrase must be at least 10 characters');
    return;
  }
  if (newPass !== confirmPass) {
    showError(typeof t === 'function' ? t('sync.passwordsDoNotMatch') : 'New passphrases do not match');
    return;
  }

  if (_isRotatingPassphrase) return;
  _isRotatingPassphrase = true;
  updateCloudDialog('rotate', { isBusy: true, error: '' });
  try {
    await window.FirebaseSyncService.rotatePassphrase(oldPass, newPass);
    if (typeof closeModal === 'function') closeModal('modal-cloud-sync-password-rotate');
    updateCloudSyncUI();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.passwordRotatedToast') : 'Passphrase changed');
  } catch (err) {
    showError(err.message);
  } finally {
    _isRotatingPassphrase = false;
    updateCloudDialog('rotate', { isBusy: false });
  }
}
window.submitCloudSyncPasswordRotate = submitCloudSyncPasswordRotate;

export async function reconcileMigrationBackupUI() {
  setCloudSyncValue('reconcileProgress', typeof t === 'function' ? t('sync.reconcileRunning') : 'Reconciling...');
  try {
    const res = await window.StorageAPI.reconcileMigrationBackup({ force: true }, (progress) => {
      if (progress?.message) setCloudSyncValue('reconcileProgress', progress.message);
    });
    await reloadListsFromVault();
    updateCloudSyncUI();
    const restored = (res && (res.restoredNotesCount || res.restoredCount)) || 0;
    const merged = (res && (res.mergedNotesCount || res.mergedCount)) || 0;
    if (typeof showToast === 'function') {
      showToast(`${typeof t === 'function' ? t('sync.reconciledToast') : 'Backup reconciliation complete'}: ${restored} restored, ${merged} merged`);
    }
  } catch (e) {
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.reconcileFailed') : 'Reconciliation failed') + ': ' + (e.message || ''), true);
    }
  } finally {
    setCloudSyncValue('reconcileProgress', '');
  }
}
window.reconcileMigrationBackupUI = reconcileMigrationBackupUI;

export async function revertToFilesystemUI() {
  if (!hasWorkspaceFolder()) {
    showToast(t('sync.noWorkspaceFolder'), true);
    return;
  }
  if (!window.FirebaseSyncService?.state?.isUnlocked) {
    openModal('modal-cloud-sync-unlock');
    return;
  }
  const progressDialog = typeof (window.showMigrationProgressDialog || showMigrationProgressDialog) === 'function' ? (window.showMigrationProgressDialog || showMigrationProgressDialog)(
    typeof t === 'function' ? t('sync.revertProgressTitle') : 'Exporting to Local Folder',
    typeof t === 'function' ? t('sync.revertProgressStarting') : 'Preparing to decrypt and export notes to local folder…'
  ) : null;

  try {
    // The folder gets everything from the vault, so it must be complete, with the edits made while locked.
    await window.FirebaseSyncService.waitForDownload?.(15000);
    await StorageAPI.flushPendingSaves();
    await StorageAPI.sendLockedEdits();
    // The cloud may be kept as a backup. What it does not get is in the folder.
    if (window.FirebaseSyncService.hasPendingCloudWrites?.()) await _withStartupTimeout(window.FirebaseSyncService.flushQueue(), 10000).catch(() => {});
    if (window.FirebaseSyncService.isAwaitingDownload?.() || await StorageAPI.hasLockedEdits()) throw new Error(t('sync.networkTimeout'));
    const res = await changeWorkspaceStorage(() => window.StorageAPI.revertToFilesystem((prog) => {
      if (progressDialog && prog) {
        progressDialog.update(prog.message || '', prog.percent || 0);
      }
    }));

    if (progressDialog) {
      progressDialog.update(typeof t === 'function' ? t('sync.revertDone') : 'Local export verified and complete!', 100);
      await new Promise(r => setTimeout(r, 220));
      progressDialog.close();
    }

    if (typeof settings !== 'undefined' && settings) {
      settings.storageEngine = 'filesystem';
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    updateCloudSyncUI();

    // Show verification dialog with the option to delete remote Firebase data
    if (res?.isComplete) showRevertCleanupModalUI(res);
    else await showAlertDialog(t('sync.revertIncomplete'));
  } catch (e) {
    if (progressDialog) progressDialog.close();
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.exportFailed') : 'Export failed') + ': ' + (e.message || ''), true);
    }
  }
}
window.revertToFilesystemUI = revertToFilesystemUI;

export function showRevertCleanupModalUI(result = {}) {
  updateCloudDialog('revert', { notesCount: result?.notesCount || result?.writtenNotes || 0 });
  if (typeof openModal === 'function') {
    openModal('modal-revert-cleanup');
  }
}
window.showRevertCleanupModalUI = showRevertCleanupModalUI;

export async function confirmDeleteCloudDataUI() {
  updateCloudDialog('revert', { isDeleting: true });

  try {
    await window.FirebaseSyncService.deleteRemoteVault();
    if (typeof closeModal === 'function') closeModal('modal-revert-cleanup');
    updateCloudSyncUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.cloudDataDeletedToast') : 'Cloud data successfully deleted. Operating 100% locally.');
    }
  } catch (err) {
    console.error('Delete cloud data failed:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.deleteCloudFailed') : 'Failed to delete cloud data') + ': ' + (err.message || ''), true);
    }
  } finally {
    updateCloudDialog('revert', { isDeleting: false });
  }
}
window.confirmDeleteCloudDataUI = confirmDeleteCloudDataUI;

export function keepCloudBackupUI() {
  if (typeof closeModal === 'function') closeModal('modal-revert-cleanup');
  updateCloudSyncUI();
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.cloudDataKeptToast') : 'Cloud backup retained. Workspace running from local folder.');
  }
}
window.keepCloudBackupUI = keepCloudBackupUI;

export function saveCloudSyncPromptDismissal() {
  if (typeof settings !== 'undefined') {
    settings.disableCloudSyncPrompt = true;
    if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
  }
  if (typeof closeModal === 'function') closeModal('modal-cloud-sync-setup');
}
window.saveCloudSyncPromptDismissal = saveCloudSyncPromptDismissal;


export function installCloudAccountModule(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    isDemoOpen,
    hasWorkspaceFolder,
    changeWorkspaceStorage,
    changeStorageEngineUI,
    triggerSyncNowUI,
    rememberPassphraseAfterSetup,
    showMigrationProgressDialog,
    answerSyncConflict,
    selectConflictStrategyUI,
    showSyncConflictModalUI,
    applySyncConflictResolutionUI,
    cancelSyncConflictModalUI,
    reloadListsFromVault,
    scheduleVaultListsReload,
    unlockVaultWithDialog,
    answerPassphraseRequest,
    askForChangedPassphrase,
    showUnlockError,
    askNewVaultPassphrase,
    openAccountVault,
    askAboutDeletedCloudData,
    _answerDeletedCloudData,
    moveDeletedVaultToFolder,
    _copyVaultToNewFolder,
    keepDeletedVaultInBrowser,
    deleteVaultOfThisDevice,
    confirmMovingFolderToVault,
    moveOpenWorkspaceToVault,
    getFolderOfVault,
    finalizeCloudSyncSessionUI,
    submitCloudSyncSetup,
    continueInVault,
    submitCloudSyncGoogle,
    submitCloudSyncMagicLink,
    checkPendingEmailLinkAuth,
    handleLogOffUI,
    signOutAndLockVault,
    closeOtherWindowsUI,
    confirmStandardSignOutUI,
    confirmLosingUnsentChanges,
    _getFolderThatStays,
    confirmLogOffWithLocalWipeUI,
    openDeleteUserConfirmModalUI,
    confirmDeleteUserAndDataUI,
    signOutCloudAccountUI,
    linkCloudSyncGoogleUI,
    openLinkEmailModalUI,
    submitLinkEmailUI,
    sendMagicLinkForCurrentAccountUI,
    unlinkEmailAccountUI,
    unlinkAuthProviderUI,
    openPasswordResetModalUI,
    openPasswordResetFromSetupUI,
    submitPasswordResetUI,
    toggleCustomFirebaseSetupUI,
    updateCustomFirebaseStatusUI,
    resetCustomFirebaseConfigUI,
    submitCloudSyncUnlock,
    cancelCloudSyncUnlock,
    toggleRememberPassphraseUI,
    refreshRememberPassphraseControl,
    openPassphraseRotateUI,
    submitCloudSyncPasswordRotate,
    reconcileMigrationBackupUI,
    revertToFilesystemUI,
    showRevertCleanupModalUI,
    confirmDeleteCloudDataUI,
    keepCloudBackupUI,
    saveCloudSyncPromptDismissal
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
