import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { TodosOverlaysHost } from '../../src/components/board/TodosOverlaysHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';
import { resetTodosOverlaysStore } from '../../src/store/todosOverlaysStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountWorkspaceBoardForTest(
  options: { withTodosOverlays?: boolean } = {},
): () => void {
  const withTodosOverlays = Boolean(options.withTodosOverlays);
  resetWorkspaceBoardStore();
  if (withTodosOverlays) resetTodosOverlaysStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-workspace-board-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      withTodosOverlays
        ? React.createElement(
            React.Fragment,
            null,
            React.createElement(WorkspaceBoardHost),
            React.createElement(TodosOverlaysHost),
          )
        : React.createElement(WorkspaceBoardHost),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetWorkspaceBoardStore();
    delete window.__secretaryWorkspaceBoardBridge;
    if (withTodosOverlays) {
      resetTodosOverlaysStore();
      delete window.__secretaryTodosOverlaysBridge;
    }
  };
}
