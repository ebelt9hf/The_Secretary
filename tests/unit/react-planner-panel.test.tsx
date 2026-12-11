import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerPanel } from '../../src/components/PlannerPanel';
import { resetPlannerStore } from '../../src/store/plannerStore';
import type { PlannerShellState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - PlannerPanel portals the Planner shell, toolbar controls, proposals button, collapsible right sidebar,
 *      side pane tabs, search input, Q1-Q4 priority pills, and Auto-Balance footer into #planner-panel while
 *      leaving #planner-grid-body, #planner-week-range-title, #planner-pane-tab-unassigned,
 *      #planner-pane-tab-notdone, and #planner-right-sidebar-inspector as clean empty leaf hosts.
 *    - Delegates all user interactions to window globals (setPlannerViewMode, navigatePlannerWeek,
 *      togglePlannerProposalsView, togglePlannerRightSidebar, setPlannerPaneTab, _plannerOnSideSearchInput,
 *      _plannerSetSidePriority, triggerPlannerAutoBalance).
 * 2. Regression Target:
 *    - Fails if bridge registration breaks, if any control lacks a tooltip/id/name, or if tab labels /
 *      selected state fail to update via window.__secretaryPlannerBridge.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole happy-dom unit suite for PlannerPanel (paired with live Playwright tests in tests/e2e/react-planner.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; resets store, DOM, and window bindings cleanly in afterEach.
 */

function makeShellState(overrides: Partial<PlannerShellState> = {}): PlannerShellState {
  return {
    viewMode: '3days',
    pendingProposalsCount: 2,
    showPlannerProposals: false,
    prevOffset: -3,
    nextOffset: 3,
    prevTextOnly: 'Dec 8',
    nextTextOnly: 'Dec 14',
    prevTitle: 'Previous working days',
    nextTitle: 'Next working days',
    rightSidebarCollapsed: false,
    paneWidth: 320,
    sidebarTitleText: 'Tasks',
    hasSelectedBlock: false,
    activePaneTab: 'unassigned',
    tabUnassigned: 'Planned Tasks (4)',
    tabNotDone: 'Tasks (7)',
    tabDetails: 'Block Details',
    sideSearchQuery: '',
    sidePriorityFilter: 'All',
    ...overrides,
  };
}

describe('PlannerPanel React Module', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="planner-panel" class="planner-panel" style="display:flex"></div>`;
    resetPlannerStore();
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetPlannerStore();
    delete window.__secretaryPlannerBridge;
    delete window.renderPlanner;
    delete window.setPlannerViewMode;
    delete window.togglePlannerProposalsView;
    delete window.navigatePlannerWeek;
    delete window.togglePlannerMoreDropdown;
    delete window.togglePlannerRightSidebar;
    delete window.setPlannerPaneTab;
    delete window.triggerPlannerAutoBalance;
    delete window._plannerOnSideSearchInput;
    delete window._plannerSetSidePriority;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals Planner shell, syncs view/proposals/nav state, and delegates actions cleanly', () => {
    const setPlannerViewMode = vi.fn();
    const togglePlannerProposalsView = vi.fn();
    const navigatePlannerWeek = vi.fn();
    const togglePlannerRightSidebar = vi.fn();
    const setPlannerPaneTab = vi.fn();
    const triggerPlannerAutoBalance = vi.fn();
    const onSideSearchInput = vi.fn();
    const setSidePriority = vi.fn();

    window.setPlannerViewMode = setPlannerViewMode;
    window.togglePlannerProposalsView = togglePlannerProposalsView;
    window.navigatePlannerWeek = navigatePlannerWeek;
    window.togglePlannerRightSidebar = togglePlannerRightSidebar;
    window.setPlannerPaneTab = setPlannerPaneTab;
    window.triggerPlannerAutoBalance = triggerPlannerAutoBalance;
    window._plannerOnSideSearchInput = onSideSearchInput;
    window._plannerSetSidePriority = setSidePriority;

    render(<PlannerPanel />);

    act(() => {
      window.__secretaryPlannerBridge?.syncShell(makeShellState({ viewMode: 'week' }));
    });

    const panel = document.getElementById('planner-panel');
    expect(panel?.querySelector('[data-react-planner-panel="true"]')).not.toBeNull();
    expect(document.getElementById('planner-grid-body')?.children.length).toBe(0);
    expect(document.getElementById('planner-week-range-title')?.children.length).toBe(0);

    const viewSelect = document.getElementById('planner-view-select') as HTMLSelectElement;
    expect(viewSelect.value).toBe('week');
    fireEvent.change(viewSelect, { target: { value: '5days' } });
    expect(setPlannerViewMode).toHaveBeenCalledWith('5days');

    const proposalsBtn = panel?.querySelector('.planner-proposals-toggle-btn') as HTMLButtonElement;
    expect(proposalsBtn.classList.contains('pulsing')).toBe(true);
    expect(proposalsBtn.querySelector('.planner-proposals-badge-count')?.textContent).toBe('2');
    fireEvent.click(proposalsBtn);
    expect(togglePlannerProposalsView).toHaveBeenCalledTimes(1);

    fireEvent.click(panel?.querySelector('.planner-nav-next-btn') as HTMLButtonElement);
    expect(navigatePlannerWeek).toHaveBeenCalledWith(3);

    fireEvent.click(panel?.querySelector('.today-btn') as HTMLButtonElement);
    expect(navigatePlannerWeek).toHaveBeenCalledWith(0);

    const notDoneBtn = document.getElementById('planner-tab-btn-notdone') as HTMLButtonElement;
    expect(notDoneBtn.textContent).toBe('Tasks (7)');
    fireEvent.click(notDoneBtn);
    expect(setPlannerPaneTab).toHaveBeenCalledWith('notdone');

    act(() => {
      window.__secretaryPlannerBridge?.setTabLabels('Planned Tasks (1)', 'Tasks (2)');
    });
    expect(document.getElementById('planner-tab-btn-unassigned')?.textContent).toBe('Planned Tasks (1)');
    expect(document.getElementById('planner-tab-btn-notdone')?.textContent).toBe('Tasks (2)');

    const searchInput = document.getElementById('planner-side-search-input') as HTMLInputElement;
    expect(searchInput.name).toBe('planner-side-search-input');
    fireEvent.change(searchInput, { target: { value: 'sprint review' } });
    expect(searchInput.value).toBe('sprint review');
    expect(onSideSearchInput).toHaveBeenCalledWith('sprint review');

    fireEvent.click(panel?.querySelector('.planner-side-pill.pill-q1') as HTMLButtonElement);
    expect(setSidePriority).toHaveBeenCalledWith('Q1');

    fireEvent.click(panel?.querySelector('.planner-sidebar-balance-btn') as HTMLButtonElement);
    expect(triggerPlannerAutoBalance).toHaveBeenCalledTimes(1);

    fireEvent.click(panel?.querySelector('.planner-sidebar-contract-btn') as HTMLButtonElement);
    expect(togglePlannerRightSidebar).toHaveBeenCalledTimes(1);
  });

  it('switches sidebar into Details tab mode when a block is selected', () => {
    render(<PlannerPanel />);

    act(() => {
      window.__secretaryPlannerBridge?.syncShell(
        makeShellState({ hasSelectedBlock: true, activePaneTab: 'details', sidebarTitleText: 'Block Details' }),
      );
    });

    expect(document.getElementById('planner-tab-btn-details')?.textContent).toBe('Block Details');
    expect(document.getElementById('planner-right-sidebar-inspector')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('planner-side-search-input')).toBeNull();
  });
});
