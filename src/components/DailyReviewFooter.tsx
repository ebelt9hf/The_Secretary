import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import {
  closeDrGuidedTourStore,
  getDrRegenContextValue,
  getDrViewState,
  getDrRegenSuggestWorkstreamsValue,
  openDrGuidedTourStore,
  patchDrViewStore,
  setDrButtonsDisabledStore,
  setDrNextModeStore,
  setDrRegenContextStore,
  setDrRegenPopoverOpenStore,
  setDrRegenSuggestWorkstreamsStore,
  setDrRegenVisibilityStore,
  setDrStepStore,
  syncDrStep1StashItemsStore,
  syncDrReviewContextStore,
  syncDrStep3IntegratedActionsStore,
  syncDrStep3IntegratedQuestionsStore,
  syncDrStep3NotesListStore,
  syncDrStep5MeetingSummariesStore,
  syncDrStep5SuggestionsStore,
  syncDrStep5WorkstreamUpdatesStore,
  useDailyReviewFooterState,
  type DailyReviewViewBridgeApi,
} from '../store/dailyReviewStore';
import type { DailyReviewBridgeApi } from '../types/secretary';

const SPINNER_STYLE: React.CSSProperties = {
  width: '13px',
  height: '13px',
  display: 'inline-block',
  verticalAlign: 'middle',
  marginRight: '6px',
  border: '2px solid currentColor',
  borderTopColor: 'transparent',
  borderRadius: '50%',
  animation: 'spin 0.8s linear infinite',
};

/**
 * React Daily Review wizard footer & step tracker rendered inside #dr-footer-bar.
 */
export function DailyReviewFooter({
  inline: _inline,
}: {
  inline?: boolean;
} = {}): React.ReactElement {
  const footer = useDailyReviewFooterState();
  const { t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const wasPopoverOpenRef = useRef(false);

  useLayoutEffect(() => {
    const bridge: DailyReviewBridgeApi & DailyReviewViewBridgeApi = {
      setStep: setDrStepStore,
      setButtonsDisabled: setDrButtonsDisabledStore,
      setNextMode: setDrNextModeStore,
      setRegenVisibility: setDrRegenVisibilityStore,
      setRegenPopoverOpen: setDrRegenPopoverOpenStore,
      setRegenSuggestWorkstreams: setDrRegenSuggestWorkstreamsStore,
      getRegenContext: getDrRegenContextValue,
      getRegenSuggestWorkstreams: getDrRegenSuggestWorkstreamsValue,
      openGuidedTour: openDrGuidedTourStore,
      closeGuidedTour: closeDrGuidedTourStore,
      syncStep5WorkstreamUpdates: syncDrStep5WorkstreamUpdatesStore,
      syncStep5MeetingSummaries: syncDrStep5MeetingSummariesStore,
      syncStep1StashItems: syncDrStep1StashItemsStore,
      syncStep5Suggestions: syncDrStep5SuggestionsStore,
      syncStep3NotesList: syncDrStep3NotesListStore,
      syncStep3IntegratedQuestions: syncDrStep3IntegratedQuestionsStore,
      syncStep3IntegratedActions: syncDrStep3IntegratedActionsStore,
      syncReviewContext: syncDrReviewContextStore,
      // Rendered at once: the controller measures and fills these elements right after a patch
      patchView: (patch) => flushSync(() => patchDrViewStore(patch)),
      getView: getDrViewState,
    };
    window.__secretaryDailyReviewBridge = bridge;

    return () => {
      delete window.__secretaryDailyReviewBridge;
    };
  }, []);

  useEffect(() => {
    if (footer.regenPopoverOpen && !wasPopoverOpenRef.current) {
      textareaRef.current?.focus();
    }
    wasPopoverOpenRef.current = footer.regenPopoverOpen;
  }, [footer.regenPopoverOpen]);

  const isStep1 = footer.stepNum === 1;

  const renderNextContent = () => {
    switch (footer.nextMode) {
      case 'syncing':
        return (
          <>
            <span className="spinner" style={SPINNER_STYLE} aria-hidden="true" />
            <span>{t('dailyreview.workstreamSyncingBtn', 'Updating folders...')}</span>
          </>
        );
      case 'waiting':
        return (
          <>
            <span className="spinner" style={SPINNER_STYLE} aria-hidden="true" />
            <span>{t('dailyreview.workstreamWaitingBtn', 'Finalizing workstreams...')}</span>
          </>
        );
      case 'closing':
        return (
          <>
            <span className="spinner" style={SPINNER_STYLE} aria-hidden="true" />
            <span>{t('dailyreview.closingDay', 'Closing day...')}</span>
          </>
        );
      case 'commit':
        return `✓ ${t('dailyreview.commitBtn', 'Close Day')}`;
      case 'confirmNext':
        return t('dailyreview.confirmNextBtn', 'Confirm & Next');
      case 'next':
      default:
        return t('dailyreview.nextBtn', 'Next');
    }
  };

  const getNextTooltip = (): string => {
    switch (footer.nextMode) {
      case 'syncing':
        return t(
          'dailyreview.workstreamSyncingTooltip',
          'Topic folders are updating in the background. Click to finalize and close the day.',
        );
      case 'waiting':
      case 'closing':
      case 'commit':
        return t('dailyreview.commitBtnTooltip', 'Save daily summary and close day');
      default:
        return t('dailyreview.nextBtnTooltip', 'Proceed to the next daily review step');
    }
  };

  return (
    <>
        <div className="dr-footer-left">
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-dr-prev"
            onClick={() => window.navigateDailyReviewStep?.(-1)}
            disabled={isStep1 || footer.prevDisabled}
            style={{ display: isStep1 ? 'none' : undefined }}
            title={t('dailyreview.prevBtnTooltip', 'Return to the previous daily review step')}
          >
            {t('dailyreview.prevBtn', 'Previous')}
          </button>
        </div>

        <div className="dr-footer-center" data-react-dr-footer="true">
          <span id="dr-step-indicator-text" className="dr-step-indicator-text">
            {t('dailyreview.stepIndicator', 'Step {current} of {total}', {
              current: footer.stepNum,
              total: 5,
            })}
          </span>
          <div className="dr-steps-tracker">
            {[1, 2, 3, 4, 5].map((step) => {
              const dotClass = `dr-step-dot${footer.stepNum === step ? ' active' : ''}${
                step < footer.stepNum ? ' completed' : ''
              }`;
              return (
                <React.Fragment key={step}>
                  {step > 1 && (
                    <div
                      className="dr-step-separator"
                      id={step === 5 ? 'dr-separator-5' : undefined}
                    />
                  )}
                  <div className={dotClass} id={`dr-dot-${step}`}>
                    {step}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div className="dr-footer-right">
          <div
            id="dr-ai-regenerate-wrap"
            style={{
              position: 'relative',
              display: footer.regenWrapVisible && footer.stepNum === 5 ? 'block' : 'none',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              id="btn-dr-ai-regenerate"
              onClick={() => window.DailyReviewController?.handleRegenerateClick?.()}
              style={{ display: footer.regenBtnVisible ? undefined : 'none' }}
              title={t(
                'dailyreview.regenerateBtnTooltip',
                'Regenerate the daily summary with optional instructions',
              )}
            >
              {t('dailyreview.regenerateBtn', 'Regenerate')}
            </button>
            <div
              id="dr-ai-regenerate-popover"
              style={{
                display: footer.regenPopoverOpen ? 'flex' : 'none',
                position: 'absolute',
                bottom: '115%',
                right: 0,
                width: '280px',
                background: 'var(--card-bg-alt)',
                border: '1px solid var(--card-border)',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                padding: '10px',
                zIndex: 100,
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <label
                id="dr-ai-regenerate-label"
                htmlFor="dr-ai-regenerate-context"
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: '2px',
                  display: 'block',
                  textAlign: 'left',
                }}
              >
                {t('dailyreview.regeneratePopoverLabel', 'Add instructions:')}
              </label>
              <textarea
                ref={textareaRef}
                id="dr-ai-regenerate-context"
                name="dr-ai-regenerate-context"
                value={footer.regenContext}
                onChange={(e) => setDrRegenContextStore(e.target.value)}
                style={{
                  width: '100%',
                  height: '60px',
                  fontSize: '0.8rem',
                  padding: '6px',
                  resize: 'none',
                  border: '1px solid var(--card-border)',
                  borderRadius: '4px',
                  outline: 'none',
                  background: 'var(--card-bg)',
                  color: 'var(--text)',
                }}
                placeholder={t(
                  'dailyreview.regeneratePopoverPlaceholder',
                  'e.g. More formal, focus on budget...',
                )}
                title={t('dailyreview.regeneratePopoverLabel', 'Add instructions:')}
              />
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.75rem',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
                title={t(
                  'dailyreview.toggleSuggestWorkstreamsTooltip',
                  'Toggle AI suggestions for new workstreams',
                )}
              >
                <input
                  type="checkbox"
                  id="dr-ai-regen-suggest-workstreams"
                  name="dr-ai-regen-suggest-workstreams"
                  checked={footer.regenSuggestWorkstreams}
                  onChange={(e) => {
                    setDrRegenSuggestWorkstreamsStore(e.target.checked);
                    window.DailyReviewController?.toggleSuggestWorkstreams?.(e.target.checked);
                  }}
                  style={{ cursor: 'pointer' }}
                  title={t(
                    'dailyreview.toggleSuggestWorkstreamsTooltip',
                    'Toggle AI suggestions for new workstreams',
                  )}
                />
                <span>{t('dailyreview.suggestWorkstreamsToggle', 'Suggest new workstreams')}</span>
              </label>
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                  onClick={() => window.DailyReviewController?.hideRegeneratePopover?.()}
                  title={t('common.cancelTooltip', 'Cancel without saving changes')}
                >
                  {t('common.cancel', 'Cancel')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                  onClick={() => void window.DailyReviewController?.submitRegenerateWithContext?.()}
                  title={t(
                    'dailyreview.regenerateBtnTooltip',
                    'Regenerate the daily summary with optional instructions',
                  )}
                >
                  {t('dailyreview.regenerateBtn', 'Regenerate')}
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            id="btn-dr-next"
            onClick={() => window.navigateDailyReviewStep?.(1)}
            disabled={footer.nextDisabled}
            style={{ display: isStep1 ? 'none' : undefined }}
            title={getNextTooltip()}
          >
            {renderNextContent()}
          </button>
        </div>
    </>
  );
}
