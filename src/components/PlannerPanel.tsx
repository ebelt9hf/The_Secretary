import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../bridge/useI18n';
import { useActiveTab } from '../store/navigationStore';
import {
  registerPlannerMoreButtonElement,
  registerPlannerPanelElement,
  setPlannerPanelWidthStore,
  setPlannerPaneWidthStore,
  setPlannerSideSearchStore,
  usePlannerEmbeddedInDailyReview,
  usePlannerGridState,
  usePlannerHudVisible,
  usePlannerNotDoneTodos,
  usePlannerScrollRequest,
  usePlannerShellState,
  usePlannerUnassignedTodos,
} from '../store/plannerStore';
import { BulletListIcon } from './ui/Icons';
import { PlannerSideTodoList } from './planner/PlannerSideTodoList';
import { PlannerInspector } from './planner/PlannerInspector';
import { PlannerCalendarGrid } from './planner/PlannerCalendarGrid';

/**
 * React Planner Panel shell portaling into #planner-panel.
 * Renders toolbar controls, week range title, calendar grid, side pane task lists,
 * and block inspector.
 */
export function PlannerPanel(): React.ReactElement {
  const activeTab = useActiveTab();
  const shell = usePlannerShellState();
  const unassignedTodos = usePlannerUnassignedTodos();
  const notDoneTodos = usePlannerNotDoneTodos();
  const grid = usePlannerGridState();
  const hudVisible = usePlannerHudVisible();
  const scrollRequest = usePlannerScrollRequest();
  const embeddedInDailyReview = usePlannerEmbeddedInDailyReview();
  const { t } = useI18n();

  const panelRef = useRef<HTMLDivElement | null>(null);
  const mainContentRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sidePaneRef = useRef<HTMLDivElement | null>(null);
  // Narrow screens have no room for the side pane: it opens over the calendar
  const [isPaneOverlayOpen, setIsPaneOverlayOpen] = useState(false);
  const isPaneCollapsed = shell.rightSidebarCollapsed && !isPaneOverlayOpen;
  const [isResizingPane, setIsResizingPane] = useState(false);
  const resizeDraggingRef = useRef(false);
  const resizePanelRectRef = useRef<DOMRect | null>(null);
  const latestPaneWidthRef = useRef(shell.paneWidth || 320);

  useEffect(() => {
    const panel = panelRef.current;
    registerPlannerPanelElement(panel);
    if (panel && panel.style.display !== 'none') {
      setPlannerPanelWidthStore(panel.clientWidth || 0);
      window.renderPlanner?.();
    }
    return () => {
      registerPlannerPanelElement(null);
    };
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const updateWidth = () => {
      setPlannerPanelWidthStore(panel.clientWidth || 0);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(panel);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [activeTab]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    try {
      const savedTop = sessionStorage.getItem('secretaryPlannerScrollTop');
      const savedLeft = sessionStorage.getItem('secretaryPlannerScrollLeft');
      if (savedTop) el.scrollTop = parseInt(savedTop, 10) || 0;
      if (savedLeft) el.scrollLeft = parseInt(savedLeft, 10) || 0;
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    if (!scrollRequest) return;
    const frameId = requestAnimationFrame(() => {
      const scrollEl = scrollRef.current;
      if (scrollEl) {
        const scrollTarget = Math.max(0, scrollRequest.workStartMin * (80 / 60) - 20);
        scrollEl.scrollTop = scrollTarget;
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [scrollRequest]);

  useEffect(() => {
    const mainEl = mainContentRef.current;
    if (!mainEl) return;
    const handleWheel = (e: WheelEvent) => {
      const s = scrollRef.current;
      window._onPlannerWheelSwipe?.(e, {
        scrollLeft: s ? s.scrollLeft : 0,
        scrollWidth: s ? s.scrollWidth : 0,
        clientWidth: s ? s.clientWidth : 0,
      });
    };
    mainEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => mainEl.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!resizeDraggingRef.current || !resizePanelRectRef.current) return;
      const minW = 240;
      const maxW = Math.max(300, Math.floor(resizePanelRectRef.current.width * 0.45));
      const next = resizePanelRectRef.current.right - e.clientX;
      const width = Math.round(Math.max(minW, Math.min(maxW, next)));
      latestPaneWidthRef.current = width;
      if (sidePaneRef.current) {
        sidePaneRef.current.style.width = `${width}px`;
      }
      setPlannerPaneWidthStore(width);
      window._plannerSetRightPaneWidth?.(width);
    };
    const handleMouseUp = () => {
      if (!resizeDraggingRef.current) return;
      resizeDraggingRef.current = false;
      setIsResizingPane(false);
      document.body.classList.remove('planner-pane-resizing');
      try {
        sessionStorage.setItem('secretaryPlannerRightPaneWidth', String(latestPaneWidthRef.current));
      } catch {
        // Ignore storage failures
      }
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.classList.remove('planner-pane-resizing');
    };
  }, []);

  const viewButtons: Array<{
    mode: 'today' | '3days' | '5days' | 'week';
    labelKey: string;
    defaultLabel: string;
    tooltipKey: string;
    defaultTooltip: string;
  }> = [
    {
      mode: 'today',
      labelKey: 'planner.viewToday',
      defaultLabel: 'Today',
      tooltipKey: 'planner.viewTodayTooltip',
      defaultTooltip: 'Show single day view',
    },
    {
      mode: '3days',
      labelKey: 'planner.view3Days',
      defaultLabel: '3 Days',
      tooltipKey: 'planner.view3DaysTooltip',
      defaultTooltip: 'Show 3 working days view',
    },
    {
      mode: '5days',
      labelKey: 'planner.view5Days',
      defaultLabel: '5 Days',
      tooltipKey: 'planner.view5DaysTooltip',
      defaultTooltip: 'Show 5 working days view',
    },
    {
      mode: 'week',
      labelKey: 'planner.viewWeek',
      defaultLabel: 'Week',
      tooltipKey: 'planner.viewWeekTooltip',
      defaultTooltip: 'Show full 7-day week view',
    },
  ];

  const handleSideSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setPlannerSideSearchStore(val);
    window._plannerOnSideSearchInput?.(val);
  };

  return (
    <div
      ref={panelRef}
      id="planner-panel"
      className="planner-panel"
      style={{
        display: activeTab === 'planner' || embeddedInDailyReview ? 'flex' : 'none',
        padding: '1rem',
        flex: embeddedInDailyReview ? '1 1 auto' : '1',
        minHeight: embeddedInDailyReview ? '0' : undefined,
        overflow: 'hidden',
      }}
    >
      <div
        ref={mainContentRef}
        className="planner-main-content"
        data-react-planner-panel="true"
      >
          <div className="planner-header">
            <div className="planner-header-left">
              <div className="planner-week-title" id="planner-week-range-title">
                {grid.weekTitle.mode === 'single' ? (
                  <span>{grid.weekTitle.text}</span>
                ) : grid.weekTitle.mode === 'range' ? (
                  <>
                    <span>{grid.weekTitle.text}</span>{' '}
                    <span
                      className="badge badge-subtle"
                      style={{
                        fontSize: 'var(--font-size-caption)',
                        padding: '2px 7px',
                        borderRadius: 'var(--radius-md)',
                        fontWeight: 600,
                        background: 'color-mix(in srgb, var(--accent) 12%, var(--card-bg))',
                        color: 'var(--accent-text)',
                        marginLeft: '6px',
                      }}
                      title={t('planner.weekNumberTooltip', `Week ${grid.weekTitle.weekNum ?? ''}`, {
                        week: String(grid.weekTitle.weekNum ?? ''),
                      })}
                    >
                      W{grid.weekTitle.weekNum}
                    </span>
                  </>
                ) : null}
              </div>

              <div className="planner-view-switcher">
                {viewButtons.map((btn) => (
                  <button
                    key={btn.mode}
                    type="button"
                    className={`planner-view-btn${shell.viewMode === btn.mode ? ' active' : ''}`}
                    onClick={() => window.setPlannerViewMode?.(btn.mode)}
                    title={t(btn.tooltipKey, btn.defaultTooltip)}
                  >
                    {t(btn.labelKey, btn.defaultLabel)}
                  </button>
                ))}
              </div>

              <select
                id="planner-view-select"
                name="planner-view-select"
                className="planner-view-select"
                value={shell.viewMode}
                onChange={(e) => window.setPlannerViewMode?.(e.target.value)}
                title={t('planner.viewWeekTooltip', 'Select calendar view range')}
                aria-label={t('planner.viewWeekTooltip', 'Select calendar view range')}
              >
                {viewButtons.map((btn) => (
                  <option key={btn.mode} value={btn.mode}>
                    {t(btn.labelKey, btn.defaultLabel)}
                  </option>
                ))}
              </select>
            </div>

            <div className="planner-nav-group">
              {(shell.pendingProposalsCount > 0 || shell.showPlannerProposals) && (
                <button
                  type="button"
                  className={`planner-nav-btn planner-proposals-toggle-btn${
                    shell.showPlannerProposals ? ' active' : ''
                  }${
                    shell.pendingProposalsCount > 0 && !shell.showPlannerProposals ? ' pulsing' : ''
                  }`}
                  onClick={() => window.togglePlannerProposalsView?.()}
                  title={t('planner.toggleProposalsTooltip', 'Review proposed calendar events')}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                  </svg>
                  <span className="planner-proposals-text">
                    {t('planner.proposalsLabel', 'Proposals')}
                  </span>
                  <span className="planner-proposals-badge-count">
                    {shell.pendingProposalsCount}
                  </span>
                </button>
              )}

              <button
                type="button"
                className="planner-nav-btn planner-nav-prev-btn"
                onClick={() => window.navigatePlannerWeek?.(shell.prevOffset)}
                title={shell.prevTitle}
              >
                <span className="planner-nav-btn-arrow" aria-hidden="true">
                  ‹
                </span>
                {shell.prevTextOnly ? (
                  <span className="planner-nav-btn-label"> {shell.prevTextOnly}</span>
                ) : null}
              </button>

              <button
                type="button"
                className="planner-nav-btn today-btn"
                onClick={() => window.navigatePlannerWeek?.(0)}
                title={t('planner.todayTooltip', 'Jump to current date')}
              >
                {t('planner.today', 'Today')}
              </button>

              <button
                type="button"
                className="planner-nav-btn planner-nav-next-btn"
                onClick={() => window.navigatePlannerWeek?.(shell.nextOffset)}
                title={shell.nextTitle}
              >
                {shell.nextTextOnly ? (
                  <span className="planner-nav-btn-label">{shell.nextTextOnly} </span>
                ) : null}
                <span className="planner-nav-btn-arrow" aria-hidden="true">
                  ›
                </span>
              </button>

              <button
                type="button"
                className="planner-nav-btn planner-pane-open-btn"
                onClick={() => setIsPaneOverlayOpen((isOpen) => !isOpen)}
                aria-expanded={isPaneOverlayOpen}
                aria-label={shell.sidebarTitleText}
                title={shell.sidebarTitleText}
              >
                <BulletListIcon size={15} />
              </button>

              <button
                ref={registerPlannerMoreButtonElement}
                type="button"
                className="planner-nav-btn planner-more-btn"
                id="planner-more-menu-btn"
                onClick={(e) =>
                  window.togglePlannerMoreDropdown?.({
                    stopPropagation: () => e.stopPropagation(),
                    currentTarget: e.currentTarget,
                  })
                }
                title={t('planner.moreOptionsTooltip', 'ICS options and keyboard shortcuts')}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="1.5" />
                  <circle cx="19" cy="12" r="1.5" />
                  <circle cx="5" cy="12" r="1.5" />
                </svg>
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="planner-calendar-scroll"
            onScroll={(e) => {
              const target = e.currentTarget;
              try {
                if (target.scrollTop > 0) {
                  sessionStorage.setItem('secretaryPlannerScrollTop', String(target.scrollTop));
                }
                if (target.scrollLeft > 0) {
                  sessionStorage.setItem('secretaryPlannerScrollLeft', String(target.scrollLeft));
                }
              } catch {
                // Ignore storage failures
              }
            }}
          >
            <PlannerCalendarGrid grid={grid} />
          </div>
        </div>

        <div
          className={`planner-pane-resize-handle${
            shell.rightSidebarCollapsed ? ' collapsed-toggle' : ''
          }${isResizingPane ? ' dragging' : ''}`}
          id="planner-pane-resize-handle"
          onMouseDown={(e) => {
            if (shell.rightSidebarCollapsed || !panelRef.current) return;
            resizeDraggingRef.current = true;
            resizePanelRectRef.current = panelRef.current.getBoundingClientRect();
            setIsResizingPane(true);
            document.body.classList.add('planner-pane-resizing');
            e.preventDefault();
          }}
          onClick={(e) => {
            if (!shell.rightSidebarCollapsed) return;
            e.preventDefault();
            e.stopPropagation();
            window.togglePlannerRightSidebar?.();
          }}
          title={
            shell.rightSidebarCollapsed
              ? t('planner.reopenRightSidebarTooltip', 'Reopen planner side pane')
              : t('planner.resizeSidePane', 'Resize planner side pane')
          }
        />

        <div
          ref={sidePaneRef}
          className={`planner-sidebar-right planner-sidebar-combined collapsible-sidebar${
            isPaneCollapsed ? ' collapsed' : ''
          }${isPaneOverlayOpen ? ' overlay-open' : ''}`}
          style={isPaneCollapsed ? undefined : { width: `${shell.paneWidth}px` }}
          onClick={
            isPaneCollapsed ? () => window.togglePlannerRightSidebar?.() : undefined
          }
          title={
            isPaneCollapsed
              ? t('common.expandSidebar', 'Click to expand sidebar')
              : undefined
          }
        >
          <div className="planner-sidebar-header">
            {isPaneCollapsed ? (
              <>
                <button
                  type="button"
                  className="planner-sidebar-toggle"
                  onClick={(e) => {
                    e.stopPropagation();
                    window.togglePlannerRightSidebar?.();
                  }}
                  title={t('common.expandSidebar', 'Click to expand sidebar')}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
                <span className="sidebar-header-title">{shell.sidebarTitleText}</span>
              </>
            ) : (
              <button
                type="button"
                className="planner-sidebar-contract-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isPaneOverlayOpen) setIsPaneOverlayOpen(false);
                  else window.togglePlannerRightSidebar?.();
                }}
                title={t('common.collapseSidebar', 'Click to collapse sidebar')}
              >
                <span className="planner-sidebar-contract-icon">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </span>
                <span className="planner-sidebar-contract-title">{shell.sidebarTitleText}</span>
              </button>
            )}
          </div>

          <div className="planner-sidebar-content" onClick={(e) => e.stopPropagation()}>
            <div
              className={`md-tabs planner-pane-tabs${
                shell.hasSelectedBlock ? ' single' : ' dual'
              }`}
              role="tablist"
              aria-label={t('planner.sideTabsAriaLabel', 'Planner side tabs')}
            >
              {shell.hasSelectedBlock ? (
                <button
                  type="button"
                  className="md-tab planner-pane-tab-btn active"
                  id="planner-tab-btn-details"
                  role="tab"
                  aria-selected="true"
                  onClick={() => window.setPlannerPaneTab?.('details')}
                  title={t('planner.viewDetailsTabTooltip', 'View selected event details')}
                >
                  {shell.tabDetails}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className={`md-tab planner-pane-tab-btn${
                      shell.activePaneTab === 'unassigned' ? ' active' : ''
                    }`}
                    id="planner-tab-btn-unassigned"
                    role="tab"
                    aria-selected={shell.activePaneTab === 'unassigned'}
                    onClick={() => window.setPlannerPaneTab?.('unassigned')}
                    title={t('planner.viewPlannedTasksTooltip', 'View tasks scheduled in planner')}
                  >
                    {shell.tabUnassigned}
                  </button>
                  <button
                    type="button"
                    className={`md-tab planner-pane-tab-btn${
                      shell.activePaneTab === 'notdone' ? ' active' : ''
                    }`}
                    id="planner-tab-btn-notdone"
                    role="tab"
                    aria-selected={shell.activePaneTab === 'notdone'}
                    onClick={() => window.setPlannerPaneTab?.('notdone')}
                    title={t('planner.viewNotDoneTasksTooltip', 'View unscheduled tasks backlog')}
                  >
                    {shell.tabNotDone}
                  </button>
                </>
              )}
            </div>

            {!shell.hasSelectedBlock && (
              <div className="planner-side-search-wrap" style={{ marginTop: '0.35rem' }}>
                <input
                  type="text"
                  className="planner-side-search-input"
                  id="planner-side-search-input"
                  name="planner-side-search-input"
                  placeholder={t('planner.searchTodoPlaceholder', 'Search tasks...')}
                  value={shell.sideSearchQuery}
                  onChange={handleSideSearchChange}
                  title={t('planner.searchTodoPlaceholder', 'Search tasks...')}
                />
                <div
                  className="planner-side-pills"
                  role="tablist"
                  aria-label={t('planner.filterPriorityAllTooltip', 'Filter tasks by priority')}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shell.sidePriorityFilter === 'All'}
                    className={`planner-side-pill${
                      shell.sidePriorityFilter === 'All' ? ' active' : ''
                    }`}
                    onClick={() => window._plannerSetSidePriority?.('All')}
                    title={t('planner.filterPriorityAllTooltip', 'Show all tasks')}
                  >
                    {t('team.filterAll', 'All')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shell.sidePriorityFilter === 'Q1'}
                    className={`planner-side-pill pill-q1${
                      shell.sidePriorityFilter === 'Q1' ? ' active' : ''
                    }`}
                    onClick={() => window._plannerSetSidePriority?.('Q1')}
                    title={t('planner.filterPriorityQ1Tooltip', 'Filter by Q1: Do First')}
                  >
                    <span className="planner-side-pill-icon">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                    </span>{' '}
                    {t('todo.q1Short', 'Do First')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shell.sidePriorityFilter === 'Q2'}
                    className={`planner-side-pill pill-q2${
                      shell.sidePriorityFilter === 'Q2' ? ' active' : ''
                    }`}
                    onClick={() => window._plannerSetSidePriority?.('Q2')}
                    title={t('planner.filterPriorityQ2Tooltip', 'Filter by Q2: Schedule')}
                  >
                    <span className="planner-side-pill-icon">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
                        <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
                        <line x1="6" y1="1" x2="6" y2="4" />
                        <line x1="10" y1="1" x2="10" y2="4" />
                        <line x1="14" y1="1" x2="14" y2="4" />
                      </svg>
                    </span>{' '}
                    {t('todo.q2Short', 'Schedule')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shell.sidePriorityFilter === 'Q3'}
                    className={`planner-side-pill pill-q3${
                      shell.sidePriorityFilter === 'Q3' ? ' active' : ''
                    }`}
                    onClick={() => window._plannerSetSidePriority?.('Q3')}
                    title={t('planner.filterPriorityQ3Tooltip', 'Filter by Q3: Delegate')}
                  >
                    <span className="planner-side-pill-icon">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </span>{' '}
                    {t('todo.q3Short', 'Delegate')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={shell.sidePriorityFilter === 'Q4'}
                    className={`planner-side-pill pill-q4${
                      shell.sidePriorityFilter === 'Q4' ? ' active' : ''
                    }`}
                    onClick={() => window._plannerSetSidePriority?.('Q4')}
                    title={t('planner.filterPriorityQ4Tooltip', 'Filter by Q4: Eliminate')}
                  >
                    <span className="planner-side-pill-icon">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                      </svg>
                    </span>{' '}
                    {t('todo.q4Short', 'Eliminate')}
                  </button>
                </div>
              </div>
            )}

            <div className="planner-pane-tab-content">
              <div
                id="planner-pane-tab-unassigned"
                className={`planner-pane-tab-panel${
                  !shell.hasSelectedBlock && shell.activePaneTab === 'unassigned' ? ' active' : ''
                }`}
              >
                <PlannerSideTodoList
                  items={unassignedTodos}
                  draggable
                  hideWhenScheduled={false}
                />
              </div>
              <div
                id="planner-pane-tab-notdone"
                className={`planner-pane-tab-panel${
                  !shell.hasSelectedBlock && shell.activePaneTab === 'notdone' ? ' active' : ''
                }`}
              >
                <PlannerSideTodoList
                  items={notDoneTodos}
                  draggable={false}
                  hideWhenScheduled
                />
              </div>
              <div
                id="planner-right-sidebar-inspector"
                className={`planner-pane-tab-panel${shell.hasSelectedBlock ? ' active' : ''}`}
              >
                <PlannerInspector />
              </div>
            </div>

            {!shell.hasSelectedBlock && (
              <div className="planner-side-footer">
                <button
                  type="button"
                  className="planner-sidebar-balance-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    void window.triggerPlannerAutoBalance?.();
                  }}
                  title={t(
                    'planner.autoBalanceTooltip',
                    'Automatically fit unassigned priority tasks into free time gaps',
                  )}
                >
                  <span className="planner-sidebar-balance-icon">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                      <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                      <path d="M7 21h10" />
                      <path d="M12 3v18" />
                      <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                    </svg>
                  </span>
                  <span className="planner-sidebar-balance-label">
                    {t('planner.autoBalance', 'Auto-Balance')}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
        {hudVisible ? (
          <div id="planner-hud-bar" className="planner-hud-overlay">
            <div className="planner-hud-item">
              <span className="planner-hud-key">Cmd+D</span>{' '}
              {t('planner.hudDuplicate', 'Duplicate')}
            </div>
            <div className="planner-hud-item">
              <span className="planner-hud-key">Cmd+↑/↓</span>{' '}
              {t('planner.hudNudge15m', 'Nudge 15m')}
            </div>
            <div className="planner-hud-item">
              <span className="planner-hud-key">Cmd+←/→</span>{' '}
              {t('planner.hudShiftDay', 'Shift Day')}
            </div>
            <div className="planner-hud-item">
              <span className="planner-hud-key">Cmd+Z</span>{' '}
              {t('planner.shortcutUndo', 'Undo')}
            </div>
            <div className="planner-hud-item">
              <span className="planner-hud-key">Del</span>{' '}
              {t('planner.hudDelete', 'Delete')}
            </div>
            <div className="planner-hud-item">
              <span className="planner-hud-key">T</span>{' '}
              {t('planner.today', 'Today')}
            </div>
          </div>
        ) : null}
    </div>
  );
}
