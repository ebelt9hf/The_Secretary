/**
 * Cloud account auth, vault unlock, passphrase rotation, logoff, and account deletion.
 * Replaces legacy `js/app-cloud-account.js`.
 */
import { forEachNoteSession } from '../services/noteSessions';
import { isAnyNoteOpen } from '../services/noteWindows';
import { openMigrationProgress } from "../store/migrationProgressStore";
import {
  focusCloudDialogElement,
  type CloudSetupDialogState,
  type SyncConflictInfo as StoreSyncConflictInfo,
  type SyncConflictStrategy,
} from "../store/cloudSyncDialogsStore";
import { closeAppModal, hasRegisteredModalElement, isRegisteredModalActive, openAppModal } from "../store/modalStore";
import { getCloudDialog, setCloudSyncValue, updateCloudDialog } from "./cloudSetup";
import { navigationRepository } from "../store/navigationStore";
import { cloudSyncRepository } from "../store/ui/cloudSyncRepository";
import { startScreenRepository } from "../store/ui/startScreenRepository";

interface CloudFolderHandle {
  name: string;
  path?: string;
  isVirtual?: boolean;
  isDemo?: boolean;
  getDirectoryHandle?: (name: string, options?: { create?: boolean }) => Promise<unknown>;
}

interface CloudSettings {
  storageEngine?: string;
  disableCloudSyncPrompt?: boolean;
  vaultMeta?: unknown;
  vaultOwner?: unknown;
  vaultId?: unknown;
  [key: string]: unknown;
}

interface MigrationProgressDialogHandle {
  update: (message: string, percent?: number) => void;
  close: () => void;
}

interface MigrationProgressStep {
  message: string;
  percent?: number;
}

interface SyncConflictAnswer {
  cancelled: boolean;
  strategy?: string;
  skipDuplicates?: boolean;
}

interface SyncConflictResolutionInput {
  strategy?: string;
  priority?: string;
  skipDuplicates?: boolean;
}

interface SyncConflictInfo {
  hasConflict?: boolean;
  [key: string]: unknown;
}

interface PassphraseRequest {
  vaultMeta: unknown;
  resolve: (pass: string | null) => void;
}

type DeletedCloudDataResult = "folder" | "browser" | "deleted" | "upload" | null;

interface FirebaseVaultState {
  isUnlocked?: boolean;
  vaultMeta?: unknown;
  isPassphraseChanged?: boolean;
  engine?: string;
}

interface CloudAuthUser {
  email?: string | null;
  [key: string]: unknown;
}

interface CloudFirebaseSyncService {
  state: FirebaseVaultState;
  _isDeletionNoticed?: boolean;
  isCloudVaultDeleted?: () => Promise<boolean>;
  flushQueue: () => Promise<void>;
  savePassphraseLocally: (pass: string) => Promise<boolean>;
  clearSavedPassphrase: () => Promise<boolean>;
  isPassphraseStorageAvailable: () => Promise<boolean>;
  hasSavedPassphrase: () => Promise<boolean>;
  generateDefaultPassphrase: () => string;
  readAccountVaultMeta?: () => Promise<unknown>;
  loadPersistedVaultMeta: () => Promise<unknown>;
  unlockVault: (pass: string, cloudMeta?: unknown) => Promise<boolean>;
  setupVault: (pass: string) => Promise<void>;
  lockVault: () => void;
  publishVaultMeta: () => Promise<void>;
  countLocalData: () => Promise<Record<string, unknown>>;
  restoreCloudVault: () => Promise<void>;
  forgetDeletedVault: () => Promise<void>;
  waitForDownload?: (timeoutMs?: number) => Promise<void>;
  keepDeletedVaultLocally: () => Promise<void>;
  exportToFilesystem: (options?: { keepLocalVault?: boolean }) => Promise<unknown>;
  deleteLocalVault: () => Promise<void>;
  signOut: () => Promise<void>;
  parseFirebaseConfigString?: (raw: string) => { apiKey?: string; [key: string]: unknown } | null;
  setCustomFirebaseConfig: (cfg: Record<string, unknown>) => void;
  getCustomFirebaseConfig?: () => Record<string, unknown> | null;
  clearCustomFirebaseConfig?: () => void;
  requiresInviteCode?: () => boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signInWithVaultCode: (code: string, passphrase: string) => Promise<unknown>;
  signUpWithVaultCode: (code: string, passphrase: string) => Promise<unknown>;
  needsVaultLogin?: () => boolean;
  addVaultLogin: (passphrase: string) => Promise<string>;
  getActivePassphrase: () => Promise<string | null>;
  isEtienneFirebase?: () => boolean;
  getInviteCode?: () => string | null;
  setInviteCode?: (code: string) => boolean;
  checkInviteCode: (code: string) => Promise<'free' | 'used' | 'invalid'>;
  needsInviteToCreate?: () => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  sendSignInLink: (email: string) => Promise<void>;
  isSignInWithEmailLink?: (href: string) => boolean;
  signInWithEmailLink: (email: string, href: string) => Promise<void>;
  hasPendingCloudWrites?: () => boolean;
  deleteUserAccountAndCloudVault: () => Promise<boolean>;
  linkGoogle: () => Promise<void>;
  getAuthUser: () => CloudAuthUser | null;
  linkEmail: (email: string, password: string) => Promise<void>;
  unlinkEmail: () => Promise<void>;
  unlinkProvider: (providerId: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  rotatePassphrase: (oldPass: string, newPass: string, options?: { isNewKey?: boolean }) => Promise<void>;
  isAwaitingDownload?: () => boolean;
  deleteRemoteVault: () => Promise<void>;
}

interface CloudRevertResult {
  isComplete?: boolean;
  notesCount?: number;
  writtenNotes?: number;
}

interface CloudReconcileResult {
  restoredNotesCount?: number;
  restoredCount?: number;
  mergedNotesCount?: number;
  mergedCount?: number;
}

interface CloudStorageAPI {
  pauseListSaves: () => Promise<() => void>;
  writeSettings: (settingsObj: CloudSettings) => Promise<void>;
  setStorageEngine: (engine: string) => void;
  getStorageEngine: () => string;
  startLoad: () => unknown;
  flushPendingSaves: () => Promise<void>;
  sendLockedEdits: () => Promise<boolean | void>;
  isLoadOutdated: (load: unknown) => boolean;
  revertToFilesystem: (
    onProgress?: (step: MigrationProgressStep) => void,
    options?: { isCloudDeleted?: boolean }
  ) => Promise<CloudRevertResult>;
  clearNoteCache: () => void;
  closeWorkspace: () => void;
  wipeAllLocalData: (options?: { clearEntireLocalStorage?: boolean; keepOtherAccounts?: boolean }) => Promise<void>;
  closeOtherWindows: () => Promise<void>;
  hasFolderData: () => Promise<boolean>;
  detectSyncConflict?: () => Promise<SyncConflictInfo | null>;
  reconcileLocalAndCloudVault: (
    pass: string,
    strategy: string,
    options?: Record<string, unknown>,
    onProgress?: (step: MigrationProgressStep) => void
  ) => Promise<{ skippedDuplicates?: number }>;
  migrateToFirebase: (
    pass: string,
    options?: Record<string, unknown>,
    onProgress?: (step: MigrationProgressStep) => void
  ) => Promise<void>;
  hasUnsentEdits?: () => Promise<boolean>;
  reconcileMigrationBackup: (
    options?: { force?: boolean },
    onProgress?: (step: MigrationProgressStep) => void
  ) => Promise<CloudReconcileResult>;
  hasLockedEdits: () => Promise<boolean>;
}

interface CloudAppBridge {
  fs?: {
    setWorkspacePath?: (path: string | null, options?: { isTemporary?: boolean; isReopened?: boolean }) => Promise<boolean>;
    hasNativeFS?: () => boolean;
    getWorkspacePath?: () => Promise<CloudFolderHandle | string | null>;
    readFile: (path: string) => Promise<string>;
  };
  notifications?: {
    showNotification?: (title: string, options?: { body?: string }) => void;
  };
}

interface CloudCryptoEngine {
  cleanPassphrase: (pass: string) => string;
}

interface CloudChoiceOption {
  value: string;
  label: string;
  description?: string;
  isDanger?: boolean;
}

interface CloudAccountWindow {
  FirebaseSyncService: CloudFirebaseSyncService;
  StorageAPI: CloudStorageAPI;
  AppBridge?: CloudAppBridge;
  CryptoEngine?: CloudCryptoEngine;
  AIChatController?: { loadChatHistoryFromFolder?: () => Promise<void> };
  mountFolder?: (folder: CloudFolderHandle | { name: string } | null) => Promise<void>;
  showSecretaryFolderPicker?: () => Promise<CloudFolderHandle>;
  showMigrationProgressDialog?: (title: string, initialMsg: string) => MigrationProgressDialogHandle;
  showSyncConflictModalUI?: (conflictInfo: SyncConflictInfo) => Promise<SyncConflictAnswer>;
  showConfirmDialog?: (
    message: string,
    options?: { confirmLabel?: string; cancelLabel?: string; isDanger?: boolean }
  ) => Promise<boolean>;
  rememberPassphraseAfterSetup?: (pass: string) => Promise<boolean>;
  setCloudSyncStep?: (stepName: string, options?: Record<string, unknown>) => void;
  changeStorageEngineUI?: typeof changeStorageEngineUI;
  triggerSyncNowUI?: typeof triggerSyncNowUI;
  selectConflictStrategyUI?: typeof selectConflictStrategyUI;
  applySyncConflictResolutionUI?: typeof applySyncConflictResolutionUI;
  cancelSyncConflictModalUI?: typeof cancelSyncConflictModalUI;
  scheduleVaultListsReload?: typeof scheduleVaultListsReload;
  askForChangedPassphrase?: typeof askForChangedPassphrase;
  askAboutDeletedCloudData?: typeof askAboutDeletedCloudData;
  noticeDeletedCloudData?: (message: string) => void;
  offerVaultLogin?: (options?: { isLoggingOff?: boolean }) => Promise<boolean>;
  setUpVaultLoginUI?: () => Promise<boolean>;
  noticeLoginNotChanged?: () => void;
  noticeLoginRefused?: () => void;
  noticeKeyReplaced?: () => void;
  noticeOlderCloudVersion?: () => void;
  finalizeCloudSyncSessionUI?: typeof finalizeCloudSyncSessionUI;
  submitCloudSyncSetup?: typeof submitCloudSyncSetup;
  submitCloudSyncGoogle?: typeof submitCloudSyncGoogle;
  submitCloudSyncMagicLink?: typeof submitCloudSyncMagicLink;
  checkPendingEmailLinkAuth?: typeof checkPendingEmailLinkAuth;
  handleLogOffUI?: typeof handleLogOffUI;
  confirmStandardSignOutUI?: typeof confirmStandardSignOutUI;
  confirmLogOffWithLocalWipeUI?: typeof confirmLogOffWithLocalWipeUI;
  openDeleteUserConfirmModalUI?: typeof openDeleteUserConfirmModalUI;
  confirmDeleteUserAndDataUI?: typeof confirmDeleteUserAndDataUI;
  signOutCloudAccountUI?: typeof signOutCloudAccountUI;
  linkCloudSyncGoogleUI?: typeof linkCloudSyncGoogleUI;
  openLinkEmailModalUI?: typeof openLinkEmailModalUI;
  submitLinkEmailUI?: typeof submitLinkEmailUI;
  sendMagicLinkForCurrentAccountUI?: typeof sendMagicLinkForCurrentAccountUI;
  unlinkEmailAccountUI?: typeof unlinkEmailAccountUI;
  unlinkAuthProviderUI?: typeof unlinkAuthProviderUI;
  openPasswordResetModalUI?: typeof openPasswordResetModalUI;
  openPasswordResetFromSetupUI?: typeof openPasswordResetFromSetupUI;
  submitPasswordResetUI?: typeof submitPasswordResetUI;
  toggleCustomFirebaseSetupUI?: typeof toggleCustomFirebaseSetupUI;
  updateCustomFirebaseStatusUI?: typeof updateCustomFirebaseStatusUI;
  resetCustomFirebaseConfigUI?: typeof resetCustomFirebaseConfigUI;
  submitCloudSyncUnlock?: typeof submitCloudSyncUnlock;
  cancelCloudSyncUnlock?: typeof cancelCloudSyncUnlock;
  toggleRememberPassphraseUI?: typeof toggleRememberPassphraseUI;
  refreshRememberPassphraseControl?: typeof refreshRememberPassphraseControl;
  openPassphraseRotateUI?: typeof openPassphraseRotateUI;
  submitCloudSyncPasswordRotate?: typeof submitCloudSyncPasswordRotate;
  reconcileMigrationBackupUI?: typeof reconcileMigrationBackupUI;
  revertToFilesystemUI?: typeof revertToFilesystemUI;
  showRevertCleanupModalUI?: typeof showRevertCleanupModalUI;
  confirmDeleteCloudDataUI?: typeof confirmDeleteCloudDataUI;
  keepCloudBackupUI?: typeof keepCloudBackupUI;
  saveCloudSyncPromptDismissal?: typeof saveCloudSyncPromptDismissal;
}

declare let rootHandle: CloudFolderHandle | null;
declare let settings: CloudSettings;
declare let activeTab: string;
declare let _isMountingFolder: boolean;
declare let _isFocusedMode: boolean;
declare const currentNote: unknown;

declare const StorageAPI: CloudStorageAPI;
declare const CryptoEngine: CloudCryptoEngine;
declare const VaultIDBStorage: { getAccount: () => { userId?: string } | null };

declare function mountFolder(folder: CloudFolderHandle | { name: string } | null): Promise<void>;
declare function showToast(message: string, isError?: boolean): void;
declare function toast(message: string, isError?: boolean): void;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function setCloudSyncStep(stepName: string, options?: Record<string, unknown>): void;
declare function updateCloudSyncUI(statusObj?: unknown): void;
declare function loadManifest(): Promise<void>;
declare function loadTodosManifest(): Promise<void>;
declare function loadPlanner(): Promise<void>;
declare function loadColleaguesDb(): Promise<void>;
declare function clearTopicMemoryCaches(): void;
declare function preloadAllWorkstreamMemories(): Promise<void>;
declare function loadSettingsFromFolder(): Promise<void>;
declare function rebuildCollaborativeAggregates(): void;
declare function renderBoard(): void;
declare function renderFilterChips(): void;
declare function renderPlanner(): void;
declare function renderTeamPanel(): void;
declare function renderRetroPanel(): void;
declare function hydrateMetadataFromManifestIncremental(options?: { chunkSize?: number; maxAgeDays?: number }): Promise<void>;
declare function showPromptDialog(
  message: string,
  defaultValue?: string,
  options?: { okLabel?: string }
): Promise<string | null>;
declare function showChoiceDialog(
  message: string,
  choices: CloudChoiceOption[],
  options?: { title?: string; cancelLabel?: string }
): Promise<string | null>;
declare function showAlertDialog(message: string, options?: { title?: string }): Promise<void>;
declare function showConfirmDialog(
  message: string,
  options?: { confirmLabel?: string; cancelLabel?: string; isDanger?: boolean }
): Promise<boolean>;
declare function isLocalFolderOptionAvailable(): boolean;
declare function showSecretaryFolderPicker(): Promise<CloudFolderHandle>;
declare function closeNoteOverlay(options?: { forceCloseAll?: boolean; skipSave?: boolean }): Promise<void>;
declare function fileExists(path: string): Promise<boolean>;
declare function saveHandleIDB(handle: CloudFolderHandle): Promise<void>;
declare function formatLocalDateValue(date: Date): string;
declare function saveFolderSettingsDebounced(): void;
declare function showCloudSyncDiagnosticError(type: string, detail?: string): void;
declare function clearCloudSyncDiagnosticError(): void;
declare function _withStartupTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T>;
declare function showLandingStep(step: string): void;
declare function getCloudBackend(): unknown;

function cloudWin(): CloudAccountWindow {
  return window as unknown as CloudAccountWindow;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err ?? "");
}

function getErrorName(err: unknown): string {
  if (err instanceof Error) return err.name;
  if (typeof err === "object" && err !== null && "name" in err) {
    return String((err as { name?: unknown }).name ?? "");
  }
  return "";
}

function getErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    return String((err as { code?: unknown }).code ?? "");
  }
  return "";
}

// Cloud account and vault: changing storage, unlocking, signing in and out, passphrase, and deletion.

export function isDemoOpen(): boolean {
  return Boolean(rootHandle?.isVirtual || rootHandle?.isDemo);
}

/** False in the demo and in a workspace that exists only in the cloud vault. */
export function hasWorkspaceFolder(): boolean {
  return Boolean(rootHandle?.path || rootHandle?.getDirectoryHandle) && !isDemoOpen();
}

/**
 * Runs an action that changes where the open workspace is stored, then opens the workspace again,
 * so that nothing from the previous place stays in memory. If the action fails, all stays as it was.
 */
export async function changeWorkspaceStorage<T>(action: () => Promise<T>): Promise<T> {
  const resumeListSaves = await StorageAPI.pauseListSaves();
  let result: T;
  try {
    result = await action();
    await StorageAPI.writeSettings(settings); // opening the folder reads them
  } catch (e: unknown) {
    resumeListSaves();
    throw e;
  }
  await (cloudWin().mountFolder || mountFolder)(rootHandle);
  return result;
}

export async function changeStorageEngineUI(engine: string): Promise<void> {
  const isToFirebase = engine === 'firebase';
  if (isToFirebase && !cloudWin().FirebaseSyncService?.state?.isUnlocked) {
    openAppModal('modal-cloud-sync-setup');
    setCloudSyncStep('intent');
    return;
  }
  if (!isToFirebase && rootHandle && !hasWorkspaceFolder()) {
    if (!isDemoOpen()) showToast(t('sync.noWorkspaceFolder'), true);
    updateCloudSyncUI();
    return;
  }
  const switchEngine = async (): Promise<void> => {
    settings.storageEngine = isToFirebase ? 'firebase' : 'filesystem';
    StorageAPI.setStorageEngine(settings.storageEngine);
  };
  try {
    if (hasWorkspaceFolder()) await changeWorkspaceStorage(switchEngine);
    else await switchEngine();
    showToast(t(isToFirebase ? 'sync.switchedToFirebase' : 'sync.switchedToFs'));
  } catch (e: unknown) {
    console.error('Changing the storage failed:', e);
    showToast(t('common.saveFailed', { message: getErrorMessage(e) }), true);
  }
  updateCloudSyncUI();
}
cloudWin().changeStorageEngineUI = changeStorageEngineUI;

export async function triggerSyncNowUI(): Promise<void> {
  if (cloudWin().FirebaseSyncService) {
    if (await cloudWin().FirebaseSyncService.isCloudVaultDeleted?.().catch(() => false)) {
      await askAboutDeletedCloudData();
      return;
    }
    await cloudWin().FirebaseSyncService.flushQueue();
    updateCloudSyncUI();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.syncedToast') : 'Synced with cloud');
  }
}
cloudWin().triggerSyncNowUI = triggerSyncNowUI;

export async function rememberPassphraseAfterSetup(pass: string): Promise<boolean> {
  const svc = cloudWin().FirebaseSyncService;
  if (!svc || typeof svc.savePassphraseLocally !== 'function') return false;
  const saved = await svc.savePassphraseLocally(pass);
  if (!saved && typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.passphraseStorageUnavailable') : 'Secure passphrase storage is not available on this device', true);
  }
  return saved;
}

export function showMigrationProgressDialog(title: string, initialMsg: string): MigrationProgressDialogHandle {
  if (typeof openMigrationProgress === 'function') {
    return openMigrationProgress(title, initialMsg);
  }
  return {
    update() {},
    close() {}
  };
}
cloudWin().showMigrationProgressDialog = showMigrationProgressDialog;

let _syncConflictResolver: ((answer: SyncConflictAnswer) => void) | null = null;

export function answerSyncConflict(answer: SyncConflictAnswer): void {
  const resolve = _syncConflictResolver;
  _syncConflictResolver = null;
  resolve?.(answer);
}

export function selectConflictStrategyUI(strategy: SyncConflictStrategy): void {
  updateCloudDialog('conflict', { strategy });
}
cloudWin().selectConflictStrategyUI = selectConflictStrategyUI;

export function showSyncConflictModalUI(conflictInfo: SyncConflictInfo): Promise<SyncConflictAnswer> {
  return new Promise((resolve) => {
    _syncConflictResolver = resolve;
    updateCloudDialog('conflict', {
      info: conflictInfo as unknown as StoreSyncConflictInfo,
      strategy: 'merge',
      isSkippingDuplicates: false,
    });
    openAppModal('modal-sync-conflict-resolution');
  });
}
cloudWin().showSyncConflictModalUI = showSyncConflictModalUI;

export function applySyncConflictResolutionUI({ strategy = 'merge', priority = 'local', skipDuplicates = false }: SyncConflictResolutionInput = {}): void {
  const chosenStrategy = strategy === 'merge'
    ? (priority === 'remote' ? 'merge_remote_priority' : 'merge_local_priority')
    : strategy;
  answerSyncConflict({ cancelled: false, strategy: chosenStrategy, skipDuplicates: skipDuplicates && strategy === 'merge' });
  closeAppModal('modal-sync-conflict-resolution');
}
cloudWin().applySyncConflictResolutionUI = applySyncConflictResolutionUI;

export function cancelSyncConflictModalUI(): void {
  closeAppModal('modal-sync-conflict-resolution');
  answerSyncConflict({ cancelled: true });
}
cloudWin().cancelSyncConflictModalUI = cancelSyncConflictModalUI;

/**
 * Loads the open workspace's lists again from the vault, after it was unlocked, linked or changed
 * on another device. Edits made while it was locked are sent first.
 */
export async function reloadListsFromVault(): Promise<void> {
  if (typeof rootHandle === 'undefined' || !rootHandle) return;
  if (StorageAPI.getStorageEngine() !== 'firebase' || !cloudWin().FirebaseSyncService?.state?.isUnlocked) return;
  const load = StorageAPI.startLoad();
  const loadLists = async (): Promise<void> => {
    await loadManifest();
    await loadTodosManifest();
    await loadPlanner();
    await loadColleaguesDb();
    await cloudWin().AIChatController?.loadChatHistoryFromFolder?.();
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
  if (typeof renderBoard === 'function') renderBoard(); // also draws the planner, if that is open
  if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') renderTeamPanel();
  if (activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
  hydrateMetadataFromManifestIncremental({ chunkSize: 100, maxAgeDays: 28 }).catch((e: unknown) => console.warn('Note indexing failed', e));
}

let _vaultListsReloadTimer: ReturnType<typeof setTimeout> | undefined = undefined;
export function scheduleVaultListsReload(): void {
  clearTimeout(_vaultListsReloadTimer);
  _vaultListsReloadTimer = setTimeout(() => {
    if (_isMountingFolder) scheduleVaultListsReload();
    else reloadListsFromVault().catch((e: unknown) => console.warn('Reloading the lists from the vault failed', e));
  }, 300);
}
cloudWin().scheduleVaultListsReload = scheduleVaultListsReload;

const LOGIN_ERRORS: Record<string, string> = {
  'login-rejected': 'loginRejected',
  'code-used': 'codeUsed',
  'vault-exists': 'vaultExists',
  'vault-unreadable': 'network',
  'vault-not-saved': 'network',
  'auth/network-request-failed': 'network',
  'auth/email-already-in-use': 'emailUsed',
  'auth/too-many-requests': 'tooManyAttempts',
  'auth/popup-blocked': 'popupBlocked',
  'auth/expired-action-code': 'linkExpired',
  'auth/invalid-action-code': 'linkExpired',
  'auth/invalid-credential': 'auth',
  'auth/wrong-password': 'auth',
  'auth/user-not-found': 'auth',
  'auth/invalid-email': 'auth',
};

/** In the setup dialog, or as a toast if it is closed. Nothing if the user closed Google's window. */
function showLoginError(err: unknown): void {
  const code = getErrorCode(err) || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
  const msg = getErrorMessage(err) || code || String(err || '');
  const type = LOGIN_ERRORS[code] || (/network|permission-denied|offline|database/.test(msg) ? 'network' : 'other');
  showCloudSyncDiagnosticError(type, msg);
  if (!isRegisteredModalActive('modal-cloud-sync-setup')) {
    showToast?.((typeof t === 'function' ? t('sync.setupFailed') : 'Setup failed') + ': ' + msg, true);
  }
}

let _isSubmittingCloudSync = false;

// Set while signing in waits for the unlock dialog: { vaultMeta, resolve }
let _passphraseRequest: PassphraseRequest | null = null;

/** Unlocks the vault with the unlock dialog. Resolves to the passphrase, or to null if the user cancels. */
export function unlockVaultWithDialog(vaultMeta: unknown, isWrongPassphrase: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    _passphraseRequest = { vaultMeta, resolve };
    openAppModal('modal-cloud-sync-unlock');
    updateCloudDialog('unlock', { error: isWrongPassphrase ? t('sync.incorrectPassphrase') : '' });
  });
}

export function answerPassphraseRequest(pass: string | null): boolean {
  const request = _passphraseRequest;
  _passphraseRequest = null;
  request?.resolve(pass);
  return Boolean(request);
}

/** The vault was locked, because another device changed its passphrase. */
export function askForChangedPassphrase(): void {
  if (isRegisteredModalActive('modal-cloud-sync-password-rotate')) closeAppModal('modal-cloud-sync-password-rotate');
  openAppModal('modal-cloud-sync-unlock');
  showUnlockError();
  updateCloudSyncUI();
}
cloudWin().askForChangedPassphrase = askForChangedPassphrase;

export function showUnlockError(): void {
  const { isPassphraseChanged } = cloudWin().FirebaseSyncService.state;
  updateCloudDialog('unlock', { error: t(isPassphraseChanged ? 'sync.passphraseChangedElsewhere' : 'sync.incorrectPassphrase') });
}

/** Shows a generated passphrase before it is used, so that the user can keep or change it. Null if cancelled. */
export async function askNewVaultPassphrase(typedPass = ''): Promise<string | null> {
  let pass: string | null = typedPass || cloudWin().FirebaseSyncService.generateDefaultPassphrase();
  do {
    pass = await showPromptDialog(t('sync.newPassphrasePrompt'), pass, { okLabel: t('common.ok') });
    if (pass === null) return null;
    pass = CryptoEngine.cleanPassphrase(pass);
    if (pass.length < 10) showToast(t('sync.passphraseTooShort'), true);
  } while (pass.length < 10);
  return pass;
}

/** For accounts without a vault, which need an invite code to create one. Resolves to false if the user cancels. */
async function askInviteCodeIfNeeded(onQuestion: (() => void) | null): Promise<boolean> {
  const sync = cloudWin().FirebaseSyncService;
  if (!(await sync.needsInviteToCreate?.())) return true;
  onQuestion?.();
  let code: string | null = '';
  let message = t('sync.noVaultYet');
  for (;;) {
    code = await showPromptDialog(message, code, { okLabel: t('sync.verifyInviteBtn') });
    if (code === null) return false;
    const result = await sync.checkInviteCode(code);
    if (result === 'free') {
      sync.setInviteCode?.(code);
      return true;
    }
    message = t(result === 'used' ? 'sync.inviteCodeUsed' : 'sync.invalidInviteCode');
  }
}

/**
 * After signing in: unlocks the account's vault, or creates one only if the account has none. With
 * `canAsk`, a missing or wrong passphrase is asked for. Resolves to the passphrase used, or to null
 * if the user cancelled. If the vault was deleted from the cloud, the user decides about this device's
 * copy: only if they want it in the cloud again, the vault stays open. `onQuestion` is called before a question.
 * A new vault's passphrase is shown before it is used, unless the user has already seen it (`isPassphraseShown`).
 */
export async function openAccountVault(
  pass: string,
  { canAsk = false, isPassphraseShown = false, onQuestion = null }: { canAsk?: boolean; isPassphraseShown?: boolean; onQuestion?: (() => void) | null } = {}
): Promise<string | null> {
  const sync = cloudWin().FirebaseSyncService;
  const cloudMeta = await sync.readAccountVaultMeta?.();
  const isDeleted = cloudMeta === null && Boolean(await sync.isCloudVaultDeleted?.());
  let activePass: string | null = pass;
  if (cloudMeta === null && !isDeleted && !(await askInviteCodeIfNeeded(onQuestion))) return null;
  const isUnusable = activePass.length < 10;
  const isNewVault = isUnusable ? !cloudMeta : cloudMeta === null && !isDeleted && !isPassphraseShown;
  if (canAsk && isNewVault && !(await sync.loadPersistedVaultMeta?.())) {
    onQuestion?.();
    activePass = await askNewVaultPassphrase(isUnusable ? '' : activePass);
    if (!activePass) return null;
  }
  let isUnlocked = false;
  try {
    isUnlocked = Boolean(activePass) && await sync.unlockVault(activePass, cloudMeta);
  } catch (e: unknown) {
    if (getErrorMessage(e) !== 'No vault metadata found') throw e;
    await sync.setupVault(activePass);
    return activePass;
  }
  if (!isUnlocked) {
    if (!canAsk) throw new Error(t('sync.incorrectPassphrase'));
    onQuestion?.();
    activePass = await unlockVaultWithDialog(cloudMeta, Boolean(activePass));
    if (!activePass) return null;
  }
  if (isDeleted) {
    onQuestion?.();
    const answer = await askAboutDeletedCloudData();
    if (answer === 'upload') return activePass;
    if (!answer && StorageAPI.getStorageEngine() !== 'firebase') sync.lockVault(); // asks again after the next sign-in
    return null;
  }
  if (cloudMeta === null) await sync.publishVaultMeta();
  return activePass;
}

// ── Vaults that only the device that created them can open ──
let _isLoginOffered = false;

/**
 * Such a vault gets a login, if the user wants. Offered once per start, and always before logging off, which
 * would make the vault unreachable. Resolves to false if the user does not want to go on logging off.
 */
export async function offerVaultLogin({ isLoggingOff = false }: { isLoggingOff?: boolean } = {}): Promise<boolean> {
  if (!cloudWin().FirebaseSyncService?.needsVaultLogin?.()) return true;
  if (!isLoggingOff && (_isLoginOffered || !isMainWindow())) return true;
  _isLoginOffered = true;
  const choice = await showChoiceDialog(t('sync.addLoginText'), [
    { value: 'add', label: t('sync.addLoginBtn') },
    ...(isLoggingOff ? [{ value: 'logOff', label: t('sync.logOffWithoutLogin'), isDanger: true }] : []),
  ], { title: t('sync.addLoginTitle'), cancelLabel: t(isLoggingOff ? 'editor.cancel' : 'sync.deletedLater') });
  if (choice === 'add') return await setUpVaultLoginUI();
  return choice === 'logOff';
}
cloudWin().offerVaultLogin = offerVaultLogin;

/** Resolves to whether the vault now has a login. */
export async function setUpVaultLoginUI(): Promise<boolean> {
  const sync = cloudWin().FirebaseSyncService;
  try {
    const pass = (await sync.getActivePassphrase()) || (await unlockVaultWithDialog(sync.state.vaultMeta, false));
    if (!pass) return false;
    const code = await sync.addVaultLogin(pass);
    updateCloudSyncUI();
    await showAlertDialog(t('sync.loginAdded', { code }), { title: t('sync.addLoginTitle') });
    return true;
  } catch (e: unknown) {
    console.error('Setting up the login failed:', e);
    await showAlertDialog(`${t('sync.setupFailed')}: ${getErrorMessage(e)}`);
    return false;
  }
}
cloudWin().setUpVaultLoginUI = setUpVaultLoginUI;

cloudWin().noticeLoginNotChanged = (): void => showToast(t('sync.loginNotChanged'), true);
cloudWin().noticeLoginRefused = (): void => { if (isMainWindow()) showToast(t('sync.loginRefused'), true); };

const isMainWindow = (): boolean => !_isFocusedMode && !document.body.matches('.secretary-window-standalone, .chat-window-mode');

// ── Cloud data deleted on another device ──
let _deletedCloudDataQuestion: Promise<DeletedCloudDataResult> | null = null;

/**
 * The vault must be unlocked. Asks what to do with this device's copy and does it. Resolves to 'folder',
 * 'browser', 'deleted' or 'upload', or to null if nothing has changed.
 */
export function askAboutDeletedCloudData(): Promise<DeletedCloudDataResult> {
  _deletedCloudDataQuestion ??= _answerDeletedCloudData().finally(() => { _deletedCloudDataQuestion = null; });
  return _deletedCloudDataQuestion;
}
cloudWin().askAboutDeletedCloudData = askAboutDeletedCloudData;

/** While the app is used. Only the main window asks. */
cloudWin().noticeDeletedCloudData = (message: string): void => {
  if (isMainWindow()) askAboutDeletedCloudData();
  else showToast(message, true);
};

export async function _answerDeletedCloudData(): Promise<DeletedCloudDataResult> {
  const sync = cloudWin().FirebaseSyncService;
  sync._isDeletionNoticed = true;
  closeAppModal('modal-cloud-sync-setup');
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
  } catch (e: unknown) {
    if (getErrorName(e) !== 'AbortError') {
      console.error('Deciding about the deleted cloud data failed:', e);
      await showAlertDialog(getErrorMessage(e));
    }
  } finally {
    updateCloudSyncUI();
  }
  return null;
}

/** Copies the vault into its folder, or into one that the user picks, and stops using the cloud. */
export async function moveDeletedVaultToFolder(): Promise<'folder' | null> {
  const sync = cloudWin().FirebaseSyncService;
  // The folder of another workspace must not get the vault's data
  const isVaultFolder = StorageAPI.getStorageEngine() === 'firebase' && hasWorkspaceFolder();
  const previous = rootHandle;
  const picked = isVaultFolder ? null : await (cloudWin().showSecretaryFolderPicker || showSecretaryFolderPicker)();
  if (!(await closeOtherWindowsUI())) return null;
  const progress = (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(t('sync.revertProgressTitle'), t('sync.revertProgressStarting'));
  const copyVault = async (): Promise<CloudRevertResult> => {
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
    await sync.waitForDownload?.(15000);
    await StorageAPI.flushPendingSaves();
    if (isVaultFolder) await changeWorkspaceStorage(copyVault);
    else if (picked) await _copyVaultToNewFolder(picked, previous, copyVault);
  } finally {
    progress.close();
  }
  showToast(t('sync.deletedKeptInFolder', { folder: rootHandle?.name ?? '' }));
  return 'folder';
}

/** If it fails, the previous workspace is opened again. */
export async function _copyVaultToNewFolder(
  folder: CloudFolderHandle,
  previous: CloudFolderHandle | null,
  copyVault: () => Promise<unknown>
): Promise<void> {
  const nativeFS = cloudWin().AppBridge?.fs;
  const engine = StorageAPI.getStorageEngine();
  if (previous) {
    // Nothing of the open workspace may get into the new folder
    if (isAnyNoteOpen()) await forEachNoteSession(() => (currentNote ? closeNoteOverlay({ forceCloseAll: true, skipSave: true }) : null));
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
  } catch (e: unknown) {
    rootHandle = null;
    StorageAPI.setStorageEngine(engine);
    if (previous) await (cloudWin().mountFolder || mountFolder)(previous);
    else await nativeFS?.setWorkspacePath?.(null, { isTemporary: false, isReopened: false });
    throw e;
  }
  await (cloudWin().mountFolder || mountFolder)(folder);
  await saveHandleIDB(folder);
}

/** For browsers that cannot write to folders. */
export async function keepDeletedVaultInBrowser(): Promise<'browser'> {
  const sync = cloudWin().FirebaseSyncService;
  await sync.keepDeletedVaultLocally();
  const wantsCopy = await (cloudWin().showConfirmDialog || showConfirmDialog)(t('sync.deletedKeptInBrowser'), {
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

export async function deleteVaultOfThisDevice(): Promise<'deleted' | null> {
  const isConfirmed = await (cloudWin().showConfirmDialog || showConfirmDialog)(t('sync.deletedDeleteConfirm'), {
    confirmLabel: t('sync.deletedDelete'),
    cancelLabel: t('editor.cancel'),
    isDanger: true
  });
  if (!isConfirmed || !(await closeOtherWindowsUI())) return null;
  const sync = cloudWin().FirebaseSyncService;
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
export async function confirmMovingFolderToVault(): Promise<boolean> {
  if (!hasWorkspaceFolder() || StorageAPI.getStorageEngine() === 'firebase') return true;
  await StorageAPI.flushPendingSaves();
  if (!(await StorageAPI.hasFolderData())) return true;
  return await (cloudWin().showConfirmDialog || showConfirmDialog)(t('sync.moveFolderPrompt'), {
    confirmLabel: t('sync.moveFolderConfirm'),
    cancelLabel: t('sync.stayOnFolder')
  });
}

/** For the message after the merge. Another message would replace it. */
let _skippedDuplicatesCount = 0;

/**
 * After signing in or linking while a folder is open: merges its data into the vault and goes on
 * there, so that nothing disappears. Resolves to false if the user wants to stay on the folder.
 */
export async function moveOpenWorkspaceToVault(pass: string): Promise<boolean> {
  if (isDemoOpen()) {
    await StorageAPI.closeOtherWindows();
    settings.storageEngine = 'firebase';
    await (cloudWin().mountFolder || mountFolder)({ name: 'Firebase Cloud Vault' });
    return true;
  }
  const isFolderInUse = hasWorkspaceFolder() && StorageAPI.getStorageEngine?.() !== 'firebase';
  let conflict: SyncConflictInfo | null = null;
  if (isFolderInUse) {
    await StorageAPI.flushPendingSaves();
    await cloudWin().FirebaseSyncService.waitForDownload?.(15000);
  }
  try {
    conflict = (await cloudWin().StorageAPI?.detectSyncConflict?.()) ?? null;
  } catch (e: unknown) {
    console.warn('[CloudSync] detectSyncConflict error:', e);
  }
  if (!conflict?.hasConflict && !isFolderInUse) return true;

  let strategy = 'merge_local_priority';
  let skipDuplicates = false;
  if (conflict?.hasConflict) {
    closeAppModal('modal-cloud-sync-setup');
    const resolution = await (cloudWin().showSyncConflictModalUI || showSyncConflictModalUI)(conflict);
    if (!resolution || resolution.cancelled) return false;
    strategy = resolution.strategy || 'merge_local_priority';
    skipDuplicates = Boolean(resolution.skipDuplicates);
  } else {
    closeAppModal('modal-cloud-sync-setup');
    if (!(await confirmMovingFolderToVault())) {
      updateCloudSyncUI();
      return false;
    }
  }
  const progressDialog = (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(t('sync.reconcileProgressTitle'), t('sync.migrationProgressCollecting'));
  const merge = async (): Promise<void> => {
    const result = await cloudWin().StorageAPI.reconcileLocalAndCloudVault(pass, strategy, { skipDuplicates }, (prog) => {
      progressDialog.update(prog.message, prog.percent);
    });
    _skippedDuplicatesCount = result?.skippedDuplicates || 0;
  };
  try {
    if (hasWorkspaceFolder()) await changeWorkspaceStorage(merge);
    else await merge();
    progressDialog.update(t('sync.reconcileSuccessToast'), 100);
    await new Promise<void>(r => setTimeout(r, 180));
  } finally {
    progressDialog.close();
  }
  return true;
}

/** The desktop app's last folder if it was used with the unlocked vault, so that signing in again keeps them together. */
export async function getFolderOfVault(): Promise<CloudFolderHandle | string | null> {
  const nativeFS = cloudWin().AppBridge?.fs;
  const folder = await nativeFS?.getWorkspacePath?.();
  if (!folder) return null;
  try {
    const { storageEngine, vaultOwner } = JSON.parse(await nativeFS!.readFile('secretary-settings.json')) as {
      storageEngine?: string;
      vaultOwner?: unknown;
    };
    return storageEngine === 'firebase' && vaultOwner && vaultOwner === VaultIDBStorage.getAccount()?.userId ? folder : null;
  } catch (e: unknown) {
    return null;
  }
}

/** Creates the vault from the open workspace. Other windows close first: they would go on saving into the folder. */
async function moveWorkspaceToNewVault(
  pass: string, rememberPass: boolean, onProgress: (step: MigrationProgressStep) => void
): Promise<void> {
  const migrate = async (): Promise<void> => {
    await cloudWin().StorageAPI.migrateToFirebase(pass, {}, onProgress);
    // Before new note windows are prepared, which unlock with it
    if (rememberPass) await (cloudWin().rememberPassphraseAfterSetup || rememberPassphraseAfterSetup)(pass);
  };
  if (hasWorkspaceFolder()) {
    await changeWorkspaceStorage(migrate);
    return;
  }
  if (typeof rootHandle !== 'undefined' && rootHandle) await StorageAPI.closeOtherWindows();
  await migrate();
}

export async function finalizeCloudSyncSessionUI({
  pass = '',
  rememberPass = false,
  toastMessage = '',
  closeModalId = 'modal-cloud-sync-setup',
  notificationMsg = ''
}: {
  pass?: string;
  rememberPass?: boolean;
  toastMessage?: string;
  closeModalId?: string | null;
  notificationMsg?: string;
} = {}): Promise<void> {
  if (rememberPass && pass && typeof (cloudWin().rememberPassphraseAfterSetup || rememberPassphraseAfterSetup) === 'function') {
    try {
      await (cloudWin().rememberPassphraseAfterSetup || rememberPassphraseAfterSetup)(pass);
    } catch (e: unknown) {
      console.warn('[CloudSync] Failed to remember passphrase:', e);
    }
  }

  if (closeModalId) {
    closeAppModal(closeModalId);
  }

  if (navigationRepository.get('screen') === 'connect' && (typeof rootHandle === 'undefined' || !rootHandle)) {
    try {
      if (typeof (cloudWin().mountFolder || mountFolder) === 'function') {
        const vaultFolder = await getFolderOfVault();
        const target = typeof vaultFolder === 'string' ? { name: vaultFolder } : (vaultFolder || { name: 'Firebase Cloud Vault' });
        await (cloudWin().mountFolder || mountFolder)(target);
      }
    } catch (mountErr: unknown) {
      console.error('[CloudSync] mountFolder error during finalize:', mountErr);
    }
  } else {
    await reloadListsFromVault();
  }

  if (typeof updateCloudSyncUI === 'function') updateCloudSyncUI();
  if (typeof renderBoard === 'function') renderBoard();

  if (_skippedDuplicatesCount > 0) {
    toastMessage = `${toastMessage} ${t('sync.duplicatesSkipped', { count: _skippedDuplicatesCount })}`.trim();
    _skippedDuplicatesCount = 0;
  }
  if (toastMessage) {
    if (typeof showToast === 'function') {
      showToast(toastMessage);
    } else if (typeof toast === 'function') {
      toast(toastMessage);
    }
  }

  if (notificationMsg && cloudWin().AppBridge?.notifications?.showNotification) {
    try {
      const appTitle = (typeof t === 'function' ? t('app.name') : '') || 'Secretary';
      cloudWin().AppBridge!.notifications!.showNotification!(appTitle, { body: notificationMsg });
    } catch (e: unknown) {}
  }
}
cloudWin().finalizeCloudSyncSessionUI = finalizeCloudSyncSessionUI;

/**
 * Takes what the user entered in the setup dialog. `mode` is 'signin' or 'signup' with an email
 * address, 'link' or 'guest' to sign in or up with a vault code. `syncCode` is that code.
 */
export async function submitCloudSyncSetup({
  mode = 'signin',
  email: typedEmail = '',
  accountPassword = '',
  passphrase = '',
  syncCode: typedSyncCode = '',
  customConfigJson = '',
  isRemembered: rememberPass = false
}: {
  mode?: string;
  email?: string;
  accountPassword?: string;
  passphrase?: string;
  syncCode?: string;
  customConfigJson?: string;
  isRemembered?: boolean;
} = {}): Promise<void> {
  if (_isSubmittingCloudSync) return;
  _isSubmittingCloudSync = true;

  const notify = (msg: string, isError = false): void => {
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
      const parsed = cloudWin().FirebaseSyncService?.parseFirebaseConfigString?.(customConfigJson);
      if (parsed && parsed.apiKey) {
        cloudWin().FirebaseSyncService.setCustomFirebaseConfig(parsed);
        if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
      }
    }

    // Only a new account needs an invite code
    const isNewAccount = mode !== 'signin' && mode !== 'link';
    if (isNewAccount && cloudWin().FirebaseSyncService?.requiresInviteCode?.()) {
      notify(typeof t === 'function' ? t('sync.inviteCodeRequired') : 'An invite code is required to use Etienne\'s Cloud Vault', true);
      if (typeof setCloudSyncStep === 'function') setCloudSyncStep('invite', { subMode: 'create' });
      return;
    }

    const email = typedEmail.trim();
    const authPass = accountPassword.trim();
    const pass = cloudWin().CryptoEngine?.cleanPassphrase ? cloudWin().CryptoEngine!.cleanPassphrase(passphrase) : passphrase.trim();
    const isManaged = Boolean(cloudWin().FirebaseSyncService?.isEtienneFirebase?.());
    // A new vault in this app's cloud has the invite code that was checked before
    const vaultCode = (isNewAccount && isManaged && cloudWin().FirebaseSyncService?.getInviteCode?.()) || typedSyncCode.trim();

    // Form Validations
    if (mode === 'signin' || mode === 'signup') {
      if (!email || !email.includes('@')) {
        notify(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
        focusCloudDialogElement('sync-setup-email');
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

    if ((mode === 'link' || mode === 'guest') && !vaultCode) {
      notify(t(isManaged ? 'sync.vaultCodeRequiredInvite' : 'sync.vaultCodeRequired'), true);
      return;
    }

    if (mode === 'signin' || mode === 'link') {
      const progressDialog = typeof (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog) === 'function' ? (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.signInProgressTitle') : 'Sign In & Vault Synchronization',
        typeof t === 'function' ? t('sync.signInProgressAuthenticating') : 'Authenticating cloud account…'
      ) : null;

      try {
        if (progressDialog) progressDialog.update(typeof t === 'function' ? t('sync.signInProgressAuthenticating') : 'Authenticating cloud account…', 20);

        // 1. Authenticate. Without an account, this fails: creating one is a choice of its own
        if (mode === 'link') {
          await cloudWin().FirebaseSyncService.signInWithVaultCode(vaultCode, pass);
          if (isManaged) cloudWin().FirebaseSyncService.setInviteCode?.(vaultCode);
        } else {
          await cloudWin().FirebaseSyncService.signInWithEmail(email, authPass);
        }

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.signInProgressDecrypting') : 'Decrypting encrypted vault…', 50);
        }

        // 2. Unlock or initialize vault with Master Passphrase
        const openPass = await openAccountVault(pass, { canAsk: true, onQuestion: () => progressDialog?.close() });
        if (!openPass) return;

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.linkingFinalizing') : 'Finalizing synchronization…', 95);
        }

        // 3. Bring the open folder's data along
        if (hasWorkspaceFolder()) progressDialog?.close(); // it would cover the question
        if (!(await moveOpenWorkspaceToVault(openPass))) return;

        if (typeof settings !== 'undefined' && settings) {
          settings.storageEngine = 'firebase';
          if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
        }

        if (progressDialog) {
          progressDialog.update(typeof t === 'function' ? t('sync.signInSuccessToast') : 'Signed in successfully! Encrypted vault connected.', 100);
          await new Promise<void>(r => setTimeout(r, 180));
          progressDialog.close();
        }

        await finalizeCloudSyncSessionUI({
          pass: openPass,
          rememberPass,
          toastMessage: typeof t === 'function' ? t('sync.signInSuccessToast') : 'Signed in successfully! Encrypted vault connected.',
          closeModalId: 'modal-cloud-sync-setup'
        });
      } finally {
        if (progressDialog) progressDialog.close();
      }
    } else if (mode === 'signup') {
      // 1. Create account with Firebase Email & Password
      if (cloudWin().FirebaseSyncService?.signUpWithEmail) {
        try {
          await cloudWin().FirebaseSyncService.signUpWithEmail(email, authPass);
        } catch (authErr: unknown) {
          const errMsg = getErrorMessage(authErr) || getErrorCode(authErr) || String(authErr || '');
          if (errMsg.includes('email-already-in-use') && cloudWin().FirebaseSyncService?.signInWithEmail) {
            // An earlier attempt that stopped before the vault existed is continued
            await cloudWin().FirebaseSyncService.signInWithEmail(email, authPass).catch((e: unknown) => {
              throw getErrorCode(e) === 'auth/network-request-failed' ? e : authErr;
            });
          } else {
            throw authErr;
          }
        }
      }

      // 2. Initialize vault & migrate local notes
      closeAppModal('modal-cloud-sync-setup');
      if (!(await confirmMovingFolderToVault())) return;
      const progressDialog = (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.migrationProgressTitle') : 'Migrating to Cloud Vault…',
        typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local notes and documents…'
      );

      try {
        if (cloudWin().StorageAPI) {
          await moveWorkspaceToNewVault(pass, rememberPass, (prog) => {
            progressDialog.update(prog.message, prog.percent);
          });
        }
        progressDialog.update(typeof t === 'function' ? t('sync.signUpSuccessToast') : 'Account created successfully! Vault initialized.', 100);
        await new Promise<void>(r => setTimeout(r, 180));
      } finally {
        progressDialog.close();
      }

      await finalizeCloudSyncSessionUI({
        pass,
        rememberPass,
        toastMessage: typeof t === 'function' ? t('sync.signUpSuccessToast') : 'Account created successfully! Vault initialized.',
        closeModalId: null
      });
    } else {
      // Without email: the vault code and the passphrase are the login
      closeAppModal('modal-cloud-sync-setup');
      if (!(await confirmMovingFolderToVault())) return;
      await cloudWin().FirebaseSyncService.signUpWithVaultCode(vaultCode, pass);
      const progressDialog = (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(
        typeof t === 'function' ? t('sync.migrationProgressTitle') : 'Migrating to Cloud Vault…',
        typeof t === 'function' ? t('sync.migrationProgressCollecting') : 'Collecting local notes and documents…'
      );

      try {
        if (cloudWin().StorageAPI) {
          await moveWorkspaceToNewVault(pass, rememberPass, (prog) => {
            progressDialog.update(prog.message, prog.percent);
          });
        }
        progressDialog.update(typeof t === 'function' ? t('sync.migrationProgressFinalizing') : 'Migration complete!', 100);
        await new Promise<void>(r => setTimeout(r, 180));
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
  } catch (err: unknown) {
    console.error('[CloudSync] Setup failed:', err);
    const code = getErrorCode(err);
    const msg = getErrorMessage(err) || code || String(err || '');
    const isNewVault = mode !== 'signin' && mode !== 'link';
    // The dialog was closed for the progress
    if (isNewVault && !isRegisteredModalActive('modal-cloud-sync-setup')) {
      openAppModal('modal-cloud-sync-setup');
      setCloudSyncStep('create', { tab: mode === 'signup' ? 'signup' : 'guest' });
    }
    if (code === 'invite-used') {
      setCloudSyncStep('invite', { subMode: 'create' });
      notify(msg, true);
    } else {
      showLoginError(err);
    }
  } finally {
    _isSubmittingCloudSync = false;
    updateCloudDialog('setup', { isSubmitting: false });
  }
}
cloudWin().submitCloudSyncSetup = submitCloudSyncSetup;

/** After signing in without the setup form: goes on in the unlocked vault. */
export async function continueInVault(
  pass: string,
  { rememberPass, toastMessage }: { rememberPass?: boolean; toastMessage?: string }
): Promise<void> {
  if (!(await moveOpenWorkspaceToVault(pass))) return;
  settings.storageEngine = 'firebase';
  if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
  await finalizeCloudSyncSessionUI({ pass, rememberPass, toastMessage, closeModalId: null });
}

export async function submitCloudSyncGoogle({
  passphrase = '',
  isRemembered: rememberPass = false,
  isNewAccount = false
}: { passphrase?: string; isRemembered?: boolean; isNewAccount?: boolean } = {}): Promise<void> {
  clearCloudSyncDiagnosticError();
  const typedPass = cloudWin().CryptoEngine?.cleanPassphrase ? cloudWin().CryptoEngine!.cleanPassphrase(passphrase) : passphrase.trim();

  try {
    await cloudWin().FirebaseSyncService.signInWithGoogle();
    closeAppModal('modal-cloud-sync-setup');
    const pass = await openAccountVault(typedPass, { canAsk: true, isPassphraseShown: isNewAccount });
    if (pass) await continueInVault(pass, { rememberPass, toastMessage: t('sync.googleSignInSuccessToast') });
  } catch (err: unknown) {
    console.error('Google Sign-In failed:', err);
    showLoginError(err);
  }
}
cloudWin().submitCloudSyncGoogle = submitCloudSyncGoogle;

export async function submitCloudSyncMagicLink({
  email: typedEmail = ''
}: { email?: string } = {}): Promise<void> {
  clearCloudSyncDiagnosticError();
  const email = typedEmail.trim();

  if (!email || !email.includes('@')) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
    }
    focusCloudDialogElement('sync-setup-email');
    return;
  }

  try {
    if (cloudWin().FirebaseSyncService?.sendSignInLink) {
      await cloudWin().FirebaseSyncService.sendSignInLink(email);
      updateCloudDialog('setup', { linkSentTo: email });
    }
  } catch (err: unknown) {
    console.error('Send magic link failed:', err);
    showLoginError(err);
  }
}
cloudWin().submitCloudSyncMagicLink = submitCloudSyncMagicLink;

export async function checkPendingEmailLinkAuth(): Promise<void> {
  if (typeof window === 'undefined' || !window.location) return;
  if (cloudWin().FirebaseSyncService?.isSignInWithEmailLink?.(window.location.href)) {
    try {
      let email: string | null = typeof localStorage !== 'undefined' ? localStorage.getItem('secretary_email_link_email') : null;
      if (!email) {
        email = await showPromptDialog(t('sync.emailPromptForMagicLink'), '', { okLabel: t('common.ok') });
      }
      if (email) {
        await cloudWin().FirebaseSyncService.signInWithEmailLink(email, window.location.href);
        try { sessionStorage?.removeItem('secretary_magic_link_pending_pass'); } catch (e: unknown) {}
        try { localStorage?.removeItem('secretary_magic_link_pending_pass'); } catch (e: unknown) {}
        if (window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        const pass = await openAccountVault('', { canAsk: true });
        if (pass) await continueInVault(pass, { rememberPass: true, toastMessage: t('sync.magicLinkSuccessToast') });
      }
    } catch (err: unknown) {
      console.warn('Failed to complete email link sign-in:', err);
      if (LOGIN_ERRORS[getErrorCode(err) || ''] === 'linkExpired') window.history?.replaceState?.({}, document.title, window.location.pathname); // or it fails again at every start
      openAppModal('modal-cloud-sync-setup');
      setCloudSyncStep('connect');
      showLoginError(err);
    }
  }
}
cloudWin().checkPendingEmailLinkAuth = checkPendingEmailLinkAuth;

export async function handleLogOffUI(): Promise<boolean> {
  // Not by rootHandle: a vault has one as well
  const isDataSavedLocally = StorageAPI.getStorageEngine() !== 'firebase';
  if (!isDataSavedLocally && !(await offerVaultLogin({ isLoggingOff: true }))) return false;

  if (hasRegisteredModalElement('modal-logoff-confirm')) {
    updateCloudDialog('logOff', { isFolderNoteVisible: Boolean(_getFolderThatStays()), isKeepCacheVisible: !isDataSavedLocally });
    openAppModal('modal-logoff-confirm');
    return true;
  }

  if (isDataSavedLocally) {
    if (hasRegisteredModalElement('modal-logoff-local-warning')) {
      openAppModal('modal-logoff-local-warning');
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
cloudWin().handleLogOffUI = handleLogOffUI;

/** Save what is still pending while the vault is open, then sign out and lock it. */
export async function signOutAndLockVault(): Promise<void> {
  const sync = cloudWin().FirebaseSyncService;
  if (!sync) return;
  await StorageAPI.flushPendingSaves?.();
  if (sync.hasPendingCloudWrites?.()) await _withStartupTimeout(sync.flushQueue(), 10000);
  await sync.signOut();
  if (typeof sync.lockVault === 'function') sync.lockVault();
}

/** Resolves to false, and tells the user, if another window has changes that it cannot save. */
export async function closeOtherWindowsUI(): Promise<boolean> {
  try {
    await StorageAPI.closeOtherWindows?.();
    return true;
  } catch (e: unknown) {
    showToast(getErrorMessage(e), true);
    return false;
  }
}

export async function confirmStandardSignOutUI(): Promise<boolean> {
  try {
    closeAppModal('modal-logoff-confirm');
    closeAppModal('modal-logoff-local-warning');
    if (!(await closeOtherWindowsUI())) return false;
    await signOutAndLockVault();
    StorageAPI.closeWorkspace();

    navigationRepository.set('screen', 'connect');
    startScreenRepository.set('isBusy', false);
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
  } catch (err: unknown) {
    console.error('Sign out failed:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Sign out failed') + ': ' + getErrorMessage(err), true);
    }
    return false;
  }
}
cloudWin().confirmStandardSignOutUI = confirmStandardSignOutUI;

/**
 * Call before deleting this device's data: sends what has not reached the vault yet. If something
 * remains, the user decides. Resolves to false if the data must be kept.
 */
export async function confirmLosingUnsentChanges(): Promise<boolean> {
  const sync = cloudWin().FirebaseSyncService;
  // What they save later would be deleted without the question
  if (!(await closeOtherWindowsUI())) return false;
  try {
    await StorageAPI.flushPendingSaves();
    if (sync?.state?.isUnlocked) await StorageAPI.sendLockedEdits();
    if (sync?.hasPendingCloudWrites?.()) await _withStartupTimeout(sync.flushQueue(), 10000);
  } catch (e: unknown) {
    console.warn('Sending the remaining changes failed:', e);
  }
  if (!(await StorageAPI.hasUnsentEdits?.())) return true;
  return await (cloudWin().showConfirmDialog || showConfirmDialog)(t('confirm.unsentChanges'), {
    confirmLabel: t('confirm.unsentChangesDelete'),
    cancelLabel: t('editor.cancel'),
    isDanger: true
  });
}

/** The name of the folder whose files stay when the local data is deleted, or '' in a vault or the demo. */
export function _getFolderThatStays(): string {
  return StorageAPI.getStorageEngine?.() === 'filesystem' && hasWorkspaceFolder() ? (rootHandle?.name || '') : '';
}

export async function confirmLogOffWithLocalWipeUI(): Promise<boolean> {
  try {
    closeAppModal('modal-logoff-confirm');
    closeAppModal('modal-logoff-local-warning');
    if (!(await confirmLosingUnsentChanges())) return false;
    const folder = _getFolderThatStays();
    try { await signOutAndLockVault(); } catch (e: unknown) {}

    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.wipeAllLocalData === 'function') {
      await StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true });
    }

    if (typeof showToast === 'function') {
      showToast(folder ? t('confirm.logOffFolderKeptToast', { folder }) : t('confirm.logOffWipedSuccessToast'));
    }
    return true;
  } catch (err: unknown) {
    console.error('Log off and wipe failed:', err);
    if (typeof showToast === 'function') {
      showToast(((typeof t === 'function' ? t('sync.setupFailed') : null) || 'Sign out failed') + ': ' + getErrorMessage(err), true);
    }
    return false;
  }
}
cloudWin().confirmLogOffWithLocalWipeUI = confirmLogOffWithLocalWipeUI;

export function openDeleteUserConfirmModalUI(): void {
  updateCloudDialog('deleteUser', { confirmation: '', isFolderNoteVisible: Boolean(_getFolderThatStays()) });
  openAppModal('modal-delete-user-confirm');
  focusCloudDialogElement('delete-user-confirm-input', 60);
}
cloudWin().openDeleteUserConfirmModalUI = openDeleteUserConfirmModalUI;

/** `confirmation` is what the user typed. Nothing is deleted unless it is DELETE. */
export async function confirmDeleteUserAndDataUI({ confirmation = '' }: { confirmation?: string } = {}): Promise<boolean> {
  if (confirmation.trim() !== 'DELETE') return false;
  if (!(await closeOtherWindowsUI())) return false;

  updateCloudDialog('deleteUser', { isDeleting: true });

  try {
    const folder = _getFolderThatStays();
    await StorageAPI.flushPendingSaves?.();
    const isAccountDeleted = await cloudWin().FirebaseSyncService.deleteUserAccountAndCloudVault();
    await StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true, keepOtherAccounts: true });

    closeAppModal('modal-delete-user-confirm');

    if (typeof showToast === 'function') {
      const message = isAccountDeleted
        ? (folder ? 'confirm.deleteUserFolderKeptToast' : 'confirm.deleteUserSuccessToast')
        : (folder ? 'confirm.logOffFolderKeptToast' : 'confirm.logOffWipedSuccessToast');
      showToast(t(message, { folder }));
    }
    return true;
  } catch (err: unknown) {
    console.error('Delete user and data failed:', err);
    await showAlertDialog(getErrorMessage(err));
    return false;
  } finally {
    updateCloudDialog('deleteUser', { isDeleting: false });
  }
}
cloudWin().confirmDeleteUserAndDataUI = confirmDeleteUserAndDataUI;

export async function signOutCloudAccountUI(): Promise<boolean> {
  return await (cloudWin().handleLogOffUI || handleLogOffUI)();
}
cloudWin().signOutCloudAccountUI = signOutCloudAccountUI;

export async function linkCloudSyncGoogleUI(): Promise<void> {
  try {
    if (!cloudWin().FirebaseSyncService) return;
    await cloudWin().FirebaseSyncService.linkGoogle();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.googleLinkedSuccess') : 'Google account linked successfully!');
    }
    updateCloudSyncUI();
  } catch (err: unknown) {
    console.error('Failed to link Google account:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Account linking failed') + ': ' + getErrorMessage(err), true);
    }
  }
}
cloudWin().linkCloudSyncGoogleUI = linkCloudSyncGoogleUI;

export function openLinkEmailModalUI(): void {
  updateCloudDialog('linkEmail', { email: cloudWin().FirebaseSyncService?.getAuthUser()?.email || '' });
  openAppModal('modal-cloud-link-email');
}
cloudWin().openLinkEmailModalUI = openLinkEmailModalUI;

let _isSubmittingLinkEmail = false;

export async function submitLinkEmailUI({ email: typedEmail = '', password = '' }: { email?: string; password?: string } = {}): Promise<void> {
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

    if (!cloudWin().FirebaseSyncService) return;
    await cloudWin().FirebaseSyncService.linkEmail(email, password);
    closeAppModal('modal-cloud-link-email');
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailLinkedSuccess') : 'Email and password linked successfully!');
    }
    updateCloudSyncUI();
  } catch (err: unknown) {
    console.error('Failed to link email/password:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Account linking failed') + ': ' + getErrorMessage(err), true);
    }
  } finally {
    _isSubmittingLinkEmail = false;
  }
}
cloudWin().submitLinkEmailUI = submitLinkEmailUI;

export async function sendMagicLinkForCurrentAccountUI(): Promise<void> {
  const user = cloudWin().FirebaseSyncService ? cloudWin().FirebaseSyncService.getAuthUser() : null;
  if (!user || !user.email) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.emailRequired') : 'No email address associated with account', true);
    }
    return;
  }
  try {
    await cloudWin().FirebaseSyncService.sendSignInLink(user.email);
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.magicLinkSentToast', { email: user.email }) : 'Sign-in link sent to your email inbox!');
    }
  } catch (err: unknown) {
    console.error('Failed to send magic link:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.setupFailed') : 'Failed') + ': ' + getErrorMessage(err), true);
    }
  }
}
cloudWin().sendMagicLinkForCurrentAccountUI = sendMagicLinkForCurrentAccountUI;

export async function unlinkEmailAccountUI(): Promise<void> {
  if (!cloudWin().FirebaseSyncService) return;
  const confirmed = typeof window.confirm === 'function'
    ? window.confirm(
        typeof t === 'function'
          ? t('sync.unlinkEmailConfirmPrompt')
          : 'Are you sure you want to unlink your email address from this account?'
      )
    : true;
  if (!confirmed) return;

  try {
    await cloudWin().FirebaseSyncService.unlinkEmail();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.unlinkEmailSuccess') : 'Email address unlinked successfully');
    }
    updateCloudSyncUI();
  } catch (err: unknown) {
    console.warn('Unlink email failed:', err);
    const code = getErrorCode(err);
    const message = getErrorMessage(err);
    const isOnlyProvider = Boolean(err) && (code === 'auth/no-such-provider' || message.includes('only') || message.includes('provider'));
    const msg = isOnlyProvider
      ? (typeof t === 'function' ? t('sync.unlinkEmailOnlyProviderWarning') : 'Cannot unlink email because it is your only sign-in method. Add another sign-in method first or delete the account.')
      : ((typeof t === 'function' ? t('sync.unlinkEmailFailed') : 'Failed to unlink email address') + ': ' + message);
    if (typeof showToast === 'function') {
      showToast(msg, true);
    }
  }
}
cloudWin().unlinkEmailAccountUI = unlinkEmailAccountUI;

export async function unlinkAuthProviderUI(providerId: string): Promise<void> {
  try {
    if (!cloudWin().FirebaseSyncService) return;
    await cloudWin().FirebaseSyncService.unlinkProvider(providerId);
    updateCloudSyncUI();
  } catch (err: unknown) {
    console.error('Failed to unlink provider:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.linkFailed') : 'Failed to unlink') + ': ' + getErrorMessage(err), true);
    }
  }
}
cloudWin().unlinkAuthProviderUI = unlinkAuthProviderUI;

export function openPasswordResetModalUI(email = ''): void {
  updateCloudDialog('passwordReset', { email: email || '', message: null });
  openAppModal('modal-cloud-password-reset');
}
cloudWin().openPasswordResetModalUI = openPasswordResetModalUI;

export function openPasswordResetFromSetupUI(email = ''): void {
  openPasswordResetModalUI(email);
}
cloudWin().openPasswordResetFromSetupUI = openPasswordResetFromSetupUI;

let _isSubmittingPasswordReset = false;

export async function submitPasswordResetUI({ email: typedEmail = '' }: { email?: string } = {}): Promise<void> {
  if (_isSubmittingPasswordReset) return;
  _isSubmittingPasswordReset = true;

  const email = typedEmail.trim();
  const showMessage = (text: string, isError: boolean): void => {
    updateCloudDialog('passwordReset', { message: { text, isError } });
  };

  try {
    if (!email || !email.includes('@')) {
      showMessage(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address', true);
      return;
    }

    if (cloudWin().FirebaseSyncService) {
      await cloudWin().FirebaseSyncService.sendPasswordReset(email);
      const sentText = typeof t === 'function' ? t('sync.resetEmailSentToast') : 'Password reset email sent! Check your inbox.';
      showMessage(sentText, false);
      if (typeof showToast === 'function') showToast(sentText);
      setTimeout(() => {
        closeAppModal('modal-cloud-password-reset');
      }, 2000);
    }
  } catch (err: unknown) {
    showMessage((typeof t === 'function' ? t('sync.resetEmailFailedToast') : 'Failed to send reset email') + ': ' + getErrorMessage(err), true);
  } finally {
    _isSubmittingPasswordReset = false;
  }
}
cloudWin().submitPasswordResetUI = submitPasswordResetUI;

/** Shows or hides the form for an own Firebase project, and goes to its step. */
export function toggleCustomFirebaseSetupUI(): void {
  const isOpen = !cloudSyncRepository.get('isCustomConfigOpen');
  setCloudSyncValue('isCustomConfigOpen', isOpen);
  if (isOpen) {
    if ((globalThis as unknown as { _cloudSyncCurrentStep?: string })._cloudSyncCurrentStep !== 'config') {
      (cloudWin().setCloudSyncStep || setCloudSyncStep)('config');
    }
    updateCustomFirebaseStatusUI();
  }
}
cloudWin().toggleCustomFirebaseSetupUI = toggleCustomFirebaseSetupUI;

export function updateCustomFirebaseStatusUI(): void {
  updateCloudDialog('setup', {
    backend: getCloudBackend() as CloudSetupDialogState['backend'],
  });
  const customCfg = cloudWin().FirebaseSyncService?.getCustomFirebaseConfig?.();
  if (customCfg && !cloudSyncRepository.get('customConfigJson')) {
    setCloudSyncValue('customConfigJson', JSON.stringify(customCfg, null, 2));
  }
}
cloudWin().updateCustomFirebaseStatusUI = updateCustomFirebaseStatusUI;

export function resetCustomFirebaseConfigUI(): void {
  cloudWin().FirebaseSyncService?.clearCustomFirebaseConfig?.();
  setCloudSyncValue('customConfigJson', '');
  updateCustomFirebaseStatusUI();
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.customFirebaseReset') : "Reverted to Etienne's Firebase project.");
  }
}
cloudWin().resetCustomFirebaseConfigUI = resetCustomFirebaseConfigUI;

/** With `isRemembered: false`, a passphrase that was saved on this device is removed. */
export async function submitCloudSyncUnlock({
  passphrase = '',
  isRemembered
}: { passphrase?: string; isRemembered?: boolean } = {}): Promise<void> {
  const pass = cloudWin().CryptoEngine?.cleanPassphrase ? cloudWin().CryptoEngine!.cleanPassphrase(passphrase) : passphrase.trim();
  if (!pass) return;

  const success = _passphraseRequest
    ? await cloudWin().FirebaseSyncService.unlockVault(pass, _passphraseRequest.vaultMeta)
    : await cloudWin().FirebaseSyncService.unlockVault(pass);
  if (success) {
    if (isRemembered) {
      const saved = await cloudWin().FirebaseSyncService.savePassphraseLocally(pass);
      if (!saved && typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.passphraseStorageUnavailable') : 'Secure passphrase storage is not available on this device', true);
      }
    } else if (isRemembered === false) {
      const cleared = await cloudWin().FirebaseSyncService.clearSavedPassphrase();
      if (!cleared && typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.passphraseClearFailed') : 'Could not remove the saved passphrase', true);
      }
    }

    // Closing the dialog cancels a request that is still open
    const isRequested = answerPassphraseRequest(pass);
    updateCloudDialog('unlock', { error: '' });
    closeAppModal('modal-cloud-sync-unlock');
    updateCloudSyncUI();
    if (isRequested) return;
    await reloadListsFromVault();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.unlockedToast') : 'Vault unlocked');
    await offerVaultLogin();
  } else {
    showUnlockError();
  }
}
cloudWin().submitCloudSyncUnlock = submitCloudSyncUnlock;

export async function cancelCloudSyncUnlock(): Promise<void> {
  closeAppModal('modal-cloud-sync-unlock');
  answerPassphraseRequest(null);
  // When the vault is locked and engine is firebase, the user cannot work in this instance without the passphrase.
  // Take them back to the welcome/workspace selection screen so they can choose a local folder or another workspace.
  if (cloudWin().FirebaseSyncService?.state?.engine === 'firebase' && !cloudWin().FirebaseSyncService?.state?.isUnlocked) {
    if (typeof handleLogOffUI === 'function') {
      await (cloudWin().handleLogOffUI || handleLogOffUI)();
    } else {
      navigationRepository.set('screen', 'connect');
      startScreenRepository.set('isBusy', false);
      if (typeof showLandingStep === 'function') {
        showLandingStep('welcome');
      }
      if (typeof updateCloudSyncUI === 'function') {
        updateCloudSyncUI();
      }
    }
  }
}
cloudWin().cancelCloudSyncUnlock = cancelCloudSyncUnlock;

export async function toggleRememberPassphraseUI(checked: boolean): Promise<void> {
  const svc = cloudWin().FirebaseSyncService;
  const notify = (key: string, fallback: string, isError?: boolean): void => {
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t(key) : fallback, !!isError);
  };
  if (!svc) return;

  if (!checked) {
    const cleared = await svc.clearSavedPassphrase();
    // Deletion failed: do not claim success; reflect that a copy may remain.
    setCloudSyncValue('isPassphraseRemembered', !cleared);
    if (cleared) notify('sync.passphraseForgotten', 'Saved passphrase removed from this device');
    else notify('sync.passphraseClearFailed', 'Could not remove the saved passphrase', true);
    return;
  }

  const isAvailable = await svc.isPassphraseStorageAvailable();
  setCloudSyncValue('isPassphraseRemembered', false);
  if (!isAvailable) {
    notify('sync.passphraseStorageUnavailable', 'Secure passphrase storage is not available on this device', true);
    return;
  }
  // The passphrase is not kept in memory: ask for it again, and persist only after a successful unlock.
  openAppModal('modal-cloud-sync-unlock');
  updateCloudDialog('unlock', { isRemembered: true });
}
cloudWin().toggleRememberPassphraseUI = toggleRememberPassphraseUI;

export async function refreshRememberPassphraseControl(): Promise<void> {
  const svc = cloudWin().FirebaseSyncService;
  if (svc?.state?.engine !== 'firebase' || typeof svc.isPassphraseStorageAvailable !== 'function') {
    setCloudSyncValue('isRememberPassphraseVisible', false);
    return;
  }
  try {
    const available = Boolean(await svc.isPassphraseStorageAvailable());
    setCloudSyncValue('isRememberPassphraseVisible', available);
    if (available) setCloudSyncValue('isPassphraseRemembered', Boolean(await svc.hasSavedPassphrase()));
  } catch (e: unknown) {
    console.warn('Failed to refresh remember-passphrase control', e);
    setCloudSyncValue('isRememberPassphraseVisible', false);
  }
}
cloudWin().refreshRememberPassphraseControl = refreshRememberPassphraseControl;

export function openPassphraseRotateUI(): void {
  const svc = cloudWin().FirebaseSyncService;
  const isFirebase = svc?.state?.engine === 'firebase';
  if (!isFirebase) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.rotateRequiresCloudVault') : 'Changing the passphrase is only available when the encrypted Firebase Cloud Vault is active.', true);
    }
    return;
  }
  // The passphrase of a locked vault cannot be changed: unlock first instead of failing inside the rotate modal.
  openAppModal(svc?.state?.isUnlocked ? 'modal-cloud-sync-password-rotate' : 'modal-cloud-sync-unlock');
}
cloudWin().openPassphraseRotateUI = openPassphraseRotateUI;

let _isRotatingPassphrase = false;

export async function submitCloudSyncPasswordRotate({
  currentPassphrase,
  newPassphrase,
  confirmedPassphrase,
  isNewKey = false
}: { currentPassphrase?: string; newPassphrase?: string; confirmedPassphrase?: string; isNewKey?: boolean } = {}): Promise<void> {
  const clean = (s?: string): string => (cloudWin().CryptoEngine?.cleanPassphrase ? cloudWin().CryptoEngine!.cleanPassphrase(s || '') : (typeof s === 'string' ? s.trim() : ''));
  const oldPass = clean(currentPassphrase || '');
  const newPass = clean(newPassphrase || '');
  const confirmPass = clean(confirmedPassphrase || '');
  const showError = (error: string): void => {
    updateCloudDialog('rotate', { error });
  };

  if (cloudWin().FirebaseSyncService?.state?.engine !== 'firebase') {
    showError(typeof t === 'function' ? t('sync.rotateRequiresCloudVault') : 'Changing the passphrase is only available when the encrypted Firebase Cloud Vault is active.');
    return;
  }
  if (!cloudWin().FirebaseSyncService?.state?.isUnlocked) {
    closeAppModal('modal-cloud-sync-password-rotate');
    openAppModal('modal-cloud-sync-unlock');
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
    await cloudWin().FirebaseSyncService.rotatePassphrase(oldPass, newPass, { isNewKey });
    closeAppModal('modal-cloud-sync-password-rotate');
    updateCloudSyncUI();
    if (typeof showToast === 'function') showToast(typeof t === 'function' ? t('sync.passwordRotatedToast') : 'Passphrase changed');
  } catch (err: unknown) {
    showError(getErrorMessage(err));
  } finally {
    _isRotatingPassphrase = false;
    updateCloudDialog('rotate', { isBusy: false });
  }
}
cloudWin().submitCloudSyncPasswordRotate = submitCloudSyncPasswordRotate;

cloudWin().noticeKeyReplaced = (): void => showToast(t('sync.keyReplacedToast'));

let _isOlderVersionNoticed = false;
cloudWin().noticeOlderCloudVersion = (): void => {
  if (_isOlderVersionNoticed) return; // once is enough until the next start
  _isOlderVersionNoticed = true;
  showToast(t('sync.olderCloudVersion'), true);
};

export async function reconcileMigrationBackupUI(): Promise<void> {
  setCloudSyncValue('reconcileProgress', typeof t === 'function' ? t('sync.reconcileRunning') : 'Reconciling...');
  try {
    const res = await cloudWin().StorageAPI.reconcileMigrationBackup({ force: true }, (progress) => {
      if (progress?.message) setCloudSyncValue('reconcileProgress', progress.message);
    });
    await reloadListsFromVault();
    updateCloudSyncUI();
    const restored = (res && (res.restoredNotesCount || res.restoredCount)) || 0;
    const merged = (res && (res.mergedNotesCount || res.mergedCount)) || 0;
    if (typeof showToast === 'function') {
      showToast(`${typeof t === 'function' ? t('sync.reconciledToast') : 'Backup reconciliation complete'}${typeof t === 'function' ? `: ${t('sync.reconciledCounts', { restored, merged })}` : ''}`);
    }
  } catch (e: unknown) {
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.reconcileFailed') : 'Reconciliation failed') + ': ' + getErrorMessage(e), true);
    }
  } finally {
    setCloudSyncValue('reconcileProgress', '');
  }
}
cloudWin().reconcileMigrationBackupUI = reconcileMigrationBackupUI;

export async function revertToFilesystemUI(): Promise<void> {
  if (!hasWorkspaceFolder()) {
    showToast(t('sync.noWorkspaceFolder'), true);
    return;
  }
  if (!cloudWin().FirebaseSyncService?.state?.isUnlocked) {
    openAppModal('modal-cloud-sync-unlock');
    return;
  }
  const progressDialog = typeof (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog) === 'function' ? (cloudWin().showMigrationProgressDialog || showMigrationProgressDialog)(
    typeof t === 'function' ? t('sync.revertProgressTitle') : 'Exporting to Local Folder',
    typeof t === 'function' ? t('sync.revertProgressStarting') : 'Preparing to decrypt and export notes to local folder…'
  ) : null;

  try {
    // The folder gets everything from the vault, so it must be complete, with the edits made while locked.
    await cloudWin().FirebaseSyncService.waitForDownload?.(15000);
    await StorageAPI.flushPendingSaves();
    await StorageAPI.sendLockedEdits();
    // The cloud may be kept as a backup. What it does not get is in the folder.
    if (cloudWin().FirebaseSyncService.hasPendingCloudWrites?.()) await _withStartupTimeout(cloudWin().FirebaseSyncService.flushQueue(), 10000).catch(() => {});
    if (cloudWin().FirebaseSyncService.isAwaitingDownload?.() || await StorageAPI.hasLockedEdits()) throw new Error(t('sync.networkTimeout'));
    const res = await changeWorkspaceStorage(() => cloudWin().StorageAPI.revertToFilesystem((prog) => {
      if (progressDialog && prog) {
        progressDialog.update(prog.message || '', prog.percent || 0);
      }
    }));

    if (progressDialog) {
      progressDialog.update(typeof t === 'function' ? t('sync.revertDone') : 'Local export verified and complete!', 100);
      await new Promise<void>(r => setTimeout(r, 220));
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
  } catch (e: unknown) {
    if (progressDialog) progressDialog.close();
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.exportFailed') : 'Export failed') + ': ' + getErrorMessage(e), true);
    }
  }
}
cloudWin().revertToFilesystemUI = revertToFilesystemUI;

export function showRevertCleanupModalUI(result: CloudRevertResult = {}): void {
  updateCloudDialog('revert', { notesCount: result?.notesCount || result?.writtenNotes || 0 });
  openAppModal('modal-revert-cleanup');
}
cloudWin().showRevertCleanupModalUI = showRevertCleanupModalUI;

export async function confirmDeleteCloudDataUI(): Promise<void> {
  updateCloudDialog('revert', { isDeleting: true });

  try {
    await cloudWin().FirebaseSyncService.deleteRemoteVault();
    closeAppModal('modal-revert-cleanup');
    updateCloudSyncUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.cloudDataDeletedToast') : 'Cloud data successfully deleted. Operating 100% locally.');
    }
  } catch (err: unknown) {
    console.error('Delete cloud data failed:', err);
    if (typeof showToast === 'function') {
      showToast((typeof t === 'function' ? t('sync.deleteCloudFailed') : 'Failed to delete cloud data') + ': ' + getErrorMessage(err), true);
    }
  } finally {
    updateCloudDialog('revert', { isDeleting: false });
  }
}
cloudWin().confirmDeleteCloudDataUI = confirmDeleteCloudDataUI;

export function keepCloudBackupUI(): void {
  closeAppModal('modal-revert-cleanup');
  updateCloudSyncUI();
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.cloudDataKeptToast') : 'Cloud backup retained. Workspace running from local folder.');
  }
}
cloudWin().keepCloudBackupUI = keepCloudBackupUI;

export function saveCloudSyncPromptDismissal(): void {
  if (typeof settings !== 'undefined') {
    settings.disableCloudSyncPrompt = true;
    if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
  }
  closeAppModal('modal-cloud-sync-setup');
}
cloudWin().saveCloudSyncPromptDismissal = saveCloudSyncPromptDismissal;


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
