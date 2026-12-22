import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';
import type { FocusLaneViewState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `FocusLaneView` renders inside `#notes-board-slot` when `syncNotesBoard({ kind: 'focus', ... })`
 *      is invoked, displaying topbar actions, note preview cards with `#previewDomId`, `TagChip`
 *      badges, and the sidepane `TabBar` switching between Notes tree/flat list and draggable Tag Bank.
 * 2. Regression Target:
 *    - Fails if `FocusLaneView` omits `[data-react-focus-lane="true"]`, drops topbar/card/sidepane
 *      callbacks, omits draggable `data-tag`/`data-tag-type` attributes, or drops preview DOM IDs.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `FocusLaneView` (complementary to `react-focus-pip-hud.test.tsx`).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; resets store, DOM, and bridge in `afterEach`.
 */
describe('FocusLaneView React Component (1.3a)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="swimlane-board"></div>';
    resetWorkspaceBoardStore();
    window.t = (_k: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : _k;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetWorkspaceBoardStore();
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders focus lane topbar, cards, sidepane TabBar, and draggable TagBank chips', async () => {
    const onBackToBoard = vi.fn();
    const onOpenSidePane = vi.fn();
    const onEditNote = vi.fn();
    const onToggleNoteSelection = vi.fn();

    const state: FocusLaneViewState = {
      kind: 'focus',
      laneVal: 'Engineering',
      laneTitle: 'Engineering',
      totalNotesCount: 1,
      isFullScreen: false,
      sidePaneMode: 'tags',
      notesTreeEnabled: false,
      flatNotes: [{ path: 'notes/a.md', title: 'Alpha Note', date: '2026-12-15', checked: true }],
      treeGroups: [],
      tagBank: { groups: ['Engineering'], majors: ['Platform'], topics: ['React'] },
      visibleCards: [
        {
          path: 'notes/a.md',
          title: 'Alpha Note',
          date: '2026-12-15',
          previewDomId: 'notes-a-md-preview',
          isCollapsed: false,
          tags: [{ label: 'React', kind: 'topic', bg: '#1e3a8a', text: '#ffffff' }],
          plannerBlocks: [
            {
              type: 'sync',
              date: '2026-12-15',
              startTime: '10:00',
              endTime: '11:00',
              isPrep: false,
              isSeries: false,
            },
          ],
        },
      ],
      callbacks: {
        onBackToBoard,
        onToggleNotesList: vi.fn(),
        onToggleTagsDrawer: vi.fn(),
        onOpenSidePane,
        onCloseSidePane: vi.fn(),
        onOpenPip: vi.fn(),
        onToggleFullScreen: vi.fn(),
        onToggleNoteSelection,
        onToggleTreeNode: vi.fn(),
        onLabelContextMenu: vi.fn(),
        onToggleCardCollapse: vi.fn(),
        onEditNote,
        onOpenNoteFromBloc: vi.fn(),
        onCardContextMenu: vi.fn(),
      },
    };

    render(<WorkspaceBoardHost />);
    const { syncNotesBoardWithFlush } = await import('../../src/store/workspaceBoardStore');
    act(() => {
      syncNotesBoardWithFlush(state);
    });

    const host = document.querySelector('[data-react-focus-lane="true"]') as HTMLElement;
    expect(host).not.toBeNull();
    expect(document.getElementById('notes-a-md-preview')).not.toBeNull();

    const chip = host.querySelector('.fl-tagbank-chip[data-tag="React"]') as HTMLElement;
    expect(chip).not.toBeNull();
    expect(chip.getAttribute('draggable')).toBe('true');
    expect(chip.getAttribute('data-tag-type')).toBe('topic');

    fireEvent.click(host.querySelector('.fl-topbar-btn') as HTMLElement);
    expect(onBackToBoard).toHaveBeenCalledTimes(1);

    fireEvent.click(host.querySelector('.fl-note-open-btn') as HTMLElement);
    expect(onEditNote).toHaveBeenCalledWith('notes/a.md');

    const tabs = host.querySelectorAll('.fl-sidepane-tab');
    fireEvent.click(tabs[0]);
    expect(onOpenSidePane).toHaveBeenCalledWith('notes');
  });
});
