import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import { initCollapsedMetaButton, initHiddenDisplay } from './noteEditorCallbacks';

/**
 * Top header bar of the Note Editor Overlay (`#overlay-header`).
 */
export function NoteEditorHeader(): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      className="overlay-header-container"
      style={{
        borderBottom: '1px solid var(--card-border)',
        flexShrink: 0,
        borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
      }}
    >
      <div
        className="overlay-header edit-meta-header"
        id="overlay-header"
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            window.AppBridge?.isElectron &&
            !target?.closest('button, input, select, textarea, a, [role="button"]')
          ) {
            window.AppBridge.windowControls?.toggleMaximize?.();
          }
        }}
        style={{ borderRadius: 'var(--radius-md) var(--radius-md) 0 0' }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flex: 1, minWidth: 0 }}
          data-react-note-overlay-header="true"
        >
          <button
            ref={initHiddenDisplay}
            type="button"
            id="overlay-back-btn"
            className="overlay-icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              window.closeNoteOverlay?.();
            }}
            title={t('editor.backTooltip', 'Back')}
            style={{ marginRight: '.4rem', flexShrink: 0 }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>

          <div
            className="topbar-title-wrap"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: '6px', flexShrink: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="topbar-title"
              onClick={() => window.OmnibarController?.open()}
              style={{ cursor: 'pointer' }}
              title={t('omnibar.inputPlaceholder', 'Open Omnibar')}
            >
              <img className="topbar-logo" src="icon.svg" alt="" />
              Secretary
            </span>
            <button
              type="button"
              id="btn-overlay-ai"
              className="topbar-ai-btn"
              onClick={() => window.toggleFloatingChat?.()}
              title={t('editor.aiFloatingBtnTooltip', 'Open Secretary AI floating assistant')}
            >
              AI
            </button>
            <button
              ref={initCollapsedMetaButton}
              type="button"
              id="btn-overlay-toggle-meta"
              className="overlay-meta-btn"
              onClick={() => window.toggleMetadataCollapse?.()}
              title={t('editor.editInfo', 'Edit Info')}
            >
              <span className="overlay-meta-btn-text">{t('editor.metaInfoLabel', 'Info')}</span>
              <span className="overlay-meta-btn-icon" id="edit-meta-chevron">
                ▾
              </span>
            </button>
          </div>

          <span className="edit-meta-title-preview" id="edit-meta-title-preview" style={{ flex: 1 }} />
          <span ref={initHiddenDisplay} id="edit-meta-proposal-indicator" className="meta-proposal-indicator" />
          <span id="overlay-save-indicator" className="save-indicator" style={{ flexShrink: 0 }} />
        </div>

        <div
          className="overlay-header-actions"
          style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            ref={initHiddenDisplay}
            type="button"
            id="overlay-edit-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.enterOverlayEditMode?.()}
            title={t('editor.editNoteTooltip', 'Edit note')}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>

          <button
            ref={initHiddenDisplay}
            type="button"
            id="overlay-delete-note-btn"
            className="topbar-icon-btn overlay-icon-btn overlay-icon-btn--danger"
            onClick={() => window.deleteCurrentNote?.()}
            title={t('editor.deleteNoteTooltip', 'Delete note')}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>

          <button
            ref={initHiddenDisplay}
            type="button"
            id="overlay-validate-note-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.DailyReviewController?.markCurrentNoteAsReviewed?.()}
            title={t('dailyreview.markReviewedTooltip', 'Validate note')}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span className="validate-note-label" />
          </button>

          <button
            type="button"
            id="overlay-share-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.openNoteShareModal?.()}
            title={t('share.openShareTooltip', 'Share note (Slack, Teams, Email)')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          </button>

          <button
            type="button"
            id="overlay-history-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.openNoteHistoryModal?.()}
            title={t('history.openHistoryTooltip', 'View revision history')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 14 14" />
              <path d="M4 12a8 8 0 0 1 8-8" />
            </svg>
          </button>

          <button
            ref={initHiddenDisplay}
            type="button"
            id="overlay-newwindow-btn"
            className="topbar-icon-btn overlay-icon-btn"
            onClick={() => window.openNoteInNewWindow?.()}
            title={t('editor.openInNewWindowTooltip', 'Open in new window')}
          >
            <svg
              width="15"
              height="15"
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
            id="overlay-close-note-btn"
            className="topbar-icon-btn overlay-icon-btn overlay-icon-btn--close"
            onClick={() => window.closeNoteOverlay?.(true)}
            title={t('editor.closeTooltip', 'Close (ESC)')}
          >
            <svg
              width="16"
              height="16"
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
    </div>
  );
}
