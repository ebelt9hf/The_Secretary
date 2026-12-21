import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { PrefsSection, SettingRow, UnlistedOption } from '../ui/PrefsPrimitives';
import { patchPrefsForm, useActivePrefsTab, usePrefsForm } from '../../store/prefsStore';

const ACCENT_PRESETS = [
  { color: '#4f46e5', name: 'Indigo' },
  { color: '#10b981', name: 'Emerald' },
  { color: '#f59e0b', name: 'Amber' },
  { color: '#f43f5e', name: 'Rose' },
  { color: '#8b5cf6', name: 'Violet' },
  { color: '#06b6d4', name: 'Cyan' },
] as const;

/**
 * Preferences Appearance section (`#prefs-sec-appearance`):
 * theme, accent color picker + preset, note lane sorting, and week cutoff.
 */
export function PrefsAppearanceSection(): React.ReactElement {
  const { t } = useI18n();
  const activeTab = useActivePrefsTab();
  const form = usePrefsForm();

  const changeAccent = (accent: string): void => {
    patchPrefsForm({ accent });
    window.prefsAccentChanged?.(accent);
  };

  return (
    <PrefsSection
      id="prefs-sec-appearance"
      style={{ display: activeTab === 'appearance' ? 'block' : 'none' }}
      title={t('prefs.appearance', 'Appearance')}
    >
      <SettingRow label={t('prefs.theme', 'Theme')} htmlFor="prefs-theme">
        <select
          id="prefs-theme"
          name="prefs-theme"
          className="prefs-input"
          value={form.theme}
          onChange={(e) => {
            patchPrefsForm({ theme: e.target.value });
            window.prefsThemeChanged?.(e.target.value);
          }}
          title={t('prefs.themeHint', 'Choose the app theme')}
        >
          <option value="system">{t('setupWizard.themeSystem', 'System (Auto)')}</option>
          <option value="light">{t('setupWizard.themeLight', 'Studio Light')}</option>
          <option value="dark">{t('setupWizard.themeDark', 'Onyx Black')}</option>
        </select>
      </SettingRow>

      <SettingRow
        subsection
        label={t('prefs.colors', 'Accent Color')}
        htmlFor="prefs-accent-color"
        hint={t('prefs.colorsHint', 'Customize workspace accent color')}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            id="prefs-accent-color"
            name="prefs-accent-color"
            type="color"
            value={form.accent}
            className="prefs-input"
            style={{ width: '40px', height: '32px', padding: '2px', cursor: 'pointer' }}
            onChange={(e) => changeAccent(e.target.value)}
            title={t('setupWizard.accentTooltip', 'Pick accent color')}
          />
          <select
            id="prefs-accent-preset"
            name="prefs-accent-preset"
            className="prefs-input"
            value={form.accent}
            style={{ maxWidth: '130px' }}
            onChange={(e) => changeAccent(e.target.value)}
            title={t('setupWizard.accentLabel', 'Choose accent preset')}
          >
            <UnlistedOption value={form.accent} listed={ACCENT_PRESETS.map((preset) => preset.color)} />
            {ACCENT_PRESETS.map((preset) => (
              <option key={preset.color} value={preset.color}>
                {preset.name}
              </option>
            ))}
          </select>
        </div>
      </SettingRow>

      <SettingRow
        label={t('prefs.laneSorting', 'Lane sorting')}
        htmlFor="prefs-lane-sorting"
        hint={t('prefs.laneSortingHint', 'Controls ordering of lanes in the Notes board')}
      >
        <select
          id="prefs-lane-sorting"
          name="prefs-lane-sorting"
          className="prefs-input"
          value={form.laneSort}
          onChange={(e) => {
            patchPrefsForm({ laneSort: e.target.value });
            window.prefsLaneSortChanged?.(e.target.value);
          }}
          title={t('prefs.laneSorting', 'Choose how lanes are ordered')}
        >
          <option value="recent">{t('prefs.newestFirst', 'Newest first')}</option>
          <option value="alpha">{t('prefs.alphabetical', 'Alphabetical')}</option>
        </select>
      </SettingRow>

      <SettingRow
        label={t('prefs.olderNotesThreshold', 'Older notes threshold')}
        htmlFor="prefs-week-cutoff"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <input
            id="prefs-week-cutoff"
            name="prefs-week-cutoff"
            type="number"
            min={1}
            max={104}
            className="prefs-input"
            style={{ maxWidth: '72px' }}
            value={form.weekCutoffWeeks}
            onChange={(e) => {
              patchPrefsForm({ weekCutoffWeeks: e.target.value });
              window.prefsWeekCutoffChanged?.(Number(e.target.value));
            }}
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
      </SettingRow>
    </PrefsSection>
  );
}
