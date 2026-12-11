import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { ToastContainer } from '../../src/components/ToastContainer';
import {
  showToast,
  showToastAction,
  resetToastStore,
} from '../../src/store/toastStore';

/**
 * Unit Tests: React Toast Notification System (ToastContainer & toastStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - ToastContainer removes any legacy static #toast node, registers window.__secretaryToastBridge,
 *      renders standard and error toasts with expected CSS classes, and auto-dismisses after duration.
 *    - showToastAction renders an interactive action button that executes async callbacks and dismisses.
 *    - Unmounting removes window.__secretaryToastBridge cleanly.
 * 2. Regression Target:
 *    - Fails if #toast loses .toast/.show/.error classes, fails to auto-hide, misses action execution,
 *      or leaks window.__secretaryToastBridge across unmounts.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests the React toast store and component directly (legacy VM fallback remains covered by app-utils tests).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; uses resetToastStore() in test lifecycle hooks and fake timers.
 */
describe('React Toast Notification System (src/components/ToastContainer.tsx)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    resetToastStore();
  });

  afterEach(() => {
    cleanup();
    resetToastStore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.__secretaryToastBridge;
    document.body.innerHTML = '';
  });

  it('replaces legacy #toast placeholder, renders normal and error toasts, and auto-dismisses', () => {
    const legacy = document.createElement('div');
    legacy.id = 'toast';
    legacy.className = 'toast';
    document.body.appendChild(legacy);

    render(<ToastContainer />);

    expect(document.querySelectorAll('#toast').length).toBe(1);
    const toastEl = document.getElementById('toast')!;
    expect(toastEl.getAttribute('data-react-toast')).toBe('true');
    expect(toastEl.classList.contains('show')).toBe(false);
    expect(window.__secretaryToastBridge).toBeDefined();

    act(() => {
      showToast('Saved note', false, 3000);
    });

    expect(toastEl.textContent).toBe('Saved note');
    expect(toastEl.classList.contains('show')).toBe(true);
    expect(toastEl.classList.contains('error')).toBe(false);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(toastEl.classList.contains('show')).toBe(false);

    act(() => {
      showToast('Save failed', true, 3000);
    });

    expect(toastEl.textContent).toBe('Save failed');
    expect(toastEl.classList.contains('show')).toBe(true);
    expect(toastEl.classList.contains('error')).toBe(true);
  });

  it('renders action toast, invokes async actionFn on click, and dismisses immediately', async () => {
    render(<ToastContainer />);

    const actionFn = vi.fn().mockResolvedValue(undefined);

    act(() => {
      showToastAction('Note deleted', 'Undo', actionFn, 7000);
    });

    const toastEl = document.getElementById('toast')!;
    expect(toastEl.classList.contains('show')).toBe(true);
    expect(toastEl.textContent).toContain('Note deleted');

    const actionBtn = screen.getByRole('button', { name: 'Undo' });
    expect(actionBtn.className).toBe('toast-action-btn');
    expect(actionBtn.getAttribute('title')).not.toBe('Undo');

    await act(async () => {
      fireEvent.click(actionBtn);
    });

    expect(actionFn).toHaveBeenCalledTimes(1);
    expect(toastEl.classList.contains('show')).toBe(false);
  });

  it('cleans up window.__secretaryToastBridge on unmount', () => {
    const { unmount } = render(<ToastContainer />);
    expect(window.__secretaryToastBridge).toBeDefined();

    unmount();
    expect(window.__secretaryToastBridge).toBeUndefined();
  });
});
