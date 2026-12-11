import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { OmnibarUI } from '../../src/components/OmnibarUI';
import { resetOmnibarStore } from '../../src/store/omnibarStore';

/**
 * Unit Tests: React Omnibar Command Palette UI (OmnibarUI & omnibarStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #omnibar-type-menu, #omnibar-results, and #omnibar-footer.
 *    - Renders categorized search results with <mark> highlights, updates ARIA active descendant,
 *      renders empty state when results are empty, and delegates clicks to OmnibarController.
 *    - Opens/closes #omnibar-type-menu and invokes OmnibarController.setType / .close.
 * 2. Regression Target:
 *    - Fails if ARIA attributes desync, if query highlighting breaks, or if click handlers stop firing.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React OmnibarUI layer (distinct from OmnibarController parser tests in app-omnibar.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Omnibar UI (src/components/OmnibarUI.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <button type="button" id="omnibar-type-btn" aria-expanded="false"></button>
      <div class="omnibar-type-menu" id="omnibar-type-menu" role="listbox" style="display:none;"></div>
      <input type="text" id="omnibar-input" aria-expanded="false" />
      <div class="omnibar-results-container" id="omnibar-results"></div>
      <div class="omnibar-footer" id="omnibar-footer"></div>
    `;
    resetOmnibarStore();

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.OmnibarController = {
      open: vi.fn(),
      close: vi.fn(),
      toggle: vi.fn(),
      setType: vi.fn(),
      selectResultIndex: vi.fn(),
    };
  });

  afterEach(() => {
    cleanup();
    resetOmnibarStore();
    vi.restoreAllMocks();
    delete window.__secretaryOmnibarBridge;
    delete window.OmnibarController;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders type menu options, toggles visibility, and dispatches setType and close', () => {
    render(<OmnibarUI />);

    act(() => {
      window.__secretaryOmnibarBridge?.renderTypeMenu(
        [
          { id: 'stash', icon: '📥', label: 'Stash', shortcut: '/stash', preview: 'Stash' },
          { id: 'search', icon: '🔍', label: 'Search', shortcut: '/search', preview: 'Search' },
        ],
        'stash',
      );
      window.__secretaryOmnibarBridge?.setTypeMenuOpen(true);
    });

    const menu = document.getElementById('omnibar-type-menu')!;
    expect(menu.style.display).toBe('flex');
    expect(document.getElementById('omnibar-type-btn')?.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByText('Search'));
    expect(window.OmnibarController?.setType).toHaveBeenCalledWith('search');

    fireEvent.click(document.getElementById('omnibar-footer-close-btn')!);
    expect(window.OmnibarController?.close).toHaveBeenCalledTimes(1);
  });

  it('renders categorized results with <mark> highlights, empty state, and selection clicks', () => {
    render(<OmnibarUI />);

    act(() => {
      window.__secretaryOmnibarBridge?.renderResults(
        'react',
        [
          { title: 'React Migration Plan', meta: 'Notes', icon: '📝', cat: 'Notes', type: 'note' },
        ],
        0,
      );
    });

    const resultsEl = document.getElementById('omnibar-results')!;
    expect(resultsEl.style.display).toBe('block');
    expect(document.getElementById('omnibar-input')?.getAttribute('aria-activedescendant')).toBe(
      'omnibar-item-0',
    );
    expect(resultsEl.querySelector('mark')?.textContent).toBe('React');

    fireEvent.click(document.getElementById('omnibar-item-0')!);
    expect(window.OmnibarController?.selectResultIndex).toHaveBeenCalledWith(0);

    act(() => {
      window.__secretaryOmnibarBridge?.renderResults('missing', [], 0);
    });
    expect(screen.getByText('No matching notes or actions found')).toBeDefined();

    act(() => {
      window.__secretaryOmnibarBridge?.hideResults();
    });
    expect(resultsEl.style.display).toBe('none');
  });
});
