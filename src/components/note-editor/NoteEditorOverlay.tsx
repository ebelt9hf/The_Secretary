import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useI18n } from '../../bridge/useI18n';
import { CalendarIcon } from '../ui/Icons';
import {
  getNoteEditorHost,
  setNestedNoteState,
  setNoteEditorAiControls,
  setNoteEditorHost,
  setNoteImageStripItems,
  useNestedNoteState,
  useNoteEditorHost,
} from '../../store/noteEditorHostStore';
import type { NoteEditorHost } from '../../types/secretary';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import { NoteEditorHeader } from './NoteEditorHeader';
import { NoteEditorMetadata } from './NoteEditorMetadata';
import { NoteEditorBanners } from './NoteEditorBanners';
import { NoteEditorToolbar } from './NoteEditorToolbar';
import { NoteEditorBody } from './NoteEditorBody';
import { NoteInspectorPanel } from './NoteInspectorPanel';
import { OverlayPanel } from '../ui/OverlayPrimitives';

const NOTE_OVERLAY_BASE_STYLE: React.CSSProperties = {
  position: 'fixed',
  inset: '0',
  background: 'rgba(0,0,0,.45)',
  alignItems: 'stretch',
  justifyContent: 'center',
};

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
  const nestedNote = useNestedNoteState();
  const nestedBodyRef = useRef<HTMLDivElement | null>(null);
  const isViewMode = noteEditorRepository.useValue('isViewMode');
  const isExternalLocked = noteEditorRepository.useValue('isExternalLocked');
  const isBusy = noteEditorRepository.useValue('isBusy');
  const isPanelFaded = noteEditorRepository.useValue('isPanelFaded');

  useLayoutEffect(() => {
    window.bindNoteEditorDomEvents?.();
    window._setupEditorToolbarFocusListeners?.();
  }, []);

  useEffect(() => {
    if (!nestedNote.visible || nestedNote.loading || nestedNote.error || !nestedBodyRef.current) return;
    window.renderLatexInElement?.(nestedBodyRef.current);
    nestedBodyRef.current.scrollTop = 0;
  }, [nestedNote.visible, nestedNote.loading, nestedNote.error, nestedNote.bodyHtml]);

  const panelClassName = [isViewMode ? 'overlay-view-mode' : '', isBusy ? 'overlay-busy' : '']
    .filter(Boolean)
    .join(' ');
  const fadedStyle: React.CSSProperties | undefined = isPanelFaded ? { opacity: 0.1 } : undefined;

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
    <OverlayPanel
      className={panelClassName || undefined}
      dataAttrs={{ 'data-react-note-editor': 'true' }}
      style={embeddedPanelStyle || fadedStyle ? { ...embeddedPanelStyle, ...fadedStyle } : undefined}
    >
      <NoteEditorHeader />
      <div className="overlay-main-layout" style={embeddedMainLayoutStyle}>
        <div
          id="note-edit"
          className={isExternalLocked ? 'dr-note-locked-external' : undefined}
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
        <div
          id="nested-note-overlay"
          className={`nested-note-overlay${nestedNote.visible ? ' active' : ''}`}
          style={{ display: nestedNote.visible ? 'flex' : 'none' }}
        >
          <div className="nested-note-header">
            <span className="nested-note-title" id="nested-note-title">
              {nestedNote.title}
            </span>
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
          <div className="nested-note-body" id="nested-note-body" ref={nestedBodyRef}>
            {nestedNote.visible && !nestedNote.loading ? (
              nestedNote.error ? (
                <div style={{ color: 'red', padding: '1rem' }}>{nestedNote.error}</div>
              ) : (
                <>
                  <div
                    className="nested-note-meta-row"
                    style={{
                      marginBottom: '1rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      alignItems: 'center',
                    }}
                  >
                    {nestedNote.date ? (
                      <span
                        className="nested-meta-item"
                        style={{
                          fontSize: '0.8rem',
                          color: 'var(--text-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <CalendarIcon size={12} />
                        <span>{nestedNote.date}</span>
                      </span>
                    ) : null}
                    {nestedNote.tags.map((tag, idx) => (
                      <span
                        key={`${tag.label}-${idx}`}
                        className="tag"
                        style={{
                          background: tag.bg,
                          color: tag.text,
                          fontSize: '0.75rem',
                          padding: '2px 6px',
                          borderRadius: '4px',
                        }}
                      >
                        {tag.label}
                      </span>
                    ))}
                  </div>
                  <div
                    className="md-preview edit-preview-content"
                    dangerouslySetInnerHTML={{ __html: nestedNote.bodyHtml }}
                  />
                </>
              )
            ) : null}
          </div>
        </div>

        {/* Right side panel for related notes and other sidecar content */}
        <NoteInspectorPanel />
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
  const isOpen = overlaysRepository.useValue('noteEdit');
  const zIndex = noteEditorRepository.useValue('overlayZIndex');

  useLayoutEffect(() => {
    window.__secretaryNoteEditorBridge = {
      setHost: (nextHost: NoteEditorHost) => {
        flushSync(() => {
          setNoteEditorHost(nextHost);
        });
      },
      getHost: getNoteEditorHost,
      syncAiControls: setNoteEditorAiControls,
      syncNestedNote: setNestedNoteState,
      syncImageStrip: setNoteImageStripItems,
      flush: () => flushSync(() => {}),
    };

    return () => {
      delete window.__secretaryNoteEditorBridge;
    };
  }, []);

  const targetId = host !== 'overlay' ? (HOST_TARGET_IDS[host] || 'dr-note-review-editor-container') : null;
  const [, forceHostSync] = useState(0);
  const embeddedTarget =
    targetId && typeof document !== 'undefined' ? document.getElementById(targetId) : null;

  useLayoutEffect(() => {
    if (!targetId || typeof document === 'undefined') return;
    const el = document.getElementById(targetId);
    if (el && el !== embeddedTarget) {
      forceHostSync((n) => n + 1);
    }
  }, [targetId, embeddedTarget]);

  const content = <NoteEditorContent key={host} isEmbedded={host !== 'overlay'} />;

  return (
    <>
      {typeof document !== 'undefined' && document.body
        ? createPortal(
            <div
              id="note-edit-overlay"
              className={isOpen ? 'note-edit-overlay active' : 'note-edit-overlay'}
              style={{ ...NOTE_OVERLAY_BASE_STYLE, display: isOpen ? 'flex' : 'none', zIndex: zIndex || 1000 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-title"
              onClick={(e) => window.overlayBackdropClick?.(e.nativeEvent)}
            >
              {host === 'overlay' ? content : null}
            </div>,
            document.body,
          )
        : null}
      {host !== 'overlay' && embeddedTarget ? createPortal(content, embeddedTarget) : null}
    </>
  );
}
