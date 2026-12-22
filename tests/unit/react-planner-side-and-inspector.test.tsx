import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerPanel } from '../../src/components/PlannerPanel';
import { resetPlannerStore } from '../../src/store/plannerStore';
import type { PlannerInspectorState, PlannerSideTodoItem } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerSideTodoList` (hosted in `#planner-pane-tab-unassigned` and `#planner-pane-tab-notdone`)
 *      renders empty states, virtualized todo cards with quadrant badges, priority stars, manager labels,
 *      due dates, `draggable` behavior for unassigned items, `'Assigned'` pill for scheduled tasks in
 *      the Backlog tab, and delegates `openTodoOverlay`, `quickScheduleTodo`, `openPlanSyncModalForTodo`,
 *      and `handlePlannerTodoDragStart`.
 *    - `PlannerInspector` (hosted in `#planner-right-sidebar-inspector`) renders empty prompt when `null`,
 *      and for a selected block renders metadata, tags, Preparation Sessions, Linked Note, Associated
 *      Tasks, action buttons (`Continue work`, `Edit Block`/`Edit Event`, `Edit Series...`, `Delete Event`)
 *      with distinct localized tooltips (`title != textContent`), and recurrence chain chips.
 * 2. Regression Target:
 *    - Fails if `__secretaryPlannerBridge.syncUnassignedTodos`/`syncNotDoneTodos`/`syncInspector` stop
 *      updating DOM, if `'Assigned'` pill vs `+ Work`/`+ Sync` logic breaks, if tooltip attributes
 *      collide with button text or disappear, or if action/association callbacks fail to fire.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit suite for `PlannerSideTodoList` and `PlannerInspector`; complements legacy
 *      non-React DOM fallback tests in `app-view-bugfixes-regression.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `plannerStore`, DOM, and window bindings in `afterEach`.
 */
describe('PlannerSideTodoList & PlannerInspector React Components', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="planner-panel" class="planner-panel" style="display:flex"></div>`;
    resetPlannerStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetPlannerStore();
    delete window.__secretaryPlannerBridge;
    delete window.renderPlanner;
    delete window.openTodoOverlay;
    delete window.quickScheduleTodo;
    delete window.openPlanSyncModalForTodo;
    delete window.handlePlannerTodoDragStart;
    delete window.showTodoCardContextMenu;
    delete window.editPlannerEvent;
    delete window.schedulePrepForCall;
    delete window.selectPlannerEventAndFocus;
    delete window.openContinueWorkModal;
    delete window.openPlannerSeriesModal;
    delete window.deletePlannerEvent;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders empty state, unassigned todo cards, scheduled backlog pills, and delegates actions', () => {
    const openTodoOverlay = vi.fn();
    const quickScheduleTodo = vi.fn();
    const openPlanSyncModalForTodo = vi.fn();
    const handlePlannerTodoDragStart = vi.fn();

    window.openTodoOverlay = openTodoOverlay;
    window.quickScheduleTodo = quickScheduleTodo;
    window.openPlanSyncModalForTodo = openPlanSyncModalForTodo;
    window.handlePlannerTodoDragStart = handlePlannerTodoDragStart;

    render(<PlannerPanel />);

    const unassignedHost = document.getElementById('planner-pane-tab-unassigned')!;
    const notDoneHost = document.getElementById('planner-pane-tab-notdone')!;
    expect(unassignedHost.querySelector('.sidebar-empty')?.textContent).toBe('No matching tasks found');
    expect(notDoneHost.querySelector('.sidebar-empty')?.textContent).toBe('No matching tasks found');

    const items: PlannerSideTodoItem[] = [
      {
        id: 'todo-1',
        title: 'Prepare roadmap review',
        quadrant: 'Q1',
        isHighPriority: true,
        isManagerTask: true,
        hasCommitmentRing: true,
        isScheduled: false,
        dueDate: '2026-12-15',
        dueBracket: '[2d]',
        dueUrgencyClass: 'due-soon',
      },
    ];

    act(() => {
      window.__secretaryPlannerBridge?.syncUnassignedTodos(items);
      window.__secretaryPlannerBridge?.syncNotDoneTodos([
        { ...items[0], id: 'todo-2', title: 'Scheduled backlog task', isScheduled: true },
      ]);
    });

    const card = unassignedHost.querySelector('.planner-todo-card') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.getAttribute('draggable')).toBe('true');
    expect(card.classList.contains('todo-high-priority')).toBe(true);
    expect(card.classList.contains('todo-commitment-ring')).toBe(true);
    expect(card.textContent).toContain('Manager Requested');
    expect(card.textContent).toContain('2026-12-15');

    const workBtn = card.querySelector('.btn-plan-work') as HTMLButtonElement;
    const syncBtn = card.querySelector('.btn-plan-sync') as HTMLButtonElement;
    expect(workBtn.title).toBe('Schedule Work Session');
    expect(workBtn.title).not.toBe(workBtn.textContent?.trim());
    expect(syncBtn.title).toBe('Schedule Sync / Call');
    expect(syncBtn.title).not.toBe(syncBtn.textContent?.trim());

    fireEvent.click(workBtn);
    expect(quickScheduleTodo).toHaveBeenCalledWith('todo-1', 'Prepare roadmap review');
    expect(openTodoOverlay).not.toHaveBeenCalled();

    fireEvent.click(syncBtn);
    expect(openPlanSyncModalForTodo).toHaveBeenCalledWith('todo-1');
    expect(openTodoOverlay).not.toHaveBeenCalled();

    fireEvent.dragStart(card, {
      dataTransfer: { setData: vi.fn(), effectAllowed: '' },
    });
    expect(handlePlannerTodoDragStart).toHaveBeenCalledWith(
      expect.anything(),
      'todo-1',
      'Prepare roadmap review',
    );

    fireEvent.click(card);
    expect(openTodoOverlay).toHaveBeenCalledWith('todo-1');

    const notDoneCard = notDoneHost.querySelector('.planner-todo-card') as HTMLElement;
    expect(notDoneCard.getAttribute('draggable')).toBe('false');
    expect(notDoneCard.querySelector('.planner-todo-pill.scheduled')?.textContent).toBe('Assigned');
    expect(notDoneCard.querySelector('.btn-plan-work')).toBeNull();
  });

  it('renders PlannerInspector details, associations, recurrence chain, and action buttons', () => {
    const editPlannerEvent = vi.fn();
    const schedulePrepForCall = vi.fn();
    const selectPlannerEventAndFocus = vi.fn();
    const openContinueWorkModal = vi.fn();
    const openPlannerSeriesModal = vi.fn();
    const deletePlannerEvent = vi.fn();
    const prepClick = vi.fn();
    const prepRemove = vi.fn();
    const noteClick = vi.fn();

    window.editPlannerEvent = editPlannerEvent;
    window.schedulePrepForCall = schedulePrepForCall;
    window.selectPlannerEventAndFocus = selectPlannerEventAndFocus;
    window.openContinueWorkModal = openContinueWorkModal;
    window.openPlannerSeriesModal = openPlannerSeriesModal;
    window.deletePlannerEvent = deletePlannerEvent;

    render(<PlannerPanel />);

    const inspectorHost = document.getElementById('planner-right-sidebar-inspector')!;
    expect(inspectorHost.querySelector('.sidebar-empty')?.textContent).toContain(
      'Select a planned block',
    );

    const payload: PlannerInspectorState = {
      eventId: 'evt-10',
      eventType: 'call',
      eventTypeLabel: 'Call',
      title: 'Weekly Architecture Sync',
      date: '2026-12-14',
      allDay: false,
      startTime: '10:00',
      endTime: '11:00',
      collaborators: ['Alice', 'Bob'],
      tags: ['architecture'],
      showPrepSection: true,
      prepRows: [
        {
          id: 'prep-1',
          title: 'Review RFC',
          subtitle: '2026-12-14 · 09:30-10:00',
          rowTitle: 'Click or double-click to focus preparation session',
          removeTitle: 'Remove preparation session',
          onClick: prepClick,
          onRemove: prepRemove,
        },
      ],
      showNoteSection: true,
      noteRows: [
        {
          id: 'note-1',
          title: 'Architecture Meeting Notes',
          subtitle: '2026-12-14',
          selected: true,
          rowTitle: 'Click or double-click to open note',
          onClick: noteClick,
        },
      ],
      showTodoSection: false,
      todoRows: [],
      recurrenceId: 'rec-arch',
      recurrenceChain: [
        { id: 'evt-10', date: '2026-12-14', startTime: '10:00', endTime: '11:00', active: true },
        { id: 'evt-11', date: '2026-12-21', startTime: '10:00', endTime: '11:00', active: false },
      ],
      canContinueWork: true,
    };

    act(() => {
      window.__secretaryPlannerBridge?.syncInspector(payload);
    });

    expect(inspectorHost.querySelector('.planner-inspector-title')?.textContent).toBe(
      'Weekly Architecture Sync',
    );
    expect(inspectorHost.querySelector('.planner-tag-badge')?.textContent).toBe('#architecture');
    expect(inspectorHost.querySelector('.planner-prep-count-badge')?.textContent).toBe('1');

    fireEvent.click(inspectorHost.querySelector('.planner-inspector-prep-add-btn')!);
    expect(schedulePrepForCall).toHaveBeenCalledWith('evt-10');

    const assocRows = inspectorHost.querySelectorAll('.planner-assoc-row');
    expect(assocRows).toHaveLength(2);
    fireEvent.click(assocRows[0]);
    expect(prepClick).toHaveBeenCalledTimes(1);

    fireEvent.click(assocRows[0].querySelector('.planner-assoc-row-remove')!);
    expect(prepRemove).toHaveBeenCalledTimes(1);
    expect(prepClick).toHaveBeenCalledTimes(1);

    fireEvent.click(assocRows[1]);
    expect(noteClick).toHaveBeenCalledTimes(1);

    const actionButtons = Array.from(
      inspectorHost.querySelectorAll<HTMLButtonElement>('.planner-inspector-action-btn'),
    );
    expect(actionButtons).toHaveLength(4);
    actionButtons.forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    fireEvent.click(actionButtons[0]);
    expect(openContinueWorkModal).toHaveBeenCalledWith('evt-10');

    fireEvent.click(actionButtons[1]);
    expect(editPlannerEvent).toHaveBeenCalledWith('evt-10');

    fireEvent.click(actionButtons[2]);
    expect(openPlannerSeriesModal).toHaveBeenCalledWith('rec-arch', 'evt-10');

    fireEvent.click(actionButtons[3]);
    expect(deletePlannerEvent).toHaveBeenCalledWith('evt-10');

    const chips = inspectorHost.querySelectorAll('.planner-continuation-chip');
    expect(chips).toHaveLength(2);
    fireEvent.click(chips[1]);
    expect(selectPlannerEventAndFocus).toHaveBeenCalledWith('evt-11');
  });
});
