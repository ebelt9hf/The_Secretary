import React, { useLayoutEffect, useRef } from 'react';
import { getActiveWindow } from '../services/dialogWindows';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import {
  cancelUncertaintyPopoverHide,
  closeUncertaintyPopover,
  openUncertaintyPopover,
  registerUncertaintyPopoverElement,
  scheduleUncertaintyPopoverHide,
  useUncertaintyPopoverState,
} from '../store/uncertaintyPopoverStore';
import { AlertTriangleIcon } from './ui/Icons';

/**
 * Floating hover card for `.inline-uncertain-text` spans in Perfect Note proposals.
 * Portals `#uncertainty-hover-popover` into `document.body` and registers
 * `window.__secretaryUncertaintyPopoverBridge` for `js/app-llm-refactor.js`.
 */
export function UncertaintyHoverPopover(): React.ReactElement | null {
  const state = useUncertaintyPopoverState();
  const { t } = useI18n();
  const docRef = useRef<Document>(document);
  if (state.visible) docRef.current = getActiveWindow().document;

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  const acceptLabel = t('dailyreview.acceptInference', 'Accept');
  const revertLabel = t('dailyreview.revertInference', 'Revert');
  const titleLabel = t('dailyreview.uncertainDetail', 'Inferred or uncertain content');
  const hasOriginal =
    Boolean(state.originalText) &&
    state.originalText !== 'omitted' &&
    state.originalText !== 'null';

  return createPortal(
    <div
      ref={registerUncertaintyPopoverElement}
      id="uncertainty-hover-popover"
      className="uncertainty-hover-card"
      data-react-uncertainty-popover="true"
      style={{
        display: state.visible ? 'flex' : 'none',
        top: `${Math.round(state.top)}px`,
        left: `${Math.round(state.left)}px`,
      }}
      onMouseEnter={cancelUncertaintyPopoverHide}
      onMouseLeave={() => scheduleUncertaintyPopoverHide(250)}
    >
      {state.visible && (
        <>
          <div className="uncertainty-hover-header">
            <span className="uncertainty-hover-icon"><AlertTriangleIcon size={14} /></span>
            <span className="uncertainty-hover-title">{titleLabel}</span>
          </div>
          <div className="uncertainty-hover-body">
            <div className="uncertainty-hover-reason">{state.reason}</div>
            {hasOriginal && (
              <div className="uncertainty-hover-orig">
                <strong>{t('dailyreview.rawNoteLabel', 'Raw note:')}</strong>{' '}
                <em>{`"${state.originalText}"`}</em>
              </div>
            )}
          </div>
          <div className="uncertainty-hover-actions">
            <button
              type="button"
              className="btn btn-secondary btn-uncertain-revert"
              onClick={(e) => {
                e.stopPropagation();
                window.revertInlineUncertainty?.(window._activeUncertainSpan);
              }}
              title={t(
                'dailyreview.revertInferenceTooltip',
                'Revert to the original text from the raw note',
              )}
            >
              {`✕ ${revertLabel}`}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-uncertain-accept"
              onClick={(e) => {
                e.stopPropagation();
                window.acceptInlineUncertainty?.(window._activeUncertainSpan);
              }}
              title={t(
                'dailyreview.acceptInferenceTooltip',
                'Accept this inferred detail into the note',
              )}
            >
              {`✓ ${acceptLabel}`}
            </button>
          </div>
        </>
      )}
    </div>,
    docRef.current.body,
  );
}
