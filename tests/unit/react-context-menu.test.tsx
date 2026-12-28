import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { ContextMenu } from '../../src/components/ui/ContextMenu';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Shared `ContextMenu` primitive renders action, separator, label, and custom items,
 *      clamps viewport coordinates for both `fixed` and `absolute` positioning, supports
 *      `ArrowDown`/`ArrowUp`/`Escape` keyboard navigation, defers outside-click dismissal,
 *      and executes `onSelect` with `closeBeforeSelect` support.
 * 2. Regression Target:
 *    - Fails if viewport clamping overflows viewport margins, if `Escape` or deferred outside
 *      click fails to invoke `onClose`, if `ArrowDown`/`ArrowUp` stops cycling focus, or if
 *      item click callbacks are skipped.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests the shared `ContextMenu` primitive directly; consumer bridge contracts remain
 *      covered by `react-planner-context-menu`, `react-board-overlays`, `react-todos-board-and-overlays`,
 *      and `react-collab-context-menu-and-details`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; cleans up timers, spies, and DOM in `afterEach`.
 */
describe('Shared ContextMenu Primitive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders action, separator, label, and custom items and supports arrow navigation + Escape', async () => {
    const onClose = vi.fn();
    const onPrimary = vi.fn();
    const onDelete = vi.fn();

    render(
      <ContextMenu
        isOpen
        onClose={onClose}
        anchorX={50}
        anchorY={60}
        autoFocusFirst
        items={[
          { kind: 'label', id: 'grp', text: 'Actions' },
          {
            kind: 'action',
            id: 'edit',
            label: 'Edit Item',
            tooltip: 'Edit selected item',
            checked: true,
            shortcut: 'E',
            onSelect: onPrimary,
          },
          { kind: 'separator', id: 'sep' },
          {
            kind: 'custom',
            id: 'custom-row',
            render: (close) => (
              <button type="button" className="custom-pill" title="Custom action" onClick={close}>
                Custom
              </button>
            ),
          },
          {
            kind: 'action',
            id: 'delete',
            label: 'Delete Item',
            tooltip: 'Delete selected item',
            variant: 'danger',
            closeBeforeSelect: true,
            onSelect: onDelete,
          },
        ]}
      />,
    );

    const menu = document.querySelector('[role="menu"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.querySelector('[role="separator"]')).not.toBeNull();
    expect(menu.textContent).toContain('Actions');

    const buttons = Array.from(menu.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(3);
    expect(document.activeElement).toBe(buttons[0]);
    expect(buttons[2].classList.contains('danger')).toBe(true);

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(buttons[1]);

    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(buttons[0]);

    await act(async () => {
      fireEvent.click(buttons[2]);
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('clamps fixed menu coordinates and dismisses only after deferred outside-click registration', () => {
    Object.defineProperty(window, 'innerWidth', { value: 300, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 240, configurable: true });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 140,
      height: 100,
      top: 0,
      left: 0,
      right: 140,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const onClose = vi.fn();
    render(
      <ContextMenu
        isOpen
        onClose={onClose}
        anchorX={290}
        anchorY={230}
        flipY
        items={[
          {
            kind: 'action',
            id: 'a1',
            label: 'Action',
            tooltip: 'Run action',
            onSelect: vi.fn(),
          },
        ]}
      />,
    );

    const menu = document.querySelector('[role="menu"]') as HTMLElement;
    expect(menu.style.left).toBe('152px');
    expect(menu.style.top).toBe('130px');

    fireEvent.click(document.body);
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.click(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
