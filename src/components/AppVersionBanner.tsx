import React, { useLayoutEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  dismissVersionBannerStore,
  patchCloudPassphraseStore,
  setBrowserCompatVisibleStore,
  setCloudSyncUiStore,
  setFloatingChatOpenStore,
  setPwaStateStore,
  setRetroFlashActiveStore,
  setVersionBannerStore,
  useAppChromeState,
} from '../store/appChromeStore';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CloseIcon,
  DownloadIcon,
  ExternalLinkIcon,
} from './ui/Icons';
import { StatusBanner } from './ui/StatusBanner';

/**
 * Registers `window.__secretaryAppChromeBridge` so non-React services push
 * version banner, browser-compat fallback, and cloud sync snapshots synchronously.
 */
export function AppChromeBridgeHost(): null {
  useLayoutEffect(() => {
    if (!window.__SECRETARY_APP_VERSION__ && typeof document !== 'undefined') {
      const metaVersion = document
        .querySelector('meta[name="secretary-version"]')
        ?.getAttribute('content')
        ?.trim();
      if (metaVersion) {
        window.__SECRETARY_APP_VERSION__ = metaVersion;
      }
    }
    window.__secretaryAppChromeBridge = {
      setVersionBanner: (status) => setVersionBannerStore(status),
      dismissVersionBanner: () => dismissVersionBannerStore(),
      setBrowserCompatVisible: (visible) => setBrowserCompatVisibleStore(visible),
      syncCloudSyncUi: (snapshot) => setCloudSyncUiStore(snapshot),
      patchCloudPassphrase: (passphraseValue, passphrasePlaceholder) =>
        patchCloudPassphraseStore(passphraseValue, passphrasePlaceholder),
      setPwaState: (next) => setPwaStateStore(next),
      setFloatingChatOpen: (open) => setFloatingChatOpenStore(open),
      setRetroFlashActive: (active) => setRetroFlashActiveStore(active),
    };

    return () => {
      delete window.__secretaryAppChromeBridge;
    };
  }, []);

  return null;
}

/**
 * Declarative application version notice banner reusing `StatusBanner`.
 * Supports both `#app-version-banner` (main workspace) and `#landing-version-banner` (connect screen).
 */
export function AppVersionBanner({
  variant,
}: {
  variant: 'main' | 'landing';
}): React.ReactElement {
  const { t } = useI18n();
  const { versionBanner, versionBannerDismissed } = useAppChromeState();

  const status = versionBanner?.status || '';
  const isVisible =
    Boolean(versionBanner) &&
    !versionBannerDismissed &&
    status !== 'up_to_date' &&
    status !== 'unknown';

  const hostId = variant === 'landing' ? 'landing-version-banner' : 'app-version-banner';
  const baseClass =
    variant === 'landing' ? 'app-version-banner landing-version-banner' : 'app-version-banner';

  let bannerClass = 'banner-update';
  let statusVariant: 'danger' | 'warn' | 'info' = 'info';
  let icon: React.ReactNode = <DownloadIcon size={16} className="version-banner-icon" />;
  let message = '';
  let showClose = true;

  if (versionBanner) {
    const currentVersion = versionBanner.currentVersion || '4.0.0';
    const minVersion = versionBanner.minVersion || '4.0.0';
    const latestVersion = versionBanner.latestVersion || '4.0.0';

    if (status === 'declined') {
      bannerClass = 'banner-declined';
      statusVariant = 'danger';
      icon = <AlertCircleIcon size={16} className="version-banner-icon" />;
      message = t(
        'sync.versionDeclined',
        `Secretary v${currentVersion} is below the minimum required version v${minVersion}. Cloud sync has been declined.`,
        { currentVersion, minVersion },
      );
      showClose = false;
    } else if (status === 'deprecated') {
      bannerClass = 'banner-deprecated';
      statusVariant = 'warn';
      icon = <AlertTriangleIcon size={16} className="version-banner-icon" />;
      message = t(
        'sync.versionDeprecated',
        `Deprecation Warning: Secretary v${currentVersion} will soon lose cloud support. Please update to v${latestVersion}.`,
        { currentVersion, latestVersion },
      );
      showClose = true;
    } else {
      bannerClass = 'banner-update';
      statusVariant = 'info';
      icon = <DownloadIcon size={16} className="version-banner-icon" />;
      message = t(
        'sync.versionUpdateAvailable',
        `A new version of Secretary (v${latestVersion}) is available.`,
        { latestVersion },
      );
      showClose = true;
    }
  }

  const targetUrl = versionBanner?.downloadUrl || 'https://github.com/ebelt9hf/The_Secretary';
  const btnLabel = t('sync.versionDownloadBtn', 'Download Update');
  const btnTooltip = t(
    'sync.versionDownloadTooltip',
    'Open GitHub releases page to download the latest Secretary version',
  );
  const closeTitle = t('sync.versionDismissBtn', 'Dismiss');

  const innerBanner = isVisible ? (
    <StatusBanner
      variant={statusVariant}
      icon={icon}
      style={{
        background: 'transparent',
        border: 'none',
        padding: 0,
        margin: 0,
        width: '100%',
        color: 'inherit',
      }}
      action={
        <div className="version-banner-actions">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="version-banner-btn"
            title={btnTooltip}
          >
            <ExternalLinkIcon size={13} />
            <span>{btnLabel}</span>
          </a>
          {showClose ? (
            <button
              type="button"
              className="version-banner-close-btn"
              title={closeTitle}
              aria-label={closeTitle}
              onClick={() => {
                if (typeof window.dismissAppVersionBanner === 'function') {
                  window.dismissAppVersionBanner();
                } else {
                  dismissVersionBannerStore();
                }
              }}
            >
              <CloseIcon size={14} />
            </button>
          ) : null}
        </div>
      }
    >
      <span className="version-banner-text">{message}</span>
    </StatusBanner>
  ) : null;

  return (
    <div
      id={hostId}
      data-react-version-banner="true"
      className={isVisible ? `${baseClass} ${bannerClass}` : baseClass}
      style={{ display: isVisible ? 'flex' : 'none' }}
      role="status"
    >
      {innerBanner}
    </div>
  );
}
