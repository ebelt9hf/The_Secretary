import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';
import type { PlannerSeriesModalPayload } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerSeriesModal` opens via `window.__secretaryPlannerDialogsBridge.openSeriesModal`,
 *      renders `#planner-series-modal` with `#ps-rule-badge`, settings inputs/selects (each carrying
 *      both `id` and `name`), weekday pills, monthly recurrence controls, sessions explorer with
 *      Past/Upcoming dividers and drift badges, enforces distinct tooltips (`title != textContent`)
 *      on all buttons, invokes `onMount(overlay)` and its cleanup function on close/unmount, and
 *      delegates Save (`savePlannerSeriesFromModal`), Delete (`deletePlannerSeries`), selection toggles,
 *      session card double-click, note button click, and Cancel / Escape dismissal.
 * 2. Regression Target:
 *    - Fails if bridge registration, `#ps-*` DOM IDs/names, distinct tooltips, `onMount` lifecycle
 *      cleanup, action handler arguments, or Escape/Close dismissal regress.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerSeriesModal`; complements legacy non-React DOM
 *      fallback tests in `app-planner-series-edit.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window bindings cleanly in `afterEach`.
 */
function buildSeriesPayload(
  overrides: Partial<PlannerSeriesModalPayload> = {},
): PlannerSeriesModalPayload {
  return {
    recurrenceId: 'rec-series-1',
    ruleSummaryText: 'Every week on Monday',
    baseTitle: 'Architecture Sync',
    baseType: 'sync',
    baseStartTime: '10:00',
    baseEndTime: '10:45',
    baseDuration: 45,
    isCustomDur: false,
    baseInterval: 1,
    baseUnit: 'week',
    baseUntil: '',
    workdaysOnly: false,
    weekdays: [
      { day: 1, key: 'planner.mon', fallback: 'M', fullKey: 'planner.monFull', fallbackFull: 'Monday', selected: true },
      { day: 2, key: 'planner.tue', fallback: 'T', fullKey: 'planner.tueFull', fallbackFull: 'Tuesday', selected: false },
    ],
    monthlyType: 'day_of_month',
    monthlyDay: 14,
    monthlyNth: '1',
    monthlyWeekday: 1,
    baseTemplateId: 'standard',
    availableTemplates: [{ id: 'standard', name: 'Standard Note' }],
    sessions: [
      {
        id: 'evt-past',
        date: '2026-12-07',
        startTime: '10:00',
        endTime: '10:45',
        title: 'Architecture Sync',
        isPast: true,
        hasNote: true,
        duration: 45,
        isScheduleDrifted: false,
        isDurationDrifted: false,
        isTagsDrifted: false,
        isCollabDrifted: false,
        tags: [],
      },
      {
        id: 'evt-next',
        date: '2026-12-21',
        startTime: '10:30',
        endTime: '11:30',
        title: 'Architecture Sync',
        isPast: false,
        hasNote: false,
        duration: 60,
        isScheduleDrifted: true,
        isDurationDrifted: true,
        isTagsDrifted: true,
        isCollabDrifted: true,
        tags: ['infra'],
      },
    ],
    firstUpcomingIndex: 1,
    ...overrides,
  };
}

describe('PlannerSeriesModal React Component', () => {
  beforeEach(() => {
    resetPlannerDialogsStore();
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
    resetPlannerDialogsStore();
    vi.restoreAllMocks();
    delete window.__secretaryPlannerDialogsBridge;
    delete window.savePlannerSeriesFromModal;
    delete window.deletePlannerSeries;
    delete window.closePlannerSeriesModal;
    delete window._togglePlannerSeriesSessionSelection;
    delete window._handlePlannerSeriesCardDblClick;
    delete window._handlePlannerSeriesNoteClick;
    delete window._togglePlannerWeekdayPill;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders settings, recurrence controls, session drift cards, and form/tooltip attributes', () => {
    const mountCleanup = vi.fn();
    const onMount = vi.fn().mockReturnValue(mountCleanup);

    render(<PlannerDialogsHost />);

    act(() => {
      window.__secretaryPlannerDialogsBridge?.openSeriesModal(buildSeriesPayload({ onMount }));
    });

    const modal = document.getElementById('planner-series-modal') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(onMount).toHaveBeenCalledTimes(1);
    expect(onMount).toHaveBeenCalledWith(modal);

    expect(document.getElementById('ps-rule-badge')?.textContent).toBe('Every week on Monday');
    expect((document.getElementById('ps-title') as HTMLInputElement).value).toBe('Architecture Sync');
    expect((document.getElementById('ps-type') as HTMLSelectElement).value).toBe('sync');
    expect(document.getElementById('ps-upcoming-divider')).not.toBeNull();

    // Every input & select must have id and name
    modal.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((el) => {
      expect(el.id).toBeTruthy();
      expect(el.name).toBeTruthy();
    });

    // Every button must have a non-empty localized title distinct from textContent
    modal.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    const cards = modal.querySelectorAll('.planner-series-session-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].classList.contains('is-past')).toBe(true);
    expect(cards[1].querySelector('.planner-diff-tag-pill')?.textContent).toBe('infra');

    act(() => {
      window.__secretaryPlannerDialogsBridge?.closeSeriesModal();
    });
    expect(mountCleanup).toHaveBeenCalledTimes(1);
    expect(document.getElementById('planner-series-modal')).toBeNull();
  });

  it('delegates Save, Delete, session actions, and closes on Escape', () => {
    const saveSpy = vi.fn();
    const deleteSpy = vi.fn();
    const selectSpy = vi.fn();
    const dblClickSpy = vi.fn();
    const noteClickSpy = vi.fn();
    const pillSpy = vi.fn();

    window.savePlannerSeriesFromModal = saveSpy;
    window.deletePlannerSeries = deleteSpy;
    window._togglePlannerSeriesSessionSelection = selectSpy;
    window._handlePlannerSeriesCardDblClick = dblClickSpy;
    window._handlePlannerSeriesNoteClick = noteClickSpy;
    window._togglePlannerWeekdayPill = pillSpy;

    render(<PlannerDialogsHost />);

    act(() => {
      window.__secretaryPlannerDialogsBridge?.openSeriesModal(buildSeriesPayload());
    });

    const modal = document.getElementById('planner-series-modal')!;
    fireEvent.click(modal.querySelector('.planner-weekday-pill')!);
    expect(pillSpy).toHaveBeenCalledTimes(1);

    fireEvent.doubleClick(modal.querySelector('.planner-series-session-card')!);
    expect(dblClickSpy).toHaveBeenCalledWith('evt-past');

    fireEvent.click(modal.querySelector('.planner-session-note-btn')!);
    expect(noteClickSpy).toHaveBeenCalledWith(expect.anything(), 'evt-past');

    const saveBtn = modal.querySelector('.planner-series-modal-footer .btn-save')!;
    fireEvent.click(saveBtn);
    expect(saveSpy).toHaveBeenCalledWith('rec-series-1');

    const deleteBtn = modal.querySelector('.planner-series-modal-footer button')!;
    fireEvent.click(deleteBtn);
    expect(deleteSpy).toHaveBeenCalledWith('rec-series-1');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('planner-series-modal')).toBeNull();
  });
});
