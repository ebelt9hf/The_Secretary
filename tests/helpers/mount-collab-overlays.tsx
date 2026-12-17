import React from 'react';
import { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { TeamPanel } from '../../src/components/TeamPanel';
import { CollabDetailsContent } from '../../src/components/collab/CollabDetailsContent';
import { CollabOverlaysHost } from '../../src/components/collab/CollabOverlaysHost';
import { resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';
import { resetCollabStore } from '../../src/store/collabStore';

export function mountTeamPanelForTest(): () => void {
  resetCollabStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-team-panel-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(TeamPanel));
  });
  const panel = document.getElementById('team-panel');
  if (panel) panel.style.display = 'flex';

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetCollabStore();
    delete window.__secretaryCollabBridge;
  };
}

export function mountCollabOverlaysForTest(): () => void {
  resetCollabOverlaysStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-collab-overlays-host', 'true');
  document.body.appendChild(host);

  const detailsTarget = document.getElementById('collab-details-modal-content');

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(CollabOverlaysHost),
        detailsTarget ? createPortal(React.createElement(CollabDetailsContent), detailsTarget) : null,
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetCollabOverlaysStore();
    delete window.__secretaryCollabOverlaysBridge;
  };
}
