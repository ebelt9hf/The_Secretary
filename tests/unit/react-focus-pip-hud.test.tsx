import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { FocusPipHud } from '../../src/components/FocusPipHud';
import {
  startFocusPip,
  resetFocusPipStore,
} from '../../src/store/focusPipStore';

/**
 * Unit Tests: React Focus Mode Mini PiP HUD (FocusPipHud & focusPipStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #focus-pip-hud, starts countdown timer, ticks every second, and supports pause/resume.
 *    - Triggers celebration burst and desktop notification when countdown reaches 00:00,
 *      and clears the burst after 2 seconds.
 *    - Closes via #btn-pip-close invoking AppBridge.windowControls.close.
 * 2. Regression Target:
 *    - Fails if timer interval leaks or stops ticking, if pause/resume breaks,
 *      or if reaching 00:00 fails to celebrate/notify.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React FocusPipHud component and focusPipStore directly.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; uses fake timers and clean store reset in afterEach.
 */
describe('React Focus Mode Mini PiP HUD (src/components/FocusPipHud.tsx)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="focus-pip-hud"><div>Legacy HUD</div></div>';
    resetFocusPipStore();
    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.AppBridge = {
      isElectron: true,
      windowControls: { close: vi.fn() },
      notifications: { show: vi.fn() },
    };
  });

  afterEach(() => {
    cleanup();
    resetFocusPipStore();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.__secretaryFocusPipBridge;
    delete window.AppBridge;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('counts down, pauses/resumes, celebrates at 00:00, and closes via AppBridge', () => {
    render(<FocusPipHud />);

    act(() => {
      startFocusPip('Architecture Review', 2);
    });

    expect(document.getElementById('focus-pip-task-label')?.textContent).toBe('Architecture Review');
    expect(document.getElementById('focus-pip-digits')?.textContent).toBe('00:02');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(document.getElementById('focus-pip-digits')?.textContent).toBe('00:01');

    // Pause
    fireEvent.click(document.getElementById('btn-pip-toggle-timer')!);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(document.getElementById('focus-pip-digits')?.textContent).toBe('00:01');

    // Resume and complete
    fireEvent.click(document.getElementById('btn-pip-toggle-timer')!);
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(document.getElementById('focus-pip-digits')?.textContent).toBe('00:00');
    expect(document.querySelector('.focus-celebration-burst')).not.toBeNull();
    expect(window.AppBridge?.notifications?.show).toHaveBeenCalledWith('Secretary', {
      body: 'Focus session complete! Take a break.',
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(document.querySelector('.focus-celebration-burst')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close Mini HUD' }));
    expect(window.AppBridge?.windowControls?.close).toHaveBeenCalledTimes(1);
  });

  it('triggers celebration burst declaratively via __secretaryFocusPipBridge.triggerCelebration', () => {
    render(<FocusPipHud />);
    act(() => {
      window.__secretaryFocusPipBridge?.renderFocusPipHud('Deep Work');
    });
    expect(document.querySelector('.focus-celebration-burst')).toBeNull();

    act(() => {
      window.__secretaryFocusPipBridge?.triggerCelebration?.();
    });
    expect(document.querySelector('.focus-celebration-burst')?.textContent).toContain(
      'Cycle Complete!',
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(document.querySelector('.focus-celebration-burst')).toBeNull();
  });
});
