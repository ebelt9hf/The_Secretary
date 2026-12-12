import React, { useCallback } from 'react';
import { PortalSlot } from '../PortalSlot';
import { useI18n } from '../../bridge/useI18n';

/**
 * Interactive Single-Todo Eisenhower Matrix Picker modal (#todo-matrix-picker-overlay).
 */
export function TodoMatrixPickerModal(): React.ReactElement {
  const { t } = useI18n();

  const initPickerLabel = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactTextInit) {
      el.dataset.reactTextInit = '1';
      el.textContent = 'Task';
    }
  }, []);

  return (
    <PortalSlot targetId="todo-matrix-picker-overlay" clearOnMount>
      <div
        className="overlay-panel todo-matrix-picker-panel"
        data-react-todo-matrix-picker="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="overlay-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="ui-icon-wrap" style={{ color: 'var(--accent)' }}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </span>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }} id="todo-matrix-picker-title">
              {t('todo.positionInMatrix', 'Position in Eisenhower Matrix')}
            </h3>
          </div>
          <button
            type="button"
            className="overlay-close-btn"
            onClick={() => window.closeSingleTodoMatrixPicker?.()}
            data-i18n-title="common.closeTooltip"
            title={t('common.closeTooltip', 'Close matrix picker')}
          >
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
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="overlay-body todo-matrix-picker-body">
          <div className="todo-matrix-picker-canvas" id="todo-matrix-picker-canvas">
            <svg
              width="100%"
              height="100%"
              style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="mp-q1" cx="25%" cy="25%" r="65%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.04" />
                </radialGradient>
                <radialGradient id="mp-q2" cx="75%" cy="25%" r="65%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.04" />
                </radialGradient>
                <radialGradient id="mp-q3" cx="25%" cy="75%" r="65%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.04" />
                </radialGradient>
                <radialGradient id="mp-q4" cx="75%" cy="75%" r="65%">
                  <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.04" />
                </radialGradient>
              </defs>
              <rect x="0" y="0" width="50%" height="50%" fill="url(#mp-q1)" />
              <rect x="50%" y="0" width="50%" height="50%" fill="url(#mp-q2)" />
              <rect x="0" y="50%" width="50%" height="50%" fill="url(#mp-q3)" />
              <rect x="50%" y="50%" width="50%" height="50%" fill="url(#mp-q4)" />
              <line
                x1="50%"
                y1="0"
                x2="50%"
                y2="100%"
                stroke="var(--card-border)"
                strokeWidth="1.5"
                opacity="0.6"
              />
              <line
                x1="0"
                y1="50%"
                x2="100%"
                y2="50%"
                stroke="var(--card-border)"
                strokeWidth="1.5"
                opacity="0.6"
              />
            </svg>
            <div
              id="mp-q1-label"
              style={{
                position: 'absolute',
                top: '10px',
                left: '12px',
                color: '#ef4444',
                fontWeight: 700,
                fontSize: '0.75rem',
                pointerEvents: 'none',
              }}
            >
              {`Q1 - ${t('todo.q1Short', 'Do First')}`}
            </div>
            <div
              id="mp-q2-label"
              style={{
                position: 'absolute',
                top: '10px',
                right: '12px',
                color: '#f59e0b',
                fontWeight: 700,
                fontSize: '0.75rem',
                pointerEvents: 'none',
              }}
            >
              {`Q2 - ${t('todo.q2Short', 'Schedule')}`}
            </div>
            <div
              id="mp-q3-label"
              style={{
                position: 'absolute',
                bottom: '10px',
                left: '12px',
                color: '#6366f1',
                fontWeight: 700,
                fontSize: '0.75rem',
                pointerEvents: 'none',
              }}
            >
              {`Q3 - ${t('todo.q3Short', 'Delegate')}`}
            </div>
            <div
              id="mp-q4-label"
              style={{
                position: 'absolute',
                bottom: '10px',
                right: '12px',
                color: '#14b8a6',
                fontWeight: 700,
                fontSize: '0.75rem',
                pointerEvents: 'none',
              }}
            >
              {`Q4 - ${t('todo.q4Short', 'Eliminate')}`}
            </div>
            <div
              id="todo-matrix-picker-dot"
              className="matrix-picker-dot"
              style={{
                position: 'absolute',
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--card-bg, #1e293b)',
                border: '1.5px solid currentColor',
                borderRadius: '20px',
                padding: '4px 10px 4px 6px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                cursor: 'grab',
                pointerEvents: 'none',
                zIndex: 5,
              }}
            >
              <span
                id="todo-matrix-picker-bullet"
                style={{
                  display: 'inline-block',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: 'currentColor',
                }}
              />
              <span
                id="todo-matrix-picker-label"
                ref={initPickerLabel}
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  maxWidth: '180px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: 'var(--text, #f8fafc)',
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '12px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div
              id="todo-matrix-picker-coords-text"
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted, #94a3b8)',
                fontWeight: 500,
              }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                id="todo-matrix-picker-cancel-btn"
                onClick={() => window.closeSingleTodoMatrixPicker?.()}
                data-i18n="todo.cancel"
                data-i18n-title="todo.cancelMatrixPickerTooltip"
                title={t(
                  'todo.cancelMatrixPickerTooltip',
                  'Cancel position changes and close matrix picker',
                )}
              >
                {t('todo.cancel', 'Cancel')}
              </button>
              <button
                type="button"
                className="btn btn-save"
                id="todo-matrix-picker-confirm-btn"
                onClick={() => window.confirmSingleTodoMatrixPicker?.()}
                data-i18n="todo.applyPosition"
                data-i18n-title="todo.applyPositionTooltip"
                title={t('todo.applyPositionTooltip', 'Apply position and Eisenhower quadrant')}
              >
                {t('todo.applyPosition', 'Apply Position')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </PortalSlot>
  );
}
