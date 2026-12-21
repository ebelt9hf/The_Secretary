// Cloud sync setup: status display, setup steps, and Firebase configuration.

function openCloudSyncModalOrPrefs() {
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

function updateCloudSyncUI(statusObj) {
  const status = statusObj || (typeof StorageAPI !== 'undefined' && StorageAPI.getConnectorStatus ? StorageAPI.getConnectorStatus() : (window.FirebaseSyncService && typeof window.FirebaseSyncService.getStatus === 'function' ? window.FirebaseSyncService.getStatus() : { status: 'disconnected', engine: window.FirebaseSyncService?.state?.engine || 'filesystem' }));
  const isFirebase = status.engine === 'firebase';
  const folderName = (typeof rootHandle !== 'undefined' && rootHandle?.name) || window.folderPath || (typeof settings !== 'undefined' && settings?.folder?.last) || 'Local Notes Folder';
  const notesCount = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.length : (status.notesCount || 0);
  const todosCount = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest.length : 0;
  const plannerCount = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents.length : 0;

  const user = (window.FirebaseSyncService && typeof window.FirebaseSyncService.getAuthUser === 'function')
    ? window.FirebaseSyncService.getAuthUser()
    : null;

  let syncCode = (window.FirebaseSyncService && typeof window.FirebaseSyncService.getSyncCode === 'function')
    ? window.FirebaseSyncService.getSyncCode()
    : null;
  if (!syncCode && typeof settings !== 'undefined' && settings?.vaultId) {
    syncCode = settings.vaultId;
  }
  if (!syncCode && user && user.uid) {
    syncCode = user.uid;
  }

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
      syncCode: syncCode || null,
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

  refreshRememberPassphraseControl();
}
window.updateCloudSyncUI = updateCloudSyncUI;

function renderAppVersionBanner(vStatus) {
  window.__secretaryAppChromeBridge?.setVersionBanner?.(vStatus || null);
}
window.renderAppVersionBanner = renderAppVersionBanner;

function dismissAppVersionBanner() {
  window.__secretaryAppChromeBridge?.dismissVersionBanner?.();
}
window.dismissAppVersionBanner = dismissAppVersionBanner;

function updatePassphraseStrengthUI(passphrase) {
  const badge = document.getElementById('sync-setup-pass-badge');
  if (!badge) return;
  const evalResult = window.FirebaseSyncService?.evaluatePassphraseStrength
    ? window.FirebaseSyncService.evaluatePassphraseStrength(passphrase)
    : { score: (passphrase && passphrase.length >= 35) ? 'ultra' : 'acceptable', length: passphrase?.length || 0, textKey: 'sync.badgeUltraSecure' };

  let rawText = typeof t === 'function' ? t(evalResult.textKey) : evalResult.textKey;
  rawText = rawText.replace('{count}', String(evalResult.length));
  badge.textContent = rawText;

  if (evalResult.score === 'ultra') {
    badge.style.background = 'rgba(16, 185, 129, 0.15)';
    badge.style.color = '#10b981';
    badge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
  } else if (evalResult.score === 'strong') {
    badge.style.background = 'rgba(59, 130, 246, 0.15)';
    badge.style.color = '#3b82f6';
    badge.style.borderColor = 'rgba(59, 130, 246, 0.3)';
  } else if (evalResult.score === 'acceptable') {
    badge.style.background = 'rgba(245, 158, 11, 0.15)';
    badge.style.color = '#f59e0b';
    badge.style.borderColor = 'rgba(245, 158, 11, 0.3)';
  } else {
    badge.style.background = 'rgba(239, 68, 68, 0.15)';
    badge.style.color = '#ef4444';
    badge.style.borderColor = 'rgba(239, 68, 68, 0.3)';
  }
}
window.updatePassphraseStrengthUI = updatePassphraseStrengthUI;

function calculatePassphraseCrackTime(passphrase) {
  const valEl = document.getElementById('sync-crack-time-value');
  if (!valEl) return;
  const pass = String(passphrase || '').trim();
  let key = 'sync.crackTimeMillionsYears';
  let color = '#3b82f6';
  if (!pass || pass.length < 10) {
    key = 'sync.crackTimeTooShort';
    color = '#ef4444';
  } else if (pass.length < 25) {
    key = 'sync.crackTimeMillionsYears';
    color = '#3b82f6';
  } else {
    key = 'sync.crackTimeTrillionsYears';
    color = '#10b981';
  }
  valEl.textContent = typeof t === 'function' ? t(key) : key;
  valEl.style.color = color;
}
window.calculatePassphraseCrackTime = calculatePassphraseCrackTime;

function handleSetupPassphraseInput(value) {
  updatePassphraseStrengthUI(value);
  calculatePassphraseCrackTime(value);
}
window.handleSetupPassphraseInput = handleSetupPassphraseInput;

function regenerateSetupPassphrase() {
  const passInput = document.getElementById('sync-setup-passphrase');
  if (passInput && window.FirebaseSyncService?.generateDefaultPassphrase) {
    const newPass = window.FirebaseSyncService.generateDefaultPassphrase();
    passInput.value = newPass;
    updatePassphraseStrengthUI(newPass);
    calculatePassphraseCrackTime(newPass);
  }
}
window.regenerateSetupPassphrase = regenerateSetupPassphrase;

function _fallbackCopyText(text) {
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

function copySetupPassphrase() {
  const passInput = document.getElementById('sync-setup-passphrase');
  const pass = passInput?.value;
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

let _cloudSyncCurrentStep = 'intent';
let _cloudSyncSubMode = 'connect';
let _cloudSyncCameFromConfig = false;

function clearCloudSyncDiagnosticError() {
  const alertEl = document.getElementById('sync-connect-error-alert');
  if (alertEl) alertEl.style.display = 'none';
}
window.clearCloudSyncDiagnosticError = clearCloudSyncDiagnosticError;

function showCloudSyncDiagnosticError(type, detail = '') {
  const alertEl = document.getElementById('sync-connect-error-alert');
  const titleEl = document.getElementById('sync-connect-error-title');
  const descEl = document.getElementById('sync-connect-error-desc');
  const recoveryEl = document.getElementById('sync-connect-error-recovery');
  if (!alertEl || !titleEl || !descEl || !recoveryEl) return;

  let titleKey = 'sync.errorAuthTitle';
  let descKey = 'sync.errorAuthDesc';

  if (type === 'passphrase') {
    titleKey = 'sync.errorPassphraseTitle';
    descKey = 'sync.errorPassphraseDesc';
  } else if (type === 'syncCode') {
    titleKey = 'sync.errorSyncCodeTitle';
    descKey = 'sync.errorSyncCodeDesc';
  } else if (type === 'network') {
    titleKey = 'sync.errorNetworkTitle';
    descKey = 'sync.errorNetworkDesc';
  }

  titleEl.textContent = typeof t === 'function' ? t(titleKey) : titleKey;
  descEl.textContent = typeof t === 'function' ? t(descKey) : descKey;
  recoveryEl.textContent = (type !== 'passphrase' && detail && detail !== descEl.textContent) ? detail : '';

  alertEl.style.display = 'block';
}
window.showCloudSyncDiagnosticError = showCloudSyncDiagnosticError;

function setCloudSyncStep(stepName, options = {}) {
  clearCloudSyncDiagnosticError();

  const stepInvite = document.getElementById('sync-step-invite');
  const stepConfig = document.getElementById('sync-step-config');
  const stepIntent = document.getElementById('sync-step-intent');
  const stepAuth = document.getElementById('sync-step-auth');

  const backBtn = document.getElementById('btn-sync-step-back');
  const modalTitle = document.getElementById('sync-setup-modal-title');
  const modalDesc = document.getElementById('sync-setup-modal-desc');

  const backendBar = document.getElementById('sync-active-backend-bar');
  const backendName = document.getElementById('sync-active-backend-name');
  const inviteVerifiedBadge = document.getElementById('sync-invite-verified-badge');
  const inviteRequiredBadge = document.getElementById('sync-invite-required-badge');
  const changeBackendBtn = document.getElementById('btn-sync-change-backend');

  let targetStep = stepName;
  if (stepName === 'connect' || stepName === 'create') {
    targetStep = 'auth';
    _cloudSyncSubMode = stepName;
  } else if (stepName === 'invite') {
    if (options.subMode) {
      _cloudSyncSubMode = options.subMode;
    } else if (!options.preserveSubMode) {
      _cloudSyncSubMode = null;
    }
  } else if (stepName === 'intent' || stepName === 'config') {
    _cloudSyncSubMode = null;
  }

  _cloudSyncCurrentStep = targetStep;

  if (stepInvite) stepInvite.style.display = targetStep === 'invite' ? 'block' : 'none';
  if (stepConfig) stepConfig.style.display = targetStep === 'config' ? 'block' : 'none';
  if (stepIntent) stepIntent.style.display = targetStep === 'intent' ? 'block' : 'none';
  if (stepAuth) stepAuth.style.display = targetStep === 'auth' ? 'block' : 'none';

  const customCfg = window.FirebaseSyncService?.getCustomFirebaseConfig?.();
  if (backendBar) {
    if (targetStep === 'config') {
      backendBar.style.display = 'none';
    } else {
      backendBar.style.display = 'flex';
      if (backendName) {
        if (customCfg) {
          backendName.textContent = customCfg.projectId
            ? `Custom (${customCfg.projectId})`
            : (typeof t === 'function' ? t('sync.customFirebaseActive') : 'Custom Project');
        } else {
          backendName.textContent = typeof t === 'function'
            ? t('sync.customFirebaseStatusDefault')
            : "Etienne's Cloud Vault";
        }
      }
      if (inviteVerifiedBadge && inviteRequiredBadge) {
        if (!customCfg && window.FirebaseSyncService?.isEtienneFirebase?.()) {
          const hasInvite = !!window.FirebaseSyncService?.hasValidInviteCode?.();
          inviteVerifiedBadge.style.display = hasInvite ? 'inline-block' : 'none';
          inviteRequiredBadge.style.display = hasInvite ? 'none' : 'inline-block';
        } else {
          inviteVerifiedBadge.style.display = 'none';
          inviteRequiredBadge.style.display = 'none';
        }
      }
      if (changeBackendBtn) {
        changeBackendBtn.style.display = customCfg ? 'inline-flex' : 'none';
      }
    }
  }

  if (targetStep === 'invite') {
    if (modalTitle) modalTitle.textContent = typeof t === 'function' ? t('sync.inviteStepTitle') : "Etienne's Cloud Vault - Invite Code Required";
    if (modalDesc) modalDesc.textContent = typeof t === 'function' ? t('sync.inviteStepDesc') : "Access to Etienne's Managed Cloud Vault is limited to invited users. Enter your invite code below, or connect your own free Google Firebase project.";
    if (backBtn) {
      backBtn.style.display = _cloudSyncCameFromConfig ? 'inline-flex' : 'none';
    }
    const alertEl = document.getElementById('sync-invite-error-alert');
    if (alertEl) alertEl.style.display = 'none';
    const inviteInput = document.getElementById('sync-invite-code-input');
    if (inviteInput) {
      if (!inviteInput.value) {
        const stored = window.FirebaseSyncService?.getInviteCode?.();
        if (stored) inviteInput.value = stored;
      }
      setTimeout(() => inviteInput.focus(), 100);
    }
  } else if (targetStep === 'config') {
    _cloudSyncCameFromConfig = true;
    if (modalTitle) modalTitle.textContent = typeof t === 'function' ? t('sync.configStepTitle') : 'Configure Firebase Project';
    if (modalDesc) modalDesc.textContent = typeof t === 'function' ? t('sync.configStepDesc') : 'Paste your Firebase Web App configuration below to connect Secretary to your own Firebase project.';
    if (backBtn) backBtn.style.display = 'none';
    const textarea = document.getElementById('sync-custom-firebase-json');
    if (textarea) setTimeout(() => textarea.focus(), 100);
  } else if (targetStep === 'intent') {
    if (modalTitle) modalTitle.textContent = typeof t === 'function' ? t('sync.intentStepTitle') : 'Cloud Vault Setup';
    if (modalDesc) modalDesc.textContent = typeof t === 'function' ? t('sync.intentStepDesc') : 'Choose whether to connect to an existing account and encrypted vault, or create a new one.';
    if (backBtn) {
      backBtn.style.display = _cloudSyncCameFromConfig ? 'inline-flex' : 'none';
    }
  } else if (targetStep === 'auth') {
    if (backBtn) backBtn.style.display = 'inline-flex';

    const tabSignIn = document.getElementById('tab-sync-signin');
    const tabSignUp = document.getElementById('tab-sync-signup');
    const tabLink = document.getElementById('tab-sync-link');
    const tabGuest = document.getElementById('tab-sync-guest');

    const crackTimeDisplay = document.getElementById('sync-crack-time-display');
    const unrecoverableCard = document.getElementById('sync-passphrase-unrecoverable-card');
    const clarityCard = document.getElementById('sync-setup-pass-clarity-card');

    if (_cloudSyncSubMode === 'connect') {
      if (modalTitle) modalTitle.textContent = typeof t === 'function' ? t('sync.connectStepTitle') : 'Connect Existing Account';
      if (modalDesc) modalDesc.textContent = typeof t === 'function' ? t('sync.connectStepDesc') : 'Sign in or link an existing encrypted vault to sync your notes.';

      if (tabSignIn) tabSignIn.style.display = 'inline-block';
      if (tabLink) tabLink.style.display = 'inline-block';
      if (tabSignUp) tabSignUp.style.display = 'none';
      if (tabGuest) tabGuest.style.display = 'none';

      if (crackTimeDisplay) crackTimeDisplay.style.display = 'none';
      if (unrecoverableCard) unrecoverableCard.style.display = 'none';
      if (clarityCard) clarityCard.style.display = 'block';

      switchSyncSetupTab(options.tab || 'signin');
    } else {
      // 'create'
      if (modalTitle) modalTitle.textContent = typeof t === 'function' ? t('sync.createStepTitle') : 'Create New Account';
      if (modalDesc) modalDesc.textContent = typeof t === 'function' ? t('sync.createStepDesc') : 'Create a cloud account and generate your Zero-Knowledge Master Passphrase.';

      if (tabSignIn) tabSignIn.style.display = 'none';
      if (tabLink) tabLink.style.display = 'none';
      if (tabSignUp) tabSignUp.style.display = 'inline-block';
      if (tabGuest) tabGuest.style.display = 'inline-block';

      if (crackTimeDisplay) crackTimeDisplay.style.display = 'flex';
      if (unrecoverableCard) unrecoverableCard.style.display = 'block';
      if (clarityCard) clarityCard.style.display = 'none';

      switchSyncSetupTab(options.tab || 'signup');
      const passInput = document.getElementById('sync-setup-passphrase');
      if (passInput) calculatePassphraseCrackTime(passInput.value);
    }
  }
}
window.setCloudSyncStep = setCloudSyncStep;

async function verifyAndApplyInviteCodeUI() {
  const input = document.getElementById('sync-invite-code-input');
  const alertEl = document.getElementById('sync-invite-error-alert');
  const alertText = document.getElementById('sync-invite-error-text');
  const submitBtn = document.getElementById('btn-submit-invite-code');
  const code = (input?.value || '').trim();

  if (submitBtn) {
    submitBtn.disabled = true;
  }

  try {
    const isValid = await (window.FirebaseSyncService?.verifyInviteCodeRemote
      ? window.FirebaseSyncService.verifyInviteCodeRemote(code)
      : Promise.resolve(window.FirebaseSyncService?.validateInviteCode?.(code)));

    if (!isValid) {
      if (alertEl) {
        alertEl.style.display = 'block';
        if (alertText) {
          alertText.textContent = typeof t === 'function' ? t('sync.invalidInviteCode') : 'Invalid invite code. Please verify your code or connect your own free Firebase project.';
        }
      }
      if (typeof showToast === 'function') {
        showToast(typeof t === 'function' ? t('sync.invalidInviteCode') : 'Invalid invite code. Please verify your code or connect your own free Firebase project.', true);
      }
      return;
    }

    if (alertEl) alertEl.style.display = 'none';
    window.FirebaseSyncService?.setInviteCode?.(code, true);
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.inviteCodeAccepted') : "Invite code accepted! Access to Etienne's Cloud Vault unlocked.");
    }
    const nextStep = _cloudSyncSubMode || 'intent';
    _cloudSyncSubMode = null;
    setCloudSyncStep(nextStep);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
    }
  }
}
window.verifyAndApplyInviteCodeUI = verifyAndApplyInviteCodeUI;

function selectCloudSyncIntent(intent) {
  if (window.FirebaseSyncService?.requiresInviteCode?.()) {
    setCloudSyncStep('invite', { subMode: intent });
    return;
  }
  setCloudSyncStep(intent);
}
window.selectCloudSyncIntent = selectCloudSyncIntent;

function navigateCloudSyncStepBack() {
  if (_cloudSyncCurrentStep === 'auth') {
    setCloudSyncStep('intent');
  } else if (_cloudSyncCurrentStep === 'intent') {
    if (_cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  } else if (_cloudSyncCurrentStep === 'invite') {
    if (_cloudSyncCameFromConfig) {
      setCloudSyncStep('config');
    }
  }
}
window.navigateCloudSyncStepBack = navigateCloudSyncStepBack;

function openCustomFirebaseConfigFromIntent() {
  setCloudSyncStep('config');
}
window.openCustomFirebaseConfigFromIntent = openCustomFirebaseConfigFromIntent;

function saveCustomFirebaseConfigAndProceed() {
  const textarea = document.getElementById('sync-custom-firebase-json');
  if (!textarea || !textarea.value.trim()) {
    if (typeof showToast === 'function') {
      showToast(typeof t === 'function' ? t('sync.customFirebaseEmpty') : 'Please paste your Firebase configuration JSON', true);
    }
    return;
  }

  const parsed = window.FirebaseSyncService?.parseFirebaseConfigString?.(textarea.value);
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

function copyFirebaseGeminiPrompt() {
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

function copyFirebaseSecurityRules() {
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

function switchSyncSetupTab(mode) {
  clearCloudSyncDiagnosticError();

  const normMode = mode === 'new' ? 'signup' : mode;
  const isSignIn = normMode === 'signin';
  const isSignUp = normMode === 'signup';
  const isLink = normMode === 'link';
  const isGuest = normMode === 'guest';

  const tabSignIn = document.getElementById('tab-sync-signin');
  const tabSignUp = document.getElementById('tab-sync-signup');
  const tabLink = document.getElementById('tab-sync-link');
  const tabGuest = document.getElementById('tab-sync-guest');
  const tabNew = document.getElementById('tab-sync-new');

  const authFields = document.getElementById('sync-setup-auth-fields');
  const emailInput = document.getElementById('sync-setup-email');
  const authPassInput = document.getElementById('sync-setup-auth-password');
  const dummyUsername = document.getElementById('sync-setup-username');
  const forgotPassLink = document.getElementById('sync-setup-forgot-pass-link');
  const codeContainer = document.getElementById('sync-setup-code-container');
  const regenBtn = document.getElementById('btn-sync-setup-regen');
  const codeHint = document.getElementById('sync-setup-code-hint');
  const syncInput = document.getElementById('sync-setup-sync-code');
  const submitBtn = document.getElementById('btn-submit-cloud-sync');
  const passInput = document.getElementById('sync-setup-passphrase');
  const passRegenBtn = document.getElementById('btn-sync-setup-pass-regen');
  const passCopyBtn = document.getElementById('btn-sync-setup-pass-copy');
  const passClarityCard = document.getElementById('sync-setup-pass-clarity-card');
  const crackTimeDisplay = document.getElementById('sync-crack-time-display');
  const unrecoverableCard = document.getElementById('sync-passphrase-unrecoverable-card');
  const passHint = document.getElementById('sync-setup-pass-hint');
  const passVisibilityBtn = document.getElementById('btn-sync-setup-pass-visibility');

  if (dummyUsername) {
    dummyUsername.disabled = (isSignIn || isSignUp);
  }

  if (emailInput) {
    if (isSignIn || isSignUp) {
      emailInput.setAttribute('autocomplete', 'username');
    }
  }

  if (authPassInput) {
    if (isSignUp) {
      authPassInput.setAttribute('autocomplete', 'new-password');
    } else {
      authPassInput.setAttribute('autocomplete', 'current-password');
    }
  }

  const updateTabStyle = (el, active) => {
    if (!el) return;
    el.style.borderBottomColor = active ? 'var(--accent)' : 'transparent';
    el.style.color = active ? 'var(--accent)' : 'var(--text-muted)';
  };

  updateTabStyle(tabSignIn, isSignIn);
  updateTabStyle(tabSignUp, isSignUp);
  updateTabStyle(tabNew, isSignUp);
  updateTabStyle(tabLink, isLink);
  updateTabStyle(tabGuest, isGuest);

  if (authFields) authFields.style.display = (isSignIn || isSignUp) ? 'block' : 'none';
  if (forgotPassLink) forgotPassLink.style.display = isSignIn ? 'inline' : 'none';
  if (codeContainer) codeContainer.style.display = (isLink || isGuest) ? 'block' : 'none';
  if (regenBtn) regenBtn.style.display = (isSignUp || isGuest) ? 'inline-flex' : 'none';
  if (passRegenBtn) passRegenBtn.style.display = (isSignUp || isGuest) ? 'inline-flex' : 'none';
  if (passCopyBtn) passCopyBtn.style.display = (isSignUp || isGuest) ? 'inline-flex' : 'none';

  if (isSignUp || isGuest) {
    if (passClarityCard) passClarityCard.style.display = 'none';
    if (crackTimeDisplay) crackTimeDisplay.style.display = 'flex';
    if (unrecoverableCard) unrecoverableCard.style.display = 'block';
  } else {
    if (passClarityCard) passClarityCard.style.display = 'block';
    if (crackTimeDisplay) crackTimeDisplay.style.display = 'none';
    if (unrecoverableCard) unrecoverableCard.style.display = 'none';
  }

  if (syncInput) {
    if ((isSignUp || isGuest) && (!syncInput.value || syncInput.getAttribute('data-linked') === 'true')) {
      if (window.FirebaseSyncService?.generateSyncCode) {
        syncInput.value = window.FirebaseSyncService.generateSyncCode();
      }
      syncInput.removeAttribute('data-linked');
    } else if (isLink) {
      syncInput.value = '';
      syncInput.setAttribute('data-linked', 'true');
    }
  }

  if (passInput) {
    if (isSignUp || isGuest) {
      if (!passInput.value || passInput.getAttribute('data-linked') === 'true') {
        if (window.FirebaseSyncService?.generateDefaultPassphrase) {
          passInput.value = window.FirebaseSyncService.generateDefaultPassphrase();
        }
        passInput.removeAttribute('data-linked');
      }
      passInput.type = 'text';
      if (passVisibilityBtn) {
        passVisibilityBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
      }
    } else {
      passInput.value = '';
      passInput.setAttribute('data-linked', 'true');
      passInput.type = 'password';
      if (passVisibilityBtn) {
        passVisibilityBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
      }
    }
    updatePassphraseStrengthUI(passInput.value);
    calculatePassphraseCrackTime(passInput.value);
  }

  if (passHint) {
    if (isSignIn) {
      passHint.textContent = typeof t === 'function' ? t('sync.passphraseSignInHelp') : 'Enter the master passphrase configured for your vault to decrypt your notes.';
    } else if (isSignUp || isGuest) {
      passHint.textContent = typeof t === 'function' ? t('sync.passphraseHint') : 'Minimum 10 characters. Required to decrypt notes on other devices.';
    } else {
      passHint.textContent = typeof t === 'function' ? t('sync.passphraseLinkHelp') : 'Enter the master passphrase configured on your other device to decrypt your notes.';
    }
  }

  if (codeHint) {
    if (isLink) {
      codeHint.textContent = typeof t === 'function' ? t('sync.tabLinkVaultTooltip') : 'Connect to an existing vault using a sync code and passphrase';
    } else {
      codeHint.textContent = typeof t === 'function' ? t('sync.syncCodeHelp') : 'Enter this Sync Code and your Master Passphrase on any other computer to synchronize your notes.';
    }
  }

  if (submitBtn) {
    submitBtn.setAttribute('data-mode', normMode);
    if (isSignIn) {
      submitBtn.textContent = typeof t === 'function' ? t('sync.signInAndSyncBtn') : 'Sign In & Sync';
      submitBtn.title = typeof t === 'function' ? t('sync.signInAndSyncBtnTooltip') : 'Sign in with email and connect your encrypted vault';
    } else if (isSignUp) {
      submitBtn.textContent = typeof t === 'function' ? t('sync.createAccountAndSyncBtn') : 'Create Account & Sync';
      submitBtn.title = typeof t === 'function' ? t('sync.createAccountAndSyncBtnTooltip') : 'Create account and initialize zero-knowledge encrypted vault';
    } else if (isLink) {
      submitBtn.textContent = typeof t === 'function' ? t('sync.linkVaultBtn') : 'Link & Sync Notes';
      submitBtn.title = typeof t === 'function' ? t('sync.linkVaultBtnTooltip') : 'Connect to existing vault';
    } else {
      submitBtn.textContent = typeof t === 'function' ? t('sync.enableSyncBtn') : 'Enable Sync';
      submitBtn.title = typeof t === 'function' ? t('sync.enableSyncBtnTooltip') : 'Initialize zero-knowledge encryption and enable sync';
    }
  }
}
window.switchSyncSetupTab = switchSyncSetupTab;

function regenerateSetupSyncCode() {
  const syncInput = document.getElementById('sync-setup-sync-code');
  if (syncInput && window.FirebaseSyncService?.generateSyncCode) {
    syncInput.value = window.FirebaseSyncService.generateSyncCode();
  }
}
window.regenerateSetupSyncCode = regenerateSetupSyncCode;

function copySetupSyncCode() {
  const syncInput = document.getElementById('sync-setup-sync-code');
  const code = syncInput?.value ? String(syncInput.value).trim() : '';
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

function copySyncCodeUI() {
  const syncCodeInput = document.getElementById('prefs-sync-code-input');
  let syncCode = window.FirebaseSyncService ? window.FirebaseSyncService.getSyncCode() : null;
  if (!syncCode && syncCodeInput && syncCodeInput.value && !syncCodeInput.value.includes('Not') && !syncCodeInput.value.includes('•')) {
    syncCode = syncCodeInput.value;
  }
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

async function copyPassphraseUI() {
  const input = document.getElementById('prefs-sync-pass-input');
  let pass = input?.value || '';
  if (!pass || pass.startsWith('••••')) {
    if (window.FirebaseSyncService?.getActivePassphrase) {
      pass = await window.FirebaseSyncService.getActivePassphrase();
    }
  }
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

async function togglePassphraseVisibilityUI() {
  const input = document.getElementById('prefs-sync-pass-input');
  const btn = document.getElementById('btn-prefs-sync-pass-visibility');
  if (!input) return;
  const isPass = input.type === 'password';
  if (isPass) {
    if (!input.value || input.value.startsWith('••••')) {
      if (window.FirebaseSyncService?.getActivePassphrase) {
        const p = await window.FirebaseSyncService.getActivePassphrase();
        if (p) input.value = p;
      }
    }
    input.type = 'text';
    if (btn) {
      btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    }
  } else {
    input.type = 'password';
    if (btn) {
      btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    }
  }
}
window.togglePassphraseVisibilityUI = togglePassphraseVisibilityUI;
