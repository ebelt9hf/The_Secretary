import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { TeamPanel } from '../../src/components/TeamPanel';
import { CollabRegisterView } from '../../src/components/collab/CollabRegisterView';
import { resetCollabStore } from '../../src/store/collabStore';
import type {
  CollabMeViewState,
  CollabOrgViewState,
  CollabRegisterDecisionItem,
  CollabRegisterViewState,
} from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - CollabRegisterView renders the workstream tabs strip (Other + workstreams + New), switches subtabs
 *      across Overview/Decisions/Tasks/Notes/Meetings/AI Copilot, toggles task completion and note
 *      associations, filters decisions live by search/status/manager, switches all 5 decision views
 *      (Cards, Compact, Timeline, Kanban, Analytics), and supports Kanban drag-and-drop & tab reordering.
 *    - TeamPanel transitions cleanly across React-rendered Registry, Org, and Me views via __secretaryCollabBridge.
 * 2. Regression Target:
 *    - Fails if any subtab callback or filter stops working, Kanban drop fails to persist status, task/note
 *      controls drop events, or TeamPanel loses React view state when switching tabs.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for CollabRegisterView and CollabDecisionViews (paired with Playwright
 *      E2E coverage in tests/e2e/react-team-panel.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM, collabStore, and window bridges in afterEach.
 */

function makeSampleDecisions(): CollabRegisterDecisionItem[] {
  return [
    {
      id: 'dec-1',
      text: 'Adopt React architecture across all panels',
      status: 'active',
      authority: 'manager',
      impact: 'high',
      date: '2026-12-10',
      noteTitle: 'Architecture Sync',
      notePath: 'notes/arch.md',
      takenNotes: [{ noteTitle: 'Architecture Sync', notePath: 'notes/arch.md' }],
      rawDecision: { id: 'dec-1', text: 'Adopt React architecture across all panels', status: 'active' },
    },
    {
      id: 'dec-2',
      text: 'Evaluate caching TTL options',
      status: 'proposed',
      authority: 'team',
      impact: 'med',
      date: '2026-12-12',
      takenNotes: [],
      rawDecision: { id: 'dec-2', text: 'Evaluate caching TTL options', status: 'proposed' },
    },
    {
      id: 'dec-3',
      text: 'Legacy polling loop approach',
      status: 'superseded',
      authority: 'team',
      impact: 'low',
      date: '2026-11-20',
      takenNotes: [],
      rawDecision: { id: 'dec-3', text: 'Legacy polling loop approach', status: 'superseded' },
    },
  ];
}

function createRegisterState(
  overrides: Partial<CollabRegisterViewState> = {},
): CollabRegisterViewState {
  const decs = makeSampleDecisions();
  return {
    allMajors: [
      { name: 'Phoenix', isPinned: true, decisionCount: 2 },
      { name: 'Apollo', isPinned: false, decisionCount: 1 },
    ],
    selectedProject: 'Phoenix',
    isOther: false,
    isWorkstreamLoading: false,
    workstreamLoadingName: '',
    activeSubTab: 'decisions',
    prevScrollTop: 0,
    tasks: [
      { id: 'task-1', title: 'Finalize migration specs', completed: false, dueDate: '2026-12-18' },
    ],
    noteCount: 1,
    hasManualNotes: true,
    noteWeekGroups: [
      {
        key: '2026-W50',
        label: 'This week',
        notes: [
          {
            id: 'note-1',
            path: 'notes/arch.md',
            title: 'Architecture Sync',
            date: '2026-12-10',
            summaryHtml: '<p>Agreed on phased rollout.</p>',
            isManuallyAssoc: true,
            groupTag: 'Engineering',
            majorTag: 'Phoenix',
            topicTag: 'Frontend',
          },
        ],
      },
    ],
    upcomingMeetingsCount: 2,
    decisionsTotalCount: decs.length,
    rawProjectDecisions: decs,
    groupedDecisions: decs,
    searchQuery: '',
    statusFilter: 'all',
    authorityFilter: 'all',
    impactFilter: 'all',
    viewMode: 'cards',
    onSelectProject: vi.fn(),
    onReorderWorkstreams: vi.fn(),
    onOpenCreateWorkstream: vi.fn(),
    onSubTabChange: vi.fn(),
    onSearchQueryChange: vi.fn(),
    onStatusFilterChange: vi.fn(),
    onAuthorityFilterChange: vi.fn(),
    onViewModeChange: vi.fn(),
    onOpenNewProposedDecision: vi.fn(),
    onToggleTaskCompleted: vi.fn(),
    onDeassociateTask: vi.fn(),
    onAssociateNote: vi.fn(),
    onClearManualNotes: vi.fn(),
    onOpenNote: vi.fn(),
    onDeassociateNote: vi.fn(),
    onEditDecision: vi.fn(),
    onValidateDecision: vi.fn(),
    onCreateTodoFromDecision: vi.fn(),
    onCopyDecisionLink: vi.fn(),
    onCopyDecisionText: vi.fn(),
    onDeleteDecision: vi.fn(),
    onPersistKanbanStatus: vi.fn(),
    loadWorkstreamHeader: vi.fn(() => ({
      topicName: 'Phoenix',
      isPinned: true,
      isArchived: false,
      onOpenSynthesis: vi.fn(),
      onTogglePin: vi.fn(),
      onToggleArchive: vi.fn(),
      onDelete: vi.fn(),
    })),
    loadWorkstreamOverview: vi.fn(() => ({
      topicName: 'Phoenix',
      summary: 'Ship the new platform.',
      scratchpad: '',
      keyFacts: [],
      milestones: [],
      openThreads: [],
      tagGroups: [],
      matchesEverything: true,
      looseTags: [],
      synthesis: null,
      onSaveSummary: vi.fn(),
      onEditScratchpad: vi.fn(),
      onAddPoint: vi.fn(),
      onEditPoint: vi.fn(),
      onRemovePoint: vi.fn(),
      onOpenTagGroup: vi.fn(),
      onRemoveTagGroup: vi.fn(),
      onRemoveTag: vi.fn(),
      onSynthesisCompleted: vi.fn(),
    })),
    loadWorkstreamMeetings: vi.fn(() => ({
      topicName: 'Phoenix',
      participants: [],
      meetingCount: 0,
      weekGroups: [],
      suggestions: null,
      requestSuggestions: vi.fn(async () => []),
      onRemoveSuggestion: vi.fn(),
      onApplyContext: vi.fn(async () => true),
      onSchedule: vi.fn(),
      onOpenMeeting: vi.fn(),
      onSyncMeeting: vi.fn(),
      onPrepareMeeting: vi.fn(),
      onOpenNote: vi.fn(),
      onOpenPlanner: vi.fn(),
    })),
    workstreamChat: {
      topicName: 'Phoenix',
      displayName: 'Phoenix',
      isPortfolio: false,
      isAiReady: false,
      loadChat: vi.fn(async () => ({ messages: [], thinkingEffort: 'medium' })),
      saveChat: vi.fn(async () => {}),
      onClearChat: vi.fn(async () => {}),
      requestReply: vi.fn(async () => null),
      onSchedule: vi.fn(),
    },
    ...overrides,
  };
}

describe('CollabRegisterView & CollabDecisionViews React Module', () => {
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

  it('renders workstream tabs, handles selection/creation/reordering, and shows the header and subtabs', () => {
    const regState = createRegisterState();
    const { container } = render(<CollabRegisterView state={regState} />);

    expect(container.querySelector('[data-react-collab-register="true"]')).not.toBeNull();
    expect(container.querySelector('.workstream-dossier-header-bar')?.textContent).toContain('Phoenix');

    const tabs = Array.from(container.querySelectorAll('.workstream-tab'));
    expect(tabs).toHaveLength(4); // Other, Phoenix, Apollo, +New
    fireEvent.click(tabs[2]); // Apollo
    expect(regState.onSelectProject).toHaveBeenCalledWith('Apollo');

    fireEvent.click(tabs[3]); // +New
    expect(regState.onOpenCreateWorkstream).toHaveBeenCalledTimes(1);

    // Drag Apollo onto Other to reorder to index 0
    const mockDataTransfer = {
      data: {} as Record<string, string>,
      effectAllowed: '',
      dropEffect: '',
      setData(k: string, v: string) {
        this.data[k] = v;
      },
      getData(k: string) {
        return this.data[k] || '';
      },
    };
    fireEvent.dragStart(tabs[2], { dataTransfer: mockDataTransfer });
    fireEvent.dragOver(tabs[0], { dataTransfer: mockDataTransfer });
    fireEvent.drop(tabs[0], { dataTransfer: mockDataTransfer });
    expect(regState.onReorderWorkstreams).toHaveBeenCalledWith(['Apollo', 'Phoenix']);

    // Switch to the overview subtab
    const overviewBtn = container.querySelector('[data-tab-key="overview"]') as HTMLElement;
    fireEvent.click(overviewBtn);
    expect(regState.onSubTabChange).toHaveBeenCalledWith('overview');
    expect(container.querySelector('#ws-dossier-summary')?.textContent).toBe('Ship the new platform.');

    fireEvent.click(container.querySelector('[data-tab-key="meetings"]') as HTMLElement);
    expect(container.querySelector('#btn-request-ai-meeting-review')).not.toBeNull();

    fireEvent.click(container.querySelector('[data-tab-key="chat"]') as HTMLElement);
    expect(container.querySelector('.chat-onboarding')).not.toBeNull();
  });

  it('handles tasks completion/deassociation and notes actions', () => {
    const regState = createRegisterState({ activeSubTab: 'tasks' });
    const { container } = render(<CollabRegisterView state={regState} />);

    const chk = container.querySelector('#workstream-task-task-1') as HTMLInputElement;
    expect(chk.checked).toBe(false);
    fireEvent.click(chk);
    expect(regState.onToggleTaskCompleted).toHaveBeenCalledWith('task-1', true);

    const deassocTaskBtn = container.querySelector('.btn-deassoc-task') as HTMLElement;
    fireEvent.click(deassocTaskBtn);
    expect(regState.onDeassociateTask).toHaveBeenCalledWith('task-1');

    // Switch to notes subtab
    fireEvent.click(container.querySelector('[data-tab-key="notes"]') as HTMLElement);
    expect(container.textContent).toContain('Architecture Sync');

    fireEvent.click(container.querySelector('#btn-clear-manual-notes') as HTMLElement);
    expect(regState.onClearManualNotes).toHaveBeenCalledTimes(1);

    fireEvent.click(container.querySelector('#btn-associate-note') as HTMLElement);
    expect(regState.onAssociateNote).toHaveBeenCalledTimes(1);

    const noteCard = container.querySelector('.workstream-note-card') as HTMLElement;
    fireEvent.doubleClick(noteCard);
    expect(regState.onOpenNote).toHaveBeenCalledWith('notes/arch.md');

    const deassocNoteBtn = container.querySelector('.btn-deassoc-note') as HTMLElement;
    fireEvent.click(deassocNoteBtn);
    expect(regState.onDeassociateNote).toHaveBeenCalledWith('notes/arch.md');
  });

  it('filters decisions live, switches across all 5 views, and handles card & Kanban interactions', () => {
    const regState = createRegisterState();
    const { container } = render(<CollabRegisterView state={regState} />);

    // Cards view initially renders all 3 decisions
    expect(container.querySelectorAll('.decision-card-modern')).toHaveLength(3);

    // Search filter
    const searchInput = container.querySelector('#decision-search-input') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'caching' } });
    expect(regState.onSearchQueryChange).toHaveBeenCalledWith('caching');
    expect(container.querySelectorAll('.decision-card-modern')).toHaveLength(1);
    expect(container.textContent).toContain('Evaluate caching TTL options');

    // Clear search, filter proposed and validate
    fireEvent.change(searchInput, { target: { value: '' } });
    const filterPills = Array.from(container.querySelectorAll('.decision-filter-pills button'));
    fireEvent.click(filterPills[2]); // Proposed
    expect(regState.onStatusFilterChange).toHaveBeenCalledWith('proposed');
    expect(container.querySelectorAll('.decision-card-modern')).toHaveLength(1);

    // Card Validate action on proposed decision
    const cardActionBtns = Array.from(container.querySelectorAll('.decision-card-actions button'));
    fireEvent.click(cardActionBtns[0]); // Validate
    expect(regState.onValidateDecision).toHaveBeenCalledWith('dec-2');

    // Reset filter to All
    fireEvent.click(filterPills[0]);

    // Switch through view modes: Compact, Timeline, Kanban, Analytics
    const viewBtns = Array.from(container.querySelectorAll('.decision-view-switcher button'));
    fireEvent.click(viewBtns[1]); // Compact
    expect(regState.onViewModeChange).toHaveBeenCalledWith('compact');
    expect(container.querySelector('.decision-compact-table')).not.toBeNull();
    fireEvent.click(container.querySelector('.decision-compact-row .topbar-srch-btn') as HTMLElement);
    expect(regState.onCopyDecisionText).toHaveBeenCalledWith(
      'Adopt React architecture across all panels',
    );

    fireEvent.click(viewBtns[2]); // Timeline
    expect(container.querySelectorAll('.decision-timeline-node')).toHaveLength(3);

    fireEvent.click(viewBtns[3]); // Kanban
    const dropzones = Array.from(container.querySelectorAll('.decision-kanban-dropzone'));
    expect(dropzones).toHaveLength(3);
    const firstKanbanCard = container.querySelector('.decision-kanban-card') as HTMLElement;
    const kanbanTransfer = {
      data: {} as Record<string, string>,
      effectAllowed: '',
      dropEffect: '',
      setData(k: string, v: string) {
        this.data[k] = v;
      },
      getData(k: string) {
        return this.data[k] || '';
      },
    };
    fireEvent.dragStart(firstKanbanCard, { dataTransfer: kanbanTransfer });
    fireEvent.drop(dropzones[1], { dataTransfer: kanbanTransfer }); // drop dec-2 onto active column
    expect(regState.onPersistKanbanStatus).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'dec-2' }),
      'dec-2',
      'active',
    );

    fireEvent.click(viewBtns[4]); // Analytics
    expect(container.querySelectorAll('.analytics-kpi-card')).toHaveLength(4);
    expect(container.textContent).toContain('Stability Rate');
  });

  it('TeamPanel switches seamlessly across React Registry, Org, and Me views', () => {
    render(<TeamPanel />);
    const bridge = window.__secretaryCollabBridge!;

    act(() => {
      bridge.syncRegisterView(createRegisterState());
    });
    const host = document.getElementById('collab-team-layout-host')!;
    expect(host.querySelector('[data-react-collab-register="true"]')).not.toBeNull();

    const orgState: CollabOrgViewState = {
      cleanMeName: 'Alice',
      searchQuery: '',
      zoomLevel: 1,
      scrollLeft: 0,
      scrollTop: 0,
      hasStoredScrollPosition: false,
      roots: [],
      unassigned: null,
      onSearchChange: vi.fn(),
      onZoomChange: vi.fn(),
      onScrollChange: vi.fn(),
      onAddColleague: vi.fn(),
      onToggleCollapse: vi.fn(),
      onOpenTeamSettings: vi.fn(),
      onOpenCollaborator: vi.fn(),
      onContextMenu: vi.fn(),
    };
    act(() => {
      bridge.syncOrgView(orgState);
    });
    expect(host.querySelector('[data-react-collab-register="true"]')).toBeNull();
    expect(host.querySelector('[data-react-collab-org="true"]')).not.toBeNull();

    const meState: CollabMeViewState = {
      cleanName: 'Alice',
      avatarBg: '#000',
      avatarText: '#fff',
      currentTeamId: 'team-1',
      isOtherBucket: false,
      isManagerOfCurrentTeam: false,
      tagsValue: '',
      manager: null,
      peers: [],
      directs: [],
      mountTeamCombobox: vi.fn(),
      onToggleManager: vi.fn(),
      onTagsChange: vi.fn(),
      onOpenCollaborator: vi.fn(),
    };
    act(() => {
      bridge.syncMeView(meState);
    });
    expect(host.querySelector('[data-react-collab-org="true"]')).toBeNull();
    expect(host.querySelector('[data-react-collab-me="true"]')).not.toBeNull();

    act(() => {
      bridge.syncRegisterView(createRegisterState());
    });
    expect(host.querySelector('[data-react-collab-me="true"]')).toBeNull();
    expect(host.querySelector('[data-react-collab-register="true"]')).not.toBeNull();
  });
});
