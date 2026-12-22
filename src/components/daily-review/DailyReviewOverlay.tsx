import React, { useCallback, useRef } from 'react';
import { useActiveTab } from '../../store/navigationStore';
import { registerNoteEditorHostContainer } from '../../store/noteEditorHostStore';
import { DailyReviewFooter } from '../DailyReviewFooter';
import { DailyReviewGuidedTourModal } from './DailyReviewGuidedTourModal';
import { DailyReviewStep3NotesList } from './DailyReviewStep3NotesList';
import { DailyReviewStep5Suggestions } from './DailyReviewStep5Suggestions';
import { useI18n } from '../../bridge/useI18n';
import {
  patchDrViewStore,
  registerDrElement,
  useDrReviewContext,
  useDrStep1StashItems,
  useDrStep3IntegratedActions,
  useDrStep3IntegratedQuestions,
  useDrStep5MeetingSummaries,
  useDrStep5WorkstreamUpdates,
  useDrViewState,
  type DailyReviewIntegratedTab,
  type DailyReviewStep5Tab,
  type DailyReviewStepDomId,
} from '../../store/dailyReviewStore';
import { FormatToolbar } from '../ui/FormatToolbar';
import {
  CalendarIcon,
  CloseIcon,
  DocIcon,
  GitBranchIcon,
  HelpCircleIcon,
  SparklesIcon,
  ZapIcon,
} from '../ui/Icons';

/** Controller methods only this overlay calls; the shared `Window` type does not list them. */
interface DailyReviewOverlayControllerApi {
  setReviewDate?: (value: string, options?: { rerender?: boolean }) => unknown;
  startStep3Resize?: (event: MouseEvent) => void;
  focusLockedNoteWindow?: () => void;
  showActiveNoteProposal?: () => void;
  setAISummaryTitle?: (title: string) => void;
}

function controller():
  | (NonNullable<Window['DailyReviewController']> & DailyReviewOverlayControllerApi)
  | undefined {
  return window.DailyReviewController as
    | (NonNullable<Window['DailyReviewController']> & DailyReviewOverlayControllerApi)
    | undefined;
}

function tabClass(base: string, active: boolean): string {
  return active ? `${base} active` : base;
}

type TranslateFn = ReturnType<typeof useI18n>['t'];

/** Shown in an embedded editor while its note is open in a separate window. */
function NoteOpenInWindowBanner({ t }: { t: TranslateFn }): React.ReactElement {
  return (
    <div
      id="dr-note-open-window-banner"
      className="dr-note-open-window-banner"
      style={{ order: -1 }}
    >
      <div className="dr-note-open-banner-icon" aria-hidden="true">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <div className="dr-note-open-banner-body">
        <div className="dr-note-open-banner-title">
          {t('dailyreview.noteOpenInWindowBannerTitle', 'Note ouverte dans une fenêtre dédiée')}
        </div>
        <div className="dr-note-open-banner-msg">
          {t(
            'dailyreview.noteOpenInWindowBannerMsg',
            "Cette note est actuellement ouverte dans une autre fenêtre. L'édition est verrouillée ici pour éviter les conflits.",
          )}
        </div>
      </div>
      <button
        type="button"
        className="btn btn-secondary dr-note-open-focus-btn"
        id="dr-note-focus-window-btn"
        title={t(
          'dailyreview.noteOpenInWindowFocusBtnTooltip',
          'Mettre au premier plan la fenêtre où cette note est ouverte',
        )}
        onClick={(event) => {
          event.preventDefault();
          controller()?.focusLockedNoteWindow?.();
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
        <span>{t('dailyreview.noteOpenInWindowFocusBtn', 'Basculer vers la fenêtre')}</span>
      </button>
    </div>
  );
}

function formatReviewDate(reviewDateValue: string): string {
  const [year, month, day] = reviewDateValue.split('-').map(Number);
  if (!year || !month || !day) return '';
  return new Intl.DateTimeFormat(window.getAppLocale?.() || undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(year, month - 1, day));
}

/**
 * React Daily Review Wizard Overlay portaled into `#daily-review-overlay`.
 * Preserves all step containers, resize handle, childless editor/list hosts,
 * and shared formatting toolbar for `DailyReviewController`.
 */
export function DailyReviewOverlay(): React.ReactElement {
  const { t } = useI18n();
  const { aiEnabled, reviewDateValue } = useDrReviewContext();
  const reviewDateDisplay = formatReviewDate(reviewDateValue);
  const step1StashItems = useDrStep1StashItems();
  const step3Questions = useDrStep3IntegratedQuestions();
  const step3Actions = useDrStep3IntegratedActions();
  const step5MeetingSummaries = useDrStep5MeetingSummaries();
  const step5WorkstreamUpdates = useDrStep5WorkstreamUpdates();
  const view = useDrViewState();
  const stepClass = (id: DailyReviewStepDomId): string =>
    tabClass('dr-step-container', view.activeStepId === id);
  const stepDisplay = (id: DailyReviewStepDomId): 'flex' | 'none' =>
    view.activeStepId === id ? 'flex' : 'none';
  const isStep5Tab = (tab: DailyReviewStep5Tab): boolean => view.step5Tab === tab;
  const isIntegratedTab = (tab: DailyReviewIntegratedTab): boolean => view.integratedTab === tab;
  const isScratchpad = view.integratedTab === 'scratchpad';
  const metrics = view.integratedTabMetrics;

  const activeTab = useActiveTab();
  const integratedPreviewPaneRef = useRef<HTMLDivElement | null>(null);
  const registerOverlayRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('overlay', el),
    [],
  );
  const registerPlannerQaContentRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('plannerQaContent', el),
    [],
  );
  const registerStep3SplitRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('step3SplitContainer', el),
    [],
  );
  const registerStep3NotesPaneRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('step3NotesPane', el),
    [],
  );
  const registerIntegratedTagsRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('integratedTagsContainer', el),
    [],
  );
  const registerIntegratedPreviewPaneRef = useCallback((el: HTMLDivElement | null) => {
    integratedPreviewPaneRef.current = el;
    registerDrElement('integratedPreviewPane', el);
  }, []);
  const registerIntegratedProposalHtmlRef = useCallback(
    (el: HTMLDivElement | null) => registerDrElement('integratedProposalHtml', el),
    [],
  );
  const registerStep3Container = useCallback(
    (el: HTMLDivElement | null) => registerNoteEditorHostContainer('daily-review-step3', el),
    [],
  );
  const registerStep5Container = useCallback(
    (el: HTMLDivElement | null) => registerNoteEditorHostContainer('daily-review-step5', el),
    [],
  );

  return (
    <>
      <div
        ref={registerOverlayRef}
        id="daily-review-overlay"
        className="daily-review-overlay"
        style={{ display: activeTab === 'daily-review' ? 'flex' : 'none' }}
      >
      <div className="dr-shell" id="dr-shell" data-react-daily-review="true">
        <div className="dr-header">
          <div className="dr-title-wrap">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 700,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <CalendarIcon size={18} />
                <span id="dr-step-title">
                  {view.stepTitle || t('topbar.dailyReview', 'Daily Review')}
                </span>
              </span>
              <div
                className="dr-step-date"
                id="dr-date-title"
                title={
                  reviewDateDisplay
                    ? t('dailyreview.dateTitle', undefined, { date: reviewDateDisplay })
                    : undefined
                }
              >
                {reviewDateDisplay}
              </div>
            </div>
            <div className="dr-header-desc" id="dr-header-desc">
              {view.headerDesc}
            </div>
          </div>

          <div className="dr-header-actions">
            <button
              type="button"
              className="btn"
              id="btn-dr-guide"
              onClick={() => window.DailyReviewController?.startGuidedTour?.()}
              title={t(
                'tutorial.dailyReviewGuide.guideBtnTooltip',
                'Launch interactive Daily Review guide',
              )}
              data-i18n-title="tutorial.dailyReviewGuide.guideBtnTooltip"
            >
              <HelpCircleIcon size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span id="btn-dr-guide-text" data-i18n="tutorial.dailyReviewGuide.guideBtn">
                {t('tutorial.dailyReviewGuide.guideBtn', 'Guide')}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              id="btn-dr-quit"
              onClick={() => window.confirmQuitDailyReview?.()}
              title={t('dailyreview.quitTooltip', 'Exit Daily Review without closing the day')}
              data-i18n-title="dailyreview.quitTooltip"
            >
              {t('dailyreview.quitBtn', 'Quit')}
            </button>
          </div>
        </div>

        <div className="dr-body">
          {/* Step 0: Date Selection */}
          <div
            id="dr-step-date-select"
            className={stepClass('dr-step-date-select')}
            style={{ display: stepDisplay('dr-step-date-select') }}
          >
            <div
              className="dr-step-panel"
              style={{ justifyContent: 'center', alignItems: 'center', padding: '2rem', flex: 1 }}
            >
              <div
                className="dr-start-card"
                style={{ alignItems: 'center', textAlign: 'center', maxWidth: '480px', margin: '0 auto' }}
              >
                <h2 id="dr-start-title" style={{ marginBottom: '0.5rem' }}>
                  {t('dailyreview.startTitle', 'Ready for your Daily Review?')}
                </h2>
                <p
                  id="dr-start-desc"
                  style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.5rem' }}
                >
                  {t(
                    'dailyreview.startDesc',
                    "Review today's meetings, validate generated actions, and prepare calmly for tomorrow.",
                  )}
                </p>
                <div
                  className="dr-date-picker-row"
                  style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}
                >
                  <label
                    htmlFor="dr-target-date"
                    id="dr-start-date-label"
                    style={{ fontWeight: 500, fontSize: '0.9rem' }}
                  >
                    {t('dailyreview.startDateLabel', 'Day to review:')}
                  </label>
                  <input
                    id="dr-target-date"
                    name="dr-target-date"
                    type="date"
                    className="dr-review-date-input"
                    style={{ padding: '6px 12px', fontSize: '0.95rem', fontFamily: 'inherit' }}
                    title={t('dailyreview.reviewDateTitle', 'Choose the date to review')}
                    aria-label={t('dailyreview.reviewDateAria', 'Review date')}
                    value={reviewDateValue}
                    onChange={(e) => {
                      if (e.target.value) {
                        controller()?.setReviewDate?.(e.target.value, { rerender: false });
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  id="btn-dr-start"
                  onClick={() => window.startDailyReviewForSelectedDate?.()}
                  style={{ padding: '10px 24px', fontSize: '1.05rem', fontWeight: 600 }}
                  title={t(
                    'dailyreview.startBtnTooltip',
                    'Start the Daily Review for the selected date',
                  )}
                >
                  {t('dailyreview.startBtn', 'Start Review')}
                </button>
              </div>
            </div>
          </div>

          {/* Step 2: Inbox / Stash Routing */}
          <div
            className={stepClass('dr-step-1')}
            id="dr-step-1"
            style={{ display: stepDisplay('dr-step-1') }}
          >
            <div
              className="dr-step-panel"
              style={{
                flex: 1,
                padding: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
                overflow: 'hidden',
                minHeight: 0,
              }}
            >
              <h3 id="dr-step1-title" style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text)' }}>
                {t('dailyreview.step1Title', 'Inbox Triage (Stash)')}
              </h3>
              <p
                id="dr-step1-desc"
                style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}
              >
                {t(
                  'dailyreview.step1Desc',
                  'Review quick stash notes and turn them into tasks, meeting notes, calendar blocks, or discard them.',
                )}
              </p>
              <div
                id="stash-routing-grid"
                className="stash-routing-grid"
                style={{ flex: 1, overflowY: 'auto' }}
              >
                {step1StashItems?.map((item) => (
                  <div key={item.id} className="stash-routing-card">
                    <div className="stash-routing-text">{item.text}</div>
                    <div className="stash-routing-actions">
                      <button
                        type="button"
                        onClick={() =>
                          window.DailyReviewController?.routeStashToTodo?.(item.id, item.text)
                        }
                        title={t('dailyreview.toTodoTooltip', 'Convert this stash item into a task')}
                      >
                        {t('dailyreview.toTodoBtn', 'Todo')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          window.DailyReviewController?.routeStashToNote?.(item.id, item.text)
                        }
                        title={t('dailyreview.toNoteTooltip', 'Convert this stash item into a note')}
                      >
                        {t('dailyreview.toNoteBtn', 'Note')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          window.DailyReviewController?.routeStashToBloc?.(item.id, item.text)
                        }
                        title={t(
                          'dailyreview.toBlocTooltip',
                          'Schedule this stash item as a planner block',
                        )}
                      >
                        {t('dailyreview.toBlocBtn', 'Block')}
                      </button>
                      <button
                        type="button"
                        className="discard"
                        onClick={() => void window.DailyReviewController?.discardStashItem?.(item.id)}
                        title={t('dailyreview.discardTooltip', 'Delete this stash item')}
                      >
                        {t('dailyreview.discardBtn', 'Discard')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 3: Planner QA & Day Summary */}
          <div
            className={stepClass('dr-step-2')}
            id="dr-step-2"
            style={{ display: stepDisplay('dr-step-2') }}
          >
            <div
              className="dr-step-panel"
              style={{
                flex: 1,
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.8rem',
                overflow: 'hidden',
                minHeight: 0,
              }}
            >
              <h3 id="dr-step2-title" style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text)' }}>
                {t('dailyreview.step2Title', 'Planner Review & Schedule Quality')}
              </h3>
              <p
                id="dr-step2-desc"
                style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}
              >
                {t(
                  'dailyreview.step2Desc',
                  "Adjust today's schedule to match reality, validate completed meetings, and plan next steps.",
                )}
              </p>
              <div
                ref={registerPlannerQaContentRef}
                id="dr-planner-qa-content"
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  minHeight: 0,
                }}
              />
            </div>
          </div>

          {/* Step 4: Notes & Decisions Review */}
          <div
            className={stepClass('dr-step-3')}
            id="dr-step-3"
            style={{ display: stepDisplay('dr-step-3') }}
          >
            <div
              className="dr-step-panel"
              style={{
                flex: 1,
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.8rem',
                overflow: 'hidden',
                minHeight: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h3
                    id="dr-step3-title"
                    style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text)' }}
                    data-i18n="dailyreview.step3Title"
                  >
                    {t('dailyreview.step3Title', 'Notes & Decisions Review')}
                  </h3>
                  <p
                    id="dr-step3-desc"
                    style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}
                    data-i18n="dailyreview.step3Desc"
                  >
                    {t(
                      'dailyreview.step3Desc',
                      "Review today's notes, link planner blocks as needed, and extract decisions.",
                    )}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className={
                      view.batchRunning ? 'btn btn-primary dr-batch-btn loading' : 'btn btn-primary dr-batch-btn'
                    }
                    id="btn-dr-batch-perfect"
                    disabled={view.batchRunning}
                    onClick={() => window.DailyReviewController?.startBatchPerfectNotes?.()}
                    data-i18n-title="dailyreview.batchConvertTooltip"
                    title={t(
                      'dailyreview.batchConvertTooltip',
                      "Convert all today's notes to Perfect Notes in background",
                    )}
                  >
                    <span className="ui-icon-wrap">
                      <SparklesIcon size={14} />
                    </span>
                    <span data-i18n="dailyreview.batchConvertBtn">
                      {t('dailyreview.batchConvertBtn', 'Convert All to Perfect Notes')}
                    </span>
                  </button>
                </div>
              </div>

              <div
                ref={registerStep3SplitRef}
                className={
                  view.step3NotePaneVisible
                    ? 'dr-split-container'
                    : 'dr-split-container left-collapsed'
                }
                id="dr-step3-split-container"
                style={{ flex: 1, minHeight: 0 }}
              >
                <button
                  type="button"
                  className="dr-step3-toggle-btn"
                  id="btn-dr-step3-note-toggle"
                  onClick={() => window.DailyReviewController?.toggleStep3EditorPane?.()}
                  title={
                    view.step3NotePaneVisible
                      ? t('dailyreview.step3EditorCollapseTitle', 'Toggle notes navigation pane')
                      : t('dailyreview.step3EditorExpandTitle')
                  }
                >
                  {view.step3NotePaneVisible ? '-' : '+'}
                </button>
                <div
                  ref={registerStep3NotesPaneRef}
                  className={view.step3NotePaneVisible ? 'dr-split-left' : 'dr-split-left collapsed'}
                  id="dr-step3-notes-pane"
                  style={{
                    display: view.step3NotePaneVisible ? 'flex' : 'none',
                    flexDirection: 'column',
                    flex:
                      view.step3NotePaneWidth !== null
                        ? `0 0 ${view.step3NotePaneWidth}px`
                        : '0 0 320px',
                    width:
                      view.step3NotePaneWidth !== null ? `${view.step3NotePaneWidth}px` : undefined,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    id="dr-batch-progress-container"
                    className="dr-batch-progress-box"
                    style={{
                      display: view.batchProgressVisible ? 'block' : 'none',
                      padding: '8px 12px',
                      margin: '0.6rem 0.6rem 0 0.6rem',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '6px',
                        fontSize: '0.82rem',
                      }}
                    >
                      <span
                        id="dr-batch-progress-status"
                        style={{ fontWeight: 600, color: 'var(--text)' }}
                      >
                        {view.batchProgressStatus ||
                          t('dailyreview.batchProgress', 'Batch perfecting notes...')}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        id="btn-dr-cancel-batch"
                        style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                        onClick={() => window.DailyReviewController?.cancelBatchPerfectNotes?.()}
                        data-i18n-title="dailyreview.cancelBatchTooltip"
                        title={t('dailyreview.cancelBatchTooltip', 'Cancel batch conversion')}
                      >
                        <span data-i18n="dailyreview.cancelBatch">
                          {t('dailyreview.cancelBatch', 'Cancel')}
                        </span>
                      </button>
                    </div>
                    <div
                      style={{
                        width: '100%',
                        height: '6px',
                        background: 'var(--card-border)',
                        borderRadius: '3px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        id="dr-batch-progress-bar"
                        style={{
                          width: `${view.batchProgressPercent}%`,
                          height: '100%',
                          background: 'var(--accent)',
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>
                  </div>
                  <div
                    id="dr-notes-to-review-list"
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                      padding: '0.8rem',
                    }}
                  >
                    <DailyReviewStep3NotesList />
                  </div>
                </div>

                <div
                  className={
                    view.step3ResizeDragging
                      ? 'dr-step3-resize-handle dragging'
                      : 'dr-step3-resize-handle'
                  }
                  id="dr-step3-resize-handle"
                  style={{ display: view.step3NotePaneVisible ? 'block' : 'none' }}
                  onMouseDown={(event) => controller()?.startStep3Resize?.(event.nativeEvent)}
                />

                <div
                  className="dr-split-right"
                  id="dr-step3-note-pane"
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    ref={registerStep3Container}
                    id="dr-note-review-editor-container"
                    className={
                      view.noteLock?.host === 'step3'
                        ? 'dr-note-review-editor-container dr-note-locked-external'
                        : 'dr-note-review-editor-container'
                    }
                    style={{
                      display: view.integratedProposalVisible ? 'none' : 'flex',
                      flexDirection: 'column',
                      gap: 0,
                      flex: 1,
                      minHeight: 0,
                    }}
                  >
                    {view.noteLock?.host === 'step3' && <NoteOpenInWindowBanner t={t} />}
                    {view.proposalReadyBannerVisible && (
                      <div
                        id="dr-switch-to-proposal-banner"
                        style={{
                          order: -1,
                          background: 'rgba(99,102,241,0.12)',
                          borderBottom: '1px solid rgba(99,102,241,0.3)',
                          padding: '8px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                        }}
                      >
                        <span style={{ color: 'var(--accent)' }}>
                          {`✨ ${t('dailyreview.statusReady', 'Perfect Note proposal ready')}`}
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                          onClick={() => controller()?.showActiveNoteProposal?.()}
                          data-i18n-title="dailyreview.viewProposalTooltip"
                          title={t(
                            'dailyreview.viewProposalTooltip',
                            'Switch to Perfect Note proposal',
                          )}
                        >
                          {t('dailyreview.viewProposalBtn', 'View Perfect Note Proposal')}
                        </button>
                      </div>
                    )}
                    {view.step3EmptyMessageVisible && (
                      <div
                        style={{
                          display: 'flex',
                          flex: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--text-muted)',
                          fontSize: '1.1rem',
                          padding: '24px',
                          textAlign: 'center',
                        }}
                      >
                        {t('dailyreview.noNotesToReview')}
                      </div>
                    )}
                  </div>

                  {/* Integrated Perfect Note Proposal Review Container */}
                  <div
                    id="dr-integrated-proposal-container"
                    className="dr-integrated-proposal-container"
                    style={{
                      display: view.integratedProposalVisible ? 'flex' : 'none',
                      flex: 1,
                      flexDirection: 'column',
                      gap: '0.5rem',
                      height: '100%',
                      minHeight: 0,
                      overflow: 'hidden',
                      padding: '0.25rem 0',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexShrink: 0,
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div
                        className="refactor-tab-bar"
                        style={{
                          display: 'flex',
                          gap: '6px',
                          background: 'color-mix(in srgb, var(--card-bg-alt) 80%, var(--card-bg))',
                          padding: '4px',
                          borderRadius: '10px',
                          border: '1px solid var(--card-border)',
                        }}
                      >
                        <button
                          type="button"
                          className={tabClass('refactor-tab-btn', isIntegratedTab('A'))}
                          id="dr-tab-proposal-a"
                          onClick={() => window.DailyReviewController?.switchIntegratedTab?.('A')}
                          data-i18n-title="refactor.proposalATooltip"
                          title={t('refactor.proposalATooltip', 'Proposal A (Executive)')}
                        >
                          {t('refactor.proposalA', 'Proposal A')}
                        </button>
                        <button
                          type="button"
                          className={tabClass('refactor-tab-btn', isIntegratedTab('B'))}
                          id="dr-tab-proposal-b"
                          onClick={() => window.DailyReviewController?.switchIntegratedTab?.('B')}
                          data-i18n-title="refactor.proposalBTooltip"
                          title={t('refactor.proposalBTooltip', 'Proposal B (Comprehensive)')}
                        >
                          {t('refactor.proposalB', 'Proposal B')}
                        </button>
                        <button
                          type="button"
                          className={tabClass('refactor-tab-btn', isIntegratedTab('C'))}
                          id="dr-tab-proposal-c"
                          style={{ display: view.proposalCVisible ? 'inline-flex' : 'none' }}
                          onClick={() => window.DailyReviewController?.switchIntegratedTab?.('C')}
                          data-i18n-title="refactor.proposalCTooltip"
                          title={t('refactor.proposalCTooltip', 'Option C (Custom)')}
                        >
                          {t('refactor.proposalC', 'Option C')}
                        </button>
                        <button
                          type="button"
                          className={tabClass('refactor-tab-btn', isIntegratedTab('original'))}
                          id="dr-tab-original"
                          onClick={() =>
                            window.DailyReviewController?.switchIntegratedTab?.('original')
                          }
                          data-i18n-title="refactor.tabOriginalTooltip"
                          title={t('refactor.tabOriginalTooltip', 'Original Note')}
                        >
                          {t('refactor.tabOriginal', 'Original')}
                        </button>
                        <button
                          type="button"
                          className={tabClass('refactor-tab-btn', isScratchpad)}
                          id="dr-tab-scratchpad"
                          onClick={() =>
                            window.DailyReviewController?.switchIntegratedTab?.('scratchpad')
                          }
                          data-i18n-title="refactor.scratchpadTooltip"
                          title={t('refactor.scratchpadTooltip', 'Agent Scratchpad')}
                        >
                          {t('refactor.scratchpadTab', 'Agent Scratchpad')}
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          id="btn-dr-switch-raw-editor"
                          onClick={() => window.DailyReviewController?.switchToRawEditor?.()}
                          data-i18n-title="dailyreview.switchToRawEditorTooltip"
                          title={t(
                            'dailyreview.switchToRawEditorTooltip',
                            'Switch back to raw note editor',
                          )}
                        >
                          <span data-i18n="dailyreview.switchToRawEditor">
                            {t('dailyreview.switchToRawEditor', 'Raw Editor')}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      id="dr-integrated-tab-desc"
                      style={{
                        fontSize: '0.82rem',
                        color: 'var(--text-muted)',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: 'var(--card-bg-alt)',
                        flexShrink: 0,
                      }}
                    >
                      {view.integratedTabDesc}
                      {metrics && (
                        <>
                          {' '}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              marginLeft: '8px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              opacity: 0.85,
                            }}
                          >
                            <span>
                              {`📊 ${t('refactor.metricWords', '{count} words ({change}%)', { count: metrics.words, change: `${metrics.diffPercent > 0 ? '+' : ''}${metrics.diffPercent}` })}`}
                            </span>
                            {' • '}
                            <span>{`⏱ ${t('refactor.metricReadTime', '~{minutes} min read', { minutes: metrics.readMin })}`}</span>
                          </span>
                        </>
                      )}
                    </div>

                    <div
                      ref={registerIntegratedTagsRef}
                      id="dr-integrated-tags-container"
                      style={{
                        display: view.integratedTagsBannerVisible ? 'block' : 'none',
                        flexShrink: 0,
                        background: 'rgba(99,102,241,0.08)',
                        border: '1px solid rgba(99,102,241,0.3)',
                        borderRadius: '8px',
                        padding: '8px 12px',
                      }}
                    />

                    <div
                      id="dr-integrated-questions-container"
                      style={{
                        display: step3Questions && step3Questions.length > 0 ? 'block' : 'none',
                        flexShrink: 0,
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        borderRadius: '8px',
                        padding: '8px 12px',
                      }}
                    >
                      {step3Questions && step3Questions.length > 0 && (
                        <>
                          <div
                            style={{
                              fontWeight: 700,
                              color: '#b45309',
                              fontSize: '0.85rem',
                              marginBottom: '4px',
                            }}
                          >
                            {`⚠️ ${t('refactor.clarificationTitle', 'Points of Clarification')}:`}
                          </div>
                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: '18px',
                              fontSize: '0.82rem',
                              color: 'var(--text)',
                            }}
                          >
                            {step3Questions.map((q, idx) => (
                              <li key={`${q.question}-${idx}`}>
                                <strong>{q.question}</strong>
                                {q.context && (
                                  <em style={{ color: 'var(--text-muted)' }}>{` ("${q.context}")`}</em>
                                )}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>

                    <div
                      className="edit-toolbar dr-integrated-toolbar"
                      id="dr-integrated-toolbar"
                      style={{
                        margin: 0,
                        padding: '2px 6px',
                        borderRadius: '8px',
                        background: 'var(--card-bg-alt)',
                        border: '1px solid var(--card-border)',
                        display: isScratchpad ? 'none' : 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        flexWrap: 'nowrap',
                        overflowX: 'auto',
                        overflowY: 'hidden',
                        scrollbarWidth: 'none',
                        flexShrink: 0,
                        minHeight: '30px',
                      }}
                    >
                      <FormatToolbar
                        id="dr-integrated-format-toolbar"
                        editorRef={integratedPreviewPaneRef}
                        onFormat={(cmd) => window.DailyReviewController?.formatProposal?.(cmd)}
                      />
                    </div>

                    <div
                      style={{
                        flex: 1,
                        minHeight: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        ref={registerIntegratedPreviewPaneRef}
                        id="dr-integrated-preview-pane"
                        className="refactor-preview-scroll"
                        contentEditable
                        suppressContentEditableWarning
                        style={{
                          display: isScratchpad ? 'none' : 'block',
                          flex: 1,
                          overflowY: 'auto',
                          padding: '1.2rem',
                          background: 'var(--card-bg)',
                          border: '1px solid var(--card-border)',
                          borderRadius: '8px',
                          lineHeight: 1.6,
                          color: 'var(--text)',
                        }}
                        data-i18n-title="refactor.previewPaneTooltip"
                        title={t(
                          'refactor.previewPaneTooltip',
                          'You can edit this proposal directly before applying',
                        )}
                      >
                        <div
                          ref={registerIntegratedProposalHtmlRef}
                          id="dr-integrated-proposal-html"
                        />
                        <div
                          id="dr-integrated-actions-container"
                          contentEditable={false}
                          suppressContentEditableWarning
                          style={{
                            display:
                              step3Actions &&
                              (step3Actions.decisions.length > 0 || step3Actions.todos.length > 0)
                                ? 'block'
                                : 'none',
                            marginTop: '16px',
                            borderTop: '1px solid var(--card-border)',
                            paddingTop: '12px',
                          }}
                        >
                          {step3Actions &&
                            (step3Actions.decisions.length > 0 ||
                              step3Actions.todos.length > 0) && (
                              <div
                                className="refactor-actions-review-panel"
                                style={{
                                  background: 'var(--card-bg-alt)',
                                  border: '1px solid var(--card-border)',
                                  borderRadius: '10px',
                                  padding: '12px 14px',
                                }}
                              >
                                <div
                                  style={{
                                    fontWeight: 700,
                                    fontSize: '0.88rem',
                                    color: 'var(--accent)',
                                    marginBottom: '10px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                  }}
                                >
                                  <span>
                                    {`⚡ ${t('refactor.proposedActionsHeader', 'Proposed Actions & Decisions')}`}
                                  </span>
                                </div>

                                {step3Actions.decisions.length > 0 && (
                                  <div style={{ marginBottom: '10px' }}>
                                    <div
                                      style={{
                                        fontWeight: 700,
                                        fontSize: '0.8rem',
                                        color: 'var(--text)',
                                        marginBottom: '6px',
                                      }}
                                    >
                                      {`🎯 ${t('refactor.proposedDecisions', 'Decisions')} (${step3Actions.decisions.length})`}
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '6px',
                                      }}
                                    >
                                      {step3Actions.decisions.map((dec, idx) => (
                                        <div
                                          key={`${step3Actions.tabKey}-dec-${idx}`}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            background: 'var(--card-bg)',
                                            border: '1px solid var(--card-border)',
                                            borderRadius: '6px',
                                            padding: '6px 10px',
                                          }}
                                        >
                                          <input
                                            type="checkbox"
                                            className="dr-int-check-dec"
                                            data-idx={idx}
                                            defaultChecked
                                            id={`dr-int-dec-${step3Actions.tabKey}-${idx}`}
                                            name={`dr-int-dec-${step3Actions.tabKey}-${idx}`}
                                            title={t(
                                              'refactor.includeActionTooltip',
                                              'Include this item when applying the proposal',
                                            )}
                                            style={{ cursor: 'pointer' }}
                                          />
                                          <span
                                            className="note-decision-badge"
                                            style={{ fontSize: '0.68rem' }}
                                          >
                                            🎯 Decision
                                          </span>
                                          <input
                                            type="text"
                                            id={`dr-int-dec-input-${step3Actions.tabKey}-${idx}`}
                                            name={`dr-int-dec-input-${step3Actions.tabKey}-${idx}`}
                                            className="dr-int-dec-input field-input"
                                            data-idx={idx}
                                            defaultValue={dec.text}
                                            style={{
                                              flex: 1,
                                              fontSize: '0.82rem',
                                              padding: '2px 6px',
                                              border: '1px solid var(--card-border)',
                                              borderRadius: '4px',
                                              background: 'var(--card-bg-alt)',
                                              color: 'var(--text)',
                                            }}
                                            title={dec.text || 'Decision'}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {step3Actions.todos.length > 0 && (
                                  <div style={{ marginBottom: '10px' }}>
                                    <div
                                      style={{
                                        fontWeight: 700,
                                        fontSize: '0.8rem',
                                        color: 'var(--text)',
                                        marginBottom: '6px',
                                      }}
                                    >
                                      {`📋 ${t('refactor.proposedTodos', 'Todos & Tasks')} (${step3Actions.todos.length})`}
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '6px',
                                      }}
                                    >
                                      {step3Actions.todos.map((todo, idx) => (
                                        <div
                                          key={`${step3Actions.tabKey}-todo-${idx}`}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            background: 'var(--card-bg)',
                                            border: '1px solid var(--card-border)',
                                            borderRadius: '6px',
                                            padding: '6px 10px',
                                          }}
                                        >
                                          <input
                                            type="checkbox"
                                            className="dr-int-check-todo"
                                            data-idx={idx}
                                            defaultChecked
                                            id={`dr-int-todo-${step3Actions.tabKey}-${idx}`}
                                            name={`dr-int-todo-${step3Actions.tabKey}-${idx}`}
                                            title={t(
                                              'refactor.includeActionTooltip',
                                              'Include this item when applying the proposal',
                                            )}
                                            style={{ cursor: 'pointer' }}
                                          />
                                          <input
                                            type="text"
                                            id={`dr-int-todo-title-${step3Actions.tabKey}-${idx}`}
                                            name={`dr-int-todo-title-${step3Actions.tabKey}-${idx}`}
                                            className="dr-int-todo-title field-input"
                                            data-idx={idx}
                                            defaultValue={todo.title}
                                            style={{
                                              flex: 1,
                                              fontSize: '0.82rem',
                                              padding: '2px 6px',
                                              border: '1px solid var(--card-border)',
                                              borderRadius: '4px',
                                              background: 'var(--card-bg-alt)',
                                              color: 'var(--text)',
                                            }}
                                            title={todo.title || 'Task'}
                                          />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                        </div>
                      </div>
                      <div
                        id="dr-integrated-scratchpad-pane"
                        className="refactor-preview-scroll"
                        style={{
                          display: isScratchpad ? 'block' : 'none',
                          flex: 1,
                          overflowY: 'auto',
                          padding: '1.2rem',
                          background: 'var(--card-bg-alt)',
                          border: '1px solid var(--card-border)',
                          borderRadius: '8px',
                          lineHeight: 1.5,
                          color: 'var(--text)',
                          fontSize: '0.88rem',
                        }}
                      >
                        <div
                          id="dr-integrated-scratchpad-content"
                          dangerouslySetInnerHTML={{ __html: view.integratedScratchpadHtml }}
                        />
                      </div>
                    </div>

                    <div
                      id="dr-integrated-footer-actions"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexShrink: 0,
                        paddingTop: '6px',
                        borderTop: '1px solid var(--card-border)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          id="btn-dr-integrated-decline"
                          onClick={() =>
                            window.DailyReviewController?.toggleIntegratedFeedbackDrawer?.()
                          }
                          data-i18n-title="refactor.declineBothTooltip"
                          title={t('refactor.declineBothTooltip', 'Request custom Option C')}
                        >
                          <span data-i18n="refactor.declineBoth">
                            {t('refactor.declineBoth', 'Request Option C')}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          id="btn-dr-integrated-copy"
                          onClick={() => window.DailyReviewController?.copyIntegratedProposal?.()}
                          data-i18n-title="refactor.copyProposalTooltip"
                          title={t('refactor.copyProposalTooltip', 'Copy proposal to clipboard')}
                        >
                          <span data-i18n="refactor.copyProposal">
                            {t('refactor.copyProposal', 'Copy')}
                          </span>
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          id="btn-dr-integrated-keep-orig"
                          onClick={() => window.DailyReviewController?.keepOriginalNote?.()}
                          data-i18n-title="dailyreview.keepOriginalTooltip"
                          title={t(
                            'dailyreview.keepOriginalTooltip',
                            'Keep original note without changes',
                          )}
                        >
                          <span data-i18n="dailyreview.keepOriginal">
                            {t('dailyreview.keepOriginal', 'Keep Original')}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          id="btn-dr-integrated-apply"
                          style={isScratchpad ? { display: 'none' } : undefined}
                          onClick={() => window.DailyReviewController?.applyIntegratedProposal?.()}
                          data-i18n-title="dailyreview.applyAndNextTooltip"
                          title={t(
                            'dailyreview.applyAndNextTooltip',
                            'Apply this proposal and proceed to next note',
                          )}
                        >
                          <span data-i18n="dailyreview.applyAndNext">
                            {t('dailyreview.applyAndNext', 'Apply & Next')}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      id="dr-integrated-feedback-drawer"
                      style={{
                        display: view.feedbackDrawerOpen ? 'flex' : 'none',
                        marginTop: '6px',
                        padding: '10px 12px',
                        border: '1px solid var(--card-border)',
                        background: 'var(--card-bg-alt)',
                        borderRadius: '8px',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <span
                          style={{ fontSize: '0.83rem', fontWeight: 600, color: 'var(--text)' }}
                          data-i18n="refactor.feedbackTitle"
                        >
                          {t('refactor.feedbackTitle', 'Option C Instructions:')}
                        </span>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                          onClick={() =>
                            window.DailyReviewController?.toggleIntegratedFeedbackDrawer?.(false)
                          }
                          data-i18n-title="refactor.closeFeedbackTooltip"
                          title={t('refactor.closeFeedbackTooltip', 'Close feedback panel')}
                        >
                          <CloseIcon size={10} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          id="dr-integrated-feedback-input"
                          name="dr-integrated-feedback-input"
                          type="text"
                          className="field-input"
                          value={view.feedbackText}
                          onChange={(e) => patchDrViewStore({ feedbackText: e.target.value })}
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            fontSize: '0.84rem',
                            border: '1px solid var(--card-border)',
                            borderRadius: '6px',
                            background: 'var(--card-bg)',
                            color: 'var(--text)',
                          }}
                          placeholder={t(
                            'refactor.feedbackPlaceholder',
                            'e.g., Make it more concise, emphasize deadlines...',
                          )}
                          title={t(
                            'refactor.feedbackPlaceholder',
                            'Type custom instructions for Option C',
                          )}
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          id="btn-dr-integrated-gen-c"
                          disabled={view.generatingOptionC}
                          onClick={() =>
                            window.DailyReviewController?.generateIntegratedOptionC?.()
                          }
                          data-i18n-title="refactor.generateOptionCTooltip"
                          title={t('refactor.generateOptionCTooltip', 'Generate custom Option C')}
                        >
                          {view.generatingOptionC ? (
                            t('refactor.generatingOptionC', 'Generating Option C...')
                          ) : (
                            <span data-i18n="refactor.generateOptionC">
                              {t('refactor.generateOptionC', 'Generate Option C')}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 5: AI Daily Synthesis & Routing */}
          <div
            className={stepClass('dr-step-ai')}
            id="dr-step-ai"
            style={{ display: stepDisplay('dr-step-ai') }}
          >
            <div
              className="dr-step-panel"
              id="dr-ai-left-panel"
              style={{
                flex: aiEnabled ? '1.8' : '1 1 100%',
                padding: '1.2rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.8rem',
                overflow: 'hidden',
                minHeight: 0,
              }}
            >
              <div
                id="dr-ai-summary-header"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexShrink: 0,
                }}
              >
                <div>
                  <h3
                    id="dr-step5-title"
                    style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text)' }}
                  >
                    {aiEnabled
                      ? t('dailyreview.stepAITitle', 'Daily AI Synthesis')
                      : t('dailyreview.stepManualSummaryTitle')}
                  </h3>
                  <p
                    id="dr-step5-desc"
                    style={{ margin: '2px 0 0 0', color: 'var(--text-muted)', fontSize: '0.82rem' }}
                  >
                    {aiEnabled
                      ? t(
                          'dailyreview.stepAIDesc',
                          "AI aggregated notes from all of today's meetings into a structured daily note.",
                        )
                      : t('dailyreview.stepManualSummaryDesc')}
                  </p>
                </div>
              </div>

              <div
                id="dr-ai-loading"
                style={{
                  display: view.aiLoadingVisible ? 'flex' : 'none',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '2.5rem 1.5rem',
                  flex: 1,
                }}
              >
                <div
                  className="spinner"
                  style={{ width: '32px', height: '32px', borderWidth: '3px', marginBottom: '1rem' }}
                />
                <span
                  id="dr-ai-loading-title"
                  style={{
                    fontSize: '1.05rem',
                    fontWeight: 600,
                    color: 'var(--text)',
                    marginBottom: '0.5rem',
                    textAlign: 'center',
                  }}
                >
                  {view.aiLoadingTitle || t('dailyreview.aiLoadingText', 'Generating synthesis...')}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '380px',
                    height: '8px',
                    background: 'var(--card-border)',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    marginBottom: '0.6rem',
                  }}
                >
                  <div
                    id="dr-ai-loading-progress-bar"
                    style={{
                      width: `${view.aiLoadingPercent}%`,
                      height: '100%',
                      background: 'var(--accent)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)',
                    minHeight: '1.2rem',
                    textAlign: 'center',
                  }}
                  id="dr-ai-loading-details"
                >
                  {view.aiLoadingDetails}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-dr-ai-cancel"
                  onClick={() => window.DailyReviewController?.cancelAISummaryGeneration?.()}
                  style={{ marginTop: '0.5rem', padding: '6px 16px', fontSize: '0.85rem' }}
                  title={t('dailyreview.cancelAISummaryTooltip', 'Cancel daily summary generation')}
                  data-i18n-title="dailyreview.cancelAISummaryTooltip"
                >
                  <span data-i18n="dailyreview.cancelAISummaryBtn">
                    {t('dailyreview.cancelAISummaryBtn', 'Cancel')}
                  </span>
                </button>
              </div>

              <div
                id="dr-ai-editor"
                style={{
                  display: view.aiEditorVisible ? 'flex' : 'none',
                  flexDirection: 'column',
                  opacity: view.aiEditorDimmed ? 0.3 : 1,
                  gap: '0.4rem',
                  flex: 1,
                  minHeight: 0,
                }}
              >
                <input
                  id="dr-ai-summary-title"
                  name="dr-ai-summary-title"
                  type="text"
                  style={{ display: 'none' }}
                  value={view.aiSummaryTitle}
                  onChange={(e) => controller()?.setAISummaryTitle?.(e.target.value)}
                  placeholder={t('dailyreview.noteTitlePlaceholder')}
                  aria-label={t('dailyreview.noteTitleLabel', 'Daily summary note title')}
                />
                <div
                  id="dr-ai-summary-content"
                  style={{ display: 'none' }}
                  data-placeholder={t('dailyreview.markdownContentPlaceholder')}
                  dangerouslySetInnerHTML={{ __html: view.aiSummaryHtml }}
                />

                <div
                  id="dr-workstream-sync-banner"
                  className={
                    view.wsSyncComplete ? 'dr-ws-sync-banner dr-ws-sync-complete' : 'dr-ws-sync-banner'
                  }
                  style={{ display: view.wsSyncVisible ? 'flex' : 'none' }}
                  role="status"
                  aria-live="polite"
                >
                  <div className="dr-ws-sync-header">
                    <div className="dr-ws-sync-info">
                      <span
                        className="dr-ws-sync-spinner"
                        id="dr-ws-sync-spinner"
                        style={view.wsSyncComplete ? { display: 'none' } : undefined}
                      />
                      <span id="dr-ws-sync-status-text" className="dr-ws-sync-text">
                        {view.wsSyncText ||
                          t('dailyreview.workstreamAgentSyncing', 'Updating workstream folders...')}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary dr-ws-sync-action-btn"
                      id="dr-ws-sync-view-btn"
                      onClick={() => window.switchStep5Tab?.('workstreams')}
                      title={t(
                        'dailyreview.workstreamUpdatesTabTooltip',
                        'View workstream updates extracted from notes',
                      )}
                      data-i18n-title="dailyreview.workstreamUpdatesTabTooltip"
                    >
                      <span data-i18n="dailyreview.workstreamSyncViewDetails">
                        {t('dailyreview.workstreamSyncViewDetails', 'View details')}
                      </span>
                    </button>
                  </div>
                  <div className="dr-ws-sync-track">
                    <div
                      id="dr-ws-sync-progress-bar"
                      className="dr-ws-sync-progress"
                      style={{ width: `${view.wsSyncPercent}%` }}
                    />
                  </div>
                </div>

                {/* Three-Tab Header Navigation */}
                <div
                  className="dr-step5-tab-bar"
                  style={{
                    display: 'flex',
                    gap: '6px',
                    background: 'color-mix(in srgb, var(--card-bg-alt) 80%, var(--card-bg))',
                    padding: '3px 6px',
                    borderRadius: '8px',
                    border: '1px solid var(--card-border)',
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    className={tabClass('dr-step5-tab-btn', isStep5Tab('note'))}
                    id="dr-tab-summary-note"
                    onClick={() => window.switchStep5Tab?.('note')}
                    title={t('dailyreview.summaryNoteTooltip', 'Edit daily summary note')}
                    data-i18n-title="dailyreview.summaryNoteTooltip"
                  >
                    <DocIcon size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    <span id="dr-tab-summary-note-label" data-i18n="dailyreview.summaryNoteTab">
                      {t('dailyreview.summaryNoteTab', 'Daily Summary')}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={tabClass('dr-step5-tab-btn', isStep5Tab('list'))}
                    id="dr-tab-summaries-list"
                    onClick={() => window.switchStep5Tab?.('list')}
                    title={t('dailyreview.summariesListTooltip', 'View list of note summaries')}
                    data-i18n-title="dailyreview.summariesListTooltip"
                  >
                    <DocIcon size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    <span id="dr-tab-summaries-list-label" data-i18n="dailyreview.summariesListTab">
                      {t('dailyreview.summariesListTab', 'Note Summaries')}
                    </span>{' '}
                    (<span id="dr-step5-notes-count">{step5MeetingSummaries?.length ?? 0}</span>)
                  </button>
                  <button
                    type="button"
                    className={tabClass('dr-step5-tab-btn', isStep5Tab('workstreams'))}
                    id="dr-tab-workstream-updates"
                    style={aiEnabled ? undefined : { display: 'none' }}
                    onClick={() => window.switchStep5Tab?.('workstreams')}
                    title={t(
                      'dailyreview.workstreamUpdatesTabTooltip',
                      'Workstream updates extracted from notes',
                    )}
                    data-i18n-title="dailyreview.workstreamUpdatesTabTooltip"
                  >
                    <GitBranchIcon
                      size={14}
                      style={{ verticalAlign: 'middle', marginRight: '4px' }}
                    />
                    <span
                      id="dr-tab-workstream-updates-label"
                      data-i18n="dailyreview.workstreamUpdatesTab"
                    >
                      {t('dailyreview.workstreamUpdatesTab', 'Workstreams')}
                    </span>{' '}
                    (<span id="dr-step5-ws-count">{step5WorkstreamUpdates?.length ?? 0}</span>)
                  </button>
                </div>

                <div
                  className="dr-step5-tab-content active"
                  id="dr-step5-tab-note"
                  style={{
                    display: isStep5Tab('note') ? 'flex' : 'none',
                    flexDirection: 'column',
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                  }}
                >
                  <div
                    ref={registerStep5Container}
                    id="dr-step5-editor-container"
                    className={
                      view.noteLock?.host === 'step5'
                        ? 'dr-note-review-editor-container dr-note-locked-external'
                        : 'dr-note-review-editor-container'
                    }
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 0,
                      flex: 1,
                      minHeight: 0,
                      width: '100%',
                    }}
                  >
                    {view.noteLock?.host === 'step5' && <NoteOpenInWindowBanner t={t} />}
                  </div>
                </div>

                <div
                  className="dr-step5-tab-content"
                  id="dr-step5-tab-list"
                  style={{
                    display: isStep5Tab('list') ? 'flex' : 'none',
                    flexDirection: 'column',
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                  }}
                >
                  <div
                    id="dr-ai-meeting-summaries-label"
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      display: 'block',
                      marginBottom: '0.5rem',
                    }}
                    data-i18n="dailyreview.meetingSummariesLabel"
                  >
                    {t('dailyreview.meetingSummariesLabel', "Today's activities and meetings:")}
                  </div>
                  <div
                    id="dr-ai-meeting-summaries-list"
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.8rem',
                      paddingRight: '4px',
                      minHeight: 0,
                    }}
                  >
                    {step5MeetingSummaries === null ? null : step5MeetingSummaries.length === 0 ? (
                      <div
                        style={{
                          padding: '16px',
                          textAlign: 'center',
                          color: 'var(--text-muted)',
                          fontStyle: 'italic',
                        }}
                      >
                        {t(
                          'dailyreview.noNotesReviewedToday',
                          'No notes created or reviewed today.',
                        )}
                      </div>
                    ) : (
                      step5MeetingSummaries.map((item) => (
                        <div key={item.path} className="dr-meeting-summary-card">
                          <div className="dr-card-header">
                            <a
                              className="dr-card-title"
                              href="#"
                              title={t('editor.openNoteTooltip', 'Open this note in reader mode')}
                              onClick={(e) => {
                                e.preventDefault();
                                void window.DailyReviewController?.openStandaloneNoteReader?.(
                                  item.path,
                                );
                              }}
                            >
                              {item.title}
                            </a>
                            {item.group && (
                              <span className="dr-card-group-tag">{item.group}</span>
                            )}
                          </div>
                          {item.summaryHtml ? (
                            <div
                              className="dr-card-body"
                              dangerouslySetInnerHTML={{ __html: item.summaryHtml }}
                            />
                          ) : (
                            <div className="dr-card-body">
                              <p>
                                <em>
                                  {t('dailyreview.noSummaryAvailable', 'No summary available.')}
                                </em>
                              </p>
                            </div>
                          )}
                          <div
                            className="dr-card-footer"
                            style={{ display: 'flex', gap: '0.5rem' }}
                          >
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm dr-open-note-btn"
                              title={t(
                                'dailyreview.readNoteBtnTooltip',
                                'Open this note in reader mode in a separate window',
                              )}
                              onClick={() =>
                                void window.DailyReviewController?.openStandaloneNoteReader?.(
                                  item.path,
                                )
                              }
                            >
                              {`📖 ${t('dailyreview.readNoteBtn', 'Read note')}`}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm dr-insert-note-btn"
                              title={t(
                                'dailyreview.insertIntoSummaryTooltip',
                                'Insert this note title and summary into your daily note',
                              )}
                              onClick={() =>
                                void window.DailyReviewController?.insertNoteIntoSummary?.(
                                  item.path,
                                )
                              }
                            >
                              {`+ 📝 ${t('dailyreview.insertIntoSummaryBtn', 'Insert into summary')}`}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div
                  className="dr-step5-tab-content"
                  id="dr-step5-tab-workstreams"
                  style={{
                    display: isStep5Tab('workstreams') ? 'flex' : 'none',
                    flexDirection: 'column',
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                  }}
                >
                  <div
                    id="dr-ai-workstream-updates-label"
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      display: 'block',
                      marginBottom: '0.5rem',
                    }}
                    data-i18n="dailyreview.workstreamUpdatesDesc"
                  >
                    {t(
                      'dailyreview.workstreamUpdatesDesc',
                      "Workstream updates extracted by AI from today's notes:",
                    )}
                  </div>
                  <div
                    id="dr-ai-workstream-updates-list"
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.8rem',
                      paddingRight: '4px',
                      minHeight: 0,
                    }}
                  >
                    {step5WorkstreamUpdates === null ? null : step5WorkstreamUpdates.length ===
                      0 ? (
                      <div
                        style={{
                          fontSize: '0.82rem',
                          color: 'var(--text-muted)',
                          textAlign: 'center',
                          padding: '1.5rem',
                        }}
                      >
                        {t(
                          'dailyreview.noWorkstreamUpdates',
                          "No workstream updates extracted from today's notes.",
                        )}
                      </div>
                    ) : (
                      step5WorkstreamUpdates.map((item, idx) => (
                        <div
                          key={`${item.workstream}-${idx}`}
                          className="retro-item-card"
                          style={{
                            padding: '0.9rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                            border: '1px solid var(--card-border)',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--card-bg-alt)',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px',
                            }}
                          >
                            <div
                              style={{
                                fontSize: '0.9rem',
                                fontWeight: 700,
                                color: 'var(--text)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <span>{`⚖️ ${item.workstream}`}</span>
                            </div>
                            {item.isUntaggedSource && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                                  color: 'var(--accent)',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                                title={t(
                                  'dailyreview.workstreamExtractedFromUntagged',
                                  'Extracted from non-workstream tagged note',
                                )}
                              >
                                <GitBranchIcon size={12} />
                                <span>
                                  {t(
                                    'dailyreview.workstreamExtractedFromUntagged',
                                    'Extracted from non-workstream tagged note',
                                  )}
                                </span>
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: '0.83rem',
                              color: 'var(--text-secondary)',
                              lineHeight: 1.4,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {item.updates}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginTop: '0.3rem',
                            }}
                          >
                            {item.status === 'syncing' ? (
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  color: 'var(--text-muted)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <span
                                  className="spinner"
                                  style={{ width: '12px', height: '12px', borderWidth: '2px' }}
                                />{' '}
                                {t(
                                  'dailyreview.workstreamAgentSyncing',
                                  'Updating Workstream Agent in background...',
                                )}
                              </span>
                            ) : item.status === 'synced' ? (
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  color: 'var(--color-low, #10b981)',
                                  fontWeight: 600,
                                }}
                              >
                                {`✓ ${t('dailyreview.workstreamAgentSynced', 'Synced with Workstream Agent')}`}
                              </span>
                            ) : item.status === 'cancelled' ? (
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {`🚫 ${t('dailyreview.workstreamAgentCancelled', 'Sync cancelled')}`}
                              </span>
                            ) : (
                              <span
                                style={{ fontSize: '0.75rem', color: 'var(--color-high, #ef4444)' }}
                              >
                                ⚠️ Sync error
                              </span>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() =>
                                window.DailyReviewController?.openWorkstreamDossier?.(
                                  item.workstream,
                                )
                              }
                              style={{ padding: '3px 8px', fontSize: '0.73rem' }}
                              title={t(
                                'dailyreview.openCreatedWorkstreamTooltip',
                                'Click to open this workstream dossier',
                              )}
                            >
                              {t('dailyreview.openWorkstreamDossier', 'Open Workstream')}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right panel: AI Suggested Actions */}
            <div
              className="dr-step-panel"
              id="dr-ai-suggestions-panel"
              style={{
                display: view.suggestionsPanelVisible ? 'flex' : 'none',
                flexDirection: 'column',
                gap: '0.6rem',
                flex: 1.1,
                overflow: 'hidden',
                minHeight: 0,
                borderLeft: '1px solid var(--card-border)',
                paddingLeft: '1rem',
                paddingRight: '0.2rem',
              }}
            >
              <h4
                style={{
                  margin: 0,
                  fontSize: '0.95rem',
                  fontWeight: 600,
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                  flexShrink: 0,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ZapIcon size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span id="dr-ai-suggestions-title">
                    {t('dailyreview.aiSuggestionsTitle', 'AI Suggested Actions')}
                  </span>
                </span>
                <label
                  className="dr-toggle-ws-label"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.75rem',
                    fontWeight: 'normal',
                    cursor: 'pointer',
                    color: 'var(--text-muted)',
                  }}
                  title={t(
                    'dailyreview.toggleSuggestWorkstreamsTooltip',
                    'Toggle AI suggestions for new workstreams',
                  )}
                  data-i18n-title="dailyreview.toggleSuggestWorkstreamsTooltip"
                >
                  <input
                    id="dr-toggle-suggest-ws"
                    name="dr-toggle-suggest-ws"
                    type="checkbox"
                    checked={view.suggestWorkstreamsChecked}
                    onChange={(e) =>
                      window.DailyReviewController?.toggleSuggestWorkstreams?.(e.target.checked)
                    }
                    style={{ cursor: 'pointer' }}
                    title={t(
                      'dailyreview.toggleSuggestWorkstreamsTooltip',
                      'Toggle AI suggestions for new workstreams',
                    )}
                    data-i18n-title="dailyreview.toggleSuggestWorkstreamsTooltip"
                  />
                  <span data-i18n="dailyreview.suggestWorkstreamsLabel">
                    {t('dailyreview.suggestWorkstreamsLabel', 'Workstreams')}
                  </span>
                </label>
              </h4>
              <p
                id="dr-ai-suggestions-desc"
                style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, flexShrink: 0 }}
              >
                {t(
                  'dailyreview.aiSuggestionsDesc',
                  "AI extracted these actions from today's notes. Add them to your board or schedule a work block.",
                )}
              </p>
              <div
                id="dr-ai-suggestions-list"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                  flex: 1,
                  overflowY: 'auto',
                  paddingRight: '0.2rem',
                  minHeight: 0,
                  marginTop: '0.2rem',
                }}
              >
                <DailyReviewStep5Suggestions />
              </div>
            </div>
          </div>
        </div>

        <div className="dr-footer" id="dr-footer-bar">
          <DailyReviewFooter inline />
        </div>
      </div>
      </div>
      <DailyReviewGuidedTourModal />
    </>
  );
}
