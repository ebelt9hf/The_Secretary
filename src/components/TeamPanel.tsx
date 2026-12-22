import React, { useEffect } from 'react';
import { useActiveTab } from '../store/navigationStore';
import { CollabMeView } from './collab/CollabMeView';
import { CollabOrgView } from './collab/CollabOrgView';
import { CollabRegisterView } from './collab/CollabRegisterView';
import {
  registerCollabLayoutHostElement,
  registerTeamPanelElement,
  useCollabState,
} from '../store/collabStore';

/**
 * React Team, Workstreams & Decisions Panel shell portaling into #team-panel.
 * Renders React Org, Me, and Registry views via collabStoreBridge.
 */
export function TeamPanel(): React.ReactElement {
  const collab = useCollabState();
  const activeTab = useActiveTab();
  const isTeamTab = activeTab === 'decisions' || activeTab === 'team';

  useEffect(() => {
    if (isTeamTab) {
      window.renderTeamPanel?.();
    }
  }, []);

  return (
    <div
      id="team-panel"
      ref={registerTeamPanelElement}
      className="team-panel"
      style={{
        display: isTeamTab ? 'flex' : 'none',
        padding: '1rem',
        flex: '1',
        overflow: 'hidden',
      }}
    >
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
          ref={registerCollabLayoutHostElement}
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
