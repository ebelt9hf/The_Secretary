import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TodosOverlaysHost } from '../../src/components/board/TodosOverlaysHost';
import { resetTodosOverlaysStore } from '../../src/store/todosOverlaysStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountTodosOverlaysForTest(): () => void {
  resetTodosOverlaysStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-todos-overlays-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(TodosOverlaysHost));
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetTodosOverlaysStore();
    delete window.__secretaryTodosOverlaysBridge;
  };
}
