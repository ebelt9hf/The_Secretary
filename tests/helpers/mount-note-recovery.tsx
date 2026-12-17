import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NoteRecoveryModalsHost } from '../../src/components/note-editor/NoteEditorModalsContent';
import { resetNoteEditorModalsStore } from '../../src/store/noteEditorModalsStore';

export function mountNoteRecoveryModalsForTest(): () => void {
  resetNoteEditorModalsStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-note-recovery-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(NoteRecoveryModalsHost));
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetNoteEditorModalsStore();
    delete window.__secretaryNoteEditorModalsBridge;
  };
}
