import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NotesSubRow } from '../../src/components/NotesSubRow';
import { FilterBar } from '../../src/components/FilterBar';
import { resetNotesToolbarStore } from '../../src/store/notesToolbarStore';
import './load-app-state.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountNotesToolbarForTest(): () => void {
  resetNotesToolbarStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-notes-toolbar-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(NotesSubRow),
        React.createElement(FilterBar),
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetNotesToolbarStore();
    delete window.__secretaryNotesToolbarBridge;
  };
}
