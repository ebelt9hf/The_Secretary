import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { TabBar, type TabBarItem } from './ui/TabBar';
import type { SetupWizardViewState } from '../types/secretary';
import { useEscapeToClose } from '../hooks/useEscapeToClose';
import { registerWizardExternalFilePicker } from '../store/tutorialStore';
import { FolderIcon } from './ui/Icons';
import { renderPrefsAiProviderIcon } from './prefs/PrefsAISection';

interface SetupWizardModalProps {
  wizard: SetupWizardViewState | null;
}

const WORKING_DAYS = [
  { id: 1, key: 'setupWizard.dayMon', fullKey: 'setupWizard.dayMonFull', num: 1 },
  { id: 2, key: 'setupWizard.dayTue', fullKey: 'setupWizard.dayTueFull', num: 2 },
  { id: 3, key: 'setupWizard.dayWed', fullKey: 'setupWizard.dayWedFull', num: 3 },
  { id: 4, key: 'setupWizard.dayThu', fullKey: 'setupWizard.dayThuFull', num: 4 },
  { id: 5, key: 'setupWizard.dayFri', fullKey: 'setupWizard.dayFriFull', num: 5 },
  { id: 6, key: 'setupWizard.daySat', fullKey: 'setupWizard.daySatFull', num: 6 },
  { id: 7, key: 'setupWizard.daySun', fullKey: 'setupWizard.daySunFull', num: 7 },
] as const;

export function SetupWizardModal({ wizard }: SetupWizardModalProps): React.ReactElement | null {
  const { t } = useI18n();
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevStepRef = useRef<number>(-1);

  useEffect(() => {
    if (!wizard?.isOpen) {
      prevStepRef.current = -1;
      return;
    }
    if (bodyRef.current && prevStepRef.current !== wizard.currentStep) {
      bodyRef.current.scrollTop = 0;
    }
    prevStepRef.current = wizard.currentStep;
  }, [wizard?.isOpen, wizard?.currentStep]);

  useEscapeToClose(() => window.SetupWizardController?.close?.(), Boolean(wizard?.isOpen));

  if (!wizard?.isOpen) return null;

  const ctrl = () => window.SetupWizardController;
  const s = wizard.state;

  const stepTitles = [
    { num: 1, label: t('setupWizard.step1Title') || 'Profile & Theme' },
    { num: 2, label: t('setupWizard.step2Title') || 'Schedule' },
    { num: 3, label: t('setupWizard.stepCalendarTitle') || 'Calendar Sync' },
    { num: 4, label: t('setupWizard.step3Title') || 'AI Assistant' },
    { num: 5, label: t('setupWizard.step4Title') || 'Ready!' },
  ];

  const renderCalendarGuideBox = () => {
    const activeTab = s.activeCalendarGuideTab || 'outlook';
    if (activeTab === 'outlook') {
      return (
        <div className="setup-wizard-guide-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: 'var(--font-size-small)', lineHeight: 1.45, color: 'var(--text)' }}>
              {t('setupWizard.outlookGuideIntro') || 'Outlook Web allows publishing an ICS link that Secretary can sync automatically:'}
            </p>
            <button
              type="button"
              className="setup-wizard-btn setup-wizard-btn-primary"
              style={{ fontSize: 'var(--font-size-caption)', padding: '4px 10px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={() => ctrl()?.openCalendarProviderPortal?.('outlook')}
              title={t('setupWizard.openOutlookSettingsTooltip') || 'Open Microsoft Outlook Calendar Settings in a new tab'}
            >
              {t('setupWizard.openOutlookSettingsBtn') || 'Open Outlook Settings ↗'}
            </button>
          </div>
          <ol className="setup-wizard-guide-steps">
            <li>{t('setupWizard.outlookStep1') || 'Log in to Outlook on the web at outlook.office.com or outlook.live.com.'}</li>
            <li>{t('setupWizard.outlookStep2') || 'Go to Settings > Calendar > Shared calendars > Publish a calendar.'}</li>
            <li>{t('setupWizard.outlookStep3') || "Select your calendar, choose 'Can view all details', and click 'Publish'."}</li>
            <li>{t('setupWizard.outlookStep4') || 'Copy the ICS link, paste it in the field below, and click Test Feed.'}</li>
          </ol>
          <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', background: 'var(--card-bg-alt)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)', borderLeft: '3px solid var(--accent-text)' }}>
            {t('setupWizard.outlookCorporateNote') || "If your IT organization disabled 'Publish a calendar', use the Corporate / Local tab above."}
          </div>
        </div>
      );
    }
    if (activeTab === 'google') {
      return (
        <div className="setup-wizard-guide-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: 'var(--font-size-small)', lineHeight: 1.45, color: 'var(--text)' }}>
              {t('setupWizard.googleGuideIntro') || 'Connect Google Calendar using your private secret iCal address:'}
            </p>
            <button
              type="button"
              className="setup-wizard-btn setup-wizard-btn-primary"
              style={{ fontSize: 'var(--font-size-caption)', padding: '4px 10px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={() => ctrl()?.openCalendarProviderPortal?.('google')}
              title={t('setupWizard.openGoogleSettingsTooltip') || 'Open Google Calendar Settings in a new tab'}
            >
              {t('setupWizard.openGoogleSettingsBtn') || 'Open Google Calendar Settings ↗'}
            </button>
          </div>
          <ol className="setup-wizard-guide-steps">
            <li>{t('setupWizard.googleStep1') || 'Open Google Calendar on desktop and click Settings.'}</li>
            <li>{t('setupWizard.googleStep2') || "In the left sidebar, click on your calendar under 'Settings for my calendars'."}</li>
            <li>{t('setupWizard.googleStep3') || "Scroll down to 'Integrate calendar' and find 'Secret address in iCal format'."}</li>
            <li>{t('setupWizard.googleStep4') || 'Copy that secret URL, paste it below, and click Test Feed.'}</li>
          </ol>
        </div>
      );
    }
    if (activeTab === 'apple') {
      return (
        <div className="setup-wizard-guide-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: 'var(--font-size-small)', lineHeight: 1.45, color: 'var(--text)' }}>
              {t('setupWizard.appleGuideIntro') || 'Subscribe to your iCloud Calendar with WebCal:'}
            </p>
            <button
              type="button"
              className="setup-wizard-btn setup-wizard-btn-primary"
              style={{ fontSize: 'var(--font-size-caption)', padding: '4px 10px', whiteSpace: 'nowrap', flexShrink: 0 }}
              onClick={() => ctrl()?.openCalendarProviderPortal?.('apple')}
              title={t('setupWizard.openAppleSettingsTooltip') || 'Open iCloud Calendar in a new tab'}
            >
              {t('setupWizard.openAppleCalendarBtn') || 'Open iCloud Calendar ↗'}
            </button>
          </div>
          <ol className="setup-wizard-guide-steps">
            <li>{t('setupWizard.appleStep1') || 'In Apple Calendar on Mac or iCloud.com, click the share icon next to your calendar.'}</li>
            <li>{t('setupWizard.appleStep2') || "Check 'Public Calendar' to generate an iCal subscription URL."}</li>
            <li>{t('setupWizard.appleStep3') || 'Copy the webcal:// link, paste it below, and click Test Feed.'}</li>
          </ol>
        </div>
      );
    }
    if (activeTab === 'corporate') {
      const corp = wizard.corporateCalendar;
      return (
        <div className="setup-wizard-guide-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '6px' }}>
            <p style={{ margin: 0, fontSize: 'var(--font-size-small)', lineHeight: 1.45, color: 'var(--text)', fontWeight: 600 }}>
              {t('setupWizard.corporateGuideIntro') || 'For locked-down corporate laptops where public links are blocked:'}
            </p>
            <span
              id="wizard-local-proposals-status"
              className="badge"
              style={{ fontSize: 'var(--font-size-caption)', padding: '2px 6px', borderRadius: 'var(--radius-xs)', background: corp.badgeBg, color: corp.badgeColor }}
              title={t('prefs.statusProposalsTooltip') || 'Status of planner-proposals.json'}
            >
              {corp.badgeText}
            </span>
          </div>
          <p style={{ margin: '0 0 0.5rem 0', fontSize: 'var(--font-size-small)', lineHeight: 1.4, color: 'var(--text-muted)' }}>
            {t('prefs.localCalendarHelperDesc') || 'If corporate IT blocks cloud calendar feeds, run the local sync script directly on macOS or Windows to extract Outlook Desktop & Apple Calendar meetings into Secretary proposals.'}
          </p>

          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-xs)', padding: '6px 10px', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            <div style={{ fontFamily: "'Fira Code',monospace", fontSize: 'var(--font-size-caption)', fontWeight: 600, color: 'var(--text)' }} id="wizard-watched-folder-name">
              <FolderIcon size={13} /> {corp.watchedName}
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <span
                id="wizard-watched-folder-badge"
                style={{
                  fontSize: 'var(--font-size-micro)',
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-md)',
                  fontWeight: 600,
                  background: corp.watchedType === 'notes' ? 'var(--highlight-chip-bg)' : 'var(--accent)',
                  color: corp.watchedType === 'notes' ? 'var(--accent)' : '#fff',
                }}
              >
                {corp.watchedType === 'notes'
                  ? (t('prefs.watchedFolderNotesDefault') || 'Notes Folder (Default)')
                  : (t('prefs.watchedFolderCustomLabel') || 'Custom Folder')}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                id="wizard-btn-connect-agent-folder"
                onClick={() => ctrl()?.connectCorporateFolder?.()}
                title={t('prefs.changeWatchedFolderTooltip') || 'Select a different local folder on your computer'}
                style={{ fontSize: 'var(--font-size-micro)', padding: '2px 6px' }}
              >
                <span>{t('prefs.changeWatchedFolderBtn') || 'Change'}</span>
              </button>
              {corp.watchedType === 'custom' && corp.watchedMode === 'local' ? (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  id="wizard-btn-reset-watched-folder"
                  onClick={() => ctrl()?.resetWatchedFolderToDefault?.()}
                  title={t('prefs.resetWatchedFolderTooltip') || 'Reset to default notes folder'}
                  style={{ fontSize: 'var(--font-size-micro)', padding: '2px 6px' }}
                >
                  <span>{t('prefs.resetWatchedFolderBtn') || 'Reset'}</span>
                </button>
              ) : null}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              id="wizard-btn-place-sync-script"
              onClick={() => ctrl()?.placeSyncScriptInWatchedFolder?.()}
              title={t('prefs.placeScriptInFolderTooltip') || 'Save sync script directly into the watched folder'}
              style={{ fontSize: 'var(--font-size-caption)', padding: '3px 8px' }}
            >
              <span>{t('prefs.placeScriptInFolderBtn') || 'Place Script in Folder'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              id="wizard-btn-download-sync-script"
              onClick={() => ctrl()?.downloadSyncScript?.()}
              title={t('prefs.downloadSyncScriptTooltip') || 'Download the local calendar sync script (.sh / .ps1) to run on your computer'}
              style={{ fontSize: 'var(--font-size-caption)', padding: '3px 8px' }}
            >
              <span>{t('prefs.downloadSyncScriptBtn') || 'Download Script'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              id="wizard-btn-select-agent-file"
              onClick={() => fileInputRef.current?.click()}
              title={t('prefs.selectFileTooltip') || 'Select a planner-proposals.json or calendar .ics file directly'}
              style={{ fontSize: 'var(--font-size-caption)', padding: '3px 8px' }}
            >
              <span>{t('prefs.selectFileBtn') || 'Select File'}</span>
            </button>
            <input
              id="wizard-external-file-picker"
              type="file"
              ref={(el) => {
                fileInputRef.current = el;
                registerWizardExternalFilePicker(el);
              }}
              accept=".json,.ics"
              style={{ display: 'none' }}
              onChange={(e) => ctrl()?.handleCorporateFileInput?.(e)}
            />
          </div>

          <div style={{ marginBottom: '8px' }}>
            <label htmlFor="wizard-watched-folder-path-input" style={{ display: 'block', fontSize: 'var(--font-size-caption)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '2px' }}>
              {t('prefs.watchedFolderPathLabel') || 'Watched Folder Absolute Path'}
            </label>
            <input
              type="text"
              id="wizard-watched-folder-path-input"
              value={corp.watchedPath}
              onChange={(e) => ctrl()?.handleCustomFolderPathInput?.(e.target.value)}
              placeholder={t('prefs.watchedFolderPathPlaceholder') || 'e.g. C:\\Users\\Username\\Notes or /Users/username/Notes'}
              style={{ fontFamily: "'Fira Code',monospace", fontSize: 'var(--font-size-caption)', width: '100%', padding: '4px 8px', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-xs)', background: 'var(--card-bg)', color: 'var(--text)', boxSizing: 'border-box' }}
              title={t('prefs.watchedFolderPathTooltip') || 'Enter your folder absolute path to generate a one-click command'}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '4px' }}>
            <span style={{ fontSize: 'var(--font-size-caption)', fontWeight: 600, color: 'var(--text-muted)' }}>
              {t('prefs.localSyncCmdTooltip') || 'Command to run local calendar sync in Terminal'}
            </span>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                type="button"
                className={`setup-wizard-tab-btn${corp.isWin ? ' active' : ''}`}
                id="wizard-btn-cmd-platform-win"
                onClick={() => ctrl()?.setPlatformOverride?.('win')}
                style={{ fontSize: 'var(--font-size-micro)', padding: '2px 6px' }}
                title={t('prefs.cmdPlatformWinTooltip') || 'Display PowerShell command for Windows'}
              >
                {t('prefs.cmdPlatformWindows') || 'Windows (.ps1)'}
              </button>
              <button
                type="button"
                className={`setup-wizard-tab-btn${!corp.isWin ? ' active' : ''}`}
                id="wizard-btn-cmd-platform-mac"
                onClick={() => ctrl()?.setPlatformOverride?.('mac')}
                style={{ fontSize: 'var(--font-size-micro)', padding: '2px 6px' }}
                title={t('prefs.cmdPlatformMacTooltip') || 'Display terminal command for macOS and Linux'}
              >
                {t('prefs.cmdPlatformMac') || 'macOS (.sh)'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'stretch', width: '100%', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-sm)', background: 'var(--card-bg)', overflow: 'hidden', marginBottom: '0.6rem' }}>
            <div
              id="wizard-local-sync-cmd"
              style={{ flex: 1, fontFamily: "'Fira Code',monospace", fontSize: 'var(--font-size-caption)', padding: '7px 10px', color: 'var(--text)', overflowX: 'auto', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', userSelect: 'all' }}
              title={t('prefs.localSyncCmdTooltip') || 'Command to run local calendar sync in Terminal'}
            >
              {corp.localCmd}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              id="wizard-btn-copy-cmd"
              onClick={() => ctrl()?.copyCorporateCmd?.()}
              style={{ border: 'none', borderLeft: '1px solid var(--card-border)', borderRadius: 0, padding: '0 12px', fontSize: 'var(--font-size-caption)', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', background: 'var(--card-bg-alt)', flexShrink: 0, cursor: 'pointer' }}
              title={t('prefs.localSyncCmdTooltip') || 'Copy terminal command to clipboard'}
            >
              <span>{t('common.copy') || 'Copy'}</span>
            </button>
          </div>

          <div
            id="wizard-external-agent-linked-box"
            style={{ display: corp.linkedDisplay, alignItems: 'center', justifyContent: 'space-between', marginTop: '8px', background: 'var(--card-bg)', border: '1px solid var(--accent)', borderRadius: 'var(--radius-xs)', padding: '4px 8px', fontSize: 'var(--font-size-caption)' }}
          >
            <span id="wizard-external-agent-linked-label" style={{ fontFamily: "'Fira Code',monospace", fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {corp.linkedText}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => ctrl()?.disconnectCorporateFolder?.()}
              title={t('prefs.disconnectFolderTooltip') || 'Disconnect linked external results folder'}
              style={{ padding: '1px 6px', fontSize: 'var(--font-size-micro)', color: 'var(--danger)', border: 'none', background: 'transparent', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginTop: '0.75rem', fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
            {t('setupWizard.corporateTip') || 'You can leave the link below blank and continue. The local helper works independently without requiring a WebCal URL.'}
          </div>
        </div>
      );
    }

    return (
      <div className="setup-wizard-guide-box">
        <p style={{ margin: '0 0 0.5rem 0', fontSize: 'var(--font-size-small)', lineHeight: 1.45, color: 'var(--text)', fontWeight: 600 }}>
          {t('prefs.externalAgentPromptLabel') || 'External Agent Guidelines (Mail & Calendar)'}
        </p>
        <p style={{ margin: '0 0 0.5rem 0', fontSize: 'var(--font-size-small)', lineHeight: 1.4, color: 'var(--text-muted)' }}>
          {t('prefs.externalAgentPromptDesc') || 'Copy and paste these guidelines into an external AI agent or automation script to extract calendar events from your mail program into planner-proposals.json.'}
        </p>
        <div
          id="wizard-agent-watched-folder-notice"
          style={{ fontSize: 'var(--font-size-caption)', padding: '6px 10px', background: 'var(--card-bg)', borderLeft: '3px solid var(--accent)', borderRadius: 'var(--radius-xs)', marginBottom: '8px', fontWeight: 500, color: 'var(--text)' }}
        >
          {wizard.externalAgentNotice}
        </div>
        <div style={{ position: 'relative', width: '100%' }}>
          <textarea
            id="wizard-external-agent-prompt"
            readOnly
            value={wizard.externalAgentPrompt}
            style={{ fontFamily: "'Fira Code',monospace", fontSize: 'var(--font-size-caption)', lineHeight: 1.35, height: '120px', width: '100%', background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-sm)', padding: '.5rem', paddingTop: '2rem', resize: 'vertical', boxSizing: 'border-box' }}
          />
          <button
            type="button"
            className="btn"
            id="wizard-btn-copy-agent-prompt"
            onClick={() => ctrl()?.copyAgentPrompt?.()}
            title={t('prefs.copyAgentPromptTooltip') || 'Copy guidelines to clipboard'}
            style={{ position: 'absolute', top: '6px', right: '6px', padding: '.2rem .55rem', fontSize: 'var(--font-size-caption)', zIndex: 10, background: 'var(--card-bg-alt)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-xs)' }}
          >
            <span>{t('common.copy') || 'Copy'}</span>
          </button>
        </div>
      </div>
    );
  };

  const renderStepContent = () => {
    const paneAnimStyle = wizard.stepTransitionKey ? undefined : { animation: 'none' };

    if (wizard.currentStep === 0) {
      return (
        <div className="setup-wizard-step-pane" style={paneAnimStyle}>
          <p className="setup-wizard-step-intro">
            {t('setupWizard.step1Desc') || 'Personalize your workspace identity, language, and theme.'}
          </p>

          <div className="setup-wizard-form-group">
            <label className="setup-wizard-label" htmlFor="wizard-username-input">
              {t('setupWizard.userNameLabel') || 'Your Name'}
            </label>
            <div className="setup-wizard-input-wrap">
              <input
                type="text"
                id="wizard-username-input"
                className="setup-wizard-input"
                value={s.username}
                placeholder={t('setupWizard.userNamePlaceholder') || 'e.g. Alex'}
                onChange={(e) => ctrl()?.updateField?.('username', e.target.value)}
                title={t('setupWizard.userNameTooltip') || 'Your name for notes and collaborative attribution'}
              />
            </div>
          </div>

          <div className="setup-wizard-form-row">
            <div className="setup-wizard-form-group" style={{ flex: 1 }}>
              <label className="setup-wizard-label" htmlFor="wizard-language-select">
                {t('setupWizard.languageLabel') || 'Interface Language'}
              </label>
              <div className="setup-wizard-input-wrap">
                <select
                  id="wizard-language-select"
                  className="setup-wizard-select"
                  value={s.language}
                  onChange={(e) => ctrl()?.onLanguageChange?.(e.target.value)}
                  title={t('setupWizard.languageTooltip') || 'Select your preferred application language'}
                >
                  {wizard.languageOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="setup-wizard-form-group" style={{ flex: 1 }}>
              <div className="setup-wizard-label">{t('setupWizard.themeLabel') || 'App Theme'}</div>
              <div className="setup-wizard-theme-toggle">
                <button
                  type="button"
                  className={`setup-wizard-theme-btn${s.theme === 'system' ? ' active' : ''}`}
                  onClick={() => ctrl()?.onThemeChange?.('system')}
                  title={`${t('setupWizard.themeLabel')}: ${t('setupWizard.themeSystem')}`}
                >
                  {t('setupWizard.themeSystem') || 'System'}
                </button>
                <button
                  type="button"
                  className={`setup-wizard-theme-btn${s.theme === 'light' ? ' active' : ''}`}
                  onClick={() => ctrl()?.onThemeChange?.('light')}
                  title={`${t('setupWizard.themeLabel')}: ${t('setupWizard.themeLight')}`}
                >
                  {t('setupWizard.themeLight') || 'Light'}
                </button>
                <button
                  type="button"
                  className={`setup-wizard-theme-btn${s.theme === 'dark' ? ' active' : ''}`}
                  onClick={() => ctrl()?.onThemeChange?.('dark')}
                  title={`${t('setupWizard.themeLabel')}: ${t('setupWizard.themeDark')}`}
                >
                  {t('setupWizard.themeDark') || 'Dark'}
                </button>
              </div>
            </div>
          </div>

          <div className="setup-wizard-form-group">
            <div className="setup-wizard-label">{t('setupWizard.accentLabel') || 'Accent Color'}</div>
            <div className="setup-wizard-accent-grid">
              {wizard.accentPresets.map((acc) => {
                const isCur = s.accent.toLowerCase() === acc.color.toLowerCase();
                return (
                  <button
                    key={acc.color}
                    type="button"
                    className={`setup-wizard-accent-dot${isCur ? ' active' : ''}`}
                    style={{ backgroundColor: acc.color }}
                    onClick={() => ctrl()?.onAccentChange?.(acc.color)}
                    title={`${acc.name} (${acc.color})`}
                  >
                    {isCur ? '✓' : ''}
                  </button>
                );
              })}
              <input
                type="color"
                id="setup-wizard-accent-picker"
                name="setup-wizard-accent-picker"
                className="setup-wizard-accent-picker"
                value={s.accent}
                onChange={(e) => ctrl()?.onAccentChange?.(e.target.value)}
                title={t('setupWizard.accentTooltip') || 'Custom accent color'}
              />
            </div>
          </div>
        </div>
      );
    }

    if (wizard.currentStep === 1) {
      return (
        <div className="setup-wizard-step-pane" style={paneAnimStyle}>
          <p className="setup-wizard-step-intro">
            {t('setupWizard.step2Desc') || 'Configure your working hours and planning preferences.'}
          </p>

          <div className="setup-wizard-form-row">
            <div className="setup-wizard-form-group" style={{ flex: 1 }}>
              <label className="setup-wizard-label" htmlFor="wizard-work-start">
                {t('setupWizard.workHoursLabel') || 'Working Hours'} ({t('planner.startTime') || 'Start'})
              </label>
              <input
                type="time"
                id="wizard-work-start"
                className="setup-wizard-input"
                value={s.workStartTime}
                onChange={(e) => ctrl()?.updateField?.('workStartTime', e.target.value)}
                title={t('setupWizard.workStartTooltip') || 'Start time of your regular work day'}
              />
            </div>
            <div className="setup-wizard-form-group" style={{ flex: 1 }}>
              <label className="setup-wizard-label" htmlFor="wizard-work-end">
                {t('setupWizard.workHoursLabel') || 'Working Hours'} ({t('planner.endTime') || 'End'})
              </label>
              <input
                type="time"
                id="wizard-work-end"
                className="setup-wizard-input"
                value={s.workEndTime}
                onChange={(e) => ctrl()?.updateField?.('workEndTime', e.target.value)}
                title={t('setupWizard.workEndTooltip') || 'End time of your regular work day'}
              />
            </div>
          </div>

          <div className="setup-wizard-form-group">
            <div className="setup-wizard-label">{t('setupWizard.workingDaysLabel') || 'Working Days'}</div>
            <div className="setup-wizard-days-grid">
              {WORKING_DAYS.map((d) => {
                const active = s.workingDays.includes(d.num);
                return (
                  <button
                    key={d.num}
                    type="button"
                    className={`setup-wizard-day-chip${active ? ' active' : ''}`}
                    onClick={() => ctrl()?.toggleWorkingDay?.(d.num)}
                    title={t(d.fullKey)}
                  >
                    {t(d.key)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="setup-wizard-form-group">
            <label className="setup-wizard-label" htmlFor="wizard-default-duration">
              {t('setupWizard.defaultDurationLabel') || 'Default Block Duration'}
            </label>
            <select
              id="wizard-default-duration"
              className="setup-wizard-select"
              value={String(s.defaultDuration)}
              onChange={(e) => ctrl()?.updateField?.('defaultDuration', parseInt(e.target.value, 10) || 30)}
              title={t('setupWizard.defaultDurationTooltip') || 'Default duration when adding new planner blocks'}
            >
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="45">45 min</option>
              <option value="60">60 min (1h)</option>
            </select>
          </div>
        </div>
      );
    }

    if (wizard.currentStep === 2) {
      const calendarTabs: TabBarItem<string>[] = [
        {
          id: 'outlook',
          label: t('setupWizard.guideTabOutlook') || 'Outlook',
          tooltip: t('setupWizard.guideTabOutlookTooltip') || 'Outlook Web instructions',
        },
        {
          id: 'google',
          label: t('setupWizard.guideTabGoogle') || 'Google Calendar',
          tooltip: t('setupWizard.guideTabGoogleTooltip') || 'Google Calendar instructions',
        },
        {
          id: 'apple',
          label: t('setupWizard.guideTabApple') || 'Apple Calendar',
          tooltip: t('setupWizard.guideTabAppleTooltip') || 'Apple Calendar instructions',
        },
        {
          id: 'corporate',
          label: t('setupWizard.guideTabCorporate') || 'Corporate / Local',
          tooltip: t('setupWizard.guideTabCorporateTooltip') || 'Corporate / Local macOS instructions',
        },
        {
          id: 'agent',
          label: t('setupWizard.guideTabAgent') || 'External Agent',
          tooltip: t('setupWizard.guideTabAgentTooltip') || 'External AI Agent instructions',
        },
      ];

      return (
        <div className="setup-wizard-step-pane" style={paneAnimStyle}>
          <p className="setup-wizard-step-intro">
            {t('setupWizard.stepCalendarDesc') || 'Connect your external calendars (Outlook, Google, Apple) or sync locally from macOS.'}
          </p>

          <TabBar
            tabs={calendarTabs}
            activeTab={s.activeCalendarGuideTab || 'outlook'}
            onSelect={(tabId) => ctrl()?.selectCalendarGuide?.(tabId)}
            className="setup-wizard-calendar-tabs"
            tabClassName="setup-wizard-tab-btn"
            style={{ display: 'flex', gap: '6px', marginBottom: '0.75rem', borderBottom: '1px solid var(--card-border)', paddingBottom: '6px', flexWrap: 'wrap' }}
            ariaLabel={t('setupWizard.stepCalendarTitle') || 'Calendar Sync'}
          />

          {renderCalendarGuideBox()}

          <div className="setup-wizard-form-group" style={{ marginTop: '1rem' }}>
            <label className="setup-wizard-label" htmlFor="wizard-calendar-feed-input">
              {t('setupWizard.calendarFeedLabel') || 'Calendar Subscription Link (iCal / WebCal)'}
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="url"
                id="wizard-calendar-feed-input"
                className="setup-wizard-input"
                value={s.calendarFeedUrl || ''}
                placeholder={t('setupWizard.calendarFeedPlaceholder') || 'webcal:// or https://.../calendar.ics'}
                onChange={(e) => ctrl()?.updateField?.('calendarFeedUrl', e.target.value)}
                title={t('setupWizard.calendarFeedTooltip') || 'Paste your private iCal / WebCal calendar URL'}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="setup-wizard-btn setup-wizard-btn-test"
                onClick={() => ctrl()?.testCalendarFeed?.()}
                disabled={wizard.isTestingCalendar}
                title={t('setupWizard.testFeedTooltip') || 'Verify feed connectivity and event count'}
              >
                {wizard.isTestingCalendar
                  ? (t('setupWizard.testFeedTesting') || 'Testing…')
                  : (t('setupWizard.testFeedBtn') || 'Test Feed')}
              </button>
            </div>
            {wizard.calendarTestMessage ? (
              <div
                style={{
                  marginTop: '6px',
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 500,
                  color: wizard.calendarTestType === 'success' ? 'var(--color-success-text)' : 'var(--danger, #ef4444)',
                }}
              >
                {wizard.calendarTestType === 'success' ? '✓ ' : '✕ '}
                {wizard.calendarTestMessage}
              </div>
            ) : null}
            <p style={{ margin: '4px 0 0 0', fontSize: 'var(--font-size-caption)', color: 'var(--text-muted)' }}>
              {t('setupWizard.calendarFeedHelpNote') || 'Leave empty to skip. You can always configure or change calendar feeds in Settings.'}
            </p>
          </div>
        </div>
      );
    }

    if (wizard.currentStep === 3) {
      return (
        <div className="setup-wizard-step-pane" style={paneAnimStyle}>
          <p className="setup-wizard-step-intro">
            {t('setupWizard.step3Desc') || 'Connect a local or cloud AI provider for smart summaries, task extraction, and chat.'}
          </p>

          <div className="setup-wizard-toggle-row">
            <label className="setup-wizard-toggle-label" htmlFor="wizard-ai-enable-switch">
              <input
                type="checkbox"
                id="wizard-ai-enable-switch"
                className="setup-wizard-checkbox"
                checked={s.aiEnabled}
                onChange={(e) => ctrl()?.toggleAi?.(e.target.checked)}
                title={t('setupWizard.enableAiTooltip') || 'Toggle AI features in workspace'}
              />
              <span className="setup-wizard-toggle-slider" />
              <span className="setup-wizard-toggle-text">{t('setupWizard.enableAiLabel') || 'Enable AI Assistant'}</span>
            </label>
          </div>

          <div className={`setup-wizard-providers-container${!s.aiEnabled ? ' is-disabled' : ''}`}>
            <div className="setup-wizard-label">{t('setupWizard.providerLabel') || 'AI Provider'}</div>
            <div className="setup-wizard-providers-grid">
              {wizard.providers.map((p) => {
                const isSelected = s.aiProvider === p.id;
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    className={`setup-wizard-provider-card${isSelected ? ' selected' : ''}`}
                    onClick={() => ctrl()?.selectProvider?.(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        ctrl()?.selectProvider?.(p.id);
                      }
                    }}
                    title={t(p.descKey)}
                  >
                    <div className="setup-wizard-provider-header">
                      <span className="setup-wizard-provider-icon">{renderPrefsAiProviderIcon(p.id)}</span>
                      <div className="setup-wizard-provider-info">
                        <span className="setup-wizard-provider-name">{p.name}</span>
                        <span className="setup-wizard-provider-tag">{p.tag}</span>
                      </div>
                      {isSelected ? <span className="setup-wizard-provider-check">✓</span> : null}
                    </div>
                    <p className="setup-wizard-provider-desc">{t(p.descKey)}</p>
                    <div className="setup-wizard-provider-footer">
                      <button
                        type="button"
                        className="setup-wizard-provider-link"
                        onClick={(e) => {
                          e.stopPropagation();
                          ctrl()?.openProviderLink?.(p.id);
                        }}
                        title={t('setupWizard.providerLinkTooltip') || 'Open provider website in a new tab'}
                      >
                        {t('setupWizard.providerLinkBtn') || 'Provider Portal'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="setup-wizard-form-row" style={{ marginTop: '1rem' }}>
              <div className="setup-wizard-form-group" style={{ flex: 2 }}>
                <label className="setup-wizard-label" htmlFor="wizard-ai-endpoint">
                  {t('setupWizard.endpointLabel') || 'API Endpoint'}
                </label>
                <input
                  type="text"
                  id="wizard-ai-endpoint"
                  className="setup-wizard-input"
                  value={s.aiEndpoint}
                  placeholder={t('setupWizard.endpointPlaceholder') || 'e.g. http://127.0.0.1:1234/v1'}
                  onChange={(e) => ctrl()?.updateField?.('aiEndpoint', e.target.value)}
                  title={t('setupWizard.endpointTooltip') || 'Base URL of the OpenAI-compatible API endpoint'}
                />
              </div>
              <div className="setup-wizard-form-group" style={{ flex: 1 }}>
                <label className="setup-wizard-label" htmlFor="wizard-ai-model">
                  {t('setupWizard.modelLabel') || 'Model Name'}
                </label>
                <input
                  type="text"
                  id="wizard-ai-model"
                  className="setup-wizard-input"
                  value={s.aiModel}
                  placeholder={t('setupWizard.modelPlaceholder') || 'e.g. gpt-4o'}
                  onChange={(e) => ctrl()?.updateField?.('aiModel', e.target.value)}
                  title={t('setupWizard.modelTooltip') || 'Model identifier to send with requests'}
                />
              </div>
            </div>

            <div className="setup-wizard-form-group">
              <label className="setup-wizard-label" htmlFor="wizard-ai-key">
                {t('setupWizard.apiKeyLabel') || 'API Key / Token'}
              </label>
              <input
                type="password"
                id="wizard-ai-key"
                className="setup-wizard-input"
                value={s.aiApiKey}
                placeholder={t('setupWizard.apiKeyPlaceholder') || 'Enter API key if required...'}
                onChange={(e) => ctrl()?.updateField?.('aiApiKey', e.target.value)}
                title={t('setupWizard.apiKeyTooltip') || 'API key for authentication with this provider'}
              />
            </div>

            <div className="setup-wizard-test-row">
              <button
                type="button"
                className="setup-wizard-btn setup-wizard-btn-test"
                onClick={() => ctrl()?.testConnection?.()}
                disabled={wizard.isTestingConnection}
                title={t('setupWizard.testConnectionTooltip') || 'Check if Secretary can communicate with the AI endpoint'}
              >
                {wizard.isTestingConnection
                  ? (t('setupWizard.testConnectionTesting') || 'Testing…')
                  : (t('setupWizard.testConnectionBtn') || 'Test Connection')}
              </button>
              {wizard.testStatusType ? (
                <div className={`setup-wizard-test-badge setup-wizard-test-badge--${wizard.testStatusType}`}>
                  {wizard.testStatusType === 'testing' ? '… ' : wizard.testStatusType === 'success' ? '✓ ' : '! '}
                  {wizard.testStatusMessage}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      );
    }

    const curProvider = wizard.providers.find((p) => p.id === s.aiProvider);
    const providerName = curProvider ? curProvider.name : s.aiProvider;
    const aiSummaryText = s.aiEnabled
      ? (t('setupWizard.summaryAiEnabled') || 'Enabled ({provider})').replace('{provider}', providerName)
      : (t('setupWizard.summaryAiDisabled') || 'Disabled');
    const dayCount = s.workingDays.length;
    const scheduleSummary = `${s.workStartTime} - ${s.workEndTime} (${dayCount} ${dayCount > 1 ? 'days' : 'day'}/wk, ${s.defaultDuration}m)`;

    return (
      <div className="setup-wizard-step-pane" style={paneAnimStyle}>
        <div className="setup-wizard-celebrate-wrap">
          <h3 className="setup-wizard-celebrate-title">{t('setupWizard.step4Title') || "You're All Set!"}</h3>
          <p className="setup-wizard-step-intro">
            {t('setupWizard.step4Desc') || 'Your Secretary workspace is personalized and ready for your daily workflow.'}
          </p>
        </div>

        <div className="setup-wizard-summary-cards">
          <div className="setup-wizard-summary-card">
            <div className="setup-wizard-summary-content">
              <span className="setup-wizard-summary-label">{t('setupWizard.summaryProfile') || 'Profile & Theme'}</span>
              <span className="setup-wizard-summary-value">
                {(s.username || 'Secretary')} · {s.language.toUpperCase()} · {s.theme}
              </span>
            </div>
          </div>

          <div className="setup-wizard-summary-card">
            <div className="setup-wizard-summary-content">
              <span className="setup-wizard-summary-label">{t('setupWizard.summarySchedule') || 'Working Schedule'}</span>
              <span className="setup-wizard-summary-value">{scheduleSummary}</span>
            </div>
          </div>

          <div className="setup-wizard-summary-card">
            <div className="setup-wizard-summary-content">
              <span className="setup-wizard-summary-label">{t('setupWizard.stepCalendarTitle') || 'Calendar Sync'}</span>
              <span className="setup-wizard-summary-value">
                {s.calendarFeedUrl
                  ? (s.calendarFeedUrl.length > 35 ? `${s.calendarFeedUrl.slice(0, 32)}…` : s.calendarFeedUrl)
                  : (t('setupWizard.summaryCalendarNone') || 'Not configured')}
              </span>
            </div>
          </div>

          <div className="setup-wizard-summary-card">
            <div className="setup-wizard-summary-content">
              <span className="setup-wizard-summary-label">{t('setupWizard.summaryAi') || 'AI Assistant'}</span>
              <span className="setup-wizard-summary-value">{aiSummaryText}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div id="setup-wizard-overlay" className="setup-wizard-overlay active">
      <div
        className="setup-wizard-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-wizard-header-title"
      >
        <div className="setup-wizard-header">
          <div className="setup-wizard-brand">
            <img className="setup-wizard-logo" src="icon.svg" alt="Secretary Logo" />
            <div>
              <h2 id="setup-wizard-header-title" className="setup-wizard-title">
                {t('setupWizard.modalTitle') || 'Secretary Setup Wizard'}
              </h2>
              <p className="setup-wizard-subtitle">{stepTitles[wizard.currentStep]?.label}</p>
            </div>
          </div>
          <div className="setup-wizard-header-actions">
            <button
              type="button"
              className="setup-wizard-link-btn"
              onClick={() => ctrl()?.openCloudSignIn?.()}
              title={t('setupWizard.returningUserTooltip') || 'Sign in to restore your existing encrypted vault and notes from a previous version'}
            >
              {t('setupWizard.returningUserLink') || 'Already have an existing vault? Sign in'}
            </button>
            <button
              type="button"
              className="setup-wizard-close"
              onClick={() => ctrl()?.skip?.()}
              title={t('editor.closeTooltip') || 'Close'}
              aria-label={t('editor.closeTooltip') || 'Close'}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="setup-wizard-stepper">
          {stepTitles.map((st, idx) => {
            const isDone = idx < wizard.currentStep;
            const isActive = idx === wizard.currentStep;
            const stepClass = isActive ? 'active' : isDone ? 'completed' : '';
            return (
              <React.Fragment key={st.num}>
                <button
                  type="button"
                  className={`setup-wizard-step-pill ${stepClass}`}
                  onClick={() => ctrl()?.goToStep?.(idx)}
                  title={`${st.num}. ${st.label}`}
                >
                  <span className="setup-wizard-step-badge">{isDone ? '✓' : st.num}</span>
                  <span className="setup-wizard-step-name">{st.label}</span>
                </button>
                {idx < stepTitles.length - 1 ? (
                  <div className={`setup-wizard-step-line${isDone ? ' completed' : ''}`} />
                ) : null}
              </React.Fragment>
            );
          })}
        </div>

        <div ref={bodyRef} className="setup-wizard-body">
          {renderStepContent()}
        </div>

        <div className="setup-wizard-footer">
          {wizard.currentStep === 0 ? (
            <>
              <button
                type="button"
                className="setup-wizard-btn setup-wizard-btn-subtle"
                onClick={() => ctrl()?.skip?.()}
                title={t('setupWizard.skipTooltip') || 'Skip setup and use default settings'}
              >
                {t('setupWizard.skipBtn') || 'Skip Setup'}
              </button>
              <div className="setup-wizard-footer-right">
                <button
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-primary"
                  onClick={() => ctrl()?.next?.()}
                  title={t('setupWizard.nextTooltip') || 'Proceed to the next setup step'}
                >
                  {t('setupWizard.nextBtn') || 'Next →'}
                </button>
              </div>
            </>
          ) : wizard.currentStep >= 1 && wizard.currentStep <= 3 ? (
            <>
              <button
                type="button"
                className="setup-wizard-btn setup-wizard-btn-subtle"
                onClick={() => ctrl()?.skip?.()}
                title={t('setupWizard.skipTooltip') || 'Skip setup and use default settings'}
              >
                {t('setupWizard.skipBtn') || 'Skip Setup'}
              </button>
              <div className="setup-wizard-footer-right">
                <button
                  type="button"
                  className="setup-wizard-btn"
                  onClick={() => ctrl()?.prev?.()}
                  title={t('setupWizard.backTooltip') || 'Return to the previous step'}
                >
                  {t('setupWizard.backBtn') || '← Back'}
                </button>
                <button
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-primary"
                  onClick={() => ctrl()?.next?.()}
                  title={t('setupWizard.nextTooltip') || 'Proceed to the next setup step'}
                >
                  {t('setupWizard.nextBtn') || 'Next →'}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="setup-wizard-btn"
                onClick={() => ctrl()?.prev?.()}
                title={t('setupWizard.backTooltip') || 'Return to the previous step'}
              >
                {t('setupWizard.backBtn') || '← Back'}
              </button>
              <div className="setup-wizard-footer-right">
                <button
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-secondary"
                  onClick={() => ctrl()?.finish?.(true)}
                  title={t('setupWizard.startTourTooltip') || 'Start interactive tour'}
                >
                  {t('setupWizard.startTourBtn') || 'Take Interactive Tour'}
                </button>
                <button
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-primary"
                  onClick={() => ctrl()?.finish?.(false)}
                  title={t('setupWizard.enterWorkspaceTooltip') || 'Finish setup and enter workspace'}
                >
                  {t('setupWizard.enterWorkspaceBtn') || 'Enter Workspace'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
