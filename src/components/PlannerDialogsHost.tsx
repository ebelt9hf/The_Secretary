import React, { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useI18n } from '../bridge/useI18n';
import { InfoCircleIcon, TrashIcon } from './ui/Icons';
import { DialogButton } from './ui/ConfirmModal';
import { ModalHeader } from './ui/ModalPrimitives';
import { ModalBody, ModalFooter } from './ui/Modal';
import {
  closePlannerAutoBalanceStore,
  closePlannerContinueWorkStore,
  closePlannerDynamicModalStore,
  closePlannerMoreDropdownStore,
  closePlannerSeriesModalStore,
  closePlannerShortcutsModalStore,
  hidePlannerProgressDialogStore,
  openPlannerAutoBalanceStore,
  openPlannerContinueWorkStore,
  openPlannerDeleteConfirmStore,
  openPlannerDynamicModalStore,
  openPlannerScopePromptStore,
  openPlannerSeriesModalStore,
  openPlannerShortcutsModalStore,
  type PlannerDeleteConfirmRequest,
  type PlannerScopePromptRequest,
  resolvePlannerDeleteConfirmStore,
  resolvePlannerScopePromptStore,
  showPlannerProgressDialogStore,
  togglePlannerMoreDropdownStore,
  updatePlannerProgressDialogStore,
  usePlannerDialogsState,
} from '../store/plannerDialogsStore';
import { PlannerAutoBalanceModal } from './planner/PlannerAutoBalanceModal';
import { PlannerContinueWorkModal } from './planner/PlannerContinueWorkModal';
import { PlannerDynamicModal } from './planner/PlannerDynamicModal';
import { PlannerMoreDropdown } from './planner/PlannerMoreDropdown';
import { PlannerSeriesModal } from './planner/PlannerSeriesModal';
import type { PlannerDynamicModalPayload, PlannerScopeChoice } from '../types/secretary';

function ScopePromptDialog({ req }: { req: PlannerScopePromptRequest }): React.ReactElement {
  const { t } = useI18n();
  const onlyBtnRef = useRef<HTMLButtonElement | null>(null);
  const settledRef = useRef(false);

  const settle = (value: PlannerScopeChoice | null): void => {
    if (settledRef.current) return;
    settledRef.current = true;
    resolvePlannerScopePromptStore(value, req.id);
  };

  useEffect(() => {
    onlyBtnRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        settle(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [req.id]);

  const btnClass = req.isDelete ? 'btn btn-danger' : 'btn btn-save';
  const scopeTooltip = t('planner.scopeSelectTooltip', 'Apply action to this recurrence scope');

  return (
    <div
      className="dialog-overlay"
      data-react-planner-scope-dialog="true"
      style={{ zIndex: 99999 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) settle(null);
      }}
    >
      <div
        className="dialog-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="planner-scope-dialog-title"
        style={{ width: '450px' }}
      >
        <h3 id="planner-scope-dialog-title" style={{ margin: '0 0 10px 0', color: 'var(--accent)' }}>
          {req.title}
        </h3>
        <div className="dialog-message">{req.message}</div>
        <div className="dialog-actions" style={{ flexDirection: 'column', gap: '8px' }}>
          <button
            ref={onlyBtnRef}
            type="button"
            className={btnClass}
            style={{ width: '100%' }}
            title={scopeTooltip}
            onClick={() => settle('only')}
          >
            {req.isDelete
              ? t('planner.deleteOnlyThis', 'Delete this bloc only')
              : t('planner.editOnlyThis', 'Edit this bloc only')}
          </button>
          <button
            type="button"
            className={btnClass}
            style={{ width: '100%' }}
            title={scopeTooltip}
            onClick={() => settle('following')}
          >
            {req.isDelete
              ? t('planner.deleteThisAndFollowing', 'Delete this and following')
              : t('planner.editThisAndFollowing', 'Edit this and following')}
          </button>
          <button
            type="button"
            className={btnClass}
            style={{ width: '100%' }}
            title={scopeTooltip}
            onClick={() => settle('all')}
          >
            {req.isDelete
              ? t('planner.deleteAllInSeries', 'Delete all in series')
              : t('planner.editAllInSeries', 'Edit all in series')}
          </button>
          <button
            type="button"
            className="btn"
            style={{ width: '100%' }}
            title={t('common.cancelTooltip', 'Cancel and close')}
            onClick={() => settle(null)}
          >
            {t('editor.cancel', 'Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

function DeleteConfirmDialog({ req }: { req: PlannerDeleteConfirmRequest }): React.ReactElement {
  const { t } = useI18n();
  const [deleteBlocNote, setDeleteBlocNote] = useState(false);
  const deleteNoteRef = useRef(deleteBlocNote);
  deleteNoteRef.current = deleteBlocNote;
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const settledRef = useRef(false);

  const settle = (confirmed: boolean): void => {
    if (settledRef.current) return;
    settledRef.current = true;
    resolvePlannerDeleteConfirmStore(
      {
        confirmed,
        deleteBlocNote: Boolean(confirmed && req.noteTitle && deleteNoteRef.current),
      },
      req.id,
    );
  };

  useEffect(() => {
    confirmBtnRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        settle(false);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        settle(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [req.id]);

  return (
    <div
      className="dialog-overlay"
      data-react-planner-delete-dialog="true"
      style={{ zIndex: 99999 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) settle(false);
      }}
    >
      <div className="dialog-box" role="dialog" aria-modal="true" aria-labelledby="planner-delete-dialog-msg">
        <div id="planner-delete-dialog-msg" className="dialog-message">
          {req.message}
        </div>
        {req.noteTitle ? (
          <label
            htmlFor="planner-delete-note-checkbox"
            title={t('planner.deleteBlocNoteTooltip', 'Also delete the linked note file from disk')}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              marginTop: '0.55rem',
              fontSize: '0.82rem',
              color: 'var(--text)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              id="planner-delete-note-checkbox"
              name="planner-delete-note-checkbox"
              checked={deleteBlocNote}
              onChange={(event) => setDeleteBlocNote(event.target.checked)}
              style={{ marginTop: '0.15rem' }}
            />
            <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span>{t('planner.deleteBlocNoteCheckbox', 'Also delete the bloc note from disk')}</span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {t('planner.deleteBlocNoteHint', 'Note: {title}', { title: req.noteTitle })}
              </span>
            </span>
          </label>
        ) : null}
        <div className="dialog-actions">
          <DialogButton
            variant="secondary"
            labelKey="editor.cancel"
            label="Cancel"
            tooltipKey="common.cancelTooltip"
            tooltip="Cancel and close"
            onClick={() => settle(false)}
          />
          <button
            ref={confirmBtnRef}
            type="button"
            className="btn btn-danger"
            title={t('planner.confirmDeleteTooltip', 'Confirm deleting the selected calendar block')}
            onClick={() => settle(true)}
          >
            <TrashIcon size={13} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
            <span>{t('common.delete', 'Delete')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function PlannerShortcutsDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  const { t } = useI18n();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const shortcuts: Array<{ label: string; keys: string }> = [
    { label: t('planner.shortcutToday', 'Navigation Today'), keys: 'T' },
    { label: t('planner.shortcutWeek', 'Week View'), keys: 'W' },
    { label: t('planner.shortcut3Days', '3-Day View'), keys: '3' },
    { label: t('planner.shortcut5Days', '5-Day View'), keys: '5' },
    { label: t('planner.shortcutNewEvent', 'New Event'), keys: 'N' },
    { label: t('planner.shortcutUndo', 'Undo'), keys: 'Cmd + Z' },
    { label: t('planner.shortcutRedo', 'Redo'), keys: 'Cmd + Shift + Z' },
    { label: t('planner.shortcutCopyPaste', 'Copy / Paste'), keys: 'Cmd+C / Cmd+V' },
    { label: t('planner.shortcutDeleteEvent', 'Delete Event'), keys: 'Delete / Backspace' },
    { label: t('planner.shortcutJumpToNow', 'Jump to Now'), keys: 'J' },
  ];

  return (
    <div
      className="modal-overlay active"
      data-react-planner-shortcuts-modal="true"
      style={{ display: 'flex', zIndex: 9999 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="planner-shortcuts-modal-title"
        style={{ maxWidth: '480px', width: '90%' }}
      >
        <ModalHeader
          title={t('planner.shortcutsTitle', 'Keyboard Shortcuts')}
          titleId="planner-shortcuts-modal-title"
          icon={<InfoCircleIcon size={16} />}
          onClose={onClose}
          closeTitle={t('common.closeTooltip', 'Close dialog')}
        />
        <ModalBody>
          <div className="planner-shortcuts-grid">
            {shortcuts.map((item) => (
              <div key={item.keys} className="planner-shortcut-item">
                <span>{item.label}</span>
                <span className="planner-shortcut-key">{item.keys}</span>
              </div>
            ))}
          </div>
        </ModalBody>
        <ModalFooter alignEnd>
          <DialogButton
            variant="secondary"
            labelKey="common.close"
            label="Close"
            tooltipKey="common.closeTooltip"
            tooltip="Close dialog"
            onClick={onClose}
          />
        </ModalFooter>
      </div>
    </div>
  );
}

/**
 * Unified React host for Planner progress overlays, recurrence scope prompts,
 * delete confirmations, and keyboard shortcuts modal.
 * Registers `window.__secretaryPlannerDialogsBridge`.
 */
export function PlannerDialogsHost(): React.ReactElement | null {
  const state = usePlannerDialogsState();

  useEffect(() => {
    const openDynamicWithFlush = (payload: PlannerDynamicModalPayload): void => {
      try {
        flushSync(() => {
          openPlannerDynamicModalStore(payload);
        });
      } catch {
        openPlannerDynamicModalStore(payload);
      }
    };

    const closeDynamicWithFlush = (): void => {
      try {
        flushSync(() => {
          closePlannerDynamicModalStore();
        });
      } catch {
        closePlannerDynamicModalStore();
      }
    };

    window.__secretaryPlannerDialogsBridge = {
      showProgress: showPlannerProgressDialogStore,
      updateProgress: updatePlannerProgressDialogStore,
      hideProgress: hidePlannerProgressDialogStore,
      openScopePrompt: openPlannerScopePromptStore,
      openDeleteConfirm: openPlannerDeleteConfirmStore,
      openShortcuts: openPlannerShortcutsModalStore,
      closeShortcuts: closePlannerShortcutsModalStore,
      openAutoBalance: openPlannerAutoBalanceStore,
      closeAutoBalance: closePlannerAutoBalanceStore,
      toggleMoreDropdown: togglePlannerMoreDropdownStore,
      closeMoreDropdown: closePlannerMoreDropdownStore,
      openContinueWork: openPlannerContinueWorkStore,
      closeContinueWork: closePlannerContinueWorkStore,
      openSeriesModal: openPlannerSeriesModalStore,
      closeSeriesModal: closePlannerSeriesModalStore,
      openDynamicModal: openDynamicWithFlush,
      closeDynamicModal: closeDynamicWithFlush,
    };

    return () => {
      delete window.__secretaryPlannerDialogsBridge;
    };
  }, []);

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  const hasAny =
    state.progress.visible ||
    Boolean(state.scopePrompt) ||
    Boolean(state.deleteConfirm) ||
    state.shortcutsOpen ||
    Boolean(state.autoBalance) ||
    Boolean(state.moreDropdown) ||
    Boolean(state.continueWork) ||
    Boolean(state.seriesModal) ||
    Boolean(state.dynamicModal);

  if (!hasAny) {
    return null;
  }

  return createPortal(
    <>
      {state.progress.visible ? (
        <div
          className="dialog-overlay planner-progress-overlay"
          data-react-planner-progress="true"
          style={{ zIndex: 99999 }}
        >
          <div className="dialog-box planner-progress-dialog" role="dialog" aria-modal="true">
            <div className="planner-progress-spinner" aria-hidden="true" />
            <div className="planner-progress-title">{state.progress.title}</div>
            <div className="planner-progress-message">{state.progress.message}</div>
            <div className="planner-progress-bar-container">
              <div
                className="planner-progress-bar-fill"
                style={{ width: `${state.progress.percentage}%` }}
              />
            </div>
            <div
              className="planner-progress-percent"
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--accent, #4f46e5)',
                textAlign: 'right',
                marginTop: '2px',
              }}
            >
              {state.progress.percentage}%
            </div>
            <div
              className="planner-progress-detail"
              style={{ display: state.progress.detail ? 'block' : 'none' }}
            >
              {state.progress.detail}
            </div>
          </div>
        </div>
      ) : null}
      {state.scopePrompt ? (
        <ScopePromptDialog key={state.scopePrompt.id} req={state.scopePrompt} />
      ) : null}
      {state.deleteConfirm ? (
        <DeleteConfirmDialog key={state.deleteConfirm.id} req={state.deleteConfirm} />
      ) : null}
      {state.shortcutsOpen ? (
        <PlannerShortcutsDialog onClose={closePlannerShortcutsModalStore} />
      ) : null}
      {state.autoBalance ? (
        <PlannerAutoBalanceModal
          key={state.autoBalance.requestId}
          payload={state.autoBalance}
          onClose={closePlannerAutoBalanceStore}
        />
      ) : null}
      {state.moreDropdown ? (
        <PlannerMoreDropdown
          dropdown={state.moreDropdown}
          onClose={closePlannerMoreDropdownStore}
        />
      ) : null}
      {state.continueWork ? (
        <PlannerContinueWorkModal
          key={state.continueWork.requestId}
          payload={state.continueWork}
          onClose={closePlannerContinueWorkStore}
        />
      ) : null}
      {state.seriesModal ? (
        <PlannerSeriesModal
          key={state.seriesModal.requestId}
          payload={state.seriesModal}
          onClose={closePlannerSeriesModalStore}
        />
      ) : null}
      {state.dynamicModal ? (
        <PlannerDynamicModal
          key={state.dynamicModal.requestId}
          payload={state.dynamicModal}
          onClose={closePlannerDynamicModalStore}
        />
      ) : null}
    </>,
    document.body,
  );
}
