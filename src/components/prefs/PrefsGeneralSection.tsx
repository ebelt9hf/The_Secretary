import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { LinkIcon, MailIcon, ShieldIcon, TrashIcon, UserIcon } from '../ui/Icons';
import { initHiddenDisplay, initTextOnce } from '../ui/imperativeRefs';

const WORKING_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'cs', label: 'Čeština' },
  { code: 'es', label: 'Español' },
  { code: 'hu', label: 'Magyar' },
  { code: 'it', label: 'Italiano' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'pl', label: 'Polski' },
  { code: 'pt', label: 'Português' },
  { code: 'ro', label: 'Română' },
  { code: 'ru', label: 'Русский' },
  { code: 'sv', label: 'Svenska' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'uk', label: 'Українська' },
] as const;

/**
 * Preferences General / User Settings sections:
 * `#prefs-sec-user-info` (always positioned before `#prefs-sec-profile`),
 * `#prefs-sec-profile`, and `#prefs-sec-language`.
 */
export function PrefsGeneralSection(): React.ReactElement {
  const { t } = useI18n();

  return (
    <>
      {/* User Information & Multi-Provider Authentication Section */}
      <div className="prefs-section" id="prefs-sec-user-info" ref={initHiddenDisplay}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <UserIcon size={18} className="app-icon" />
          <span data-i18n="sync.userInfoSectionTitle">
            {t('sync.userInfoSectionTitle', 'User Information & Authentication')}
          </span>
        </h3>
        <p
          className="prefs-desc"
          style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: '0 0 12px 0' }}
          data-i18n="sync.userInfoSectionDesc"
        >
          {t(
            'sync.userInfoSectionDesc',
            'Authenticate and link multiple sign-in methods (Google, Email, Magic Link, Passphrase) to access your zero-knowledge encrypted vault from any device.',
          )}
        </p>

        {/* Current User Account Overview Card */}
        <div className="prefs-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <div
            style={{
              width: '100%',
              padding: '14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(16,185,129,0.2))',
                    border: '1px solid var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent)',
                    fontWeight: 700,
                    fontSize: '1.1rem',
                  }}
                  id="prefs-user-avatar"
                  ref={initTextOnce('U')}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      id="prefs-user-display-name"
                      ref={initTextOnce('User Account')}
                      style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text)' }}
                    />
                    <span
                      id="prefs-user-session-badge"
                      ref={initTextOnce('Cloud Connected')}
                      style={{
                        fontSize: '0.7rem',
                        padding: '2px 8px',
                        borderRadius: '10px',
                        fontWeight: 600,
                        background: 'rgba(99,102,241,0.15)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(99,102,241,0.3)',
                      }}
                    />
                  </div>
                  <div
                    id="prefs-user-email-text"
                    ref={initTextOnce('user@example.com')}
                    style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}
                  />
                  <div
                    id="prefs-user-uid-text"
                    ref={initTextOnce('UID: user-123456')}
                    style={{
                      fontSize: '0.72rem',
                      fontFamily: 'monospace',
                      color: 'var(--text-muted)',
                      marginTop: '2px',
                    }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-switch-account"
                  onClick={() => {
                    window.openModal?.('modal-cloud-sync-setup');
                    window.switchSyncSetupTab?.('signin');
                  }}
                  title={t(
                    'sync.accountSignInTooltip',
                    'Sign in or switch to a different cloud account',
                  )}
                  data-i18n-title="sync.accountSignInTooltip"
                  data-i18n="sync.accountSignInBtn"
                >
                  {t('sync.accountSignInBtn', 'Switch User')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-signout"
                  onClick={() => window.handleLogOffUI?.()}
                  title={t('sync.accountSignOutTooltip', 'Sign out from your cloud account on this device')}
                  data-i18n-title="sync.accountSignOutTooltip"
                  data-i18n="sync.accountSignOutBtn"
                >
                  {t('sync.accountSignOutBtn', 'Sign Out')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Linked Authentication Methods */}
        <div
          className="prefs-row"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px', marginTop: '12px' }}
        >
          <span className="prefs-label" data-i18n="sync.linkedAuthMethodsTitle">
            {t('sync.linkedAuthMethodsTitle', 'Available Authentication Methods')}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
            {/* 1. Master Passphrase (E2EE) */}
            <div
              id="auth-method-row-passphrase"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '30px',
                    height: '30px',
                    borderRadius: '6px',
                    background: 'rgba(16,185,129,0.15)',
                    color: '#10b981',
                  }}
                >
                  <ShieldIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodPassphraseTitle"
                  >
                    {t('sync.authMethodPassphraseTitle', 'Master Passphrase (Zero-Knowledge)')}
                  </div>
                  <small
                    style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                    data-i18n="sync.authMethodPassphraseDesc"
                  >
                    {t(
                      'sync.authMethodPassphraseDesc',
                      'Client-side AES-256-GCM key used to decrypt notes locally.',
                    )}
                  </small>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  id="auth-method-passphrase-badge"
                  ref={initTextOnce('Active')}
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 600,
                    background: 'rgba(16,185,129,0.15)',
                    color: '#10b981',
                    border: '1px solid rgba(16,185,129,0.3)',
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-auth-change-pass"
                  onClick={() => window.openPassphraseRotateUI?.()}
                  title={t('sync.rotatePassTooltip', 'Change your master encryption passphrase')}
                  data-i18n-title="sync.rotatePassTooltip"
                  data-i18n="sync.rotatePassBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.rotatePassBtn', 'Change Passphrase')}
                </button>
              </div>
            </div>

            {/* 2. Google Sign-In */}
            <div
              id="auth-method-row-google"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '30px',
                    height: '30px',
                    borderRadius: '6px',
                    background: 'rgba(66,133,244,0.15)',
                  }}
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
                </span>
                <div>
                  <div
                    style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodGoogleTitle"
                  >
                    {t('sync.authMethodGoogleTitle', 'Google Account')}
                  </div>
                  <small
                    id="auth-method-google-desc"
                    ref={initTextOnce(
                      t(
                        'sync.authMethodGoogleDesc',
                        'Sign in with one click using your Google account.',
                      ),
                    )}
                    style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                    data-i18n="sync.authMethodGoogleDesc"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} id="auth-method-google-action-wrap">
                <span
                  id="badge-auth-google"
                  ref={initTextOnce(t('sync.authStatusNotLinked', 'Not Linked'))}
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 600,
                    background: 'rgba(255,255,255,0.08)',
                    color: 'var(--text-muted)',
                  }}
                  data-i18n="sync.authStatusNotLinked"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-link-auth-google"
                  onClick={() => window.linkCloudSyncGoogleUI?.()}
                  title={t('sync.linkGoogleTooltip', 'Link your Google account to this vault')}
                  data-i18n-title="sync.linkGoogleTooltip"
                  data-i18n="sync.linkGoogleBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.linkGoogleBtn', 'Link Google')}
                </button>
              </div>
            </div>

            {/* 3. Email & Password */}
            <div
              id="auth-method-row-email"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '30px',
                    height: '30px',
                    borderRadius: '6px',
                    background: 'rgba(168,85,247,0.15)',
                    color: '#a855f7',
                  }}
                >
                  <MailIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodEmailTitle"
                  >
                    {t('sync.authMethodEmailTitle', 'Email & Password')}
                  </div>
                  <small
                    id="auth-method-email-desc"
                    ref={initTextOnce(
                      t(
                        'sync.authMethodEmailDesc',
                        'Authenticate with standard email address and password.',
                      ),
                    )}
                    style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                    data-i18n="sync.authMethodEmailDesc"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} id="auth-method-email-action-wrap">
                <span
                  id="badge-auth-email"
                  ref={initTextOnce(t('sync.authStatusNotLinked', 'Not Linked'))}
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 600,
                    background: 'rgba(255,255,255,0.08)',
                    color: 'var(--text-muted)',
                  }}
                  data-i18n="sync.authStatusNotLinked"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-link-auth-email"
                  onClick={() => window.openLinkEmailModalUI?.()}
                  title={t('sync.linkEmailTooltip', 'Link an email address and password to this vault')}
                  data-i18n-title="sync.linkEmailTooltip"
                  data-i18n="sync.linkEmailBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.linkEmailBtn', 'Link Email')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-reset-pass"
                  ref={initHiddenDisplay}
                  onClick={() => window.openPasswordResetModalUI?.()}
                  title={t('sync.accountResetPassTooltip', 'Send password reset link to your email')}
                  data-i18n-title="sync.accountResetPassTooltip"
                  data-i18n="sync.accountResetPassBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.accountResetPassBtn', 'Reset Password')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-unlink-auth-email"
                  ref={initHiddenDisplay}
                  onClick={() => window.unlinkEmailAccountUI?.()}
                  title={t('sync.unlinkEmailTooltip', 'Unlink this email address from your account')}
                  data-i18n-title="sync.unlinkEmailTooltip"
                  data-i18n="sync.unlinkEmailBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.unlinkEmailBtn', 'Unlink Email')}
                </button>
              </div>
            </div>

            {/* 4. Email Magic Link */}
            <div
              id="auth-method-row-magic"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '6px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '30px',
                    height: '30px',
                    borderRadius: '6px',
                    background: 'rgba(245,158,11,0.15)',
                    color: '#f59e0b',
                  }}
                >
                  <LinkIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodMagicTitle"
                  >
                    {t('sync.authMethodMagicTitle', 'Email Magic Link')}
                  </div>
                  <small
                    style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                    data-i18n="sync.authMethodMagicDesc"
                  >
                    {t(
                      'sync.authMethodMagicDesc',
                      'Send passwordless one-time login links directly to your inbox.',
                    )}
                  </small>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-send-magic"
                  onClick={() => window.sendMagicLinkForCurrentAccountUI?.()}
                  title={t(
                    'sync.sendMagicLinkTooltip',
                    'Send passwordless sign-in link to your email inbox',
                  )}
                  data-i18n-title="sync.sendMagicLinkTooltip"
                  data-i18n="sync.sendMagicLinkBtn"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                >
                  {t('sync.sendMagicLinkBtn', 'Send Link')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Danger Zone: User Account & Data Deletion Card */}
        <div
          className="prefs-row"
          id="prefs-danger-zone-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '16px',
          }}
        >
          <span
            className="prefs-label"
            style={{ color: 'var(--color-danger, #ef4444)', fontWeight: 700 }}
            data-i18n="prefs.dangerZoneTitle"
          >
            {t('prefs.dangerZoneTitle', 'Danger Zone')}
          </span>
          <div
            style={{
              width: '100%',
              padding: '14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 30%, transparent)',
              borderRadius: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#ef4444',
                  }}
                >
                  <TrashIcon size={18} />
                </span>
                <div>
                  <div
                    style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}
                    data-i18n="prefs.deleteUserCardTitle"
                  >
                    {t('prefs.deleteUserCardTitle', 'Delete User & Data')}
                  </div>
                  <div
                    style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}
                    data-i18n="prefs.deleteUserCardDesc"
                  >
                    {t(
                      'prefs.deleteUserCardDesc',
                      'Permanently delete your user account and erase all notes, tasks, and data.',
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger"
                id="btn-user-delete-account"
                onClick={() => window.openDeleteUserConfirmModalUI?.()}
                title={t(
                  'prefs.deleteUserTooltip',
                  'Open confirmation to permanently delete user account and all data',
                )}
                data-i18n-title="prefs.deleteUserTooltip"
                data-i18n="prefs.deleteUserBtn"
              >
                {t('prefs.deleteUserBtn', 'Delete User & Data')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Collaborator Profile */}
      <div className="prefs-section" id="prefs-sec-profile">
        <h3>{t('prefs.collaboratorProfile', 'Collaborator Profile')}</h3>
        <div className="prefs-row">
          <label className="prefs-label" htmlFor="prefs-username">
            {t('common.firstRunNamePrompt', 'My Name (alias for "me")')}
          </label>
          <input
            id="prefs-username"
            name="prefs-username"
            type="text"
            className="prefs-input"
            style={{ maxWidth: '200px' }}
            onChange={(e) => window.prefsUsernameChanged?.(e.target.value)}
            placeholder={t('setupWizard.userNamePlaceholder', 'e.g. Alex')}
            title={t('setupWizard.userNameTooltip', 'Your name as an alias for "me"')}
          />
        </div>
      </div>

      {/* Language Selection */}
      <div className="prefs-section" id="prefs-sec-language">
        <h3 data-i18n="prefs.language">{t('prefs.language', 'Language')}</h3>
        <div className="prefs-row">
          <label className="prefs-label" htmlFor="prefs-language" data-i18n="prefs.appLanguage">
            {t('prefs.appLanguage', 'App Language')}
          </label>
          <select
            id="prefs-language"
            name="prefs-language"
            className="prefs-input"
            onChange={(e) => window.prefsLanguageChanged?.(e.target.value)}
            title={t('prefs.chooseLanguage', 'Choose the app interface language')}
            data-i18n-title="prefs.appLanguageTooltip"
          />
        </div>
        <div className="prefs-row">
          <label
            className="prefs-label"
            htmlFor="prefs-working-language"
            data-i18n="prefs.workingLanguage"
          >
            {t('prefs.workingLanguage', 'Working Language')}
          </label>
          <select
            id="prefs-working-language"
            name="prefs-working-language"
            className="prefs-input"
            onChange={(e) => window.prefsWorkingLanguageChanged?.(e.target.value)}
            title={t(
              'prefs.workingLanguageTooltip',
              'Choose the working language for note templates and 1-on-1 notes',
            )}
            data-i18n-title="prefs.workingLanguageTooltip"
          >
            {WORKING_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
          <small
            className="prefs-desc"
            style={{ display: 'block', color: '#6b7280', marginTop: '.3rem' }}
            data-i18n="prefs.workingLanguageDesc"
          >
            {t(
              'prefs.workingLanguageDesc',
              'Language used for note templates, meeting structures, and automatic note generation.',
            )}
          </small>
        </div>
      </div>
    </>
  );
}
