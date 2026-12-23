import React from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { useWindowManager } from '../hooks/useWindowManager';
import { registerWindowControlsRefs } from '../store/appChromeStore';

/**
 * Custom Windows/Linux window controls portaled directly into `document.body`
 * so `#screen-main.active ~ .win-controls` and `:has(#screen-main.active)` selectors
 * in `css/app-misc.css` continue matching identically.
 */
export function WindowControls(): React.ReactPortal | null {
  const { isMaximized, surfaceTone, minimize, toggleMaximize, close } = useWindowManager();
  const { t } = useI18n();

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  const minimizeLabel = t('window.minimize', 'Minimize window');
  const maxKey = isMaximized ? 'window.restore' : 'window.maximize';
  const maximizeLabel = t(maxKey, isMaximized ? 'Restore window' : 'Maximize window');
  const closeLabel = t('window.close', 'Close window');
  const surfaceClass = surfaceTone === 'dark' ? 'on-dark-header' : 'on-light-surface';

  return createPortal(
    <div
      ref={(el) => registerWindowControlsRefs({ controlsEl: el })}
      id="win-controls"
      className={`win-controls ${surfaceClass}${isMaximized ? ' is-maximized' : ''}`}
    >
      <button
        ref={(el) => registerWindowControlsRefs({ minBtn: el })}
        type="button"
        className="win-ctrl-btn"
        id="win-min"
        title={minimizeLabel}
        data-i18n-title="window.minimize"
        aria-label={minimizeLabel}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          minimize();
        }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <rect x="0" y="4.5" width="10" height="1" fill="currentColor" />
        </svg>
      </button>
      <button
        ref={(el) => registerWindowControlsRefs({ maxBtn: el })}
        type="button"
        className="win-ctrl-btn"
        id="win-max"
        title={maximizeLabel}
        data-i18n-title={maxKey}
        aria-label={maximizeLabel}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleMaximize();
        }}
      >
        <svg className="icon-max" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <rect
            x="0.5"
            y="0.5"
            width="9"
            height="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>
        <svg
          className="icon-restore"
          width="10"
          height="10"
          viewBox="0 0 10 10"
          aria-hidden="true"
        >
          <rect
            x="0.5"
            y="2.5"
            width="7"
            height="7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M2.5 2.5 V0.5 H9.5 V7.5 H7.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>
      </button>
      <button
        ref={(el) => registerWindowControlsRefs({ closeBtn: el })}
        type="button"
        className="win-ctrl-btn win-ctrl-close"
        id="win-close"
        title={closeLabel}
        data-i18n-title="window.close"
        aria-label={closeLabel}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          close();
        }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M0.5 0.5 L9.5 9.5 M9.5 0.5 L0.5 9.5" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      </button>
    </div>,
    document.body,
  );
}
