// @ts-nocheck
/**
 * Cloud sync setup dialog state, invite code, and version banner helpers.
 * Replaces legacy `js/app-cloud-setup.js`.
 */

// Cloud sync setup: status display, setup steps, and Firebase configuration.

// ── State of the cloud and account dialogs ──
// React renders it (src/store/cloudSyncDialogsStore.ts). It never contains a passphrase or password:
// the dialogs keep those themselves and pass them as arguments.

export function getCloudDialog(name) {
  return window.__secretaryCloudSyncDialogs?.get(name) || {};
}

export function updateCloudDialog(name, patch) {
  window.__secretaryCloudSyncDialogs?.update(name, patch);
}

export function setCloudSyncValue(key, value) {
  window.SecretaryUI?.cloudSync.set(key, value);
}

export const CLOUD_DIALOGS_WITH_SECRETS = {
  'modal-cloud-sync-setup': 'setup',
  'modal-cloud-sync-unlock': 'unlock',
  'modal-cloud-sync-password-rotate': 'rotate',
  'modal-cloud-link-email': 'linkEmail',
};

/** `openModal` calls this for every dialog that it opens. */
export function prepareCloudDialog(id) {
  const username = () => window.FirebaseSyncService?.getSyncCode() || 'Secretary Vault';
  if (id === 'modal-cloud-sync-setup') {
    globalThis._cloudSyncCameFromConfig = false;
    setCloudSyncValue('isCustomConfigOpen', false);
    setCloudSyncStep('intent'); // callers that want another step set it afterwards
    switchSyncSetupTab('signin');
    const { syncCode, isSyncCodeForLinking } = getCloudDialog('setup');
    if (!syncCode || isSyncCodeForLinking) {
      const sync = window.FirebaseSyncService;
      updateCloudDialog('setup', { syncCode: sync?.getSyncCode() || sync?.generateSyncCode() || '', isSyncCodeForLinking: false });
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
    setTimeout(() => document.getElementById('sync-unlock-passphrase')?.focus(), 60);
  } else if (id === 'modal-cloud-sync-password-rotate') {
    updateCloudDialog('rotate', { username: username(), error: '' });
    setTimeout(() => document.getElementById('sync-rotate-current-pass')?.focus(), 60);
  }
}

/** `closeModal` calls this for every dialog, also when the user closed it with Escape or a click beside it. */
export function onCloudDialogClosed(id) {
  const name = CLOUD_DIALOGS_WITH_SECRETS[id];
  if (name) window.__secretaryCloudSyncDialogs?.clearSecrets(name);
  if (id === 'modal-cloud-sync-unlock') answerPassphraseRequest(null);
  if (id === 'modal-sync-conflict-resolution') answerSyncConflict({ cancelled: true });
}

/** Hides "remember passphrase" in a dialog if the OS keychain is unavailable (e.g. plain browser). */
export async function checkPassphraseStorage(dialogName) {
  let isAvailable = false;
  try {
    isAvailable = Boolean(await window.FirebaseSyncService?.isPassphraseStorageAvailable());
  } catch (e) { /* not available */ }
  updateCloudDialog(dialogName, { isPassphraseStorageAvailable: isAvailable, ...(isAvailable ? {} : { isRemembered: false }) });
}

export function openCloudSyncModalOrPrefs() {
  const connectorStatus = (typeof StorageAPI !== 'undefined' && StorageAPI.getConnectorStatus) ? StorageAPI.getConnectorStatus() : null;
  if (connectorStatus && (connectorStatus.status === 'error' || connectorStatus.error)) {
    const errType = connectorStatus.error?.type;
    if (errType === 'permission') {
      if (typeof changeFolderFromPrefs === 'function') {
        changeFolderFromPrefs();
        return;
      }
    } else if (errType === 'auth') {
      if (typeof openModal === 'function') {
        openModal('modal-cloud-sync-unlock');
        return;
      }
    }
  }

  const isVirtual = Boolean(rootHandle?.isVirtual || rootHandle?.isDemo || rootHandle?.name === 'Demo Workspace (Sandbox)');
  if (!isVirtual && window.FirebaseSyncService?.state?.engine === 'firebase' && !window.FirebaseSyncService?.state?.isUnlocked) {
    if (typeof openModal === 'function') {
      openModal('modal-cloud-sync-unlock');
      return;
    }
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
export function getCurrentSyncCode(user) {
  const sync = window.FirebaseSyncService;
  const syncCode = (typeof sync?.getSyncCode === 'function' && sync.getSyncCode())
    || (typeof settings !== 'undefined' && settings?.vaultId);
  return syncCode || user?.uid || null;
}

export function updateCloudSyncUI(statusObj) {
  const status = statusObj || (typeof StorageAPI !== 'undefined' && StorageAPI.getConnectorStatus ? StorageAPI.getConnectorStatus() : (window.FirebaseSyncService && typeof window.FirebaseSyncService.getStatus === 'function' ? window.FirebaseSyncService.getStatus() : { status: 'disconnected', engine: window.FirebaseSyncService?.state?.engine || 'filesystem' }));
  const isFirebase = status.engine === 'firebase';
  const folderName = (typeof rootHandle !== 'undefined' && rootHandle?.name) || window.folderPath || (typeof settings !== 'undefined' && settings?.folder?.last) || 'Local Notes Folder';
  const notesCount = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.length : (status.notesCount || 0);
  const todosCount = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest.length : 0;
  const plannerCount = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents.length : 0;

  const user = (window.FirebaseSyncService && typeof window.FirebaseSyncService.getAuthUser === 'function')
    ? window.FirebaseSyncService.getAuthUser()
    : null;

  const syncCode = getCurrentSyncCode(user);

  const vaultUnlocked = !!window.FirebaseSyncService?.state?.isUnlocked;
  const lockedPlaceholder = vaultUnlocked
    ? '•••••••••••• (In Memory)'
    : (typeof t === 'function' ? t('sync.passphraseLockedPlaceholder') : '•••••••••••• (Locked)');

  const bridge = typeof window !== 'undefined' ? window.__secretaryAppChromeBridge : null;
  if (bridge && typeof bridge.syncCloudSyncUi === 'function') {
    bridge.syncCloudSyncUi({
      engine: status.engine || 'filesystem',
      status: status.status || 'disconnected',
      error: status.error || null,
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
      activePrefsTab: (typeof activePrefsTab !== 'undefined') ? activePrefsTab : 'general'
    });

    if (isFirebase && window.FirebaseSyncService?.getActivePassphrase) {
      window.FirebaseSyncService.getActivePassphrase().then(pass => {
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
window.updateCloudSyncUI = updateCloudSyncUI;

export function renderAppVersionBanner(vStatus) {
  window.__secretaryAppChromeBridge?.setVersionBanner?.(vStatus || null);
}
window.renderAppVersionBanner = renderAppVersionBanner;

export function dismissAppVersionBanner() {
  window.__secretaryAppChromeBridge?.dismissVersionBanner?.();
}
window.dismissAppVersionBanner = dismissAppVersionBanner;

export function _fallbackCopyText(text) {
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

export function copySetupPassphrase(pass) {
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
window.copySetupPassphrase = copySetupPassphrase;

globalThis._cloudSyncCurrentStep = 'intent';
globalThis._cloudSyncSubMode = 'connect';
globalThis._cloudSyncCameFromConfig = false;

export function clearCloudSyncDiagnosticError() {
  updateCloudDialog('setup', { error: null });
}
window.clearCloudSyncDiagnosticError = clearCloudSyncDiagnosticError;

/** @param {string} type 'auth', 'passphrase', 'syncCode' or 'network' */
export function showCloudSyncDiagnosticError(type, detail = '') {
  updateCloudDialog('setup', { error: { type, detail } });
}
window.showCloudSyncDiagnosticError = showCloudSyncDiagnosticError;

export function getCloudBackend() {
  const sync = window.FirebaseSyncService;
  const customCfg = sync?.getCustomFirebaseConfig?.();
  if (customCfg) return { isCustom: true, projectId: customCfg.projectId || '', invite: null };
  const invite = sync?.isEtienneFirebase?.() ? (sync.hasValidInviteCode?.() ? 'verified' : 'required') : null;
  return { isCustom: false, projectId: '', invite };
}

export function setCloudSyncStep(stepName, options = {}) {
  clearCloudSyncDiagnosticError();

  let targetStep = stepName;
  if (stepName === 'connect' || stepName === 'create') {
    targetStep = 'auth';
    globalThis._cloudSyncSubMode = stepName;
  } else if (stepName === 'invite') {
    if (options.subMode) {
      globalThis._cloudSyncSubMode = options.subMode;
    } else if (!options.preserveSubMode) {
      globalThis._cloudSyncSubMode = null;
    }
  } else if (stepName === 'intent' || stepName === 'config') {
    globalThis._cloudSyncSubMode = null;
  }

  globalThis._cloudSyncCurrentStep = targetStep;
  updateCloudDialog('setup', {
    step: targetStep,
    subMode: globalThis._cloudSyncSubMode,
    canGoBack: targetStep === 'auth' || (targetStep !== 'config' && globalThis._cloudSyncCameFromConfig),
    backend: getCloudBackend(),
  });

  if (targetStep === 'invite') {
    const inviteCode = getCloudDialog('setup').inviteCode || window.FirebaseSyncService?.getInviteCode?.() || '';
    updateCloudDialog('setup', { inviteCode, isInviteCodeWrong: false });
    setTimeout(() => document.getElementById('sync-invite-code-input')?.focus(), 100);
  } else if (targetStep === 'config') {
    globalThis._cloudSyncCameFromConfig = true;
    setCloudSyncValue('isCustomConfigOpen', true);
    setTimeout(() => document.getElementById('sync-custom-firebase-json')?.focus(), 100);
  } else if (targetStep === 'auth') {
    switchSyncSetupTab(options.tab || (globalThis._cloudSyncSubMode === 'connect' ? 'signin' : 'signup'));
  }
}
window.setCloudSyncStep = setCloudSyncStep;

export async function verifyAndApplyInviteCodeUI({ inviteCode = '' } = {}) {
  const code = inviteCode.trim();
  updateCloudDialog('setup', { isCheckingInviteCode: true });

  try {
    const isValid = await (window.FirebaseSyncService?.verifyInviteCodeRemote
      ? window.FirebaseSyncService.verifyInviteCodeRemote(code)
      : Promise.resolve(window.FirebaseSyncService?.validateInviteCode?.(code)));

    if (!isValid) {
      updateCloudDialog('setup', { isInviteCodeWrong: true });
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.invalidInviteCode') : 'Invalid invite code. Please verify your code or connect your own free Firebase project.', true);
      }
      return;
    }

    updateCloudDialog('setup', { isInviteCodeWrong: false });
    window.FirebaseSyncService?.setInviteCode?.(code, true);
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.inviteCodeAccepted') : "Invite code accepted! Access to Etienne's Cloud Vault unlocked.");
    }
    const nextStep = globalThis._cloudSyncSubMode || 'intent';
    globalThis._cloudSyncSubMode = null;
    setCloudSyncStep(nextStep);
  } finally {
    updateCloudDialog('setup', { isCheckingInviteCode: false });
  }
}
window.verifyAndApplyInviteCodeUI = verifyAndApplyInviteCodeUI;

export function selectCloudSyncIntent(intent) {
  if (window.FirebaseSyncService?.requiresInviteCode?.()) {
    setCloudSyncStep('invite', { subMode: intent });
    return;
  }
  setCloudSyncStep(intent);
}
window.selectCloudSyncIntent = selectCloudSyncIntent;

export function navigateCloudSyncStepBack() {
  if (globalThis._cloudSyncCurrentStep === 'auth') {
    setCloudSyncStep('intent');
  } else if (globalThis._cloudSyncCurrentStep === 'intent') {
    if (globalThis._cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  } else if (globalThis._cloudSyncCurrentStep === 'invite') {
    if (globalThis._cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  }
}
window.navigateCloudSyncStepBack = navigateCloudSyncStepBack;

export function openCustomFirebaseConfigFromIntent() {
  setCloudSyncStep('config');
}
window.openCustomFirebaseConfigFromIntent = openCustomFirebaseConfigFromIntent;

export function saveCustomFirebaseConfigAndProceed({ configJson = '' } = {}) {
  if (!configJson.trim()) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseEmpty') : 'Please paste your Firebase configuration JSON', true);
    }
    return;
  }

  const parsed = window.FirebaseSyncService?.parseFirebaseConfigString?.(configJson);
  if (!parsed || !parsed.apiKey) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseInvalid') : 'Invalid Firebase configuration. Must include apiKey and projectId.', true);
    }
    return;
  }

  const success = window.FirebaseSyncService.setCustomFirebaseConfig(parsed);
  if (success) {
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseSaved') : 'Custom Firebase configuration applied successfully!');
    }
    setCloudSyncStep('intent');
  }
}
window.saveCustomFirebaseConfigAndProceed = saveCustomFirebaseConfigAndProceed;

export function copyFirebaseGeminiPrompt() {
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
window.copyFirebaseGeminiPrompt = copyFirebaseGeminiPrompt;

export function copyFirebaseSecurityRules() {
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
window.copyFirebaseSecurityRules = copyFirebaseSecurityRules;

export function switchSyncSetupTab(mode) {
  clearCloudSyncDiagnosticError();

  const tab = mode === 'new' ? 'signup' : mode;
  const { syncCode, isSyncCodeForLinking, tabSwitches } = getCloudDialog('setup');
  const patch = { tab, tabSwitches: tabSwitches + 1 };
  if (tab === 'link') {
    Object.assign(patch, { syncCode: '', isSyncCodeForLinking: true });
  } else if (tab !== 'signin' && (!syncCode || isSyncCodeForLinking)) {
    Object.assign(patch, { syncCode: window.FirebaseSyncService?.generateSyncCode?.() || syncCode, isSyncCodeForLinking: false });
  }
  updateCloudDialog('setup', patch);
}
window.switchSyncSetupTab = switchSyncSetupTab;

export function regenerateSetupSyncCode() {
  const syncCode = window.FirebaseSyncService?.generateSyncCode?.();
  if (syncCode) updateCloudDialog('setup', { syncCode });
}
window.regenerateSetupSyncCode = regenerateSetupSyncCode;

export function copySetupSyncCode() {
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
window.copySetupSyncCode = copySetupSyncCode;

export function copySyncCodeUI() {
  const syncCode = getCurrentSyncCode(window.FirebaseSyncService?.getAuthUser?.());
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
window.copySyncCodeUI = copySyncCodeUI;

export async function copyPassphraseUI() {
  const pass = await window.FirebaseSyncService?.getActivePassphrase?.();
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
window.copyPassphraseUI = copyPassphraseUI;


export function installCloudSetupModule(): void {
  globalThis._cloudSyncCurrentStep = 'intent';
  globalThis._cloudSyncSubMode = 'connect';
  globalThis._cloudSyncCameFromConfig = false;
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
