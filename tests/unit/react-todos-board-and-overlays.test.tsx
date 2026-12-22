import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { TodosOverlaysHost } from '../../src/components/board/TodosOverlaysHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';
import { resetTodosOverlaysStore } from '../../src/store/todosOverlaysStore';
import type {
  TodoCardCallbacks,
  TodoCardData,
  TodosBoardViewState,
} from '../../src/types/secretary';

function createCardCallbacks(overrides: Partial<TodoCardCallbacks> = {}): TodoCardCallbacks {
  return {
    onOpenTodo: vi.fn(),
    onToggleTodoStar: vi.fn(),
    onTodoContextMenu: vi.fn(),
    onConfirmTodoAssignment: vi.fn(),
    onAssignTodoToDirectReport: vi.fn(),
    ...overrides,
  };
}

function createSampleCard(overrides: Partial<TodoCardData> = {}): TodoCardData {
  return {
    id: 'todo-1',
    title: 'Ship React migration',
    priority: 'High',
    quadrant: 'Q1',
    rank: 1,
    isDone: false,
    isWontDo: false,
    isWip: false,
    isHighPriority: true,
    isImportantManager: false,
    hasNextStep: false,
    badgeKind: 'high',
    badgeText: 'Do First',
    showPriorityBadge: false,
    metaText: 'Alice',
    contextText: '',
    ...overrides,
  };
}

function createTodosBoardState(overrides: Partial<TodosBoardViewState> = {}): TodosBoardViewState {
  const cardCallbacks = createCardCallbacks();
  return {
    renderKey: 42,
    searchQuery: '',
    definedWorkstreams: ['Platform'],
    activeWorkstreamFilter: null,
    showEisenhowerCriticalPath: false,
    showDoneTodos: false,
    priorityInversion: null,
    quadrantCounts: { Q1: 1, Q2: 0, Q3: 0, Q4: 0 },
    quadrantMeta: {
      Q1: { actionTitle: 'Do First', desc: 'Urgent & Important', motto: 'Now', color: '#ef4444' },
      Q2: { actionTitle: 'Schedule', desc: 'Important', motto: 'Plan', color: '#f59e0b' },
      Q3: { actionTitle: 'Delegate', desc: 'Urgent', motto: 'Delegate', color: '#6366f1' },
      Q4: { actionTitle: 'Eliminate', desc: 'Neither', motto: 'Later', color: '#14b8a6' },
    },
    depVectors: [],
    clusters: [],
    doneLane: { visible: false, collapsed: false, cards: [] },
    gantt: {
      scope: 'delegated',
      timeScale: '4w',
      metrics: { totalCount: 0, overdueCount: 0, awaitingFeedbackCount: 0 },
      todayPct: 50,
      weeks: [{ key: 'W50', dateLabel: '14–20 Dec', startDateStr: '2026-12-14', isCurrentWeek: true }],
      collapsedGroups: [],
      groups: [],
    },
    callbacks: {
      ...cardCallbacks,
      onSearchInput: vi.fn(),
      onSelectWorkstreamFilter: vi.fn(),
      onToggleCriticalPath: vi.fn(),
      onToggleShowDone: vi.fn(),
      onConfirmClearDone: vi.fn(),
      onOpenNewTodo: vi.fn(),
      onPromoteBlocker: vi.fn(),
      onOpenQuadrantOverlay: vi.fn(),
      onToggleLane: vi.fn(),
      onCanvasDoubleClick: vi.fn(),
      onScatterDotMouseEnter: vi.fn(),
      onScatterDotMouseLeave: vi.fn(),
      onScatterDotContextMenu: vi.fn(),
      onScatterDotKeyDown: vi.fn(),
      onClusterMouseEnter: vi.fn(),
      onClusterMouseLeave: vi.fn(),
      onClusterClick: vi.fn(),
      onSetGanttScope: vi.fn(),
      onSetGanttTimeScale: vi.fn(),
      onToggleGanttWorkstreamGroup: vi.fn(),
      onAddQuickTaskToWorkstream: vi.fn(),
      onToggleTodoDoneFromGantt: vi.fn(),
      onPushTodoTo1on1: vi.fn(),
      onOpenQuickUpdate: vi.fn(),
      onSetDelegatedReturnDate: vi.fn(),
      onScheduleTodoAtDateFromGantt: vi.fn(),
      onGanttHoverEnter: vi.fn(),
      onGanttHoverLeave: vi.fn(),
      onGanttMilestoneHoverEnter: vi.fn(),
    },
    ...overrides,
  };
}

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceBoardHost exposes syncTodosBoard on window.__secretaryWorkspaceBoardBridge and renders
 *      TodosBoardView inside #todos-board-slot without disturbing #notes-board-slot.
 *    - TodosOverlaysHost registers window.__secretaryTodosOverlaysBridge, renders the todo card context
 *      menu (with SVG icons, action execution, and Escape close), renders the quick-update checkpoint
 *      popover (#quick-update-date, #quick-update-type, #quick-update-text), and renders the Eisenhower
 *      quadrant detail overlay (#eisenhower-quadrant-overlay) with card/empty views.
 * 2. Regression Target:
 *    - Fails if syncTodosBoard breaks slot isolation, context menu items drop click handlers or fail to
 *      dismiss, quick-update controls lose their IDs or save handler, or quadrant overlay breaks close/add.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for TodosBoardView and TodosOverlaysHost.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets stores, DOM, and window bridges in afterEach.
 */

describe('TodosBoardView & TodosOverlaysHost React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="swimlane-board"></div>`;
    resetWorkspaceBoardStore();
    resetTodosOverlaysStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetWorkspaceBoardStore();
    resetTodosOverlaysStore();
    delete window.__secretaryWorkspaceBoardBridge;
    delete window.__secretaryTodosOverlaysBridge;
    document.body.innerHTML = '';
  });

  it('syncs TodosBoardView into #todos-board-slot while keeping sibling notes slot intact', () => {
    render(<WorkspaceBoardHost />);
    const bridge = window.__secretaryWorkspaceBoardBridge!;

    act(() => {
      bridge.syncNotesBoard({ kind: 'empty', message: 'Notes stay here' });
    });

    act(() => {
      bridge.syncTodosBoard(createTodosBoardState());
    });

    const notesSlot = document.getElementById('notes-board-slot')!;
    const todosSlot = document.getElementById('todos-board-slot')!;
    expect(todosSlot.dataset.active).toBe('true');
    expect(notesSlot.dataset.active).toBe('false');
    expect(todosSlot.querySelector('[data-react-todos-board="true"]')?.textContent).toContain(
      'Eisenhower Matrix',
    );
    expect(todosSlot.querySelector('#eisenhower-map-canvas')).not.toBeNull();
    expect(todosSlot.querySelector('#delegated-tasks-gantt-section')).not.toBeNull();
    expect(notesSlot.querySelector('[data-react-notes-board="empty"]')?.textContent).toBe(
      'Notes stay here',
    );
  });

  it('renders todo context menu, invokes click callback, and dismisses on Escape', async () => {
    render(<TodosOverlaysHost />);
    const bridge = window.__secretaryTodosOverlaysBridge!;
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    act(() => {
      bridge.openContextMenu({
        pageX: 140,
        pageY: 160,
        items: [
          {
            id: 'edit',
            icon: 'edit',
            text: 'Edit Todo',
            tooltip: 'Open todo editor',
            onClick: onEdit,
          },
          {
            id: 'delete',
            icon: 'trash',
            text: 'Delete',
            tooltip: 'Delete todo',
            danger: true,
            onClick: onDelete,
          },
        ],
      });
    });

    const menu = document.querySelector('[data-react-todo-context-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    const btns = Array.from(menu.querySelectorAll('.ctx-btn'));
    expect(btns).toHaveLength(2);

    await act(async () => {
      fireEvent.click(btns[0]);
    });
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-react-todo-context-menu="true"]')).toBeNull();

    // Reopen and verify Escape closes
    act(() => {
      bridge.openContextMenu({
        pageX: 90,
        pageY: 90,
        items: [
          {
            id: 'edit',
            icon: 'edit',
            text: 'Edit Todo',
            tooltip: 'Open todo editor',
            onClick: onEdit,
          },
        ],
      });
    });
    expect(document.querySelector('[data-react-todo-context-menu="true"]')).not.toBeNull();
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(document.querySelector('[data-react-todo-context-menu="true"]')).toBeNull();
  });

  it('renders quick update popover fields, triggers onSave, and dismisses cleanly', async () => {
    render(<TodosOverlaysHost />);
    const bridge = window.__secretaryTodosOverlaysBridge!;
    const onSave = vi.fn();

    act(() => {
      bridge.openQuickUpdate({
        todoId: 'todo-99',
        defaultDate: '2026-12-14',
        clientX: 100,
        clientY: 120,
        onSave,
      });
    });

    const popover = document.querySelector('[data-react-quick-update-popover="true"]') as HTMLElement;
    expect(popover).not.toBeNull();

    const dateInput = document.getElementById('quick-update-date') as HTMLInputElement;
    const typeSelect = document.getElementById('quick-update-type') as HTMLSelectElement;
    const textArea = document.getElementById('quick-update-text') as HTMLTextAreaElement;
    expect(dateInput.value).toBe('2026-12-14');
    expect(typeSelect.value).toBe('general_update');

    fireEvent.change(textArea, { target: { value: 'Reviewed PR #12' } });
    await act(async () => {
      fireEvent.click(popover.querySelector('.btn-save') as HTMLElement);
    });
    expect(onSave).toHaveBeenCalledWith('todo-99');

    act(() => {
      bridge.closeQuickUpdate();
    });
    expect(document.querySelector('[data-react-quick-update-popover="true"]')).toBeNull();
  });

  it('renders Eisenhower quadrant detail overlay with TodoCard items/empty state and create/close handlers', () => {
    render(<TodosOverlaysHost />);
    const bridge = window.__secretaryTodosOverlaysBridge!;
    const onCreateInQuadrant = vi.fn();
    const onOpenTodo = vi.fn();
    const onToggleTodoStar = vi.fn();

    act(() => {
      bridge.openQuadrantOverlay({
        qKey: 'Q1',
        color: '#ef4444',
        actionTitle: 'Do First',
        count: 1,
        cards: [createSampleCard()],
        callbacks: createCardCallbacks({ onOpenTodo, onToggleTodoStar }),
        onCreateInQuadrant,
      });
    });

    const overlay = document.getElementById('eisenhower-quadrant-overlay')!;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('data-user-opened')).toBe('true');
    const body = document.getElementById('eisenhower-quadrant-modal-body')!;
    expect(body.textContent).toContain('Ship React migration');

    fireEvent.click(body.querySelector('.todo-star-toggle') as HTMLElement);
    expect(onToggleTodoStar).toHaveBeenCalledWith('todo-1');
    expect(onOpenTodo).not.toHaveBeenCalled();

    fireEvent.click(body.querySelector('.todo-board-card') as HTMLElement);
    expect(onOpenTodo).toHaveBeenCalledWith('todo-1');

    fireEvent.click(overlay.querySelector('.btn-accent') as HTMLElement);
    expect(onCreateInQuadrant).toHaveBeenCalledWith('Q1');

    // Reopen empty quadrant state and close via Escape
    act(() => {
      bridge.openQuadrantOverlay({
        qKey: 'Q4',
        color: '#6b7280',
        actionTitle: 'Delegate / Drop',
        count: 0,
        cards: [],
        callbacks: createCardCallbacks(),
        onCreateInQuadrant,
      });
    });
    expect(document.querySelector('.eisenhower-overlay-empty')).not.toBeNull();

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(document.getElementById('eisenhower-quadrant-overlay')).toBeNull();
  });
});
