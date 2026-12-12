import React from 'react';
import { useI18n } from '../../bridge/useI18n';

/**
 * Preferences Appearance section (`#prefs-sec-appearance`):
 * theme, accent color picker + preset, note lane sorting, and week cutoff.
 */
export function PrefsAppearanceSection(): React.ReactElement {
  const { t } = useI18n();

  return (
    <div className="prefs-section" id="prefs-sec-appearance">
      <h3>{t('prefs.appearance', 'Appearance')}</h3>

      <div className="prefs-row">
        <label className="prefs-label" htmlFor="prefs-theme">
          {t('prefs.theme', 'Theme')}
        </label>
        <select
          id="prefs-theme"
          name="prefs-theme"
          className="prefs-input"
          defaultValue="system"
          onChange={(e) => window.prefsThemeChanged?.(e.target.value)}
          title={t('prefs.themeHint', 'Choose the app theme')}
        >
          <option value="system">{t('setupWizard.themeSystem', 'System (Auto)')}</option>
          <option value="light">{t('setupWizard.themeLight', 'Studio Light')}</option>
          <option value="dark">{t('setupWizard.themeDark', 'Onyx Black')}</option>
        </select>
      </div>

      <div className="prefs-row prefs-subsection">
        <label className="prefs-label prefs-subtitle" htmlFor="prefs-accent-color">
          {t('prefs.colors', 'Accent Color')}
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            id="prefs-accent-color"
            name="prefs-accent-color"
            type="color"
            defaultValue="#4f46e5"
            className="prefs-input"
            style={{ width: '40px', height: '32px', padding: '2px', cursor: 'pointer' }}
            onChange={(e) => window.prefsAccentChanged?.(e.target.value)}
            title={t('setupWizard.accentTooltip', 'Pick accent color')}
          />
          <select
            id="prefs-accent-preset"
            name="prefs-accent-preset"
            className="prefs-input"
            defaultValue="#4f46e5"
            style={{ maxWidth: '130px' }}
            onChange={(e) => window.prefsAccentChanged?.(e.target.value)}
            title={t('setupWizard.accentLabel', 'Choose accent preset')}
          >
            <option value="#4f46e5">Indigo</option>
            <option value="#10b981">Emerald</option>
            <option value="#f59e0b">Amber</option>
            <option value="#f43f5e">Rose</option>
            <option value="#8b5cf6">Violet</option>
            <option value="#06b6d4">Cyan</option>
          </select>
        </div>
        <small style={{ display: 'block', color: '#6b7280', marginTop: '.3rem' }}>
          {t('prefs.colorsHint', 'Customize workspace accent color')}
        </small>
      </div>

      <div className="prefs-row">
        <label className="prefs-label" htmlFor="prefs-lane-sorting">
          {t('prefs.laneSorting', 'Lane sorting')}
        </label>
        <select
          id="prefs-lane-sorting"
          name="prefs-lane-sorting"
          className="prefs-input"
          defaultValue="recent"
          onChange={(e) => window.prefsLaneSortChanged?.(e.target.value)}
          title={t('prefs.laneSorting', 'Choose how lanes are ordered')}
        >
          <option value="recent">{t('prefs.newestFirst', 'Newest first')}</option>
          <option value="alpha">{t('prefs.alphabetical', 'Alphabetical')}</option>
        </select>
        <small style={{ display: 'block', color: '#6b7280', marginTop: '.3rem' }}>
          {t('prefs.laneSortingHint', 'Controls ordering of lanes in the Notes board')}
        </small>
      </div>

      <div className="prefs-row">
        <label className="prefs-label" htmlFor="prefs-week-cutoff">
          {t('prefs.olderNotesThreshold', 'Older notes threshold')}
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <input
            id="prefs-week-cutoff"
            name="prefs-week-cutoff"
            type="number"
            min={1}
            max={104}
            className="prefs-input"
            style={{ maxWidth: '72px' }}
            onChange={(e) => window.prefsWeekCutoffChanged?.(Number(e.target.value))}
            title={t(
              'prefs.olderNotesThreshold',
              'Choose how many weeks before notes move to Older Notes',
            )}
          />
          <small style={{ color: '#6b7280' }}>
            {t(
              'prefs.olderNotesHint',
              'weeks — notes older than this appear in the "Older Notes" lane (Weeks view)',
            )}
          </small>
        </div>
      </div>
    </div>
  );
}
