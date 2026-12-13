import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { CheckIcon, CloseIcon, InfoCircleIcon } from './ui/Icons';
import {
  closeInlineCorrectionMenu,
  openInlineCorrectionMenu,
  useInlineCorrectionMenuState,
} from '../store/inlineCorrectionMenuStore';

/**
 * Floating action menu for `.inline-addition-simple` blocks in note AI checks.
 * Portals `.inline-correction-popup-menu` into `document.body` while open and registers
 * `window.__secretaryInlineCorrectionMenuBridge` for `js/app-llm.js`.
 */
export function InlineCorrectionMenu(): React.ReactElement | null {
  const state = useInlineCorrectionMenuState();
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    window.__secretaryInlineCorrectionMenuBridge = {
      open: openInlineCorrectionMenu,
      close: closeInlineCorrectionMenu,
    };

    return () => {
      delete window.__secretaryInlineCorrectionMenuBridge;
    };
  }, []);

  useEffect(() => {
    if (!state.visible || typeof document === 'undefined') return undefined;

    const handleDocClick = (event: MouseEvent): void => {
      if (menuRef.current && event.target instanceof Node && !menuRef.current.contains(event.target)) {
        closeInlineCorrectionMenu();
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closeInlineCorrectionMenu();
      }
    };

    const timer = window.setTimeout(() => {
      document.addEventListener('click', handleDocClick);
      document.addEventListener('keydown', handleKeyDown);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', handleDocClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [state.visible]);

  if (!state.visible || typeof document === 'undefined' || !document.body) {
    return null;
  }

  return createPortal(
    <div
      ref={menuRef}
      className="inline-correction-popup-menu"
      data-react-inline-correction-menu="true"
      style={{
        position: 'absolute',
        zIndex: 3000,
        top: `${Math.round(state.top)}px`,
        left: `${Math.round(state.left)}px`,
      }}
    >
      <div className="inline-correction-popup-content">
        {state.annotation ? (
          <div className="inline-correction-popup-annotation">
            <InfoCircleIcon size={13} style={{ flexShrink: 0, marginRight: '4px', verticalAlign: 'middle' }} />
            <span>{state.annotation}</span>
          </div>
        ) : null}
        <div className="inline-correction-popup-actions">
          <button
            type="button"
            className="inline-correction-btn inline-correction-accept"
            title={t('llm.acceptCorrection', 'Accept correction')}
            onClick={(event) => {
              event.stopPropagation();
              window.applyInlineCorrectionFromMenu?.(state.cardIdx);
            }}
          >
            <CheckIcon size={12} style={{ marginRight: '3px', verticalAlign: 'middle' }} />
            {t('llm.accept', 'Accept')}
          </button>
          <button
            type="button"
            className="inline-correction-btn inline-correction-reject"
            title={t('llm.rejectCorrection', 'Reject correction')}
            onClick={(event) => {
              event.stopPropagation();
              window.rejectInlineCorrectionFromMenu?.(state.cardIdx);
            }}
          >
            <CloseIcon size={12} style={{ marginRight: '3px', verticalAlign: 'middle' }} />
            {t('llm.reject', 'Reject')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
