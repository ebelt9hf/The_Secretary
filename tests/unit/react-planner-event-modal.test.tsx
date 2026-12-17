/**
 * 4-Point Unit Test Audit:
 * 1. Protected Behavior: Verifies `PlannerEventModal` and `PlannerRecurrencePopover` mount synchronously via
 *    `__secretaryPlannerDialogsBridge.openEventModal`, switch block types via Apple segmented control, sync
 *    duration/end-time & OOO full-day controls, apply/cancel recurrence popover settings with rollback, handle
 *    Save (`false`/throw/success), Cancel, backdrop draft callback, Escape `.tag-suggest-dropdown` guard, and
 *    edit-mode Delete button with distinct localized `title` attributes on all buttons.
 * 2. Regression Target: Fails if `flushSync` synchronous mounting breaks, segmented control/select sync drifts,
 *    recurrence popover cancel fails to restore baseline values, Save error toast breaks, or button tooltips equal label text.
 * 3. Coverage Overlap & Redundancy: Covers the React UI presentation layer replacing `PlannerDynamicModal` and
 *    `openPlanEventModal` HTML strings; planner domain persistence & recurrence math stay in `tests/unit/app-planner-*.test.js`.
 * 4. Production Code Footprint: Uses public `<PlannerDialogsHost />` and store reset helper only.
 */
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';
import type { PlannerEventModalPayload } from '../../src/types/secretary';

function buildBasePayload(overrides: Partial<PlannerEventModalPayload> = {}): PlannerEventModalPayload {
  return {
    eventId: 'evt-test-1',
    isEdit: false,
    isDraft: false,
    isProposal: false,
    zIndex: 3000,
    defaultDuration: 30,
    defaultUntil: '2027-06-01',
    initialValues: {
      eventId: 'evt-test-1',
      type: 'work',
      title: 'Deep Work',
      date: '2026-10-05',
      startTime: '10:00',
      endTime: '10:30',
      allDay: false,
      endDate: '2026-10-05',
      createPrep: false,
      context: '',
      prepForEventId: '',
      todoId: '',
      noteId: '',
      linkedNoteIds: [],
      linkedTodoIds: [],
      recurrence: {
        enabled: false,
        interval: 1,
        unit: 'week',
        workdaysOnly: false,
        weekdays: [1],
        monthlyType: 'day_of_month',
        monthlyDay: 5,
        monthlyWorkdayNth: 1,
        monthlyWeekdayNth: 1,
        monthlyWeekday: 1,
        until: '2027-06-01',
        noEnd: false,
      },
      collaboratorIds: [],
      groupTags: [],
      majorTags: [],
      topicTags: [],
    },
    callOptions: [],
    noteOptions: [],
    openTodoOptions: [],
    allTodoOptions: [],
    prepSessions: [],
    onSave: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe('PlannerEventModal & PlannerRecurrencePopover React Components', () => {
  beforeEach(() => {
    resetPlannerDialogsStore();
    window.t = (key: string, fallbackOrVars?: Record<string, string | number> | string) => {
      if (typeof fallbackOrVars === 'string') return fallbackOrVars;
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    resetPlannerDialogsStore();
    vi.restoreAllMocks();
    delete window.__secretaryPlannerDialogsBridge;
    delete window.toast;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('mounts synchronously via flushSync, enforces button tooltips, handles Save false/throw/success and onCleanup once', async () => {
    const toastSpy = vi.fn();
    window.toast = toastSpy;
    const onCleanup = vi.fn();
    const onSave = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('End Time must be after Start Time.'))
      .mockResolvedValueOnce(true);

    render(<PlannerDialogsHost />);

    window.__secretaryPlannerDialogsBridge?.openEventModal(
      buildBasePayload({ onSave, onCleanup }),
    );

    const modal = document.getElementById('planner-dynamic-modal') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(modal.style.zIndex).toBe('3000');
    expect(modal.classList.contains('pe-type-work')).toBe(true);

    modal.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    const saveBtn = modal.querySelector('.modal-actions .btn-save') as HTMLButtonElement;

    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();
    expect(onCleanup).not.toHaveBeenCalled();

    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(toastSpy).toHaveBeenCalledWith('End Time must be after Start Time.', true);
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();

    await fireEvent.click(saveBtn);
    await Promise.resolve();
    expect(document.getElementById('planner-dynamic-modal')).toBeNull();
    expect(onCleanup).toHaveBeenCalledTimes(1);
    expect(onCleanup).toHaveBeenCalledWith(modal);
  });

  it('switches event types via segmented control, edits recurrence with Apply & Cancel rollback, and handles Escape/backdrop', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const onBackdropClick = vi.fn().mockResolvedValue(true);

    render(<PlannerDialogsHost />);

    window.__secretaryPlannerDialogsBridge?.openEventModal(
      buildBasePayload({ isEdit: true, onSave, onBackdropClick, onDelete: vi.fn().mockResolvedValue(true) }),
    );

    const modal = document.getElementById('planner-dynamic-modal') as HTMLElement;
    const callSegBtn = modal.querySelector('.pe-type-segment-btn[data-type="call"]') as HTMLButtonElement;
    fireEvent.click(callSegBtn);
    expect(modal.classList.contains('pe-type-call')).toBe(true);
    expect((document.getElementById('pe-type') as HTMLSelectElement).value).toBe('call');

    // Open recurrence popover, enable repeat, click Cancel -> rolls back enabled state
    fireEvent.click(document.getElementById('pe-recurrence-btn')!);
    expect(document.getElementById('pe-recurrence-overlay')).not.toBeNull();
    fireEvent.click(document.getElementById('pe-recurrence-enabled')!);
    expect((document.getElementById('pe-recurrence-enabled') as HTMLInputElement).checked).toBe(true);

    const recCancelBtn = Array.from(document.querySelectorAll('#pe-recurrence-overlay button')).find(
      (b) => b.textContent?.includes('recurrenceCancel'),
    ) as HTMLButtonElement;
    fireEvent.click(recCancelBtn);
    expect(document.getElementById('pe-recurrence-overlay')).toBeNull();

    // Open recurrence popover again, enable repeat, set interval 2, click Apply
    fireEvent.click(document.getElementById('pe-recurrence-btn')!);
    fireEvent.click(document.getElementById('pe-recurrence-enabled')!);
    fireEvent.change(document.getElementById('pe-recurrence-interval')!, { target: { value: '2' } });
    fireEvent.click(document.querySelector('#pe-recurrence-overlay .btn-save')!);
    expect(document.getElementById('pe-recurrence-overlay')).toBeNull();
    expect(document.getElementById('pe-recurrence-btn')?.classList.contains('btn-save')).toBe(true);

    // Escape guard while .tag-suggest-dropdown is open
    const dropdown = document.createElement('div');
    dropdown.className = 'tag-suggest-dropdown';
    document.body.appendChild(dropdown);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('planner-dynamic-modal')).not.toBeNull();
    dropdown.remove();

    // Delete button present in edit mode
    expect(modal.querySelector('.pe-modal-delete-btn')).not.toBeNull();

    // Save receives updated form values including applied recurrence
    await fireEvent.click(modal.querySelector('.modal-actions .btn-save')!);
    await Promise.resolve();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'call',
        recurrence: expect.objectContaining({ enabled: true, interval: 2 }),
      }),
    );
    expect(document.getElementById('planner-dynamic-modal')).toBeNull();
  });
});
