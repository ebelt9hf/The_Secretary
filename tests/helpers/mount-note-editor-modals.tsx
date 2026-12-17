import React, { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import {
  NoteHistoryListContent,
  NoteRecoveryModalsHost,
  TemplatePickerGridContent,
} from '../../src/components/note-editor/NoteEditorModalsContent';
import { resetNoteEditorModalsStore } from '../../src/store/noteEditorModalsStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountNoteEditorModalsForTest(): { act: typeof act; unmount: () => void } {
  resetNoteEditorModalsStore();

  const templateGridTarget = document.getElementById('template-picker-grid');
  if (templateGridTarget) templateGridTarget.innerHTML = '';
  const historyListTarget = document.getElementById('note-history-list');
  if (historyListTarget) historyListTarget.innerHTML = '';

  const host = document.createElement('div');
  host.setAttribute('data-test-note-editor-modals-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      <>
        <NoteRecoveryModalsHost />
        {templateGridTarget ? createPortal(<TemplatePickerGridContent />, templateGridTarget) : null}
        {historyListTarget ? createPortal(<NoteHistoryListContent />, historyListTarget) : null}
      </>,
    );
  });

  return {
    act,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host.remove();
      resetNoteEditorModalsStore();
      delete window.__secretaryNoteEditorModalsBridge;
    },
  };
}
