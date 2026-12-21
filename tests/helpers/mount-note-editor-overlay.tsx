import './load-app-state.js';
import React, { act } from 'react';
import './install-secretary-ui.js';
import { createRoot, type Root } from 'react-dom/client';
import { NoteEditorOverlay } from '../../src/components/note-editor/NoteEditorOverlay';
import { NoteEditorOverlaysHost } from '../../src/components/note-editor/NoteEditorOverlaysHost';
import { resetNoteEditorHostStore } from '../../src/store/noteEditorHostStore';
import { resetNoteInspectorStore } from '../../src/store/noteInspectorStore';
import { resetNoteEditorOverlaysStore } from '../../src/store/noteEditorOverlaysStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface MountNoteEditorOverlayOptions {
  withOverlaysHost?: boolean;
}

export function mountNoteEditorOverlayForTest(
  options: MountNoteEditorOverlayOptions = {},
): { act: typeof act; unmount: () => void } {
  const { withOverlaysHost = false } = options;
  resetNoteEditorHostStore();
  resetNoteInspectorStore();
  if (withOverlaysHost) {
    resetNoteEditorOverlaysStore();
  }

  const host = document.createElement('div');
  host.setAttribute('data-test-note-editor-overlay-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(NoteEditorOverlay),
        withOverlaysHost ? React.createElement(NoteEditorOverlaysHost) : null,
      ),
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
      resetNoteEditorHostStore();
      resetNoteInspectorStore();
      delete window.__secretaryNoteEditorBridge;
      delete window.__secretaryNoteInspectorBridge;
      if (withOverlaysHost) {
        resetNoteEditorOverlaysStore();
        delete window.__secretaryNoteEditorOverlaysBridge;
      }
    },
  };
}
