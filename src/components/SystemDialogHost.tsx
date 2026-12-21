import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../bridge/useI18n';
import {
  type ActiveDialogRequest,
  openAlertDialog,
  openChoiceDialog,
  openConfirmDialog,
  openPromptDialog,
  openUnsavedChangesDialog,
  resolveActiveDialog,
  useActiveDialog,
} from '../store/dialogStore';
import { useEscapeToClose } from '../hooks/useEscapeToClose';

interface SystemDialogInnerProps {
  dialog: ActiveDialogRequest;
}

function SystemDialogInner({ dialog }: SystemDialogInnerProps): React.ReactElement {
  const { t } = useI18n();
  const [promptValue, setPromptValue] = useState(
    dialog.kind === 'prompt' ? dialog.defaultValue : '',
  );
  const promptValueRef = useRef(promptValue);
  promptValueRef.current = promptValue;

  const resolvedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  const settle = (value?: boolean | string | null) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    resolveActiveDialog(value, dialog.id);
  };

  const handleCancel = () => {
    if (dialog.kind === 'confirm') {
      settle(false);
    } else if (dialog.kind === 'prompt' || dialog.kind === 'choice') {
      settle(null);
    } else if (dialog.kind === 'unsavedChanges') {
      settle('cancel');
    } else {
      settle(undefined);
    }
  };

  const handleConfirm = () => {
    if (dialog.kind === 'confirm') {
      settle(true);
    } else if (dialog.kind === 'prompt') {
      settle(promptValueRef.current);
    } else if (dialog.kind === 'unsavedChanges') {
      settle('save');
    } else if (dialog.kind === 'choice') {
      settle(dialog.choices[0]?.value);
    } else {
      settle(undefined);
    }
  };

  useEffect(() => {
    if (dialog.kind === 'prompt') {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else {
      primaryBtnRef.current?.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        if (e.target instanceof HTMLButtonElement) {
          return;
        }
        e.preventDefault();
        handleConfirm();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
    // Keyed by dialog.id in parent; runs once per dialog mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog.id]);
  useEscapeToClose(handleCancel);

  const { options } = dialog;
  const overlayStyle: React.CSSProperties | undefined = options.zIndex
    ? { zIndex: options.zIndex }
    : undefined;

  const messageText =
    dialog.kind === 'unsavedChanges'
      ? dialog.message || t('confirm.unsavedChangesClose', 'You have unsaved changes. Close this dialog?')
      : dialog.message;

  const cancelLabel =
    dialog.kind === 'unsavedChanges'
      ? options.cancelLabel || t('confirm.keepEditing', 'No, keep editing')
      : options.cancelLabel || t('editor.cancel', 'Cancel');
  const cancelTooltip =
    options.cancelTooltip ||
    options.cancelLabel ||
    (dialog.kind === 'confirm'
      ? t('editor.cancelTooltip', 'Cancel this dialog')
      : dialog.kind === 'unsavedChanges'
        ? t('confirm.keepEditing', 'No, keep editing')
        : t('common.cancelTooltip', 'Cancel'));

  const discardLabel = options.discardLabel || t('confirm.discardAndClose', 'Yes, discard changes');
  const saveLabel = options.saveLabel || t('confirm.saveAndClose', 'Yes, save and close');

  const confirmLabel = options.confirmLabel || t('common.ok', 'OK');
  const confirmTooltip = options.confirmTooltip || options.confirmLabel || t('common.ok', 'Confirm this action');

  const okLabel =
    dialog.kind === 'prompt'
      ? options.okLabel || t('todo.save', 'Save')
      : options.okLabel || t('common.ok', 'OK');
  const okTooltip =
    dialog.kind === 'prompt'
      ? options.okTooltip || t('common.saveTooltip', 'Save')
      : options.okTooltip || t('common.closeTooltip', 'OK');

  return (
    <div
      className="dialog-overlay"
      data-react-dialog="true"
      style={overlayStyle}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCancel();
        }
      }}
    >
      <div className="dialog-box" role="dialog" aria-modal="true">
        {options.title && <h2 className="dialog-title">{options.title}</h2>}
        <div className="dialog-message">{messageText}</div>

        {dialog.kind === 'choice' && (
          <div className="dialog-choices">
            {dialog.choices.map((choice, index) => (
              <button
                key={choice.value}
                ref={index === 0 ? primaryBtnRef : undefined}
                type="button"
                className={`dialog-choice${choice.isDanger ? ' is-danger' : ''}`}
                title={choice.label}
                onClick={() => settle(choice.value)}
              >
                <span className="dialog-choice-label">{choice.label}</span>
                {choice.description && <span className="dialog-choice-description">{choice.description}</span>}
              </button>
            ))}
          </div>
        )}

        {dialog.kind === 'prompt' && (
          <input
            ref={inputRef}
            id="system-dialog-input"
            name="system-dialog-input"
            type="text"
            className="dialog-input"
            value={promptValue}
            title={dialog.message}
            onChange={(e) => setPromptValue(e.target.value)}
          />
        )}

        <div className="dialog-actions">
          {dialog.kind !== 'alert' && (
            <button
              type="button"
              className="btn"
              title={cancelTooltip}
              onClick={handleCancel}
            >
              {cancelLabel}
            </button>
          )}
          {dialog.kind === 'unsavedChanges' ? (
            <>
              <button
                type="button"
                className="btn btn-danger"
                title={discardLabel}
                onClick={() => settle('discard')}
              >
                {discardLabel}
              </button>
              <button
                ref={primaryBtnRef}
                type="button"
                className="btn btn-save"
                title={saveLabel}
                onClick={handleConfirm}
              >
                {saveLabel}
              </button>
            </>
          ) : dialog.kind === 'confirm' ? (
            <button
              ref={primaryBtnRef}
              type="button"
              className={options.isDanger ? 'btn btn-danger' : 'btn btn-save'}
              title={confirmTooltip}
              onClick={handleConfirm}
            >
              {confirmLabel}
            </button>
          ) : dialog.kind === 'choice' ? null : (
            <button
              ref={primaryBtnRef}
              type="button"
              className="btn btn-save"
              title={okTooltip}
              onClick={handleConfirm}
            >
              {okLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * React host for imperative confirmation, prompt, and alert dialogs.
 * Registers `window.__secretaryDialogBridge` so `showConfirmDialog`, `showPromptDialog`,
 * and `showAlertDialog` render through React when mounted.
 */
export function SystemDialogHost(): React.ReactElement | null {
  const activeDialog = useActiveDialog();

  useEffect(() => {
    window.__secretaryDialogBridge = {
      showConfirm: openConfirmDialog,
      showPrompt: openPromptDialog,
      showAlert: openAlertDialog,
      showUnsavedChanges: openUnsavedChangesDialog,
      showChoice: openChoiceDialog,
    };

    return () => {
      delete window.__secretaryDialogBridge;
    };
  }, []);

  if (!activeDialog) return null;
  return <SystemDialogInner key={activeDialog.id} dialog={activeDialog} />;
}
