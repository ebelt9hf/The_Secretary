import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';
import type { NotesBoardLanesCallbacks, NotesBoardLaneData } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceBoardHost exposes syncNotesBoard on window.__secretaryWorkspaceBoardBridge and renders
 *      NotesBoardView inside #notes-board-slot across empty, swimlanes (cards, tags, workstream pill,
 *      planner block chips, badges, subtabs, lane header actions, load-more), and html (map/tree/reader) modes.
 * 2. Regression Target:
 *    - Fails if syncNotesBoard breaks, lane/card callbacks drop arguments, badges/pills omit classes,
 *      or HTML views fail to mount into #notes-board-slot.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for NotesBoardView (paired with Playwright E2E board/reader tests and
 *      react-workspace-board-host.test.tsx).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window bridge in afterEach.
 */

function createCallbacks(): NotesBoardLanesCallbacks {
  return {
    onToggleLane: vi.fn(),
    onFilterLane: vi.fn(),
    onNewNoteInLane: vi.fn(),
    onOpenLaneFocus: vi.fn(),
    onOpenLabelManager: vi.fn(),
    onToggleMaximize: vi.fn(),
    onRestoreHeight: vi.fn(),
    onSetSubcol: vi.fn(),
    onLoadMore: vi.fn(),
    onLabelContextMenu: vi.fn(),
    onCardClick: vi.fn(),
    onCardAuxClick: vi.fn(),
    onCardDoubleClick: vi.fn(),
    onCardContextMenu: vi.fn(),
    onCardPlannerClick: vi.fn(),
  };
}

function createSampleLanes(): NotesBoardLaneData[] {
  return [
    {
      laneKey: 'Engineering',
      laneLabel: 'Engineering',
      laneAxis: 'group',
      colorText: '#2563eb',
      laneSurface: 'rgba(37, 99, 235, 0.08)',
      laneSurfaceHover: 'rgba(37, 99, 235, 0.14)',
      totalCount: 15,
      isCollapsed: false,
      isMax: false,
      isSelectedLane: true,
      canEditLane: true,
      showAddBtn: true,
      canFilterLane: true,
      subtabs: [
        { value: 'All', active: true, title: 'Show all notes' },
        { value: 'Phoenix', active: false, title: 'Show notes for Phoenix', colorText: '#7c3aed' },
      ],
      groups: [
        {
          key: '2026-W50',
          label: 'This week',
          cards: [
            {
              path: 'notes/arch.md',
              laneVal: 'Engineering',
              title: 'Architecture Review',
              date: '2026-12-10',
              showCardDate: true,
              isPlannedNote: false,
              isSelected: true,
              showDragHandle: true,
              workstreamName: 'Phoenix',
              tags: [],
              badges: [{ kind: 'high', badgeText: 'Q1' }],
              cardTitle: 'Architecture Review summary',
              tintColor: null,
              typeOhneNotizText: 'Block ohne Notiz',
              summaryHtml: '<p>Agreed on React architecture.</p>',
              highlightsHtml: '',
              cachedPreviewHtml: '',
              plannerChips: [{ type: 'sync', title: '2026-12-10 10:00–11:00', label: '10:00' }],
            },
          ],
        },
      ],
      remainingCount: 4,
    },
  ];
}

describe('NotesBoardView & WorkspaceBoardHost React Board Rendering', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="swimlane-board"></div>`;
    resetWorkspaceBoardStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetWorkspaceBoardStore();
    delete window.__secretaryWorkspaceBoardBridge;
    document.body.innerHTML = '';
  });

  it('renders empty state and switches to html views cleanly in #notes-board-slot', () => {
    render(<WorkspaceBoardHost />);
    const bridge = window.__secretaryWorkspaceBoardBridge!;

    act(() => {
      bridge.syncNotesBoard({ kind: 'empty', message: 'No notes match your filter.' });
    });
    const notesSlot = document.getElementById('notes-board-slot')!;
    expect(notesSlot.querySelector('[data-react-notes-board="empty"]')?.textContent).toBe(
      'No notes match your filter.',
    );

    act(() => {
      bridge.syncNotesBoard({
        kind: 'map',
        hasFutureNotes: false,
        milestones: [
          {
            key: '2026-12',
            label: 'December 2026',
            isFuture: false,
            futureIntensity: 0,
            notesCount: 1,
            days: [
              {
                dateStr: '2026-12-15',
                label: 'Tue - Dec 15',
                isToday: true,
                isFuture: false,
                futureIntensity: 0,
                notesCount: 1,
                cards: [{ timeLabel: '10:00', card: createSampleLanes()[0].groups[0].cards[0] }],
              },
            ],
          },
        ],
        remainingMilestones: 0,
        olderMilestone: null,
        callbacks: {
          ...createCallbacks(),
          onReviewNode: vi.fn(),
          onLoadMoreMilestones: vi.fn(),
          onOpenDailySummary: vi.fn(),
        },
      });
    });
    const mapHost = notesSlot.querySelector('[data-react-notes-board="map"]');
    expect(mapHost).not.toBeNull();
    expect(mapHost?.querySelector('.map-milestone[data-milestone="2026-12"]')).not.toBeNull();
    expect(mapHost?.querySelector('.sl-card[data-path="notes/arch.md"]')).not.toBeNull();

    const onReviewNode = vi.fn();
    act(() => {
      bridge.syncNotesBoard({
        kind: 'tree',
        groups: [
          {
            groupName: 'Engineering',
            isUntagged: false,
            colorText: '#2563eb',
            borderAlphaColor: 'rgba(37, 99, 235, 0.15)',
            headerBorderAlphaColor: 'rgba(37, 99, 235, 0.35)',
            notesCount: 1,
            majors: [
              {
                majorName: 'Platform',
                isUntagged: false,
                notesCount: 1,
                topics: [
                  {
                    topicName: 'React',
                    isUntagged: false,
                    notesCount: 1,
                    cards: [createSampleLanes()[0].groups[0].cards[0]],
                  },
                ],
              },
            ],
          },
        ],
        callbacks: {
          ...createCallbacks(),
          onReviewNode,
        },
      });
    });
    const treeHost = notesSlot.querySelector('[data-react-notes-board="tree"]');
    expect(treeHost?.querySelector('.tree-group-section')).not.toBeNull();
    fireEvent.click(treeHost!.querySelector('.tree-group-header .notes-action-btn') as HTMLElement);
    expect(onReviewNode).toHaveBeenCalledWith('group', 'Engineering');

    const onScrollToNote = vi.fn();
    const onEditNote = vi.fn();
    const onClearFilter = vi.fn();
    act(() => {
      bridge.syncNotesBoard({
        kind: 'reader',
        targetTitle: 'Group: Engineering',
        hasFilterTarget: true,
        notes: [{ path: 'notes/arch.md', title: 'Architecture Review', date: '2026-12-15', isDaily: true }],
        onScrollToNote,
        onEditNote,
        onClearFilter,
      });
    });
    const readerHost = notesSlot.querySelector('[data-react-notes-board="reader"]');
    expect(readerHost?.querySelector('#reader-toc-item-0')).not.toBeNull();
    expect(readerHost?.querySelector('#reader-content-0')).not.toBeNull();
    fireEvent.click(readerHost!.querySelector('#reader-toc-item-0') as HTMLElement);
    expect(onScrollToNote).toHaveBeenCalledWith(0);
    fireEvent.click(readerHost!.querySelector('.reader-note-header .notes-action-btn') as HTMLElement);
    expect(onEditNote).toHaveBeenCalledWith('notes/arch.md');
  });

  it('renders swimlanes, cards, workstream pills, planner chips, and triggers lane/card callbacks', () => {
    render(<WorkspaceBoardHost />);
    const bridge = window.__secretaryWorkspaceBoardBridge!;
    const callbacks = createCallbacks();

    act(() => {
      bridge.syncNotesBoard({
        kind: 'lanes',
        lanes: createSampleLanes(),
        callbacks,
      });
    });

    const notesSlot = document.getElementById('notes-board-slot')!;
    const lane = notesSlot.querySelector('.sl-lane[data-lane="Engineering"]') as HTMLElement;
    expect(lane).not.toBeNull();
    expect(lane.classList.contains('selected-lane')).toBe(true);

    // Lane header actions
    fireEvent.click(lane.querySelector('.sl-lane-name') as HTMLElement);
    expect(callbacks.onFilterLane).toHaveBeenCalledWith('group', 'Engineering');

    fireEvent.click(lane.querySelector('.sl-lane-add') as HTMLElement);
    expect(callbacks.onNewNoteInLane).toHaveBeenCalledWith('Engineering');

    fireEvent.click(lane.querySelector('.sl-lane-focus-btn') as HTMLElement);
    expect(callbacks.onOpenLaneFocus).toHaveBeenCalledWith('Engineering');

    fireEvent.click(lane.querySelector('.sl-lane-edit-btn') as HTMLElement);
    expect(callbacks.onOpenLabelManager).toHaveBeenCalledWith('group', 'Engineering');

    fireEvent.click(lane.querySelector('.sl-lane-max-btn') as HTMLElement);
    expect(callbacks.onToggleMaximize).toHaveBeenCalledWith('Engineering');

    fireEvent.click(lane.querySelector('.sl-lane-min-btn') as HTMLElement);
    expect(callbacks.onRestoreHeight).toHaveBeenCalledWith('Engineering');

    fireEvent.contextMenu(lane.querySelector('.sl-lane-header') as HTMLElement);
    expect(callbacks.onLabelContextMenu).toHaveBeenCalledWith(
      expect.anything(),
      'group',
      'Engineering',
    );

    fireEvent.click(lane.querySelector('.sl-lane-header') as HTMLElement);
    expect(callbacks.onToggleLane).toHaveBeenCalledWith('Engineering');

    // Subtab & load more
    const subtabs = lane.querySelectorAll('.sl-subtab');
    expect(subtabs).toHaveLength(2);
    fireEvent.click(subtabs[1]);
    expect(callbacks.onSetSubcol).toHaveBeenCalledWith('Engineering', 'Phoenix');

    const loadMore = lane.querySelector('.sl-lane-loading-sentinel') as HTMLElement;
    fireEvent.click(loadMore);
    expect(callbacks.onLoadMore).toHaveBeenCalledWith('Engineering');

    // Note card details & interactions
    const card = lane.querySelector('.sl-card[data-path="notes/arch.md"]') as HTMLElement;
    expect(card.classList.contains('selected')).toBe(true);
    expect(card.querySelector('.sl-card-workstream-pill .ws-name')?.textContent).toBe('Phoenix');
    expect(card.querySelector('.sl-badge-high')?.textContent).toBe('Q1');
    expect(card.querySelector('.sl-card-planner-chip')?.textContent).toContain('10:00');

    fireEvent.click(card);
    expect(callbacks.onCardClick).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ path: 'notes/arch.md' }),
    );
    fireEvent.doubleClick(card);
    expect(callbacks.onCardDoubleClick).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ path: 'notes/arch.md' }),
    );
    fireEvent.contextMenu(card);
    expect(callbacks.onCardContextMenu).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ path: 'notes/arch.md' }),
    );
    fireEvent.click(card.querySelector('.sl-card-planner-blocks') as HTMLElement);
    expect(callbacks.onCardPlannerClick).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ path: 'notes/arch.md' }),
    );
  });
});
