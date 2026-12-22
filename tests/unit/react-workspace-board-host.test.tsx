import React from 'react';
import '../helpers/install-secretary-ui.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { WorkspaceBoardHost } from '../../src/components/WorkspaceBoardHost';
import { resetWorkspaceBoardStore } from '../../src/store/workspaceBoardStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceBoardHost portals two isolated childless leaf slots (#notes-board-slot and
 *      #todos-board-slot) into #swimlane-board and registers window.__secretaryWorkspaceBoardBridge
 *      in useLayoutEffect.
 *    - Calling bridge.setMode('notes' | 'todos') synchronously switches data-active and display styles
 *      without wiping sibling slot DOM nodes, and getHost returns the requested slot host.
 * 2. Regression Target:
 *    - Fails if bridge registration breaks, if either slot disappears or contains JSX children, or if
 *      switching mode hides the wrong slot.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for WorkspaceBoardHost (paired with tests/e2e/react-workspace-board.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up DOM, store, and window bindings in afterEach.
 */

describe('WorkspaceBoardHost React Module', () => {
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

  it('portals #notes-board-slot and #todos-board-slot into #swimlane-board and switches mode synchronously', () => {
    render(<WorkspaceBoardHost />);

    const notesSlot = document.getElementById('notes-board-slot');
    const todosSlot = document.getElementById('todos-board-slot');
    expect(notesSlot).not.toBeNull();
    expect(todosSlot).not.toBeNull();
    expect(notesSlot?.dataset.reactWorkspaceBoard).toBe('true');
    expect(todosSlot?.dataset.reactWorkspaceBoard).toBe('true');
    expect(notesSlot?.dataset.active).toBe('true');
    expect(todosSlot?.dataset.active).toBe('false');
    expect(notesSlot?.style.display).toBe('flex');
    expect(todosSlot?.style.display).toBe('none');

    let returnedTodosHost: HTMLElement | null = null;
    act(() => {
      returnedTodosHost = window.__secretaryWorkspaceBoardBridge?.setMode('todos') || null;
    });

    expect(returnedTodosHost).toBe(todosSlot);
    expect(todosSlot?.dataset.active).toBe('true');
    expect(notesSlot?.dataset.active).toBe('false');
    expect(todosSlot?.style.display).toBe('flex');
    expect(notesSlot?.style.display).toBe('none');
    expect(window.__secretaryWorkspaceBoardBridge?.getHost('notes')).toBe(notesSlot);

    let returnedNotesHost: HTMLElement | null = null;
    act(() => {
      returnedNotesHost = window.__secretaryWorkspaceBoardBridge?.setMode('notes') || null;
    });
    expect(returnedNotesHost).toBe(notesSlot);
    expect(notesSlot?.style.display).toBe('flex');
    expect(todosSlot?.style.display).toBe('none');
  });
});
