import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { openAppModal } from '../../store/modalStore';
import { FolderIcon, RefreshIcon, UserIcon } from '../ui/Icons';
import { PasswordField } from '../ui/ModalPrimitives';
import { initHiddenDisplay, initReadOnly, initTextOnce } from '../ui/imperativeRefs';
import { PrefsSection, SettingRow } from '../ui/PrefsPrimitives';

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
      <PrefsSection
        id="prefs-sec-maintenance"
        title={t('prefs.maintenanceTitle', 'Index & Maintenance')}
        titleI18n="prefs.maintenanceTitle"
      >
        <SettingRow
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}
          hint={t(
            'prefs.rebuildIndexDesc',
            'Rescans note files in your workspace folder, registers new orphan files, and removes deleted notes from the app index.',
          )}
          hintId="prefs-rebuild-index-desc"
          hintI18n="prefs.rebuildIndexDesc"
          hintClassName="prefs-desc"
          hintStyle={{ margin: 0, fontSize: '0.8rem' }}
        >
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
        </SettingRow>
      </PrefsSection>

      <PrefsSection
        id="prefs-sec-help"
        title={t('prefs.helpAndTutorial', 'Help & Tutorial')}
        titleI18n="prefs.helpAndTutorial"
      >
        <SettingRow
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px' }}
          hint={t(
            'prefs.setupWizardDesc',
            'Relaunches the step-by-step setup wizard to configure folder location, AI options, and default workspace parameters.',
          )}
          hintId="prefs-setup-wizard-desc"
          hintI18n="prefs.setupWizardDesc"
          hintClassName="prefs-desc"
          hintStyle={{ margin: 0, fontSize: '0.8rem' }}
        >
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
        </SettingRow>

        <SettingRow
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px', marginTop: '12px' }}
          hint={t(
            'prefs.tutorialDesc',
            'Launches the guided walkthrough introducing key views, keyboard shortcuts, and board features.',
          )}
          hintId="prefs-tutorial-desc"
          hintI18n="prefs.tutorialDesc"
          hintClassName="prefs-desc"
          hintStyle={{ margin: 0, fontSize: '0.8rem' }}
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
        </SettingRow>

        <SettingRow
          id="prefs-row-pwa-install"
          style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '6px', marginTop: '12px' }}
          hint={t('pwa.installTooltip', 'Install Secretary as a standalone desktop application.')}
          hintId="prefs-pwa-install-desc"
          hintI18n="pwa.installTooltip"
          hintClassName="prefs-desc"
          hintStyle={{ margin: 0, fontSize: '0.8rem' }}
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
        </SettingRow>
      </PrefsSection>

      <PrefsSection id="prefs-sec-about" title={t('prefs.aboutTitle', 'About')} titleI18n="prefs.aboutTitle">
        <SettingRow
          label={t('prefs.versionLabel', 'Application Version')}
          labelId="prefs-about-version-label"
          labelI18n="prefs.versionLabel"
          labelAsSpan
        >
          <span
            id="prefs-about-version"
            ref={initTextOnce(appVersion)}
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 600,
              color: 'var(--text)',
            }}
          />
        </SettingRow>
      </PrefsSection>

      <PrefsSection id="prefs-sec-folder" title={t('prefs.folder', 'Folder')} titleI18n="prefs.folder">
        <SettingRow label={t('prefs.savedFolder', 'Saved folder')} labelI18n="prefs.savedFolder" labelAsSpan>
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
        </SettingRow>
      </PrefsSection>

      <PrefsSection
        id="prefs-sec-sync"
        sectionRef={initHiddenDisplay}
        title={t('prefs.syncSectionTitle', 'Cloud Sync & Storage Engine')}
        titleI18n="prefs.syncSectionTitle"
      >
        {/* Active Storage Engine & Folder Banner */}
        <SettingRow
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
        </SettingRow>

        <SettingRow
          id="prefs-sync-account-row"
          label={t('sync.accountCardTitle', 'Cloud Account')}
          labelI18n="sync.accountCardTitle"
          labelAsSpan
          labelStyle={{ minWidth: 'auto', width: 'auto' }}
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
                  openAppModal('modal-cloud-sync-setup');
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
        </SettingRow>

        <SettingRow
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
          hint={t(
            'sync.engineDesc',
            'Local Filesystem stores plain HTML/JSON files directly on your computer in your local folder. Firebase Cloud Vault enables optional multi-device sync with zero-knowledge AES-256-GCM encryption using your own Firebase project.',
          )}
          hintI18n="sync.engineDesc"
          hintClassName="prefs-desc"
          hintStyle={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 0 }}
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
        </SettingRow>

        <SettingRow
          label={t('sync.statusCardTitle', 'Synchronization Status')}
          labelI18n="sync.statusCardTitle"
          labelAsSpan
          labelStyle={{ minWidth: 'auto', width: 'auto' }}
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
        </SettingRow>

        <SettingRow
          id="prefs-sync-code-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
          hint={t(
            'sync.syncCodeHelp',
            'Enter this Sync Code and your Master Passphrase on any other computer to synchronize your notes.',
          )}
          hintI18n="sync.syncCodeHelp"
          hintStyle={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 0 }}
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
        </SettingRow>

        <SettingRow
          id="prefs-sync-pass-row"
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
          hint={t(
            'sync.passphrasePrefsHelp',
            'Your master passphrase encrypts all your notes with Zero-Knowledge AES-256-GCM before syncing and never leaves your device.',
          )}
          hintI18n="sync.passphrasePrefsHelp"
          hintClassName="prefs-desc"
          hintStyle={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 0 }}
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
        </SettingRow>

        <SettingRow
          id="prefs-sync-remember-row"
          rowRef={initHiddenDisplay}
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
          hint={t(
            'sync.rememberPassHelp',
            'Automatically unlock encrypted vault on startup without asking for passphrase. Uncheck to require master passphrase every time.',
          )}
          hintI18n="sync.rememberPassHelp"
          hintClassName="prefs-desc"
          hintStyle={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 0 }}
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
        </SettingRow>

        <SettingRow
          label={t('sync.vaultActionsTitle', 'Vault & Migration Actions')}
          labelI18n="sync.vaultActionsTitle"
          labelAsSpan
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              id="btn-prefs-migrate-firebase"
              onClick={() => openAppModal('modal-cloud-sync-setup')}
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
                openAppModal('modal-cloud-sync-setup');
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
        </SettingRow>
      </PrefsSection>
    </>
  );
}
