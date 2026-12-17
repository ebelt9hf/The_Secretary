import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { DailyReviewFooter } from '../../src/components/DailyReviewFooter';
import { resetDailyReviewStore } from '../../src/store/dailyReviewStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - DailyReviewFooter portals #btn-dr-prev, #dr-step-indicator-text, #dr-dot-1..#dr-dot-5,
 *      #dr-ai-regenerate-wrap (with popover form fields #dr-ai-regenerate-context &
 *      #dr-ai-regen-suggest-workstreams), and #btn-dr-next into #dr-footer-bar.
 *    - Registers window.__secretaryDailyReviewBridge in useLayoutEffect, keeps step dot states
 *      (.active/.completed), button visibility/disabled/mode, and regenerate popover synced.
 * 2. Regression Target:
 *    - Fails if bridge setters stop updating DOM classes, aria/form IDs/names, tooltips, or
 *      if button clicks stop invoking navigateDailyReviewStep / DailyReviewController methods.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for DailyReviewFooter (paired with tests/e2e/react-daily-review.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up store, DOM, and window bindings in afterEach.
 */

describe('DailyReviewFooter React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div class="dr-footer" id="dr-footer-bar"></div>`;
    resetDailyReviewStore();
    window.t = (key: string, varsOrFallback?: Record<string, string | number> | string) => {
      if (typeof varsOrFallback === 'string') return varsOrFallback;
      if (varsOrFallback && typeof varsOrFallback === 'object' && 'current' in varsOrFallback) {
        return `Step ${varsOrFallback.current} of ${varsOrFallback.total}`;
      }
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetDailyReviewStore();
    delete window.__secretaryDailyReviewBridge;
    delete window.navigateDailyReviewStep;
    delete window.DailyReviewController;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('tracks step dots, prev/next buttons, and invokes navigation callbacks across steps 1..5', () => {
    const navigateStep = vi.fn();
    window.navigateDailyReviewStep = navigateStep;

    const bar = document.getElementById('dr-footer-bar')!;
    render(<DailyReviewFooter />, { container: bar });

    expect(bar.querySelector('[data-react-dr-footer="true"]')).not.toBeNull();

    const prevBtn = document.getElementById('btn-dr-prev') as HTMLButtonElement;
    const nextBtn = document.getElementById('btn-dr-next') as HTMLButtonElement;
    expect(prevBtn.style.display).toBe('none');
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.style.display).toBe('none');
    expect(document.getElementById('dr-step-indicator-text')?.textContent).toBe('Step 1 of 5');

    act(() => {
      window.__secretaryDailyReviewBridge?.setStep(3);
      window.__secretaryDailyReviewBridge?.setNextMode('confirmNext');
    });

    expect(prevBtn.style.display).not.toBe('none');
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.style.display).not.toBe('none');
    expect(nextBtn.textContent).toBe('Confirm & Next');
    expect(document.getElementById('dr-dot-1')?.classList.contains('completed')).toBe(true);
    expect(document.getElementById('dr-dot-2')?.classList.contains('completed')).toBe(true);
    expect(document.getElementById('dr-dot-3')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('dr-step-indicator-text')?.textContent).toBe('Step 3 of 5');

    fireEvent.click(prevBtn);
    fireEvent.click(nextBtn);
    expect(navigateStep).toHaveBeenNthCalledWith(1, -1);
    expect(navigateStep).toHaveBeenNthCalledWith(2, 1);

    act(() => {
      window.__secretaryDailyReviewBridge?.setStep(5);
      window.__secretaryDailyReviewBridge?.setNextMode('syncing');
    });
    expect(nextBtn.querySelector('.spinner')).not.toBeNull();
    expect(nextBtn.textContent).toContain('Updating folders...');
  });

  it('controls Regenerate popover, context input, workstream checkbox, and submit/cancel callbacks', async () => {
    const handleRegenerateClick = vi.fn();
    const hideRegeneratePopover = vi.fn();
    const submitRegenerateWithContext = vi.fn();
    const toggleSuggestWorkstreams = vi.fn();
    window.DailyReviewController = {
      handleRegenerateClick,
      hideRegeneratePopover,
      submitRegenerateWithContext,
      toggleSuggestWorkstreams,
    };

    render(<DailyReviewFooter />, { container: document.getElementById('dr-footer-bar')! });

    act(() => {
      window.__secretaryDailyReviewBridge?.setStep(5);
      window.__secretaryDailyReviewBridge?.setRegenVisibility(true, true);
    });

    const wrap = document.getElementById('dr-ai-regenerate-wrap');
    expect(wrap?.style.display).toBe('block');

    const regenBtn = document.getElementById('btn-dr-ai-regenerate') as HTMLButtonElement;
    fireEvent.click(regenBtn);
    expect(handleRegenerateClick).toHaveBeenCalledTimes(1);

    act(() => {
      window.__secretaryDailyReviewBridge?.setRegenPopoverOpen(true, true);
    });

    const popover = document.getElementById('dr-ai-regenerate-popover');
    expect(popover?.style.display).toBe('flex');

    const textarea = document.getElementById('dr-ai-regenerate-context') as HTMLTextAreaElement;
    expect(textarea.name).toBe('dr-ai-regenerate-context');
    fireEvent.change(textarea, { target: { value: '  Emphasize Q4 delivery  ' } });
    expect(window.__secretaryDailyReviewBridge?.getRegenContext()).toBe('Emphasize Q4 delivery');

    const checkbox = document.getElementById('dr-ai-regen-suggest-workstreams') as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(toggleSuggestWorkstreams).toHaveBeenCalledWith(false);
    expect(window.__secretaryDailyReviewBridge?.getRegenSuggestWorkstreams()).toBe(false);

    const submitBtn = popover?.querySelector('.btn-primary') as HTMLButtonElement;
    fireEvent.click(submitBtn);
    expect(submitRegenerateWithContext).toHaveBeenCalledTimes(1);

    const cancelBtn = popover?.querySelector('.btn-secondary') as HTMLButtonElement;
    fireEvent.click(cancelBtn);
    expect(hideRegeneratePopover).toHaveBeenCalledTimes(1);
  });
});
