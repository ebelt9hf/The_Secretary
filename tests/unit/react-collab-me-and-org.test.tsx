import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { TeamPanel } from '../../src/components/TeamPanel';
import { CollabMeView } from '../../src/components/collab/CollabMeView';
import { CollabOrgView } from '../../src/components/collab/CollabOrgView';
import { resetCollabStore } from '../../src/store/collabStore';
import type { CollabMeViewState, CollabOrgViewState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - CollabMeView renders the profile header, mounts the team combobox into #me-team-combobox-mount,
 *      toggles manager authority via #me-is-manager, commits comma-separated tags via #me-tags-input,
 *      and triggers collaborator detail links for manager/peers/directs.
 *    - CollabOrgView renders organization hierarchy trees, team boxes, role badges (Top Leader, Manager,
 *      Director), unassigned colleague bucket, live search highlighting (.org-node-match), zoom controls,
 *      expand/collapse toggles, team settings triggers, and card context menus.
 *    - TeamPanel transitions cleanly across registry -> org -> me -> registry via __secretaryCollabBridge.
 * 2. Regression Target:
 *    - Fails if any Me/Org callback drops its argument, search fails to mark matching nodes, zoom/collapse
 *      controls break, or switching between imperative registry view and React Me/Org views leaves stale DOM.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite covering CollabMeView, CollabOrgView, and TeamPanel view transitions.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM, collabStore, and window bridges in afterEach.
 */

function createMeState(overrides: Partial<CollabMeViewState> = {}): CollabMeViewState {
  return {
    cleanName: 'Alice CEO',
    avatarBg: '#1e3a8a',
    avatarText: '#ffffff',
    currentTeamId: 'team-exec',
    isOtherBucket: false,
    isManagerOfCurrentTeam: true,
    tagsValue: 'VIP, Strategy',
    manager: { id: 'col-board', label: 'Board Chair', modalName: 'Board Chair', isMe: false },
    peers: [{ id: 'col-coo', label: 'Cara COO', modalName: 'Cara COO', isMe: false }],
    directs: [{ id: 'col-vp', label: 'Bob VP', modalName: 'Bob VP', isMe: false }],
    mountTeamCombobox: vi.fn((el: HTMLElement) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mock-team-combo';
      btn.textContent = 'Executive Team';
      el.appendChild(btn);
    }),
    onToggleManager: vi.fn(),
    onTagsChange: vi.fn(),
    onOpenCollaborator: vi.fn(),
    ...overrides,
  };
}

function createOrgState(overrides: Partial<CollabOrgViewState> = {}): CollabOrgViewState {
  return {
    cleanMeName: 'Alice CEO',
    searchQuery: '',
    zoomLevel: 1.0,
    scrollLeft: 0,
    scrollTop: 0,
    hasStoredScrollPosition: false,
    roots: [
      {
        nodeId: 'col-top',
        hasDirects: true,
        isCollapsed: false,
        managedTeam: { id: 'team-exec', displayName: 'Executive Team', leaderLabel: 'Top Boss' },
        card: {
          id: 'col-top',
          isMe: false,
          isVirtualManager: false,
          label: 'Top Boss',
          avatarBg: '#111827',
          avatarText: '#ffffff',
          tags: ['VIP'],
          badgeKind: 'topBoss',
          displayTeamName: 'Executive Team',
        },
        children: [
          {
            nodeId: 'col-vp',
            hasDirects: true,
            isCollapsed: false,
            managedTeam: null,
            card: {
              id: 'col-vp',
              isMe: false,
              isVirtualManager: false,
              label: 'Bob VP',
              avatarBg: '#1d4ed8',
              avatarText: '#ffffff',
              tags: ['Engineering'],
              badgeKind: 'director',
              directorLevel: 2,
              displayTeamName: 'Executive Team',
            },
            children: [
              {
                nodeId: 'me',
                hasDirects: false,
                isCollapsed: false,
                managedTeam: null,
                card: {
                  id: 'me',
                  isMe: true,
                  isVirtualManager: false,
                  label: 'Alice Lead',
                  avatarBg: '#047857',
                  avatarText: '#ffffff',
                  tags: ['Core'],
                  badgeKind: 'manager',
                  displayTeamName: 'Core Team',
                },
                children: [],
              },
            ],
          },
        ],
      },
    ],
    unassigned: {
      count: 1,
      isCollapsed: false,
      colleagues: [
        {
          id: 'col-other',
          isMe: false,
          isVirtualManager: false,
          label: 'Dan Contractor',
          avatarBg: '#6b7280',
          avatarText: '#ffffff',
          tags: ['External'],
          badgeKind: null,
          displayTeamName: 'Other colleagues',
        },
      ],
    },
    onSearchChange: vi.fn(),
    onZoomChange: vi.fn(),
    onScrollChange: vi.fn(),
    onAddColleague: vi.fn(),
    onToggleCollapse: vi.fn(),
    onOpenTeamSettings: vi.fn(),
    onOpenCollaborator: vi.fn(),
    onContextMenu: vi.fn(),
    ...overrides,
  };
}

describe('CollabMeView, CollabOrgView & TeamPanel React Views', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="team-panel" class="team-panel" style="display:flex"></div>`;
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

  it('CollabMeView renders hierarchy links, mounts team combobox, and fires callbacks', () => {
    const meState = createMeState();
    const { container } = render(<CollabMeView state={meState} />);

    expect(container.querySelector('[data-react-collab-me="true"]')).not.toBeNull();
    expect(container.textContent).toContain('Alice CEO');
    expect(meState.mountTeamCombobox).toHaveBeenCalledTimes(1);
    expect(container.querySelector('#me-team-combobox-mount .mock-team-combo')).not.toBeNull();

    const managerCheckbox = container.querySelector('#me-is-manager') as HTMLInputElement;
    expect(managerCheckbox.checked).toBe(true);
    fireEvent.click(managerCheckbox);
    expect(meState.onToggleManager).toHaveBeenCalledWith(false);

    const tagsInput = container.querySelector('#me-tags-input') as HTMLInputElement;
    expect(tagsInput.value).toBe('VIP, Strategy');
    fireEvent.change(tagsInput, { target: { value: 'VIP, Core' } });
    fireEvent.blur(tagsInput);
    expect(meState.onTagsChange).toHaveBeenCalledWith('VIP, Core');

    const linkButtons = Array.from(container.querySelectorAll('.collab-me-person-link'));
    expect(linkButtons).toHaveLength(3);
    fireEvent.click(linkButtons[0]);
    expect(meState.onOpenCollaborator).toHaveBeenCalledWith('Board Chair');
    fireEvent.click(linkButtons[2]);
    expect(meState.onOpenCollaborator).toHaveBeenCalledWith('Bob VP');
  });

  it('CollabMeView disables manager checkbox when assigned to other bucket', () => {
    const meState = createMeState({ isOtherBucket: true, isManagerOfCurrentTeam: false });
    const { container } = render(<CollabMeView state={meState} />);

    const managerCheckbox = container.querySelector('#me-is-manager') as HTMLInputElement;
    expect(managerCheckbox.disabled).toBe(true);
    expect(managerCheckbox.checked).toBe(false);
  });

  it('CollabOrgView renders trees, search matches, zoom controls, team settings, and context menu', () => {
    const orgState = createOrgState();
    const { container } = render(<CollabOrgView state={orgState} />);

    expect(container.querySelector('[data-react-collab-org="true"]')).not.toBeNull();
    expect(container.textContent).toContain('Executive Team');
    expect(container.textContent).toContain('Top Leader');
    expect(container.textContent).toContain('Director (2x)');
    expect(container.textContent).toContain('Dan Contractor');

    // Search highlighting by tag
    const searchInput = container.querySelector('#org-search-input') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'Eng' } });
    expect(orgState.onSearchChange).toHaveBeenCalledWith('eng');
    const vpCard = container.querySelector('[data-colleague-id="col-vp"]') as HTMLElement;
    expect(vpCard.classList.contains('org-node-match')).toBe(true);
    const meCard = container.querySelector('[data-colleague-id="me"]') as HTMLElement;
    expect(meCard.classList.contains('org-node-match')).toBe(false);

    // Zoom controls
    const buttons = Array.from(container.querySelectorAll('.org-topbar button'));
    fireEvent.click(buttons[0]); // Zoom +
    expect(orgState.onZoomChange).toHaveBeenCalledWith(1.1);
    fireEvent.click(buttons[2]); // Fit All
    expect(orgState.onZoomChange).toHaveBeenCalledWith(0.5);
    fireEvent.click(buttons[4]); // Add Colleague
    expect(orgState.onAddColleague).toHaveBeenCalledTimes(1);

    // Expand/collapse node
    const expandBtn = container.querySelector('.org-node-expand-btn') as HTMLElement;
    fireEvent.click(expandBtn);
    expect(orgState.onToggleCollapse).toHaveBeenCalledWith('col-top');

    // Team settings click
    const teamLabel = container.querySelector('.org-team-box-label') as HTMLElement;
    fireEvent.click(teamLabel);
    expect(orgState.onOpenTeamSettings).toHaveBeenCalledWith('team-exec');

    // Collaborator click & context menu (blocked on 'me', allowed on colleagues)
    fireEvent.click(vpCard);
    expect(orgState.onOpenCollaborator).toHaveBeenCalledWith('Bob VP');

    fireEvent.contextMenu(meCard);
    expect(orgState.onContextMenu).not.toHaveBeenCalled();

    fireEvent.contextMenu(vpCard);
    expect(orgState.onContextMenu).toHaveBeenCalledTimes(1);
    expect(orgState.onContextMenu).toHaveBeenCalledWith(expect.anything(), 'Bob VP');
  });

  it('TeamPanel cleanly switches between imperative registry host and React Org/Me views', () => {
    render(<TeamPanel />);
    const bridge = window.__secretaryCollabBridge;
    expect(bridge).toBeDefined();

    const host = bridge!.syncView('registry');
    expect(host).not.toBeNull();
    const imperativeEl = document.createElement('div');
    imperativeEl.id = 'legacy-registry-marker';
    host!.appendChild(imperativeEl);

    act(() => {
      bridge!.syncOrgView(createOrgState());
    });
    expect(host!.querySelector('#legacy-registry-marker')).toBeNull();
    expect(host!.querySelector('[data-react-collab-org="true"]')).not.toBeNull();

    act(() => {
      bridge!.syncMeView(createMeState());
    });
    expect(host!.querySelector('[data-react-collab-org="true"]')).toBeNull();
    expect(host!.querySelector('[data-react-collab-me="true"]')).not.toBeNull();

    act(() => {
      bridge!.syncView('registry');
    });
    expect(host!.querySelector('[data-react-collab-me="true"]')).toBeNull();
    expect(host!.children.length).toBe(0);
  });
});
