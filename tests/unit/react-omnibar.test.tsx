import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { OmnibarModal } from '../../src/components/OmnibarUI';
import { interpolate } from '../../src/modules/i18n';
import {
  hideOmnibarResultsStore,
  resetOmnibarStore,
  setOmnibarGhostStore,
  setOmnibarParamBadgesStore,
  setOmnibarPreviewCardStore,
  setOmnibarResultsStore,
  setOmnibarSegmentedBarStore,
  setOmnibarTypeMenuItemsStore,
  setOmnibarTypeMenuOpenStore,
  syncOmnibarShellStore,
} from '../../src/store/omnibarStore';

/**
 * Unit Tests: React Omnibar Command Palette UI (OmnibarModal & omnibarStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Owns the full #omnibar-overlay dialog tree (with or without #omnibar-mount-root portal target).
 *    - Reflects shell state (open/closing classes, wide/segmented-mode, entity themes, data-urgency, placeholder),
 *      ghost completion layer + scroll sync, parameter indicator badges, segmented bar pills + datetime popover,
 *      categorized search results with <mark> highlights + empty state, and structured OmnibarPreviewCard.
 *    - Delegates backdrop clicks, type button/menu clicks, input events, segmented actions, datetime updates,
 *      result selection, and footer close button clicks to window.OmnibarController.
 * 2. Regression Target:
 *    - Fails if ARIA attributes desync, if segmented/datetime controls fail to invoke controller callbacks,
 *      if preview cards regress to HTML injection, or if scroll sync/query highlighting breaks.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the React OmnibarModal presentation/bridge layer (distinct from OmnibarController parser/engine tests
 *      in app-omnibar.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets omnibarStore, DOM, and window mocks cleanly in afterEach.
 */
describe('React Omnibar UI (src/components/OmnibarUI.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetOmnibarStore();

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return interpolate(vars.fallback, vars);
      if (typeof vars === 'string') return vars;
      return key;
    };
    window.OmnibarController = {
      open: vi.fn(),
      close: vi.fn(),
      toggle: vi.fn(),
      setType: vi.fn(),
      toggleTypeMenu: vi.fn(),
      selectResultIndex: vi.fn(),
      handleInputEvent: vi.fn(),
      handleInputKeyDown: vi.fn(),
      updateParamIndicator: vi.fn(),
      onSectionClick: vi.fn(),
      onSectionKeyDown: vi.fn(),
      onFreeTextInput: vi.fn(),
      selectComboOption: vi.fn(),
      setDateTimeDate: vi.fn(),
      setDateTimeTime: vi.fn(),
      changeCalMonth: vi.fn(),
    };
  });

  afterEach(() => {
    cleanup();
    resetOmnibarStore();
    vi.restoreAllMocks();
    delete window.OmnibarController;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals directly into document.body and toggles overlay, theme, and urgency attributes', () => {
    render(<OmnibarModal />);

    const overlay = document.getElementById('omnibar-overlay')!;
    const container = document.getElementById('omnibar-container')!;
    expect(overlay.parentElement).toBe(document.body);
    expect(overlay.style.display).toBe('none');

    act(() => {
      syncOmnibarShellStore({
        isOpen: true,
        isClosing: false,
        segmentedMode: true,
        wide: true,
        theme: 'theme-todo',
        urgency: 'now',
        placeholder: 'Task title...',
      });
    });

    expect(overlay.classList.contains('active')).toBe(true);
    expect(overlay.style.display).toBe('flex');
    expect(container.classList.contains('segmented-mode')).toBe(true);
    expect(container.classList.contains('wide')).toBe(true);
    expect(container.classList.contains('theme-todo')).toBe(true);
    expect(container.getAttribute('data-urgency')).toBe('now');
    expect((document.getElementById('omnibar-input') as HTMLInputElement).placeholder).toBe('Task title...');

    // Backdrop click closes omnibar; clicking inside container does not
    fireEvent.click(container);
    expect(window.OmnibarController?.close).not.toHaveBeenCalled();

    fireEvent.click(overlay);
    expect(window.OmnibarController?.close).toHaveBeenCalledTimes(1);
  });

  it('renders type selector button/menu, toggles visibility, and dispatches setType and close', () => {
    render(<OmnibarModal />);

    act(() => {
      setOmnibarTypeMenuItemsStore(
        [
          { id: 'stash', icon: '📥', label: 'Stash', shortcut: '/stash', preview: 'Stash' },
          { id: 'search', icon: '🔍', label: 'Search', shortcut: '/search', preview: 'Search' },
        ],
        'stash',
      );
      setOmnibarTypeMenuOpenStore(true);
    });

    const menu = document.getElementById('omnibar-type-menu')!;
    expect(menu.style.display).toBe('flex');
    expect(document.getElementById('omnibar-type-btn')?.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(document.getElementById('omnibar-type-btn')!);
    expect(window.OmnibarController?.toggleTypeMenu).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Search'));
    expect(window.OmnibarController?.setType).toHaveBeenCalledWith('search');

    fireEvent.click(document.getElementById('omnibar-footer-close-btn')!);
    expect(window.OmnibarController?.close).toHaveBeenCalledTimes(1);
  });

  it('renders ghost completion, syncs horizontal scroll, and displays parameter indicator badges', () => {
    render(<OmnibarModal />);

    act(() => {
      setOmnibarGhostStore({ prefix: '/tod', suffix: 'o now ' });
      setOmnibarParamBadgesStore([
        { label: '<urgency>', title: 'Task urgency', isActive: false, isFilled: true },
        { label: '<label>', title: 'Task title', isActive: true, isFilled: false },
      ]);
    });

    const ghostLayer = document.getElementById('omnibar-ghost-layer')!;
    expect(ghostLayer.querySelector('.omnibar-ghost-prefix')?.textContent).toBe('/tod');
    expect(ghostLayer.querySelector('.omnibar-ghost-suggestion')?.textContent).toBe('o now ');
    expect(ghostLayer.querySelector('.omnibar-ghost-tab-hint')?.textContent).toBe('Tab ⇥');

    const input = document.getElementById('omnibar-input') as HTMLInputElement;
    input.scrollLeft = 42;
    fireEvent.scroll(input);
    expect(ghostLayer.scrollLeft).toBe(42);

    const indicator = document.getElementById('omnibar-param-indicator')!;
    expect(indicator.classList.contains('active')).toBe(true);
    const badges = indicator.querySelectorAll('.omnibar-param-badge');
    expect(badges).toHaveLength(2);
    expect(badges[0].classList.contains('is-filled')).toBe(true);
    expect(badges[1].classList.contains('is-active')).toBe(true);
  });

  it('renders segmented bar free-text input, combo list, and datetime popover declaratively', () => {
    render(<OmnibarModal />);

    act(() => {
      syncOmnibarShellStore({ isOpen: true, segmentedMode: true });
      setOmnibarSegmentedBarStore({
        visible: true,
        activeSectionIndex: 2,
        comboOpen: true,
        comboSectionIndex: 2,
        comboSelectedIndex: 0,
        date: 'today',
        time: '15:30',
        calYear: 2026,
        calMonth: 11,
        sections: [
          {
            type: 'action',
            label: 'Action',
            value: 'block',
            displayValue: 'Block',
            icon: '📅',
            isSelective: true,
            options: [{ id: 'block', label: 'Block', icon: '📅' }],
          },
          {
            type: 'text',
            label: 'Title',
            value: 'Deep work',
            placeholder: 'Event title...',
            isSelective: false,
          },
          {
            type: 'datetime',
            label: 'Date & Time',
            value: 'Today 15:30',
            icon: '🕒',
            isSelective: true,
          },
        ],
      });
    });

    const segmentedBar = document.getElementById('omnibar-segmented-bar')!;
    expect(segmentedBar.style.display).toBe('flex');

    const segInput = document.getElementById('omnibar-segmented-input') as HTMLInputElement;
    expect(segInput.value).toBe('Deep work');
    fireEvent.change(segInput, { target: { value: 'Sprint review' } });
    expect(window.OmnibarController?.onFreeTextInput).toHaveBeenCalledWith('Sprint review');

    const tomorrowBtn = screen.getByRole('button', { name: 'Tomorrow' });
    expect(tomorrowBtn.getAttribute('title')).toContain('Tomorrow');
    fireEvent.click(tomorrowBtn);
    expect(window.OmnibarController?.setDateTimeDate).toHaveBeenCalledWith('tomorrow');

    const timeInput = document.getElementById('omnibar-time-input') as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: '16:45' } });
    expect(window.OmnibarController?.setDateTimeTime).toHaveBeenCalledWith('16:45');

    fireEvent.click(screen.getByRole('button', { name: '‹' }));
    expect(window.OmnibarController?.changeCalMonth).toHaveBeenCalledWith(-1);

    fireEvent.click(screen.getByRole('button', { name: '14:00' }));
    expect(window.OmnibarController?.setDateTimeTime).toHaveBeenCalledWith('14:00');
  });

  it('renders structured preview cards without raw HTML injection', () => {
    render(<OmnibarModal />);

    act(() => {
      setOmnibarPreviewCardStore({
        typeIcon: '✅',
        typeLabel: 'New Task',
        urgencyBadge: { className: 'badge-now', text: 'NOW' },
        title: '<script>alert(1)</script> Fix prod issue',
        metaTags: [{ icon: '📁', label: 'Architecture' }],
        metaTexts: ['Do Now'],
        enterHint: 'Press Enter to create',
      });
    });

    const resultsEl = document.getElementById('omnibar-results')!;
    expect(resultsEl.style.display).toBe('block');
    expect(resultsEl.querySelector('[data-react-omnibar-preview="true"]')).not.toBeNull();
    expect(resultsEl.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script> Fix prod issue')).toBeDefined();
    expect(screen.getByText('NOW')).toBeDefined();
  });

  it('renders categorized results with <mark> highlights, empty state, and selection clicks', () => {
    render(<OmnibarModal />);

    act(() => {
      setOmnibarResultsStore(
        'react',
        [
          { title: 'React Migration Plan', meta: 'Notes', icon: '📝', cat: 'Notes', type: 'note' },
          { title: 'Planner', meta: '→ Planner', icon: 'planner', cat: 'Navigation', type: 'nav' },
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
    expect(document.getElementById('omnibar-item-1')?.querySelector('.omnibar-result-icon svg')).not.toBeNull();

    fireEvent.click(document.getElementById('omnibar-item-0')!);
    expect(window.OmnibarController?.selectResultIndex).toHaveBeenCalledWith(0);

    act(() => {
      setOmnibarResultsStore('missing', [], 0);
    });
    expect(screen.getByText('No matching notes or actions found')).toBeDefined();

    act(() => {
      hideOmnibarResultsStore();
    });
    expect(resultsEl.style.display).toBe('none');
  });
});
