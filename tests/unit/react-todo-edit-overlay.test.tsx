import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { TodoEditOverlay } from '../../src/components/todo-editor/TodoEditOverlay';
import { TodoMatrixPickerModal } from '../../src/components/todo-editor/TodoMatrixPickerModal';
import '../../src/bridge/stateBus';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - TodoEditOverlay portals the full Todo Edit Overlay (#todo-edit-overlay) with one-time
 *      callback refs (initHiddenDisplay, initReadOnly, initWorkstreamSelect, initStatusIcon,
 *      initTextOnce) preserving imperative DOM mutations across React re-renders (i18n:change),
 *      childless dynamic containers, and legacy action delegation.
 *    - TodoMatrixPickerModal portals #todo-matrix-picker-overlay with SVG quadrant gradients,
 *      labels, dot marker, and Cancel/Apply Position controls.
 * 2. Regression Target:
 *    - Fails if any Todo overlay / Matrix Picker ID, input name/id pairing, callback-ref
 *      persistence across i18n updates, or window handler wiring breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated happy-dom unit suite for TodoEditOverlay and TodoMatrixPickerModal (paired
 *      with button contract coverage in app-buttons-overlays-and-modals.test.js and live E2E
 *      in tests/e2e/react-overlay-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up DOM, React trees, and window globals in afterEach.
 */

describe('TodoEditOverlay & TodoMatrixPickerModal React Modules', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="todo-edit-overlay"></div>
      <div id="todo-matrix-picker-overlay"></div>
    `;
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

  it('portals full Todo Edit Overlay and preserves imperative state across i18n updates', () => {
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

    // Simulate imperative mutations from app-todos-board.js
    titleInp.readOnly = false;
    todoDeleteBtn.style.display = 'inline-flex';
    recControls.style.display = 'flex';
    mergePanel.style.display = 'block';

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'fr' });
    });

    // Imperative mutations survive React re-renders
    expect(titleInp.readOnly).toBe(false);
    expect(todoDeleteBtn.style.display).toBe('inline-flex');
    expect(recControls.style.display).toBe('flex');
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
    expect(onTodoRecurrenceToggle).toHaveBeenCalledWith(true);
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
});
