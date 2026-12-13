import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerContextMenu } from '../../src/components/PlannerContextMenu';
import { resetPlannerContextMenuStore } from '../../src/store/plannerContextMenuStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerContextMenu` registers `window.__secretaryPlannerContextMenuBridge` (`open`/`close`),
 *      portals `.planner-ctx-menu` into `document.body` only when open, renders action buttons
 *      (with SVG icons, shortcuts, and localized `title` tooltips distinct from `textContent`),
 *      separators, and quick-duration pill rows (`15m`, `30m`, etc.), closes after item selection,
 *      supports `ArrowDown`/`ArrowUp` focus cycling and `Escape`/outside-click dismissal, and
 *      clamps/flips fixed menu coordinates within viewport bounds.
 * 2. Regression Target:
 *    - Fails if bridge registration, action/duration callbacks, auto-close on selection,
 *      distinct tooltip attributes, circular arrow-key focus movement, deferred outside-click
 *      dismissal, or viewport edge clamping regress.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `PlannerContextMenu` and `plannerContextMenuStore`; complements
 *      legacy DOM fallback tests in `app-planner-recurrence-engine.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, timers, and window globals cleanly in `afterEach`.
 */
describe('PlannerContextMenu React Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetPlannerContextMenuStore();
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
    resetPlannerContextMenuStore();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.__secretaryPlannerContextMenuBridge;
    delete window.t;
  });

  it('renders action items, shortcuts, tooltips, and duration pills and closes on selection', async () => {
    const onSelectAction = vi.fn();
    const onSelectDuration = vi.fn();

    render(<PlannerContextMenu />);
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).toBeNull();

    act(() => {
      window.__secretaryPlannerContextMenuBridge?.open({
        anchorX: 120,
        anchorY: 140,
        enableArrowNav: true,
        items: [
          {
            kind: 'duration-row',
            id: 'dur',
            title: 'Set Duration',
            durations: [15, 30, 60],
            tooltipTemplate: 'Set block duration to {minutes} minutes',
            onSelectDuration,
          },
          { kind: 'separator', id: 'sep-1' },
          {
            kind: 'action',
            id: 'copy',
            label: 'Copy Event',
            tooltip: 'Copy this event to clipboard',
            icon: 'copy',
            shortcut: '⌘C',
            onSelect: onSelectAction,
          },
          {
            kind: 'action',
            id: 'delete',
            label: 'Delete Block',
            tooltip: 'Permanently delete this planned event block',
            icon: 'trash',
            variant: 'danger',
            shortcut: '⌫',
            onSelect: vi.fn(),
          },
        ],
      });
    });

    const menu = document.querySelector('[data-react-planner-context-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.querySelector('[role="separator"]')).not.toBeNull();

    const pillBtns = Array.from(menu.querySelectorAll('.planner-ctx-pill-btn')) as HTMLButtonElement[];
    expect(pillBtns.map((b) => b.textContent)).toEqual(['15m', '30m', '60m']);
    expect(pillBtns[1].title).toBe('Set block duration to 30 minutes');
    expect(pillBtns[1].title).not.toBe(pillBtns[1].textContent?.trim());

    const copyBtn = menu.querySelector('.planner-ctx-btn') as HTMLButtonElement;
    expect(copyBtn.title).toBe('Copy this event to clipboard');
    expect(copyBtn.title).not.toBe(copyBtn.textContent?.trim());
    expect(copyBtn.querySelector('.planner-ctx-shortcut')?.textContent).toBe('⌘C');

    const deleteBtn = menu.querySelector('.planner-ctx-btn.danger') as HTMLButtonElement;
    expect(deleteBtn).not.toBeNull();
    expect(deleteBtn.title).toBe('Permanently delete this planned event block');

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(onSelectAction).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).toBeNull();

    act(() => {
      window.__secretaryPlannerContextMenuBridge?.open({
        anchorX: 120,
        anchorY: 140,
        enableArrowNav: false,
        items: [
          {
            kind: 'duration-row',
            id: 'dur',
            title: 'Set Duration',
            durations: [15, 45],
            tooltipTemplate: 'Set block duration to {minutes} minutes',
            onSelectDuration,
          },
        ],
      });
    });

    const nextPill45 = document.querySelectorAll('.planner-ctx-pill-btn')[1] as HTMLButtonElement;
    fireEvent.click(nextPill45);
    expect(onSelectDuration).toHaveBeenCalledTimes(1);
    expect(onSelectDuration).toHaveBeenCalledWith(45);
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).toBeNull();
  });

  it('cycles focus with ArrowDown/ArrowUp and dismisses on Escape or deferred outside click', () => {
    render(<PlannerContextMenu />);

    act(() => {
      window.__secretaryPlannerContextMenuBridge?.open({
        anchorX: 40,
        anchorY: 50,
        enableArrowNav: true,
        items: [
          {
            kind: 'action',
            id: 'first',
            label: 'Modify Block',
            tooltip: 'Edit only this scheduled session',
            icon: 'edit',
            onSelect: vi.fn(),
          },
          {
            kind: 'duration-row',
            id: 'dur',
            title: 'Set Duration',
            durations: [15, 30],
            onSelectDuration: vi.fn(),
          },
        ],
      });
    });

    const focusables = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.planner-ctx-btn, .planner-ctx-pill-btn'),
    );
    expect(focusables).toHaveLength(3);
    expect(document.activeElement).toBe(focusables[0]);

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(focusables[1]);

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(focusables[2]);

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(focusables[0]);

    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(focusables[2]);

    // Immediate click before timer tick should not close menu yet
    fireEvent.click(document.body);
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).not.toBeNull();

    // Advance outside-click listener registration timer, then outside click closes
    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.click(document.body);
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).toBeNull();

    // Re-open and test Escape
    act(() => {
      window.__secretaryPlannerContextMenuBridge?.open({
        anchorX: 40,
        anchorY: 50,
        enableArrowNav: false,
        items: [
          {
            kind: 'action',
            id: 'cancel',
            label: 'Cancel',
            tooltip: 'Close menu',
            onSelect: vi.fn(),
          },
        ],
      });
    });
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-react-planner-context-menu="true"]')).toBeNull();
  });

  it('clamps and flips menu position within viewport edges', () => {
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({
        width: 180,
        height: 150,
        top: 0,
        left: 0,
        right: 180,
        bottom: 150,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

    render(<PlannerContextMenu />);

    act(() => {
      window.__secretaryPlannerContextMenuBridge?.open({
        anchorX: 380,
        anchorY: 280,
        enableArrowNav: false,
        items: [
          {
            kind: 'action',
            id: 'call',
            label: 'Plan a Call',
            tooltip: 'Schedule a call or meeting in this time slot',
            icon: 'call',
            onSelect: vi.fn(),
          },
        ],
      });
    });

    const menu = document.querySelector('[data-react-planner-context-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(rectSpy).toHaveBeenCalled();
    // availableRight = 400 - 8 = 392 -> clamped left = 392 - 180 = 212
    // availableBottom = 300 - 8 = 292 -> flipped above anchorY: 280 - 150 = 130
    expect(menu.style.left).toBe('212px');
    expect(menu.style.top).toBe('130px');
    expect(menu.style.visibility).toBe('visible');
  });
});
