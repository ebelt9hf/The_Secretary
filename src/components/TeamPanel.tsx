import React, { useCallback, useEffect, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { CollabMeView } from './collab/CollabMeView';
import { CollabOrgView } from './collab/CollabOrgView';
import { CollabRegisterView } from './collab/CollabRegisterView';
import type {
  CollabMeViewState,
  CollabOrgViewState,
  CollabRegisterViewState,
  CollabViewMode,
} from '../types/secretary';
import {
  getCollabStateSnapshot,
  syncCollabMeViewStore,
  syncCollabOrgViewStore,
  syncCollabRegisterViewStore,
  syncCollabViewStore,
  useCollabState,
} from '../store/collabStore';

function clearImperativeHostIfTransitioningToReact(): void {
  const prev = getCollabStateSnapshot();
  if (!prev.meViewState && !prev.orgViewState && !prev.registerViewState) {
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

function syncCollabRegisterWithFlush(state: CollabRegisterViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabRegisterViewStore(state);
    });
  } catch {
    syncCollabRegisterViewStore(state);
  }
}

/**
 * React Team, Workstreams & Decisions Panel shell portaling into #team-panel.
 * Renders React Org, Me, and Registry views when synced via __secretaryCollabBridge.
 */
export function TeamPanel(): React.ReactElement {
  const collab = useCollabState();

  useLayoutEffect(() => {
    window.__secretaryCollabBridge = {
      syncView: syncCollabWithFlush,
      syncMeView: syncCollabMeWithFlush,
      syncOrgView: syncCollabOrgWithFlush,
      syncRegisterView: syncCollabRegisterWithFlush,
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

  const initTeamHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.reactTeamHostInit) return;
    el.dataset.reactTeamHostInit = '1';
    el.style.display = 'none';
    el.style.padding = '1rem';
    el.style.flex = '1';
    el.style.overflow = 'hidden';
  }, []);

  return (
    <div id="team-panel" className="team-panel" ref={initTeamHost}>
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
          {collab.activeView === 'registry' && collab.registerViewState ? (
            <CollabRegisterView state={collab.registerViewState} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
