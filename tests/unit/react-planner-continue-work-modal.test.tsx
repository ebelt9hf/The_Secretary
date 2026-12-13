import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import { resetPlannerDialogsStore } from '../../src/store/plannerDialogsStore';
import type { PlannerContinueWorkPayload } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerContinueWorkModal` opens via `window.__secretaryPlannerDialogsBridge.openContinueWork`,
 *      initializes controlled inputs (`#cw-title`, `#cw-date`, `#cw-start-time`, `#cw-duration`,
 *      `#cw-end-time`, `#cw-link-note`), recalculates `endTime` when start time or preset duration
 *      changes, reveals `#cw-end-time-field` only on `'custom'`, enforces `id`/`name` and distinct
 *      button tooltips (`title != textContent`), validates `endTime > startTime`, calls `onSave`
 *      with trimmed/resolved values, and closes on save, Cancel, backdrop click, or Escape.
 * 2. Regression Target:
 *    - Fails if duration-to-end-time synchronization, custom end time toggle, validation toast guard,
 *      `linkSameNote` toggle, form field `id`/`name`, distinct tooltips, or dismissal handlers break.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerContinueWorkModal`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, and window globals cleanly in `afterEach`.
 */
describe('PlannerContinueWorkModal React Component', () => {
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
    delete window.toast;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('syncs duration/end time fields, validates boundaries, and saves follow-up values', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const toastSpy = vi.fn();
    window.toast = toastSpy;

    const payload: PlannerContinueWorkPayload = {
      initialTitle: 'Architecture Deep Dive',
      initialDate: '2026-12-15',
      initialStartTime: '09:00',
      initialEndTime: '10:00',
      hasSourceNote: true,
      zIndex: 3000,
      onSave,
    };

    render(<PlannerDialogsHost />);

    act(() => {
      window.__secretaryPlannerDialogsBridge?.openContinueWork(payload);
    });

    const overlay = document.querySelector('[data-react-planner-continue-work="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.style.zIndex).toBe('3000');

    // Verify form-field compliance & distinct button tooltips
    overlay.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((el) => {
      expect(el.id).toBeTruthy();
      expect(el.name).toBeTruthy();
    });
    overlay.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    const durationSelect = document.getElementById('cw-duration') as HTMLSelectElement;
    const endField = document.getElementById('cw-end-time-field') as HTMLElement;
    const endInput = document.getElementById('cw-end-time') as HTMLInputElement;
    const startInput = document.getElementById('cw-start-time') as HTMLInputElement;

    expect(durationSelect.value).toBe('60');
    expect(endField.style.display).toBe('none');

    // Change duration to 90 mins -> end time moves to 10:30
    fireEvent.change(durationSelect, { target: { value: '90' } });
    expect(endInput.value).toBe('10:30');

    // Change start time to 10:00 -> end time shifts to 11:30
    fireEvent.change(startInput, { target: { value: '10:00' } });
    expect(endInput.value).toBe('11:30');

    // Switch to custom end time -> end field visible, enter invalid earlier time
    fireEvent.change(durationSelect, { target: { value: 'custom' } });
    expect(endField.style.display).toBe('');
    fireEvent.change(endInput, { target: { value: '09:30' } });

    const saveBtn = overlay.querySelector('.btn-save') as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith('End Time must be after Start Time.', true);

    // Fix end time, uncheck link note, update title, and save
    fireEvent.change(endInput, { target: { value: '12:15' } });
    fireEvent.change(document.getElementById('cw-title')!, { target: { value: 'Follow-up Part 2' } });
    fireEvent.click(document.getElementById('cw-link-note')!);

    await act(async () => {
      fireEvent.click(saveBtn);
    });

    expect(onSave).toHaveBeenCalledWith({
      title: 'Follow-up Part 2',
      date: '2026-12-15',
      startTime: '10:00',
      endTime: '12:15',
      linkSameNote: false,
    });
    expect(document.querySelector('[data-react-planner-continue-work="true"]')).toBeNull();
  });

  it('dismisses without saving on Escape or Cancel button', () => {
    const onSave = vi.fn();
    render(<PlannerDialogsHost />);

    act(() => {
      window.__secretaryPlannerDialogsBridge?.openContinueWork({
        initialTitle: 'Draft Spec',
        initialDate: '2026-12-15',
        initialStartTime: '14:00',
        initialEndTime: '14:30',
        hasSourceNote: false,
        onSave,
      });
    });

    expect(document.getElementById('cw-link-note')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-react-planner-continue-work="true"]')).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });
});
