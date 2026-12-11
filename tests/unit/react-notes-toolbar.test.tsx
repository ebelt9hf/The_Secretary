import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { NotesSubRow } from '../../src/components/NotesSubRow';
import { FilterBar } from '../../src/components/FilterBar';
import { resetNotesToolbarStore } from '../../src/store/notesToolbarStore';

/**
 * Unit Tests: React Notes Sub-Row Toolbar & Filter Bar
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - NotesSubRow portals into #topbar-sub-row, preserves initial #folder-name text,
 *      wires Map/Reader toggle, search input, C/aa/.* option toggles, Filter Bar, Trash, and Graph buttons.
 *    - FilterBar portals into #filter-bar-chips, toggles #filter-bar visibility, renders category chips
 *      from getFilterBarSnapshot(), and invokes setFilter/clearFilter on chip click.
 * 2. Regression Target:
 *    - Fails if #note-search loses id/name, if #folder-name loses startup text, if view mode sync breaks,
 *      or if FilterBar stops toggling or calling setFilter/clearFilter.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers React NotesSubRow and FilterBar components directly.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Notes Sub-Row & Filter Bar (NotesSubRow & FilterBar)', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="topbar-row topbar-sub-row" id="topbar-sub-row">
        <span id="folder-name">My Workspace</span>
      </div>
      <div id="filter-bar" class="filter-bar" style="display:none">
        <div id="filter-bar-chips"></div>
      </div>
    `;
    resetNotesToolbarStore();

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.setNotesViewMode = vi.fn();
    window.scrollToTodayNotes = vi.fn();
    window.filterNotes = vi.fn();
    window.toggleSearchOption = vi.fn();
    window.toggleFilterBar = vi.fn(() => {
      window.__secretaryNotesToolbarBridge?.toggleFilterBar();
    });
    window.setFilter = vi.fn();
    window.clearFilter = vi.fn();
    window.openTrashBinModal = vi.fn();
    window.KnowledgeGraphViewer = {
      workstreamColors: [],
      buildGraphData: vi.fn(),
      filterGraph: vi.fn(),
      stepSimulation: vi.fn(),
      getNodeColor: vi.fn(),
      _getWorldBounds: vi.fn(),
      openGraphModal: vi.fn(),
      closeGraphModal: vi.fn(),
    };
    window.getFilterBarSnapshot = vi.fn().mockReturnValue({
      isNotes: true,
      workstreams: ['Alpha'],
      groups: ['Architecture'],
      majors: ['Roadmap'],
      topics: ['React'],
      activeFilter: { type: 'workstream', value: 'Alpha' },
      activeGroup: 'All',
    });
  });

  afterEach(() => {
    cleanup();
    resetNotesToolbarStore();
    vi.restoreAllMocks();
    delete window.__secretaryNotesToolbarBridge;
    delete window.setNotesViewMode;
    delete window.scrollToTodayNotes;
    delete window.filterNotes;
    delete window.toggleSearchOption;
    delete window.toggleFilterBar;
    delete window.setFilter;
    delete window.clearFilter;
    delete window.openTrashBinModal;
    delete window.KnowledgeGraphViewer;
    delete window.getFilterBarSnapshot;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('preserves folder name, toggles Map/Reader and search options, and triggers toolbar actions', () => {
    render(
      <>
        <NotesSubRow />
        <FilterBar />
      </>,
    );

    expect(document.getElementById('folder-name')?.textContent).toBe('My Workspace');
    const searchInput = document.getElementById('note-search') as HTMLInputElement;
    expect(searchInput).not.toBeNull();
    expect(searchInput.getAttribute('name')).toBe('note-search');

    fireEvent.click(document.getElementById('btn-notes-view-reader')!);
    expect(window.setNotesViewMode).toHaveBeenCalledWith('reader');

    act(() => {
      window.__secretaryNotesToolbarBridge?.syncViewMode('reader');
    });
    expect(document.getElementById('btn-notes-view-reader')?.classList.contains('active')).toBe(true);

    fireEvent.click(document.getElementById('search-case-toggle')!);
    expect(window.toggleSearchOption).toHaveBeenCalledWith('case');

    fireEvent.click(document.getElementById('btn-trash-bin')!);
    expect(window.openTrashBinModal).toHaveBeenCalledTimes(1);

    fireEvent.click(document.getElementById('btn-knowledge-graph')!);
    expect(window.KnowledgeGraphViewer?.openGraphModal).toHaveBeenCalledTimes(1);
  });

  it('toggles FilterBar visibility and fires setFilter and clearFilter on chips', () => {
    render(
      <>
        <NotesSubRow />
        <FilterBar />
      </>,
    );

    const filterBar = document.getElementById('filter-bar')!;
    expect(filterBar.style.display).toBe('none');

    fireEvent.click(document.getElementById('btn-filter-bar')!);
    expect(filterBar.style.display).toBe('block');

    const wsChip = screen.getByRole('button', { name: 'Alpha' });
    expect(wsChip.classList.contains('active')).toBe(true);
    fireEvent.click(wsChip);
    expect(window.setFilter).toHaveBeenCalledWith('workstream', 'Alpha');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(window.clearFilter).toHaveBeenCalledTimes(1);
  });
});
