import React, { useEffect } from 'react';
import { useI18n } from '../bridge/useI18n';
import { dismissToast, useToastState } from '../store/toastStore';

/**
 * React Toast notification host replacing imperative #toast DOM mutations.
 */
export function ToastContainer(): React.ReactElement {
  const state = useToastState();
  const { t } = useI18n();

  useEffect(() => {
    const legacyEl = document.getElementById('toast');
    if (legacyEl && legacyEl.getAttribute('data-react-toast') !== 'true') {
      legacyEl.remove();
    }
  }, []);

  const handleActionClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const fn = state.actionFn;
    try {
      if (typeof fn === 'function') {
        await fn();
      }
    } catch (err) {
      console.warn(err);
    }
    dismissToast();
  };

  return (
    <div
      id="toast"
      data-react-toast="true"
      className={`toast${state.visible ? ' show' : ''}${state.isError ? ' error' : ''}`}
      role="status"
      aria-live={state.isError ? 'assertive' : 'polite'}
    >
      {state.actionLabel ? (
        <>
          <span style={{ marginRight: '12px' }}>{state.message}</span>
          <button
            type="button"
            className="toast-action-btn"
            title={`${state.actionLabel} — ${t('common.apply', 'Apply')}`}
            onClick={handleActionClick}
          >
            {state.actionLabel}
          </button>
        </>
      ) : (
        state.message
      )}
    </div>
  );
}
