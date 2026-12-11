import React, { useCallback } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';

/**
 * React Overlay Chrome portaling into Todo Edit Overlay actions bar (#todo-edit-actions-bar).
 * Uses a one-time callback ref for #todo-edit-delete-btn whose inline `display` is toggled
 * externally by `app-todos-board.js`, preventing React re-renders on language switch
 * from overwriting imperative visibility state.
 */
export function OverlayChrome(): React.ReactElement {
  const { t } = useI18n();

  const initHiddenDisplay = useCallback((el: HTMLElement | null) => {
    if (el && !el.dataset.reactDisplayInit) {
      el.dataset.reactDisplayInit = '1';
      el.style.display = 'none';
    }
  }, []);

  return (
    <PortalSlot targetId="todo-edit-actions-bar" clearOnMount>
      <>
        <div
          className="todo-edit-actions-left"
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <button
            ref={initHiddenDisplay}
            type="button"
            id="todo-edit-delete-btn"
            className="btn btn-danger-soft todo-btn-danger"
            onClick={() => window.deleteTodoFromOverlay?.()}
            title={t('todo.deleteTooltip', 'Delete this todo')}
          >
            <span className="ui-icon-wrap">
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
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </span>{' '}
            <span>{t('todo.delete', 'Delete')}</span>
          </button>

          <button
            type="button"
            id="todo-edit-merge-btn"
            className="btn btn-secondary"
            onClick={() => window.openTodoMergePanel?.()}
            title={t('todo.mergeButtonTooltip', 'Merge this task with another task')}
          >
            <span className="ui-icon-wrap">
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
                <path d="M16 3h5v5" />
                <path d="M8 3H3v5" />
                <path d="M12 21v-8" />
                <path d="m9 16 3 3 3-3" />
                <path d="M4 8l5 5" />
                <path d="M20 8l-5 5" />
              </svg>
            </span>{' '}
            <span>{t('todo.mergeButton', 'Merge')}</span>
          </button>
        </div>

        <div className="todo-edit-actions-right" data-react-todo-overlay-actions="true">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.requestCloseTodoOverlay?.()}
            title={t('todo.cancelChangesTooltip', 'Cancel changes and close modal')}
          >
            {t('todo.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            onClick={() => window.saveTodoFromOverlay?.()}
            title={t('todo.saveTodoTooltip', 'Save changes and close modal')}
          >
            {t('todo.save', 'Save')}
          </button>
        </div>
      </>
    </PortalSlot>
  );
}
