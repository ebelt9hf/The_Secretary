import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { InlineCorrectionMenu } from '../../src/components/InlineCorrectionMenu';
import { resetInlineCorrectionMenuStore } from '../../src/store/inlineCorrectionMenuStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - InlineCorrectionMenu registers window.__secretaryInlineCorrectionMenuBridge (`open`/`close`),
 *      portals `.inline-correction-popup-menu` into `document.body` only when opened, displays
 *      optional annotation text and Accept/Reject controls with distinct localized `title` tooltips,
 *      delegates clicks to `applyInlineCorrectionFromMenu(cardIdx)` / `rejectInlineCorrectionFromMenu(cardIdx)`,
 *      and dismisses on Escape key or outside click after initial mount tick.
 * 2. Regression Target:
 *    - Fails if bridge registration, positioning styles, Accept/Reject index arguments, localized tooltips
 *      (`title != textContent`), outside-click dismissal, or Escape dismissal break.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `InlineCorrectionMenu` and `inlineCorrectionMenuStore`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, timers, and `window` globals cleanly in `afterEach`.
 */
describe('InlineCorrectionMenu React Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetInlineCorrectionMenuStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : `tr:${key}`;
  });

  afterEach(() => {
    cleanup();
    resetInlineCorrectionMenuStore();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.__secretaryInlineCorrectionMenuBridge;
    delete window.applyInlineCorrectionFromMenu;
    delete window.rejectInlineCorrectionFromMenu;
    delete window.t;
  });

  it('portals positioned menu with annotation, distinct tooltips, and Accept/Reject delegation', () => {
    const applySpy = vi.fn();
    const rejectSpy = vi.fn();
    window.applyInlineCorrectionFromMenu = applySpy;
    window.rejectInlineCorrectionFromMenu = rejectSpy;

    render(<InlineCorrectionMenu />);
    expect(document.querySelector('[data-react-inline-correction-menu="true"]')).toBeNull();

    act(() => {
      window.__secretaryInlineCorrectionMenuBridge?.open({
        cardIdx: 4,
        annotation: 'Clarify owner',
        top: 120.4,
        left: 240.6,
      });
    });

    const menu = document.querySelector('[data-react-inline-correction-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.style.top).toBe('120px');
    expect(menu.style.left).toBe('241px');
    expect(menu.querySelector('.inline-correction-popup-annotation')?.textContent).toBe('Clarify owner');

    const acceptBtn = menu.querySelector('.inline-correction-accept') as HTMLButtonElement;
    const rejectBtn = menu.querySelector('.inline-correction-reject') as HTMLButtonElement;
    expect(acceptBtn.title).toBe('tr:llm.acceptCorrection');
    expect(acceptBtn.title).not.toBe(acceptBtn.textContent?.trim());
    expect(rejectBtn.title).toBe('tr:llm.rejectCorrection');
    expect(rejectBtn.title).not.toBe(rejectBtn.textContent?.trim());

    fireEvent.click(acceptBtn);
    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(applySpy).toHaveBeenCalledWith(4);

    fireEvent.click(rejectBtn);
    expect(rejectSpy).toHaveBeenCalledTimes(1);
    expect(rejectSpy).toHaveBeenCalledWith(4);
  });

  it('dismisses on Escape key or outside click and omits annotation when empty', () => {
    render(<InlineCorrectionMenu />);

    act(() => {
      window.__secretaryInlineCorrectionMenuBridge?.open({
        cardIdx: 1,
        top: 50,
        left: 60,
      });
    });
    act(() => {
      vi.advanceTimersByTime(1);
    });

    const menu = document.querySelector('[data-react-inline-correction-menu="true"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.querySelector('.inline-correction-popup-annotation')).toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-react-inline-correction-menu="true"]')).toBeNull();

    act(() => {
      window.__secretaryInlineCorrectionMenuBridge?.open({
        cardIdx: 2,
        annotation: 'Keep concise',
        top: 80,
        left: 90,
      });
    });
    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(document.querySelector('[data-react-inline-correction-menu="true"]')).not.toBeNull();
    fireEvent.click(document.body);
    expect(document.querySelector('[data-react-inline-correction-menu="true"]')).toBeNull();
  });
});
