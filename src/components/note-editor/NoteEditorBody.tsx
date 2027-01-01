import React, { useLayoutEffect } from 'react';
import { useNoteBinder } from '../../services/noteSessions';
import { useI18n } from '../../bridge/useI18n';
import { notifyToast } from '../../hooks/useAppUI';
import {
  registerEditorPageElement,
  registerLeftPaneElement,
  registerMainEditorElement,
  registerSummaryAiButtonElement,
  registerSummaryEditorElement,
  useNoteEditorAiControls,
} from '../../store/noteEditorHostStore';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { useRichTextEditor } from './useRichTextEditor';

function AiActionSpinner(): React.ReactElement {
  return (
    <span
      className="spinner"
      style={{
        display: 'inline-block',
        width: '12px',
        height: '12px',
        border: '2px solid currentColor',
        borderRightColor: 'transparent',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
        marginRight: '4px',
      }}
      aria-hidden="true"
    />
  );
}

function AiZapSvg(): React.ReactElement {
  return (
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
  );
}

function AiSparklesSvg(): React.ReactElement {
  return (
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
  );
}

/**
 * Note Summary & Body Editor Surface (`#edit-body`).
 * `#edit-summary`, `#edit-textarea`, and `.proposal-body` remain strictly childless in JSX
 * so rich-text DOM editing and legacy HTML injection never conflict with React reconciliation.
 */
export function NoteEditorBody(): React.ReactElement {
  const bind = useNoteBinder();
  const { t } = useI18n();
  const aiControls = useNoteEditorAiControls();
  const summaryProposal = noteEditorRepository.useValue('summaryProposal');
  const summaryEditor = useRichTextEditor();
  const mainEditor = useRichTextEditor();

  useLayoutEffect(() => {
    const registerMain = bind(registerMainEditorElement);
    const registerSummary = bind(registerSummaryEditorElement);
    registerMain(mainEditor.getElement());
    registerSummary(summaryEditor.getElement());
    return () => {
      registerMain(null);
      registerSummary(null);
    };
  }, [bind, mainEditor, summaryEditor]);

  const bodyPlaceholderAttr = {
    placeholder: t(
      'editor.writePlaceholder',
      'Type your note content here...\n\nPaste images with Ctrl+V',
    ),
  } as React.HTMLAttributes<HTMLDivElement>;

  const isSynced = aiControls.synced;
  const aiEnabled = !isSynced || aiControls.llmEnabled;
  const actionState = isSynced ? aiControls.actionState : 'idle';

  const summaryDisabled = isSynced && (!aiEnabled || actionState !== 'idle');
  const summaryLabel = !isSynced
    ? 'AI'
    : actionState === 'analyzing'
      ? t('editor.aiSummaryQueued', 'Queued...')
      : actionState === 'summarizing'
        ? t('editor.aiSummaryGenerating', 'Generating...')
        : t('editor.aiSummaryShort', 'AI');
  const summaryTitle = !isSynced || !aiEnabled || actionState === 'idle'
    ? t('editor.aiSummaryTooltip', 'Generate summary with AI')
    : actionState === 'analyzing'
      ? t('editor.aiSummaryQueuedTooltip', 'Summary will automatically generate after verification completes')
      : actionState === 'summarizing'
        ? t('editor.aiSummaryGeneratingTooltip', 'Generating meeting summary with AI...')
        : t('editor.aiSummaryDisabledDuringRefactor', 'Disabled during note refactoring');

  const analyzeDisabled = isSynced && aiEnabled && actionState !== 'idle';
  const analyzeLabel = !isSynced
    ? t('editor.aiCheck', 'AI Check')
    : !aiEnabled
      ? t('llm.enableButton', 'Enable AI')
      : actionState === 'analyzing'
        ? t('llm.analyzingButton', 'Analyzing...')
        : t('editor.aiCheck', 'AI Check');
  const analyzeTitle = !isSynced
    ? t(
        'editor.aiCheckTooltip',
        'Check grammar, typos, and extract tasks & decisions without altering the note structure',
      )
    : !aiEnabled
      ? t('llm.enableButtonTitle', 'Enable local LLM first')
      : actionState === 'analyzing'
        ? t('editor.aiCheckInProgressTooltip', 'AI note verification in progress...')
        : actionState === 'summarizing'
          ? t('editor.aiAnalyzeDisabledDuringSummary', 'Disabled during summary generation')
          : actionState === 'refactoring'
            ? t('editor.aiAnalyzeDisabledDuringRefactor', 'Disabled during note refactoring')
            : t(
                'editor.aiCheckTooltip',
                'Check grammar, typos, and extract tasks & decisions without altering the note structure',
              );

  const refactorDisabled = isSynced && aiEnabled && actionState !== 'idle';
  const refactorLabel = !isSynced || actionState !== 'refactoring'
    ? t('editor.aiRefactorNote', 'Perfect Note')
    : t('refactor.refactoringInProgress', 'Refactoring...');
  const refactorTitle = !isSynced
    ? t(
        'editor.aiRefactorTooltip',
        'Refactor into a perfectly structured note with A/B proposals, rich formatting, and clarification questions',
      )
    : actionState === 'analyzing'
      ? t('editor.aiRefactorDisabledDuringCheck', 'Disabled during note verification')
      : actionState === 'summarizing'
        ? t('editor.aiRefactorDisabledDuringSummary', 'Disabled during summary generation')
        : actionState === 'refactoring'
          ? t('refactor.refactoringInProgressTooltip', 'Refactoring note with AI...')
          : t(
              'editor.aiRefactorTooltip',
              'Refactor into a perfectly structured note with A/B proposals, rich formatting, and clarification questions',
            );

  const handleAnalyzeClick = async (): Promise<void> => {
    if (isSynced && !aiEnabled) {
      if (typeof window.toggleAiFeatureEnabled === 'function') {
        await window.toggleAiFeatureEnabled();
        window.syncAiEditorButtonState?.();
        window.updateLLMToolbarVisibility?.();
        return;
      }
      notifyToast(t('llm.enableInPreferencesFirst', 'Enable Local LLM in Preferences first.'), true);
      return;
    }
    window.analyzeCurrentNoteWithLLM?.();
  };

  return (
    <div className="edit-body" id="edit-body">
      <div className="edit-editor-pane edit-body-left" id="edit-pane-left" ref={bind(registerLeftPaneElement)}>
        <div className="editor-page" ref={bind(registerEditorPageElement)}>
          <div className="note-summary-block" id="note-summary-block">
            <div className="note-summary-header" style={{ marginBottom: '8px' }}>
              <div className="note-summary-title-container" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="note-summary-title">{t('editor.summary', 'Summary')}</span>
                <button
                  ref={bind(registerSummaryAiButtonElement)}
                  type="button"
                  id="btn-generate-summary-ai"
                  className="summary-ai-btn"
                  disabled={summaryDisabled}
                  onClick={() => window.generateNoteSummaryWithAI?.()}
                  title={summaryTitle}
                  style={{
                    marginLeft: '8px',
                    ...(!isSynced
                      ? { display: 'none' }
                      : aiControls.showSummary !== undefined
                        ? { display: aiControls.showSummary ? 'inline-flex' : 'none' }
                        : {}),
                    ...(isSynced && (actionState === 'analyzing' || actionState === 'summarizing')
                      ? { opacity: actionState === 'analyzing' ? 0.7 : 0.85, cursor: 'wait' }
                      : isSynced && actionState === 'refactoring'
                        ? { opacity: 0.5, cursor: 'not-allowed' }
                        : isSynced
                          ? { opacity: 1, cursor: '' }
                          : {}),
                  }}
                >
                  {isSynced && (actionState === 'analyzing' || actionState === 'summarizing') ? (
                    <AiActionSpinner />
                  ) : (
                    <AiSparklesSvg />
                  )}
                  {' '}
                  {summaryLabel}
                </button>
              </div>
            </div>

            <div
              ref={summaryEditor.ref}
              className="note-summary-textarea note-editor-rich"
              id="edit-summary"
              data-placeholder={t('editor.summaryPlaceholder', 'Summary of the call...')}
              title={t('editor.summaryTitle', 'Summary of the call')}
              spellCheck
            />

            <div
              id="metadata-summary-proposal"
              className="metadata-summary-proposal-box"
              style={{ display: summaryProposal ? 'block' : 'none' }}
            >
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
                  {' '}{t('editor.proposedSummary', 'Proposed summary')}
                </span>
                <div className="proposal-actions">
                  <button
                    type="button"
                    className="proposal-btn accept-btn"
                    id="btn-accept-summary-proposal"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (summaryProposal) window.applyMetadataSummaryProposal?.(summaryProposal.index);
                    }}
                    title={t('refactor.acceptSummaryTooltip', 'Accept and apply proposed summary to note')}
                  >
                    {t('refactor.acceptSummaryProposal', 'Accept')}
                  </button>
                  <button
                    type="button"
                    className="proposal-btn reject-btn"
                    id="btn-reject-summary-proposal"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (summaryProposal) window.rejectMetadataSummaryProposal?.(summaryProposal.index);
                    }}
                    title={t('refactor.rejectSummaryTooltip', 'Dismiss proposed summary and keep existing')}
                  >
                    {t('refactor.rejectSummaryProposal', 'Reject')}
                  </button>
                </div>
              </div>
              <div className="proposal-body">{summaryProposal?.body || ''}</div>
            </div>
          </div>

          <div className={`note-body-header${aiEnabled ? '' : ' ai-off'}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="note-summary-title">{t('editor.noteSectionTitle', 'Note')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                id="btn-ai-analyze"
                className="summary-ai-btn"
                disabled={analyzeDisabled}
                onClick={() => void handleAnalyzeClick()}
                title={analyzeTitle}
                style={{
                  marginLeft: '8px',
                  ...(!isSynced
                    ? { display: 'none' }
                    : aiControls.showAnalyze !== undefined
                      ? { display: aiControls.showAnalyze ? 'inline-flex' : 'none' }
                      : {}),
                  ...(isSynced && !aiEnabled
                    ? { opacity: 0.9, cursor: '' }
                    : isSynced && actionState === 'analyzing'
                      ? { opacity: 0.85, cursor: 'wait' }
                      : isSynced && (actionState === 'summarizing' || actionState === 'refactoring')
                        ? { opacity: 0.5, cursor: 'not-allowed' }
                        : isSynced
                          ? { opacity: 1, cursor: '' }
                          : {}),
                }}
              >
                {isSynced && aiEnabled && actionState === 'analyzing' ? <AiActionSpinner /> : <AiZapSvg />}
                {' '}
                {analyzeLabel}
              </button>
              <button
                type="button"
                id="btn-ai-refactor"
                className="summary-ai-btn summary-ai-refactor-btn"
                disabled={refactorDisabled}
                onClick={() => window.refactorCurrentNoteWithLLM?.()}
                title={refactorTitle}
                style={{
                  ...(!isSynced
                    ? { display: 'none' }
                    : aiControls.showRefactor !== undefined
                      ? { display: aiControls.showRefactor ? 'inline-flex' : 'none' }
                      : {}),
                  ...(isSynced && actionState === 'refactoring'
                    ? { opacity: 0.85, cursor: 'wait' }
                    : isSynced && (actionState === 'analyzing' || actionState === 'summarizing')
                      ? { opacity: 0.5, cursor: 'not-allowed' }
                      : isSynced
                        ? { opacity: 1, cursor: '' }
                        : {}),
                }}
              >
                {isSynced && actionState === 'refactoring' ? <AiActionSpinner /> : <AiSparklesSvg />}
                {' '}
                {refactorLabel}
              </button>
            </div>
          </div>

          <div
            ref={mainEditor.ref}
            id="edit-textarea"
            spellCheck={false}
            {...bodyPlaceholderAttr}
            title={t('editor.clickAndTypeContent', 'Click and type the note content')}
          />
        </div>
      </div>
    </div>
  );
}
