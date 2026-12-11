import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { TopbarNav } from '../../src/components/TopbarNav';
import { resetNavigationStore } from '../../src/store/navigationStore';

/**
 * Unit Tests: React Topbar Navigation Shell (TopbarNav & navigationStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #topbar-main-row, rendering all primary navigation tabs and right-side icon buttons.
 *    - Clicking tabs invokes window.switchTab(tab) and emitting 'nav:tab' on StateBus updates .active class.
 *    - Emitting 'i18n:change' on StateBus re-renders localized tab labels reactively.
 *    - External imperative visibility updates on #btn-install-app persist across React re-renders.
 * 2. Regression Target:
 *    - Fails if tab clicks stop invoking switchTab, if .active state desyncs from StateBus,
 *      if i18n changes stop updating tab text, or if React overwrites #btn-install-app display state.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React TopbarNav shell and navigationStore directly.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Topbar Navigation Shell (src/components/TopbarNav.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="topbar-row topbar-main-row" id="topbar-main-row"><div>Legacy topbar</div></div>';
    resetNavigationStore('notes');
    window.switchTab = vi.fn();
    window.toggleFloatingChat = vi.fn();
    window.startTutorial = vi.fn();
    window.openCloudSyncModalOrPrefs = vi.fn();
    window.handleLogOffUI = vi.fn();
    window.updateCloudSyncStatusUI = vi.fn();
    window.updateRetroFlashAndHoverState = vi.fn();
  });

  afterEach(() => {
    cleanup();
    resetNavigationStore('notes');
    vi.restoreAllMocks();
    delete window.__secretaryTopbarBridge;
    delete window.StateBus;
    delete window.t;
    delete window.getAppLanguage;
    delete window.switchTab;
    delete window.toggleFloatingChat;
    delete window.startTutorial;
    delete window.openCloudSyncModalOrPrefs;
    delete window.handleLogOffUI;
    delete window.updateCloudSyncStatusUI;
    delete window.updateRetroFlashAndHoverState;
    document.body.innerHTML = '';
  });

  it('renders primary tabs and triggers switchTab and active state sync via StateBus', () => {
    const listeners = new Set<() => void>();
    let currentLang = 'en';

    window.StateBus = {
      on: (topic: string, cb: () => void) => {
        if (topic === 'nav:tab' || topic === 'i18n:change') {
          listeners.add(cb);
        }
        return () => listeners.delete(cb);
      },
      emit: (topic: string, payload?: unknown) => {
        if (topic === 'nav:tab') {
          const tab = (payload as { tab?: string } | undefined)?.tab;
          if (tab) window.__secretaryTopbarBridge?.setActiveTab(tab);
        } else {
          for (const cb of listeners) cb();
        }
      },
    };
    window.getAppLanguage = () => currentLang;
    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (key === 'topbar.planner') return currentLang === 'fr' ? 'Planneur' : 'Planner';
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };

    render(<TopbarNav />);

    expect(document.querySelector('#topbar-main-row [data-react-topbar="true"]')).not.toBeNull();
    expect(document.getElementById('tab-notes')?.classList.contains('active')).toBe(true);

    fireEvent.click(document.getElementById('tab-planner')!);
    expect(window.switchTab).toHaveBeenCalledWith('planner');

    act(() => {
      window.StateBus?.emit('nav:tab', { tab: 'planner' });
    });

    expect(document.getElementById('tab-planner')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('tab-notes')?.classList.contains('active')).toBe(false);

    act(() => {
      currentLang = 'fr';
      window.StateBus?.emit('i18n:change', { lang: 'fr' });
    });

    expect(screen.getByText('Planneur')).toBeDefined();
  });

  it('preserves externally toggled display style on #btn-install-app across React re-renders', () => {
    window.StateBus = {
      on: () => () => {},
      emit: () => {},
    };

    render(<TopbarNav />);

    const installBtn = document.getElementById('btn-install-app')!;
    expect(installBtn.style.display).toBe('none');

    installBtn.style.display = 'inline-flex';

    act(() => {
      window.__secretaryTopbarBridge?.setActiveTab('todos');
    });

    expect(document.getElementById('tab-todos-mode')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('btn-install-app')?.style.display).toBe('inline-flex');
  });
});
