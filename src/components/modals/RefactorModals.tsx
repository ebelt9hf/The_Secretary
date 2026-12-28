import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { registerContainerElement } from '../../store/noteEditorHostStore';
import {
  registerRefactorPreviewPaneElement,
  registerRefactorProposalHtmlElement,
  useRefactorClarificationQuestions,
  useRefactorScratchpad,
  useRefactorTagsBanner,
  useRefactorTopicMemoryNames,
  useRefactorTopicSplits,
} from '../../store/refactorModalStore';
import { refactorRepository } from '../../store/ui/refactorRepository';
import type { RefactorTabKey } from '../../types/secretary';
import { RefactorActionsReview } from './RefactorActionsReview';
import {
  BarChartIcon,
  BrainIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  DocIcon,
  ExternalLinkIcon,
  HelpCircleIcon,
  SparklesIcon,
  TagIcon,
} from '../ui/Icons';
import { FormatToolbar } from '../ui/FormatToolbar';
import { Modal } from '../ui/Modal';

const closeClarifications = (): void => window.RefactorModalController?.closeClarificationsModal?.();
const closeProposals = (): void => window.RefactorModalController?.closeProposalsModal?.();

const TAB_DESCRIPTIONS: Record<RefactorTabKey, [string, string]> = {
  A: [
    'refactor.proposalADesc',
    'Action-oriented structure with clear headings, bold takeaways, and bulleted decisions.',
  ],
  B: [
    'refactor.proposalBDesc',
    'Comprehensive discussion flow preserving all context, nuance, and thematic details.',
  ],
  C: [
    'refactor.proposalCDesc',
    'Custom synthesized version incorporating your specific feedback and instructions.',
  ],
  original: [
    'refactor.originalDesc',
    'Original raw note before AI refactoring. You can edit, copy, or restore.',
  ],
  scratchpad: [
    'refactor.scratchpadDesc',
    'Internal agent research log, retrieved topic context, and structuring rationale.',
  ],
};

const spinnerStyle: React.CSSProperties = {
  display: 'inline-block',
  width: '12px',
  height: '12px',
  border: '2px solid currentColor',
  borderRightColor: 'transparent',
  borderRadius: '50%',
  animation: 'spin 0.8s linear infinite',
  marginRight: '4px',
};

/**
 * React portals for AI Refactor Modals:
 * - #modal-refactor-clarifications
 * - #modal-refactor-proposals (preserving max-width: 94vw; max-height: 90vh responsive boundaries)
 *
 * `src/modules/llmRefactor.ts` drives them through `refactorRepository` and the bridge store. The
 * proposal itself (`#refactor-proposal-html`) stays a rich text area that the browser edits.
 */
export function RefactorModals(): React.ReactElement {
  const { t } = useI18n();
  const questions = useRefactorClarificationQuestions();
  const topicMemoryNames = useRefactorTopicMemoryNames();
  const topicSplits = useRefactorTopicSplits();
  const tagsBanner = useRefactorTagsBanner();
  const scratchpad = useRefactorScratchpad();
  const isClarificationsOpen = refactorRepository.useValue('isClarificationsOpen');
  const clarificationAnswers = refactorRepository.useValue('clarificationAnswers');
  const isProposalsOpen = refactorRepository.useValue('isProposalsOpen');
  const activeTab = refactorRepository.useValue('activeTab');
  const isPreviewVisible = refactorRepository.useValue('isPreviewVisible');
  const isOptionCAvailable = refactorRepository.useValue('isOptionCAvailable');
  const tabMetrics = refactorRepository.useValue('tabMetrics');
  const isTabEdited = refactorRepository.useValue('isTabEdited');
  const isFeedbackDrawerOpen = refactorRepository.useValue('isFeedbackDrawerOpen');
  const feedbackText = refactorRepository.useValue('feedbackText');
  const busyAction = refactorRepository.useValue('busyAction');
  const actionsReview = refactorRepository.useValue('actionsReview');
  const progress = refactorRepository.useValue('progress');
  const feedbackInputRef = useRef<HTMLInputElement>(null);
  const previewPaneRef = useRef<HTMLDivElement>(null);
  const proposalHtmlRef = useRef<HTMLDivElement>(null);
  const firstQuestionInputRef = useRef<HTMLInputElement | null>(null);

  useLayoutEffect(() => {
    registerRefactorPreviewPaneElement(previewPaneRef.current);
    registerRefactorProposalHtmlElement(proposalHtmlRef.current);
    return () => {
      registerRefactorPreviewPaneElement(null);
      registerRefactorProposalHtmlElement(null);
    };
  }, []);

  useEffect(() => {
    if (!isClarificationsOpen) return undefined;
    const timer = window.setTimeout(() => {
      firstQuestionInputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isClarificationsOpen, questions]);

  useEffect(() => {
    if (isFeedbackDrawerOpen) feedbackInputRef.current?.focus();
  }, [isFeedbackDrawerOpen]);

  useLayoutEffect(() => {
    registerContainerElement('refactor-proposal-preview-pane', previewPaneRef.current);
    return () => {
      registerContainerElement('refactor-proposal-preview-pane', null);
    };
  }, []);

  const noneLabel = t('refactor.noTagsAssigned', 'None');
  const currentTagsLabel = t('refactor.currentTags', 'Currently Assigned');
  const proposedTagsLabel = t('refactor.proposedTags', 'Proposed Changes');
  const groupLabel = t('refactor.groupLabel', 'Group');
  const topicLabel = t('refactor.topicLabel', 'Topic');
  const shownTab: RefactorTabKey = activeTab ?? 'A';
  const tabClass = (tab: RefactorTabKey): string =>
    shownTab === tab ? 'refactor-tab-btn active' : 'refactor-tab-btn';
  const isBusy = busyAction !== null;
  const isOptionCTab = activeTab === 'C';
  const isOriginalTab = activeTab === 'original';
  const isModalProgressVisible = Boolean(progress) && isProposalsOpen;

  return (
    <>
      {/* Clarification Questions Modal */}
      <Modal
        slotId="modal-refactor-clarifications"
        isOpen={isClarificationsOpen}
        onClose={closeClarifications}
        className="refactor-clarification-modal"
        overlayStyle={{ display: 'none', zIndex: '10005' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="refactor-clarification-title"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{
            width: 'min(680px, 96vw)',
            maxWidth: '96vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            padding: '1.5rem',
          }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h3
              id="refactor-clarification-title"
              style={{
                margin: 0,
                fontSize: 'var(--font-size-lg)',
                fontWeight: 700,
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <HelpCircleIcon size={18} />{' '}
              <span id="refactor-clarification-title-text" data-i18n="refactor.clarificationTitle">
                {t('refactor.clarificationTitle', 'Clarifications & Additional Details')}
              </span>
            </h3>
            <p
              id="refactor-clarification-desc"
              data-i18n="refactor.clarificationSubtitle"
              style={{ margin: '4px 0 0 0', fontSize: 'var(--font-size-ui)', color: 'var(--text-muted)' }}
            >
              {t(
                'refactor.clarificationSubtitle',
                'The assistant detected some points that need clarification to build the perfect note:',
              )}
            </p>
          </div>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 8px', fontSize: 'var(--font-size-ui)', lineHeight: 1 }}
            onClick={closeClarifications}
            data-i18n-title="common.closeTooltip"
            title={t('common.closeTooltip', 'Close dialog')}
          >
            <CloseIcon size={12} />
          </button>
        </div>

        <div
          id="refactor-questions-list"
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            maxHeight: '55vh',
            paddingRight: '4px',
          }}
        >
          {questions?.map((q, idx) => (
            <div key={q.id} className="refactor-question-card">
              <div className="refactor-question-title">
                <span style={{ color: 'var(--accent-text)', fontWeight: 700 }}>{`#${idx + 1}`}</span>
                <span>{q.question}</span>
              </div>
              {q.context && (
                <div className="refactor-question-context">{`"${q.context}"`}</div>
              )}
              <input
                ref={idx === 0 ? firstQuestionInputRef : undefined}
                type="text"
                id={`refactor-question-input-${q.id}`}
                name={`refactor-question-input-${q.id}`}
                className="refactor-question-input"
                data-question-id={q.id}
                value={clarificationAnswers[q.id] ?? ''}
                onChange={(ev) =>
                  refactorRepository.set('clarificationAnswers', {
                    ...refactorRepository.get('clarificationAnswers'),
                    [q.id]: ev.currentTarget.value,
                  })
                }
                placeholder={t(
                  'refactor.answerPlaceholder',
                  'Type clarification details or answer...',
                )}
                title={t(
                  'refactor.answerTooltip',
                  'Enter additional context or clarification for this point',
                )}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
                    ev.preventDefault();
                    void window.RefactorModalController?.submitClarifications?.();
                  }
                }}
              />
            </div>
          ))}
        </div>

        <div
          className="modal-actions"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '0.5rem',
            gap: '0.5rem',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-refactor-skip"
            onClick={() => window.RefactorModalController?.skipClarifications?.()}
            data-i18n="refactor.skipClarifications"
            data-i18n-title="refactor.skipClarificationsTooltip"
            title={t(
              'refactor.skipClarificationsTooltip',
              'Proceed directly to structured proposals without providing additional details',
            )}
          >
            {t('refactor.skipClarifications', 'Skip & Refactor directly')}
          </button>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn"
              onClick={() => window.RefactorModalController?.closeClarificationsModal?.()}
              data-i18n="common.cancel"
              data-i18n-title="refactor.cancelTooltip"
              title={t('refactor.cancelTooltip', 'Cancel and keep current note')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              id="btn-refactor-submit"
              onClick={() => window.RefactorModalController?.submitClarifications?.()}
              data-i18n="refactor.submitAnswers"
              data-i18n-title="refactor.submitAnswersTooltip"
              title={t(
                'refactor.submitAnswersTooltip',
                'Submit your answers to refine and generate structured proposals',
              )}
            >
              {t('refactor.submitAnswers', 'Submit Answers & Refactor')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Perfect Note Proposals Modal */}
      <Modal
        slotId="modal-refactor-proposals"
        isOpen={isProposalsOpen}
        onClose={closeProposals}
        className="refactor-proposals-modal"
        overlayStyle={{ display: 'none', zIndex: '10005' }}
        overlayRole="dialog"
        overlayAriaModal
        overlayAriaLabelledBy="refactor-proposals-title"
        dataAttrs={{ 'data-react-modal': 'true' }}
        style={{
            width: 'min(1080px, 94vw)',
            maxWidth: '94vw',
            height: 'min(880px, 90vh)',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            padding: '1.2rem 1.5rem',
            boxSizing: 'border-box',
          }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3
              id="refactor-proposals-title"
              style={{
                margin: 0,
                fontSize: 'var(--font-size-lg)',
                fontWeight: 700,
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <SparklesIcon size={20} />{' '}
              <span id="refactor-proposals-title-text" data-i18n="refactor.proposalsTitle">
                {t('refactor.proposalsTitle', 'Perfect Note Proposals')}
              </span>
            </h3>
            <span
              id="refactor-topic-memory-badge"
              className="badge"
              style={{
                display: topicMemoryNames ? 'inline-flex' : 'none',
                alignItems: 'center',
                gap: '4px',
                fontSize: 'var(--font-size-caption)',
                background: 'rgba(99,102,241,0.12)',
                color: '#6366f1',
                border: '1px solid rgba(99,102,241,0.3)',
                borderRadius: 'var(--radius-lg)',
                padding: '2px 8px',
              }}
              data-i18n-title="refactor.topicMemoryTooltip"
              title={t(
                'refactor.topicMemoryTooltip',
                'Loaded persistent topic memory from prior notes in this topic',
              )}
            >
              <BrainIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{' '}
              {topicMemoryNames || t('refactor.topicMemory', 'Topic memory')}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              className="refactor-shortcuts-hint"
              style={{
                fontSize: 'var(--font-size-caption)',
                color: 'var(--text-muted)',
                opacity: 0.8,
                userSelect: 'none',
              }}
            >
              {t('refactor.shortcutHints', '[1] [2] [3] [O] [S] Tabs • [Ctrl+Enter] Apply • [Esc] Close')}
            </span>
            <button
              type="button"
              className="btn"
              style={{
                padding: '4px 8px',
                fontSize: 'var(--font-size-ui)',
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              id="btn-refactor-popout"
              onClick={() => window.RefactorModalController?.popoutAuxiliaryWindow?.()}
              data-i18n-title="refactor.popoutTooltip"
              title={t('refactor.popoutTooltip', 'Open note in dedicated auxiliary window')}
            >
              <ExternalLinkIcon size={13} />
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 8px', fontSize: 'var(--font-size-ui)', lineHeight: 1 }}
              onClick={() => window.RefactorModalController?.closeProposalsModal?.()}
              data-i18n-title="refactor.closeProposalsTooltip"
              title={t('refactor.closeProposalsTooltip', 'Close proposals dialog')}
            >
              <CloseIcon size={12} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="refactor-tab-bar"
          style={{
            display: 'flex',
            gap: '6px',
            background: 'color-mix(in srgb, var(--card-bg-alt) 80%, var(--card-bg))',
            padding: '4px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--card-border)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className={tabClass('A')}
            id="tab-proposal-a"
            onClick={() => window.RefactorModalController?.switchTab?.('A')}
            data-i18n-title="refactor.proposalATooltip"
            title={t(
              'refactor.proposalATooltip',
              'View Executive / Action-Oriented proposal with clear headings and bulleted decisions',
            )}
          >
            <span className="ui-icon-wrap">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <path d="M8 17l4-10 4 10" />
                <line x1="9.5" y1="13" x2="14.5" y2="13" />
              </svg>
            </span>{' '}
            <span data-i18n="refactor.proposalA">
              {t('refactor.proposalA', 'Proposal A (Executive)')}
            </span>
          </button>
          <button
            type="button"
            className={tabClass('B')}
            id="tab-proposal-b"
            onClick={() => window.RefactorModalController?.switchTab?.('B')}
            data-i18n-title="refactor.proposalBTooltip"
            title={t(
              'refactor.proposalBTooltip',
              'View Comprehensive / Contextual proposal preserving all nuances and discussion detail',
            )}
          >
            <span className="ui-icon-wrap">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <path d="M8 7h4a2.5 2.5 0 0 1 0 5H8z" />
                <path d="M8 12h4.5a2.5 2.5 0 0 1 0 5H8z" />
              </svg>
            </span>{' '}
            <span data-i18n="refactor.proposalB">
              {t('refactor.proposalB', 'Proposal B (Comprehensive)')}
            </span>
          </button>
          <button
            type="button"
            className={tabClass('C')}
            id="tab-proposal-c"
            style={{ display: isOptionCAvailable ? 'inline-flex' : 'none' }}
            onClick={() => window.RefactorModalController?.switchTab?.('C')}
            data-i18n-title="refactor.proposalCTooltip"
            title={t(
              'refactor.proposalCTooltip',
              'View Custom synthesized version incorporating your specific feedback',
            )}
          >
            <span className="ui-icon-wrap">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <path d="M16 9.5a4 4 0 0 0-4-2.5 4 4 0 0 0-4 4v2a4 4 0 0 0 4 4 4 4 0 0 0 4-2.5" />
              </svg>
            </span>{' '}
            <span data-i18n="refactor.proposalC">
              {t('refactor.proposalC', 'Option C (Custom)')}
            </span>
          </button>
          <button
            type="button"
            className={tabClass('original')}
            id="tab-original"
            onClick={() => window.RefactorModalController?.switchTab?.('original')}
            data-i18n-title="refactor.tabOriginalTooltip"
            title={t(
              'refactor.tabOriginalTooltip',
              'View and edit original note before AI refactoring',
            )}
          >
            <span className="ui-icon-wrap">
              <DocIcon size={14} />
            </span>{' '}
            <span data-i18n="refactor.tabOriginal">
              {t('refactor.tabOriginal', 'Original Note')}
            </span>
          </button>
          <button
            type="button"
            className={tabClass('scratchpad')}
            id="tab-scratchpad"
            onClick={() => window.RefactorModalController?.switchTab?.('scratchpad')}
            data-i18n-title="refactor.scratchpadTooltip"
            title={t(
              'refactor.scratchpadTooltip',
              'View internal agent research log, retrieved topic context, and structuring rationale',
            )}
          >
            <span className="ui-icon-wrap">
              <BrainIcon size={14} />
            </span>{' '}
            <span data-i18n="refactor.scratchpadTab">
              {t('refactor.scratchpadTab', 'Agent Scratchpad')}
            </span>
          </button>
        </div>

        {/* Subtitle / Focus description banner */}
        <div
          id="refactor-tab-desc"
          style={{
            fontSize: 'var(--font-size-small)',
            color: 'var(--text-muted)',
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--card-bg-alt)',
            flexShrink: 0,
          }}
        >
          {t(...TAB_DESCRIPTIONS[shownTab])}
          {tabMetrics && shownTab !== 'scratchpad' && (
            <>
              {' '}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginLeft: '8px',
                  fontSize: 'var(--font-size-small)',
                  fontWeight: 600,
                  opacity: 0.85,
                }}
              >
                <span>
                  <BarChartIcon size={13} /> {`${t('refactor.metricWords', '{count} words ({change}%)', { count: tabMetrics.words, change: `${tabMetrics.diffPercent > 0 ? '+' : ''}${tabMetrics.diffPercent}` })}`}
                </span>
                {' • '}
                <span><ClockIcon size={13} /> {t('refactor.metricReadTime', '~{minutes} min read', { minutes: tabMetrics.readMinutes })}</span>
              </span>
            </>
          )}
        </div>

        {/* Progress Banner */}
        <div
          id="refactor-modal-progress-banner"
          style={{
            display: isModalProgressVisible ? 'flex' : 'none',
            alignItems: 'center',
            gap: '10px',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(99,102,241,0.1)',
            border: '1px solid rgba(99,102,241,0.3)',
            fontSize: 'var(--font-size-small)',
            fontWeight: 600,
            color: 'var(--text)',
            flexShrink: 0,
          }}
        >
          <span
            className="spinner"
            style={{
              display: 'inline-block',
              width: '14px',
              height: '14px',
              border: '2px solid var(--accent)',
              borderRightColor: 'transparent',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              flexShrink: 0,
            }}
          />
          <span
            id="refactor-modal-progress-text"
            style={{ flex: 1 }}
          >
            {progress?.status ?? ''}
          </span>
          <div
            style={{
              width: '120px',
              height: '6px',
              background: 'var(--card-border)',
              borderRadius: 'var(--radius-xs)',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <div
              id="refactor-modal-progress-bar"
              style={{
                width: `${progress?.pct ?? 0}%`,
                height: '100%',
                background: 'var(--accent)',
                transition: 'width 0.2s ease',
              }}
            />
          </div>
        </div>

        {/* Proposed Topic Split & Tags Banners */}
        <div
          id="refactor-topic-split-container"
          style={{
            display: topicSplits && topicSplits.length > 0 ? 'block' : 'none',
            flexShrink: 0,
          }}
        >
          {topicSplits?.map((split, idx) => (
            <div
              key={`${split.topicName}-${idx}`}
              style={{
                background: 'rgba(99,102,241,0.08)',
                border: '1px solid rgba(99,102,241,0.3)',
                borderRadius: 'var(--radius-md)',
                padding: '8px 12px',
                marginBottom: '8px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                fontSize: 'var(--font-size-small)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    fontWeight: 700,
                    color: 'var(--accent-text)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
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
                    aria-hidden="true"
                  >
                    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                    <path d="M9 18h6" />
                    <path d="M10 22h4" />
                  </svg>{' '}
                  {`${t('refactor.newTopicDetected', 'New Major Workstream Detected')}:`}
                </span>
                <span>{`"${split.topicName}" — ${split.reason || split.initialSummary || ''}`}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 'var(--font-size-caption)', padding: '3px 10px', whiteSpace: 'nowrap' }}
                onClick={() =>
                  window.RefactorModalController?.confirmCreateTopicSplit?.(
                    split.topicName,
                    split.initialSummary || '',
                  )
                }
                title={t(
                  'refactor.confirmTopicSplitTooltip',
                  'Split this out into a separate Workstream Memory file upon applying',
                )}
              >
                {`✓ ${t('refactor.createTopicMemory', 'Create Workstream Memory')}`}
              </button>
            </div>
          ))}
        </div>
        <div
          id="refactor-tags-container"
          style={{
            display: tagsBanner ? 'block' : 'none',
            flexShrink: 0,
            background: 'rgba(99,102,241,0.08)',
            border: '1px solid rgba(99,102,241,0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '8px 12px',
            marginBottom: '8px',
          }}
        >
          {tagsBanner && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: '240px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: 'var(--font-size-small)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{`${currentTagsLabel}:`}</span>
                    <span style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}>
                      {tagsBanner.currentWorkstreams.length > 0 ? (
                        tagsBanner.currentWorkstreams.map((w) => (
                          <span
                            key={w}
                            className="workstream-chip"
                            style={{ fontSize: 'var(--font-size-caption)', opacity: 0.85 }}
                          >
                            {w}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)' }}>
                          {noneLabel}
                        </span>
                      )}
                    </span>
                    {(tagsBanner.currentGroup || tagsBanner.currentTopic) && (
                      <span style={{ fontSize: 'var(--font-size-caption)' }}>
                        (
                        {tagsBanner.currentGroup && (
                          <>
                            {`${groupLabel}: `}
                            <strong>{tagsBanner.currentGroup}</strong>
                          </>
                        )}
                        {tagsBanner.currentGroup && tagsBanner.currentTopic ? ' • ' : null}
                        {tagsBanner.currentTopic && (
                          <>
                            {`${topicLabel}: `}
                            <strong>{tagsBanner.currentTopic}</strong>
                          </>
                        )}
                        )
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--accent-text)', fontWeight: 700, opacity: 0.8 }}>➔</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ fontWeight: 700, color: 'var(--accent-text)' }}>
                      <TagIcon size={13} /> {`${proposedTagsLabel}:`}
                    </span>
                    <span style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}>
                      {tagsBanner.proposedWorkstreams.length > 0 ? (
                        tagsBanner.proposedWorkstreams.map((w) => (
                          <span
                            key={w}
                            className="workstream-chip active-workstream-chip"
                            style={{ fontSize: 'var(--font-size-small)', fontWeight: 600 }}
                          >
                            {w}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-small)' }}>
                          {noneLabel}
                        </span>
                      )}
                    </span>
                    {(tagsBanner.proposedGroup || tagsBanner.proposedTopic) && (
                      <span style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                        (
                        {tagsBanner.proposedGroup && (
                          <>
                            {`${groupLabel}: `}
                            <strong>{tagsBanner.proposedGroup}</strong>
                          </>
                        )}
                        {tagsBanner.proposedGroup && tagsBanner.proposedTopic ? ' • ' : null}
                        {tagsBanner.proposedTopic && (
                          <>
                            {`${topicLabel}: `}
                            <strong>{tagsBanner.proposedTopic}</strong>
                          </>
                        )}
                        )
                      </span>
                    )}
                  </div>
                </div>
                {tagsBanner.tagChangeReason && (
                  <div
                    style={{
                      fontSize: 'var(--font-size-small)',
                      color: 'var(--text-muted)',
                      fontStyle: 'italic',
                      lineHeight: 1.3,
                      marginTop: '2px',
                    }}
                  >
                    {`"${tagsBanner.tagChangeReason}"`}
                  </div>
                )}
              </div>
              <button
                type="button"
                className={`btn ${tagsBanner.accepted ? 'btn-primary' : 'btn-secondary'} refactor-accept-tags-btn`}
                style={{
                  fontSize: 'var(--font-size-caption)',
                  padding: '4px 10px',
                  whiteSpace: 'nowrap',
                  alignSelf: 'center',
                }}
                onClick={() => window.RefactorModalController?.toggleAcceptTags?.()}
                title={t('dailyreview.acceptTagSuggestions', 'Accept Workstream & Tag suggestions')}
              >
                {tagsBanner.accepted
                  ? `✓ ${t('common.accepted', 'Accepted')}`
                  : `+ ${t('dailyreview.acceptTagSuggestions', 'Accept Suggestions')}`}
              </button>
            </div>
          )}
        </div>

        {/* Formatting Toolbar */}
        <div
          className="edit-toolbar refactor-modal-toolbar"
          id="refactor-modal-toolbar"
          style={{
            margin: 0,
            padding: '2px 6px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--card-border)',
            alignItems: 'center',
            gap: '4px',
            flexWrap: 'nowrap',
            overflowX: 'auto',
            overflowY: 'hidden',
            scrollbarWidth: 'none',
            flexShrink: 0,
            minHeight: '30px',
            display: isPreviewVisible ? 'flex' : 'none',
          }}
        >
          <FormatToolbar
            id="refactor-modal-format-toolbar"
            editorRef={previewPaneRef}
            onFormat={(cmd) => window.RefactorModalController?.formatProposal?.(cmd)}
          />
        </div>

        {/* Main Container */}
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
          {/* Live Note Preview */}
          <div
            ref={previewPaneRef}
            id="refactor-proposal-preview-pane"
            contentEditable
            suppressContentEditableWarning
            className="refactor-preview-scroll"
            style={{
              display: isPreviewVisible ? 'block' : 'none',
              flex: 1,
              overflowY: 'auto',
              padding: '1.2rem',
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              lineHeight: 1.6,
              color: 'var(--text)',
            }}
            data-i18n-title="refactor.previewPaneTooltip"
            title={t(
              'refactor.previewPaneTooltip',
              'You can edit this proposal directly before applying or re-perfecting',
            )}
          >
            <div ref={proposalHtmlRef} id="refactor-proposal-html" />
            <div
              id="refactor-actions-review-container"
              contentEditable={false}
              style={{
                display: actionsReview ? 'block' : 'none',
                marginTop: '16px',
                borderTop: '1px solid var(--card-border)',
                paddingTop: '12px',
              }}
            >
              {actionsReview && <RefactorActionsReview key={actionsReview.id} review={actionsReview} />}
            </div>
          </div>

          {/* Scratchpad & Insights Viewer */}
          <div
            id="refactor-scratchpad-pane"
            className="refactor-preview-scroll"
            style={{
              display: activeTab === 'scratchpad' ? 'block' : 'none',
              flex: 1,
              overflowY: 'auto',
              padding: '1.2rem',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: 'var(--radius-md)',
              lineHeight: 1.5,
              color: 'var(--text)',
              fontSize: 'var(--font-size-ui)',
            }}
          >
            <div id="refactor-scratchpad-content">
              {scratchpad && (
                <>
                  {scratchpad.thinkingHtml && (
                    <div dangerouslySetInnerHTML={{ __html: scratchpad.thinkingHtml }} />
                  )}
                  {scratchpad.topicMemories.map((tm, idx) => (
                    <div key={`${tm.majorTopic}-${idx}`} className="scratchpad-topic-memory-box">
                      <div
                        style={{
                          fontWeight: 700,
                          color: 'var(--accent-text)',
                          marginBottom: '4px',
                          fontSize: 'var(--font-size-ui)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <BrainIcon size={14} />{' '}
                        {t('refactor.memoryFor', 'Topic memory: "{topic}"', { topic: tm.majorTopic })}
                      </div>
                      <div style={{ marginBottom: '4px', fontSize: 'var(--font-size-small)' }}>
                        <strong>{t('editor.summary', 'Summary')}:</strong> {tm.summary || t('dailyreview.noSummaryAvailable', 'No summary available.')}
                      </div>
                      {tm.keyFactsText && (
                        <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                          <strong>{t('workstream.keyFacts', 'Key Facts')}:</strong> {tm.keyFactsText}
                        </div>
                      )}
                    </div>
                  ))}
                  {scratchpad.logs.map((log, idx) => (
                    <div key={`${log.step}-${idx}`} className="scratchpad-log-entry">
                      <div className="scratchpad-log-header">
                        <span>{t('refactor.step', 'Step {step}: {title}', { step: log.step, title: log.title })}</span>
                      </div>
                      <div
                        style={{
                          color: 'var(--text)',
                          fontSize: 'var(--font-size-small)',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {log.content}
                      </div>
                    </div>
                  ))}
                  {scratchpad.rawScratchpad && (
                    <div
                      style={{
                        marginTop: '12px',
                        padding: '10px',
                        background: 'var(--card-bg)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--card-border)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: '6px',
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 'var(--font-size-small)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {t('refactor.scratchpadBuffer', 'Current AI working notes:')}
                        </span>
                        <button
                          type="button"
                          className="btn"
                          style={{
                            padding: '2px 8px',
                            fontSize: 'var(--font-size-caption)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          onClick={() => window.RefactorModalController?.copyScratchpadBuffer?.()}
                          title={t('refactor.copyScratchpad', 'Copy Scratchpad to Clipboard')}
                        >
                          <CopyIcon size={12} /> {t('common.copy', 'Copy')}
                        </button>
                      </div>
                      <pre
                        id="scratchpad-raw-buffer"
                        style={{
                          margin: 0,
                          fontSize: 'var(--font-size-small)',
                          whiteSpace: 'pre-wrap',
                          color: 'var(--text)',
                          fontFamily: 'monospace',
                          maxHeight: '220px',
                          overflowY: 'auto',
                        }}
                      >
                        {scratchpad.rawScratchpad}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Inline Feedback Drawer for Option C */}
          <div
            id="refactor-feedback-drawer"
            style={{
              display: isFeedbackDrawerOpen ? 'flex' : 'none',
              marginTop: '8px',
              padding: '10px 12px',
              border: '1px solid var(--card-border)',
              background: 'var(--card-bg-alt)',
              borderRadius: 'var(--radius-md)',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                <label
                  htmlFor="refactor-feedback-preset"
                  id="refactor-feedback-label"
                  data-i18n="refactor.feedbackTitle"
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                  }}
                >
                    {isOptionCTab
                    ? t('refactor.feedbackTitleC', 'Option C Refinement:')
                    : t('refactor.feedbackTitle', 'Option C Instructions:')}
                </label>
                <select
                  id="refactor-feedback-preset"
                  name="refactor-feedback-preset"
                  className="field-select"
                  onChange={(e) => {
                    window.RefactorModalController?.onFeedbackPresetSelected?.(
                      e.currentTarget.value,
                    );
                    feedbackInputRef.current?.focus();
                  }}
                  data-i18n-title="refactor.presetTooltip"
                  title={t(
                    'refactor.presetTooltip',
                    'Choose a quick refinement preset or customize below',
                  )}
                  style={{
                    flex: 1,
                    maxWidth: '360px',
                    padding: '4px 8px',
                    fontSize: 'var(--font-size-small)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--card-border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text)',
                  }}
                >
                  <option value="" data-i18n="refactor.presetPrompt">
                    {t('refactor.presetPrompt', 'Quick refinement preset...')}
                  </option>
                  <option
                    value="More concise & shorter bullets"
                    data-i18n="refactor.presetConcise"
                  >
                    {t('refactor.presetConcise', 'More concise & shorter bullets')}
                  </option>
                  <option
                    value="Emphasize deadlines, owners & dates"
                    data-i18n="refactor.presetDeadlines"
                  >
                    {t('refactor.presetDeadlines', 'Emphasize deadlines & owners')}
                  </option>
                  <option
                    value="Organize chronologically by agenda"
                    data-i18n="refactor.presetChronological"
                  >
                    {t('refactor.presetChronological', 'Chronological meeting flow')}
                  </option>
                  <option
                    value="Highlight strategic decisions and blockers"
                    data-i18n="refactor.presetDecisions"
                  >
                    {t('refactor.presetDecisions', 'Focus on strategic decisions')}
                  </option>
                  <option
                    value="Bullet points only (no paragraphs)"
                    data-i18n="refactor.presetBulletsOnly"
                  >
                    {t('refactor.presetBulletsOnly', 'Bullet points only')}
                  </option>
                  <option
                    value="Executive tone with bold takeaways"
                    data-i18n="refactor.presetExecutive"
                  >
                    {t('refactor.presetExecutive', 'Executive summary tone')}
                  </option>
                </select>
              </div>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 6px', fontSize: 'var(--font-size-caption)' }}
                onClick={() => window.RefactorModalController?.toggleFeedbackDrawer?.(false)}
                data-i18n-title="refactor.closeFeedbackTooltip"
                title={t('refactor.closeFeedbackTooltip', 'Close feedback panel')}
              >
                <CloseIcon size={10} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                ref={feedbackInputRef}
                id="refactor-feedback-input"
                name="refactor-feedback-input"
                type="text"
                className="field-input"
                value={feedbackText}
                onChange={(e) => refactorRepository.set('feedbackText', e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void window.RefactorModalController?.generateOptionC?.();
                  }
                }}
                style={{
                  flex: 1,
                  padding: '6px 10px',
                  fontSize: 'var(--font-size-small)',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--card-bg)',
                  color: 'var(--text)',
                }}
                placeholder={t(
                  'refactor.feedbackPlaceholder',
                  'e.g., Make it more concise, emphasize deadlines...',
                )}
                title={t(
                  'refactor.feedbackPlaceholder',
                  'Type custom instructions or refinements for Option C',
                )}
              />
              <button
                type="button"
                className="btn btn-primary"
                id="btn-generate-option-c"
                disabled={busyAction === 'optionC'}
                onClick={() => window.RefactorModalController?.generateOptionC?.()}
                data-i18n="refactor.generateOptionC"
                data-i18n-title="refactor.generateOptionCTooltip"
                title={
                  isOptionCTab
                    ? t(
                        'refactor.regenerateOptionCTooltip',
                        'Regenerate Option C according to your updated instructions',
                      )
                    : t(
                        'refactor.generateOptionCTooltip',
                        'Generate custom Option C according to your instructions',
                      )
                }
                style={{ whiteSpace: 'nowrap', padding: '6px 14px', fontSize: 'var(--font-size-small)' }}
              >
                {busyAction === 'optionC' ? (
                  <><ClockIcon size={13} /> {t('refactor.generatingOptionC', 'Generating Option C...')}</>
                ) : (
                  <>
                    <span className="ui-icon-wrap">
                      <SparklesIcon size={14} />
                    </span>{' '}
                    {isOptionCTab
                      ? t('refactor.regenerateOptionC', 'Update Option C')
                      : t('refactor.generateOptionC', 'Generate Option C')}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div
          className="modal-actions"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexShrink: 0,
            marginTop: '0.4rem',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            id="btn-refactor-decline"
            disabled={isBusy}
            onClick={() => window.RefactorModalController?.toggleFeedbackDrawer?.(true)}
            data-i18n="refactor.declineBoth"
            data-i18n-title="refactor.declineBothTooltip"
            title={
              isOptionCTab
                ? t('refactor.regenerateOptionCTooltip', 'Open guidance panel to regenerate Option C')
                : t(
                    'refactor.declineBothTooltip',
                    'Decline these proposals and provide custom instructions for Option C',
                  )
            }
          >
            {isOptionCTab
              ? t('refactor.regenerateOptionC', 'Refine Option C')
              : t('refactor.declineBoth', 'Request Option C')}
          </button>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <button
              type="button"
              className="btn"
              id="btn-refactor-reperfect"
              style={{ display: isTabEdited ? 'inline-flex' : 'none' }}
              disabled={isBusy}
              onClick={() => window.RefactorModalController?.reperfectWithEdits?.()}
              data-i18n="refactor.reperfectProposal"
              data-i18n-title="refactor.reperfectProposalTooltip"
              title={t(
                'refactor.reperfectProposalTooltip',
                'Re-perfect this proposal incorporating your manual edits',
              )}
            >
              {busyAction === 'reperfect' ? (
                <>
                  <span className="spinner" style={spinnerStyle} />{' '}
                  {t('refactor.refiningAmended', 'Re-perfecting...')}
                </>
              ) : (
                t('refactor.reperfectProposal', 'Re-perfect with Edits')
              )}
            </button>
            <button
              type="button"
              className="btn"
              onClick={closeProposals}
              data-i18n="common.cancel"
              data-i18n-title="refactor.cancelTooltip"
              title={t('refactor.cancelTooltip', 'Cancel and keep current note')}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn"
              id="btn-refactor-copy"
              disabled={isBusy}
              onClick={() => window.RefactorModalController?.copyCurrentProposal?.()}
              data-i18n="refactor.copyProposal"
              data-i18n-title="refactor.copyProposalTooltip"
              title={t('refactor.copyProposalTooltip', 'Copy selected proposal to clipboard')}
            >
              {t('refactor.copyProposal', 'Copy')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              id="btn-refactor-apply"
              style={{ display: isPreviewVisible ? undefined : 'none' }}
              disabled={isBusy}
              onClick={() => window.RefactorModalController?.applyCurrentProposal?.()}
              data-i18n="refactor.applyProposal"
              data-i18n-title="refactor.applyProposalTooltip"
              title={
                !isOriginalTab
                  ? t(
                      'refactor.applyProposalTooltip',
                      'Apply selected proposal to note editor (creates automatic backup snapshot)',
                    )
                  : isTabEdited
                    ? t('refactor.applyOriginalTooltip', 'Apply modified original note to editor')
                    : t('refactor.keepOriginalTooltip', 'Keep original note unchanged and close dialog')
              }
            >
              <span className="ui-icon-wrap">
                <CheckIcon size={14} strokeWidth={2.5} />
              </span>{' '}
              {!isOriginalTab
                ? t('refactor.applyProposal', 'Apply Proposal')
                : isTabEdited
                  ? t('refactor.applyOriginal', 'Apply Original')
                  : t('refactor.keepOriginal', 'Keep Original')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
