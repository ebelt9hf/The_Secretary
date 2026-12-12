import React from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';
import {
  composeRefs,
  initActiveClass,
  initContentEditableFalse,
  initContentEditableTrue,
  initHiddenDisplay,
  initTextOnce,
  initZeroWidth,
} from '../ui/imperativeRefs';
import {
  BrainIcon,
  CheckIcon,
  CloseIcon,
  DocIcon,
  ExternalLinkIcon,
  HelpCircleIcon,
  SparklesIcon,
} from '../ui/Icons';
import { FormatToolbar } from '../ui/FormatToolbar';

const initActiveRefactorTab = initActiveClass('refactor-tab-btn');

/**
 * React portals for AI Refactor Modals:
 * - #modal-refactor-clarifications
 * - #modal-refactor-proposals (preserving max-width: 94vw; max-height: 90vh responsive boundaries)
 */
export function RefactorModals(): React.ReactElement {
  const { t } = useI18n();

  return (
    <>
      {/* Clarification Questions Modal */}
      <PortalSlot targetId="modal-refactor-clarifications" clearOnMount>
        <div
          className="modal refactor-clarification-modal"
          data-react-modal="true"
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
                  fontSize: '1.15rem',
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
                style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}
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
              style={{ padding: '4px 8px', fontSize: '0.85rem', lineHeight: 1 }}
              onClick={() => window.RefactorModalController?.closeClarificationsModal?.()}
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
          />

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
        </div>
      </PortalSlot>

      {/* Perfect Note Proposals Modal */}
      <PortalSlot targetId="modal-refactor-proposals" clearOnMount>
        <div
          className="modal refactor-proposals-modal"
          data-react-modal="true"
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
                  fontSize: '1.2rem',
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
                ref={initHiddenDisplay}
                className="badge"
                style={{
                  fontSize: '0.75rem',
                  background: 'rgba(99,102,241,0.12)',
                  color: '#6366f1',
                  border: '1px solid rgba(99,102,241,0.3)',
                  borderRadius: '12px',
                  padding: '2px 8px',
                }}
                data-i18n-title="refactor.topicMemoryTooltip"
                title={t(
                  'refactor.topicMemoryTooltip',
                  'Loaded persistent topic memory from prior notes in this topic',
                )}
              >
                <BrainIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{' '}
                Topic Memory
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                className="refactor-shortcuts-hint"
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  opacity: 0.8,
                  userSelect: 'none',
                }}
              >
                [1] [2] [3] [O] [S] Tabs • [Ctrl+Enter] Apply • [Esc] Close
              </span>
              <button
                type="button"
                className="btn"
                style={{
                  padding: '4px 8px',
                  fontSize: '0.85rem',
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
                style={{ padding: '4px 8px', fontSize: '0.85rem', lineHeight: 1 }}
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
              borderRadius: '10px',
              border: '1px solid var(--card-border)',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              ref={initActiveRefactorTab}
              className="refactor-tab-btn"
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
              className="refactor-tab-btn"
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
              ref={initHiddenDisplay}
              className="refactor-tab-btn"
              id="tab-proposal-c"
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
              className="refactor-tab-btn"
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
              className="refactor-tab-btn"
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
            ref={initTextOnce(
              'Action-oriented structure with clear headings, bold takeaways, and bulleted decisions.',
            )}
            style={{
              fontSize: '0.82rem',
              color: 'var(--text-muted)',
              padding: '3px 8px',
              borderRadius: '6px',
              background: 'var(--card-bg-alt)',
              flexShrink: 0,
            }}
          />

          {/* Progress Banner */}
          <div
            id="refactor-modal-progress-banner"
            ref={initHiddenDisplay}
            style={{
              alignItems: 'center',
              gap: '10px',
              padding: '8px 12px',
              borderRadius: '8px',
              background: 'rgba(99,102,241,0.1)',
              border: '1px solid rgba(99,102,241,0.3)',
              fontSize: '0.84rem',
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
              ref={initTextOnce('Generating Option C...')}
              style={{ flex: 1 }}
            />
            <div
              style={{
                width: '120px',
                height: '6px',
                background: 'var(--card-border)',
                borderRadius: '3px',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <div
                id="refactor-modal-progress-bar"
                ref={initZeroWidth}
                style={{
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
            ref={initHiddenDisplay}
            style={{ flexShrink: 0 }}
          />
          <div
            id="refactor-tags-container"
            ref={initHiddenDisplay}
            style={{
              flexShrink: 0,
              background: 'rgba(99,102,241,0.08)',
              border: '1px solid rgba(99,102,241,0.3)',
              borderRadius: '8px',
              padding: '8px 12px',
              marginBottom: '8px',
            }}
          />

          {/* Formatting Toolbar */}
          <div
            className="edit-toolbar refactor-modal-toolbar"
            id="refactor-modal-toolbar"
            style={{
              margin: 0,
              padding: '2px 6px',
              borderRadius: '8px',
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              display: 'flex',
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
              id="refactor-modal-format-toolbar"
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
              id="refactor-proposal-preview-pane"
              ref={initContentEditableTrue}
              className="refactor-preview-scroll"
              style={{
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
                'You can edit this proposal directly before applying or re-perfecting',
              )}
            >
              <div id="refactor-proposal-html" />
              <div
                id="refactor-actions-review-container"
                ref={composeRefs(initHiddenDisplay, initContentEditableFalse)}
                style={{
                  marginTop: '16px',
                  borderTop: '1px solid var(--card-border)',
                  paddingTop: '12px',
                }}
              />
            </div>

            {/* Scratchpad & Insights Viewer */}
            <div
              id="refactor-scratchpad-pane"
              ref={initHiddenDisplay}
              className="refactor-preview-scroll"
              style={{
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
              <div id="refactor-scratchpad-content" />
            </div>

            {/* Inline Feedback Drawer for Option C */}
            <div
              id="refactor-feedback-drawer"
              ref={initHiddenDisplay}
              style={{
                marginTop: '8px',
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                  <label
                    htmlFor="refactor-feedback-preset"
                    id="refactor-feedback-label"
                    data-i18n="refactor.feedbackTitle"
                    style={{
                      fontSize: '0.83rem',
                      fontWeight: 600,
                      color: 'var(--text)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t('refactor.feedbackTitle', 'Option C Instructions:')}
                  </label>
                  <select
                    id="refactor-feedback-preset"
                    name="refactor-feedback-preset"
                    className="field-select"
                    onChange={(e) =>
                      window.RefactorModalController?.onFeedbackPresetSelected?.(
                        e.currentTarget.value,
                      )
                    }
                    data-i18n-title="refactor.presetTooltip"
                    title={t(
                      'refactor.presetTooltip',
                      'Choose a quick refinement preset or customize below',
                    )}
                    style={{
                      flex: 1,
                      maxWidth: '360px',
                      padding: '4px 8px',
                      fontSize: '0.82rem',
                      borderRadius: '6px',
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
                  style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                  onClick={() => window.RefactorModalController?.toggleFeedbackDrawer?.(false)}
                  data-i18n-title="refactor.closeFeedbackTooltip"
                  title={t('refactor.closeFeedbackTooltip', 'Close feedback panel')}
                >
                  <CloseIcon size={10} />
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  id="refactor-feedback-input"
                  name="refactor-feedback-input"
                  type="text"
                  className="field-input"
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
                    'Type custom instructions or refinements for Option C',
                  )}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  id="btn-generate-option-c"
                  onClick={() => window.RefactorModalController?.generateOptionC?.()}
                  data-i18n="refactor.generateOptionC"
                  data-i18n-title="refactor.generateOptionCTooltip"
                  title={t(
                    'refactor.generateOptionCTooltip',
                    'Generate custom Option C according to your instructions',
                  )}
                  style={{ whiteSpace: 'nowrap', padding: '6px 14px', fontSize: '0.84rem' }}
                >
                  <span className="ui-icon-wrap">
                    <SparklesIcon size={14} />
                  </span>{' '}
                  {t('refactor.generateOptionC', 'Generate Option C')}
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
              onClick={() => window.RefactorModalController?.toggleFeedbackDrawer?.(true)}
              data-i18n="refactor.declineBoth"
              data-i18n-title="refactor.declineBothTooltip"
              title={t(
                'refactor.declineBothTooltip',
                'Decline these proposals and provide custom instructions for Option C',
              )}
            >
              {t('refactor.declineBoth', 'Request Option C')}
            </button>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              <button
                type="button"
                ref={initHiddenDisplay}
                className="btn"
                id="btn-refactor-reperfect"
                onClick={() => window.RefactorModalController?.reperfectWithEdits?.()}
                data-i18n="refactor.reperfectProposal"
                data-i18n-title="refactor.reperfectProposalTooltip"
                title={t(
                  'refactor.reperfectProposalTooltip',
                  'Re-perfect this proposal incorporating your manual edits',
                )}
              >
                {t('refactor.reperfectProposal', 'Re-perfect with Edits')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => window.RefactorModalController?.closeProposalsModal?.()}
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
                onClick={() => window.RefactorModalController?.applyCurrentProposal?.()}
                data-i18n="refactor.applyProposal"
                data-i18n-title="refactor.applyProposalTooltip"
                title={t(
                  'refactor.applyProposalTooltip',
                  'Apply selected proposal to note editor (creates automatic backup snapshot)',
                )}
              >
                <span className="ui-icon-wrap">
                  <CheckIcon size={14} strokeWidth={2.5} />
                </span>{' '}
                {t('refactor.applyProposal', 'Apply Proposal')}
              </button>
            </div>
          </div>
        </div>
      </PortalSlot>
    </>
  );
}
