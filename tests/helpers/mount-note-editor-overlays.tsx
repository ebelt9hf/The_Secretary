import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NoteEditorOverlaysHost } from '../../src/components/note-editor/NoteEditorOverlaysHost';
import { resetNoteEditorOverlaysStore } from '../../src/store/noteEditorOverlaysStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountNoteEditorOverlaysForTest(): () => void {
  resetNoteEditorOverlaysStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-note-editor-overlays-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(NoteEditorOverlaysHost));
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetNoteEditorOverlaysStore();
    delete window.__secretaryNoteEditorOverlaysBridge;
  };
}
