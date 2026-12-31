import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import type { SetupWizardViewState } from '../types/secretary';
import { useEscapeToClose } from '../hooks/useEscapeToClose';
import { useFocusTrap } from '../hooks/useFocusTrap';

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
  const panelRef = useRef<HTMLDivElement | null>(null);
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

  useEscapeToClose(() => window.SetupWizardController?.skip?.(), Boolean(wizard?.isOpen));
  useFocusTrap(panelRef, Boolean(wizard?.isOpen));

  if (!wizard?.isOpen) return null;

  const ctrl = () => window.SetupWizardController;
  const s = wizard.state;

  const workHoursWarning =
    s.workEndTime <= s.workStartTime ? (
      <p className="setup-wizard-hours-warning" role="alert" style={{ margin: '0 0 0.75rem 0', fontSize: 'var(--font-size-small)', color: 'var(--color-warning-text)' }}>
        {t('setupWizard.workHoursWarning')}
      </p>
    ) : null;

  const stepTitles = [
    { num: 1, label: t('setupWizard.step1Title') || 'Profile & Theme' },
    { num: 2, label: t('setupWizard.step2Title') || 'Schedule' },
  ];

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
                data-autofocus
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

          {workHoursWarning}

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

          <p className="setup-wizard-later-note">{t('setupWizard.connectLaterNote')}</p>
        </div>
    );
  };

  return createPortal(
    <div id="setup-wizard-overlay" className="setup-wizard-overlay active">
      <div
        ref={panelRef}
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
                  key="next"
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
                key="prev"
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
                  className="setup-wizard-btn"
                  onClick={() => ctrl()?.finish?.()}
                  title={t('setupWizard.enterWorkspaceTooltip') || 'Finish setup and enter workspace'}
                >
                  {t('setupWizard.enterWorkspaceBtn') || 'Enter Workspace'}
                </button>
                <button
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-secondary"
                  onClick={() => ctrl()?.finish?.('tour')}
                  title={t('setupWizard.startTourTooltip') || 'Start interactive tour'}
                >
                  {t('setupWizard.startTourBtn') || 'Take Interactive Tour'}
                </button>
                <button
                  key="next"
                  type="button"
                  className="setup-wizard-btn setup-wizard-btn-primary"
                  onClick={() => ctrl()?.finish?.('note')}
                  title={t('setupWizard.writeNoteTooltip')}
                >
                  {t('setupWizard.writeNoteBtn')}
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
