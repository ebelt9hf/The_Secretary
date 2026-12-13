import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { AttachContextModal } from '../../src/components/modals/AttachContextModal';
import { resetAttachContextStore } from '../../src/store/attachContextStore';
import type { RetroNoteEntry, RetroPlannerEvent, RetroTodoEntry } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `AttachContextModal` registers `window.__secretaryAttachContextBridge` (`open`, `update`,
 *      `close`) on mount and deletes it on unmount, opens/closes `#modal-attach-context` via
 *      `<Modal>` (close button, Escape, backdrop), switches across `notes`/`tasks`/`events`/
 *      `decisions` tabs, filters items live via `#attach-modal-search`, renders checked state
 *      for already-attached IDs, and delegates row clicks to `AIChatController.toggleAttachNote`,
 *      `toggleAttachTask`, and `toggleAttachEvent`.
 * 2. Regression Target:
 *    - Fails if bridge registration/teardown breaks, modal visibility/close handlers break, tab
 *      switching omits a tab or empty state, search filtering stops matching fields, checkbox
 *      checked state diverges from `attached*` props, or click delegation stops firing.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated unit suite for `AttachContextModal` and `attachContextStore` (`react-workspace-modals.test.tsx`
 *      only checks the un-opened portal host renders in `WorkspaceModals`).
 * 4. Production Code Footprint:
 *    - Uses `resetAttachContextStore()` in `beforeEach`/`afterEach` and standard DOM/window stubs;
 *      zero test-only code paths in production.
 */

const SAMPLE_NOTES: RetroNoteEntry[] = [
  {
    id: 'n1',
    path: 'notes/sprint.html',
    title: 'Sprint Planning',
    date: '2026-09-10',
    group_tags: ['Engineering'],
    decisions: ['Adopt React modals'],
  },
  {
    id: 'n2',
    path: 'notes/design.html',
    title: 'Design Critique',
    date: '2026-09-12',
    group_tags: ['UX'],
    decisions: [],
  },
];

const SAMPLE_TASKS: RetroTodoEntry[] = [
  { id: 't1', title: 'Audit accessibility', priority: 'P1', owner: 'Alice' },
  { id: 't2', title: 'Refactor storage', priority: 'P2', owner: 'Bob' },
];

const SAMPLE_EVENTS: RetroPlannerEvent[] = [
  {
    id: 'ev1',
    title: 'Architecture Sync',
    date: '2026-09-15',
    startTime: '10:00',
    type: 'sync',
    collaborators: ['Carol'],
  },
  {
    id: 'ev2',
    title: 'Client Call',
    date: '2026-09-16',
    startTime: '14:00',
    type: 'call',
    collaborators: ['Dave'],
  },
];

describe('AttachContextModal & attachContextStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetAttachContextStore();
    document.body.innerHTML = '<div id="modal-attach-context" class="modal-backdrop"></div>';
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetAttachContextStore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.AIChatController;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('registers __secretaryAttachContextBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<AttachContextModal />);
    expect(window.__secretaryAttachContextBridge).toBeDefined();
    expect(typeof window.__secretaryAttachContextBridge?.open).toBe('function');
    expect(typeof window.__secretaryAttachContextBridge?.update).toBe('function');
    expect(typeof window.__secretaryAttachContextBridge?.close).toBe('function');

    unmount();
    expect(window.__secretaryAttachContextBridge).toBeUndefined();
  });

  it('opens #modal-attach-context, focuses search input, and closes via button, Escape, and backdrop', () => {
    render(<AttachContextModal />);
    const backdrop = document.getElementById('modal-attach-context')!;
    expect(backdrop.classList.contains('active')).toBe(false);

    act(() => {
      window.__secretaryAttachContextBridge?.open({
        tab: 'notes',
        notes: SAMPLE_NOTES,
        tasks: SAMPLE_TASKS,
        events: SAMPLE_EVENTS,
      });
    });
    expect(backdrop.classList.contains('active')).toBe(true);

    act(() => {
      vi.runAllTimers();
    });
    const searchInput = document.getElementById('attach-modal-search') as HTMLInputElement;
    expect(document.activeElement).toBe(searchInput);

    // Close via Close button
    const closeBtn = backdrop.querySelector('.modal-close-icon-btn') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    fireEvent.click(closeBtn);
    expect(backdrop.classList.contains('active')).toBe(false);

    // Re-open and close via Escape key
    act(() => {
      window.__secretaryAttachContextBridge?.open({ tab: 'notes', notes: SAMPLE_NOTES });
    });
    expect(backdrop.classList.contains('active')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(backdrop.classList.contains('active')).toBe(false);

    // Re-open and close via backdrop click
    act(() => {
      window.__secretaryAttachContextBridge?.open({ tab: 'notes', notes: SAMPLE_NOTES });
    });
    expect(backdrop.classList.contains('active')).toBe(true);
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(backdrop.classList.contains('active')).toBe(false);
  });

  it('switches across all 4 tabs, filters results live, reflects checked state, and delegates toggle clicks', () => {
    const toggleAttachNote = vi.fn();
    const toggleAttachTask = vi.fn();
    const toggleAttachEvent = vi.fn();
    window.AIChatController = {
      toggleAttachNote,
      toggleAttachTask,
      toggleAttachEvent,
    };

    render(<AttachContextModal />);
    act(() => {
      window.__secretaryAttachContextBridge?.open({
        tab: 'notes',
        notes: SAMPLE_NOTES,
        tasks: SAMPLE_TASKS,
        events: SAMPLE_EVENTS,
        attachedNotes: ['notes/sprint.html'],
        attachedTasks: ['t2'],
        attachedEvents: ['ev1'],
      });
    });

    const results = document.getElementById('attach-modal-results-list')!;
    expect(results.textContent).toContain('Sprint Planning');
    expect(results.textContent).toContain('Design Critique');
    expect(
      (document.getElementById('chat-attach-note-notes/sprint.html') as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      (document.getElementById('chat-attach-note-notes/design.html') as HTMLInputElement).checked,
    ).toBe(false);

    // Click note row -> delegates to toggleAttachNote
    fireEvent.click(results.children[1]);
    expect(toggleAttachNote).toHaveBeenCalledTimes(1);
    expect(toggleAttachNote).toHaveBeenCalledWith('notes/design.html');

    // Filter notes by group tag
    const searchInput = document.getElementById('attach-modal-search') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'engineering' } });
    expect(results.textContent).toContain('Sprint Planning');
    expect(results.textContent).not.toContain('Design Critique');

    // Clear search and switch to Tasks tab
    fireEvent.change(searchInput, { target: { value: '' } });
    const tabButtons = Array.from(document.querySelectorAll('#attach-modal-content .md-tab')) as HTMLButtonElement[];
    expect(tabButtons).toHaveLength(4);

    fireEvent.click(tabButtons[1]); // Tasks
    expect(tabButtons[1].classList.contains('active')).toBe(true);
    expect(results.textContent).toContain('Audit accessibility');
    expect(results.textContent).toContain('Refactor storage');
    expect((document.getElementById('chat-attach-task-t1') as HTMLInputElement).checked).toBe(false);
    expect((document.getElementById('chat-attach-task-t2') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(results.children[0]);
    expect(toggleAttachTask).toHaveBeenCalledTimes(1);
    expect(toggleAttachTask).toHaveBeenCalledWith('t1');

    // Switch to Events tab & filter by collaborator
    fireEvent.click(tabButtons[2]); // Events
    expect(results.textContent).toContain('Architecture Sync');
    expect(results.textContent).toContain('Client Call');
    expect((document.getElementById('chat-attach-event-ev1') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(results.children[1]);
    expect(toggleAttachEvent).toHaveBeenCalledTimes(1);
    expect(toggleAttachEvent).toHaveBeenCalledWith('ev2');

    fireEvent.change(searchInput, { target: { value: 'carol' } });
    expect(results.textContent).toContain('Architecture Sync');
    expect(results.textContent).not.toContain('Client Call');

    // Clear search and switch to Decisions tab
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(tabButtons[3]); // Decisions
    expect(results.textContent).toContain('Adopt React modals');
    expect(results.textContent).toContain('Sprint Planning');
    expect(
      (document.getElementById('chat-attach-decision-notes/sprint.html-0') as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.click(results.children[0]);
    expect(toggleAttachNote).toHaveBeenCalledTimes(2);
    expect(toggleAttachNote).toHaveBeenLastCalledWith('notes/sprint.html');

    // Unmatched search shows localized empty state
    fireEvent.change(searchInput, { target: { value: 'nonexistent-query' } });
    expect(results.textContent).toContain('No decisions found');
  });
});
