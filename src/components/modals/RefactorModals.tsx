import React, { useCallback } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

/**
 * React portals for AI Refactor Modals:
 * - #modal-refactor-clarifications
 * - #modal-refactor-proposals (preserving max-width: 94vw; max-height: 90vh responsive boundaries)
 */
export function RefactorModals(): React.ReactElement {
  const { t } = useI18n();

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  const initContentEditableTrue = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactCeInit) {
      el.dataset.reactCeInit = '1';
      el.setAttribute('contenteditable', 'true');
    }
  }, []);

  const initContentEditableFalse = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactCeFalseInit) {
      el.dataset.reactCeFalseInit = '1';
      el.setAttribute('contenteditable', 'false');
    }
  }, []);

  const initActiveTab = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactActiveInit) {
      el.dataset.reactActiveInit = '1';
      el.className = 'refactor-tab-btn active';
    }
  }, []);

  const initTextOnce = useCallback((fallbackText: string) => {
    return (el: HTMLElement | null) => {
      if (el && !el.dataset.reactTextInit) {
        el.dataset.reactTextInit = '1';
        el.textContent = fallbackText;
      }
    };
  }, []);

  const initZeroWidth = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactWidthInit) {
      el.dataset.reactWidthInit = '1';
      el.style.width = '0%';
    }
  }, []);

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
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>{' '}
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
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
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
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                </svg>{' '}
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
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ verticalAlign: 'middle', marginRight: '4px' }}
                  aria-hidden="true"
                >
                  <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04z" />
                  <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04z" />
                </svg>{' '}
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
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 8px', fontSize: '0.85rem', lineHeight: 1 }}
                onClick={() => window.RefactorModalController?.closeProposalsModal?.()}
                data-i18n-title="refactor.closeProposalsTooltip"
                title={t('refactor.closeProposalsTooltip', 'Close proposals dialog')}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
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
              ref={initActiveTab}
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
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <line x1="10" y1="9" x2="8" y2="9" />
                </svg>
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
                  <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04z" />
                  <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04z" />
                </svg>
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
            <div
              className="md-format-toolbar"
              id="refactor-modal-format-toolbar"
              style={{ display: 'flex', alignItems: 'center', gap: '2px', flexWrap: 'nowrap' }}
              onMouseDown={(e) => {
                if ((e.target as HTMLElement | null)?.closest('button')) e.preventDefault();
              }}
            >
              <button
                type="button"
                className="fmt-btn fmt-h1"
                title={t('editor.h1Tooltip', 'Heading 1')}
                data-i18n-title="editor.h1Tooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('h1set')}
              >
                H1
              </button>
              <button
                type="button"
                className="fmt-btn fmt-h2"
                title={t('editor.h2Tooltip', 'Heading 2')}
                data-i18n-title="editor.h2Tooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('h2set')}
              >
                H2
              </button>
              <button
                type="button"
                className="fmt-btn fmt-h3"
                title={t('editor.h3Tooltip', 'Heading 3')}
                data-i18n-title="editor.h3Tooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('h3')}
              >
                H3
              </button>
              <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />
              <button
                type="button"
                className="fmt-btn fmt-bold"
                title={t('editor.boldTooltip', 'Bold')}
                data-i18n-title="editor.boldTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('bold')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                  <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-italic"
                title={t('editor.italicTooltip', 'Italic')}
                data-i18n-title="editor.italicTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('italic')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="19" y1="4" x2="10" y2="4" />
                  <line x1="14" y1="20" x2="5" y2="20" />
                  <line x1="15" y1="4" x2="9" y2="20" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-underline"
                title={t('editor.underlineTooltip', 'Underline')}
                data-i18n-title="editor.underlineTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('underline')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3" />
                  <line x1="4" y1="21" x2="20" y2="21" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-strike"
                title={t('editor.strikeTooltip', 'Strikethrough')}
                data-i18n-title="editor.strikeTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('strike')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M16 4H9a3 3 0 0 0-2.83 4H14a3 3 0 0 1 0 6H7" />
                  <line x1="4" y1="10" x2="20" y2="10" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-highlight fmt-highlight-prominent"
                title={t('editor.highlightTooltip', 'Highlight')}
                data-i18n-title="editor.highlightTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('mark')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 11l-6 6v3h3l6-6" />
                  <path d="M22 6l-4.6-4.6a1 1 0 0 0-1.4 0L5 12l7 7 10-10a1 1 0 0 0 0-1.4z" />
                </svg>
              </button>
              <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />
              <button
                type="button"
                className="fmt-btn fmt-code"
                title={t('editor.codeTooltip', 'Inline code')}
                data-i18n-title="editor.codeTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('code')}
              >
                `
              </button>
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.codeblockTooltip', 'Code block')}
                data-i18n-title="editor.codeblockTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('codeblock')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-quote"
                title={t('editor.blockquoteTooltip', 'Blockquote')}
                data-i18n-title="editor.blockquoteTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('blockquote')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
                  <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-clear"
                title={t('editor.clearFormattingTooltip', 'Clear formatting')}
                data-i18n-title="editor.clearFormattingTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('clear')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <path d="M4 20h16" />
                </svg>
              </button>
              <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.ulTooltip', 'Bullet list')}
                data-i18n-title="editor.ulTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('ul')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <line x1="3" y1="6" x2="3.01" y2="6" />
                  <line x1="3" y1="12" x2="3.01" y2="12" />
                  <line x1="3" y1="18" x2="3.01" y2="18" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.olTooltip', 'Numbered list')}
                data-i18n-title="editor.olTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('ol')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="10" y1="6" x2="21" y2="6" />
                  <line x1="10" y1="12" x2="21" y2="12" />
                  <line x1="10" y1="18" x2="21" y2="18" />
                  <path d="M4 6h1v4" />
                  <path d="M4 10h2" />
                  <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-checklist"
                title={t('editor.checklistTooltip', 'Checklist')}
                data-i18n-title="editor.checklistTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('checklist')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="9 11 12 14 22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </button>
              <div className="toolbar-divider" aria-hidden="true" style={{ height: '14px', margin: '0 2px' }} />
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.hrTooltip', 'Horizontal rule')}
                data-i18n-title="editor.hrTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('hr')}
              >
                —
              </button>
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.linkTooltip', 'Insert link')}
                data-i18n-title="editor.linkTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('link')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn"
                title={t('editor.tableTooltip', 'Table')}
                data-i18n-title="editor.tableTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('table')}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="3" y1="9" x2="21" y2="9" />
                  <line x1="3" y1="15" x2="21" y2="15" />
                  <line x1="12" y1="3" x2="12" y2="21" />
                </svg>
              </button>
              <button
                type="button"
                className="fmt-btn fmt-math"
                title={t('editor.mathTooltip', 'LaTeX formula')}
                data-i18n-title="editor.mathTooltip"
                onClick={() => window.RefactorModalController?.formatProposal?.('math')}
              >
                <span
                  style={{
                    fontFamily: "'Times New Roman', serif",
                    fontStyle: 'italic',
                    fontWeight: 700,
                    fontSize: '12px',
                    letterSpacing: '-0.5px',
                  }}
                >
                  fx
                </span>
              </button>
            </div>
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
                ref={(el) => {
                  initHiddenDisplay(el);
                  initContentEditableFalse(el);
                }}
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
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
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
                      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                    </svg>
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
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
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
