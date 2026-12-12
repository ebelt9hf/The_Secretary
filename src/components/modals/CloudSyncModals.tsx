import React, { useCallback } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

/**
 * React portals for Cloud Sync, E2EE Auth, Conflict Resolution, Password Reset/Rotate,
 * Link Email, and Local Export Cleanup modals.
 */
export function CloudSyncModals(): React.ReactElement {
  const { t } = useI18n();

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const initSelectedCard = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactSelectedInit) {
      el.dataset.reactSelectedInit = '1';
      el.classList.add('selected');
    }
  }, []);

  const initTextOnce = useCallback((fallbackText: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactTextInit) {
        el.dataset.reactTextInit = '1';
        el.textContent = fallbackText;
      }
    };
  }, []);

  return (
    <>
      {/* Cloud Sync / Firebase E2EE Onboarding & Setup Modal */}
      <PortalSlot targetId="modal-cloud-sync-setup" clearOnMount>
        <div
          className="modal sync-modal-multi-step"
          data-react-modal="true"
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
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                    <rect x="8" y="14" width="8" height="6" rx="1" />
                    <path d="M10 14v-2a2 2 0 1 1 4 0v2" />
                  </svg>
                </span>
                <span
                  id="sync-setup-modal-title"
                  ref={initTextOnce(t('sync.setupTitle', 'Cloud Sync & E2EE Setup'))}
                  data-i18n="sync.setupTitle"
                />
              </h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-cloud-sync-setup')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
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
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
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
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                </svg>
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
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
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
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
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
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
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
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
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
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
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
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      id="sync-setup-auth-password"
                      name="auth-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder={t('sync.accountPasswordPlaceholder', 'Enter account password...')}
                      className="prefs-input"
                      style={{ width: '100%', paddingRight: '36px', fontSize: '0.83rem' }}
                      title={t('sync.accountPasswordTooltip', 'Your cloud account password')}
                      data-i18n-title="sync.accountPasswordTooltip"
                      data-i18n-placeholder="sync.accountPasswordPlaceholder"
                    />
                    <button
                      type="button"
                      id="btn-sync-setup-auth-pass-visibility"
                      onClick={(e) =>
                        window.togglePassVisibility?.(
                          'sync-setup-auth-password',
                          e.currentTarget,
                        )
                      }
                      style={{
                        position: 'absolute',
                        right: '8px',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px',
                      }}
                      title={t('common.togglePasswordVisibility', 'Toggle password visibility')}
                      data-i18n-title="common.togglePasswordVisibility"
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </div>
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
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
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
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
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
                  <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                    <input
                      id="sync-setup-passphrase"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder={t('sync.passphrasePlaceholder', 'Enter master passphrase...')}
                      className="prefs-input"
                      style={{
                        width: '100%',
                        paddingRight: '36px',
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
                      data-i18n-title="sync.passphrasePlaceholder"
                      data-i18n-placeholder="sync.passphrasePlaceholder"
                      onInput={(e) => window.handleSetupPassphraseInput?.(e.currentTarget.value)}
                    />
                    <button
                      type="button"
                      id="btn-sync-setup-pass-visibility"
                      onClick={(e) =>
                        window.togglePassVisibility?.('sync-setup-passphrase', e.currentTarget)
                      }
                      style={{
                        position: 'absolute',
                        right: '8px',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px',
                      }}
                      title={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
                      data-i18n-title="common.togglePasswordVisibility"
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </div>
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
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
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
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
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
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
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
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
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
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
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
        </div>
      </PortalSlot>

      {/* Cloud Sync Conflict & Smart Reconciliation Modal */}
      <PortalSlot targetId="modal-sync-conflict-resolution" clearOnMount>
        <div
          className="modal sync-conflict-modal"
          data-react-modal="true"
          style={{
            maxWidth: '600px',
            width: '94%',
            borderRadius: '12px',
            boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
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
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#f59e0b',
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="18" cy="18" r="3" />
                  <circle cx="6" cy="6" r="3" />
                  <path d="M13 6h3a2 2 0 0 1 2 2v7" />
                  <path d="M6 9v12" />
                </svg>
              </span>
              <span data-i18n="sync.conflictModalTitle">
                {t('sync.conflictModalTitle', 'Sync Conflict: Existing Cloud Vault')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.cancelSyncConflictModalUI?.()}
              title={t('sync.cancelConflictTooltip', 'Cancel and keep local files')}
              data-i18n-title="sync.cancelConflictTooltip"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <p
            style={{
              margin: '0.2rem 0 0.8rem 0',
              fontSize: '0.86rem',
              color: 'var(--text-muted)',
              lineHeight: 1.45,
            }}
            data-i18n="sync.conflictModalDesc"
          >
            {t(
              'sync.conflictModalDesc',
              'An existing Cloud Vault was found for your account, but your computer also contains local notes and data. Choose how you would like to synchronize:',
            )}
          </p>

          {/* Side-by-side stats comparison */}
          <div className="sync-conflict-stat-grid">
            <div className="sync-conflict-stat-card">
              <div className="sync-conflict-stat-header">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                  <span data-i18n="sync.conflictLocalHeader">
                    {t('sync.conflictLocalHeader', 'Local Workspace')}
                  </span>
                </span>
                <span
                  id="sync-conflict-local-notes-badge"
                  ref={initTextOnce('0 Notes')}
                  className="sync-conflict-stat-badge"
                />
              </div>
              <div className="sync-conflict-stat-badges">
                <span
                  id="sync-conflict-local-todos-badge"
                  ref={initTextOnce('0 Todos')}
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>•</span>
                <span
                  id="sync-conflict-local-planner-badge"
                  ref={initTextOnce('0 Events')}
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                />
              </div>
            </div>

            <div className="sync-conflict-stat-card">
              <div className="sync-conflict-stat-header">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                  </svg>
                  <span data-i18n="sync.conflictRemoteHeader">
                    {t('sync.conflictRemoteHeader', 'Cloud Vault')}
                  </span>
                </span>
                <span
                  id="sync-conflict-remote-notes-badge"
                  ref={initTextOnce('0 Notes')}
                  className="sync-conflict-stat-badge"
                />
              </div>
              <div className="sync-conflict-stat-badges">
                <span
                  id="sync-conflict-remote-todos-badge"
                  ref={initTextOnce('0 Todos')}
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>•</span>
                <span
                  id="sync-conflict-remote-planner-badge"
                  ref={initTextOnce('0 Events')}
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                />
              </div>
            </div>
          </div>

          <div className="sync-conflict-summary-banner" id="sync-conflict-summary-banner">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span id="sync-conflict-summary-text" ref={initTextOnce('Analyzing differences...')} />
          </div>

          {/* Strategy Selection Cards */}
          <div
            className="sync-conflict-strategy-list"
            role="radiogroup"
            aria-label="Conflict Resolution Strategies"
          >
            <label
              className="sync-conflict-option-card"
              ref={initSelectedCard}
              id="card-strategy-merge"
              onClick={() => window.selectConflictStrategyUI?.('merge')}
              title={t('sync.strategyMergeTooltip', 'Select Smart Merge strategy')}
            >
              <input
                id="strategy-radio-merge"
                name="sync-conflict-strategy"
                type="radio"
                value="merge"
                className="sync-conflict-radio"
                defaultChecked
                title={t('sync.strategyMergeTooltip', 'Select Smart Merge strategy')}
                data-i18n-title="sync.strategyMergeTooltip"
              />
              <div className="sync-conflict-option-content">
                <div className="sync-conflict-option-title-row">
                  <span className="sync-conflict-option-title" data-i18n="sync.strategyMergeTitle">
                    {t('sync.strategyMergeTitle', 'Smart Merge (Bi-directional)')}
                  </span>
                  <span className="sync-conflict-option-badge" data-i18n="sync.recommendedBadge">
                    {t('sync.recommendedBadge', 'Recommended')}
                  </span>
                </div>
                <div className="sync-conflict-option-desc" data-i18n="sync.strategyMergeDesc">
                  {t(
                    'sync.strategyMergeDesc',
                    'Combines local notes and cloud vault data into one unified set. Nothing gets lost.',
                  )}
                </div>
                <div className="sync-conflict-suboptions">
                  <label
                    className="sync-conflict-sub-pill"
                    title={t(
                      'sync.priorityLocalTooltip',
                      'If the same note was edited in both places, use local version',
                    )}
                    data-i18n-title="sync.priorityLocalTooltip"
                  >
                    <input
                      id="priority-local"
                      name="sync-conflict-priority"
                      type="radio"
                      value="local"
                      defaultChecked
                      title={t(
                        'sync.priorityLocalTooltip',
                        'If the same note was edited in both places, use local version',
                      )}
                    />
                    <span data-i18n="sync.priorityLocalLabel">
                      {t('sync.priorityLocalLabel', 'Prioritize Local Changes')}
                    </span>
                  </label>
                  <label
                    className="sync-conflict-sub-pill"
                    title={t(
                      'sync.priorityRemoteTooltip',
                      'If the same note was edited in both places, use cloud version',
                    )}
                    data-i18n-title="sync.priorityRemoteTooltip"
                  >
                    <input
                      id="priority-remote"
                      name="sync-conflict-priority"
                      type="radio"
                      value="remote"
                      title={t(
                        'sync.priorityRemoteTooltip',
                        'If the same note was edited in both places, use cloud version',
                      )}
                    />
                    <span data-i18n="sync.priorityRemoteLabel">
                      {t('sync.priorityRemoteLabel', 'Prioritize Cloud Vault')}
                    </span>
                  </label>
                </div>
              </div>
            </label>

            <label
              className="sync-conflict-option-card"
              id="card-strategy-overwrite-cloud"
              onClick={() => window.selectConflictStrategyUI?.('overwrite_cloud')}
              title={t('sync.strategyOverwriteCloudTooltip', 'Select Overwrite Cloud strategy')}
            >
              <input
                id="strategy-radio-overwrite-cloud"
                name="sync-conflict-strategy"
                type="radio"
                value="overwrite_cloud"
                className="sync-conflict-radio"
                title={t('sync.strategyOverwriteCloudTooltip', 'Select Overwrite Cloud strategy')}
                data-i18n-title="sync.strategyOverwriteCloudTooltip"
              />
              <div className="sync-conflict-option-content">
                <div className="sync-conflict-option-title-row">
                  <span
                    className="sync-conflict-option-title"
                    data-i18n="sync.strategyOverwriteCloudTitle"
                  >
                    {t('sync.strategyOverwriteCloudTitle', 'Overwrite Cloud Vault (Push Local)')}
                  </span>
                </div>
                <div
                  className="sync-conflict-option-desc"
                  data-i18n="sync.strategyOverwriteCloudDesc"
                >
                  {t(
                    'sync.strategyOverwriteCloudDesc',
                    "Replaces all cloud data with this computer's workspace. Use if this device holds your most up-to-date work.",
                  )}
                </div>
              </div>
            </label>

            <label
              className="sync-conflict-option-card"
              id="card-strategy-overwrite-local"
              onClick={() => window.selectConflictStrategyUI?.('overwrite_local')}
              title={t('sync.strategyOverwriteLocalTooltip', 'Select Overwrite Local strategy')}
            >
              <input
                id="strategy-radio-overwrite-local"
                name="sync-conflict-strategy"
                type="radio"
                value="overwrite_local"
                className="sync-conflict-radio"
                title={t('sync.strategyOverwriteLocalTooltip', 'Select Overwrite Local strategy')}
                data-i18n-title="sync.strategyOverwriteLocalTooltip"
              />
              <div className="sync-conflict-option-content">
                <div className="sync-conflict-option-title-row">
                  <span
                    className="sync-conflict-option-title"
                    data-i18n="sync.strategyOverwriteLocalTitle"
                  >
                    {t('sync.strategyOverwriteLocalTitle', 'Overwrite Local Workspace (Use Cloud)')}
                  </span>
                </div>
                <div
                  className="sync-conflict-option-desc"
                  data-i18n="sync.strategyOverwriteLocalDesc"
                >
                  {t(
                    'sync.strategyOverwriteLocalDesc',
                    "Switches to the Cloud Vault. Your local files are safely backed up to '_migrated_to_cloud_backup'.",
                  )}
                </div>
              </div>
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
              className="btn btn-secondary"
              onClick={() => window.cancelSyncConflictModalUI?.()}
              data-i18n="common.cancel"
              data-i18n-title="sync.cancelConflictTooltip"
              title={t('sync.cancelConflictTooltip', 'Cancel and keep local files')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              id="btn-submit-sync-conflict"
              onClick={() => window.applySyncConflictResolutionUI?.()}
              data-i18n="sync.applyResolutionBtn"
              data-i18n-title="sync.applyResolutionBtnTooltip"
              title={t(
                'sync.applyResolutionBtnTooltip',
                'Apply the selected synchronization strategy',
              )}
            >
              {t('sync.applyResolutionBtn', 'Apply Strategy & Sync')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Cloud Password Reset Modal */}
      <PortalSlot targetId="modal-cloud-password-reset" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '440px',
            width: '90%',
            borderRadius: '12px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <h2
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                margin: 0,
                color: 'var(--text)',
                fontSize: '1.15rem',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                  color: 'var(--accent)',
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
              <span data-i18n="sync.resetPasswordModalTitle">
                {t('sync.resetPasswordModalTitle', 'Reset Cloud Account Password')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-cloud-password-reset')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <p
            style={{
              margin: '0.2rem 0 0.8rem 0',
              fontSize: '0.85rem',
              color: 'var(--text-muted)',
              lineHeight: 1.45,
            }}
            data-i18n="sync.resetPasswordModalDesc"
          >
            {t(
              'sync.resetPasswordModalDesc',
              'Enter your account email address and we will send you a password reset link.',
            )}
          </p>

          <form
            id="form-cloud-password-reset"
            onSubmit={(e) => {
              e.preventDefault();
              window.submitPasswordResetUI?.();
            }}
            style={{ margin: 0 }}
          >
            <div className="form-field" style={{ marginBottom: '12px' }}>
              <label htmlFor="sync-reset-password-email" data-i18n="sync.emailLabel">
                {t('sync.emailLabel', 'Email Address')}
              </label>
              <input
                id="sync-reset-password-email"
                name="reset-email"
                type="email"
                autoComplete="email"
                placeholder={t('sync.emailPlaceholder', 'you@example.com')}
                className="prefs-input"
                style={{ width: '100%' }}
                required
                title={t('sync.emailTooltip', 'Enter your account email address')}
                data-i18n-title="sync.emailTooltip"
                data-i18n-placeholder="sync.emailPlaceholder"
              />
            </div>
            <div
              id="sync-reset-password-msg"
              ref={initHiddenDisplay}
              style={{
                fontSize: '0.8rem',
                padding: '8px 10px',
                borderRadius: '6px',
                marginBottom: '12px',
              }}
            />
            <div
              className="modal-actions"
              style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => window.closeModal?.('modal-cloud-password-reset')}
                data-i18n="common.cancel"
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Cancel')}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                id="btn-submit-password-reset"
                data-i18n="sync.sendResetLinkBtn"
                data-i18n-title="sync.sendResetLinkBtnTooltip"
                title={t(
                  'sync.sendResetLinkBtnTooltip',
                  'Send password reset email to the address above',
                )}
              >
                {t('sync.sendResetLinkBtn', 'Send Reset Link')}
              </button>
            </div>
          </form>
        </div>
      </PortalSlot>

      {/* Link Email & Password Modal */}
      <PortalSlot targetId="modal-cloud-link-email" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '440px',
            width: '90%',
            borderRadius: '12px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <h2
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                margin: 0,
                color: 'var(--text)',
                fontSize: '1.15rem',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(168,85,247,0.15)',
                  color: '#a855f7',
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </span>
              <span data-i18n="sync.linkEmailModalTitle">
                {t('sync.linkEmailModalTitle', 'Link Email & Password')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-cloud-link-email')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <p
            style={{
              margin: '0.2rem 0 0.8rem 0',
              fontSize: '0.85rem',
              color: 'var(--text-muted)',
              lineHeight: 1.45,
            }}
            data-i18n="sync.linkEmailModalDesc"
          >
            {t(
              'sync.linkEmailModalDesc',
              'Add an email address and password to your existing cloud vault. You will be able to authenticate on other devices using these credentials in addition to your passphrase.',
            )}
          </p>

          <form
            id="form-cloud-link-email"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              window.submitLinkEmailUI?.();
            }}
            style={{ margin: 0 }}
          >
            <div className="form-field" style={{ marginBottom: '10px' }}>
              <label
                htmlFor="link-email-input"
                data-i18n="sync.emailLabel"
                style={{ fontSize: '0.85rem', fontWeight: 600 }}
              >
                {t('sync.emailLabel', 'Email Address')}
              </label>
              <input
                id="link-email-input"
                name="link-email"
                type="email"
                autoComplete="username"
                placeholder={t('sync.emailPlaceholder', 'you@example.com')}
                className="prefs-input"
                style={{ width: '100%' }}
                title={t('sync.emailTooltip', 'Email address to link to this account')}
                data-i18n-title="sync.emailTooltip"
                data-i18n-placeholder="sync.emailPlaceholder"
              />
            </div>
            <div className="form-field" style={{ marginBottom: '16px' }}>
              <label
                htmlFor="link-password-input"
                data-i18n="sync.accountPasswordLabel"
                style={{ fontSize: '0.85rem', fontWeight: 600 }}
              >
                {t('sync.accountPasswordLabel', 'Account Password')}
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="link-password-input"
                  name="link-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('sync.accountPasswordPlaceholder', 'Minimum 6 characters')}
                  className="prefs-input"
                  style={{ width: '100%', paddingRight: '36px' }}
                  title={t(
                    'sync.accountPasswordTooltip',
                    'Account password (minimum 6 characters)',
                  )}
                  data-i18n-title="sync.accountPasswordTooltip"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    window.togglePassVisibility?.('link-password-input', e.currentTarget)
                  }
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title={t('common.togglePasswordVisibility', 'Toggle password visibility')}
                  data-i18n-title="common.togglePasswordVisibility"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>
            <div
              className="modal-actions"
              style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => window.closeModal?.('modal-cloud-link-email')}
                title={t('common.cancelTooltip', 'Cancel')}
                data-i18n-title="common.cancelTooltip"
                data-i18n="common.cancel"
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                id="btn-submit-link-email"
                title={t(
                  'sync.linkEmailBtnTooltip',
                  'Link this email and password to your vault',
                )}
                data-i18n-title="sync.linkEmailBtnTooltip"
                data-i18n="sync.linkEmailBtn"
              >
                {t('sync.linkEmailBtn', 'Link Email')}
              </button>
            </div>
          </form>
        </div>
      </PortalSlot>

      {/* Cloud Sync Unlock Modal */}
      <PortalSlot targetId="modal-cloud-sync-unlock" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '440px',
            width: '90%',
            borderRadius: '12px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          }}
        >
          <form
            id="form-cloud-sync-unlock"
            onSubmit={(e) => {
              e.preventDefault();
              window.submitCloudSyncUnlock?.();
            }}
            style={{ margin: 0 }}
          >
            {/* Hidden username input for browser password managers and autofill support */}
            <input
              id="sync-unlock-username"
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
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
              }}
            >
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </span>
                <span data-i18n="sync.unlockTitle">
                  {t('sync.unlockTitle', 'Unlock Encrypted Vault')}
                </span>
              </h2>
              <button
                type="button"
                className="btn btn-secondary modal-close-icon-btn"
                onClick={() => window.cancelCloudSyncUnlock?.()}
                title={t(
                  'sync.switchWorkspaceTooltip',
                  'Exit this locked vault and choose another workspace or local folder',
                )}
                data-i18n-title="sync.switchWorkspaceTooltip"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <p
              style={{
                margin: '0.2rem 0 1rem 0',
                fontSize: '0.88rem',
                color: 'var(--text-muted)',
                lineHeight: 1.5,
              }}
              data-i18n="sync.unlockDesc"
            >
              {t(
                'sync.unlockDesc',
                'Please enter your master passphrase to unlock and synchronize your encrypted notes.',
              )}
            </p>
            <div className="form-field" style={{ marginBottom: '14px' }}>
              <label htmlFor="sync-unlock-passphrase" data-i18n="sync.masterPasswordLabel">
                {t('sync.masterPasswordLabel', 'Master Passphrase')}
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="sync-unlock-passphrase"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder={t('sync.passphrasePlaceholder', 'Enter passphrase...')}
                  className="prefs-input"
                  style={{ width: '100%', paddingRight: '36px' }}
                  title={t(
                    'sync.passphrasePlaceholder',
                    'Enter your master passphrase to decrypt notes',
                  )}
                  data-i18n-title="sync.passphrasePlaceholder"
                  data-i18n-placeholder="sync.passphrasePlaceholder"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    window.togglePassVisibility?.('sync-unlock-passphrase', e.currentTarget)
                  }
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
                  data-i18n-title="common.togglePasswordVisibility"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
              <span
                id="sync-unlock-error"
                ref={initHiddenDisplay}
                style={{
                  color: 'var(--color-high, #ef4444)',
                  fontSize: '0.8rem',
                  marginTop: '4px',
                }}
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  fontSize: '0.83rem',
                  fontWeight: 'normal',
                  textTransform: 'none',
                  color: 'var(--text)',
                  marginTop: '10px',
                }}
                title={t(
                  'sync.rememberPassphraseTooltip',
                  'Save passphrase locally to automatically unlock vault on startup',
                )}
                data-i18n-title="sync.rememberPassphraseTooltip"
              >
                <input
                  id="sync-unlock-remember-pass"
                  name="sync-unlock-remember-pass"
                  type="checkbox"
                  style={{
                    width: '16px',
                    height: '16px',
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
            </div>
            <div
              className="modal-actions"
              style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-unlock-cancel"
                onClick={() => window.cancelCloudSyncUnlock?.()}
                data-i18n="sync.switchWorkspaceBtn"
                data-i18n-title="sync.switchWorkspaceTooltip"
                title={t(
                  'sync.switchWorkspaceTooltip',
                  'Exit this locked vault and choose another workspace or local folder',
                )}
              >
                {t('sync.switchWorkspaceBtn', 'Switch Workspace')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-sync-unlock-save"
                onClick={() => window.submitCloudSyncUnlock?.(true)}
                data-i18n="sync.saveAndUnlockBtn"
                data-i18n-title="sync.saveAndUnlockTooltip"
                title={t(
                  'sync.saveAndUnlockTooltip',
                  'Unlock and remember passphrase on this device',
                )}
              >
                {t('sync.saveAndUnlockBtn', 'Save & Unlock')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                id="btn-sync-unlock-submit"
                data-i18n="sync.unlockBtn"
                data-i18n-title="sync.unlockBtnTooltip"
                title={t('sync.unlockBtnTooltip', 'Unlock your encrypted vault and sync notes')}
              >
                {t('sync.unlockBtn', 'Unlock Vault')}
              </button>
            </div>
          </form>
        </div>
      </PortalSlot>

      {/* Local Export Verification & Cloud Data Cleanup Modal */}
      <PortalSlot targetId="modal-revert-cleanup" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '620px',
            width: '94%',
            borderRadius: '14px',
            boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
            padding: '1.5rem 1.7rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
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
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
              </span>
              <span data-i18n="sync.revertCompleteModalTitle">
                {t('sync.revertCompleteModalTitle', 'Local Export Verified & Complete')}
              </span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-revert-cleanup')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div
            style={{
              marginBottom: '16px',
              padding: '12px 14px',
              borderRadius: '8px',
              background: 'color-mix(in srgb, #10b981 8%, var(--card-bg))',
              border: '1px solid color-mix(in srgb, #10b981 25%, transparent)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 700,
                color: '#10b981',
                fontSize: '0.92rem',
                marginBottom: '6px',
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span
                id="revert-cleanup-count-msg"
                ref={initTextOnce(
                  t('sync.revertVerifiedAllNotes', 'All notes and documents verified on local disk'),
                )}
                data-i18n="sync.revertVerifiedAllNotes"
              />
            </div>
            <div
              style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}
              data-i18n="sync.revertCompleteModalDesc"
            >
              {t(
                'sync.revertCompleteModalDesc',
                'Your workspace is now completely active on your local folder. All files have been decrypted and verified.',
              )}
            </div>
          </div>

          <div
            style={{
              marginBottom: '16px',
              padding: '12px 14px',
              borderRadius: '8px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
            }}
          >
            <div
              style={{
                fontSize: '0.86rem',
                fontWeight: 600,
                color: 'var(--text)',
                marginBottom: '4px',
              }}
              data-i18n="sync.revertDeletePromptTitle"
            >
              {t(
                'sync.revertDeletePromptTitle',
                'What would you like to do with your remote Firebase data?',
              )}
            </div>
            <div
              style={{ fontSize: '0.81rem', color: 'var(--text-muted)', lineHeight: 1.45 }}
              data-i18n="sync.revertDeletePromptDesc"
            >
              {t(
                'sync.revertDeletePromptDesc',
                'You can permanently delete your encrypted vault and files from Firebase to completely clear your cloud footprint, or keep them as an encrypted backup.',
              )}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.keepCloudBackupUI?.()}
              title={t(
                'sync.keepCloudDataTooltip',
                'Keep remote encrypted data in Firebase as backup',
              )}
              data-i18n-title="sync.keepCloudDataTooltip"
              data-i18n="sync.keepCloudDataBtn"
            >
              {t('sync.keepCloudDataBtn', 'Keep Cloud Backup')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-revert-delete-cloud"
              onClick={() => window.confirmDeleteCloudDataUI?.()}
              style={{ background: '#ef4444', color: '#fff', borderColor: '#dc2626' }}
              title={t(
                'sync.deleteCloudDataTooltip',
                'Permanently delete your remote encrypted vault data from Firebase',
              )}
              data-i18n-title="sync.deleteCloudDataTooltip"
              data-i18n="sync.deleteCloudDataBtn"
            >
              {t('sync.deleteCloudDataBtn', 'Delete Cloud Data')}
            </button>
          </div>
        </div>
      </PortalSlot>

      {/* Cloud Sync Password Rotation Modal */}
      <PortalSlot targetId="modal-cloud-sync-password-rotate" clearOnMount>
        <div
          className="modal"
          data-react-modal="true"
          style={{
            maxWidth: '480px',
            width: '90%',
            borderRadius: '12px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          }}
        >
          <form
            id="form-cloud-sync-rotate"
            onSubmit={(e) => {
              e.preventDefault();
              window.submitCloudSyncPasswordRotate?.();
            }}
            style={{ margin: 0 }}
          >
            {/* Hidden username input for browser password managers and autofill support */}
            <input
              id="sync-rotate-username"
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
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
              }}
            >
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 2v6h-6" />
                    <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                    <path d="M3 22v-6h6" />
                    <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                  </svg>
                </span>
                <span data-i18n="sync.rotatePasswordTitle">
                  {t('sync.rotatePasswordTitle', 'Change Master Passphrase')}
                </span>
              </h2>
              <button
                type="button"
                className="btn btn-secondary modal-close-icon-btn"
                onClick={() => window.closeModal?.('modal-cloud-sync-password-rotate')}
                title={t('common.close', 'Close dialog')}
                data-i18n-title="common.close"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <p
              style={{
                margin: '0.2rem 0 1rem 0',
                fontSize: '0.88rem',
                color: 'var(--text-muted)',
                lineHeight: 1.5,
              }}
              data-i18n="sync.rotatePasswordDesc"
            >
              {t(
                'sync.rotatePasswordDesc',
                'This will re-encrypt all notes in your vault with a new cryptographic key.',
              )}
            </p>
            <div className="form-field" style={{ marginBottom: '10px' }}>
              <label htmlFor="sync-rotate-current-pass" data-i18n="sync.currentPasswordLabel">
                {t('sync.currentPasswordLabel', 'Current Passphrase')}
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="sync-rotate-current-pass"
                  name="current-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder={t('sync.currentPasswordTooltip', 'Current passphrase...')}
                  className="prefs-input"
                  style={{ width: '100%', paddingRight: '36px' }}
                  title={t('sync.currentPasswordTooltip', 'Enter your current passphrase')}
                  data-i18n-title="sync.currentPasswordTooltip"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    window.togglePassVisibility?.('sync-rotate-current-pass', e.currentTarget)
                  }
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
                  data-i18n-title="common.togglePasswordVisibility"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="form-field" style={{ marginBottom: '10px' }}>
              <label htmlFor="sync-rotate-new-pass" data-i18n="sync.newPasswordLabel">
                {t('sync.newPasswordLabel', 'New Passphrase')}
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="sync-rotate-new-pass"
                  name="new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('sync.newPasswordTooltip', 'New strong passphrase...')}
                  className="prefs-input"
                  style={{ width: '100%', paddingRight: '36px' }}
                  minLength={10}
                  required
                  title={t('sync.newPasswordTooltip', 'Enter your new master passphrase')}
                  data-i18n-title="sync.newPasswordTooltip"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    window.togglePassVisibility?.('sync-rotate-new-pass', e.currentTarget)
                  }
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
                  data-i18n-title="common.togglePasswordVisibility"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="form-field" style={{ marginBottom: '12px' }}>
              <label htmlFor="sync-rotate-confirm-pass" data-i18n="sync.confirmPasswordLabel">
                {t('sync.confirmPasswordLabel', 'Confirm New Passphrase')}
              </label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  id="sync-rotate-confirm-pass"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t('sync.confirmPasswordTooltip', 'Repeat new passphrase...')}
                  className="prefs-input"
                  style={{ width: '100%', paddingRight: '36px' }}
                  minLength={10}
                  required
                  title={t('sync.confirmPasswordTooltip', 'Repeat your new passphrase')}
                  data-i18n-title="sync.confirmPasswordTooltip"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    window.togglePassVisibility?.('sync-rotate-confirm-pass', e.currentTarget)
                  }
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                  }}
                  title={t('common.togglePasswordVisibility', 'Toggle passphrase visibility')}
                  data-i18n-title="common.togglePasswordVisibility"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
              <span
                id="sync-rotate-error"
                ref={initHiddenDisplay}
                style={{
                  color: 'var(--color-high, #ef4444)',
                  fontSize: '0.8rem',
                  marginTop: '4px',
                }}
              />
            </div>
            <div
              className="modal-actions"
              style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => window.closeModal?.('modal-cloud-sync-password-rotate')}
                data-i18n="common.cancel"
                data-i18n-title="common.cancelTooltip"
                title={t('common.cancelTooltip', 'Close dialog without changing passphrase')}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                data-i18n="sync.changePasswordBtn"
                data-i18n-title="sync.changePasswordBtnTooltip"
                title={t(
                  'sync.changePasswordBtnTooltip',
                  'Re-encrypt entire vault with your new passphrase',
                )}
              >
                {t('sync.changePasswordBtn', 'Change & Re-encrypt')}
              </button>
            </div>
          </form>
        </div>
      </PortalSlot>

      {/* Sync Conflict Resolution Modal (A/B) */}
      <PortalSlot targetId="modal-sync-conflict" clearOnMount>
        <div
          className="modal sync-conflict-modal"
          data-react-modal="true"
          style={{
            width: 'min(960px, 94vw)',
            maxWidth: '94vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.8rem',
            padding: '1.2rem 1.5rem',
            boxSizing: 'border-box',
            borderRadius: '12px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexShrink: 0,
            }}
          >
            <div>
              <h2
                id="sync-conflict-title"
                style={{
                  margin: 0,
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background:
                      'color-mix(in srgb, var(--color-medium-text, #f59e0b) 15%, transparent)',
                    color: 'var(--color-medium-text, #f59e0b)',
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </span>
                <span data-i18n="sync.conflictModalTitle">
                  {t('sync.conflictModalTitle', 'Resolve Synchronization Conflict')}
                </span>
              </h2>
              <p
                style={{
                  margin: '4px 0 0 0',
                  fontSize: '0.86rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.4,
                }}
                data-i18n="sync.conflictModalSubtitle"
              >
                {t(
                  'sync.conflictModalSubtitle',
                  'This note was edited on another device. Select which version you want to keep. The unselected version is automatically preserved in Note History (.history).',
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary modal-close-icon-btn"
              onClick={() => window.closeModal?.('modal-sync-conflict')}
              title={t('common.close', 'Close dialog')}
              data-i18n-title="common.close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* A/B Comparison Grid */}
          <div
            className="sync-conflict-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '16px',
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <div
              className="sync-conflict-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--accent)',
                borderRadius: '10px',
                padding: '12px',
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                  flexShrink: 0,
                }}
              >
                <span
                  className="badge"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                    color: 'var(--accent)',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                  <span data-i18n="sync.conflictOptionALabel">
                    {t('sync.conflictOptionALabel', 'Option A: This Device (Local)')}
                  </span>
                </span>
                <span
                  id="conflict-local-meta"
                  style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
                />
              </div>
              <div
                id="conflict-local-preview"
                className="sync-conflict-preview"
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '10px',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)',
                  borderRadius: '8px',
                  fontSize: '0.88rem',
                  lineHeight: 1.5,
                  color: 'var(--text)',
                  minHeight: '180px',
                  maxHeight: '360px',
                }}
              />
              <div
                style={{
                  marginTop: '10px',
                  display: 'flex',
                  justifyContent: 'stretch',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary"
                  id="btn-conflict-pick-a"
                  onClick={() => window.ConflictResolverController?.resolve?.('keep_local')}
                  style={{ width: '100%', justifyContent: 'center' }}
                  title={t(
                    'sync.keepATooltip',
                    'Keep local version and archive remote version in Note History',
                  )}
                  data-i18n-title="sync.keepATooltip"
                  data-i18n="sync.keepA"
                >
                  {t('sync.keepA', 'Keep Option A (This Device)')}
                </button>
              </div>
            </div>

            <div
              className="sync-conflict-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                background: 'var(--card-bg-alt)',
                border:
                  '1px solid color-mix(in srgb, var(--color-medium-text, #f59e0b) 60%, transparent)',
                borderRadius: '10px',
                padding: '12px',
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                  flexShrink: 0,
                }}
              >
                <span
                  className="badge"
                  style={{
                    background:
                      'color-mix(in srgb, var(--color-medium-text, #f59e0b) 15%, transparent)',
                    color: 'var(--color-medium-text, #f59e0b)',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                  </svg>
                  <span data-i18n="sync.conflictOptionBLabel">
                    {t('sync.conflictOptionBLabel', 'Option B: Other Device (Remote)')}
                  </span>
                </span>
                <span
                  id="conflict-remote-meta"
                  style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
                />
              </div>
              <div
                id="conflict-remote-preview"
                className="sync-conflict-preview"
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '10px',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)',
                  borderRadius: '8px',
                  fontSize: '0.88rem',
                  lineHeight: 1.5,
                  color: 'var(--text)',
                  minHeight: '180px',
                  maxHeight: '360px',
                }}
              />
              <div
                style={{
                  marginTop: '10px',
                  display: 'flex',
                  justifyContent: 'stretch',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary"
                  id="btn-conflict-pick-b"
                  onClick={() => window.ConflictResolverController?.resolve?.('keep_remote')}
                  style={{ width: '100%', justifyContent: 'center' }}
                  title={t(
                    'sync.keepBTooltip',
                    'Keep remote version and archive local version in Note History',
                  )}
                  data-i18n-title="sync.keepBTooltip"
                  data-i18n="sync.keepB"
                >
                  {t('sync.keepB', 'Keep Option B (Other Device)')}
                </button>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 10px',
              borderRadius: '6px',
              background: 'color-mix(in srgb, var(--text-muted) 8%, transparent)',
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ flexShrink: 0 }}
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span data-i18n="sync.conflictHistoryNotice">
              {t(
                'sync.conflictHistoryNotice',
                'The unselected version is automatically preserved as a timestamped snapshot in Note History (.history) and can be restored at any time.',
              )}
            </span>
          </div>

          <div
            className="modal-actions"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '4px',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-conflict-keep-both"
              onClick={() => window.ConflictResolverController?.resolve?.('keep_both')}
              title={t(
                'sync.keepBothTooltip',
                'Save both versions by creating a separate conflict copy',
              )}
              data-i18n-title="sync.keepBothTooltip"
              data-i18n="sync.keepBoth"
            >
              {t('sync.keepBoth', 'Keep Both (Save Copy)')}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.closeModal?.('modal-sync-conflict')}
              title={t('common.cancelTooltip', 'Close dialog and review conflict later')}
              data-i18n-title="common.cancelTooltip"
              data-i18n="common.cancel"
            >
              {t('common.cancel', 'Cancel')}
            </button>
          </div>
        </div>
      </PortalSlot>
    </>
  );
}
