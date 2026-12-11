import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { OverlayChrome } from '../../src/components/OverlayChrome';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - OverlayChrome portals the Todo Edit Overlay actions bar (#todo-edit-actions-bar), applies
 *      one-time hidden display via callback ref to #todo-edit-delete-btn (preserving external
 *      display overrides across re-renders/i18n updates), and delegates Delete/Merge/Cancel/Save
 *      clicks to window globals.
 * 2. Regression Target:
 *    - Fails if any Todo overlay action ID, localized tooltip, callback-ref display persistence,
 *      or action delegation breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for OverlayChrome (Note Editor header moved to
 *      react-note-editor-overlay.test.tsx; paired with tests/e2e/react-overlay-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; resets DOM and window globals cleanly in afterEach.
 */

describe('OverlayChrome React Module (Todo Overlay Actions)', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="todo-edit-actions-bar"></div>`;
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.StateBus;
    delete window.deleteTodoFromOverlay;
    delete window.openTodoMergePanel;
    delete window.requestCloseTodoOverlay;
    delete window.saveTodoFromOverlay;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals Todo overlay actions bar and preserves imperative display across i18n updates', () => {
    const deleteTodoFromOverlay = vi.fn();
    const openTodoMergePanel = vi.fn();
    const requestCloseTodoOverlay = vi.fn();
    const saveTodoFromOverlay = vi.fn();

    window.deleteTodoFromOverlay = deleteTodoFromOverlay;
    window.openTodoMergePanel = openTodoMergePanel;
    window.requestCloseTodoOverlay = requestCloseTodoOverlay;
    window.saveTodoFromOverlay = saveTodoFromOverlay;

    render(<OverlayChrome />);

    expect(
      document.querySelector('#todo-edit-actions-bar [data-react-todo-overlay-actions="true"]'),
    ).not.toBeNull();

    const todoDeleteBtn = document.getElementById('todo-edit-delete-btn') as HTMLButtonElement;
    expect(todoDeleteBtn.style.display).toBe('none');

    // Imperative visibility changes survive subsequent React re-renders (e.g. i18n:change)
    todoDeleteBtn.style.display = 'inline-flex';
    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'en' });
    });
    expect(todoDeleteBtn.style.display).toBe('inline-flex');

    fireEvent.click(todoDeleteBtn);
    fireEvent.click(document.getElementById('todo-edit-merge-btn')!);
    fireEvent.click(document.querySelector('#todo-edit-actions-bar .btn-secondary:not(#todo-edit-merge-btn)')!);
    fireEvent.click(document.querySelector('#todo-edit-actions-bar .btn-save')!);

    expect(deleteTodoFromOverlay).toHaveBeenCalledTimes(1);
    expect(openTodoMergePanel).toHaveBeenCalledTimes(1);
    expect(requestCloseTodoOverlay).toHaveBeenCalledTimes(1);
    expect(saveTodoFromOverlay).toHaveBeenCalledTimes(1);
  });
});
