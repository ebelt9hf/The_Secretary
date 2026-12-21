import './load-app-state.js';
import React, { act } from 'react';
import './install-secretary-ui.js';
import { createRoot, type Root } from 'react-dom/client';
import { DailyReviewOverlay } from '../../src/components/daily-review/DailyReviewOverlay';
import { NoteEditorOverlay } from '../../src/components/note-editor/NoteEditorOverlay';
import { resetDailyReviewStore } from '../../src/store/dailyReviewStore';
import { resetNoteEditorHostStore } from '../../src/store/noteEditorHostStore';
import { resetNoteInspectorStore } from '../../src/store/noteInspectorStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface MountDailyReviewOptions {
  withNoteEditor?: boolean;
}

export function mountDailyReviewForTest(
  options: MountDailyReviewOptions = {},
): { act: typeof act; unmount: () => void } {
  const { withNoteEditor = false } = options;
  resetDailyReviewStore();
  if (withNoteEditor) {
    resetNoteEditorHostStore();
    resetNoteInspectorStore();
  }

  const host = document.createElement('div');
  host.setAttribute('data-test-daily-review-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(DailyReviewOverlay),
        withNoteEditor ? React.createElement(NoteEditorOverlay) : null,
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
      resetDailyReviewStore();
      delete window.__secretaryDailyReviewBridge;
      if (withNoteEditor) {
        resetNoteEditorHostStore();
        resetNoteInspectorStore();
        delete window.__secretaryNoteEditorBridge;
        delete window.__secretaryNoteInspectorBridge;
      }
    },
  };
}
