import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { TeamPanel } from '../../src/components/TeamPanel';
import { resetCollabStore } from '../../src/store/collabStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - TeamPanel portals .react-team-panel-shell and the childless .collab-team-layout leaf host
 *      (#collab-team-layout-host) into #team-panel, registering window.__secretaryCollabBridge in
 *      useLayoutEffect.
 *    - Calling bridge.syncView('registry' | 'org' | 'me') synchronously updates data-collab-view and
 *      returns #collab-team-layout-host so renderOrgView/renderMeView/renderRegisterView can mount without
 *      destroying React's root.
 * 2. Regression Target:
 *    - Fails if bridge registration breaks, if #collab-team-layout-host is missing or non-empty in JSX,
 *      or if syncView fails to update data-collab-view.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for TeamPanel (paired with live Playwright tests in tests/e2e/react-team-panel.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up store, DOM, and window bindings in afterEach.
 */

describe('TeamPanel React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetCollabStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetCollabStore();
    delete window.__secretaryCollabBridge;
    delete window.renderTeamPanel;
    document.body.innerHTML = '';
  });

  it('portals persistent TeamPanel shell and returns #collab-team-layout-host across view switches', () => {
    const renderTeamPanel = vi.fn();
    window.renderTeamPanel = renderTeamPanel;

    render(<TeamPanel />);

    const panel = document.getElementById('team-panel');
    expect(panel?.style.display).toBe('none');
    expect(renderTeamPanel).not.toHaveBeenCalled();
    const shell = panel?.querySelector('[data-react-team-panel="true"]') as HTMLElement | null;
    expect(shell).not.toBeNull();
    expect(shell?.getAttribute('data-collab-view')).toBe('org');

    let returnedHost: HTMLElement | null = null;
    act(() => {
      returnedHost = window.__secretaryCollabBridge?.syncView('registry') || null;
    });

    const host = document.getElementById('collab-team-layout-host');
    expect(returnedHost).toBe(host);
    expect(host?.classList.contains('collab-team-layout')).toBe(true);
    expect(host?.children.length).toBe(0);
    expect(shell?.getAttribute('data-collab-view')).toBe('registry');

    act(() => {
      returnedHost = window.__secretaryCollabBridge?.syncView('me') || null;
    });
    expect(returnedHost).toBe(host);
    expect(shell?.getAttribute('data-collab-view')).toBe('me');
  });
});
