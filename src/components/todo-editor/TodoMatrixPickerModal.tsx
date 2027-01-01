import React, { useLayoutEffect, useRef } from 'react';
import { OverlayCloseButton, OverlayPanel } from '../ui/OverlayPrimitives';
import { useI18n } from '../../bridge/useI18n';
import {
  CalendarIcon,
  MapPinIcon,
  MessageSquareIcon,
  SlashCircleIcon,
  ZapIcon,
} from '../ui/Icons';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import {
  registerMatrixPickerCanvas,
  registerMatrixPickerOverlayElement,
  useTodoMatrixPickerState,
} from '../../store/todosOverlaysStore';
import { TodoOverlayHost } from './TodoOverlayHost';

/**
 * Interactive Single-Todo Eisenhower Matrix Picker modal (#todo-matrix-picker-overlay).
 * Open while `overlaysRepository.get('todoMatrixPicker')` is true; the dot's position comes from the
 * todo editor store, which js/app-todos-board.js updates while the user drags.
 */
export function TodoMatrixPickerModal(): React.ReactElement | null {
  const { t } = useI18n();
  const isOpen = overlaysRepository.useValue('todoMatrixPicker');
  const picker = useTodoMatrixPickerState();
  const canvasRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    registerMatrixPickerCanvas(canvasRef.current);
    return () => {
      registerMatrixPickerCanvas(null);
    };
  }, []);
  const hasPosition = picker.x !== null && picker.y !== null;
  const coordsText = hasPosition
    ? `${picker.quadrant} (${picker.actionTitle}) — ${t('todo.urgency', 'Urgency')}: ${(100 - (picker.x ?? 0)).toFixed(0)}%, ${t('todo.important', 'Importance')}: ${(100 - (picker.y ?? 0)).toFixed(0)}%`
    : '';

  return (
    <TodoOverlayHost
      id="todo-matrix-picker-overlay"
      hostRef={registerMatrixPickerOverlayElement}
      className={isOpen ? 'eisenhower-quadrant-overlay-backdrop visible' : 'eisenhower-quadrant-overlay-backdrop'}
      style={{ display: isOpen ? 'flex' : 'none', zIndex: isOpen ? '9999' : '2000' }}
      ariaLabelledBy="todo-matrix-picker-title"
      isOpen={isOpen}
      onBackdropClick={() => window.closeSingleTodoMatrixPicker?.()}
    >
      <OverlayPanel
        className="todo-matrix-picker-panel"
        dataAttrs={{ 'data-react-todo-matrix-picker': 'true' }}
      >
      <div className="overlay-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="ui-icon-wrap" style={{ color: 'var(--accent-text)' }}>
            <MapPinIcon size={18} />
          </span>
          <h3 style={{ margin: 0, fontSize: 'var(--font-size-body)', fontWeight: 700 }} id="todo-matrix-picker-title">
            {t('todo.positionInMatrix', 'Position in Eisenhower Matrix')}
          </h3>
        </div>
        <OverlayCloseButton
          onClick={() => window.closeSingleTodoMatrixPicker?.()}
          i18nTitle="common.closeTooltip"
          title={t('common.closeTooltip', 'Close matrix picker')}
        />
      </div>

      <div className="overlay-body todo-matrix-picker-body">
        <div
          ref={canvasRef}
          className="todo-matrix-picker-canvas"
          id="todo-matrix-picker-canvas"
          onPointerDown={(e) => window.startSingleTodoMatrixPickerDrag?.(e.nativeEvent)}
        >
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
              color: 'var(--color-danger-text)',
              fontWeight: 700,
              fontSize: 'var(--font-size-caption)',
              pointerEvents: 'none',
            }}
          >
            <ZapIcon size={13} /> {`Q1 - ${t('todo.q1Short', 'Do First')}`}
          </div>
          <div
            id="mp-q2-label"
            style={{
              position: 'absolute',
              top: '10px',
              right: '12px',
              color: 'var(--color-warning-text)',
              fontWeight: 700,
              fontSize: 'var(--font-size-caption)',
              pointerEvents: 'none',
            }}
          >
            <CalendarIcon size={13} /> {`Q2 - ${t('todo.q2Short', 'Schedule')}`}
          </div>
          <div
            id="mp-q3-label"
            style={{
              position: 'absolute',
              bottom: '10px',
              left: '12px',
              color: '#6366f1',
              fontWeight: 700,
              fontSize: 'var(--font-size-caption)',
              pointerEvents: 'none',
            }}
          >
            <MessageSquareIcon size={13} /> {`Q3 - ${t('todo.q3Short', 'Delegate')}`}
          </div>
          <div
            id="mp-q4-label"
            style={{
              position: 'absolute',
              bottom: '10px',
              right: '12px',
              color: '#14b8a6',
              fontWeight: 700,
              fontSize: 'var(--font-size-caption)',
              pointerEvents: 'none',
            }}
          >
            <SlashCircleIcon size={13} /> {`Q4 - ${t('todo.q4Short', 'Eliminate')}`}
          </div>
          <div
            key={picker.snapCount}
            id="todo-matrix-picker-dot"
            className={picker.isSnapped ? 'matrix-picker-dot snapped' : 'matrix-picker-dot'}
            style={{
              ...(hasPosition
                ? { left: `${(picker.x ?? 0).toFixed(1)}%`, top: `${(picker.y ?? 0).toFixed(1)}%` }
                : {}),
              ...(picker.color ? { color: picker.color } : {}),
              position: 'absolute',
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--card-bg, #1e293b)',
              border: '1.5px solid currentColor',
              borderRadius: 'var(--radius-full)',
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
                background: picker.color || 'currentColor',
              }}
            />
            <span
              id="todo-matrix-picker-label"
              style={{
                fontSize: 'var(--font-size-small)',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                maxWidth: '180px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: 'var(--text, #f8fafc)',
              }}
            >
              {picker.label}
            </span>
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
              fontSize: 'var(--font-size-ui)',
              color: 'var(--text-muted, #94a3b8)',
              fontWeight: 500,
            }}
          >
            {coordsText}
          </div>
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
      </OverlayPanel>
    </TodoOverlayHost>
  );
}
