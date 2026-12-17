import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OmnibarModal } from '../../src/components/OmnibarUI';
import { resetOmnibarStore } from '../../src/store/omnibarStore';

export function mountOmnibarForTest(): () => void {
  resetOmnibarStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-omnibar-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(OmnibarModal));
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetOmnibarStore();
    delete window.__secretaryOmnibarBridge;
  };
}
