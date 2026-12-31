import React from 'react';
import { getSupportedLanguages, useI18n } from '../../bridge/useI18n';
import { isDesktopApp } from '../../services/platformGateway';
import { useCloudSyncUiState } from '../../store/appChromeStore';
import { openAppModal } from '../../store/modalStore';
import { patchPrefsForm, useActivePrefsTab, usePrefsForm } from '../../store/prefsStore';
import { LinkIcon, MailIcon, ShieldIcon, TrashIcon, UserIcon } from '../ui/Icons';
import { PrefsSection, SettingRow } from '../ui/PrefsPrimitives';

/**
 * Preferences General / User Settings sections:
 * `#prefs-sec-user-info` (always positioned before `#prefs-sec-profile`),
 * `#prefs-sec-profile`, and `#prefs-sec-language`.
 */
export function PrefsGeneralSection(): React.ReactElement {
  const { lang, t } = useI18n();
  const supportedLanguages = getSupportedLanguages();
  const cloudSync = useCloudSyncUiState();
  const isFirebase = cloudSync?.engine === 'firebase';
  const user = cloudSync?.user || null;
  const linkedProviders = user?.linkedProviders || [];
  const hasGoogle = linkedProviders.some((p) => p.providerId === 'google.com');
  const hasPassword =
    linkedProviders.some((p) => p.providerId === 'password') ||
    (Boolean(user?.email) && !user?.isAnonymous && !hasGoogle);

  const activeTab = useActivePrefsTab();
  const form = usePrefsForm();
  const generalDisplay = activeTab === 'general' ? 'block' : 'none';
  const isUserInfoVisible = activeTab === 'general' || (activeTab === 'sync' && isFirebase);

  const avatarText = cloudSync
    ? isFirebase
      ? user?.email
        ? user.email.charAt(0).toUpperCase()
        : user?.isAnonymous
          ? 'G'
          : 'P'
      : cloudSync.username
        ? cloudSync.username.charAt(0).toUpperCase()
        : 'L'
    : 'U';

  const displayName = cloudSync
    ? isFirebase
      ? user?.email
        ? user.email.split('@')[0]
        : user?.isAnonymous
          ? t('sync.accountGuestSession', 'Guest Session')
          : t('sync.authMethodPassphraseTitle', 'Passphrase Vault')
      : cloudSync.username || t('sync.engineOptionFs', 'Local Filesystem User')
    : 'User Account';

  const sessionBadge = cloudSync
    ? isFirebase
      ? user?.isAnonymous
        ? t('sync.accountGuestSession', 'Guest Session')
        : user?.email
          ? t('sync.authStatusLinked', 'Linked')
          : t('sync.authStatusActive', 'Active')
      : t('sync.activeStorageLocalFolder', 'Local Storage Active')
    : 'Cloud Connected';

  const emailText = cloudSync
    ? isFirebase
      ? user?.email
        ? user.email
        : user?.isAnonymous
          ? t('sync.accountGuestSession', 'Guest / Anonymous')
          : user?.isVaultLogin
            ? cloudSync.syncCode || ''
            : t('sync.authStatusNotLinked', 'Not Linked')
      : t('sync.folderStoringDesc', 'Notes and tasks stored locally')
    : 'user@example.com';

  const uidText = cloudSync
    ? isFirebase && user?.uid
      ? `UID: ${user.uid}`
      : ''
    : 'UID: user-123456';

  // Changing the passphrase also changes this login, which other sign-in methods would get in the way of
  const otherMethodDisplay = user?.isVaultLogin ? 'none' : 'flex';
  const passphraseRowDisplay = cloudSync ? (isFirebase ? 'flex' : 'none') : 'flex';
  const passphraseBadgeText = cloudSync
    ? cloudSync.vaultUnlocked
      ? t('sync.authStatusActive', 'Active')
      : t('sync.statusLocked', 'Vault Locked')
    : 'Active';
  const passphraseBadgeBg =
    cloudSync && !cloudSync.vaultUnlocked ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.15)';
  const passphraseBadgeColor =
    cloudSync && !cloudSync.vaultUnlocked ? 'var(--color-danger-text)' : 'var(--color-success-text)';
  const passphraseBadgeBorder =
    cloudSync && !cloudSync.vaultUnlocked ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)';

  return (
    <>
      {/* User Information & Multi-Provider Authentication Section */}
      <PrefsSection
        id="prefs-sec-user-info"
        style={{ display: isUserInfoVisible ? 'block' : 'none' }}
        icon={<UserIcon size={18} className="app-icon" />}
        title={t('sync.userInfoSectionTitle', 'User Information & Authentication')}
        titleI18n="sync.userInfoSectionTitle"
        titleStyle={{ marginBottom: '4px' }}
        description={t(
          'sync.userInfoSectionDesc',
          'Authenticate and link multiple sign-in methods (Google, Email, Magic Link, Passphrase) to access your zero-knowledge encrypted vault from any device.',
        )}
        descriptionI18n="sync.userInfoSectionDesc"
        descriptionStyle={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)', margin: '0 0 12px 0' }}
      >
        {/* Current User Account Overview Card */}
        <SettingRow style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <div
            style={{
              width: '100%',
              padding: '14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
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
                    color: 'var(--accent-text)',
                    fontWeight: 700,
                    fontSize: 'var(--font-size-lg)',
                  }}
                  id="prefs-user-avatar"
                >
                  {avatarText}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      id="prefs-user-display-name"
                      style={{ fontSize: 'var(--font-size-body)', fontWeight: 700, color: 'var(--text)' }}
                    >
                      {displayName}
                    </span>
                    <span
                      id="prefs-user-session-badge"
                      style={{
                        fontSize: 'var(--font-size-micro)',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-md)',
                        fontWeight: 600,
                        background: 'rgba(99,102,241,0.15)',
                        color: 'var(--accent-text)',
                        border: '1px solid rgba(99,102,241,0.3)',
                      }}
                    >
                      {sessionBadge}
                    </span>
                  </div>
                  <div
                    id="prefs-user-email-text"
                    style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', marginTop: '2px' }}
                  >
                    {emailText}
                  </div>
                  <div
                    id="prefs-user-uid-text"
                    style={{
                      fontSize: 'var(--font-size-caption)',
                      fontFamily: 'monospace',
                      color: 'var(--text-muted)',
                      marginTop: '2px',
                    }}
                  >
                    {uidText}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-switch-account"
                  onClick={() => {
                    openAppModal('modal-cloud-sync-setup');
                    window.switchSyncSetupTab?.('signin');
                  }}
                  title={t(
                    'sync.accountSignInTooltip',
                    'Sign in or switch to a different cloud account',
                  )}
                  data-i18n-title="sync.accountSignInTooltip"
                  data-i18n="sync.accountSignInBtn"
                >
                  {cloudSync && !isFirebase
                    ? t('sync.accountSignInBtn', 'Sign In / Connect Cloud')
                    : t('sync.accountSignInBtn', 'Switch User')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-signout"
                  onClick={() => window.handleLogOffUI?.()}
                  title={t('sync.accountSignOutTooltip', 'Sign out from your cloud account on this device')}
                  data-i18n-title="sync.accountSignOutTooltip"
                  data-i18n="sync.accountSignOutBtn"
                  style={cloudSync && !isFirebase ? { display: 'none' } : undefined}
                >
                  {t('sync.accountSignOutBtn', 'Sign Out')}
                </button>
              </div>
            </div>
          </div>
        </SettingRow>

        {/* Linked Authentication Methods */}
        <SettingRow
          label={t('sync.linkedAuthMethodsTitle', 'Available Authentication Methods')}
          labelI18n="sync.linkedAuthMethodsTitle"
          labelAsSpan
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px', marginTop: '12px' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
            {/* 1. Master Passphrase (E2EE) */}
            <div
              id="auth-method-row-passphrase"
              style={{
                display: passphraseRowDisplay,
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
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
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(16,185,129,0.15)',
                    color: 'var(--color-success-text)',
                  }}
                >
                  <ShieldIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodPassphraseTitle"
                  >
                    {t('sync.authMethodPassphraseTitle', 'Master Passphrase (Zero-Knowledge)')}
                  </div>
                  <small
                    style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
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
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    background: passphraseBadgeBg,
                    color: passphraseBadgeColor,
                    border: `1px solid ${passphraseBadgeBorder}`,
                  }}
                >
                  {passphraseBadgeText}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-auth-change-pass"
                  onClick={() => window.openPassphraseRotateUI?.()}
                  title={t('sync.rotatePassTooltip', 'Change your master encryption passphrase')}
                  data-i18n-title="sync.rotatePassTooltip"
                  data-i18n="sync.rotatePassBtn"
                  style={{ padding: '4px 10px', fontSize: 'var(--font-size-small)' }}
                >
                  {t('sync.rotatePassBtn', 'Change Passphrase')}
                </button>
              </div>
            </div>

            {/* 2. Google Sign-In */}
            <div
              id="auth-method-row-google"
              style={{
                display: otherMethodDisplay,
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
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
                    borderRadius: 'var(--radius-sm)',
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
                    style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodGoogleTitle"
                  >
                    {t('sync.authMethodGoogleTitle', 'Google Account')}
                  </div>
                  <small
                    id="auth-method-google-desc"
                    style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
                    data-i18n="sync.authMethodGoogleDesc"
                  >
                    {t(
                      'sync.authMethodGoogleDesc',
                      'Sign in with one click using your Google account.',
                    )}
                  </small>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} id="auth-method-google-action-wrap">
                <span
                  id="badge-auth-google"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    background: hasGoogle ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.08)',
                    color: hasGoogle ? 'var(--color-success-text)' : 'var(--text-muted)',
                  }}
                  data-i18n="sync.authStatusNotLinked"
                >
                  {hasGoogle
                    ? t('sync.authStatusLinked', 'Linked')
                    : t('sync.authStatusNotLinked', 'Not Linked')}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-link-auth-google"
                  onClick={() => window.linkCloudSyncGoogleUI?.()}
                  title={t('sync.linkGoogleTooltip', 'Link your Google account to this vault')}
                  data-i18n-title="sync.linkGoogleTooltip"
                  data-i18n="sync.linkGoogleBtn"
                  style={{
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    display: hasGoogle || isDesktopApp() ? 'none' : 'inline-flex', // its window opens in the browser
                  }}
                >
                  {t('sync.linkGoogleBtn', 'Link Google')}
                </button>
              </div>
            </div>

            {/* 3. Email & Password */}
            <div
              id="auth-method-row-email"
              style={{
                display: otherMethodDisplay,
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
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
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(168,85,247,0.15)',
                    color: '#a855f7',
                  }}
                >
                  <MailIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodEmailTitle"
                  >
                    {t('sync.authMethodEmailTitle', 'Email & Password')}
                  </div>
                  <small
                    id="auth-method-email-desc"
                    style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
                    data-i18n="sync.authMethodEmailDesc"
                  >
                    {t(
                      'sync.authMethodEmailDesc',
                      'Authenticate with standard email address and password.',
                    )}
                  </small>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} id="auth-method-email-action-wrap">
                <span
                  id="badge-auth-email"
                  style={{
                    fontSize: 'var(--font-size-caption)',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    background: hasPassword ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.08)',
                    color: hasPassword ? 'var(--color-success-text)' : 'var(--text-muted)',
                  }}
                  data-i18n="sync.authStatusNotLinked"
                >
                  {hasPassword
                    ? t('sync.authStatusLinked', 'Linked')
                    : t('sync.authStatusNotLinked', 'Not Linked')}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-link-auth-email"
                  onClick={() => window.openLinkEmailModalUI?.()}
                  title={t('sync.linkEmailTooltip', 'Link an email address and password to this vault')}
                  data-i18n-title="sync.linkEmailTooltip"
                  data-i18n="sync.linkEmailBtn"
                  style={{
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    display: hasPassword ? 'none' : 'inline-flex',
                  }}
                >
                  {t('sync.linkEmailBtn', 'Link Email')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-user-reset-pass"
                  onClick={() => window.openPasswordResetModalUI?.()}
                  title={t('sync.accountResetPassTooltip', 'Send password reset link to your email')}
                  data-i18n-title="sync.accountResetPassTooltip"
                  data-i18n="sync.accountResetPassBtn"
                  style={{
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    display: isFirebase && hasPassword && user?.email ? 'inline-flex' : 'none',
                  }}
                >
                  {t('sync.accountResetPassBtn', 'Reset Password')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-unlink-auth-email"
                  onClick={() => window.unlinkEmailAccountUI?.()}
                  title={t('sync.unlinkEmailTooltip', 'Unlink this email address from your account')}
                  data-i18n-title="sync.unlinkEmailTooltip"
                  data-i18n="sync.unlinkEmailBtn"
                  style={{
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    display: isFirebase && hasPassword && user?.email ? 'inline-flex' : 'none',
                  }}
                >
                  {t('sync.unlinkEmailBtn', 'Unlink Email')}
                </button>
              </div>
            </div>

            {/* 4. Email Magic Link */}
            <div
              id="auth-method-row-magic"
              style={{
                display: otherMethodDisplay,
                justifyContent: 'space-between',
                alignItems: 'center',
                width: '100%',
                padding: '10px 14px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: 'var(--radius-sm)',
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
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(245,158,11,0.15)',
                    color: 'var(--color-warning-text)',
                  }}
                >
                  <LinkIcon size={16} />
                </span>
                <div>
                  <div
                    style={{ fontSize: 'var(--font-size-ui)', fontWeight: 600, color: 'var(--text)' }}
                    data-i18n="sync.authMethodMagicTitle"
                  >
                    {t('sync.authMethodMagicTitle', 'Email Magic Link')}
                  </div>
                  <small
                    style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-caption)' }}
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
                  style={{
                    padding: '4px 10px',
                    fontSize: 'var(--font-size-small)',
                    display: !cloudSync || (user?.email && !user.isAnonymous) ? 'inline-flex' : 'none',
                  }}
                >
                  {t('sync.sendMagicLinkBtn', 'Send Link')}
                </button>
              </div>
            </div>
          </div>
        </SettingRow>

        {/* Danger Zone: User Account & Data Deletion Card */}
        <SettingRow
          id="prefs-danger-zone-row"
          label={t('prefs.dangerZoneTitle', 'Danger Zone')}
          labelI18n="prefs.dangerZoneTitle"
          labelAsSpan
          labelStyle={{ color: 'var(--color-danger-text)', fontWeight: 700 }}
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              padding: '14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid color-mix(in srgb, var(--color-danger, #ef4444) 30%, transparent)',
              borderRadius: 'var(--radius-md)',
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
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: 'var(--color-danger-text)',
                  }}
                >
                  <TrashIcon size={18} />
                </span>
                <div>
                  <div
                    style={{ fontSize: 'var(--font-size-ui)', fontWeight: 700, color: 'var(--text)' }}
                    data-i18n="prefs.deleteUserCardTitle"
                  >
                    {t('prefs.deleteUserCardTitle', 'Delete User & Data')}
                  </div>
                  <div
                    style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', marginTop: '2px' }}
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
        </SettingRow>
      </PrefsSection>

      {/* Collaborator Profile */}
      <PrefsSection
        id="prefs-sec-profile"
        style={{ display: generalDisplay }}
        title={t('prefs.collaboratorProfile', 'Collaborator Profile')}
      >
        <SettingRow
          label={t('common.firstRunNamePrompt', 'My Name (alias for "me")')}
          htmlFor="prefs-username"
        >
          <input
            id="prefs-username"
            name="prefs-username"
            type="text"
            className="prefs-input"
            style={{ maxWidth: '200px' }}
            value={form.username}
            onChange={(e) => {
              patchPrefsForm({ username: e.target.value });
              window.prefsUsernameChanged?.(e.target.value);
            }}
            placeholder={t('setupWizard.userNamePlaceholder', 'e.g. Alex')}
            title={t('setupWizard.userNameTooltip', 'Your name as an alias for "me"')}
          />
        </SettingRow>
      </PrefsSection>

      {/* Language Selection */}
      <PrefsSection
        id="prefs-sec-language"
        style={{ display: generalDisplay }}
        title={t('prefs.language', 'Language')}
        titleI18n="prefs.language"
      >
        <SettingRow
          label={t('prefs.appLanguage', 'App Language')}
          labelI18n="prefs.appLanguage"
          htmlFor="prefs-language"
        >
          <select
            id="prefs-language"
            name="prefs-language"
            className="prefs-input"
            value={lang}
            onChange={(e) => window.prefsLanguageChanged?.(e.target.value)}
            title={t('prefs.chooseLanguage', 'Choose the app interface language')}
            data-i18n-title="prefs.appLanguageTooltip"
          >
            {supportedLanguages.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow
          label={t('prefs.workingLanguage', 'Working Language')}
          labelI18n="prefs.workingLanguage"
          htmlFor="prefs-working-language"
          hint={t(
            'prefs.workingLanguageDesc',
            'Language used for note templates, meeting structures, and automatic note generation.',
          )}
          hintI18n="prefs.workingLanguageDesc"
          hintClassName="prefs-desc"
        >
          <select
            id="prefs-working-language"
            name="prefs-working-language"
            className="prefs-input"
            value={form.workingLanguage}
            onChange={(e) => {
              patchPrefsForm({ workingLanguage: e.target.value });
              window.prefsWorkingLanguageChanged?.(e.target.value);
            }}
            title={t(
              'prefs.workingLanguageTooltip',
              'Choose the working language for note templates and 1-on-1 notes',
            )}
            data-i18n-title="prefs.workingLanguageTooltip"
          >
            {supportedLanguages.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </SettingRow>
      </PrefsSection>
    </>
  );
}
