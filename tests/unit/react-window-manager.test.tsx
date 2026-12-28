import '../helpers/load-app-state.js';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { WindowControls } from '../../src/components/WindowControls';
import App from '../../src/App';
import {
  registerScreenMainElement,
  resetAppChromeStore,
} from '../../src/store/appChromeStore';
import { resetNoteEditorHostStore } from '../../src/store/noteEditorHostStore';
import {
  registerTodoEditorRefs,
  resetTodoEditorStore,
} from '../../src/store/todosOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `<WindowControls />` portals `#win-controls` directly into `document.body`, applies Electron
 *      platform classes (`is-electron`, `is-electron-win`), renders `#win-min`, `#win-max` (with
 *      `.icon-max` / `.icon-restore` SVGs), and `#win-close` with localized `title`, `aria-label`,
 *      and `data-i18n-title` via `useI18n()`, wires click handlers to `AppBridge.windowControls`,
 *      synchronizes maximize state and Windows accent color, reacts to `MutationObserver` on `body`,
 *      `#screen-main`, `#note-edit-overlay`, and `#todo-edit-overlay` as well as `onFullscreenChange`
 *      and `i18n:change`, maximizes on titlebar double-click outside interactive controls, and
 *      cleans up all listeners on unmount.
 * 2. Regression Target:
 *    - Fails if `#win-controls` is not portaled to `document.body`, platform classes are omitted,
 *      control buttons stop invoking `AppBridge.windowControls`, maximize or i18n labels desync,
 *      contrast classes fail to flip for `#screen-main` / `#todo-edit-overlay` / `body`, interactive
 *      elements trigger double-click maximize, or unmount leaves dangling `dblclick` / IPC listeners.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for `src/components/WindowControls.tsx` and `src/hooks/useWindowManager.ts`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; restores `document.documentElement.className`,
 *      `document.body.className`, `window.AppBridge`, `window.StateBus`, `window.t`,
 *      `window.getAppLanguage`, DOM, and spies in `afterEach`.
 */

describe('WindowControls & useWindowManager', () => {
  const realStateBus = window.StateBus;

  beforeEach(() => {
    resetAppChromeStore();
    resetNoteEditorHostStore();
    resetTodoEditorStore();
    document.documentElement.className = '';
    document.body.className = '';
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetAppChromeStore();
    resetNoteEditorHostStore();
    resetTodoEditorStore();
    document.documentElement.className = '';
    document.body.className = '';
    document.documentElement.style.removeProperty('--win-system-accent');
    delete window.AppBridge;
    window.StateBus = realStateBus;
    delete window.t;
    delete window.getAppLanguage;
    document.body.innerHTML = '';
  });

  it('portals #win-controls to document.body, wires actions, syncs maximize state, accent color, and i18n', async () => {
    const minimize = vi.fn();
    const toggleMaximize = vi.fn();
    const close = vi.fn();
    let maxChangeCb: ((isMax: boolean) => void) | undefined;
    let currentLang = 'en';
    const i18nListeners = new Set<() => void>();

    window.StateBus = {
      on: (topic: string, cb: () => void) => {
        if (topic === 'i18n:change') {
          i18nListeners.add(cb);
        }
        return () => i18nListeners.delete(cb);
      },
      emit: (topic: string) => {
        if (topic === 'i18n:change') {
          for (const cb of i18nListeners) cb();
        }
      },
    };
    window.getAppLanguage = () => currentLang;
    window.t = (key: string) => {
      const en: Record<string, string> = {
        'window.minimize': 'Minimize window Tr',
        'window.maximize': 'Maximize window Tr',
        'window.restore': 'Restore window Tr',
        'window.close': 'Close window Tr',
      };
      const fr: Record<string, string> = {
        'window.minimize': 'Réduire la fenêtre',
        'window.maximize': 'Agrandir la fenêtre',
        'window.restore': 'Restaurer la fenêtre',
        'window.close': 'Fermer la fenêtre',
      };
      return (currentLang === 'fr' ? fr[key] : en[key]) || key;
    };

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

    const { container } = render(<WindowControls />);
    expect(container.firstChild).toBeNull();

    const winControls = document.getElementById('win-controls')!;
    expect(winControls).not.toBeNull();
    expect(winControls.parentElement).toBe(document.body);
    expect(document.documentElement.classList.contains('is-electron')).toBe(true);
    expect(document.documentElement.classList.contains('is-electron-win')).toBe(true);

    const minBtn = document.getElementById('win-min')!;
    const maxBtn = document.getElementById('win-max')!;
    const closeBtn = document.getElementById('win-close')!;

    expect(maxBtn.querySelector('.icon-max')).not.toBeNull();
    expect(maxBtn.querySelector('.icon-restore')).not.toBeNull();
    expect(minBtn.getAttribute('title')).toBe('Minimize window Tr');
    expect(minBtn.getAttribute('aria-label')).toBe('Minimize window Tr');
    expect(closeBtn.getAttribute('title')).toBe('Close window Tr');
    expect(closeBtn.getAttribute('aria-label')).toBe('Close window Tr');

    fireEvent.click(minBtn);
    fireEvent.click(maxBtn);
    fireEvent.click(closeBtn);

    expect(minimize).toHaveBeenCalledTimes(1);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(winControls.classList.contains('is-maximized')).toBe(true);
      expect(maxBtn.getAttribute('data-i18n-title')).toBe('window.restore');
      expect(maxBtn.getAttribute('title')).toBe('Restore window Tr');
      expect(maxBtn.getAttribute('aria-label')).toBe('Restore window Tr');
      expect(document.documentElement.style.getPropertyValue('--win-system-accent')).toBe('#2563eb');
    });

    act(() => {
      currentLang = 'fr';
      window.StateBus?.emit('i18n:change', 'fr');
    });
    expect(minBtn.getAttribute('title')).toBe('Réduire la fenêtre');
    expect(maxBtn.getAttribute('title')).toBe('Restaurer la fenêtre');
    expect(closeBtn.getAttribute('aria-label')).toBe('Fermer la fenêtre');

    act(() => {
      maxChangeCb?.(false);
    });
    expect(winControls.classList.contains('is-maximized')).toBe(false);
    expect(maxBtn.getAttribute('data-i18n-title')).toBe('window.maximize');
    expect(maxBtn.getAttribute('title')).toBe('Agrandir la fenêtre');
  });

  it('toggles contrast classes reactively for #screen-main, #todo-edit-overlay, and fullscreen changes', async () => {
    document.body.innerHTML = `
      <div id="screen-main"></div>
      <div id="todo-edit-overlay" style="display:none;"></div>
    `;
    registerScreenMainElement(document.getElementById('screen-main'));
    registerTodoEditorRefs({
      overlayEl: document.getElementById('todo-edit-overlay') as HTMLDivElement | null,
    });

    let fullscreenCb: ((isFullscreen: boolean) => void) | undefined;
    window.AppBridge = {
      isElectron: true,
      isMac: true,
      windowControls: {
        onFullscreenChange: vi.fn((cb) => {
          fullscreenCb = cb;
          return vi.fn();
        }),
      },
    };

    render(<WindowControls />);

    const winControls = document.getElementById('win-controls')!;
    expect(winControls.classList.contains('on-light-surface')).toBe(true);
    expect(winControls.classList.contains('on-dark-header')).toBe(false);

    document.getElementById('screen-main')!.classList.add('active');
    await waitFor(() => {
      expect(winControls.classList.contains('on-dark-header')).toBe(true);
      expect(winControls.classList.contains('on-light-surface')).toBe(false);
    });

    document.getElementById('screen-main')!.classList.remove('active');
    await waitFor(() => {
      expect(winControls.classList.contains('on-light-surface')).toBe(true);
    });

    document.getElementById('todo-edit-overlay')!.classList.add('active');
    await waitFor(() => {
      expect(winControls.classList.contains('on-dark-header')).toBe(true);
    });

    document.getElementById('todo-edit-overlay')!.classList.remove('active');
    await waitFor(() => {
      expect(winControls.classList.contains('on-light-surface')).toBe(true);
    });

    act(() => {
      fullscreenCb?.(true);
    });
    expect(document.body.classList.contains('is-fullscreen')).toBe(true);

    act(() => {
      fullscreenCb?.(false);
    });
    expect(document.body.classList.contains('is-fullscreen')).toBe(false);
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
    const unlistenMax = vi.fn();
    const unlistenAccent = vi.fn();

    window.AppBridge = {
      isElectron: true,
      isWin: true,
      windowControls: {
        toggleMaximize,
        isMaximized: vi.fn().mockResolvedValue(false),
        onMaximizeChange: vi.fn(() => unlistenMax),
        onFullscreenChange: vi.fn(() => unlistenFs),
        getSystemAccentColor: vi.fn().mockResolvedValue(null),
        onSystemAccentColorChanged: vi.fn(() => unlistenAccent),
      },
    };

    const { unmount } = render(<WindowControls />);

    fireEvent.dblClick(document.getElementById('tb-btn')!);
    expect(toggleMaximize).not.toHaveBeenCalled();

    fireEvent.dblClick(document.getElementById('win-min')!);
    expect(toggleMaximize).not.toHaveBeenCalled();

    fireEvent.dblClick(document.getElementById('tb-title')!);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);

    unmount();
    expect(unlistenFs).toHaveBeenCalledTimes(1);
    expect(unlistenMax).toHaveBeenCalledTimes(1);
    expect(unlistenAccent).toHaveBeenCalledTimes(1);
    expect(document.getElementById('win-controls')).toBeNull();

    fireEvent.dblClick(document.getElementById('tb-title')!);
    expect(toggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('applies standalone window body classes declaratively when App mounts with appMode', () => {
    const noteMount = render(<App appMode="note-window" />);
    expect(document.body.classList.contains('focused-note-mode')).toBe(true);
    expect(document.body.classList.contains('note-window-standalone')).toBe(true);
    expect(document.getElementById('screen-main')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('screen-connect')).toBeNull();
    noteMount.unmount();
    cleanup();

    document.body.className = '';
    document.body.innerHTML = '';

    const secretaryMount = render(<App appMode="secretary-window" />);
    expect(document.body.classList.contains('is-electron')).toBe(true);
    expect(document.body.classList.contains('chat-window-mode')).toBe(true);
    expect(document.body.classList.contains('secretary-window-standalone')).toBe(true);
    expect(document.getElementById('floating-secretary-chat')?.classList.contains('is-open')).toBe(true);
    secretaryMount.unmount();
  });
});
