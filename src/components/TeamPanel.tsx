import React, { useEffect, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { PortalSlot } from './PortalSlot';
import type { CollabViewMode } from '../types/secretary';
import { syncCollabViewStore, useCollabState } from '../store/collabStore';

function syncCollabWithFlush(view: CollabViewMode): HTMLElement | null {
  try {
    flushSync(() => {
      syncCollabViewStore(view);
    });
  } catch {
    syncCollabViewStore(view);
  }
  return document.getElementById('collab-team-layout-host');
}

/**
 * React Team, Workstreams & Decisions Panel shell portaling into #team-panel.
 * Keeps #collab-team-layout-host as a clean childless leaf host so
 * renderOrgView / renderMeView / renderRegisterView never collide with React.
 */
export function TeamPanel(): React.ReactElement {
  const collab = useCollabState();

  useLayoutEffect(() => {
    window.__secretaryCollabBridge = {
      syncView: syncCollabWithFlush,
    };

    return () => {
      delete window.__secretaryCollabBridge;
    };
  }, []);

  useEffect(() => {
    const panel = document.getElementById('team-panel');
    if (panel && panel.style.display !== 'none') {
      window.renderTeamPanel?.();
    }
  }, []);

  return (
    <PortalSlot targetId="team-panel" clearOnMount>
      <div
        className="react-team-panel-shell"
        data-react-team-panel="true"
        data-collab-view={collab.activeView}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden',
          width: '100%',
        }}
      >
        <div
          id="collab-team-layout-host"
          className="collab-team-layout"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden',
            width: '100%',
          }}
        />
      </div>
    </PortalSlot>
  );
}
