import React, { useEffect, useState } from 'react';
import { getSupportedLanguages, useI18n } from '../bridge/useI18n';
import {
  readAppVersion,
  registerConnectScreenElement,
  registerLandingStepSetupElement,
  registerScreenConnectElement,
  useBrowserCompatVisible,
  usePwaInstallable,
} from '../store/appChromeStore';
import { useScreen } from '../store/navigationStore';
import { startScreenRepository } from '../store/ui/startScreenRepository';
import { AppUpdateBanner } from './AppUpdateBanner';
import { AppVersionBanner } from './AppVersionBanner';
import {
  AlertCircleIcon,
  ChevronLeftIcon,
  CloudIcon,
  CopyIcon,
  DownloadIcon,
  FolderIcon,
  LayersIcon,
  MonitorIcon,
  PlayIcon,
  ShieldIcon,
} from './ui/Icons';

function hasNoteLink(): boolean {
  const hash = typeof window === 'undefined' ? '' : window.location?.hash || '';
  return !hash.includes('tab=') && /[#&](note|path)=([^&]+)/.test(hash);
}

/**
 * Local Folder card copy for the current browser: available, or unavailable with a
 * Safari-specific or generic (Chromium / Desktop only) explanation.
 */
function getLocalFolderCardCopy() {
  const isAvailable =
    typeof window === 'undefined' ||
    typeof window.isLocalFolderOptionAvailable !== 'function' ||
    window.isLocalFolderOptionAvailable();
  if (isAvailable) {
    return {
      isAvailable,
      badge: 'landing.recommendedBadge',
      desc: 'landing.localOptionDesc',
      btn: 'landing.localOptionBtn',
      tooltip: 'landing.localOptionTooltip',
    };
  }
  if (window.isSafariBrowser?.()) {
    return {
      isAvailable,
      badge: 'landing.badgeUnsupportedSafari',
      desc: 'landing.localOptionSafariDesc',
      btn: 'landing.localUnavailableBtn',
      tooltip: 'landing.localUnsupportedSafariTooltip',
    };
  }
  return {
    isAvailable,
    badge: 'landing.badgeChromiumDesktop',
    desc: 'landing.optionChromeDesc',
    btn: 'landing.localOptionBtn',
    tooltip: 'landing.localOptionTooltip',
  };
}

/**
 * Start screen (`#screen-connect`). `src/modules/workspace.ts` reports the progress of opening a
 * workspace through `startScreenRepository` and screen visibility through `navigationRepository` (`screen`).
 */
export function ConnectScreen(): React.ReactElement {
  const { lang, t } = useI18n();
  const supportedLanguages = getSupportedLanguages();
  const [appVersion] = useState<string>(() => readAppVersion());
  const screen = useScreen();
  const pwaInstallable = usePwaInstallable();
  const showBrowserCompat = useBrowserCompatVisible();
  const localCard = getLocalFolderCardCopy();

  const isSetupStep = startScreenRepository.useValue('step') === 'setup';
  const isBusy = startScreenRepository.useValue('isBusy');
  const statusText = startScreenRepository.useValue('statusText');
  const isProgressVisible = startScreenRepository.useValue('isProgressVisible');
  const progressPercent = startScreenRepository.useValue('progressPercent');
  const progressText = startScreenRepository.useValue('progressText');
  const resumeFolderName = startScreenRepository.useValue('resumeFolderName');
  const isUrlCopied = startScreenRepository.useValue('isUrlCopied');
  const canResume = resumeFolderName !== null;
  const [isNoteLinkDetected] = useState(hasNoteLink);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.PwaManager?.updateInstallUI?.();
    window.updateLandingVersionBanner?.();

    if (
      typeof window.isLocalFolderOptionAvailable === 'function' &&
      !window.isLocalFolderOptionAvailable() &&
      !showBrowserCompat &&
      typeof window.renderBrowserCompatibilityOptions === 'function'
    ) {
      queueMicrotask(() => {
        window.renderBrowserCompatibilityOptions?.();
      });
    }
  }, [t, showBrowserCompat]);

  const versionHintText = appVersion
    ? t('landing.versionHint', 'Version {version}', { version: appVersion })
    : t('landing.versionHint', 'Version {version}', { version: '' }).trim();

  return (
    <div
      ref={(el) => {
        registerConnectScreenElement(el);
        registerScreenConnectElement(el);
      }}
      id="screen-connect"
      className={isBusy ? 'loading' : undefined}
      style={screen === 'main' ? { display: 'none' } : undefined}
      aria-busy={isBusy || undefined}
    >
      <div className="landing-drag-strip" />
      <div
        id="screen-connect-card"
        data-react-connect-screen="true"
        className={
          [showBrowserCompat && 'has-browser-options', isSetupStep && 'is-setup-step'].filter(Boolean).join(' ') ||
          undefined
        }
      >
        {/* Landing Top Navigation & Language Selector Bar */}
        <div className="landing-topbar" id="landing-topbar">
          <button
            type="button"
            className="landing-btn-back"
            id="btn-landing-back"
            style={{ display: isSetupStep ? 'inline-flex' : 'none' }}
            onClick={() => window.showLandingStep?.('welcome')}
            title={t('landing.backTooltip')}
            data-i18n-title="landing.backTooltip"
          >
            <ChevronLeftIcon size={14} strokeWidth={2.5} />
            <span data-i18n="landing.back">{t('landing.back')}</span>
          </button>
          <div className="landing-lang-wrapper" id="landing-lang-wrapper">
            <svg
              className="landing-lang-icon"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            <select
              id="landing-language-select"
              name="landingLanguage"
              className="landing-lang-select"
              value={lang}
              onChange={(e) => window.changeLandingLanguage?.(e.target.value)}
              title={t('landing.langSelectTooltip')}
              data-i18n-title="landing.langSelectTooltip"
              aria-label={t('landing.langSelectTooltip')}
            >
              {supportedLanguages.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 1: Welcome Screen */}
        <div
          id="landing-step-welcome"
          className="landing-step-view"
          style={{ display: isSetupStep ? 'none' : 'flex' }}
        >
          <div className="landing-logo-wrap">
            <img
              className="landing-logo"
              src="icon.svg"
              alt="Secretary Logo"
              width={64}
              height={64}
              fetchPriority="high"
            />
          </div>
          <h1>{t('landing.title')}</h1>
          <p className="landing-desc" data-i18n="landing.description">
            {t('landing.description')}
          </p>
          <AppVersionBanner variant="landing" />
          <AppUpdateBanner variant="landing" />

          <p className="connect-note-hint">{isNoteLinkDetected ? t('common.noteLinkDetected') : null}</p>
          <p className="connect-status-hint" id="connect-status-hint" aria-live="polite">
            {statusText}
          </p>

          {/* Startup progress bar container */}
          <div
            id="startup-progress-wrap"
            style={{ display: isProgressVisible ? 'flex' : 'none' }}
            className="startup-progress-container"
            aria-live="polite"
          >
            <div className="startup-progress-track">
              <div
                id="startup-progress-fill"
                className="startup-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="startup-progress-info">
              <div className="startup-progress-status">
                <span id="startup-progress-icon" className="startup-progress-icon">
                  {progressPercent >= 100 ? (
                    <svg
                      className="icon-ready"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                  ) : (
                    <svg
                      className="icon-spin"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      aria-hidden="true"
                    >
                      <line x1="12" y1="2" x2="12" y2="6" />
                      <line x1="12" y1="18" x2="12" y2="22" />
                      <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
                      <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                      <line x1="2" y1="12" x2="6" y2="12" />
                      <line x1="18" y1="12" x2="22" y2="12" />
                      <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
                      <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
                    </svg>
                  )}
                </span>
                <span id="startup-progress-step" className="startup-progress-step">
                  {progressText || t('landing.loadingWorkspace')}
                </span>
              </div>
              <span id="startup-progress-pct" className="startup-progress-pct">
                {`${progressPercent}%`}
              </span>
            </div>
          </div>

          {showBrowserCompat ? (
            <div id="browser-compatibility-options" className="browser-compat-card">
              <div className="browser-compat-header">
                <div className="browser-compat-icon">
                  <AlertCircleIcon size={22} />
                </div>
                <div>
                  <h3 className="browser-compat-title">
                    {t('landing.browserCompatTitle', 'Choose Your Storage Option')}
                  </h3>
                  <p className="browser-compat-desc">
                    {t(
                      'landing.browserCompatDesc',
                      'Your browser does not support the File System Access API for local folder access. Choose one of the 3 options below to get started with Secretary:',
                    )}
                  </p>
                </div>
              </div>

              <div className="browser-options-grid">
                <div className="browser-option-item" id="landing-option-chrome">
                  <div className="browser-option-header">
                    <h4 className="browser-option-heading">
                      <MonitorIcon size={17} />
                      <span>A) {t('landing.optionChromeTitle', 'Google Chrome / Desktop App')}</span>
                    </h4>
                    <span className="browser-option-badge badge-free">
                      {t('landing.badgeFree', 'Free')} · {t('landing.localOptionTitle', 'Local Folder')}
                    </span>
                  </div>
                  <p className="browser-option-text">
                    {t(
                      'landing.optionChromeDesc',
                      'Free local-first disk storage. Run Secretary in Chrome, Edge, Brave, or the Desktop App for direct folder reading & writing with 100% privacy.',
                    )}
                  </p>
                  <div className="browser-option-action">
                    <button
                      type="button"
                      className={`landing-card-btn landing-card-btn-primary${isUrlCopied ? ' btn-success' : ''}`}
                      id="btn-copy-chrome-url"
                      onClick={() => window.copyWebAppUrl?.()}
                      title={t(
                        'landing.optionChromeDesc',
                        'Copy the web app link to clipboard to open in Chrome',
                      )}
                    >
                      {isUrlCopied ? null : <CopyIcon size={13} />}
                      <span>
                        {isUrlCopied ? t('landing.urlCopied') : t('landing.optionChromeBtn', 'Copy Web App Link')}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="browser-option-item" id="landing-option-own-firebase">
                  <div className="browser-option-header">
                    <h4 className="browser-option-heading">
                      <ShieldIcon size={17} style={{ color: 'var(--color-success-text)' }} />
                      <span>B) {t('landing.optionOwnFirebaseTitle', 'Connect Own Firebase')}</span>
                    </h4>
                    <span className="browser-option-badge badge-free">
                      {t('landing.badgeFree', 'Free')} · BYO Firebase · E2EE
                    </span>
                  </div>
                  <p className="browser-option-text">
                    {t(
                      'landing.optionOwnFirebaseDesc',
                      "100% Free on Google's Spark tier. Bring your own Firebase project with client-side AES-256-GCM Zero-Knowledge encryption.",
                    )}
                  </p>
                  <div className="browser-option-action">
                    <button
                      type="button"
                      className="landing-card-btn landing-card-btn-own-firebase"
                      id="btn-landing-own-firebase"
                      onClick={() => window.openCustomFirebaseSetupFromLanding?.()}
                      title={t('sync.customFirebaseTooltip', 'Connect your own free Google Firebase project')}
                    >
                      <LayersIcon size={13} />
                      <span>{t('landing.optionOwnFirebaseBtn', 'Connect Own Firebase')}</span>
                    </button>
                  </div>
                </div>

                <div className="browser-option-item" id="landing-option-managed-firebase">
                  <div className="browser-option-header">
                    <h4 className="browser-option-heading">
                      <CloudIcon size={17} style={{ color: 'var(--color-warning-text)' }} />
                      <span>
                        C) {t('landing.optionManagedFirebaseTitle', "Etienne's Managed Cloud Vault")}
                      </span>
                    </h4>
                    <span className="browser-option-badge badge-paid">
                      {t('landing.badgeFreePreview', 'Free Preview')}
                    </span>
                  </div>
                  <p className="browser-option-text">
                    {t(
                      'landing.optionManagedFirebaseDesc',
                      'Turnkey managed cloud infrastructure with Zero-Knowledge E2EE encryption, automated sync & backups (Paid subscription service).',
                    )}
                  </p>
                  <div className="browser-option-action">
                    <button
                      type="button"
                      className="landing-card-btn landing-card-btn-cloud"
                      id="btn-landing-managed-firebase"
                      onClick={() => window.openManagedFirebaseSetupFromLanding?.()}
                      title={t(
                        'landing.cloudOptionTooltip',
                        "Start using Etienne's managed cloud vault with end-to-end encryption",
                      )}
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
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                      <span>{t('landing.optionManagedFirebaseBtn', 'Connect Cloud Vault')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: '12px',
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(245, 158, 11, 0.08)',
                  border: '1px solid rgba(245, 158, 11, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: 'var(--font-size-caption)',
                  color: 'var(--text)',
                }}
              >
                <ShieldIcon size={14} style={{ color: 'var(--color-warning-text)', flexShrink: 0 }} />
                <span>
                  {t(
                    'sync.localEnvMachineWarning',
                    'The local environment should only be used on machines that you know and trust.',
                  )}
                </span>
              </div>
            </div>
          ) : null}

          {/* Action buttons container */}
          <div className="landing-actions-container">
            <div
              id="landing-resume-wrap"
              className="landing-resume-wrap"
              style={canResume ? undefined : { display: 'none' }}
            >
              <button
                type="button"
                className="landing-btn-resume"
                id="btn-resume-folder"
                style={showBrowserCompat ? { display: 'none' } : undefined}
                onClick={() => void window.resumeSavedFolder?.()}
                title={t('landing.resumeTitle')}
                data-i18n-title="landing.resumeTitle"
              >
                <div className="landing-btn-resume-icon">
                  <FolderIcon size={18} />
                </div>
                <div className="landing-btn-resume-content">
                  <span className="landing-btn-resume-label" id="btn-resume-folder-label">
                    {t('landing.resumeAction')}
                  </span>
                  <span className="landing-btn-resume-folder" id="btn-resume-folder-name">
                    {resumeFolderName}
                  </span>
                </div>
                <div className="landing-btn-resume-arrow">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </div>
              </button>
            </div>

            <button
              type="button"
              className="landing-btn-primary-start"
              id="btn-landing-setup"
              onClick={() => window.showLandingStep?.('setup')}
              title={t('landing.setupTooltip')}
              data-i18n-title="landing.setupTooltip"
            >
              <span className="landing-btn-text" data-i18n="landing.getStarted">
                {t('landing.getStarted')}
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden="true"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>

            <button
              type="button"
              className="landing-btn-secondary-demo"
              id="btn-landing-welcome-demo"
              onClick={() => window.startDemoWorkspaceFromLanding?.()}
              title={t('landing.sandboxOptionTooltip')}
              data-i18n-title="landing.sandboxOptionTooltip"
            >
              <PlayIcon size={15} />
              <span data-i18n="landing.sandboxOptionBtn">{t('landing.sandboxOptionBtn')}</span>
            </button>

            <button
              type="button"
              className="landing-btn-install"
              id="btn-landing-install"
              style={{ display: pwaInstallable ? 'inline-flex' : 'none' }}
              onClick={() => window.PwaManager?.promptInstall?.()}
              title={t('pwa.installTooltip')}
              data-i18n-title="pwa.installTooltip"
            >
              <DownloadIcon size={15} />
              <span data-i18n="pwa.installApp">{t('pwa.installApp')}</span>
            </button>

            <button
              type="button"
              className="landing-sign-in-link"
              id="btn-landing-welcome-sign-in"
              onClick={() => window.openVaultSignInFromLanding?.()}
              title={t('landing.signInTooltip')}
              data-i18n-title="landing.signInTooltip"
              data-i18n="landing.signInLink"
            >
              {t('landing.signInLink')}
            </button>
          </div>

          <div className="landing-kbd-hint">
            <span id="connect-version-hint" data-version={appVersion}>
              {versionHintText}
            </span>
          </div>
        </div>

        {/* Step 2: Storage Setup Screen */}
        <div
          ref={registerLandingStepSetupElement}
          id="landing-step-setup"
          className="landing-step-view landing-step-setup"
          style={{ display: isSetupStep ? 'flex' : 'none' }}
        >
          <div className="landing-setup-header">
            <h2 className="landing-setup-title" data-i18n="landing.setupTitle">
              {t('landing.setupTitle')}
            </h2>
            <p className="landing-setup-subtitle" data-i18n="landing.setupDesc">
              {t('landing.setupDesc')}
            </p>
          </div>

          <div className="landing-storage-grid">
            {/* Option A: Local Folder */}
            <div
              className={`landing-storage-card landing-storage-card-local ${localCard.isAvailable ? 'is-recommended' : 'is-disabled'}`}
              id="landing-card-local"
              aria-disabled={localCard.isAvailable ? undefined : true}
            >
              <div className="landing-card-top">
                <span className={`landing-card-badge ${localCard.isAvailable ? 'is-primary' : 'is-disabled'}`}>
                  {t(localCard.badge)}
                </span>
                <div className="landing-card-icon-wrap is-primary">
                  <FolderIcon size={24} />
                </div>
              </div>
              <div className="landing-card-body">
                <h3 data-i18n="landing.localOptionTitle">{t('landing.localOptionTitle')}</h3>
                <p>{t(localCard.desc)}</p>
              </div>
              <div className="landing-card-footer">
                <button
                  type="button"
                  className={`landing-card-btn ${localCard.isAvailable ? 'landing-card-btn-primary' : 'is-disabled'}`}
                  id="btn-open-folder"
                  style={showBrowserCompat ? { display: 'none' } : undefined}
                  onClick={() => void window.openLocalFolderFromLanding?.()}
                  disabled={!localCard.isAvailable}
                  aria-disabled={localCard.isAvailable ? undefined : true}
                  title={t(localCard.tooltip)}
                >
                  <FolderIcon size={15} />
                  <span id="btn-open-folder-text">{t(localCard.btn)}</span>
                </button>
              </div>
            </div>

            {/* Option B: Connect Own Firebase */}
            <div className="landing-storage-card landing-storage-card-own-firebase" id="landing-card-own-firebase">
              <div className="landing-card-top">
                <span className="landing-card-badge is-free" data-i18n="landing.badgeFree">
                  {t('landing.badgeFree')}
                </span>
                <div className="landing-card-icon-wrap is-own-firebase">
                  <ShieldIcon size={24} style={{ color: 'var(--color-success-text)' }} />
                </div>
              </div>
              <div className="landing-card-body">
                <h3 data-i18n="landing.optionOwnFirebaseTitle">{t('landing.optionOwnFirebaseTitle')}</h3>
                <p data-i18n="landing.optionOwnFirebaseDesc">{t('landing.optionOwnFirebaseDesc')}</p>
                <p
                  style={{
                    marginTop: 6,
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <ShieldIcon size={13} style={{ color: 'var(--color-warning-text)', flexShrink: 0 }} />
                  <span data-i18n="sync.localEnvMachineWarning">{t('sync.localEnvMachineWarning')}</span>
                </p>
              </div>
              <div className="landing-card-footer">
                <button
                  type="button"
                  className="landing-card-btn landing-card-btn-own-firebase"
                  id="btn-landing-own-firebase"
                  onClick={() => window.openCustomFirebaseSetupFromLanding?.()}
                  title={t('sync.customFirebaseTooltip')}
                  data-i18n-title="sync.customFirebaseTooltip"
                >
                  <LayersIcon size={15} />
                  <span data-i18n="landing.optionOwnFirebaseBtn">{t('landing.optionOwnFirebaseBtn')}</span>
                </button>
              </div>
            </div>

            {/* Option C: Etienne's Managed Cloud Vault */}
            <div className="landing-storage-card landing-storage-card-cloud is-managed" id="landing-card-managed-firebase">
              <div className="landing-card-top">
                <span className="landing-card-badge is-preview" data-i18n="sync.inviteRequiredBadge">
                  {t('sync.inviteRequiredBadge')}
                </span>
                <div className="landing-card-icon-wrap is-cloud">
                  <CloudIcon size={24} style={{ color: '#d97706' }} />
                </div>
              </div>
              <div className="landing-card-body">
                <h3 data-i18n="landing.optionManagedFirebaseTitle">{t('landing.optionManagedFirebaseTitle')}</h3>
                <p data-i18n="landing.optionManagedFirebaseDesc">{t('landing.optionManagedFirebaseDesc')}</p>
                <p
                  style={{
                    marginTop: 6,
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <ShieldIcon size={13} style={{ color: 'var(--color-warning-text)', flexShrink: 0 }} />
                  <span data-i18n="sync.localEnvMachineWarning">{t('sync.localEnvMachineWarning')}</span>
                </p>
              </div>
              <div className="landing-card-footer">
                <button
                  type="button"
                  className="landing-card-btn landing-card-btn-cloud"
                  id="btn-landing-cloud-link"
                  onClick={() => window.openManagedFirebaseSetupFromLanding?.()}
                  title={t('landing.cloudOptionTooltip')}
                  data-i18n-title="landing.cloudOptionTooltip"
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
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                  <span data-i18n="landing.optionManagedFirebaseBtn">{t('landing.optionManagedFirebaseBtn')}</span>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="landing-sign-in-link"
            id="btn-landing-sign-in"
            onClick={() => window.openVaultSignInFromLanding?.()}
            title={t('landing.signInTooltip')}
          >
            {t('landing.signInLink')}
          </button>

          {/* Demo Workspace Region */}
          <div className="landing-demo-banner" id="landing-demo-banner">
            <div className="landing-demo-banner-content">
              <div className="landing-demo-badge">
                <span className="landing-demo-badge-dot" />
                <span data-i18n="landing.sandboxBadge">{t('landing.sandboxBadge')}</span>
              </div>
              <h4 data-i18n="landing.sandboxOptionTitle">{t('landing.sandboxOptionTitle')}</h4>
              <p data-i18n="landing.sandboxOptionDesc">{t('landing.sandboxOptionDesc')}</p>
            </div>
            <button
              type="button"
              className="landing-card-btn landing-card-btn-demo"
              id="btn-landing-sandbox"
              onClick={() => window.startDemoWorkspaceFromLanding?.()}
              title={t('landing.sandboxOptionTooltip')}
              data-i18n-title="landing.sandboxOptionTooltip"
            >
              <PlayIcon size={15} />
              <span data-i18n="landing.sandboxOptionBtn">{t('landing.sandboxOptionBtn')}</span>
            </button>
          </div>

          <div className="landing-setup-footer">
            <span
              className="landing-divider"
              id="landing-divider"
              style={canResume && !showBrowserCompat ? undefined : { display: 'none' }}
            >
              <span>{t('landing.dividerOr')}</span>
            </span>
            <div className="landing-kbd-hint">
              <span data-i18n="landing.setupSwitchHint">{t('landing.setupSwitchHint')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
