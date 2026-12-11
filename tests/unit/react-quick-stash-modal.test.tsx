import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { QuickStashModal } from '../../src/components/QuickStashModal';
import {
  openQuickStash,
  resetQuickStashStore,
} from '../../src/store/quickStashStore';

/**
 * Unit Tests: React Quick Stash Capture Modal (QuickStashModal & quickStashStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #modal-quick-stash, toggles .active/display:flex on open/close, and supports Escape & Cancel close.
 *    - Displays extracted #tag chips live while typing.
 *    - Saves formatted content via StashService.add on button click or Cmd/Ctrl+Enter, invokes toast & renderStashList,
 *      and keeps modal open with error toast if StashService.add rejects.
 * 2. Regression Target:
 *    - Fails if #quick-stash-textarea loses id/name, if tag extraction breaks, if save closes modal on error,
 *      or if Cmd/Ctrl+Enter fails to submit.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the migrated React QuickStashModal component (distinct from QuickStashController.processRawInput tests in app-backend-storage.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; isolates via resetQuickStashStore() and mocked window services.
 */
describe('React Quick Stash Capture Modal (src/components/QuickStashModal.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="modal-overlay" id="modal-quick-stash"><div>Legacy placeholder</div></div>';
    resetQuickStashStore();
    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.toast = vi.fn();
    window.renderStashList = vi.fn();
    window.StashService = {
      list: vi.fn().mockResolvedValue([]),
      add: vi.fn().mockResolvedValue({ id: 'capture-1.txt', filename: 'capture-1.txt', text: 'ok', created: '' }),
      delete: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn().mockResolvedValue(undefined),
    };
  });

  afterEach(() => {
    cleanup();
    resetQuickStashStore();
    vi.restoreAllMocks();
    delete window.__secretaryQuickStashBridge;
    delete window.t;
    delete window.toast;
    delete window.renderStashList;
    delete window.StashService;
    document.body.innerHTML = '';
  });

  it('opens into #modal-quick-stash, extracts #tags live, and closes on Escape or Cancel', () => {
    render(<QuickStashModal />);
    const overlay = document.getElementById('modal-quick-stash')!;
    expect(overlay.classList.contains('active')).toBe(false);

    act(() => {
      openQuickStash();
    });

    expect(overlay.classList.contains('active')).toBe(true);
    expect(overlay.style.display).toBe('flex');

    const textarea = document.getElementById('quick-stash-textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute('name')).toBe('quick-stash-textarea');

    fireEvent.change(textarea, { target: { value: 'Review architecture #react #perf' } });
    const preview = screen.getByTestId('quick-stash-tags-preview');
    expect(preview.textContent).toContain('#react');
    expect(preview.textContent).toContain('#perf');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(overlay.classList.contains('active')).toBe(false);
    expect(overlay.style.display).toBe('');

    act(() => {
      openQuickStash();
    });
    expect(overlay.classList.contains('active')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(overlay.classList.contains('active')).toBe(false);
  });

  it('saves formatted stash item via button click and Cmd+Enter shortcut', async () => {
    render(<QuickStashModal />);

    act(() => {
      openQuickStash();
    });

    const textarea = document.getElementById('quick-stash-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Ship phase 1 #react #ts' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stash It' }));
    });

    expect(window.StashService?.add).toHaveBeenCalledWith('Ship phase 1\n\nTags: #react #ts');
    expect(window.toast).toHaveBeenCalledWith('Saved to Stash!', false);
    expect(window.renderStashList).toHaveBeenCalledTimes(1);
    expect(document.getElementById('modal-quick-stash')?.classList.contains('active')).toBe(false);

    act(() => {
      openQuickStash();
    });
    fireEvent.change(document.getElementById('quick-stash-textarea')!, {
      target: { value: 'Keyboard shortcut thought' },
    });

    await act(async () => {
      fireEvent.keyDown(document.getElementById('quick-stash-textarea')!, {
        key: 'Enter',
        metaKey: true,
      });
    });

    expect(window.StashService?.add).toHaveBeenCalledWith('Keyboard shortcut thought');
  });

  it('keeps modal open and shows error toast if StashService.add rejects', async () => {
    window.StashService!.add = vi.fn().mockRejectedValue(new Error('Disk write error'));
    render(<QuickStashModal />);

    act(() => {
      openQuickStash();
    });

    const textarea = document.getElementById('quick-stash-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Unsaved thought' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stash It' }));
    });

    expect(window.toast).toHaveBeenCalledWith('Disk write error', true);
    expect(document.getElementById('modal-quick-stash')?.classList.contains('active')).toBe(true);
  });
});
