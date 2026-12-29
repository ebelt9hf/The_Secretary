import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { dismissCodeNotice, dismissLinkedImages, downloadLinkedImages } from '../../modules/noteEditor/noteNotices';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { refactorRepository } from '../../store/ui/refactorRepository';

/**
 * Status banners and AI refactoring progress bar in Note Editor Overlay:
 * - `#overlay-reload-banner` and `#overlay-conflict-banner` (`noteEditorRepository`)
 * - `#note-editor-ai-progress` (`refactorRepository` progress, hidden while the proposals modal
 *   shows the progress itself)
 */
export function NoteEditorBanners(): React.ReactElement {
  const { t } = useI18n();
  const isReloadBannerVisible = noteEditorRepository.useValue('isReloadBannerVisible');
  const isConflictBannerVisible = noteEditorRepository.useValue('isConflictBannerVisible');
  const linkedImageCount = noteEditorRepository.useValue('linkedImageCount');
  const isCodeBlocked = noteEditorRepository.useValue('isCodeBlocked');
  const progress = refactorRepository.useValue('progress');
  const isProposalsOpen = refactorRepository.useValue('isProposalsOpen');
  const editorProgress = isProposalsOpen ? null : progress;

  return (
    <>
      <div id="overlay-reload-banner" className={isReloadBannerVisible ? 'visible' : undefined}>
        <span id="overlay-reload-warn-text">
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
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          {' '}
          {t('editor.reloadWarningText', 'Updated in another window.')}
        </span>
        <button
          type="button"
          onClick={() => window.reloadNoteFromDisk?.()}
          title={t('editor.reloadTooltip', 'Reload the note from disk and discard unsaved changes')}
        >
          ↩ {t('editor.reload', 'Reload')}
        </button>
        <button
          type="button"
          onClick={() => window.dismissReloadBanner?.()}
          title={t('editor.dismissTooltip', 'Hide this warning')}
          style={{
            background: 'transparent',
            color: 'var(--color-medium-text)',
            border: '1px solid var(--color-medium-border)',
          }}
        >
          {t('editor.dismiss', 'Dismiss')}
        </button>
      </div>

      <div
        id="overlay-conflict-banner"
        className="note-conflict-banner"
        style={{ display: isConflictBannerVisible ? 'flex' : 'none' }}
      >
        <span id="overlay-conflict-warn-text" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
            aria-hidden="true"
          >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>
            {t(
              'sync.conflictDetectedBanner',
              'Sync conflict detected: This note was also modified on another device.',
            )}
          </span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
          <button
            type="button"
            className="btn btn-warning btn-sm"
            id="btn-open-conflict-resolver"
            onClick={() => window.ConflictResolverController?.openModalForCurrentNote?.()}
            title={t('sync.resolveConflictTooltip', 'Open A/B side-by-side comparison to resolve conflict')}
          >
            {t('sync.resolveConflict', 'Resolve (A/B)')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            id="btn-dismiss-conflict-banner"
            onClick={() => window.ConflictResolverController?.dismissBanner?.()}
            title={t('sync.dismissConflictTooltip', 'Dismiss warning and review later')}
          >
            {t('sync.dismissConflict', 'Later')}
          </button>
        </div>
      </div>

      {isCodeBlocked ? (
        <div id="note-code-banner" className="note-conflict-banner" role="status">
          <span>
            {t('editor.codeBlocked', 'This note contains program code. Secretary blocked it, so it cannot run. The rest of the note is safe to read.')}
          </span>
          <button type="button" className="btn btn-secondary btn-sm note-banner-actions" onClick={dismissCodeNotice}>
            {t('common.ok', 'OK')}
          </button>
        </div>
      ) : null}

      {linkedImageCount ? (
        <div id="note-linked-images-banner" className="note-conflict-banner" role="status">
          <span>
            {t('editor.linkedImages', 'Images that are only linked to the internet: {count}. Download them so that they stay in the note?', { count: linkedImageCount })}
          </span>
          <div className="note-banner-actions">
            <button type="button" className="btn btn-primary btn-sm" id="btn-download-linked-images" onClick={() => void downloadLinkedImages()}>
              {t('editor.downloadLinkedImages', 'Download')}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={dismissLinkedImages}>
              {t('sync.dismissConflict', 'Later')}
            </button>
          </div>
        </div>
      ) : null}

      <div
        id="note-editor-ai-progress"
        className="note-editor-ai-progress"
        style={{ display: editorProgress ? 'flex' : 'none' }}
      >
        <div className="note-editor-ai-progress-header">
          <div className="note-editor-ai-progress-title-wrap">
            <span className="note-editor-ai-progress-icon">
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
            </span>
            <span className="note-editor-ai-progress-title" id="note-editor-ai-progress-title">
              {editorProgress?.title ?? ''}
            </span>
          </div>
          <div className="note-editor-ai-progress-actions">
            <span className="note-editor-ai-progress-pct" id="note-editor-ai-progress-pct">
              {`${editorProgress?.pct ?? 0}%`}
            </span>
            <button
              type="button"
              className="btn btn-secondary note-editor-ai-cancel-btn"
              id="btn-note-editor-ai-cancel"
              onClick={() => window.RefactorModalController?.cancelRefactor?.()}
              title={t('refactor.cancelRefactorTooltip', 'Cancel note refactoring process')}
            >
              {`✕ ${t('refactor.cancelButton', 'Cancel')}`}
            </button>
          </div>
        </div>
        <div className="note-editor-ai-progress-track">
          <div
            id="note-editor-ai-progress-bar"
            className="note-editor-ai-progress-fill"
            style={{ width: `${editorProgress?.pct ?? 0}%` }}
          />
        </div>
        <div className="note-editor-ai-progress-status" id="note-editor-ai-progress-status">
          {editorProgress?.status ?? ''}
        </div>
        <div
          className="note-editor-ai-progress-thinking"
          id="note-editor-ai-progress-thinking"
          style={{ display: editorProgress?.thinkingHtml ? 'block' : 'none' }}
          dangerouslySetInnerHTML={{ __html: editorProgress?.thinkingHtml ?? '' }}
        />
      </div>
    </>
  );
}
