import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { initHiddenDisplay } from './noteEditorCallbacks';

/**
 * Note Summary & Body Editor Surface (`#edit-body`).
 * `#edit-summary`, `#edit-textarea`, and `.proposal-body` remain strictly childless in JSX
 * so rich-text DOM editing and legacy HTML injection never conflict with React reconciliation.
 */
export function NoteEditorBody(): React.ReactElement {
  const { t } = useI18n();

  const bodyPlaceholderAttr = {
    placeholder: t(
      'editor.writePlaceholder',
      'Type your note content here...\n\nPaste images with Ctrl+V',
    ),
  } as React.HTMLAttributes<HTMLDivElement>;

  return (
    <div className="edit-body" id="edit-body">
      <div className="edit-editor-pane edit-body-left" id="edit-pane-left">
        <div className="editor-page">
          <div className="note-summary-block" id="note-summary-block">
            <div className="note-summary-header" style={{ marginBottom: '8px' }}>
              <div className="note-summary-title-container" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="note-summary-title">{t('editor.summary', 'Summary')}</span>
                <button
                  ref={initHiddenDisplay}
                  type="button"
                  id="btn-generate-summary-ai"
                  className="summary-ai-btn"
                  onClick={() => window.generateNoteSummaryWithAI?.()}
                  title={t('editor.aiSummaryTooltip', 'Generate summary with AI')}
                  style={{ marginLeft: '8px' }}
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
                    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                  </svg>
                  {' '}AI
                </button>
              </div>
            </div>

            <div
              className="note-summary-textarea note-editor-rich"
              id="edit-summary"
              contentEditable="true"
              suppressContentEditableWarning
              data-placeholder={t('editor.summaryPlaceholder', 'Summary of the call...')}
              title={t('editor.summaryTitle', 'Summary of the call')}
              spellCheck
            />

            <div ref={initHiddenDisplay} id="metadata-summary-proposal" className="metadata-summary-proposal-box">
              <div className="proposal-header">
                <span className="proposal-title">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ verticalAlign: 'middle', marginRight: '4px' }}
                    aria-hidden="true"
                  >
                    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                  </svg>
                  {' '}Proposed Summary
                </span>
                <div className="proposal-actions">
                  <button
                    type="button"
                    className="proposal-btn accept-btn"
                    id="btn-accept-summary-proposal"
                    title={t('refactor.acceptSummaryTooltip', 'Accept and apply proposed summary to note')}
                  >
                    {t('refactor.acceptSummaryProposal', 'Accept')}
                  </button>
                  <button
                    type="button"
                    className="proposal-btn reject-btn"
                    id="btn-reject-summary-proposal"
                    title={t('refactor.rejectSummaryTooltip', 'Dismiss proposed summary and keep existing')}
                  >
                    {t('refactor.rejectSummaryProposal', 'Reject')}
                  </button>
                </div>
              </div>
              <div className="proposal-body" />
            </div>
          </div>

          <div className="note-body-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="note-summary-title">{t('editor.noteSectionTitle', 'Note')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                ref={initHiddenDisplay}
                type="button"
                id="btn-ai-analyze"
                className="summary-ai-btn"
                onClick={() => window.analyzeCurrentNoteWithLLM?.()}
                title={t(
                  'editor.aiCheckTooltip',
                  'Check grammar, typos, and extract tasks & decisions without altering the note structure',
                )}
                style={{ marginLeft: '8px' }}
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
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                {' '}
                {t('editor.aiCheck', 'AI Check')}
              </button>
              <button
                ref={initHiddenDisplay}
                type="button"
                id="btn-ai-refactor"
                className="summary-ai-btn summary-ai-refactor-btn"
                onClick={() => window.refactorCurrentNoteWithLLM?.()}
                title={t(
                  'editor.aiRefactorTooltip',
                  'Refactor into a perfectly structured note with A/B proposals, rich formatting, and clarification questions',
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
                  aria-hidden="true"
                >
                  <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                </svg>
                {' '}
                {t('editor.aiRefactorNote', 'Perfect Note')}
              </button>
            </div>
          </div>

          <div
            id="edit-textarea"
            contentEditable="true"
            suppressContentEditableWarning
            spellCheck={false}
            {...bodyPlaceholderAttr}
            title={t('editor.clickAndTypeContent', 'Click and type the note content')}
          />
        </div>
      </div>
    </div>
  );
}
