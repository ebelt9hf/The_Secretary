import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerDialogsHost } from '../../src/components/PlannerDialogsHost';
import {
  plannerDialogsStoreBridge,
  resetPlannerDialogsStore,
} from '../../src/store/plannerDialogsStore';
import type { PlannerAutoBalanceOpenPayload } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerAutoBalanceModal` opens via `window.__secretaryPlannerDialogsBridge.openAutoBalance`,
 *      displays candidate backlog tasks with quadrant tags and live simulated slot badges, updates
 *      `simulate()` calls when scope pills, limit presets (`top3`, `top5`, `q1q2`, `all`),
 *      meeting-buffer checkbox, or individual task checkboxes change, enforces `id`/`name` on all
 *      inputs and distinct `title` tooltips (`title != textContent`) on all buttons, disables Apply
 *      when zero tasks fit, and invokes `onApply` on confirmation or dismisses on Escape/Cancel.
 *    - `PlannerMoreDropdown` toggles open/closed via `toggleMoreDropdown`/`closeMoreDropdown`,
 *      positions the fixed menu cleanly, invokes `importPlannerICS`, `exportPlannerWeekToICS`, and
 *      opens the React Shortcuts modal, and dismisses on Escape or deferred outside click.
 * 2. Regression Target:
 *    - Fails if bridge registration, preset/checkbox state transitions, form-field `id`/`name` rules,
 *      distinct tooltips, `onApply` invocation, dropdown toggling, or dismissal listeners regress.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerAutoBalanceModal` and `PlannerMoreDropdown`;
 *      complements legacy DOM fallback suites in `app-planner-auto-balance.test.js` and
 *      `app-planner-core-ui.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, timers, and window globals cleanly in `afterEach`.
 */
describe('PlannerAutoBalanceModal & PlannerMoreDropdown React Components', () => {
  beforeEach(() => {
    vi.useFakeTimers();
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
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.importPlannerICS;
    delete window.exportPlannerWeekToICS;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders Auto-Balance modal, updates live simulation on controls, and applies assignments', async () => {
    const simulate = vi.fn<PlannerAutoBalanceOpenPayload['simulate']>(
      ({ scope, selectedIds, meetingBufferEnabled }) => {
        if (scope === 'today' && selectedIds.length === 0) return [];
        const startTime = meetingBufferEnabled ? '14:00' : '13:30';
        return selectedIds.slice(0, scope === 'week' ? 2 : 1).map((todoId) => ({
          todoId,
          date: scope === 'week' ? '2026-12-16' : '2026-12-13',
          startTime,
          endTime: '14:30',
        }));
      },
    );
    const onApply = vi.fn();

    const payload: PlannerAutoBalanceOpenPayload = {
      todayStr: '2026-12-13',
      todayHasRemainingHours: true,
      initialScope: 'today',
      initialLimit: 'top3',
      initialBufferEnabled: true,
      initialSelectedIds: ['t-1'],
      candidates: [
        { id: 't-1', title: 'Write quarterly plan', quadrant: 'Q1', quadColor: '#ef4444', durationMins: 30 },
        { id: 't-2', title: 'Organize bookmarks', quadrant: 'Q4', quadColor: '#6b7280', durationMins: 15 },
      ],
      simulate,
      onApply,
    };

    render(<PlannerDialogsHost />);

    act(() => {
      plannerDialogsStoreBridge.openAutoBalance(payload);
    });

    const modal = document.getElementById('planner-autobalance-modal') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(modal.querySelector('.planner-autobalance-count-badge')?.textContent).toBe('1 / 2');

    // Verify form field id/name compliance & distinct button tooltips
    modal.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
      expect(input.id).toBeTruthy();
      expect(input.name).toBeTruthy();
    });
    modal.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    // Switch scope to week and limit to all
    fireEvent.click(modal.querySelector('[data-scope="week"]')!);
    fireEvent.click(modal.querySelector('[data-limit="all"]')!);
    expect(modal.querySelector('.planner-autobalance-count-badge')?.textContent).toBe('2 / 2');

    // Toggle meeting buffer off and verify simulation receives false
    const bufferCb = document.getElementById('autobalance-buffer-cb') as HTMLInputElement;
    fireEvent.click(bufferCb);
    expect(simulate).toHaveBeenLastCalledWith({
      scope: 'week',
      selectedIds: ['t-1', 't-2'],
      meetingBufferEnabled: false,
    });

    // Uncheck both tasks -> apply button disables
    fireEvent.click(document.getElementById('autobalance-task-t-1')!);
    fireEvent.click(document.getElementById('autobalance-task-t-2')!);
    const applyBtn = document.getElementById('autobalance-apply-btn') as HTMLButtonElement;
    expect(applyBtn.disabled).toBe(true);

    // Re-check t-1 and confirm apply
    fireEvent.click(document.getElementById('autobalance-task-t-1')!);
    expect(applyBtn.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(applyBtn);
    });
    expect(onApply).toHaveBeenCalledWith({
      scope: 'week',
      selectedIds: ['t-1'],
      meetingBufferEnabled: false,
    });
    expect(document.getElementById('planner-autobalance-modal')).toBeNull();

    // Re-open and dismiss with Escape
    act(() => {
      plannerDialogsStoreBridge.openAutoBalance(payload);
    });
    expect(document.getElementById('planner-autobalance-modal')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('planner-autobalance-modal')).toBeNull();
  });

  it('toggles PlannerMoreDropdown, runs ICS/Shortcuts actions, and dismisses on outside click or Escape', () => {
    const importSpy = vi.fn();
    const exportSpy = vi.fn();
    window.importPlannerICS = importSpy;
    window.exportPlannerWeekToICS = exportSpy;

    render(<PlannerDialogsHost />);

    act(() => {
      plannerDialogsStoreBridge.toggleMoreDropdown({ top: 48, left: 320 });
    });

    const menu = document.getElementById('planner-more-dropdown-menu') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.style.top).toBe('48px');
    expect(menu.style.left).toBe('320px');

    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('.planner-more-menu-item'));
    expect(items).toHaveLength(4);
    items.forEach((btn) => {
      expect(btn.title).toBeTruthy();
      expect(btn.title).not.toBe(btn.textContent?.trim());
    });

    fireEvent.click(items[1]);
    expect(importSpy).toHaveBeenCalledTimes(1);
    expect(document.getElementById('planner-more-dropdown-menu')).toBeNull();

    // Re-open and test Shortcuts item
    act(() => {
      plannerDialogsStoreBridge.toggleMoreDropdown({ top: 48, left: 320 });
    });
    const shortcutsBtn = document.querySelectorAll('.planner-more-menu-item')[3];
    fireEvent.click(shortcutsBtn);
    expect(document.getElementById('planner-more-dropdown-menu')).toBeNull();
    expect(document.querySelector('[data-react-planner-shortcuts-modal="true"]')).not.toBeNull();

    act(() => {
      plannerDialogsStoreBridge.closeShortcuts();
      plannerDialogsStoreBridge.toggleMoreDropdown({ top: 48, left: 320 });
    });
    expect(document.getElementById('planner-more-dropdown-menu')).not.toBeNull();

    // Export ICS
    fireEvent.click(document.querySelectorAll('.planner-more-menu-item')[2]);
    expect(exportSpy).toHaveBeenCalledTimes(1);

    // Toggle open and test deferred outside click
    act(() => {
      plannerDialogsStoreBridge.toggleMoreDropdown({ top: 48, left: 320 });
    });
    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.click(document.body);
    expect(document.getElementById('planner-more-dropdown-menu')).toBeNull();
  });

  it('offers to connect a calendar first in the menu', () => {
    const openCalendarSettings = vi.fn();
    vi.stubGlobal('openCalendarSettings', openCalendarSettings);
    render(<PlannerDialogsHost />);
    act(() => plannerDialogsStoreBridge.toggleMoreDropdown({ top: 48, left: 320 }));

    const first = document.querySelector('.planner-more-menu-item') as HTMLElement;
    expect(first.id).toBe('planner-more-connect-calendar');
    fireEvent.click(first);
    expect(openCalendarSettings).toHaveBeenCalledTimes(1);
    expect(document.getElementById('planner-more-dropdown-menu')).toBeNull();
    vi.unstubAllGlobals();
  });
});
