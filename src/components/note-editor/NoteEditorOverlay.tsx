import React, { useLayoutEffect } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';
import { initHiddenDisplay } from './noteEditorCallbacks';
import { NoteEditorHeader } from './NoteEditorHeader';
import { NoteEditorMetadata } from './NoteEditorMetadata';
import { NoteEditorBanners } from './NoteEditorBanners';
import { NoteEditorToolbar } from './NoteEditorToolbar';
import { NoteEditorBody } from './NoteEditorBody';

function NoteEditorContent(): React.ReactElement {
  const { t } = useI18n();

  useLayoutEffect(() => {
    window.bindNoteEditorDomEvents?.();
    window._setupEditorToolbarFocusListeners?.();
  }, []);

  return (
    <div
      className="overlay-panel"
      data-react-note-editor="true"
      onClick={(e) => e.stopPropagation()}
    >
      <NoteEditorHeader />
      <div className="overlay-main-layout">
        <div
          id="note-edit"
          style={{
            display: 'flex',
            flex: 1,
            flexDirection: 'column',
            overflow: 'hidden',
            padding: '.8rem 1rem',
          }}
        >
          <NoteEditorMetadata />
          <NoteEditorBanners />
          <NoteEditorToolbar />
          <NoteEditorBody />
        </div>

        {/* Nested note overlay that slides in over the editor */}
        <div ref={initHiddenDisplay} id="nested-note-overlay" className="nested-note-overlay">
          <div className="nested-note-header">
            <span className="nested-note-title" id="nested-note-title" />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-sm nested-note-popout-btn"
                id="nested-note-popout-btn"
                onClick={() => window.popoutNestedNoteToWindow?.()}
                title={t('nestedNote.popOutWindow', 'Open this nested note in a dedicated window')}
              >
                ⧉
              </button>
              <button
                type="button"
                className="nested-note-close-btn"
                id="nested-note-close-btn"
                onClick={() => window.closeNestedNoteOverlay?.()}
                title={t('common.close', 'Close')}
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
          <div className="nested-note-body" id="nested-note-body" />
        </div>

        {/* Right side panel for related notes and other sidecar content */}
        <div ref={initHiddenDisplay} id="overlay-right-panel" className="overlay-right-panel" />
      </div>
    </div>
  );
}

/**
 * Full React Note Editor Overlay portaling into `#note-edit-overlay`.
 * Uses an inner content component so `useLayoutEffect` runs only after portal DOM mounts
 * and binds idempotent DOM listeners on `#edit-textarea`, `#edit-summary`, and `#edit-title`.
 */
export function NoteEditorOverlay(): React.ReactElement {
  return (
    <PortalSlot targetId="note-edit-overlay" clearOnMount>
      <NoteEditorContent />
    </PortalSlot>
  );
}
