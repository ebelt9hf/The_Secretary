import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { UncertaintyHoverPopover } from '../../src/components/UncertaintyHoverPopover';
import { resetUncertaintyPopoverStore } from '../../src/store/uncertaintyPopoverStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `UncertaintyHoverPopover` portals `#uncertainty-hover-popover` into `document.body`,
 *      registers `window.__secretaryUncertaintyPopoverBridge` (`show`, `hide`, `scheduleHide`,
 *      `cancelHide`) on mount and deletes it on unmount, suppresses `.uncertainty-hover-orig`
 *      when `originalText` is omitted/empty/null, cancels delayed hide on card mouseenter, and
 *      delegates accept/revert button clicks with `window._activeUncertainSpan`.
 * 2. Regression Target:
 *    - Fails if bridge lifecycle breaks, card visibility or coordinates fail to update, original
 *      text renders when omitted/null, hover timer dismissal fails or ignores card hover, or
 *      accept/revert buttons stop calling global handlers or miss localized tooltips.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole dedicated unit suite for `UncertaintyHoverPopover` and `uncertaintyPopoverStore`
 *      (`app-perfect-note-synthesis.test.js` covers the legacy non-React DOM fallback).
 * 4. Production Code Footprint:
 *    - Uses `resetUncertaintyPopoverStore()` and fake timers in `beforeEach`/`afterEach`; zero
 *      test-only code paths in production.
 */

describe('UncertaintyHoverPopover & uncertaintyPopoverStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetUncertaintyPopoverStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    resetUncertaintyPopoverStore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.acceptInlineUncertainty;
    delete window.revertInlineUncertainty;
    delete window._activeUncertainSpan;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('registers __secretaryUncertaintyPopoverBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<UncertaintyHoverPopover />);
    expect(window.__secretaryUncertaintyPopoverBridge).toBeDefined();
    expect(typeof window.__secretaryUncertaintyPopoverBridge?.show).toBe('function');
    expect(typeof window.__secretaryUncertaintyPopoverBridge?.hide).toBe('function');
    expect(typeof window.__secretaryUncertaintyPopoverBridge?.scheduleHide).toBe('function');
    expect(typeof window.__secretaryUncertaintyPopoverBridge?.cancelHide).toBe('function');

    unmount();
    expect(window.__secretaryUncertaintyPopoverBridge).toBeUndefined();
  });

  it('renders reason/original text, suppresses omitted originals, handles hover timers, and delegates actions', () => {
    const acceptFn = vi.fn();
    const revertFn = vi.fn();
    window.acceptInlineUncertainty = acceptFn;
    window.revertInlineUncertainty = revertFn;

    const span = document.createElement('span');
    span.className = 'inline-uncertain-text';
    window._activeUncertainSpan = span;

    render(<UncertaintyHoverPopover />);
    const popover = document.getElementById('uncertainty-hover-popover')!;
    expect(popover).not.toBeNull();
    expect(popover.style.display).toBe('none');

    act(() => {
      window.__secretaryUncertaintyPopoverBridge?.show({
        reason: 'Inferred launch date',
        originalText: 'next month',
        top: 120.4,
        left: 240.8,
      });
    });

    expect(popover.style.display).toBe('flex');
    expect(popover.style.top).toBe('120px');
    expect(popover.style.left).toBe('241px');
    expect(popover.querySelector('.uncertainty-hover-reason')?.textContent).toBe(
      'Inferred launch date',
    );
    expect(popover.querySelector('.uncertainty-hover-orig')?.textContent).toContain('next month');

    const revertBtn = popover.querySelector('.btn-uncertain-revert') as HTMLButtonElement;
    const acceptBtn = popover.querySelector('.btn-uncertain-accept') as HTMLButtonElement;
    expect(revertBtn.title).not.toBe(revertBtn.textContent?.trim());
    expect(acceptBtn.title).not.toBe(acceptBtn.textContent?.trim());

    fireEvent.click(revertBtn);
    expect(revertFn).toHaveBeenCalledWith(span);
    fireEvent.click(acceptBtn);
    expect(acceptFn).toHaveBeenCalledWith(span);

    // Cancel hide when hovering card
    act(() => {
      window.__secretaryUncertaintyPopoverBridge?.scheduleHide(250);
    });
    fireEvent.mouseEnter(popover);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(popover.style.display).toBe('flex');

    // Leaving popover schedules delayed hide
    fireEvent.mouseLeave(popover);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(popover.style.display).toBe('none');

    // Suppresses original text when omitted
    act(() => {
      window.__secretaryUncertaintyPopoverBridge?.show({
        reason: 'Hallucinated item',
        originalText: 'omitted',
        top: 10,
        left: 10,
      });
    });
    expect(popover.querySelector('.uncertainty-hover-orig')).toBeNull();

    act(() => {
      window.__secretaryUncertaintyPopoverBridge?.hide();
    });
    expect(popover.style.display).toBe('none');
  });
});
