import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { TodosOverlaysHost } from '../../src/components/board/TodosOverlaysHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';
import { resetTodosOverlaysStore } from '../../src/store/todosOverlaysStore';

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
      bridge.syncTodosBoard({
        html: '<div class="eisenhower-container"><div class="eisenhower-header-toolbar">Matrix</div></div>',
        renderKey: 42,
      });
    });

    const notesSlot = document.getElementById('notes-board-slot')!;
    const todosSlot = document.getElementById('todos-board-slot')!;
    expect(todosSlot.dataset.active).toBe('true');
    expect(notesSlot.dataset.active).toBe('false');
    expect(todosSlot.querySelector('[data-react-todos-board="true"]')?.textContent).toContain('Matrix');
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

  it('renders Eisenhower quadrant detail overlay with cards/empty state and create/close handlers', () => {
    render(<TodosOverlaysHost />);
    const bridge = window.__secretaryTodosOverlaysBridge!;
    const onCreateInQuadrant = vi.fn();

    act(() => {
      bridge.openQuadrantOverlay({
        qKey: 'Q1',
        color: '#ef4444',
        actionTitle: 'Do First',
        count: 1,
        cardsHtml: '<div class="todo-card">Ship React migration</div>',
        onCreateInQuadrant,
      });
    });

    const overlay = document.getElementById('eisenhower-quadrant-overlay')!;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('data-user-opened')).toBe('true');
    expect(document.getElementById('eisenhower-quadrant-modal-body')?.textContent).toContain(
      'Ship React migration',
    );

    fireEvent.click(overlay.querySelector('.btn-accent') as HTMLElement);
    expect(onCreateInQuadrant).toHaveBeenCalledWith('Q1');

    // Reopen empty quadrant state and close via Escape
    act(() => {
      bridge.openQuadrantOverlay({
        qKey: 'Q4',
        color: '#6b7280',
        actionTitle: 'Delegate / Drop',
        count: 0,
        cardsHtml: '',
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
