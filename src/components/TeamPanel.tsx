import React, { useEffect, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { PortalSlot } from './PortalSlot';
import { CollabMeView } from './collab/CollabMeView';
import { CollabOrgView } from './collab/CollabOrgView';
import type {
  CollabMeViewState,
  CollabOrgViewState,
  CollabViewMode,
} from '../types/secretary';
import {
  getCollabStateSnapshot,
  syncCollabMeViewStore,
  syncCollabOrgViewStore,
  syncCollabViewStore,
  useCollabState,
} from '../store/collabStore';

function clearImperativeHostIfTransitioningToReact(): void {
  const prev = getCollabStateSnapshot();
  if (!prev.meViewState && !prev.orgViewState) {
    const host = document.getElementById('collab-team-layout-host');
    if (host) {
      host.innerHTML = '';
    }
  }
}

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

function syncCollabMeWithFlush(state: CollabMeViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabMeViewStore(state);
    });
  } catch {
    syncCollabMeViewStore(state);
  }
}

function syncCollabOrgWithFlush(state: CollabOrgViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabOrgViewStore(state);
    });
  } catch {
    syncCollabOrgViewStore(state);
  }
}

/**
 * React Team, Workstreams & Decisions Panel shell portaling into #team-panel.
 * Renders React Org and Me views when synced via __secretaryCollabBridge, while
 * keeping #collab-team-layout-host childless in Registry mode until renderRegisterView migrates.
 */
export function TeamPanel(): React.ReactElement {
  const collab = useCollabState();

  useLayoutEffect(() => {
    window.__secretaryCollabBridge = {
      syncView: syncCollabWithFlush,
      syncMeView: syncCollabMeWithFlush,
      syncOrgView: syncCollabOrgWithFlush,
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
        >
          {collab.activeView === 'org' && collab.orgViewState ? (
            <CollabOrgView state={collab.orgViewState} />
          ) : null}
          {collab.activeView === 'me' && collab.meViewState ? (
            <CollabMeView state={collab.meViewState} />
          ) : null}
        </div>
      </div>
    </PortalSlot>
  );
}
