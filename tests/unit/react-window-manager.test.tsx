import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  updateWindowControlsContrast,
  useWindowManager,
} from '../../src/hooks/useWindowManager';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `useWindowManager()` applies Electron platform classes (`is-electron`, `is-electron-win`), binds
 *      `#win-min`/`#win-max`/`#win-close` click handlers, synchronizes maximize state attributes and contrast
 *      classes (`on-dark-header` vs `on-light-surface`) via `MutationObserver`, handles titlebar double-click
 *      maximization while ignoring interactive controls, and tears down all listeners cleanly on unmount.
 * 2. Regression Target:
 *    - Fails if platform classes are omitted, window control buttons stop invoking `AppBridge.windowControls`,
 *      contrast classes fail to flip on dark/light surfaces, interactive elements trigger double-click maximize,
 *      or unmount leaves dangling `dblclick` / IPC listeners.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `src/hooks/useWindowManager.ts`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; restores `document.documentElement.className`, `document.body.className`,
 *      `window.AppBridge`, `window.t`, DOM, and spies in `afterEach`.
 */

function WindowManagerHarness(): React.ReactElement {
  useWindowManager();
  return null as unknown as React.ReactElement;
}

describe('useWindowManager React Hook', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.body.className = '';
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.className = '';
    document.body.className = '';
    document.documentElement.style.removeProperty('--win-system-accent');
    delete window.AppBridge;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('applies Electron Windows classes and wires #win-min, #win-max, #win-close, and maximize state', async () => {
    document.body.innerHTML = `
      <div id="win-controls">
        <button id="win-min" type="button" title="Min"></button>
        <button id="win-max" type="button" title="Max"></button>
        <button id="win-close" type="button" title="Close"></button>
      </div>
    `;

    const minimize = vi.fn();
    const toggleMaximize = vi.fn();
    const close = vi.fn();
    let maxChangeCb: ((isMax: boolean) => void) | undefined;

    window.t = (k) => (k === 'window.restore' ? 'Restore Window Tr' : 'Maximize Window Tr');
    window.AppBridge = {
      isElectron: true,
      isWin: true,
      isMac: false,
      isLinux: false,
      windowControls: {
        minimize,
        toggleMaximize,
        close,
        isMaximized: vi.fn().mockResolvedValue(true),
        onMaximizeChange: vi.fn((cb) => {
          maxChangeCb = cb;
          return vi.fn();
        }),
        onFullscreenChange: vi.fn(() => vi.fn()),
        getSystemAccentColor: vi.fn().mockResolvedValue('#2563eb'),
        onSystemAccentColorChanged: vi.fn(() => vi.fn()),
      },
    };

    render(<WindowManagerHarness />);

    expect(document.documentElement.classList.contains('is-electron')).toBe(true);
    expect(document.documentElement.classList.contains('is-electron-win')).toBe(true);

    fireEvent.click(document.getElementById('win-min')!);
    fireEvent.click(document.getElementById('win-max')!);
    fireEvent.click(document.getElementById('win-close')!);

    expect(minimize).toHaveBeenCalledTimes(1);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      const winControls = document.getElementById('win-controls')!;
      const maxBtn = document.getElementById('win-max')!;
      expect(winControls.classList.contains('is-maximized')).toBe(true);
      expect(maxBtn.getAttribute('data-i18n-title')).toBe('window.restore');
      expect(maxBtn.getAttribute('aria-label')).toBe('Restore Window Tr');
      expect(document.documentElement.style.getPropertyValue('--win-system-accent')).toBe('#2563eb');
    });

    maxChangeCb?.(false);
    expect(document.getElementById('win-controls')!.classList.contains('is-maximized')).toBe(false);
    expect(document.getElementById('win-max')!.getAttribute('data-i18n-title')).toBe('window.maximize');
  });

  it('toggles #win-controls contrast classes based on dark header state and MutationObserver', async () => {
    document.body.innerHTML = `
      <div id="win-controls"></div>
      <div id="screen-main"></div>
    `;

    window.AppBridge = {
      isElectron: true,
      isMac: true,
      windowControls: {
        onFullscreenChange: vi.fn(() => vi.fn()),
      },
    };

    render(<WindowManagerHarness />);

    const winControls = document.getElementById('win-controls')!;
    expect(winControls.classList.contains('on-light-surface')).toBe(true);
    expect(winControls.classList.contains('on-dark-header')).toBe(false);

    document.getElementById('screen-main')!.classList.add('active');
    updateWindowControlsContrast();

    expect(winControls.classList.contains('on-dark-header')).toBe(true);
    expect(winControls.classList.contains('on-light-surface')).toBe(false);

    document.getElementById('screen-main')!.classList.remove('active');
    await waitFor(() => {
      expect(winControls.classList.contains('on-light-surface')).toBe(true);
    });
  });

  it('maximizes on titlebar double-click outside buttons and cleans up listeners on unmount', () => {
    document.body.innerHTML = `
      <div class="topbar-main-row" id="tb">
        <span id="tb-title">Secretary</span>
        <button id="tb-btn" type="button">Action</button>
      </div>
    `;

    const toggleMaximize = vi.fn();
    const unlistenFs = vi.fn();

    window.AppBridge = {
      isElectron: true,
      isMac: true,
      windowControls: {
        toggleMaximize,
        onFullscreenChange: vi.fn(() => unlistenFs),
      },
    };

    const { unmount } = render(<WindowManagerHarness />);

    fireEvent.dblClick(document.getElementById('tb-btn')!);
    expect(toggleMaximize).not.toHaveBeenCalled();

    fireEvent.dblClick(document.getElementById('tb-title')!);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);

    unmount();
    expect(unlistenFs).toHaveBeenCalledTimes(1);

    fireEvent.dblClick(document.getElementById('tb-title')!);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);
  });
});
