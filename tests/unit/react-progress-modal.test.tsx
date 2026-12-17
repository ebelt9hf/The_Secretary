import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { ProgressModal } from '../../src/components/ui/ProgressModal';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Shared `ProgressModal` primitive renders `role="dialog"`, `role="progressbar"` with clamped
 *      `0..100` determinate values, indeterminate mode when `percent` is omitted/null, optional
 *      spinner, optional percentage text, detail placeholder/content, and optional cancel button
 *      with localized tooltip.
 * 2. Regression Target:
 *    - Fails if percentages are not clamped to `[0, 100]`, indeterminate mode emits a numeric
 *      `aria-valuenow`, spinner/percent/cancel controls break, or closed state stays mounted.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests `ProgressModal` primitive directly; consumer bridge contracts remain verified in
 *      `react-migration-progress-modal`, `react-planner-dialogs`, `react-collab-overlays`, and
 *      `react-note-editor-overlays`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets DOM and `window.t` in `afterEach`.
 */
describe('Shared ProgressModal Primitive', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.t = (_key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : _key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.t;
    document.body.innerHTML = '';
  });

  it('does not render when closed and clamps determinate progress values', () => {
    const { rerender } = render(
      <ProgressModal
        isOpen={false}
        title="Working"
        message="Step 1"
        percent={50}
        showPercent
      />,
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    rerender(
      <ProgressModal
        isOpen
        title="Syncing"
        message="Uploading..."
        detail="notes/a.html"
        percent={135}
        showPercent
      />,
    );

    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const bar = document.querySelector('[role="progressbar"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(bar.style.width).toBe('100%');
    expect(document.querySelector('.planner-progress-percent')?.textContent).toBe('100%');
    expect(document.querySelector('.planner-progress-detail')?.textContent).toBe('notes/a.html');
  });

  it('supports indeterminate progress and optional cancel callback', () => {
    const onCancel = vi.fn();
    render(
      <ProgressModal
        isOpen
        title="Analyzing"
        message="Please wait..."
        percent={null}
        showSpinner={false}
        cancelLabel="Stop"
        cancelTooltip="Abort current analysis"
        onCancel={onCancel}
      />,
    );

    expect(document.querySelector('.planner-progress-spinner')).toBeNull();
    const bar = document.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);

    const cancelBtn = document.querySelector('button') as HTMLButtonElement;
    expect(cancelBtn.textContent).toBe('Stop');
    expect(cancelBtn.title).toBe('Abort current analysis');
    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
