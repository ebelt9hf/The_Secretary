import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { TodoEditOverlay } from '../../src/components/todo-editor/TodoEditOverlay';
import { TodoMatrixPickerModal } from '../../src/components/todo-editor/TodoMatrixPickerModal';
import '../../src/bridge/stateBus';
import { resetTodoEditorStore, updateTodoEditorState } from '../../src/store/todosOverlaysStore';
import { overlaysRepository } from '../../src/store/ui/overlaysRepository';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - TodoEditOverlay and TodoMatrixPickerModal render from `overlaysRepository` and the todo editor
 *      store, and `src/modules/todosBoard.ts` drives them only through these.
 * 2. Regression Target:
 *    - Fails if a field, list, visibility, busy state or handler of the two overlays is not wired.
 * 3. Coverage Overlap & Redundancy:
 *    - Button contracts: app-buttons-overlays-and-modals.test.js. Live: e2e/react-overlay-chrome.spec.js.
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up React trees, stores and window globals in afterEach.
 */

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

describe('TodoEditOverlay & TodoMatrixPickerModal React Modules', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal(['js/app-state.js']);
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    resetTodoEditorStore();
    overlaysRepository.set('todoEdit', false);
    overlaysRepository.set('todoMatrixPicker', false);
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.deleteTodoFromOverlay;
    delete window.openTodoMergePanel;
    delete window.closeTodoMergePanel;
    delete window.confirmExecuteTodoMerge;
    delete window.requestCloseTodoOverlay;
    delete window.closeTodoOverlay;
    delete window.saveTodoFromOverlay;
    delete window.enableTodoModalTitleEdit;
    delete window.finishTodoModalTitleEdit;
    delete window.openSingleTodoMatrixPicker;
    delete window.closeSingleTodoMatrixPicker;
    delete window.confirmSingleTodoMatrixPicker;
    delete window.toggleTodoStatusCombo;
    delete window.selectTodoModalStatus;
    delete window.onTodoRecurrenceToggle;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals full Todo Edit Overlay and keeps its state across i18n updates', () => {
    const deleteTodoFromOverlay = vi.fn();
    const openTodoMergePanel = vi.fn();
    const requestCloseTodoOverlay = vi.fn();
    const saveTodoFromOverlay = vi.fn();
    const enableTodoModalTitleEdit = vi.fn();
    const openSingleTodoMatrixPicker = vi.fn();
    const toggleTodoStatusCombo = vi.fn();
    const selectTodoModalStatus = vi.fn();
    const onTodoRecurrenceToggle = vi.fn();

    window.deleteTodoFromOverlay = deleteTodoFromOverlay;
    window.openTodoMergePanel = openTodoMergePanel;
    window.requestCloseTodoOverlay = requestCloseTodoOverlay;
    window.saveTodoFromOverlay = saveTodoFromOverlay;
    window.enableTodoModalTitleEdit = enableTodoModalTitleEdit;
    window.openSingleTodoMatrixPicker = openSingleTodoMatrixPicker;
    window.toggleTodoStatusCombo = toggleTodoStatusCombo;
    window.selectTodoModalStatus = selectTodoModalStatus;
    window.onTodoRecurrenceToggle = onTodoRecurrenceToggle;

    render(<TodoEditOverlay />);

    expect(
      document.querySelector('#todo-edit-overlay [data-react-todo-overlay="true"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('#todo-edit-actions-bar [data-react-todo-overlay-actions="true"]'),
    ).not.toBeNull();

    const titleInp = document.getElementById('todo-edit-title') as HTMLInputElement;
    const todoDeleteBtn = document.getElementById('todo-edit-delete-btn') as HTMLButtonElement;
    const dueClearBtn = document.getElementById('todo-due-clear-btn') as HTMLButtonElement;
    const recControls = document.getElementById('todo-edit-recurrence-controls') as HTMLElement;
    const mergePanel = document.getElementById('todo-edit-merge-panel') as HTMLElement;

    expect(titleInp.readOnly).toBe(true);
    expect(todoDeleteBtn.style.display).toBe('none');
    expect(dueClearBtn.style.display).toBe('none');
    expect(recControls.style.display).toBe('none');
    expect(mergePanel.style.display).toBe('none');

    act(() => {
      updateTodoEditorState({
        isTitleEditing: true,
        isExistingTodo: true,
        isRecurrenceEnabled: true,
        isMergePanelOpen: true,
      });
    });
    expect(document.activeElement).toBe(byId('todo-edit-merge-search'));

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'fr' });
    });

    expect(titleInp.readOnly).toBe(false);
    expect(todoDeleteBtn.style.display).toBe('inline-flex');
    expect(recControls.style.display).toBe('inline-flex');
    expect(mergePanel.style.display).toBe('block');

    fireEvent.click(document.getElementById('todo-edit-title-btn')!);
    fireEvent.click(document.getElementById('todo-matrix-picker-btn')!);
    fireEvent.click(document.getElementById('todo-status-combo-trigger')!);
    fireEvent.click(document.querySelector('.todo-status-combo-option[data-status="wip"]')!);
    fireEvent.click(document.getElementById('todo-edit-recurrence-enabled')!);
    fireEvent.click(todoDeleteBtn);
    fireEvent.click(document.getElementById('todo-edit-merge-btn')!);
    fireEvent.click(
      document.querySelector('#todo-edit-actions-bar .todo-edit-actions-right .btn-secondary')!,
    );
    fireEvent.click(
      document.querySelector('#todo-edit-actions-bar .todo-edit-actions-right .btn-save')!,
    );

    expect(enableTodoModalTitleEdit).toHaveBeenCalledTimes(1);
    expect(openSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);
    expect(toggleTodoStatusCombo).toHaveBeenCalledTimes(1);
    expect(selectTodoModalStatus).toHaveBeenCalledWith('wip');
    expect(onTodoRecurrenceToggle).toHaveBeenCalledWith(false);
    expect(deleteTodoFromOverlay).toHaveBeenCalledTimes(1);
    expect(openTodoMergePanel).toHaveBeenCalledTimes(1);
    expect(requestCloseTodoOverlay).toHaveBeenCalledTimes(1);
    expect(saveTodoFromOverlay).toHaveBeenCalledTimes(1);
  });

  it('portals TodoMatrixPickerModal with SVG quadrants and close/confirm actions', () => {
    const closeSingleTodoMatrixPicker = vi.fn();
    const confirmSingleTodoMatrixPicker = vi.fn();
    window.closeSingleTodoMatrixPicker = closeSingleTodoMatrixPicker;
    window.confirmSingleTodoMatrixPicker = confirmSingleTodoMatrixPicker;

    render(<TodoMatrixPickerModal />);

    expect(
      document.querySelector('#todo-matrix-picker-overlay [data-react-todo-matrix-picker="true"]'),
    ).not.toBeNull();
    expect(document.getElementById('mp-q1')).not.toBeNull();
    expect(document.getElementById('mp-q2')).not.toBeNull();
    expect(document.getElementById('mp-q3')).not.toBeNull();
    expect(document.getElementById('mp-q4')).not.toBeNull();
    expect(document.getElementById('todo-matrix-picker-label')?.textContent).toBe('Task');

    fireEvent.click(document.getElementById('todo-matrix-picker-cancel-btn')!);
    fireEvent.click(document.getElementById('todo-matrix-picker-confirm-btn')!);
    fireEvent.click(document.querySelector('#todo-matrix-picker-overlay .overlay-close-btn')!);

    expect(closeSingleTodoMatrixPicker).toHaveBeenCalledTimes(2);
    expect(confirmSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);
  });

  it('portals #todo-edit-overlay and #todo-matrix-picker-overlay to document.body, follows the open state, and handles backdrop clicks safely', () => {
    const closeTodoOverlay = vi.fn();
    const closeSingleTodoMatrixPicker = vi.fn();
    window.closeTodoOverlay = closeTodoOverlay;
    window.closeSingleTodoMatrixPicker = closeSingleTodoMatrixPicker;

    render(
      <>
        <TodoEditOverlay />
        <TodoMatrixPickerModal />
      </>,
    );

    const todoBackdrop = document.getElementById('todo-edit-overlay') as HTMLDivElement;
    const matrixBackdrop = document.getElementById('todo-matrix-picker-overlay') as HTMLDivElement;

    expect(todoBackdrop.closest('body > .dialog-host')).not.toBeNull();
    expect(todoBackdrop.getAttribute('role')).toBe('dialog');
    expect(todoBackdrop.getAttribute('aria-modal')).toBe('true');
    expect(todoBackdrop.getAttribute('aria-labelledby')).toBe('todo-edit-title');
    expect(todoBackdrop.style.display).toBe('none');

    expect(matrixBackdrop.closest('body > .dialog-host')).not.toBeNull();
    expect(matrixBackdrop.getAttribute('role')).toBe('dialog');
    expect(matrixBackdrop.getAttribute('aria-modal')).toBe('true');
    expect(matrixBackdrop.getAttribute('aria-labelledby')).toBe('todo-matrix-picker-title');
    expect(matrixBackdrop.classList.contains('eisenhower-quadrant-overlay-backdrop')).toBe(true);
    expect(matrixBackdrop.style.display).toBe('none');

    act(() => {
      updateTodoEditorState({ zIndex: '4050' });
      overlaysRepository.set('todoEdit', true);
      overlaysRepository.set('todoMatrixPicker', true);
    });

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'de' });
    });

    expect(todoBackdrop.style.display).toBe('flex');
    expect(todoBackdrop.style.zIndex).toBe('4050');
    expect(matrixBackdrop.style.display).toBe('flex');
    expect(matrixBackdrop.classList.contains('visible')).toBe(true);

    // Drag-out guard: mousedown inside panel followed by click on backdrop must NOT close
    const todoPanel = todoBackdrop.querySelector('.overlay-panel') as HTMLElement;
    fireEvent.mouseDown(todoPanel);
    fireEvent.click(todoBackdrop);
    expect(closeTodoOverlay).not.toHaveBeenCalled();

    // Direct backdrop click closes
    fireEvent.mouseDown(todoBackdrop);
    fireEvent.click(todoBackdrop);
    expect(closeTodoOverlay).toHaveBeenCalledTimes(1);

    // Same for matrix picker backdrop
    const matrixPanel = matrixBackdrop.querySelector('.overlay-panel') as HTMLElement;
    fireEvent.mouseDown(matrixPanel);
    fireEvent.click(matrixBackdrop);
    expect(closeSingleTodoMatrixPicker).not.toHaveBeenCalled();

    fireEvent.mouseDown(matrixBackdrop);
    fireEvent.click(matrixBackdrop);
    expect(closeSingleTodoMatrixPicker).toHaveBeenCalledTimes(1);
  });
});
