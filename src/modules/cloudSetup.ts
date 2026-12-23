import { appChromeStoreBridge } from '../store/appChromeStore';
import {
  type CloudSetupTab,
  type CloudSyncDialogName,
  type CloudSyncDialogsState,
  focusCloudDialogElement,
} from '../store/cloudSyncDialogsStore';
import { openAppModal } from '../store/modalStore';
import { cloudSyncRepository } from '../store/ui/cloudSyncRepository';
import type { AppVersionBannerStatus, CloudSyncLinkedProvider, UiValues } from '../types/secretary';
/**
 * Cloud sync setup dialog state, invite code, and version banner helpers.
 * Replaces legacy `js/app-cloud-setup.js`.
 */

interface FirebaseAuthUser {
  uid?: string | null;
  email?: string | null;
  isAnonymous?: boolean;
  linkedProviders?: CloudSyncLinkedProvider[];
}

interface FirebaseSyncServiceLike {
  state?: { engine?: string; isUnlocked?: boolean };
  getSyncCode?: () => string | null | undefined;
  generateSyncCode?: () => string;
  isPassphraseStorageAvailable?: () => Promise<boolean>;
  getStatus?: () => { status?: string; engine?: string; error?: { type?: string } | null; notesCount?: number };
  getAuthUser?: () => FirebaseAuthUser | null;
  getActivePassphrase?: () => Promise<string | null>;
  getCustomFirebaseConfig?: () => { projectId?: string } | null;
  isEtienneFirebase?: () => boolean;
  hasValidInviteCode?: () => boolean;
  verifyInviteCodeRemote?: (code: string) => Promise<boolean>;
  validateInviteCode?: (code: string) => boolean;
  setInviteCode?: (code: string, persist?: boolean) => void;
  getInviteCode?: () => string;
  requiresInviteCode?: () => boolean;
  parseFirebaseConfigString?: (json: string) => { apiKey?: string; projectId?: string } | null;
  setCustomFirebaseConfig?: (cfg: { apiKey?: string; projectId?: string }) => boolean;
}

declare const settings: {
  rememberPassphrase?: boolean;
  vaultId?: string;
  folder?: { last?: string | null };
  username?: string;
  [key: string]: unknown;
} | undefined;
declare const StorageAPI: {
  getConnectorStatus?: () => {
    status?: string;
    engine?: string;
    error?: { type?: string } | null;
    notesCount?: number;
  } | null;
} | undefined;
declare const rootHandle: { isVirtual?: boolean; isDemo?: boolean; name?: string } | null | undefined;
declare const manifest: unknown[] | undefined;
declare const todosManifest: unknown[] | undefined;
declare const plannerEvents: unknown[] | undefined;
declare const activePrefsTab: string | undefined;
declare const CryptoEngine: { cleanPassphrase?: (pass: string) => string } | undefined;

declare function answerPassphraseRequest(value: string | null): void;
declare function answerSyncConflict(value: { cancelled: boolean }): void;
declare function updateCustomFirebaseStatusUI(): void;
declare function changeFolderFromPrefs(): void;
declare function switchTab(tab: string): void;
declare function switchPrefsTab(tab: string): void;
declare function t(key: string): string;
declare function refreshRememberPassphraseControl(): void;
declare function showToast(msg: string, isError?: boolean): void;

type CloudWindow = Window & {
  FirebaseSyncService?: FirebaseSyncServiceLike;
  folderPath?: string;
};

const winRec = (): Record<string, unknown> => window as unknown as Record<string, unknown>;

type CloudGlobal = typeof globalThis & {
  _cloudSyncCurrentStep?: string;
  _cloudSyncSubMode?: 'connect' | 'create' | null;
  _cloudSyncCameFromConfig?: boolean;
};

function getSyncService(): FirebaseSyncServiceLike | undefined {
  return (window as CloudWindow).FirebaseSyncService;
}

// Cloud sync setup: status display, setup steps, and Firebase configuration.

// ── State of the cloud and account dialogs ──
// React renders it (src/store/cloudSyncDialogsStore.ts). It never contains a passphrase or password:
// the dialogs keep those themselves and pass them as arguments.

export function getCloudDialog<Name extends CloudSyncDialogName>(name: Name): CloudSyncDialogsState[Name] {
  return (window.__secretaryCloudSyncDialogs?.get(name) || {}) as CloudSyncDialogsState[Name];
}

export function updateCloudDialog<Name extends CloudSyncDialogName>(
  name: Name,
  patch: Partial<CloudSyncDialogsState[Name]>,
): void {
  window.__secretaryCloudSyncDialogs?.update(name, patch);
}

export function setCloudSyncValue<K extends keyof UiValues['cloudSync']>(key: K, value: UiValues['cloudSync'][K]): void {
  cloudSyncRepository.set(key, value);
}

export const CLOUD_DIALOGS_WITH_SECRETS: Record<string, 'setup' | 'unlock' | 'rotate' | 'linkEmail'> = {
  'modal-cloud-sync-setup': 'setup',
  'modal-cloud-sync-unlock': 'unlock',
  'modal-cloud-sync-password-rotate': 'rotate',
  'modal-cloud-link-email': 'linkEmail',
};

/** `openModal` calls this for every dialog that it opens. */
export function prepareCloudDialog(id: string): void {
  const username = () => getSyncService()?.getSyncCode?.() || 'Secretary Vault';
  if (id === 'modal-cloud-sync-setup') {
    (globalThis as CloudGlobal)._cloudSyncCameFromConfig = false;
    setCloudSyncValue('isCustomConfigOpen', false);
    setCloudSyncStep('intent'); // callers that want another step set it afterwards
    switchSyncSetupTab('signin');
    const { syncCode, isSyncCodeForLinking } = getCloudDialog('setup');
    if (!syncCode || isSyncCodeForLinking) {
      const sync = getSyncService();
      updateCloudDialog('setup', { syncCode: sync?.getSyncCode?.() || sync?.generateSyncCode?.() || '', isSyncCodeForLinking: false });
    }
    updateCloudDialog('setup', { username: username() });
    checkPassphraseStorage('setup');
    updateCustomFirebaseStatusUI();
  } else if (id === 'modal-cloud-sync-unlock') {
    updateCloudDialog('unlock', {
      username: username(),
      error: '',
      isRemembered: typeof settings === 'object' && settings?.rememberPassphrase !== false,
    });
    checkPassphraseStorage('unlock');
    focusCloudDialogElement('sync-unlock-passphrase', 60);
  } else if (id === 'modal-cloud-sync-password-rotate') {
    updateCloudDialog('rotate', { username: username(), error: '' });
    focusCloudDialogElement('sync-rotate-current-pass', 60);
  }
}

/** `closeModal` calls this for every dialog, also when the user closed it with Escape or a click beside it. */
export function onCloudDialogClosed(id: string): void {
  const name = CLOUD_DIALOGS_WITH_SECRETS[id];
  if (name) window.__secretaryCloudSyncDialogs?.clearSecrets(name);
  if (id === 'modal-cloud-sync-unlock') answerPassphraseRequest(null);
  if (id === 'modal-sync-conflict-resolution') answerSyncConflict({ cancelled: true });
}

/** Hides "remember passphrase" in a dialog if the OS keychain is unavailable (e.g. plain browser). */
export async function checkPassphraseStorage(dialogName: 'setup' | 'unlock'): Promise<void> {
  let isAvailable = false;
  try {
    isAvailable = Boolean(await getSyncService()?.isPassphraseStorageAvailable?.());
  } catch (e) { /* not available */ }
  updateCloudDialog(dialogName, { isPassphraseStorageAvailable: isAvailable, ...(isAvailable ? {} : { isRemembered: false }) });
}

export function openCloudSyncModalOrPrefs(): void {
  const connectorStatus = (typeof StorageAPI !== 'undefined' && StorageAPI?.getConnectorStatus) ? StorageAPI.getConnectorStatus() : null;
  if (connectorStatus && (connectorStatus.status === 'error' || connectorStatus.error)) {
    const errType = connectorStatus.error?.type;
    if (errType === 'permission') {
      if (typeof changeFolderFromPrefs === 'function') {
        changeFolderFromPrefs();
        return;
      }
    } else if (errType === 'auth') {
      openAppModal('modal-cloud-sync-unlock');
      return;
    }
  }

  const sync = getSyncService();
  const isVirtual = Boolean(rootHandle?.isVirtual || rootHandle?.isDemo || rootHandle?.name === 'Demo Workspace (Sandbox)');
  if (!isVirtual && sync?.state?.engine === 'firebase' && !sync?.state?.isUnlocked) {
    openAppModal('modal-cloud-sync-unlock');
    return;
  }
  if (typeof switchTab === 'function') {
    switchTab('prefs');
    if (typeof switchPrefsTab === 'function') {
      switchPrefsTab('sync');
    }
  }
}
window.openCloudSyncModalOrPrefs = openCloudSyncModalOrPrefs;

/** The code of the open vault, also while it is locked. */
export function getCurrentSyncCode(user?: FirebaseAuthUser | null): string | null {
  const sync = getSyncService();
  const syncCode = (typeof sync?.getSyncCode === 'function' && sync.getSyncCode())
    || (typeof settings !== 'undefined' && settings?.vaultId);
  return syncCode || user?.uid || null;
}

export function updateCloudSyncUI(statusObj?: {
  status?: string;
  engine?: string;
  error?: { type?: string; message?: string } | null;
  notesCount?: number;
} | null): void {
  const sync = getSyncService();
  const status = statusObj || (typeof StorageAPI !== 'undefined' && StorageAPI?.getConnectorStatus ? StorageAPI.getConnectorStatus() : null) || (sync && typeof sync.getStatus === 'function' ? sync.getStatus() : { status: 'disconnected', engine: sync?.state?.engine || 'filesystem' });
  const isFirebase = status.engine === 'firebase';
  const folderName = (typeof rootHandle !== 'undefined' && rootHandle?.name) || (window as CloudWindow).folderPath || (typeof settings !== 'undefined' && settings?.folder?.last) || 'Local Notes Folder';
  const notesCount = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.length : (status.notesCount || 0);
  const todosCount = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest.length : 0;
  const plannerCount = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents.length : 0;

  const user = (sync && typeof sync.getAuthUser === 'function')
    ? sync.getAuthUser()
    : null;

  const syncCode = getCurrentSyncCode(user);

  const vaultUnlocked = !!sync?.state?.isUnlocked;
  const lockedPlaceholder = vaultUnlocked
    ? '•••••••••••• (In Memory)'
    : (typeof t === 'function' ? t('sync.passphraseLockedPlaceholder') : '•••••••••••• (Locked)');

  const bridge = appChromeStoreBridge;
  if (bridge && typeof bridge.syncCloudSyncUi === 'function') {
    bridge.syncCloudSyncUi({
      engine: status.engine || 'filesystem',
      status: status.status || 'disconnected',
      error: status.error ? (status.error as { type?: string; message?: string; code?: string }) : null,
      folderName,
      syncCode,
      notesCount,
      todosCount,
      plannerCount,
      vaultUnlocked,
      passphraseValue: null,
      passphrasePlaceholder: lockedPlaceholder,
      user: user ? {
        uid: user.uid || null,
        email: user.email || null,
        isAnonymous: !!user.isAnonymous,
        linkedProviders: Array.isArray(user.linkedProviders) ? user.linkedProviders : []
      } : null,
      username: (typeof settings !== 'undefined' && settings?.username) || '',
      activePrefsTab: (typeof activePrefsTab !== 'undefined' && activePrefsTab) ? activePrefsTab : 'general'
    });

    if (isFirebase && sync?.getActivePassphrase) {
      sync.getActivePassphrase().then(pass => {
        if (pass) {
          bridge.patchCloudPassphrase(pass);
        } else {
          bridge.patchCloudPassphrase('', lockedPlaceholder);
        }
      }).catch(() => {});
    }
  }

  setCloudSyncValue('isReconcileVisible', isFirebase);
  refreshRememberPassphraseControl();
}
winRec().updateCloudSyncUI = updateCloudSyncUI;

export function renderAppVersionBanner(vStatus?: AppVersionBannerStatus | null): void {
  appChromeStoreBridge?.setVersionBanner?.(vStatus || null);
}
winRec().renderAppVersionBanner = renderAppVersionBanner;

export function dismissAppVersionBanner(): void {
  appChromeStoreBridge?.dismissVersionBanner?.();
}
winRec().dismissAppVersionBanner = dismissAppVersionBanner;

export function _fallbackCopyText(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch (e) {
    return false;
  }
}

export function copySetupPassphrase(pass: string): void {
  if (!pass) return;
  const cleanPass = typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.cleanPassphrase === 'function'
    ? CryptoEngine.cleanPassphrase(pass)
    : pass.replace(/^[\s\uFEFF\u200B-\u200D\u00A0]+|[\s\uFEFF\u200B-\u200D\u00A0]+$/g, '').normalize('NFC');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cleanPass).catch(() => _fallbackCopyText(cleanPass));
  } else {
    _fallbackCopyText(cleanPass);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.passphraseCopied') : 'Master passphrase copied to clipboard');
  }
}
winRec().copySetupPassphrase = copySetupPassphrase;

const gCloud = globalThis as CloudGlobal;
gCloud._cloudSyncCurrentStep = 'intent';
gCloud._cloudSyncSubMode = 'connect';
gCloud._cloudSyncCameFromConfig = false;

export function clearCloudSyncDiagnosticError(): void {
  updateCloudDialog('setup', { error: null });
}
winRec().clearCloudSyncDiagnosticError = clearCloudSyncDiagnosticError;

/** @param {string} type 'auth', 'passphrase', 'syncCode' or 'network' */
export function showCloudSyncDiagnosticError(type: string, detail = ''): void {
  updateCloudDialog('setup', { error: { type, detail } });
}
winRec().showCloudSyncDiagnosticError = showCloudSyncDiagnosticError;

export function getCloudBackend(): { isCustom: boolean; projectId: string; invite: 'verified' | 'required' | null } {
  const sync = getSyncService();
  const customCfg = sync?.getCustomFirebaseConfig?.();
  if (customCfg) return { isCustom: true, projectId: customCfg.projectId || '', invite: null };
  const invite = sync?.isEtienneFirebase?.() ? (sync.hasValidInviteCode?.() ? 'verified' : 'required') : null;
  return { isCustom: false, projectId: '', invite };
}

export function setCloudSyncStep(
  stepName: string,
  options: { subMode?: 'connect' | 'create' | null; preserveSubMode?: boolean; tab?: CloudSetupTab | 'new' } = {},
): void {
  clearCloudSyncDiagnosticError();
  const g = globalThis as CloudGlobal;

  let targetStep = stepName;
  if (stepName === 'connect' || stepName === 'create') {
    targetStep = 'auth';
    g._cloudSyncSubMode = stepName;
  } else if (stepName === 'invite') {
    if (options.subMode) {
      g._cloudSyncSubMode = options.subMode;
    } else if (!options.preserveSubMode) {
      g._cloudSyncSubMode = null;
    }
  } else if (stepName === 'intent' || stepName === 'config') {
    g._cloudSyncSubMode = null;
  }

  g._cloudSyncCurrentStep = targetStep;
  updateCloudDialog('setup', {
    step: targetStep as CloudSyncDialogsState['setup']['step'],
    subMode: g._cloudSyncSubMode ?? null,
    canGoBack: targetStep === 'auth' || (targetStep !== 'config' && Boolean(g._cloudSyncCameFromConfig)),
    backend: getCloudBackend(),
  });

  if (targetStep === 'invite') {
    const inviteCode = getCloudDialog('setup').inviteCode || getSyncService()?.getInviteCode?.() || '';
    updateCloudDialog('setup', { inviteCode, isInviteCodeWrong: false });
    focusCloudDialogElement('sync-invite-code-input', 100);
  } else if (targetStep === 'config') {
    g._cloudSyncCameFromConfig = true;
    setCloudSyncValue('isCustomConfigOpen', true);
    focusCloudDialogElement('sync-custom-firebase-json', 100);
  } else if (targetStep === 'auth') {
    switchSyncSetupTab(options.tab || (g._cloudSyncSubMode === 'connect' ? 'signin' : 'signup'));
  }
}
winRec().setCloudSyncStep = setCloudSyncStep;

export async function verifyAndApplyInviteCodeUI({ inviteCode = '' }: { inviteCode?: string } = {}): Promise<void> {
  const code = inviteCode.trim();
  updateCloudDialog('setup', { isCheckingInviteCode: true });
  const sync = getSyncService();

  try {
    const isValid = await (sync?.verifyInviteCodeRemote
      ? sync.verifyInviteCodeRemote(code)
      : Promise.resolve(sync?.validateInviteCode?.(code)));

    if (!isValid) {
      updateCloudDialog('setup', { isInviteCodeWrong: true });
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.invalidInviteCode') : 'Invalid invite code. Please verify your code or connect your own free Firebase project.', true);
      }
      return;
    }

    updateCloudDialog('setup', { isInviteCodeWrong: false });
    sync?.setInviteCode?.(code, true);
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.inviteCodeAccepted') : "Invite code accepted! Access to Etienne's Cloud Vault unlocked.");
    }
    const g = globalThis as CloudGlobal;
    const nextStep = g._cloudSyncSubMode || 'intent';
    g._cloudSyncSubMode = null;
    setCloudSyncStep(nextStep);
  } finally {
    updateCloudDialog('setup', { isCheckingInviteCode: false });
  }
}
winRec().verifyAndApplyInviteCodeUI = verifyAndApplyInviteCodeUI;

export function selectCloudSyncIntent(intent: 'connect' | 'create'): void {
  if (getSyncService()?.requiresInviteCode?.()) {
    setCloudSyncStep('invite', { subMode: intent });
    return;
  }
  setCloudSyncStep(intent);
}
winRec().selectCloudSyncIntent = selectCloudSyncIntent;

export function navigateCloudSyncStepBack(): void {
  const g = globalThis as CloudGlobal;
  if (g._cloudSyncCurrentStep === 'auth') {
    setCloudSyncStep('intent');
  } else if (g._cloudSyncCurrentStep === 'intent') {
    if (g._cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  } else if (g._cloudSyncCurrentStep === 'invite') {
    if (g._cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  }
}
winRec().navigateCloudSyncStepBack = navigateCloudSyncStepBack;

export function openCustomFirebaseConfigFromIntent(): void {
  setCloudSyncStep('config');
}
winRec().openCustomFirebaseConfigFromIntent = openCustomFirebaseConfigFromIntent;

export function saveCustomFirebaseConfigAndProceed({ configJson = '' }: { configJson?: string } = {}): void {
  if (!configJson.trim()) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseEmpty') : 'Please paste your Firebase configuration JSON', true);
    }
    return;
  }

  const sync = getSyncService();
  const parsed = sync?.parseFirebaseConfigString?.(configJson);
  if (!parsed || !parsed.apiKey) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseInvalid') : 'Invalid Firebase configuration. Must include apiKey and projectId.', true);
    }
    return;
  }

  const success = sync?.setCustomFirebaseConfig?.(parsed);
  if (success) {
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseSaved') : 'Custom Firebase configuration applied successfully!');
    }
    setCloudSyncStep('intent');
  }
}
winRec().saveCustomFirebaseConfigAndProceed = saveCustomFirebaseConfigAndProceed;

export function copyFirebaseGeminiPrompt(): void {
  const promptText = `I want to use Firebase Realtime Database and Firebase Authentication (Email/Password) for a private, zero-knowledge encrypted notes web app called Secretary.
Please guide me step by step:
1. Register a Web App in Project Settings and provide the firebaseConfig JSON.
2. Enable Email/Password provider under Authentication -> Sign-in method.
3. Create a Realtime Database and set the security rules so that only authenticated users can read and write their own data under "/users/{uid}":
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "$uid === auth.uid",
        ".write": "$uid === auth.uid"
      }
    }
  }
}`;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(promptText).catch(() => _fallbackCopyText(promptText));
  } else {
    _fallbackCopyText(promptText);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.geminiPromptCopiedToast') : 'AI setup prompt copied to clipboard!');
  }
}
winRec().copyFirebaseGeminiPrompt = copyFirebaseGeminiPrompt;

export function copyFirebaseSecurityRules(): void {
  const rulesText = JSON.stringify({
    rules: {
      users: {
        "$uid": {
          ".read": "$uid === auth.uid",
          ".write": "$uid === auth.uid"
        }
      }
    }
  }, null, 2);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(rulesText).catch(() => _fallbackCopyText(rulesText));
  } else {
    _fallbackCopyText(rulesText);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.rulesCopiedToast') : 'Firebase security rules copied to clipboard!');
  }
}
winRec().copyFirebaseSecurityRules = copyFirebaseSecurityRules;

export function switchSyncSetupTab(mode: CloudSetupTab | 'new'): void {
  clearCloudSyncDiagnosticError();

  const tab: CloudSetupTab = mode === 'new' ? 'signup' : mode;
  const { syncCode, isSyncCodeForLinking, tabSwitches } = getCloudDialog('setup');
  const patch: Partial<CloudSyncDialogsState['setup']> = { tab, tabSwitches: tabSwitches + 1 };
  if (tab === 'link') {
    Object.assign(patch, { syncCode: '', isSyncCodeForLinking: true });
  } else if (tab !== 'signin' && (!syncCode || isSyncCodeForLinking)) {
    Object.assign(patch, { syncCode: getSyncService()?.generateSyncCode?.() || syncCode, isSyncCodeForLinking: false });
  }
  updateCloudDialog('setup', patch);
}
winRec().switchSyncSetupTab = switchSyncSetupTab;

export function regenerateSetupSyncCode(): void {
  const syncCode = getSyncService()?.generateSyncCode?.();
  if (syncCode) updateCloudDialog('setup', { syncCode });
}
winRec().regenerateSetupSyncCode = regenerateSetupSyncCode;

export function copySetupSyncCode(): void {
  const code = String(getCloudDialog('setup').syncCode || '').trim();
  if (!code) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).catch(() => _fallbackCopyText(code));
  } else {
    _fallbackCopyText(code);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.syncCodeCopied') : 'Sync Code copied to clipboard');
  }
}
winRec().copySetupSyncCode = copySetupSyncCode;

export function copySyncCodeUI(): void {
  const syncCode = getCurrentSyncCode(getSyncService()?.getAuthUser?.());
  if (!syncCode) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.syncCodeNotSet') : 'No Sync Code found', true);
    }
    return;
  }
  const clean = String(syncCode).trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(clean).catch(() => _fallbackCopyText(clean));
  } else {
    _fallbackCopyText(clean);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.syncCodeCopied') : 'Sync Code copied to clipboard');
  }
}
winRec().copySyncCodeUI = copySyncCodeUI;

export async function copyPassphraseUI(): Promise<void> {
  const pass = await getSyncService()?.getActivePassphrase?.();
  if (!pass) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.passphraseUnavailable') : 'Passphrase is not available in memory. Please unlock vault.', true);
    }
    return;
  }
  const clean = typeof CryptoEngine?.cleanPassphrase === 'function' ? CryptoEngine.cleanPassphrase(pass) : String(pass).trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(clean).catch(() => _fallbackCopyText(clean));
  } else {
    _fallbackCopyText(clean);
  }
  if (typeof showToast === 'function') {
    showToast(typeof t === 'function' ? t('sync.passphraseCopied') : 'Master passphrase copied to clipboard');
  }
}
winRec().copyPassphraseUI = copyPassphraseUI;


export function installCloudSetupModule(): void {
  const cg = globalThis as CloudGlobal;
  cg._cloudSyncCurrentStep = 'intent';
  cg._cloudSyncSubMode = 'connect';
  cg._cloudSyncCameFromConfig = false;
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    getCloudDialog,
    updateCloudDialog,
    setCloudSyncValue,
    prepareCloudDialog,
    onCloudDialogClosed,
    checkPassphraseStorage,
    openCloudSyncModalOrPrefs,
    getCurrentSyncCode,
    updateCloudSyncUI,
    renderAppVersionBanner,
    dismissAppVersionBanner,
    _fallbackCopyText,
    copySetupPassphrase,
    clearCloudSyncDiagnosticError,
    showCloudSyncDiagnosticError,
    getCloudBackend,
    setCloudSyncStep,
    verifyAndApplyInviteCodeUI,
    selectCloudSyncIntent,
    navigateCloudSyncStepBack,
    openCustomFirebaseConfigFromIntent,
    saveCustomFirebaseConfigAndProceed,
    copyFirebaseGeminiPrompt,
    copyFirebaseSecurityRules,
    switchSyncSetupTab,
    regenerateSetupSyncCode,
    copySetupSyncCode,
    copySyncCodeUI,
    copyPassphraseUI,
    CLOUD_DIALOGS_WITH_SECRETS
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
