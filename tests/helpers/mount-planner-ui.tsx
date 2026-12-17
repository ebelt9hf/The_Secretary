import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PlannerPanel } from '../../src/components/PlannerPanel';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { PlannerContextMenu } from '../../src/components/PlannerContextMenu';
import { resetPlannerStore } from '../../src/store/plannerStore';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';
import { resetPlannerContextMenuStore } from '../../src/store/plannerContextMenuStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountPlannerUIForTest(): () => void {
  resetPlannerStore();
  resetPlannerDialogsStore();
  resetPlannerContextMenuStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-planner-ui-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(PlannerPanel),
        React.createElement(PlannerDialogsHost),
        React.createElement(PlannerContextMenu),
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetPlannerStore();
    resetPlannerDialogsStore();
    resetPlannerContextMenuStore();
    delete window.__secretaryPlannerBridge;
    delete window.__secretaryPlannerDialogsBridge;
    delete window.__secretaryPlannerContextMenuBridge;
  };
}
