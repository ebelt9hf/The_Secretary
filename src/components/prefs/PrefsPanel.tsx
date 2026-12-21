import React, { useEffect, useState } from 'react';
import { PrefsTabsNav } from '../PrefsTabsNav';
import { useI18n } from '../../bridge/useI18n';
import { SettingsIcon } from '../ui/Icons';
import { PrefsAppearanceSection } from './PrefsAppearanceSection';
import { PrefsScheduleSection } from './PrefsScheduleSection';
import { PrefsGeneralSection } from './PrefsGeneralSection';
import { PrefsAISection } from './PrefsAISection';
import { PrefsSystemSection } from './PrefsSystemSection';
import { getPrefsSaveValues } from '../../store/prefsStore';

/** js/app-shell.js shows and hides the panel, so this object must not change. */
const PANEL_STYLE: React.CSSProperties = { display: 'none', padding: '1rem', flex: '1', overflowY: 'auto' };

function readAppVersion(): string {
  if (typeof document === 'undefined') return '';
  return (
    document.querySelector('meta[name="secretary-version"]')?.getAttribute('content')?.trim() ||
    document.getElementById('connect-version-hint')?.getAttribute('data-version')?.trim() ||
    ''
  );
}

/**
 * React Preferences Panel portaled into `#prefs-panel`.
 * Coordinates modular preference sections, inline tab navigation, and mount hydration
 * with legacy settings persistence and Firebase Sync UI.
 */
export function PrefsPanel(): React.ReactElement {
  const { lang, t } = useI18n();
  const [appVersion] = useState<string>(() => readAppVersion());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.PwaManager?.updateInstallUI?.();
    window.updateCloudSyncUI?.();
    window.populatePrefs?.();
  }, []);

  return (
    <div id="prefs-panel" className="prefs-panel" style={PANEL_STYLE}>
      <div data-react-prefs-panel="true">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <SettingsIcon size={20} className="app-icon" />
          <span data-i18n="prefs.title">{t('prefs.title', 'Preferences')}</span>
        </h2>

        <div className="prefs-tabs" id="prefs-tabs-bar" role="tablist">
          <PrefsTabsNav inline />
        </div>

        <PrefsAppearanceSection />
        <PrefsScheduleSection />
        <PrefsGeneralSection />
        <PrefsAISection />
        <PrefsSystemSection appVersion={appVersion} />

        <div className="prefs-global-actions">
          <button
            type="button"
            className="btn"
            onClick={() => window.loadSettingsFromFolderUI?.()}
            title={t('prefs.loadSettings', 'Load settings from the current folder')}
            data-i18n-title="prefs.loadSettings"
            data-i18n="prefs.load"
          >
            {t('prefs.load', 'Load')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            onClick={() => window.savePrefs?.({ ...getPrefsSaveValues(), language: lang })}
            title={t('prefs.saveSettings', 'Save the current preferences')}
            data-i18n-title="prefs.saveSettings"
            data-i18n="prefs.save"
          >
            {t('prefs.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
