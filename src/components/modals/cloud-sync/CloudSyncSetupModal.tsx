import React from 'react';
import { useI18n } from '../../../bridge/useI18n';
import { initHiddenDisplay, initTextOnce } from '../../ui/imperativeRefs';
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
import { ModalCloseButton, PasswordField } from '../../ui/ModalPrimitives';
import { Modal } from '../../ui/Modal';

/** Cloud Sync / Firebase E2EE Onboarding & Setup Modal * */
export function CloudSyncSetupModal(): React.ReactElement {
  const { t } = useI18n();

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
          borderRadius: '14px',
          boxShadow: '0 16px 48px rgba(0,0,0,0.38)',
          padding: '1.5rem 1.8rem',
        }}
    >
      {/* Header row with title & close icon */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            ref={initHiddenDisplay}
            className="btn btn-secondary"
            id="btn-sync-step-back"
            onClick={() => window.navigateCloudSyncStepBack?.()}
            style={{
              padding: '4px 8px',
              fontSize: '0.78rem',
              alignItems: 'center',
              gap: '4px',
              borderRadius: '6px',
            }}
            title={t('sync.backBtnTooltip', 'Go back to previous step')}
            data-i18n-title="sync.backBtnTooltip"
          >
            <ChevronLeftIcon size={14} strokeWidth={2.5} />
            <span id="btn-sync-step-back-text" data-i18n="sync.backBtn">
              {t('sync.backBtn', 'Back')}
            </span>
          </button>
          <h2
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              margin: 0,
              color: 'var(--text)',
              fontSize: '1.2rem',
            }}
          >
            <span className="sc-modal-icon-badge">
              <CloudLockIcon size={18} />
            </span>
            <span
              id="sync-setup-modal-title"
              ref={initTextOnce(t('sync.setupTitle', 'Cloud Sync & E2EE Setup'))}
              data-i18n="sync.setupTitle"
            />
          </h2>
        </div>
        <ModalCloseButton onClick={() => window.closeModal?.('modal-cloud-sync-setup')} />
      </div>

      {/* Active Backend Indicator */}
      <div
        id="sync-active-backend-bar"
        ref={initHiddenDisplay}
        style={{
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '5px 10px',
          marginBottom: '12px',
          borderRadius: '8px',
          background: 'var(--card-bg-alt)',
          border: '1px solid var(--card-border)',
          fontSize: '0.75rem',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
          <LayersIcon size={13} />
          <span data-i18n="sync.activeBackendLabel">
            {t('sync.activeBackendLabel', 'Active Backend:')}
          </span>
          <strong
            id="sync-active-backend-name"
            ref={initTextOnce("Etienne's Cloud Vault")}
            style={{ color: 'var(--text)', fontWeight: 600 }}
          />
          <span
            id="sync-invite-verified-badge"
            ref={initHiddenDisplay}
            style={{
              fontSize: '0.68rem',
              padding: '1px 6px',
              borderRadius: '10px',
              background: 'rgba(16,185,129,0.15)',
              color: '#10b981',
              fontWeight: 600,
            }}
            data-i18n="sync.inviteVerifiedBadge"
          >
            {t('sync.inviteVerifiedBadge', 'Invite Verified')}
          </span>
          <span
            id="sync-invite-required-badge"
            ref={initHiddenDisplay}
            style={{
              fontSize: '0.68rem',
              padding: '1px 6px',
              borderRadius: '10px',
              background: 'rgba(245,158,11,0.15)',
              color: '#f59e0b',
              fontWeight: 600,
            }}
            data-i18n="sync.inviteRequiredBadge"
          >
            {t('sync.inviteRequiredBadge', 'Invite Required')}
          </span>
        </span>
        <button
          type="button"
          ref={initHiddenDisplay}
          className="btn btn-secondary"
          id="btn-sync-change-backend"
          onClick={() => window.openCustomFirebaseConfigFromIntent?.()}
          style={{ padding: '2px 8px', fontSize: '0.72rem' }}
          title={t('sync.editProjectTooltip', 'Change Firebase project configuration')}
          data-i18n-title="sync.editProjectTooltip"
          data-i18n="sync.editProjectBtn"
        >
          {t('sync.editProjectBtn', 'Change')}
        </button>
      </div>

      <p
        id="sync-setup-modal-desc"
        ref={initTextOnce(
          t(
            'sync.setupDesc',
            'Synchronize your notes securely across devices with Zero-Knowledge Client-Side Encryption (AES-256-GCM). Your master password never leaves your device.',
          ),
        )}
        style={{
          margin: '0 0 12px 0',
          fontSize: '0.83rem',
          color: 'var(--text-muted)',
          lineHeight: 1.45,
        }}
        data-i18n="sync.setupDesc"
      />

      {/* STEP 0: Etienne's Firebase Invite Code View */}
      <div id="sync-step-invite" ref={initHiddenDisplay} className="sync-step-view">
        <div
          style={{
            margin: '0 0 14px 0',
            padding: '12px 14px',
            borderRadius: '10px',
            background: 'color-mix(in srgb, var(--accent) 7%, var(--card-bg))',
            border: '1px solid color-mix(in srgb, var(--accent) 22%, transparent)',
            fontSize: '0.8rem',
            lineHeight: 1.45,
            color: 'var(--text)',
          }}
        >
          <div
            style={{
              fontWeight: 700,
              color: 'var(--accent)',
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
            style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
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
          ref={initHiddenDisplay}
          style={{
            marginBottom: '12px',
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '0.75rem',
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.3)',
            color: '#ef4444',
          }}
        >
          <span id="sync-invite-error-text" />
        </div>

        <div className="form-field" style={{ marginBottom: '14px' }}>
          <label
            htmlFor="sync-invite-code-input"
            style={{
              display: 'block',
              fontWeight: 600,
              fontSize: '0.8rem',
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
              type="text"
              className="prefs-input"
              style={{
                flex: 1,
                fontFamily: 'monospace',
                fontWeight: 600,
                fontSize: '0.85rem',
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
              placeholder={t('sync.inviteCodePlaceholder', 'e.g. ETIENNE-BETA')}
              title={t('sync.inviteCodeTooltip', 'Enter the invite code provided by Etienne')}
              data-i18n-title="sync.inviteCodeTooltip"
              data-i18n-placeholder="sync.inviteCodePlaceholder"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  window.verifyAndApplyInviteCodeUI?.();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              id="btn-submit-invite-code"
              onClick={() => window.verifyAndApplyInviteCodeUI?.()}
              style={{ padding: '6px 14px', fontSize: '0.8rem', fontWeight: 600 }}
              title={t(
                'sync.verifyInviteTooltip',
                "Verify this invite code and unlock access to Etienne's Cloud Vault",
              )}
              data-i18n-title="sync.verifyInviteTooltip"
              data-i18n="sync.verifyInviteBtn"
            >
              {t('sync.verifyInviteBtn', 'Unlock Vault')}
            </button>
          </div>
          <small
            style={{
              color: 'var(--text-muted)',
              fontSize: '0.72rem',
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
            style={{ fontSize: '0.75rem' }}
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
            onClick={() => window.closeModal?.('modal-cloud-sync-setup')}
            style={{ fontSize: '0.75rem' }}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Close this dialog')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
        </div>
      </div>

      {/* STEP 1: Custom Firebase Project Configuration View */}
      <div id="sync-step-config" ref={initHiddenDisplay} className="sync-step-view">
        {/* Backward compatibility wrappers */}
        <button
          type="button"
          ref={initHiddenDisplay}
          id="btn-toggle-custom-firebase"
          onClick={() => window.toggleCustomFirebaseSetupUI?.()}
          aria-hidden="true"
          title={t('sync.customFirebaseStatusDefault', 'Toggle custom Firebase configuration')}
        />
        <span
          id="sync-custom-firebase-status-pill"
          ref={initHiddenDisplay}
          data-i18n="sync.customFirebaseStatusDefault"
        >
          {t('sync.customFirebaseStatusDefault', "Etienne's Firebase Project")}
        </span>

        <div id="sync-custom-firebase-body" style={{ display: 'block', fontSize: '0.76rem' }}>
          {/* Setup Guide with AI Assistant */}
          <div
            style={{
              margin: '0 0 10px 0',
              padding: '9px 12px',
              borderRadius: '8px',
              background: 'color-mix(in srgb, var(--accent) 6%, var(--card-bg))',
              border: '1px solid color-mix(in srgb, var(--accent) 18%, transparent)',
              fontSize: '0.74rem',
              lineHeight: 1.45,
              color: 'var(--text)',
            }}
          >
            <div
              style={{
                fontWeight: 700,
                marginBottom: '4px',
                color: 'var(--accent)',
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
                  color: 'var(--accent)',
                  textDecoration: 'none',
                  fontSize: '0.72rem',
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
                style={{ color: 'var(--text)', fontSize: '0.72rem' }}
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
                  fontSize: '0.72rem',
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
              fontSize: '0.78rem',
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
            className="prefs-input"
            style={{
              width: '100%',
              height: '75px',
              fontFamily: 'monospace',
              fontSize: '0.75rem',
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
              borderRadius: '6px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              fontSize: '0.72rem',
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
                style={{ padding: '2px 6px', fontSize: '0.7rem' }}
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
                fontSize: '0.7rem',
                color: 'var(--text-muted)',
                background: 'rgba(0,0,0,0.15)',
                padding: '4px 6px',
                borderRadius: '4px',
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
              style={{ padding: '5px 10px', fontSize: '0.76rem' }}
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
                onClick={() => window.closeModal?.('modal-cloud-sync-setup')}
                style={{ padding: '5px 10px', fontSize: '0.76rem' }}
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
                onClick={() => window.saveCustomFirebaseConfigAndProceed?.()}
                style={{ padding: '5px 12px', fontSize: '0.76rem', fontWeight: 600 }}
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
      <div id="sync-step-intent" ref={initHiddenDisplay} className="sync-step-view">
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
              borderRadius: '10px',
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
                  borderRadius: '8px',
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
                  fontSize: '0.96rem',
                  fontWeight: 600,
                  color: 'var(--text)',
                }}
                data-i18n="sync.intentExistingTitle"
              >
                {t('sync.intentExistingTitle', 'Connect to Existing Account')}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.77rem',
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
                fontSize: '0.78rem',
              }}
              title={t(
                'sync.intentExistingTooltip',
                'Sign in with email, Google, or pairing sync code',
              )}
              data-i18n-title="sync.intentExistingTooltip"
              data-i18n="sync.intentExistingBtn"
            >
              {t('sync.intentExistingBtn', 'Connect Existing Account →')}
            </button>
          </div>

          {/* Option B: Create New Account */}
          <div
            className="sync-intent-card"
            id="card-intent-new"
            onClick={() => window.selectCloudSyncIntent?.('create')}
            style={{
              padding: '16px 14px',
              borderRadius: '10px',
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
                  borderRadius: '8px',
                  background: 'rgba(16,185,129,0.12)',
                  color: '#10b981',
                  marginBottom: '10px',
                }}
              >
                <ShieldIcon size={20} />
              </div>
              <h3
                style={{
                  margin: '0 0 6px 0',
                  fontSize: '0.96rem',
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
                  fontSize: '0.77rem',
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
                fontSize: '0.78rem',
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
            onClick={() => window.closeModal?.('modal-cloud-sync-setup')}
            data-i18n="common.cancel"
            data-i18n-title="common.cancelTooltip"
            title={t('common.cancelTooltip', 'Close this dialog')}
          >
            {t('common.cancel', 'Cancel')}
          </button>
        </div>
      </div>

      {/* STEP 3: Authentication & Unlocking View */}
      <div id="sync-step-auth" ref={initHiddenDisplay} className="sync-step-view">
        <form
          id="form-cloud-sync-setup"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            window.submitCloudSyncSetup?.();
          }}
          style={{ margin: 0 }}
        >
          {/* Hidden username input for browser password managers and autofill support */}
          <input
            id="sync-setup-username"
            name="username"
            type="text"
            autoComplete="username"
            defaultValue="Secretary Vault"
            style={{
              position: 'absolute',
              width: '1px',
              height: '1px',
              padding: 0,
              margin: '-1px',
              overflow: 'hidden',
              clip: 'rect(0,0,0,0)',
              border: 0,
            }}
            tabIndex={-1}
            aria-hidden="true"
          />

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
              style={{
                padding: '6px 12px',
                border: 'none',
                background: 'none',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: '2px solid var(--accent)',
                color: 'var(--accent)',
              }}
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
              ref={initHiddenDisplay}
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-signup"
              onClick={() => window.switchSyncSetupTab?.('signup')}
              style={{
                padding: '6px 12px',
                border: 'none',
                background: 'none',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: '2px solid transparent',
                color: 'var(--text-muted)',
              }}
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
              style={{
                padding: '6px 12px',
                border: 'none',
                background: 'none',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: '2px solid transparent',
                color: 'var(--text-muted)',
              }}
              data-i18n="sync.methodSyncCode"
              title={t(
                'sync.methodSyncCodeTooltip',
                'Pair with an existing device using a Sync Code and Master Passphrase',
              )}
              data-i18n-title="sync.methodSyncCodeTooltip"
            >
              {t('sync.methodSyncCode', 'Link with Sync Code')}
            </button>
            <button
              type="button"
              ref={initHiddenDisplay}
              className="btn btn-secondary sync-tab-btn"
              id="tab-sync-guest"
              onClick={() => window.switchSyncSetupTab?.('guest')}
              style={{
                padding: '6px 12px',
                border: 'none',
                background: 'none',
                fontWeight: 600,
                cursor: 'pointer',
                borderBottom: '2px solid transparent',
                color: 'var(--text-muted)',
              }}
              data-i18n="sync.methodPassphraseOnly"
              title={t(
                'sync.methodPassphraseOnlyTooltip',
                'Create an anonymous vault with zero personal information',
              )}
              data-i18n-title="sync.methodPassphraseOnlyTooltip"
            >
              {t('sync.methodPassphraseOnly', 'Simply a Passphrase')}
            </button>
          </div>

          {/* In-Modal Diagnostic Alert Box */}
          <div
            id="sync-connect-error-alert"
            ref={initHiddenDisplay}
            className="sync-error-alert-box"
            style={{
              marginBottom: '12px',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '0.75rem',
              lineHeight: 1.45,
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <span
                id="sync-connect-error-icon"
                style={{ flexShrink: 0, marginTop: '1px', color: '#ef4444' }}
              >
                <AlertTriangleIcon size={15} />
              </span>
              <div style={{ flex: 1 }}>
                <strong
                  id="sync-connect-error-title"
                  style={{
                    display: 'block',
                    fontSize: '0.8rem',
                    marginBottom: '3px',
                    color: '#ef4444',
                  }}
                />
                <div
                  id="sync-connect-error-desc"
                  style={{ color: 'var(--text)', marginBottom: '4px' }}
                />
                <div
                  id="sync-connect-error-recovery"
                  style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}
                />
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
              borderRadius: '8px',
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              color: 'var(--text)',
              fontSize: '0.75rem',
              lineHeight: 1.45,
            }}
          >
            <span
              style={{
                color: '#f59e0b',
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
          <div id="sync-setup-auth-fields" style={{ marginBottom: '12px' }}>
            <div id="sync-setup-google-container" style={{ marginBottom: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary sync-social-btn"
                id="btn-sync-google"
                onClick={() => window.submitCloudSyncGoogle?.()}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  padding: '7px 14px',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '0.84rem',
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
                  fontSize: '0.73rem',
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
                style={{ marginBottom: '3px', fontWeight: 600, fontSize: '0.83rem' }}
              >
                {t('sync.emailLabel', 'Email Address')}
              </label>
              <input
                id="sync-setup-email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder={t('sync.emailPlaceholder', 'you@example.com')}
                className="prefs-input"
                style={{ width: '100%', fontSize: '0.83rem' }}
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
                  style={{ marginBottom: 0, fontWeight: 600, fontSize: '0.83rem' }}
                >
                  {t('sync.accountPasswordLabel', 'Account Password')}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    id="btn-sync-send-magic-link"
                    onClick={() => window.submitCloudSyncMagicLink?.()}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      fontSize: '0.73rem',
                      color: 'var(--accent)',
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
                      window.openPasswordResetFromSetupUI?.();
                    }}
                    style={{
                      fontSize: '0.73rem',
                      color: 'var(--accent)',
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
              <PasswordField
                id="sync-setup-auth-password"
                name="auth-password"
                autoComplete="current-password"
                placeholder={t('sync.accountPasswordPlaceholder', 'Enter account password...')}
                inputStyle={{ fontSize: '0.83rem' }}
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
                  fontSize: '0.73rem',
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
            ref={initHiddenDisplay}
            className="form-field"
            style={{ marginBottom: '10px' }}
          >
            <label htmlFor="sync-setup-sync-code" data-i18n="sync.syncCodeLabel">
              {t('sync.syncCodeLabel', 'Sync Code (Pairing Key)')}
            </label>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                id="sync-setup-sync-code"
                name="sync-code"
                type="text"
                placeholder={t('sync.syncCodePlaceholder', 'e.g. SEC-8B4K-9D2F')}
                className="prefs-input"
                style={{
                  flex: 1,
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  letterSpacing: '1px',
                }}
                title={t(
                  'sync.syncCodeTooltip',
                  'Unique pairing code shared across your devices',
                )}
                data-i18n-title="sync.syncCodeTooltip"
                data-i18n-placeholder="sync.syncCodePlaceholder"
              />
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-regen"
                onClick={() => window.regenerateSetupSyncCode?.()}
                title={t('sync.regenerateCodeTooltip', 'Generate a new random sync code')}
                data-i18n-title="sync.regenerateCodeTooltip"
                style={{ padding: '6px 9px' }}
              >
                <RefreshIcon size={14} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-setup-copy"
                onClick={() => window.copySetupSyncCode?.()}
                title={t('sync.copyCodeTooltip', 'Copy the sync code to your clipboard')}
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
                fontSize: '0.73rem',
                marginTop: '2px',
                display: 'block',
              }}
              data-i18n="sync.syncCodeHelp"
            >
              {t(
                'sync.syncCodeHelp',
                'Enter this Sync Code and your Master Passphrase on any other computer to synchronize your notes.',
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
                style={{ marginBottom: 0, fontWeight: 600, fontSize: '0.83rem' }}
              >
                {t('sync.masterPasswordLabel', 'Master Passphrase (E2EE)')}
              </label>
              <span
                id="sync-setup-pass-badge"
                style={{
                  fontSize: '0.7rem',
                  padding: '1px 6px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  background: 'rgba(16,185,129,0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16,185,129,0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <PasswordField
                id="sync-setup-passphrase"
                name="password"
                autoComplete="new-password"
                wrapperStyle={{ flex: 1 }}
                placeholder={t('sync.passphrasePlaceholder', 'Enter master passphrase...')}
                inputStyle={{
                  fontFamily: 'monospace',
                  fontSize: '0.83rem',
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
                onInput={(e) => window.handleSetupPassphraseInput?.(e.currentTarget.value)}
              />
              <button
                type="button"
                ref={initHiddenDisplay}
                className="btn btn-secondary"
                id="btn-sync-setup-pass-regen"
                onClick={() => window.regenerateSetupPassphrase?.()}
                title={t(
                  'sync.regeneratePassphraseTooltip',
                  'Generate a new strong, high-entropy default passphrase',
                )}
                data-i18n-title="sync.regeneratePassphraseTooltip"
                style={{ padding: '6px 9px' }}
              >
                <RefreshIcon size={14} />
              </button>
              <button
                type="button"
                ref={initHiddenDisplay}
                className="btn btn-secondary"
                id="btn-sync-setup-pass-copy"
                onClick={() => window.copySetupPassphrase?.()}
                title={t(
                  'sync.copyPassphraseTooltip',
                  'Copy master passphrase to clipboard',
                )}
                data-i18n-title="sync.copyPassphraseTooltip"
                style={{ padding: '6px 9px' }}
              >
                <CopyIcon size={14} />
              </button>
            </div>

            {/* Supercomputer Crack-Time Meter */}
            <div
              id="sync-crack-time-display"
              ref={initHiddenDisplay}
              style={{
                marginTop: '5px',
                padding: '4px 8px',
                borderRadius: '6px',
                background: 'rgba(59,130,246,0.08)',
                border: '1px solid rgba(59,130,246,0.2)',
                fontSize: '0.71rem',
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
                style={{ color: '#3b82f6' }}
                data-i18n="sync.crackTimeMillionsYears"
              >
                {t(
                  'sync.crackTimeMillionsYears',
                  'Over 10,000,000 Years (Supercomputer-Resistant)',
                )}
              </strong>
            </div>

            {/* Irreversible Passphrase Notice */}
            <div
              id="sync-passphrase-unrecoverable-card"
              ref={initHiddenDisplay}
              style={{
                marginTop: '6px',
                padding: '7px 10px',
                borderRadius: '6px',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                fontSize: '0.72rem',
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
                  color: '#ef4444',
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
                style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}
              >
                {t(
                  'sync.passphraseUnrecoverableDesc',
                  'If you forget your passphrase, your data CANNOT be recovered by anyone. There is no reset email and no backdoor. Save your Master Passphrase and Sync Code in a secure place.',
                )}
              </div>
            </div>

            {/* Security & Encryption Clarity Notice */}
            <div
              id="sync-setup-pass-clarity-card"
              style={{
                marginTop: '6px',
                padding: '6px 10px',
                borderRadius: '6px',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                fontSize: '0.72rem',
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
                  color: '#10b981',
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
                ref={initTextOnce(
                  t(
                    'sync.passphraseClarityNotice',
                    'All your notes, titles, tags, and content are encrypted locally on your device with this passphrase using AES-256-GCM before syncing. It is never sent to the cloud. A longer passphrase provides exponentially stronger protection against brute-force attacks — longer means significantly better security.',
                  ),
                )}
                data-i18n="sync.passphraseClarityNotice"
                style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}
              />
            </div>
            <small
              id="sync-setup-pass-hint"
              ref={initTextOnce(
                t(
                  'sync.passphraseSignInHelp',
                  'Enter the master passphrase configured for your vault to decrypt your notes.',
                ),
              )}
              style={{
                color: 'var(--text-muted)',
                fontSize: '0.73rem',
                marginTop: '3px',
                display: 'block',
              }}
              data-i18n="sync.passphraseSignInHelp"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 'normal',
                textTransform: 'none',
                color: 'var(--text)',
                margin: 0,
              }}
              title={t(
                'sync.rememberPassphraseTooltip',
                'Save passphrase locally to automatically unlock vault on startup',
              )}
              data-i18n-title="sync.rememberPassphraseTooltip"
            >
              <input
                id="sync-setup-remember-pass"
                name="sync-setup-remember-pass"
                type="checkbox"
                style={{
                  width: '15px',
                  height: '15px',
                  margin: 0,
                  flexShrink: 0,
                  accentColor: 'var(--accent)',
                }}
                title={t(
                  'sync.rememberPassphraseTooltip',
                  'Save passphrase locally to automatically unlock vault on startup',
                )}
              />
              <span data-i18n="sync.rememberPassphraseLabel">
                {t('sync.rememberPassphraseLabel', 'Remember passphrase on this device')}
              </span>
            </label>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontSize: '0.8rem',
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
                onClick={() => window.closeModal?.('modal-cloud-sync-setup')}
                data-i18n="common.cancel"
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Close this dialog')}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                id="btn-submit-cloud-sync"
                ref={initTextOnce(t('sync.signInAndSyncBtn', 'Sign In & Sync'))}
                data-mode="signin"
                data-i18n="sync.signInAndSyncBtn"
                data-i18n-title="sync.signInAndSyncBtnTooltip"
                title={t(
                  'sync.signInAndSyncBtnTooltip',
                  'Sign in with email and connect your encrypted vault',
                )}
              />
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
