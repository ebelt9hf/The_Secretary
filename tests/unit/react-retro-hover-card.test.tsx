import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { RetroHoverCard } from '../../src/components/RetroHoverCard';
import { resetRetroHoverStore } from '../../src/store/retroHoverStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `RetroHoverCard` registers `window.__secretaryRetroHoverBridge` on mount and cleans it up
 *      on unmount, stays `display: none` when hidden, positions and renders header, estimate badge
 *      (only when `estimateMinutes <= 30`), unreviewed-note count vs zero-notes badge, and CTA button
 *      delegating to `window.startDailyReview(todayStr)`.
 * 2. Regression Target:
 *    - Fails if bridge mount/cleanup breaks, card fails to position (`top`/`left`) or hide,
 *      estimate badge appears when `> 30` or `null`, count formatting regresses, or CTA fails to
 *      invoke `window.startDailyReview(todayStr)`.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit suite for `RetroHoverCard` and `retroHoverStore` (`app-retro-review-pulse-window.test.js`
 *      covers the legacy non-React DOM path).
 * 4. Production Code Footprint:
 *    - Uses `resetRetroHoverStore()` in `beforeEach`/`afterEach`; zero test-only branches.
 */

describe('RetroHoverCard & retroHoverStore', () => {
  beforeEach(() => {
    resetRetroHoverStore();
    window.t = (key: string, paramsOrFallback?: Record<string, string | number> | string) => {
      if (typeof paramsOrFallback === 'string') return paramsOrFallback;
      if (paramsOrFallback && typeof paramsOrFallback === 'object') {
        const fb = typeof paramsOrFallback.fallback === 'string' ? paramsOrFallback.fallback : key;
        return fb.replace(/\{(\w+)\}/g, (_, k) =>
          paramsOrFallback[k] == null ? '' : String(paramsOrFallback[k]),
        );
      }
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    resetRetroHoverStore();
    vi.restoreAllMocks();
    delete window.startDailyReview;
    delete window.t;
  });

  it('registers __secretaryRetroHoverBridge on mount and deletes it on unmount', () => {
    const { unmount } = render(<RetroHoverCard />);
    expect(window.__secretaryRetroHoverBridge).toBeDefined();
    expect(typeof window.__secretaryRetroHoverBridge?.show).toBe('function');
    expect(typeof window.__secretaryRetroHoverBridge?.hide).toBe('function');

    unmount();
    expect(window.__secretaryRetroHoverBridge).toBeUndefined();
  });

  it('stays hidden initially, shows positioned card with estimate <= 30, hides estimate > 30, and invokes startDailyReview', () => {
    const startDailyReview = vi.fn();
    window.startDailyReview = startDailyReview;

    const { container } = render(<RetroHoverCard />);
    const card = container.querySelector('#retro-hover-card[data-react-retro-hover="true"]') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.style.display).toBe('none');

    // 1. Show with 3 notes and 12 min estimate
    act(() => {
      window.__secretaryRetroHoverBridge!.show({
        top: 52,
        left: 180,
        todayStr: '2026-12-13',
        unreviewedCount: 3,
        estimateMinutes: 12,
      });
    });

    expect(card.style.display).toBe('flex');
    expect(card.style.top).toBe('52px');
    expect(card.style.left).toBe('180px');
    expect(card.querySelector('.estimate-badge')?.textContent).toBe('~12 min');
    expect(card.querySelector('.retro-hover-meta')?.textContent).toContain('3 note(s) to review today');

    fireEvent.click(card.querySelector('.retro-hover-cta-btn')!);
    expect(startDailyReview).toHaveBeenCalledWith('2026-12-13');

    // 2. Estimate > 30 and 0 unreviewed notes -> hides estimate badge and shows empty-notes badge
    act(() => {
      window.__secretaryRetroHoverBridge!.show({
        top: 52,
        left: 180,
        todayStr: '2026-12-13',
        unreviewedCount: 0,
        estimateMinutes: 45,
      });
    });
    expect(card.querySelector('.estimate-badge')).toBeNull();
    expect(card.querySelector('.retro-hover-meta')?.textContent).toContain('No notes to review today');

    // 3. Hide resets display to none
    act(() => {
      window.__secretaryRetroHoverBridge!.hide();
    });
    expect(card.style.display).toBe('none');
  });
});
