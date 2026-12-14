import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { notifyToast } from '../../hooks/useSecretaryUI';
import type { PlannerDynamicModalPayload } from '../../types/secretary';
import { CloseIcon } from '../ui/Icons';

interface PlannerDynamicModalProps {
  payload: PlannerDynamicModalPayload & { requestId: number };
  onClose: () => void;
}

/**
 * React shell replacing legacy `openPlannerModal(...)` DOM creation (`#planner-dynamic-modal`).
 * Populates title and body imperatively once per open request so rich planner widgets
 * (tag editors, collaborator pickers, recurrence popover) inside `#pe-*` remain intact.
 */
export function PlannerDynamicModal({
  payload,
  onClose,
}: PlannerDynamicModalProps): React.ReactElement {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const cleanedRef = useRef(false);

  const runCleanup = (overlayEl: HTMLElement | null = overlayRef.current): void => {
    if (cleanedRef.current) return;
    cleanedRef.current = true;
    payload.onCleanup?.(overlayEl);
  };

  const cleanupAndClose = (): void => {
    runCleanup(overlayRef.current);
    onClose();
  };

  useLayoutEffect(() => {
    cleanedRef.current = false;
    const overlayEl = overlayRef.current;
    if (titleRef.current) {
      titleRef.current.innerHTML = payload.titleHtml;
    }
    if (bodyRef.current) {
      bodyRef.current.innerHTML = payload.bodyHtml;
    }

    return () => {
      runCleanup(overlayEl);
    };
  }, [payload]);

  useEffect(() => {
    const handleKeyDown = async (event: KeyboardEvent): Promise<void> => {
      if (event.key !== 'Escape') return;
      const overlay = overlayRef.current;
      if (!overlay || document.getElementById('planner-dynamic-modal') !== overlay) return;
      if (document.querySelector('.tag-suggest-dropdown')) return;

      if (typeof payload.onBackdropClick === 'function') {
        try {
          const handled = await payload.onBackdropClick();
          if (handled !== false) {
            cleanupAndClose();
            return;
          }
        } catch (err) {
          console.warn('Error during planner escape handling:', err);
        }
      }
      cleanupAndClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [payload]);

  const handleCancelClick = async (): Promise<void> => {
    if (typeof payload.onCancel === 'function') {
      try {
        await payload.onCancel();
      } catch (err) {
        console.warn('Error during planner modal cancel:', err);
      }
    }
    cleanupAndClose();
  };

  const handleSaveClick = async (): Promise<void> => {
    if (typeof payload.onSave !== 'function') {
      cleanupAndClose();
      return;
    }
    try {
      const ok = await payload.onSave();
      if (ok !== false) {
        cleanupAndClose();
      }
    } catch (err) {
      notifyToast((err as Error)?.message || String(err), true);
    }
  };

  const handleOverlayClick = async (event: React.MouseEvent<HTMLDivElement>): Promise<void> => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    if (event.target === overlay) {
      if (typeof payload.onBackdropClick === 'function') {
        try {
          const handled = await payload.onBackdropClick();
          if (handled !== false) {
            cleanupAndClose();
            return;
          }
        } catch (err) {
          console.warn('Error during planner backdrop click handling:', err);
        }
      }
      cleanupAndClose();
      return;
    }

    const target = event.target as Node | null;
    if (!target) return;

    const pairs: Array<[string, string]> = [
      ['pe-note-combobox-wrap', 'pe-note-selector-list'],
      ['pe-linked-notes-search-wrap', 'pe-linked-notes-list'],
      ['pe-linked-todos-search-wrap', 'pe-linked-todos-list'],
      ['pe-todo-search-wrap', 'pe-todo-dropdown'],
    ];
    pairs.forEach(([wrapId, listId]) => {
      const wrap = document.getElementById(wrapId);
      if (wrap && !wrap.contains(target)) {
        const list = document.getElementById(listId);
        if (list) list.style.display = 'none';
      }
    });
  };

  return (
    <div
      ref={overlayRef}
      id="planner-dynamic-modal"
      className="modal-overlay active"
      data-react-planner-dynamic-modal="true"
      style={{ zIndex: payload.zIndex ?? 2100 }}
      onClick={(event) => {
        void handleOverlayClick(event);
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        style={{ maxHeight: '90vh', overflowY: 'auto' }}
      >
        <button
          type="button"
          className="planner-modal-close-btn"
          title={t('common.closeTooltip', 'Close dialog')}
          aria-label={t('common.closeTooltip', 'Close dialog')}
          onClick={() => {
            void handleCancelClick();
          }}
        >
          <CloseIcon size={14} />
        </button>

        <h2 ref={titleRef} />
        <div ref={bodyRef} />

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            title={t('editor.cancelTooltip', 'Close menu')}
            onClick={() => {
              void handleCancelClick();
            }}
          >
            {t('editor.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-save"
            title={t('planner.saveModalTooltip', 'Save block changes')}
            onClick={() => {
              void handleSaveClick();
            }}
          >
            {t('todo.save', 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
