import React, { act } from 'react';
import './install-secretary-ui.js';
import { createRoot, type Root } from 'react-dom/client';
import { UncertaintyHoverPopover } from '../../src/components/UncertaintyHoverPopover';
import { RefactorModals } from '../../src/components/modals/RefactorModals';
import { resetUncertaintyPopoverStore } from '../../src/store/uncertaintyPopoverStore';
import { resetRefactorModalStore } from '../../src/store/refactorModalStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountUncertaintyHoverPopoverForTest(): { act: typeof act; unmount: () => void } {
  resetUncertaintyPopoverStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-uncertainty-popover-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(UncertaintyHoverPopover));
  });

  return {
    act,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host.remove();
      resetUncertaintyPopoverStore();
      delete window.__secretaryUncertaintyPopoverBridge;
    },
  };
}

export function mountRefactorModalsForTest(): { act: typeof act; unmount: () => void } {
  resetRefactorModalStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-refactor-modals-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(RefactorModals));
  });

  return {
    act,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host.remove();
      resetRefactorModalStore();
      delete window.__secretaryRefactorModalBridge;
    },
  };
}
