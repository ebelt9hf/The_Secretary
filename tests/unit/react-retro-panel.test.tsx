import '../helpers/load-app-state.js';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import { RetroPanel } from '../../src/components/RetroPanel';
import { resetRetroStore } from '../../src/store/retroStore';
import { changePlannerEvent } from '../../src/store/domain/plannerDataStore';
import { changeTodo } from '../../src/store/domain/todosStore';
import { navigationRepository } from '../../src/store/navigationStore';

/**
 * Unit Tests: React Retrospective Panel (RetroPanel & retroStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #retro-panel, computes and renders week bounds, time allocation bars/legend,
 *      daily summaries, Debt column, and Velocity column from host runtime state.
 *    - Navigates Previous / Today / Next week via header buttons and updates .retro-week-title.
 *    - Opens todo overlay when Debt or Velocity item cards are clicked.
 *    - Refreshes rendered daily summary card when 'daily-review-note-changed' is dispatched.
 * 2. Regression Target:
 *    - Fails if week navigation stops updating bounds, if Debt/Velocity counts or click handlers break,
 *      or if daily review note change events stop refreshing summary cards.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React RetroPanel component and retroStore (distinct from legacy app-retro-combined-review.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Retrospective Panel (src/components/RetroPanel.tsx)', () => {
  const fixedDate = new Date('2026-09-02T10:00:00');

  beforeEach(() => {
    document.body.innerHTML = '';
    resetRetroStore(fixedDate);

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (key === 'week.dayNames') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as unknown as string;
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };

    window.manifest = [
      {
        id: 'summary-2026-09-01',
        path: 'notes/summary-2026-09-01.html',
        title: 'Daily Summary - 2026-09-01',
        date: '2026-09-01',
        major_topic_tags: ['Daily Summary'],
        summary: '<p>Initial Tuesday summary</p>',
      },
    ];
    window.todosManifest = [
      { id: 'todo-done-1', title: 'Shipped Feature', priority: 'Done', modified: '2026-09-01', quadrant: 'Q1' },
      { id: 'todo-debt-1', title: 'Pending Refactor', priority: 'High', created: '2026-08-20', owner: 'Alice', quadrant: 'Q2' },
    ];
    window.plannerEvents = [
      { id: 'ev-1', date: '2026-09-01', startTime: '09:00', endTime: '11:00', type: 'work' },
    ];
    window.StorageAPI = {
      readNoteContent: vi.fn().mockResolvedValue('<p>Updated Tuesday summary HTML</p>'),
      getNoteFromCache: vi.fn().mockReturnValue(null),
    };
    window.StashService = {
      list: vi.fn().mockResolvedValue([]),
      add: vi.fn(),
      delete: vi.fn(),
      clear: vi.fn(),
    };
    window.openTodoOverlay = vi.fn();
  });

  afterEach(() => {
    cleanup();
    resetRetroStore(new Date());
    vi.restoreAllMocks();
    window.manifest = [];
    window.todosManifest = [];
    window.plannerEvents = [];
    navigationRepository.set('activeTab', 'notes');
    delete window.StorageAPI;
    delete window.StashService;
    delete window.openTodoOverlay;
    delete window.selectedRetroDate;
    delete window._lastRetroTimeStats;
    delete window._lastScannedHighlights;
    delete window._lastScannedVelocity;
    delete window._lastScannedDebt;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders week header, time allocation, daily summaries, and Debt/Velocity cards', async () => {
    render(<RetroPanel />);

    await waitFor(() => {
      expect(document.getElementById('badge-summaries')?.textContent).toBe('1');
    });

    const weekTitle = document.querySelector('.retro-week-title')?.textContent || '';
    expect(weekTitle).toContain('2026-W36');

    expect(document.getElementById('badge-debt')?.textContent).toBe('1');
    expect(document.getElementById('badge-velocity')?.textContent).toBe('1');
    expect(document.getElementById('retro-stack-legend')?.textContent).toContain('Deep Work: 2h');

    await screen.findByText('Pending Refactor');
    await screen.findByText('Shipped Feature');
    expect(document.querySelector('.retro-summary-full-html')?.innerHTML).toContain('Updated Tuesday summary HTML');
  });

  it('navigates Previous and Next week and opens todo overlay on card click', async () => {
    render(<RetroPanel />);
    const panel = document.getElementById('retro-panel');
    if (panel) panel.style.display = 'flex';

    await waitFor(() => {
      expect(document.querySelector('.retro-week-title')?.textContent).toContain('2026-W36');
    });

    fireEvent.click(screen.getByRole('button', { name: '‹ Previous' }));
    await waitFor(() => {
      expect(document.querySelector('.retro-week-title')?.textContent).toContain('2026-W35');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next ›' }));
    await waitFor(() => {
      expect(document.querySelector('.retro-week-title')?.textContent).toContain('2026-W36');
    });

    fireEvent.click(screen.getByText('Pending Refactor'));
    expect(window.openTodoOverlay).toHaveBeenCalledWith('todo-debt-1');
  });

  it('refreshes summary card content when daily-review-note-changed fires', async () => {
    render(<RetroPanel />);

    await waitFor(() => {
      expect(document.querySelector('.retro-summary-full-html')?.innerHTML).toContain('Updated Tuesday summary HTML');
    });

    window.StorageAPI!.readNoteContent = vi.fn().mockResolvedValue('<p>Freshly edited daily review</p>');

    act(() => {
      window.dispatchEvent(
        new CustomEvent('daily-review-note-changed', {
          detail: { path: 'notes/summary-2026-09-01.html', date: '2026-09-01' },
        }),
      );
    });

    await waitFor(() => {
      expect(document.querySelector('.retro-summary-full-html')?.innerHTML).toContain(
        'Freshly edited daily review',
      );
    });
  });

  it('follows changed todos and events while its tab is showing, and recalculates once for several', async () => {
    navigationRepository.set('activeTab', 'retro');
    window.scanWeekHighlights = vi.fn().mockResolvedValue({ highlights: [], count: 0 });
    render(<RetroPanel />);
    await screen.findByText('Pending Refactor');
    const before = vi.mocked(window.scanWeekHighlights).mock.calls.length;

    act(() => {
      window.todosManifest = window.todosManifest!.filter((todo) => todo.id !== 'todo-debt-1');
      changeTodo(window.todosManifest[0], { title: 'Renamed Feature' });
      changePlannerEvent(window.plannerEvents![0], { endTime: '12:00' });
    });

    await waitFor(() => expect(screen.queryByText('Pending Refactor')).toBeNull());
    expect(screen.getByText('Renamed Feature')).toBeTruthy();
    expect(document.getElementById('retro-stack-legend')?.textContent).toContain('Deep Work: 3h');
    expect(window.scanWeekHighlights).toHaveBeenCalledTimes(before + 1);
    delete window.scanWeekHighlights;
  });

  it('does not recalculate for changes while another tab is showing', async () => {
    render(<RetroPanel />);
    await screen.findByText('Pending Refactor');
    const readNote = vi.mocked(window.StorageAPI!.readNoteContent!);
    readNote.mockClear();

    act(() => {
      window.todosManifest = [];
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));

    expect(readNote).not.toHaveBeenCalled();
  });
});
