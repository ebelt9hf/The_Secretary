import React, { useLayoutEffect, useRef } from 'react';
import { useI18n } from '../../../bridge/useI18n';
import {
  AlertTriangleIcon,
  ChevronLeftIcon,
  ClockIcon,
  CloudIcon,
  CloudLockIcon,
  CopyIcon,
  LayersIcon,
  LockIcon,
  RefreshIcon,
  ShieldIcon,
} from '../../ui/Icons';
import { ModalHeader } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';
import { generateDefaultVaultPassphrase } from '../../../services/platformGateway';
import {
  getCloudDialogElementRef,
  updateCloudSyncDialog,
  useCloudSyncDialog,
  type CloudSetupDialogState,
  type CloudSetupTab,
} from '../../../store/cloudSyncDialogsStore';
import { closeAppModal } from '../../../store/modalStore';
import { cloudSyncRepository } from '../../../store/ui/cloudSyncRepository';
import { ratePassphrase, rateCrackTime } from './passphraseStrength';
import {
  RememberPassphraseCheckbox,
  SecretField,
  useSecretField,
  type SecretFieldState,
} from './SecretField';

/** i18n key and English fallback. */
type Text = readonly [key: string, fallback: string];

function getHeading({ step, subMode }: CloudSetupDialogState): { title: Text; desc: Text } {
  if (step === 'invite') {
    return {
      title: ['sync.inviteStepTitle', "Etienne's Cloud Vault - Invite Code Required"],
      desc: [
        'sync.inviteStepDesc',
        "You need an invite code once, to create your account. If you already have an account, go back and log in. You can also connect your own free Google Firebase project.",
      ],
    };
  }
  if (step === 'config') {
    return {
      title: ['sync.configStepTitle', 'Configure Firebase Project'],
      desc: [
        'sync.configStepDesc',
        'Paste your Firebase Web App configuration below to connect Secretary to your own Firebase project.',
      ],
    };
  }
  if (step === 'intent') {
    return {
      title: ['sync.intentStepTitle', 'Cloud Vault Setup'],
      desc: [
        'sync.intentStepDesc',
        'Choose whether to connect to an existing account and encrypted vault, or create a new one.',
      ],
    };
  }
  if (step === 'auth') {
    return subMode === 'connect'
      ? {
          title: ['sync.connectStepTitle', 'Log In'],
          desc: ['sync.connectStepDesc', 'Sign in or link an existing encrypted vault to sync your notes.'],
        }
      : {
          title: ['sync.createStepTitle', 'Create New Account'],
          desc: [
            'sync.createStepDesc',
            'Create a cloud account and generate your Zero-Knowledge Master Passphrase.',
          ],
        };
  }
  return {
    title: ['sync.setupTitle', 'Cloud Sync & E2EE Setup'],
    desc: [
      'sync.setupDesc',
      'Synchronize your notes securely across devices with Zero-Knowledge Client-Side Encryption (AES-256-GCM). Your master password never leaves your device.',
    ],
  };
}

const TAB_TEXTS: Record<CloudSetupTab, { passphraseHint: Text; submit: Text; submitTooltip: Text }> = {
  signin: {
    passphraseHint: [
      'sync.passphraseSignInHelp',
      'Enter the master passphrase configured for your vault to decrypt your notes.',
    ],
    submit: ['sync.signInAndSyncBtn', 'Sign In & Sync'],
    submitTooltip: [
      'sync.signInAndSyncBtnTooltip',
      'Sign in with email and connect your encrypted vault',
    ],
  },
  signup: {
    passphraseHint: [
      'sync.passphraseHint',
      'Minimum 10 characters. Required to decrypt notes on other devices.',
    ],
    submit: ['sync.createAccountAndSyncBtn', 'Create Account & Sync'],
    submitTooltip: [
      'sync.createAccountAndSyncBtnTooltip',
      'Create account and initialize zero-knowledge encrypted vault',
    ],
  },
  link: {
    passphraseHint: [
      'sync.passphraseLinkHelp',
      'Enter the master passphrase configured on your other device to decrypt your notes.',
    ],
    submit: ['sync.signInAndSyncBtn', 'Sign In & Sync'],
    submitTooltip: ['sync.methodSyncCodeTooltip', 'Log in with your invite code or vault ID and your passphrase'],
  },
  guest: {
    passphraseHint: [
      'sync.passphraseHint',
      'Minimum 10 characters. Required to decrypt notes on other devices.',
    ],
    submit: ['sync.createAccountAndSyncBtn', 'Create Account & Sync'],
    submitTooltip: [
      'sync.createAccountAndSyncBtnTooltip',
      'Create account and initialize zero-knowledge encrypted vault',
    ],
  },
};

/** Title and description per type of error. */
const ERROR_TEXTS: Record<string, readonly [titleKey: string, descKey: string]> = {
  auth: ['sync.errorAuthTitle', 'sync.errorAuthDesc'],
  passphrase: ['sync.errorPassphraseTitle', 'sync.errorPassphraseDesc'],
  loginRejected: ['sync.errorSyncCodeTitle', 'sync.vaultLoginRejected'],
  codeUsed: ['sync.errorSyncCodeTitle', 'sync.vaultCodeUsed'],
  network: ['sync.errorNetworkTitle', 'sync.errorNetworkDesc'],
};

const showIf = (isVisible: boolean, display: string): React.CSSProperties => ({
  display: isVisible ? display : 'none',
});

/**
 * The passphrase field. A tab for a new vault proposes a generated passphrase and shows it, unless the
 * user has already typed one there. A tab for an existing vault starts empty and hidden.
 */
function useSetupPassphrase({ closeCount, tab, tabSwitches }: CloudSetupDialogState): SecretFieldState {
  const field = useSecretField(closeCount);
  const { setValue, setVisible } = field;
  const isForExistingVault = useRef(false);
  useLayoutEffect(() => {
    if (tabSwitches === 0) return;
    if (tab === 'signup' || tab === 'guest') {
      const isReplaced = isForExistingVault.current;
      isForExistingVault.current = false;
      const proposed = generateDefaultVaultPassphrase();
      setValue((value) => (value && !isReplaced ? value : (proposed ?? value)));
      setVisible(true);
    } else {
      isForExistingVault.current = true;
      setValue('');
      setVisible(false);
    }
  }, [tab, tabSwitches, setValue, setVisible]);
  return field;
}

/** Cloud Sync / Firebase E2EE Onboarding & Setup Modal * */
export function CloudSyncSetupModal(): React.ReactElement {
  const { t } = useI18n();
  const dialog = useCloudSyncDialog('setup');
  const email = cloudSyncRepository.useValue('setupEmail');
  const configJson = cloudSyncRepository.useValue('customConfigJson');
  const isConfigOpen = cloudSyncRepository.useValue('isCustomConfigOpen');
  const passphrase = useSetupPassphrase(dialog);
  const accountPassword = useSecretField(dialog.closeCount);

  const { step, tab, backend, error } = dialog;
  const heading = getHeading(dialog);
  const texts = TAB_TEXTS[tab];
  const isEmailTab = tab === 'signin' || tab === 'signup';
  const isNewVaultTab = tab === 'signup' || tab === 'guest';
  const isConnecting = dialog.subMode === 'connect';
  const strength = ratePassphrase(passphrase.value);
  const crackTime = rateCrackTime(passphrase.value);
  const [errorTitleKey, errorDescKey] = ERROR_TEXTS[error?.type || 'auth'] || ERROR_TEXTS.auth;
  const errorDesc = t(errorDescKey);
  const tabStyle = (value: CloudSetupTab, isVisible: boolean): React.CSSProperties => ({
    display: isVisible ? 'inline-block' : 'none',
    padding: '6px 12px',
    border: 'none',
    background: 'none',
    fontWeight: 600,
    cursor: 'pointer',
    borderBottom: `2px solid ${tab === value ? 'var(--accent)' : 'transparent'}`,
    color: tab === value ? 'var(--accent)' : 'var(--text-muted)',
  });
  const backendName = !backend.isCustom
    ? t('sync.customFirebaseStatusDefault', "Etienne's Cloud Vault")
    : backend.projectId
      ? `Custom (${backend.projectId})`
      : t('sync.customFirebaseActive', 'Custom Project');
  // In this app's cloud the invite code is the login, in an own Firebase project a generated ID
  const isManaged = backend.invite !== null;
  const isInviteCodeShown = isManaged && tab === 'guest';
  const codeLabel: Text = isManaged ? ['sync.inviteCodeLabel', 'Invite Code'] : ['sync.syncCodeLabel', 'Vault ID'];
  const checkInviteCode = () => window.verifyAndApplyInviteCodeUI?.({ inviteCode: dialog.inviteCode });

  return (
    <Modal
      slotId="modal-cloud-sync-setup"
      className="sync-modal-multi-step"
      dataAttrs={{ 'data-react-modal': 'true' }}
      style={{
          maxWidth: '620px',
          width: '94%',
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.38)',
          padding: '1.5rem 1.8rem',
        }}
    >
      {/* Header row with title & close icon */}
      <ModalHeader
        alignCenter
        style={{ marginBottom: '12px' }}
        leftSlot={
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-sync-step-back"
            onClick={() => window.navigateCloudSyncStepBack?.()}
            style={{
              ...showIf(dialog.canGoBack, 'inline-flex'),
              padding: '4px 8px',
              fontSize: 'var(--font-size-small)',
              alignItems: 'center',
              gap: '4px',
              borderRadius: 'var(--radius-sm)',
            }}
            title={t('sync.backBtnTooltip', 'Go back to previous step')}
            data-i18n-title="sync.backBtnTooltip"
          >
            <ChevronLeftIcon size={14} strokeWidth={2.5} />
            <span id="btn-sync-step-back-text" data-i18n="sync.backBtn">
              {t('sync.backBtn', 'Back')}
            </span>
          </button>
        }
        icon={<CloudLockIcon size={18} />}
        title={t(...heading.title)}
        titleId="sync-setup-modal-title"
        titleI18n={heading.title[0]}
        onClose={() => closeAppModal('modal-cloud-sync-setup')}
      />

      {/* Active Backend Indicator */}
      <div
        id="sync-active-backend-bar"
        style={{
          ...showIf(step !== null && step !== 'config', 'flex'),
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '5px 10px',
          marginBottom: '12px',
          borderRadius: 'var(--radius-md)',
          background: 'var(--card-bg-alt)',
          border: '1px solid var(--card-border)',
          fontSize: 'var(--font-size-caption)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
          <LayersIcon size={13} />
          <span data-i18n="sync.activeBackendLabel">
            {t('sync.activeBackendLabel', 'Active Backend:')}
          </span>
          <strong
            id="sync-active-backend-name"
            style={{ color: 'var(--text)', fontWeight: 600 }}
          >
            {backendName}
          </strong>
          <span
            id="sync-invite-verified-badge"
            style={{
              ...showIf(backend.invite === 'verified', 'inline-block'),
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16,185,129,0.15)',
              color: 'var(--color-success-text)',
              fontWeight: 600,
            }}
            data-i18n="sync.inviteVerifiedBadge"
          >
            {t('sync.inviteVerifiedBadge', 'Invite Verified')}
          </span>
          <span
            id="sync-invite-required-badge"
            style={{
              ...showIf(backend.invite === 'required' && step === 'invite', 'inline-block'),
              fontSize: 'var(--font-size-micro)',
              padding: '1px 6px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245,158,11,0.15)',
              color: 'var(--color-warning-text)',
              fontWeight: 600,
            }}
            data-i18n="sync.inviteRequiredBadge"
          >
            {t('sync.inviteRequiredBadge', 'Invite Required')}
          </span>
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          id="btn-sync-change-backend"
          onClick={() => window.openCustomFirebaseConfigFromIntent?.()}
          style={{ ...showIf(backend.isCustom, 'inline-flex'), padding: '2px 8px', fontSize: 'var(--font-size-caption)' }}
          title={t('sync.editProjectTooltip', 'Change Firebase project configuration')}
          data-i18n-title="sync.editProjectTooltip"
          data-i18n="sync.editProjectBtn"
        >
          {t('sync.editProjectBtn', 'Change')}
        </button>
      </div>

      <p
        id="sync-setup-modal-desc"
        style={{
          margin: '0 0 12px 0',
          fontSize: 'var(--font-size-small)',
          color: 'var(--text-muted)',
          lineHeight: 1.45,
        }}
        data-i18n={heading.desc[0]}
      >
        {t(...heading.desc)}
      </p>

      {/* STEP 0: Etienne's Firebase Invite Code View */}
      <div id="sync-step-invite" className="sync-step-view" style={showIf(step === 'invite', 'block')}>
        <div
          style={{
            margin: '0 0 14px 0',
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'color-mix(in srgb, var(--accent) 7%, var(--card-bg))',
            border: '1px solid color-mix(in srgb, var(--accent) 22%, transparent)',
            fontSize: 'var(--font-size-small)',
            lineHeight: 1.45,
            color: 'var(--text)',
          }}
        >
          <div
            style={{
              fontWeight: 700,
              color: 'var(--accent-text)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '4px',
            }}
          >
            <CloudIcon size={16} />
            <span data-i18n="sync.inviteCalloutTitle">
              {t('sync.inviteCalloutTitle', 'Limited Access · Invite Code Required')}
            </span>
          </div>
          <div
            style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
            data-i18n="sync.inviteCalloutDesc"
          >
            {t(
              'sync.inviteCalloutDesc',
              "To prevent server overload during early access, Etienne's cloud infrastructure requires an invite code. Anyone can still use cloud sync by connecting their own free Firebase project.",
            )}
          </div>
        </div>

        {/* In-Modal Invite Error Box */}
        <div
          id="sync-invite-error-alert"
          style={{
            ...showIf(dialog.inviteCodeErrorKey !== null, 'block'),
            marginBottom: '12px',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--font-size-caption)',
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.3)',
            color: 'var(--color-danger-text)',
          }}
        >
          <span id="sync-invite-error-text">
            {dialog.inviteCodeErrorKey && t(dialog.inviteCodeErrorKey)}
          </span>
        </div>

        <div className="form-field" style={{ marginBottom: '14px' }}>
          <label
            htmlFor="sync-invite-code-input"
            style={{
              display: 'block',
              fontWeight: 600,
              fontSize: 'var(--font-size-small)',
              marginBottom: '4px',
              color: 'var(--text)',
            }}
            data-i18n="sync.inviteCodeLabel"
          >
            {t('sync.inviteCodeLabel', 'Invite Code')}
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              id="sync-invite-code-input"
              name="sync-invite-code-input"
              ref={getCloudDialogElementRef('sync-invite-code-input')}
              type="text"
              value={dialog.inviteCode}
              onChange={(e) => updateCloudSyncDialog('setup', { inviteCode: e.target.value })}
              className="prefs-input"
              style={{
                flex: 1,
                fontFamily: 'monospace',
                fontWeight: 600,
                fontSize: 'var(--font-size-ui)',
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
              placeholder={t('sync.inviteCodePlaceholder', 'e.g. ABCD-1234-EFGH')}
              title={t('sync.inviteCodeTooltip', 'Enter the invite code provided by Etienne')}
              data-i18n-title="sync.inviteCodeTooltip"
              data-i18n-placeholder="sync.inviteCodePlaceholder"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  checkInviteCode();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              id="btn-submit-invite-code"
              disabled={dialog.isCheckingInviteCode}
              onClick={checkInviteCode}
              style={{ padding: '6px 14px', fontSize: 'var(--font-size-small)', fontWeight: 600 }}
              title={t(
                'sync.verifyInviteTooltip',
                "Verify this invite code and unlock access to Etienne's Cloud Vault",
              )}
              data-i18n-title="sync.verifyInviteTooltip"
              data-i18n="sync.verifyInviteBtn"
            >
              {t('sync.verifyInviteBtn', 'Continue')}
            </button>
          </div>
          <small
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--font-size-caption)',
              marginTop: '3px',
              display: 'block',
            }}
            data-i18n="sync.inviteCodeHelp"
          >
            {t(
              'sync.inviteCodeHelp',
              'Have an invite code from Etienne? Enter it to get immediate cloud synchronization access.',
            )}
          </small>
        </div>

        <div
          style={{
            paddingTop: '10px',
            borderTop: '1px solid var(--card-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-invite-use-custom-firebase"
            onClick={() => window.openCustomFirebaseSetupFromLanding?.()}
            style={{ fontSize: 'var(--font-size-caption)' }}
            title={t(
              'sync.connectOwnInsteadTooltip',
              'Switch to configuring your own free Google Firebase project without any invite code',
            )}
            data-i18n-title="sync.connectOwnInsteadTooltip"
            data-i18n="sync.connectOwnInsteadBtn"
          >
            {t('sync.connectOwnInsteadBtn', 'No invite code? Connect Own Firebase')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => closeAppModal('modal-cloud-sync-setup')}
            style={{ fontSize: 'var(--font-size-caption)' }}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Close this dialog')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
        </div>
      </div>

      {/* STEP 1: Custom Firebase Project Configuration View */}
      <div id="sync-step-config" className="sync-step-view" style={showIf(step === 'config', 'block')}>
        {/* Backward compatibility wrappers */}
        <button
          type="button"
          style={{ display: 'none' }}
          id="btn-toggle-custom-firebase"
          onClick={() => window.toggleCustomFirebaseSetupUI?.()}
          aria-hidden="true"
          title={t('sync.customFirebaseStatusDefault', 'Toggle custom Firebase configuration')}
        />
        <span
          id="sync-custom-firebase-status-pill"
          style={{
            display: 'none',
            background: backend.isCustom ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.12)',
            color: backend.isCustom ? 'var(--color-success-text)' : '#3b82f6',
          }}
        >
          {backendName}
        </span>

        <div
          id="sync-custom-firebase-body"
          style={{ ...showIf(isConfigOpen, 'block'), fontSize: 'var(--font-size-caption)' }}
        >
          {/* Setup Guide with AI Assistant */}
          <div
            style={{
              margin: '0 0 10px 0',
              padding: '9px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, var(--accent) 6%, var(--card-bg))',
              border: '1px solid color-mix(in srgb, var(--accent) 18%, transparent)',
              fontSize: 'var(--font-size-caption)',
              lineHeight: 1.45,
              color: 'var(--text)',
            }}
          >
            <div
              style={{
                fontWeight: 700,
                marginBottom: '4px',
                color: 'var(--accent-text)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span data-i18n="sync.firebaseGuideLink">
                {t('sync.firebaseGuideLink', 'Firebase Setup Guide')}
              </span>
              <a
                href="https://console.firebase.google.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: 'var(--accent-text)',
                  textDecoration: 'none',
                  fontSize: 'var(--font-size-caption)',
                  fontWeight: 600,
                }}
                title={t(
                  'sync.openFirebaseConsoleTooltip',
                  'Open Firebase Console in browser to create a free project',
                )}
                data-i18n-title="sync.openFirebaseConsoleTooltip"
                data-i18n="sync.openFirebaseConsole"
              >
                {t('sync.openFirebaseConsole', 'Open Firebase Console ↗')}
              </a>
            </div>
            <div
              style={{ color: 'var(--text-muted)', marginBottom: '2px' }}
              data-i18n="sync.firebaseGuideStep1"
            >
              {t(
                'sync.firebaseGuideStep1',
                '1. Create a free project in Firebase Console (Spark tier, 100% free).',
              )}
            </div>
            <div
              style={{ color: 'var(--text-muted)', marginBottom: '2px' }}
              data-i18n="sync.firebaseGuideStep2"
            >
              {t(
                'sync.firebaseGuideStep2',
                '2. Go to Project Settings -> General -> Your apps and register a Web App (</> icon).',
              )}
            </div>
            <div
              style={{ color: 'var(--text-muted)', marginBottom: '2px' }}
              data-i18n="sync.firebaseGuideStep3"
            >
              {t(
                'sync.firebaseGuideStep3',
                '3. Enable Email/Password in Authentication and create a Realtime Database.',
              )}
            </div>
            <div
              style={{ color: 'var(--text-muted)', marginBottom: '6px' }}
              data-i18n="sync.firebaseGuideStep4"
            >
              {t(
                'sync.firebaseGuideStep4',
                '4. Copy the firebaseConfig configuration object and paste it into the box below.',
              )}
            </div>

            {/* AI Assistant Setup Prompt Helper */}
            <div
              style={{
                marginTop: '6px',
                paddingTop: '6px',
                borderTop: '1px dashed color-mix(in srgb, var(--accent) 20%, transparent)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{ color: 'var(--text)', fontSize: 'var(--font-size-caption)' }}
                data-i18n="sync.geminiAssistantHint"
              >
                {t(
                  'sync.geminiAssistantHint',
                  'Need help? Ask Gemini in Firebase Console or your AI assistant to set up your project.',
                )}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-copy-firebase-gemini-prompt"
                onClick={() => window.copyFirebaseGeminiPrompt?.()}
                style={{
                  padding: '3px 8px',
                  fontSize: 'var(--font-size-caption)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
                title={t(
                  'sync.copyGeminiPromptTooltip',
                  'Copy a ready-made prompt for Gemini in Firebase Console to configure Web App and Realtime DB rules',
                )}
                data-i18n-title="sync.copyGeminiPromptTooltip"
              >
                <CopyIcon size={12} />
                <span data-i18n="sync.copyGeminiPromptBtn">
                  {t('sync.copyGeminiPromptBtn', 'Copy AI Setup Prompt')}
                </span>
              </button>
            </div>
          </div>

          <label
            htmlFor="sync-custom-firebase-json"
            style={{
              display: 'block',
              fontWeight: 600,
              fontSize: 'var(--font-size-small)',
              marginBottom: '4px',
              color: 'var(--text)',
            }}
            data-i18n="sync.customFirebaseJsonTooltip"
          >
            {t('sync.customFirebaseJsonTooltip', 'Firebase Web App Config JSON')}
          </label>
          <textarea
            id="sync-custom-firebase-json"
            name="sync-custom-firebase-json"
            ref={getCloudDialogElementRef('sync-custom-firebase-json')}
            value={configJson}
            onChange={(e) => cloudSyncRepository.set('customConfigJson', e.target.value)}
            className="prefs-input"
            style={{
              width: '100%',
              height: '75px',
              fontFamily: 'monospace',
              fontSize: 'var(--font-size-caption)',
              resize: 'vertical',
              marginBottom: '8px',
            }}
            placeholder={t(
              'sync.customFirebaseJsonPlaceholder',
              '{ "apiKey": "AIza...", "projectId": "my-vault-123", "databaseURL": "https://..." }',
            )}
            title={t('sync.customFirebaseJsonTooltip', 'Paste Firebase Web App config JSON here')}
            data-i18n-title="sync.customFirebaseJsonTooltip"
            data-i18n-placeholder="sync.customFirebaseJsonPlaceholder"
          />

          {/* Realtime DB Rules Snippet Helper */}
          <div
            style={{
              marginBottom: '12px',
              padding: '7px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              fontSize: 'var(--font-size-caption)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '4px',
              }}
            >
              <span
                style={{ fontWeight: 600, color: 'var(--text)' }}
                data-i18n="sync.databaseRulesLabel"
              >
                {t('sync.databaseRulesLabel', 'Realtime Database Security Rules')}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-copy-firebase-rules"
                onClick={() => window.copyFirebaseSecurityRules?.()}
                style={{ padding: '2px 6px', fontSize: 'var(--font-size-micro)' }}
                title={t(
                  'sync.copyRulesTooltip',
                  'Copy recommended security rules for Firebase Realtime Database',
                )}
                data-i18n-title="sync.copyRulesTooltip"
                data-i18n="sync.copyRulesBtn"
              >
                {t('sync.copyRulesBtn', 'Copy Rules')}
              </button>
            </div>
            <code
              style={{
                display: 'block',
                fontFamily: 'monospace',
                fontSize: 'var(--font-size-micro)',
                color: 'var(--text-muted)',
                background: 'rgba(0,0,0,0.15)',
                padding: '4px 6px',
                borderRadius: 'var(--radius-xs)',
                overflowX: 'auto',
                whiteSpace: 'pre',
              }}
            >
              {
                '{ "rules": { "users": { "$uid": { ".read": "$uid === auth.uid", ".write": "$uid === auth.uid" } } } }'
              }
            </code>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.resetCustomFirebaseConfigUI?.()}
              style={{ padding: '5px 10px', fontSize: 'var(--font-size-caption)' }}
              title={t(
                'sync.resetDefaultFirebaseTooltip',
                "Reset to Etienne's Firebase project",
              )}
              data-i18n-title="sync.resetDefaultFirebaseTooltip"
              data-i18n="sync.resetDefaultFirebaseBtn"
            >
              {t('sync.resetDefaultFirebaseBtn', 'Reset to Default')}
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => closeAppModal('modal-cloud-sync-setup')}
                style={{ padding: '5px 10px', fontSize: 'var(--font-size-caption)' }}
                data-i18n="common.cancel"
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Close this dialog')}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                id="btn-save-custom-firebase-step"
                onClick={() => window.saveCustomFirebaseConfigAndProceed?.({ configJson })}
                style={{ padding: '5px 12px', fontSize: 'var(--font-size-caption)', fontWeight: 600 }}
                title={t(
                  'sync.applyAndContinueTooltip',
                  'Save custom Firebase configuration and proceed to account setup',
                )}
                data-i18n-title="sync.applyAndContinueTooltip"
                data-i18n="sync.applyAndContinueBtn"
              >
                {t('sync.applyAndContinueBtn', 'Apply & Continue →')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STEP 2: Account Intent Selection View */}
      <div id="sync-step-intent" className="sync-step-view" style={showIf(step === 'intent', 'block')}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          {/* Option A: Connect Existing Account */}
          <div
            className="sync-intent-card"
            id="card-intent-existing"
            onClick={() => window.selectCloudSyncIntent?.('connect')}
            style={{
              padding: '16px 14px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--card-border)',
              background: 'var(--card-bg-alt)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(59,130,246,0.12)',
                  color: '#3b82f6',
                  marginBottom: '10px',
                }}
              >
                <LockIcon size={20} />
              </div>
              <h3
                style={{
                  margin: '0 0 6px 0',
                  fontSize: 'var(--font-size-body)',
                  fontWeight: 600,
                  color: 'var(--text)',
                }}
                data-i18n="sync.intentExistingTitle"
              >
                {t('sync.intentExistingTitle', 'Log In')}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  lineHeight: 1.4,
                }}
                data-i18n="sync.intentExistingDesc"
              >
                {t(
                  'sync.intentExistingDesc',
                  'Sign in to your cloud account or link this computer to an existing vault.',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                marginTop: '14px',
                width: '100%',
                justifyContent: 'center',
                fontWeight: 600,
                fontSize: 'var(--font-size-small)',
              }}
              title={t(
                'sync.intentExistingTooltip',
                'Log in with email, Google, or your code and passphrase',
              )}
              data-i18n-title="sync.intentExistingTooltip"
              data-i18n="sync.intentExistingBtn"
            >
              {t('sync.intentExistingBtn', 'Log In')}
            </button>
          </div>

          {/* Option B: Create New Account */}
          <div
            className="sync-intent-card"
            id="card-intent-new"
            onClick={() => window.selectCloudSyncIntent?.('create')}
            style={{
              padding: '16px 14px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--card-border)',
              background: 'var(--card-bg-alt)',
              cursor: 'pointer',
              transition: 'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(16,185,129,0.12)',
                  color: 'var(--color-success-text)',
                  marginBottom: '10px',
                }}
              >
                <ShieldIcon size={20} />
              </div>
              <h3
                style={{
                  margin: '0 0 6px 0',
                  fontSize: 'var(--font-size-body)',
                  fontWeight: 600,
                  color: 'var(--text)',
                }}
                data-i18n="sync.intentNewTitle"
              >
                {t('sync.intentNewTitle', 'Create New Account')}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text-muted)',
                  lineHeight: 1.4,
                }}
                data-i18n="sync.intentNewDesc"
              >
                {t(
                  'sync.intentNewDesc',
                  'Set up a new encrypted cloud vault for your notes and tasks.',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{
                marginTop: '14px',
                width: '100%',
                justifyContent: 'center',
                fontWeight: 600,
                fontSize: 'var(--font-size-small)',
              }}
              title={t(
                'sync.intentNewTooltip',
                'Create a vault with email, Google, or simply a passphrase',
              )}
              data-i18n-title="sync.intentNewTooltip"
              data-i18n="sync.intentNewBtn"
            >
              {t('sync.intentNewBtn', 'Create New Account →')}
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: '6px',
            borderTop: '1px solid var(--card-border)',
          }}
        >
          <button
            type="button"
            className="btn"
            onClick={() => window.saveCloudSyncPromptDismissal?.()}
            data-i18n="sync.keepLocalOnly"
            data-i18n-title="sync.keepLocalOnlyTooltip"
            title={t(
              'sync.keepLocalOnlyTooltip',
              'Dismiss setup and continue storing notes in local files',
            )}
          >
            {t('sync.keepLocalOnly', 'Keep Local Only')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => closeAppModal('modal-cloud-sync-setup')}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Close this dialog')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
        </div>
      </div>

      {/* STEP 3: Authentication & Unlocking View */}
      <div id="sync-step-auth" className="sync-step-view" style={showIf(step === 'auth', 'block')}>
        <form
          id="form-cloud-sync-setup"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            window.submitCloudSyncSetup?.({
              mode: tab,
              email,
              accountPassword: accountPassword.value,
              passphrase: passphrase.value,
              syncCode: dialog.syncCode,
              customConfigJson: configJson,
              isRemembered: dialog.isRemembered,
              isNotShownAgain: dialog.isNotShownAgain,
            });
          }}
          style={{ margin: 0 }}
        >
          {/* Method Selector Pills / Tabs */}
          <div
            id="sync-method-selector-wrap"
            style={{
              display: 'flex',
              borderBottom: '1px solid var(--card-border)',
              marginBottom: '12px',
              gap: '4px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-signin"
              onClick={() => window.switchSyncSetupTab?.('signin')}
              style={tabStyle('signin', isConnecting)}
              data-i18n="sync.methodEmail"
              title={t(
                'sync.methodEmailTooltip',
                'Authenticate using email address and account password',
              )}
              data-i18n-title="sync.methodEmailTooltip"
            >
              {t('sync.methodEmail', 'Email & Password')}
            </button>
            <button
              type="button"
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-signup"
              onClick={() => window.switchSyncSetupTab?.('signup')}
              style={tabStyle('signup', !isConnecting)}
              data-i18n="sync.methodEmail"
              title={t(
                'sync.methodEmailTooltip',
                'Authenticate using email address and account password',
              )}
              data-i18n-title="sync.methodEmailTooltip"
            >
              {t('sync.methodEmail', 'Email & Password')}
            </button>
            <button
              type="button"
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-link"
              onClick={() => window.switchSyncSetupTab?.('link')}
              style={tabStyle('link', isConnecting)}
              data-i18n="sync.methodSyncCode"
              title={t(
                'sync.methodSyncCodeTooltip',
                'Log in with your invite code or vault ID and your passphrase',
              )}
              data-i18n-title="sync.methodSyncCodeTooltip"
            >
              {t('sync.methodSyncCode', 'Code & Passphrase')}
            </button>
            <button
              type="button"
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-guest"
              onClick={() => window.switchSyncSetupTab?.('guest')}
              style={tabStyle('guest', !isConnecting)}
              data-i18n="sync.methodPassphraseOnly"
              title={t(
                'sync.methodPassphraseOnlyTooltip',
                'Create an account without an email address: your code and passphrase are the login',
              )}
              data-i18n-title="sync.methodPassphraseOnlyTooltip"
            >
              {t('sync.methodPassphraseOnly', 'Simply a Passphrase')}
            </button>
          </div>

          {/* In-Modal Diagnostic Alert Box */}
          <div
            id="sync-connect-error-alert"
            className="sync-error-alert-box"
            style={{
              ...showIf(error !== null, 'block'),
              marginBottom: '12px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              fontSize: 'var(--font-size-caption)',
              lineHeight: 1.45,
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <span
                id="sync-connect-error-icon"
                style={{ flexShrink: 0, marginTop: '1px', color: 'var(--color-danger-text)' }}
              >
                <AlertTriangleIcon size={15} />
              </span>
              <div style={{ flex: 1 }}>
                <strong
                  id="sync-connect-error-title"
                  style={{
                    display: 'block',
                    fontSize: 'var(--font-size-small)',
                    marginBottom: '3px',
                    color: 'var(--color-danger-text)',
                  }}
                >
                  {error && t(errorTitleKey)}
                </strong>
                <div
                  id="sync-connect-error-desc"
                  style={{ color: 'var(--text)', marginBottom: '4px' }}
                >
                  {error && errorDesc}
                </div>
                <div
                  id="sync-connect-error-recovery"
                  style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
                >
                  {error && error.type !== 'passphrase' && error.detail !== errorDesc && error.detail}
                </div>
              </div>
            </div>
          </div>

          {/* Cloud Login Security Notice */}
          <div
            className="cloud-security-advisory"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '8px 12px',
              marginBottom: '12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              color: 'var(--text)',
              fontSize: 'var(--font-size-caption)',
              lineHeight: 1.45,
            }}
          >
            <span
              style={{
                color: 'var(--color-warning-text)',
                display: 'inline-flex',
                alignItems: 'center',
                marginTop: '2px',
              }}
            >
              <ShieldIcon size={14} />
            </span>
            <span data-i18n="sync.localEnvMachineWarning">
              {t(
                'sync.localEnvMachineWarning',
                'The local environment should only be used on machines that you know and trust.',
              )}
            </span>
          </div>

          {/* Email & Account Password Fields */}
          <div
            id="sync-setup-auth-fields"
            style={{ ...showIf(isEmailTab, 'block'), marginBottom: '12px' }}
          >
            <div id="sync-setup-google-container" style={{ marginBottom: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary sync-social-btn"
                id="btn-sync-google"
                onClick={() =>
                  window.submitCloudSyncGoogle?.({
                    passphrase: passphrase.value,
                    isRemembered: dialog.isRemembered,
                  })
                }
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 600,
                  fontSize: 'var(--font-size-small)',
                  border: '1px solid var(--card-border)',
                  background: 'var(--card-bg-alt)',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
                title={t('sync.googleSignInTooltip', 'Sign in with your Google account')}
                data-i18n-title="sync.googleSignInTooltip"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.15z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.26 21.36 7.33 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.6H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.4l4.03-3.13z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.6l4.03 3.13c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
                <span id="btn-sync-google-text" data-i18n="sync.googleSignInBtn">
                  {t('sync.googleSignInBtn', 'Continue with Google')}
                </span>
              </button>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  margin: '8px 0',
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-caption)',
                }}
              >
                <span style={{ flex: 1, borderTop: '1px solid var(--card-border)' }} />
                <span style={{ padding: '0 8px' }} data-i18n="sync.orEmailDivider">
                  {t('sync.orEmailDivider', 'or continue with email')}
                </span>
                <span style={{ flex: 1, borderTop: '1px solid var(--card-border)' }} />
              </div>
            </div>

            <div className="form-field" style={{ marginBottom: '8px' }}>
              <label
                htmlFor="sync-setup-email"
                data-i18n="sync.emailLabel"
                style={{ marginBottom: '3px', fontWeight: 600, fontSize: 'var(--font-size-small)' }}
              >
                {t('sync.emailLabel', 'Email Address')}
              </label>
              <input
                id="sync-setup-email"
                name="email"
                ref={getCloudDialogElementRef('sync-setup-email')}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => cloudSyncRepository.set('setupEmail', e.target.value)}
                placeholder={t('sync.emailPlaceholder', 'you@example.com')}
                className="prefs-input"
                style={{ width: '100%', fontSize: 'var(--font-size-small)' }}
                title={t('sync.emailTooltip', 'Your cloud account email address')}
                data-i18n-title="sync.emailTooltip"
                data-i18n-placeholder="sync.emailPlaceholder"
              />
            </div>
            <div className="form-field" style={{ marginBottom: '4px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '3px',
                }}
              >
                <label
                  htmlFor="sync-setup-auth-password"
                  data-i18n="sync.accountPasswordLabel"
                  style={{ marginBottom: 0, fontWeight: 600, fontSize: 'var(--font-size-small)' }}
                >
                  {t('sync.accountPasswordLabel', 'Account Password')}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    id="btn-sync-send-magic-link"
                    onClick={() =>
                      window.submitCloudSyncMagicLink?.({ email, passphrase: passphrase.value })
                    }
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      fontSize: 'var(--font-size-caption)',
                      color: 'var(--accent-text)',
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                    data-i18n="sync.sendMagicLinkBtn"
                    title={t(
                      'sync.sendMagicLinkTooltip',
                      'Send a passwordless sign-in link to your email',
                    )}
                    data-i18n-title="sync.sendMagicLinkTooltip"
                  >
                    {t('sync.sendMagicLinkBtn', 'Email Magic Link')}
                  </button>
                  <a
                    href="#reset-password"
                    id="sync-setup-forgot-pass-link"
                    onClick={(e) => {
                      e.preventDefault();
                      window.openPasswordResetFromSetupUI?.(email);
                    }}
                    style={{
                      ...showIf(tab === 'signin', 'inline'),
                      fontSize: 'var(--font-size-caption)',
                      color: 'var(--accent-text)',
                      textDecoration: 'none',
                    }}
                    data-i18n="sync.forgotPasswordLink"
                    title={t(
                      'sync.forgotPasswordTooltip',
                      'Send a password reset link to your email',
                    )}
                    data-i18n-title="sync.forgotPasswordTooltip"
                  >
                    {t('sync.forgotPasswordLink', 'Forgot password?')}
                  </a>
                </div>
              </div>
              <SecretField
                field={accountPassword}
                id="sync-setup-auth-password"
                name="auth-password"
                autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                placeholder={t('sync.accountPasswordPlaceholder', 'Enter account password...')}
                inputStyle={{ fontSize: 'var(--font-size-small)' }}
                title={t('sync.accountPasswordTooltip', 'Your cloud account password')}
                i18nTitle="sync.accountPasswordTooltip"
                i18nPlaceholder="sync.accountPasswordPlaceholder"
                toggleButtonId="btn-sync-setup-auth-pass-visibility"
                toggleTitle={t('common.togglePasswordVisibility', 'Toggle password visibility')}
              />
              <small
                id="sync-setup-auth-pass-hint"
                style={{
                  color: 'var(--text-muted)',
                  fontSize: 'var(--font-size-caption)',
                  marginTop: '2px',
                  display: 'block',
                }}
                data-i18n="sync.accountPasswordHelp"
              >
                {t(
                  'sync.accountPasswordHelp',
                  'Minimum 6 characters for Firebase cloud authentication.',
                )}
              </small>
            </div>
          </div>

          {/* Sync Code input row */}
          <div
            id="sync-setup-code-container"
            className="form-field"
            style={{ ...showIf(!isEmailTab, 'block'), marginBottom: '10px' }}
          >
            <label htmlFor="sync-setup-sync-code" data-i18n={codeLabel[0]}>
              {t(...codeLabel)}
            </label>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                id="sync-setup-sync-code"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={isEmailTab}
                readOnly={isInviteCodeShown}
                value={isInviteCodeShown ? dialog.inviteCode : dialog.syncCode}
                onChange={(e) => updateCloudSyncDialog('setup', { syncCode: e.target.value })}
                placeholder={isManaged ? t('sync.inviteCodePlaceholder') : t('sync.syncCodePlaceholder', 'e.g. SEC-8B4K-9D2F')}
                className="prefs-input"
                style={{
                  flex: 1,
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  letterSpacing: '1px',
                }}
                title={t(
                  'sync.syncCodeTooltip',
                  'Together with your passphrase, this code is your login',
                )}
                data-i18n-title="sync.syncCodeTooltip"
                data-i18n-placeholder={isManaged ? 'sync.inviteCodePlaceholder' : 'sync.syncCodePlaceholder'}
              />
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-regen"
                onClick={() => window.regenerateSetupSyncCode?.()}
                title={t('sync.regenerateCodeTooltip', 'Generate a new random vault ID')}
                data-i18n-title="sync.regenerateCodeTooltip"
                style={{ ...showIf(isNewVaultTab && !isManaged, 'inline-flex'), padding: '6px 9px' }}
              >
                <RefreshIcon size={14} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-copy"
                onClick={() => window.copySetupSyncCode?.()}
                title={t('sync.copyCodeTooltip', 'Copy the code to your clipboard')}
                data-i18n-title="sync.copyCodeTooltip"
                style={{ padding: '6px 9px' }}
              >
                <CopyIcon size={14} />
              </button>
            </div>
            <small
              id="sync-setup-code-hint"
              style={{
                color: 'var(--text-muted)',
                fontSize: 'var(--font-size-caption)',
                marginTop: '2px',
                display: 'block',
              }}
              data-i18n={tab === 'link' ? 'sync.tabLinkVaultTooltip' : 'sync.syncCodeHelp'}
            >
              {tab === 'link'
                ? t(
                    'sync.tabLinkVaultTooltip',
                    'Enter the invite code you created the account with, or the vault ID that the app gave you.',
                  )
                : t(
                    'sync.syncCodeHelp',
                    'Keep this code. With it and your passphrase you log in on any device.',
                  )}
            </small>
          </div>

          {/* Master Passphrase (E2EE) */}
          <div id="sync-setup-passphrase-container" className="form-field" style={{ marginBottom: '10px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '3px',
              }}
            >
              <label
                htmlFor="sync-setup-passphrase"
                data-i18n="sync.masterPasswordLabel"
                style={{ marginBottom: 0, fontWeight: 600, fontSize: 'var(--font-size-small)' }}
              >
                {t('sync.masterPasswordLabel', 'Master Passphrase (E2EE)')}
              </label>
              <span
                id="sync-setup-pass-badge"
                style={{
                  fontSize: 'var(--font-size-micro)',
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 600,
                  background: strength.background,
                  color: strength.color,
                  border: `1px solid ${strength.border}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                {t(strength.textKey, undefined, { count: strength.length })}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <SecretField
                field={passphrase}
                id="sync-setup-passphrase"
                name="password"
                autoComplete="new-password"
                wrapperStyle={{ flex: 1 }}
                placeholder={t('sync.passphrasePlaceholder', 'Enter master passphrase...')}
                inputStyle={{
                  fontFamily: 'monospace',
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 500,
                }}
                minLength={10}
                required
                title={t(
                  'sync.passphrasePlaceholder',
                  'Enter a master passphrase for encryption',
                )}
                i18nTitle="sync.passphrasePlaceholder"
                i18nPlaceholder="sync.passphrasePlaceholder"
                toggleButtonId="btn-sync-setup-pass-visibility"
                toggleTitle={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
              />
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-pass-regen"
                onClick={() => {
                  const next = generateDefaultVaultPassphrase();
                  if (next) passphrase.setValue(next);
                }}
                title={t(
                  'sync.regeneratePassphraseTooltip',
                  'Generate a new strong, high-entropy default passphrase',
                )}
                data-i18n-title="sync.regeneratePassphraseTooltip"
                style={{ ...showIf(isNewVaultTab, 'inline-flex'), padding: '6px 9px' }}
              >
                <RefreshIcon size={14} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-pass-copy"
                onClick={() => window.copySetupPassphrase?.(passphrase.value)}
                title={t(
                  'sync.copyPassphraseTooltip',
                  'Copy master passphrase to clipboard',
                )}
                data-i18n-title="sync.copyPassphraseTooltip"
                style={{ ...showIf(isNewVaultTab, 'inline-flex'), padding: '6px 9px' }}
              >
                <CopyIcon size={14} />
              </button>
            </div>

            {/* Supercomputer Crack-Time Meter */}
            <div
              id="sync-crack-time-display"
              style={{
                ...showIf(isNewVaultTab, 'flex'),
                marginTop: '5px',
                padding: '4px 8px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(59,130,246,0.08)',
                border: '1px solid rgba(59,130,246,0.2)',
                fontSize: 'var(--font-size-caption)',
                color: 'var(--text)',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ClockIcon size={13} style={{ color: '#3b82f6' }} />
              <span style={{ color: 'var(--text-muted)' }} data-i18n="sync.crackTimeLabel">
                {t('sync.crackTimeLabel', 'Supercomputer crack time:')}
              </span>
              <strong
                id="sync-crack-time-value"
                style={{ color: crackTime.color }}
                data-i18n={crackTime.textKey}
              >
                {t(crackTime.textKey)}
              </strong>
            </div>

            {/* Irreversible Passphrase Notice */}
            <div
              id="sync-passphrase-unrecoverable-card"
              style={{
                ...showIf(isNewVaultTab, 'block'),
                marginTop: '6px',
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                fontSize: 'var(--font-size-caption)',
                lineHeight: 1.35,
                color: 'var(--text)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 700,
                  color: 'var(--color-danger-text)',
                  marginBottom: '2px',
                }}
              >
                <AlertTriangleIcon size={13} />
                <span data-i18n="sync.passphraseUnrecoverableTitle">
                  {t(
                    'sync.passphraseUnrecoverableTitle',
                    'Zero-Knowledge Encryption · Unrecoverable If Lost',
                  )}
                </span>
              </div>
              <div
                data-i18n="sync.passphraseUnrecoverableDesc"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-micro)' }}
              >
                {t(
                  'sync.passphraseUnrecoverableDesc',
                  'If you forget your passphrase, your data CANNOT be recovered by anyone. There is no reset email and no backdoor. Save your passphrase and your login in a secure place.',
                )}
              </div>
            </div>

            {/* Security & Encryption Clarity Notice */}
            <div
              id="sync-setup-pass-clarity-card"
              style={{
                ...showIf(!isNewVaultTab, 'block'),
                marginTop: '6px',
                padding: '6px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                fontSize: 'var(--font-size-caption)',
                lineHeight: 1.35,
                color: 'var(--text)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 600,
                  color: 'var(--color-success-text)',
                  marginBottom: '2px',
                }}
              >
                <ShieldIcon size={13} />
                <span data-i18n="sync.passphraseClarityTitle">
                  {t('sync.passphraseClarityTitle', 'All Data Encrypted With This Key')}
                </span>
              </div>
              <div
                id="sync-setup-pass-clarity-text"
                data-i18n="sync.passphraseClarityNotice"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-micro)' }}
              >
                {t(
                  'sync.passphraseClarityNotice',
                  'All your notes, titles, tags, and content are encrypted locally on your device with this passphrase using AES-256-GCM before syncing. It is never sent to the cloud. A longer passphrase provides exponentially stronger protection against brute-force attacks — longer means significantly better security.',
                )}
              </div>
            </div>
            <small
              id="sync-setup-pass-hint"
              style={{
                color: 'var(--text-muted)',
                fontSize: 'var(--font-size-caption)',
                marginTop: '3px',
                display: 'block',
              }}
              data-i18n={texts.passphraseHint[0]}
            >
              {t(...texts.passphraseHint)}
            </small>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
            <RememberPassphraseCheckbox
              id="sync-setup-remember-pass"
              isRemembered={dialog.isRemembered}
              isAvailable={dialog.isPassphraseStorageAvailable}
              onChange={(isRemembered) => updateCloudSyncDialog('setup', { isRemembered })}
              size="15px"
              labelStyle={{ fontSize: 'var(--font-size-small)', margin: 0 }}
            />
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontSize: 'var(--font-size-small)',
                fontWeight: 'normal',
                textTransform: 'none',
                color: 'var(--text-muted)',
                margin: 0,
              }}
              title={t('sync.dontShowAgain', 'Do not show this onboarding dialog on startup')}
              data-i18n-title="sync.dontShowAgain"
            >
              <input
                id="sync-setup-dont-show-again"
                name="sync-setup-dont-show-again"
                type="checkbox"
                checked={dialog.isNotShownAgain}
                onChange={(e) => updateCloudSyncDialog('setup', { isNotShownAgain: e.target.checked })}
                style={{
                  width: '15px',
                  height: '15px',
                  margin: 0,
                  flexShrink: 0,
                  accentColor: 'var(--accent)',
                }}
                title={t(
                  'sync.dontShowAgain',
                  'Do not show this onboarding dialog on startup',
                )}
              />
              <span data-i18n="sync.dontShowAgain">
                {t('sync.dontShowAgain', 'Do not show this onboarding dialog on startup')}
              </span>
            </label>
          </div>

          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <button
              type="button"
              className="btn"
              onClick={() => window.saveCloudSyncPromptDismissal?.()}
              data-i18n="sync.keepLocalOnly"
              data-i18n-title="sync.keepLocalOnlyTooltip"
              title={t(
                'sync.keepLocalOnlyTooltip',
                'Dismiss setup and continue storing notes in local files',
              )}
            >
              {t('sync.keepLocalOnly', 'Keep Local Only')}
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => closeAppModal('modal-cloud-sync-setup')}
                data-i18n="common.cancel"
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Close this dialog')}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className={dialog.isSubmitting ? 'btn btn-primary loading' : 'btn btn-primary'}
                id="btn-submit-cloud-sync"
                data-mode={tab}
                disabled={dialog.isSubmitting}
                style={dialog.isSubmitting ? { opacity: 0.7, pointerEvents: 'none' } : undefined}
                data-i18n={texts.submit[0]}
                data-i18n-title={texts.submitTooltip[0]}
                title={t(...texts.submitTooltip)}
              >
                {t(...texts.submit)}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
