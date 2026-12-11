import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { NotesChrome } from '../../src/components/NotesChrome';
import { resetNotesChromeStore } from '../../src/store/notesChromeStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - NotesChrome portals the Workstream Filter Bar (#notes-workstream-bar-inner), Breadcrumb Bar
 *      (#notes-breadcrumb-bar), and Timeline Scroll HUD (#notes-scroll-hud) and registers
 *      window.__secretaryNotesChromeBridge.
 *    - Clicking workstream chips calls window.clearFilter / window.setFilter; clicking breadcrumb items
 *      invokes window.showBreadcrumbDropdown with levelType ('group', 'tag', 'target'); scroll HUD updates
 *      visible class, top offset, label text, and Today pill.
 * 2. Regression Target:
 *    - Fails if any bridge method stops updating DOM attributes/text/clicks or omits localized tooltips.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for NotesChrome (paired with tests/e2e/react-notes-chrome.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up DOM, stores, and window globals in afterEach.
 */

describe('NotesChrome React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="notes-workstream-bar"><div id="notes-workstream-bar-inner"></div></div>
      <div id="notes-breadcrumb-bar"></div>
      <div id="notes-scroll-hud" class="notes-scroll-hud" style="display:none"></div>
    `;
    resetNotesChromeStore();
    window.t = (key: string, varsOrFallback?: Record<string, string | number> | string) => {
      if (typeof varsOrFallback === 'string') return varsOrFallback;
      if (varsOrFallback && typeof varsOrFallback === 'object' && 'value' in varsOrFallback) {
        return `Filter by ${varsOrFallback.value}`;
      }
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetNotesChromeStore();
    delete window.__secretaryNotesChromeBridge;
    delete window.clearFilter;
    delete window.setFilter;
    delete window.showBreadcrumbDropdown;
    delete window.renderNotesWorkstreamBar;
    delete window.renderNotesBreadcrumbBar;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('renders Workstream bar chips, active state, and calls setFilter/clearFilter on click', () => {
    const clearFilter = vi.fn();
    const setFilter = vi.fn();
    window.clearFilter = clearFilter;
    window.setFilter = setFilter;

    render(<NotesChrome />);

    act(() => {
      window.__secretaryNotesChromeBridge?.syncWorkstreamBar({
        visible: true,
        workstreams: ['Alpha', 'Beta'],
        activeWorkstream: 'Alpha',
      });
    });

    const inner = document.getElementById('notes-workstream-bar-inner');
    expect(inner?.querySelector('[data-react-notes-ws-bar="true"]')).not.toBeNull();
    const buttons = inner?.querySelectorAll('button.notes-ws-chip') || [];
    expect(buttons.length).toBe(3);
    expect(buttons[0].classList.contains('active')).toBe(false);
    expect(buttons[1].classList.contains('active')).toBe(true);
    expect(buttons[1].getAttribute('title')).toBe('Filter by Alpha');

    fireEvent.click(buttons[0]);
    expect(clearFilter).toHaveBeenCalledTimes(1);

    fireEvent.click(buttons[2]);
    expect(setFilter).toHaveBeenCalledWith('workstream', 'Beta');
  });

  it('renders Breadcrumb items and Scroll HUD state via bridge', () => {
    const showBreadcrumbDropdown = vi.fn();
    window.showBreadcrumbDropdown = showBreadcrumbDropdown;

    render(<NotesChrome />);

    act(() => {
      window.__secretaryNotesChromeBridge?.syncBreadcrumbBar({
        visible: true,
        activeGroup: 'Product',
        groupColorText: '#123456',
        activeFilterValue: 'Q4',
        readerTargetValue: 'Roadmap',
      });
      window.__secretaryNotesChromeBridge?.syncScrollHud({
        visible: true,
        active: true,
        label: 'Dec 2026',
        isToday: true,
        topPos: 142.4,
      });
    });

    const breadcrumbBar = document.getElementById('notes-breadcrumb-bar');
    const crumbs = breadcrumbBar?.querySelectorAll('button.breadcrumb-item') || [];
    expect(crumbs.length).toBe(4);
    expect(crumbs[1].textContent).toContain('Product');
    expect(crumbs[2].textContent).toContain('Q4');
    expect(crumbs[3].textContent).toContain('Roadmap');

    fireEvent.click(crumbs[2]);
    expect(showBreadcrumbDropdown).toHaveBeenCalledWith(
      expect.objectContaining({ currentTarget: crumbs[2] }),
      'tag',
    );

    const hud = document.getElementById('notes-scroll-hud');
    expect(hud?.classList.contains('visible')).toBe(true);
    expect(hud?.style.display).toBe('inline-flex');
    expect(hud?.style.top).toBe('142px');
    expect(document.getElementById('notes-scroll-hud-label')?.textContent).toBe('Dec 2026');
    expect(document.getElementById('notes-scroll-hud-today')?.style.display).toBe('inline-flex');
  });
});
