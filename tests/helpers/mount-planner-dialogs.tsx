import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';

export function mountPlannerDialogsForTest(): () => void {
  resetPlannerDialogsStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-planner-dialogs-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(PlannerDialogsHost));
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetPlannerDialogsStore();
    delete window.__secretaryPlannerDialogsBridge;
  };
}
