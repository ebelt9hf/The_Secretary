import React, { useState } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  canUpdateApp,
  checkForAppUpdate,
  dismissAppUpdate,
  downloadAppUpdate,
  restartForAppUpdate,
  useAppUpdate,
} from '../services/appUpdate';
import { AlertTriangleIcon, CloseIcon, DownloadIcon, ExternalLinkIcon, RefreshIcon } from './ui/Icons';
import { SettingRow } from './ui/PrefsPrimitives';
import { StatusBanner } from './ui/StatusBanner';

const RELEASE_PAGE = 'https://github.com/ebelt9hf/The_Secretary/releases/latest';

/** Offers a new version of the desktop app and leads through the update. */
export function AppUpdateBanner({ variant }: { variant: 'main' | 'landing' }): React.ReactElement | null {
  const { t } = useI18n();
  const { phase, version, percent, isDismissed } = useAppUpdate();
  if (phase === 'none' || isDismissed) return null;

  const isFailed = phase === 'failed';
  const message = {
    available: t('sync.versionUpdateAvailable', '', { latestVersion: version }),
    downloading: t('update.downloading', '', { version, percent }),
    ready: t('update.ready', '', { version }),
    downloaded: t('update.downloaded', '', { version }),
    failed: t('update.failed'),
  }[phase];
  const closeTitle = t('sync.versionDismissBtn', 'Dismiss');

  return (
    <div
      className={`app-version-banner ${variant === 'landing' ? 'landing-version-banner ' : ''}${isFailed ? 'banner-deprecated' : 'banner-update'}`}
      data-update-phase={phase}
      role="status"
    >
      <StatusBanner
        variant={isFailed ? 'warn' : 'info'}
        icon={isFailed
          ? <AlertTriangleIcon size={16} className="version-banner-icon" />
          : <DownloadIcon size={16} className="version-banner-icon" />}
        style={{ background: 'transparent', border: 'none', padding: 0, margin: 0, width: '100%', color: 'inherit' }}
        action={
          <div className="version-banner-actions">
            {phase === 'available' ? (
              <button type="button" className="version-banner-btn" onClick={() => void downloadAppUpdate()}>
                <DownloadIcon size={13} />
                <span>{t('update.updateNow', 'Update now')}</span>
              </button>
            ) : null}
            {phase === 'ready' ? (
              <button type="button" className="version-banner-btn" onClick={() => void restartForAppUpdate()}>
                <RefreshIcon size={13} />
                <span>{t('update.restart', 'Restart now')}</span>
              </button>
            ) : null}
            {isFailed ? (
              <a href={RELEASE_PAGE} target="_blank" rel="noopener noreferrer" className="version-banner-btn">
                <ExternalLinkIcon size={13} />
                <span>{t('sync.versionDownloadBtn', 'Download Update')}</span>
              </a>
            ) : null}
            <button
              type="button"
              className="version-banner-close-btn"
              title={closeTitle}
              aria-label={closeTitle}
              onClick={dismissAppUpdate}
            >
              <CloseIcon size={14} />
            </button>
          </div>
        }
      >
        <span className="version-banner-text">{message}</span>
      </StatusBanner>
    </div>
  );
}

/** The button in the preferences. What it finds is shown in the banner. */
export function CheckForUpdatesRow(): React.ReactElement | null {
  const { t } = useI18n();
  const [result, setResult] = useState<'' | 'checking' | 'found' | 'upToDate' | 'failed'>('');
  const { version } = useAppUpdate();
  if (!canUpdateApp()) return null;

  const check = async (): Promise<void> => {
    setResult('checking');
    setResult(await checkForAppUpdate({ isAskedByUser: true }).then((isFound) => (isFound ? 'found' : 'upToDate'), () => 'failed'));
  };
  const text = {
    '': '',
    checking: '',
    found: t('sync.versionUpdateAvailable', '', { latestVersion: version }),
    upToDate: t('update.upToDate'),
    failed: t('update.checkFailed'),
  }[result];

  return (
    <SettingRow>
      <span role="status">{text}</span>
      <button type="button" className="btn" id="btn-check-updates" disabled={result === 'checking'} onClick={() => void check()}>
        {t('update.check', 'Check for updates')}
      </button>
    </SettingRow>
  );
}
