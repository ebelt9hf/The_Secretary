import React, { useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';
import {
  getNoteEditorHost,
  setNoteEditorAiControls,
  setNoteEditorHost,
  useNoteEditorHost,
} from '../../store/noteEditorHostStore';
import type { NoteEditorHost } from '../../types/secretary';
import { initHiddenDisplay } from './noteEditorCallbacks';
import { NoteEditorHeader } from './NoteEditorHeader';
import { NoteEditorMetadata } from './NoteEditorMetadata';
import { NoteEditorBanners } from './NoteEditorBanners';
import { NoteEditorToolbar } from './NoteEditorToolbar';
import { NoteEditorBody } from './NoteEditorBody';
import { OverlayPanel } from '../ui/OverlayPrimitives';

const HOST_TARGET_IDS: Record<NoteEditorHost, string> = {
  overlay: 'note-edit-overlay',
  'daily-review-step3': 'dr-note-review-editor-container',
  'daily-review-step5': 'dr-step5-editor-container',
};

interface NoteEditorContentProps {
  isEmbedded: boolean;
}

function NoteEditorContent({ isEmbedded }: NoteEditorContentProps): React.ReactElement {
  const { t } = useI18n();

  useLayoutEffect(() => {
    window.bindNoteEditorDomEvents?.();
    window._setupEditorToolbarFocusListeners?.();
  }, []);

  const embeddedPanelStyle: React.CSSProperties | undefined = isEmbedded
    ? {
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 auto',
        minHeight: 0,
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: 0,
        borderRadius: 0,
        boxShadow: 'none',
        border: 'none',
        animation: 'none',
      }
    : undefined;

  const embeddedMainLayoutStyle: React.CSSProperties | undefined = isEmbedded
    ? {
        display: 'flex',
        flex: '1 1 auto',
        minHeight: 0,
        width: '100%',
      }
    : undefined;

  return (
    <OverlayPanel dataAttrs={{ 'data-react-note-editor': 'true' }} style={embeddedPanelStyle}>
      <NoteEditorHeader />
      <div className="overlay-main-layout" style={embeddedMainLayoutStyle}>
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
    </OverlayPanel>
  );
}

/**
 * Full React Note Editor Overlay supporting dynamic portal switching between `#note-edit-overlay`
 * and Daily Review embedded containers (`#dr-note-review-editor-container`,
 * `#dr-step5-editor-container`) without breaking React event delegation.
 */
export function NoteEditorOverlay(): React.ReactElement {
  const host = useNoteEditorHost();

  useLayoutEffect(() => {
    window.__secretaryNoteEditorBridge = {
      setHost: (nextHost: NoteEditorHost) => {
        flushSync(() => {
          setNoteEditorHost(nextHost);
        });
      },
      getHost: getNoteEditorHost,
      syncAiControls: setNoteEditorAiControls,
    };

    return () => {
      delete window.__secretaryNoteEditorBridge;
    };
  }, []);

  const targetId = HOST_TARGET_IDS[host] || 'note-edit-overlay';

  return (
    <PortalSlot targetId={targetId} clearOnMount>
      <NoteEditorContent key={host} isEmbedded={host !== 'overlay'} />
    </PortalSlot>
  );
}
