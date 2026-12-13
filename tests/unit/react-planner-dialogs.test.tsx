import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - PlannerDialogsHost registers `window.__secretaryPlannerDialogsBridge` with progress,
 *      recurrence scope prompt, delete confirm (including `#planner-delete-note-checkbox`),
 *      and keyboard shortcuts modal controls.
 *    - Resolves Promises with exact scope choices (`only` | `following` | `all` | null),
 *      exact delete result (`{ confirmed, deleteBlocNote }`), updates percentage/detail on
 *      progress overlays, dismisses scope/delete/shortcuts dialogs cleanly via buttons/Escape/backdrop,
 *      and attaches distinct localized tooltips (`title != textContent`) to all interactive buttons.
 * 2. Regression Target:
 *    - Fails if bridge registration, promise settlement values, Enter/Escape keyboard handlers,
 *      checkbox state wiring, form field id/name attributes, or shortcut rows regress.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerDialogsHost` and `plannerDialogsStore`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window globals cleanly in `afterEach`.
 */
describe('PlannerDialogsHost React Component', () => {
  beforeEach(() => {
    resetPlannerDialogsStore();
    window.t = (key: string, fallbackOrVars?: Record<string, string | number> | string) => {
      if (typeof fallbackOrVars === 'string') return fallbackOrVars;
      if (
        fallbackOrVars &&
        typeof fallbackOrVars === 'object' &&
        typeof fallbackOrVars.fallback === 'string'
      ) {
        return fallbackOrVars.fallback;
      }
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    resetPlannerDialogsStore();
    vi.restoreAllMocks();
    delete window.__secretaryPlannerDialogsBridge;
    delete window.t;
  });

  it('shows, updates, and hides Planner progress overlay via __secretaryPlannerDialogsBridge', () => {
    render(<PlannerDialogsHost />);
    expect(document.querySelector('[data-react-planner-progress="true"]')).toBeNull();

    act(() => {
      window.__secretaryPlannerDialogsBridge?.showProgress({
        title: 'Creating bloc',
        message: 'Scheduling event...',
      });
    });

    const overlay = document.querySelector('[data-react-planner-progress="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.querySelector('.planner-progress-title')?.textContent).toBe('Creating bloc');
    expect(overlay.querySelector('.planner-progress-message')?.textContent).toBe('Scheduling event...');
    expect(overlay.querySelector('.planner-progress-percent')?.textContent).toBe('0%');
    expect((overlay.querySelector('.planner-progress-detail') as HTMLElement).style.display).toBe('none');

    act(() => {
      window.__secretaryPlannerDialogsBridge?.updateProgress({
        message: 'Creating linked note...',
        detail: 'Writing notes/sync.html',
        percentage: 65,
      });
    });

    expect(overlay.querySelector('.planner-progress-message')?.textContent).toBe('Creating linked note...');
    expect(overlay.querySelector('.planner-progress-percent')?.textContent).toBe('65%');
    expect((overlay.querySelector('.planner-progress-bar-fill') as HTMLElement).style.width).toBe('65%');
    const detailEl = overlay.querySelector('.planner-progress-detail') as HTMLElement;
    expect(detailEl.style.display).toBe('block');
    expect(detailEl.textContent).toBe('Writing notes/sync.html');

    act(() => {
      window.__secretaryPlannerDialogsBridge?.hideProgress();
    });
    expect(document.querySelector('[data-react-planner-progress="true"]')).toBeNull();
  });

  it('resolves recurrence scope prompt choices, Escape, and backdrop cancel cleanly', async () => {
    render(<PlannerDialogsHost />);

    let scopePromise!: Promise<'only' | 'following' | 'all' | null>;
    act(() => {
      scopePromise = window.__secretaryPlannerDialogsBridge!.openScopePrompt({
        title: 'Edit Event',
        message: 'Which blocs should be edited?',
        isDelete: false,
      });
    });

    const dialogOverlay = document.querySelector('[data-react-planner-scope-dialog="true"]') as HTMLElement;
    const buttons = Array.from(dialogOverlay.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons.length).toBe(4);
    for (const btn of buttons) {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    }

    fireEvent.click(buttons[1]); // following
    expect(await scopePromise).toBe('following');
    expect(document.querySelector('[data-react-planner-scope-dialog="true"]')).toBeNull();

    let escPromise!: Promise<'only' | 'following' | 'all' | null>;
    act(() => {
      escPromise = window.__secretaryPlannerDialogsBridge!.openScopePrompt({
        title: 'Delete Event',
        message: 'Which blocs should be deleted?',
        isDelete: true,
      });
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(await escPromise).toBeNull();

    let backdropPromise!: Promise<'only' | 'following' | 'all' | null>;
    act(() => {
      backdropPromise = window.__secretaryPlannerDialogsBridge!.openScopePrompt({
        title: 'Delete Event',
        message: 'Which blocs should be deleted?',
        isDelete: true,
      });
    });
    fireEvent.click(document.querySelector('[data-react-planner-scope-dialog="true"]')!);
    expect(await backdropPromise).toBeNull();
  });

  it('resolves delete confirmation with optional bloc-note checkbox and keyboard Enter/Escape', async () => {
    render(<PlannerDialogsHost />);

    let confirmPromise!: ReturnType<NonNullable<typeof window.__secretaryPlannerDialogsBridge>['openDeleteConfirm']>;
    act(() => {
      confirmPromise = window.__secretaryPlannerDialogsBridge!.openDeleteConfirm({
        message: 'Delete "Weekly Sync"?',
        noteTitle: 'Weekly Sync Note',
      });
    });

    const dialogOverlay = document.querySelector('[data-react-planner-delete-dialog="true"]') as HTMLElement;
    const checkbox = document.getElementById('planner-delete-note-checkbox') as HTMLInputElement;
    expect(checkbox).not.toBeNull();
    expect(checkbox.name).toBe('planner-delete-note-checkbox');
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    const deleteBtn = dialogOverlay.querySelector('button.btn-danger') as HTMLButtonElement;
    expect(deleteBtn.title).toBe('Confirm deleting the selected calendar block');
    expect(deleteBtn.title).not.toBe(deleteBtn.textContent?.trim());
    fireEvent.click(deleteBtn);

    expect(await confirmPromise).toEqual({ confirmed: true, deleteBlocNote: true });
    expect(document.querySelector('[data-react-planner-delete-dialog="true"]')).toBeNull();

    let cancelPromise!: ReturnType<NonNullable<typeof window.__secretaryPlannerDialogsBridge>['openDeleteConfirm']>;
    act(() => {
      cancelPromise = window.__secretaryPlannerDialogsBridge!.openDeleteConfirm({
        message: 'Delete "Focus"?',
      });
    });
    expect(document.getElementById('planner-delete-note-checkbox')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(await cancelPromise).toEqual({ confirmed: false, deleteBlocNote: false });

    let enterPromise!: ReturnType<NonNullable<typeof window.__secretaryPlannerDialogsBridge>['openDeleteConfirm']>;
    act(() => {
      enterPromise = window.__secretaryPlannerDialogsBridge!.openDeleteConfirm({
        message: 'Delete "Focus"?',
      });
    });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(await enterPromise).toEqual({ confirmed: true, deleteBlocNote: false });
  });

  it('opens and closes Planner keyboard shortcuts modal cleanly', () => {
    render(<PlannerDialogsHost />);

    act(() => {
      window.__secretaryPlannerDialogsBridge?.openShortcuts();
    });

    const shortcutsModal = document.querySelector('[data-react-planner-shortcuts-modal="true"]') as HTMLElement;
    expect(shortcutsModal).not.toBeNull();
    expect(shortcutsModal.querySelectorAll('.planner-shortcut-item').length).toBe(10);

    const closeBtns = Array.from(shortcutsModal.querySelectorAll('button')) as HTMLButtonElement[];
    expect(closeBtns.length).toBe(2);
    for (const btn of closeBtns) {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    }

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-react-planner-shortcuts-modal="true"]')).toBeNull();
  });
});
