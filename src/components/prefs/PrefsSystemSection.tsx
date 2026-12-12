import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { FolderIcon, RefreshIcon, UserIcon } from '../ui/Icons';
import { PasswordField } from '../ui/ModalPrimitives';
import { initHiddenDisplay, initReadOnly, initTextOnce } from '../ui/imperativeRefs';

/**
 * Preferences System & Cloud Sync sections:
 * `#prefs-sec-maintenance`, `#prefs-sec-help`, `#prefs-sec-about`,
 * `#prefs-sec-folder`, and `#prefs-sec-sync`.
 */
export function PrefsSystemSection({
  appVersion,
}: {
  appVersion: string;
}): React.ReactElement {
  const { t } = useI18n();

  return (
    <>
      <div className="prefs-section" id="prefs-sec-maintenance">
        <h3 data-i18n="prefs.maintenanceTitle">{t('prefs.maintenanceTitle', 'Index & Maintenance')}</h3>
        <div className="prefs-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span
              className="prefs-label"
              id="prefs-rebuild-index-label"
              data-i18n="prefs.rebuildIndexLabel"
            >
              {t('prefs.rebuildIndexLabel', 'Reconstruct Index')}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => window.rebuildAll?.()}
              title={t('prefs.rebuildIndexes', 'Rebuild the notes and todos indexes')}
              data-i18n-title="prefs.rebuildIndexes"
            >
              <RefreshIcon size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.rebuild">{t('prefs.rebuild', 'Rebuild')}</span>
            </button>
          </div>
          <small
            id="prefs-rebuild-index-desc"
            className="prefs-desc"
            style={{ color: '#6b7280', fontSize: '0.8rem', margin: 0 }}
            data-i18n="prefs.rebuildIndexDesc"
          >
            {t(
              'prefs.rebuildIndexDesc',
              'Rescans note files in your workspace folder, registers new orphan files, and removes deleted notes from the app index.',
            )}
          </small>
        </div>
      </div>

      <div className="prefs-section" id="prefs-sec-help">
        <h3 data-i18n="prefs.helpAndTutorial">{t('prefs.helpAndTutorial', 'Help & Tutorial')}</h3>
        <div className="prefs-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span
              className="prefs-label"
              id="prefs-setup-wizard-label"
              data-i18n="prefs.setupWizardLabel"
            >
              {t('prefs.setupWizardLabel', 'First Startup Wizard')}
            </span>
            <button
              type="button"
              className="btn"
              id="prefs-setup-wizard-btn"
              onClick={() => window.SetupWizardController?.open?.()}
              title={t(
                'prefs.runSetupWizardTooltip',
                'Relaunch the initial setup wizard to reconfigure workspace settings',
              )}
              data-i18n-title="prefs.runSetupWizardTooltip"
              data-i18n="prefs.runSetupWizardBtn"
            >
              {t('prefs.runSetupWizardBtn', 'Run Setup Wizard')}
            </button>
          </div>
          <small
            id="prefs-setup-wizard-desc"
            className="prefs-desc"
            style={{ color: '#6b7280', fontSize: '0.8rem', margin: 0 }}
            data-i18n="prefs.setupWizardDesc"
          >
            {t(
              'prefs.setupWizardDesc',
              'Relaunches the step-by-step setup wizard to configure folder location, AI options, and default workspace parameters.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px', marginTop: '12px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span
              className="prefs-label"
              id="prefs-tutorial-label"
              data-i18n="prefs.interactiveTutorial"
            >
              {t('prefs.interactiveTutorial', 'Interactive Tutorial')}
            </span>
            <button
              type="button"
              className="btn"
              id="prefs-tutorial-btn"
              onClick={() => window.startTutorial?.()}
              title={t('prefs.startTourTooltip', 'Launch the interactive application tour')}
              data-i18n-title="prefs.startTourTooltip"
              data-i18n="prefs.startTour"
            >
              {t('prefs.startTour', 'Start Tour')}
            </button>
          </div>
          <small
            id="prefs-tutorial-desc"
            className="prefs-desc"
            style={{ color: '#6b7280', fontSize: '0.8rem', margin: 0 }}
            data-i18n="prefs.tutorialDesc"
          >
            {t(
              'prefs.tutorialDesc',
              'Launches the guided walkthrough introducing key views, keyboard shortcuts, and board features.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          id="prefs-row-pwa-install"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px', marginTop: '12px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span className="prefs-label" id="prefs-pwa-install-label" data-i18n="pwa.installApp">
              {t('pwa.installApp', 'Install App')}
            </span>
            <button
              type="button"
              className="btn"
              id="btn-prefs-pwa-install"
              ref={initHiddenDisplay}
              onClick={() => window.PwaManager?.promptInstall?.()}
              title={t('pwa.installTooltip', 'Install Secretary as a standalone desktop application')}
              data-i18n-title="pwa.installTooltip"
              data-i18n="pwa.installApp"
            >
              {t('pwa.installApp', 'Install App')}
            </button>
            <span
              id="prefs-pwa-installed-status"
              ref={initHiddenDisplay}
              style={{ color: 'var(--success)', fontSize: '0.85rem' }}
              data-i18n="pwa.standaloneRunning"
            >
              {t('pwa.standaloneRunning', 'Running in standalone window')}
            </span>
          </div>
          <small
            id="prefs-pwa-install-desc"
            className="prefs-desc"
            style={{ color: '#6b7280', fontSize: '0.8rem', margin: 0 }}
            data-i18n="pwa.installTooltip"
          >
            {t('pwa.installTooltip', 'Install Secretary as a standalone desktop application.')}
          </small>
        </div>
      </div>

      <div className="prefs-section" id="prefs-sec-about">
        <h3 data-i18n="prefs.aboutTitle">{t('prefs.aboutTitle', 'About')}</h3>
        <div className="prefs-row">
          <span
            className="prefs-label"
            id="prefs-about-version-label"
            data-i18n="prefs.versionLabel"
          >
            {t('prefs.versionLabel', 'Application Version')}
          </span>
          <span
            id="prefs-about-version"
            ref={initTextOnce(appVersion)}
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 600,
              color: 'var(--text)',
            }}
          />
        </div>
      </div>

      <div className="prefs-section" id="prefs-sec-folder">
        <h3 data-i18n="prefs.folder">{t('prefs.folder', 'Folder')}</h3>
        <div className="prefs-row">
          <span className="prefs-label" data-i18n="prefs.savedFolder">
            {t('prefs.savedFolder', 'Saved folder')}
          </span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span
              id="prefs-folder-name"
              ref={initTextOnce(t('prefs.notSet', 'Not set'))}
              style={{ color: '#6b7280' }}
            />
            <button
              type="button"
              className="btn"
              onClick={() => window.changeFolderFromPrefs?.()}
              title={t('prefs.pickFolder', 'Pick a different folder')}
              data-i18n-title="prefs.pickFolder"
              data-i18n="prefs.change"
            >
              {t('prefs.change', 'Change')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => window.clearSavedFolder?.()}
              title={t('prefs.forgetFolder', 'Forget the remembered folder')}
              data-i18n-title="prefs.forgetFolder"
              data-i18n="prefs.forget"
            >
              {t('prefs.forget', 'Forget')}
            </button>
          </div>
        </div>
      </div>

      <div className="prefs-section" id="prefs-sec-sync" ref={initHiddenDisplay}>
        <h3 data-i18n="prefs.syncSectionTitle">
          {t('prefs.syncSectionTitle', 'Cloud Sync & Storage Engine')}
        </h3>

        {/* Active Storage Engine & Folder Banner */}
        <div
          className="prefs-row"
          id="prefs-sync-folder-banner"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}
        >
          <div
            style={{
              width: '100%',
              padding: '14px 16px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '8px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                id="prefs-storage-banner-icon"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  background: 'rgba(16,185,129,0.15)',
                  color: '#10b981',
                  flexShrink: 0,
                }}
              >
                <FolderIcon size={20} />
              </span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    id="prefs-storage-banner-title"
                    ref={initTextOnce(
                      t('sync.activeStorageLocalFolder', 'Local Folder Storage Active'),
                    )}
                    style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text)' }}
                    data-i18n="sync.activeStorageLocalFolder"
                  />
                  <span
                    id="prefs-storage-banner-badge"
                    ref={initTextOnce('Filesystem Mode')}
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
                </div>
                <div
                  id="prefs-storage-banner-desc"
                  style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '3px' }}
                >
                  <span data-i18n="sync.folderStoringDesc">
                    {t(
                      'sync.folderStoringDesc',
                      'Notes, tasks, and files are saved directly in your local folder:',
                    )}
                  </span>{' '}
                  <strong
                    id="prefs-storage-folder-path"
                    ref={initTextOnce('Local Folder')}
                    style={{ color: 'var(--text)', fontFamily: 'var(--font-mono, monospace)' }}
                  />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-prefs-choose-folder"
                onClick={() => window.changeFolderFromPrefs?.()}
                title={t('sync.chooseFolderTooltip', 'Select or change your local notes storage folder')}
                data-i18n-title="sync.chooseFolderTooltip"
                data-i18n="sync.chooseFolderBtn"
              >
                {t('sync.chooseFolderBtn', 'Change Local Folder')}
              </button>
            </div>
          </div>
        </div>

        <div
          className="prefs-row"
          id="prefs-sync-account-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <span
            className="prefs-label"
            style={{ minWidth: 'auto', width: 'auto' }}
            data-i18n="sync.accountCardTitle"
          >
            {t('sync.accountCardTitle', 'Cloud Account')}
          </span>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '10px 14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  background: 'rgba(99,102,241,0.15)',
                  color: 'var(--accent)',
                }}
              >
                <UserIcon size={16} />
              </span>
              <span
                id="prefs-sync-account-email"
                ref={initTextOnce('Not Signed In')}
                style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }} id="prefs-sync-account-actions">
              <button
                type="button"
                className="btn"
                id="btn-prefs-sync-signin"
                onClick={() => {
                  window.openModal?.('modal-cloud-sync-setup');
                  window.switchSyncSetupTab?.('signin');
                }}
                title={t('sync.accountSignInTooltip', 'Sign in or switch cloud account')}
                data-i18n-title="sync.accountSignInTooltip"
                data-i18n="sync.accountSignInBtn"
              >
                {t('sync.accountSignInBtn', 'Sign In / Switch User')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-prefs-sync-reset-pass"
                ref={initHiddenDisplay}
                onClick={() => window.openPasswordResetModalUI?.()}
                title={t('sync.accountResetPassTooltip', 'Send password reset link')}
                data-i18n-title="sync.accountResetPassTooltip"
                data-i18n="sync.accountResetPassBtn"
              >
                {t('sync.accountResetPassBtn', 'Reset Password')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                id="btn-prefs-sync-signout"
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

        <div
          className="prefs-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              gap: '16px',
              flexWrap: 'wrap',
            }}
          >
            <label
              className="prefs-label"
              htmlFor="prefs-storage-engine-select"
              style={{ minWidth: 'auto', width: 'auto' }}
              data-i18n="sync.activeEngineLabel"
            >
              {t('sync.activeEngineLabel', 'Active Storage Engine')}
            </label>
            <select
              id="prefs-storage-engine-select"
              name="prefs-storage-engine-select"
              className="prefs-input"
              style={{ flex: 1, minWidth: '260px', maxWidth: '420px' }}
              onChange={(e) => window.changeStorageEngineUI?.(e.target.value)}
              title={t(
                'sync.selectStorageBackendTooltip',
                'Choose between local filesystem and encrypted Firebase Firestore',
              )}
              data-i18n-title="sync.selectStorageBackendTooltip"
            >
              <option value="filesystem" data-i18n="sync.engineOptionFs">
                {t('sync.engineOptionFs', 'Local Filesystem Folder (Free & Private Default)')}
              </option>
              <option value="firebase" data-i18n="sync.engineOptionFirebase">
                {t('sync.engineOptionFirebase', 'Firebase Cloud Vault (Optional E2EE Sync)')}
              </option>
            </select>
          </div>
          <small
            className="prefs-desc"
            style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}
            data-i18n="sync.engineDesc"
          >
            {t(
              'sync.engineDesc',
              'Local Filesystem stores plain HTML/JSON files directly on your computer in your local folder. Firebase Cloud Vault enables optional multi-device sync with zero-knowledge AES-256-GCM encryption using your own Firebase project.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <span
            className="prefs-label"
            style={{ minWidth: 'auto', width: 'auto' }}
            data-i18n="sync.statusCardTitle"
          >
            {t('sync.statusCardTitle', 'Synchronization Status')}
          </span>
          <div
            style={{
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              width: '100%',
              flexWrap: 'wrap',
              padding: '10px 14px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '6px',
            }}
          >
            <span
              id="prefs-sync-status-text"
              ref={initTextOnce('Status: Disconnected')}
              style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}
            />
            <span
              id="prefs-sync-count-text"
              ref={initTextOnce('0 notes cached')}
              style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}
            />
            <span style={{ flex: 1 }} />
            <button
              type="button"
              className="btn"
              id="btn-prefs-sync-now"
              onClick={() => window.triggerSyncNowUI?.()}
              title={t('sync.syncNowTooltip', 'Manually trigger background sync with the cloud')}
              data-i18n-title="sync.syncNowTooltip"
              data-i18n="sync.syncNowBtn"
            >
              {t('sync.syncNowBtn', 'Sync Now')}
            </button>
          </div>
        </div>

        <div
          className="prefs-row"
          id="prefs-sync-code-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              gap: '12px',
            }}
          >
            <label
              className="prefs-label"
              htmlFor="prefs-sync-code-input"
              style={{ minWidth: 'auto', width: 'auto' }}
              data-i18n="sync.syncCodeLabel"
            >
              {t('sync.syncCodeLabel', 'Sync Code (Pairing Key)')}
            </label>
            <span
              id="prefs-sync-code-badge"
              ref={initTextOnce('Cloud Pairing')}
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '10px',
                fontWeight: 600,
                background: 'rgba(99,102,241,0.15)',
                color: 'var(--accent)',
                border: '1px solid rgba(99,102,241,0.3)',
                whiteSpace: 'nowrap',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
            <input
              id="prefs-sync-code-input"
              name="prefs-sync-code-input"
              type="text"
              className="prefs-input"
              ref={initReadOnly}
              style={{
                flex: 1,
                fontFamily: 'monospace',
                fontWeight: 600,
                letterSpacing: '1px',
                background: 'var(--card-bg-alt)',
              }}
              placeholder="SEC-XXXX-YYYY"
              title={t('sync.syncCodeTooltip', 'Unique pairing code shared across your devices')}
              data-i18n-title="sync.syncCodeTooltip"
            />
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-copy-sync-code"
              onClick={() => window.copySyncCodeUI?.()}
              title={t('sync.copyCodeTooltip', 'Copy the sync code to your clipboard')}
              data-i18n-title="sync.copyCodeTooltip"
              data-i18n="sync.copyCodeBtn"
            >
              {t('sync.copyCodeBtn', 'Copy Code')}
            </button>
          </div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }} data-i18n="sync.syncCodeHelp">
            {t(
              'sync.syncCodeHelp',
              'Enter this Sync Code and your Master Passphrase on any other computer to synchronize your notes.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          id="prefs-sync-pass-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              gap: '12px',
            }}
          >
            <label
              className="prefs-label"
              htmlFor="prefs-sync-pass-input"
              style={{ minWidth: 'auto', width: 'auto' }}
              data-i18n="sync.masterPasswordLabel"
            >
              {t('sync.masterPasswordLabel', 'Master Passphrase (E2EE)')}
            </label>
            <span
              id="prefs-sync-pass-badge"
              ref={initTextOnce('AES-256-GCM')}
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '10px',
                fontWeight: 600,
                background: 'rgba(16,185,129,0.15)',
                color: '#10b981',
                border: '1px solid rgba(16,185,129,0.3)',
                whiteSpace: 'nowrap',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
            <PasswordField
              id="prefs-sync-pass-input"
              name="prefs-sync-pass-input"
              inputRef={initReadOnly}
              wrapperStyle={{ flex: 1 }}
              className="prefs-input"
              inputStyle={{
                width: '100%',
                paddingRight: '36px',
                fontFamily: 'monospace',
                fontWeight: 500,
                letterSpacing: '1px',
                background: 'var(--card-bg-alt)',
              }}
              placeholder="••••••••••••"
              title={t(
                'sync.passphrasePlaceholder',
                'Your client-side master encryption passphrase',
              )}
              i18nTitle="sync.passphrasePlaceholder"
              toggleButtonId="btn-prefs-sync-pass-visibility"
              onToggle={() => window.togglePassphraseVisibilityUI?.()}
            />
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-copy-sync-pass"
              onClick={() => window.copyPassphraseUI?.()}
              title={t('sync.copyPassphraseTooltip', 'Copy master passphrase to clipboard')}
              data-i18n-title="sync.copyPassphraseTooltip"
              data-i18n="sync.copyPassphraseBtn"
            >
              {t('sync.copyPassphraseBtn', 'Copy Passphrase')}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-change-sync-pass"
              onClick={() => window.openPassphraseRotateUI?.()}
              title={t(
                'sync.rotatePassTooltip',
                'Change your master passphrase and re-encrypt all notes',
              )}
              data-i18n-title="sync.rotatePassTooltip"
              data-i18n="sync.rotatePassBtn"
            >
              {t('sync.rotatePassBtn', 'Change Passphrase')}
            </button>
          </div>
          <small
            className="prefs-desc"
            style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}
            data-i18n="sync.passphrasePrefsHelp"
          >
            {t(
              'sync.passphrasePrefsHelp',
              'Your master passphrase encrypts all your notes with Zero-Knowledge AES-256-GCM before syncing and never leaves your device.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          id="prefs-sync-remember-row"
          ref={initHiddenDisplay}
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
            }}
          >
            <span className="prefs-label" data-i18n="sync.rememberPassLabel">
              {t('sync.rememberPassLabel', 'Remember Passphrase')}
            </span>
            <label
              htmlFor="prefs-sync-remember-pass"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
              title={t(
                'sync.rememberPassTooltip',
                'Toggle automatic vault unlocking on this device',
              )}
              data-i18n-title="sync.rememberPassTooltip"
            >
              <input
                id="prefs-sync-remember-pass"
                name="prefs-sync-remember-pass"
                type="checkbox"
                onChange={(e) => window.toggleRememberPassphraseUI?.(e.target.checked)}
                title={t(
                  'sync.rememberPassTooltip',
                  'Toggle automatic vault unlocking on this device',
                )}
              />
              <span style={{ fontSize: '0.85rem', fontWeight: 500 }} data-i18n="sync.rememberPassOption">
                {t('sync.rememberPassOption', 'Remember on this device')}
              </span>
            </label>
          </div>
          <small
            className="prefs-desc"
            style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}
            data-i18n="sync.rememberPassHelp"
          >
            {t(
              'sync.rememberPassHelp',
              'Automatically unlock encrypted vault on startup without asking for passphrase. Uncheck to require master passphrase every time.',
            )}
          </small>
        </div>

        <div
          className="prefs-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <span className="prefs-label" data-i18n="sync.vaultActionsTitle">
            {t('sync.vaultActionsTitle', 'Vault & Migration Actions')}
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              id="btn-prefs-migrate-firebase"
              onClick={() => window.openModal?.('modal-cloud-sync-setup')}
              title={t(
                'sync.migrateToFirebaseTooltip',
                'Import all local notes into encrypted Firebase vault',
              )}
              data-i18n-title="sync.migrateToFirebaseTooltip"
              data-i18n="sync.migrateToFirebaseBtn"
            >
              {t('sync.migrateToFirebaseBtn', 'Migrate to Firebase')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-prefs-configure-firebase"
              onClick={() => {
                window.openModal?.('modal-cloud-sync-setup');
                window.toggleCustomFirebaseSetupUI?.();
              }}
              title={t(
                'sync.configureFirebaseTooltip',
                'Configure your custom Google Firebase project credentials',
              )}
              data-i18n-title="sync.configureFirebaseTooltip"
              data-i18n="sync.configureFirebaseBtn"
            >
              {t('sync.configureFirebaseBtn', 'Configure Firebase Project')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-prefs-reconcile-backup"
              onClick={() => window.reconcileMigrationBackupUI?.()}
              title={t(
                'sync.reconcileBackupTooltip',
                'Scan backup folder to repair missing notes and reconcile merged edits',
              )}
              data-i18n-title="sync.reconcileBackupTooltip"
              data-i18n="sync.reconcileBackupBtn"
            >
              {t('sync.reconcileBackupBtn', 'Reconcile Backup Notes')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-prefs-revert-fs"
              onClick={() => window.revertToFilesystemUI?.()}
              title={t(
                'sync.revertToFilesystemTooltip',
                'Decrypt and export all notes back to local HTML files',
              )}
              data-i18n-title="sync.revertToFilesystemTooltip"
              data-i18n="sync.revertToFilesystemBtn"
            >
              {t('sync.revertToFilesystemBtn', 'Export to Local Files')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-prefs-rotate-pass"
              onClick={() => window.openPassphraseRotateUI?.()}
              title={t(
                'sync.rotatePassTooltip',
                'Change your master passphrase and re-encrypt all notes',
              )}
              data-i18n-title="sync.rotatePassTooltip"
              data-i18n="sync.rotatePassBtn"
            >
              {t('sync.rotatePassBtn', 'Change Passphrase')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
