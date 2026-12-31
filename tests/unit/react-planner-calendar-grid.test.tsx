import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { PlannerPanel } from '../../src/components/PlannerPanel';
import {
  plannerStoreBridge,
  resetPlannerStore,
} from '../../src/store/plannerStore';
import { resetTutorialStore, resolveTutorialTargetRect, setTutorialCreateBlockTarget } from '../../src/store/tutorialStore';
import type { PlannerGridState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `PlannerCalendarGrid` and `#planner-week-range-title` in `PlannerPanel` render multi-day and
 *      single-day headers (week range + localized week badge, today/gap markers, capacity score,
 *      daily review checkmark triggers, all-day OOO banners), 24 hourly time cells, 48 clickable and
 *      right-clickable 30m empty slots, off-hours and unplanned bands, and regular, proposed, and draft
 *      event cards with selection/highlight/dimming classes, quick actions, and resize handles.
 * 2. Regression Target:
 *    - Fails if `__secretaryPlannerBridge.syncGrid` fails to update `#planner-week-range-title` or
 *      `#planner-grid-body`, if `handlePlannerEmptyMouseDown` receives a synthetic event without a valid
 *      `currentTarget`, if resize-handle hover fails to toggle `draggable`, or if quick action buttons
 *      fail to invoke their respective window handlers.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit suite protecting `PlannerCalendarGrid`; complements legacy non-React DOM
 *      fallback tests in `app-planner-core-ui.test.js` and `app-planner-day-gap.test.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets `plannerStore`, DOM, and all window callbacks in `afterEach`.
 */
describe('PlannerCalendarGrid React Component', () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="planner-panel" class="planner-panel" style="display:flex"></div>`;
    resetPlannerStore();
    window.t = (
      key: string,
      fallbackOrVars?: Record<string, string | number> | string,
      params?: Record<string, string | number>,
    ) => {
      const template =
        typeof fallbackOrVars === 'string'
          ? fallbackOrVars
          : fallbackOrVars &&
              typeof fallbackOrVars === 'object' &&
              typeof fallbackOrVars.fallback === 'string'
            ? fallbackOrVars.fallback
            : key;
      const vars =
        params ||
        (fallbackOrVars && typeof fallbackOrVars === 'object' ? fallbackOrVars : undefined);
      if (!vars) return template;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        template,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetPlannerStore();
    delete window.renderPlanner;
    delete window.startDailyReview;
    delete window.selectPlannerEvent;
    delete window.openPlanEventModalById;
    delete window.handlePlannerEmptyMouseDown;
    delete window.showPlannerEmptyContextMenu;
    delete window.showPlannerEventContextMenu;
    delete window.openPlannerSeriesModal;
    delete window.duplicatePlannerEventById;
    delete window.openPlannerLinkedNote;
    delete window.deletePlannerEventWithDissolve;
    delete window._startPlannerEventResize;
    delete window.openPlanEventModalFromProposal;
    delete window.quickAcceptPlannerProposal;
    delete window.dismissPlannerProposal;
  });

  it('renders week range title, day headers, OOO banners, empty slots, and off-hours/unplanned bands via syncGrid', () => {
    let capturedSlotCurrentTarget: EventTarget | null = null;
    const startDailyReview = vi.fn();
    const selectPlannerEvent = vi.fn();
    const openPlanEventModalById = vi.fn();
    const handlePlannerEmptyMouseDown = vi.fn(
      (e: unknown, _dateStr: string, _slotStartMins: number) => {
        capturedSlotCurrentTarget = (e as { currentTarget: EventTarget | null }).currentTarget;
      },
    );
    const showPlannerEmptyContextMenu = vi.fn();
    window.startDailyReview = startDailyReview;
    window.selectPlannerEvent = selectPlannerEvent;
    window.openPlanEventModalById = openPlanEventModalById;
    window.handlePlannerEmptyMouseDown = handlePlannerEmptyMouseDown;
    window.showPlannerEmptyContextMenu = showPlannerEmptyContextMenu;

    render(<PlannerPanel />);

    const singleDayState: PlannerGridState = {
      weekTitle: { mode: 'single', text: 'Monday, Oct 5, 2026' },
      days: [],
    };
    act(() => {
      plannerStoreBridge.syncGrid?.(singleDayState);
    });
    expect(document.getElementById('planner-week-range-title')?.textContent).toBe('Monday, Oct 5, 2026');

    const gridState: PlannerGridState = {
      weekTitle: { mode: 'range', text: 'Oct 5 – Oct 9, 2026', weekNum: 41 },
      days: [
        {
          dateStr: '2026-10-05',
          dayName: 'Mon',
          dateNum: 5,
          isToday: true,
          isReviewed: true,
          isFuture: false,
          hasGapBefore: false,
          plannedH: '4',
          availableH: '8',
          percentage: 50,
          hue: 60,
          scoreCls: 'phc-mid',
          isCoveredByOoo: false,
          oooHeaders: [],
          offHoursZones: [{ topPx: 0, heightPx: 720 }],
          unplannedSlots: [{ topPx: 720, heightPx: 80, startTime: '09:00', endTime: '10:00' }],
          events: [],
        },
        {
          dateStr: '2026-10-07',
          dayName: 'Wed',
          dateNum: 7,
          isToday: false,
          isReviewed: false,
          isFuture: false,
          hasGapBefore: true,
          plannedH: '8',
          availableH: '8',
          percentage: 100,
          hue: 0,
          scoreCls: 'phc-full',
          isCoveredByOoo: true,
          oooHeaders: [{ id: 'ooo-1', title: 'Annual Leave' }],
          offHoursZones: [],
          unplannedSlots: [],
          events: [],
        },
      ],
    };

    act(() => {
      plannerStoreBridge.syncGrid?.(gridState);
    });

    const weekTitleEl = document.getElementById('planner-week-range-title');
    expect(weekTitleEl?.textContent).toContain('Oct 5 – Oct 9, 2026');
    const weekBadge = weekTitleEl?.querySelector('.badge-subtle');
    expect(weekBadge?.textContent).toBe('W41');
    expect(weekBadge?.getAttribute('title')).toBe('Week 41');

    const gridBody = document.getElementById('planner-grid-body');
    expect(gridBody?.style.gridTemplateColumns).toBe('50px repeat(2, minmax(0, 1fr))');
    expect(gridBody?.querySelectorAll('.planner-time-cell').length).toBe(24);

    const headers = gridBody?.querySelectorAll('.planner-header-cell');
    expect(headers?.length).toBe(2);
    expect(headers?.[0].classList.contains('today')).toBe(true);
    expect(headers?.[0].classList.contains('reviewed')).toBe(true);
    expect(headers?.[1].classList.contains('planner-day-gap')).toBe(true);
    expect(headers?.[1].getAttribute('data-has-day-gap')).toBe('true');

    const reviewedBtn = headers?.[0].querySelector('.planner-header-reviewed') as HTMLButtonElement;
    fireEvent.click(reviewedBtn);
    expect(startDailyReview).toHaveBeenCalledWith('2026-10-05', 5);

    const oooBanner = headers?.[1].querySelector('.planner-ooo-allday-banner') as HTMLElement;
    fireEvent.click(oooBanner);
    expect(selectPlannerEvent).toHaveBeenCalledWith('ooo-1');
    fireEvent.doubleClick(oooBanner);
    expect(openPlanEventModalById).toHaveBeenCalledWith('ooo-1');

    const cols = gridBody?.querySelectorAll('.planner-day-col');
    expect(cols?.[0].querySelectorAll('.planner-empty-slot').length).toBe(48);
    expect(cols?.[0].querySelectorAll('.planner-off-hours').length).toBe(1);
    const unplanned = cols?.[0].querySelector('.planner-unplanned-slot') as HTMLElement;
    expect(unplanned.getAttribute('title')).toBe('Unplanned: 09:00 - 10:00');

    const firstSlot = cols?.[0].querySelector('.planner-empty-slot') as HTMLElement;
    fireEvent.mouseDown(firstSlot, { button: 0 });
    expect(handlePlannerEmptyMouseDown).toHaveBeenCalledTimes(1);
    expect(capturedSlotCurrentTarget).toBe(firstSlot);
    expect(handlePlannerEmptyMouseDown.mock.calls[0][1]).toBe('2026-10-05');
    expect(handlePlannerEmptyMouseDown.mock.calls[0][2]).toBe(0);

    fireEvent.contextMenu(firstSlot);
    expect(showPlannerEmptyContextMenu).toHaveBeenCalledTimes(1);
    expect(showPlannerEmptyContextMenu.mock.calls[0][1]).toBe('2026-10-05');
    expect(showPlannerEmptyContextMenu.mock.calls[0][2]).toBe('00:00');
    expect(showPlannerEmptyContextMenu.mock.calls[0][3]).toBe('00:30');
  });

  it('renders regular, proposed, and draft event cards with actions, resize handles, and hover draggable toggle', () => {
    const selectPlannerEvent = vi.fn();
    const openPlanEventModalById = vi.fn();
    const openPlannerSeriesModal = vi.fn();
    const duplicatePlannerEventById = vi.fn();
    const openPlannerLinkedNote = vi.fn();
    const deletePlannerEventWithDissolve = vi.fn();
    const showPlannerEventContextMenu = vi.fn();
    const _startPlannerEventResize = vi.fn();
    const openPlanEventModalFromProposal = vi.fn();
    const quickAcceptPlannerProposal = vi.fn();
    const dismissPlannerProposal = vi.fn();

    window.selectPlannerEvent = selectPlannerEvent;
    window.openPlanEventModalById = openPlanEventModalById;
    window.openPlannerSeriesModal = openPlannerSeriesModal;
    window.duplicatePlannerEventById = duplicatePlannerEventById;
    window.openPlannerLinkedNote = openPlannerLinkedNote;
    window.deletePlannerEventWithDissolve = deletePlannerEventWithDissolve;
    window.showPlannerEventContextMenu = showPlannerEventContextMenu;
    window._startPlannerEventResize = _startPlannerEventResize;
    window.openPlanEventModalFromProposal = openPlanEventModalFromProposal;
    window.quickAcceptPlannerProposal = quickAcceptPlannerProposal;
    window.dismissPlannerProposal = dismissPlannerProposal;

    render(<PlannerPanel />);

    const gridState: PlannerGridState = {
      weekTitle: { mode: 'single', text: 'Monday, Oct 5, 2026' },
      days: [
        {
          dateStr: '2026-10-05',
          dayName: 'Mon',
          dateNum: 5,
          isToday: false,
          isReviewed: false,
          isFuture: true,
          hasGapBefore: false,
          plannedH: '2',
          availableH: '8',
          percentage: 25,
          hue: 90,
          scoreCls: 'phc-low',
          isCoveredByOoo: false,
          oooHeaders: [],
          offHoursZones: [],
          unplannedSlots: [],
          events: [
            {
              key: '2026-10-05:ev:ev-1:540',
              id: 'ev-1',
              title: 'Sprint Sync',
              type: 'sync',
              topPx: 720,
              heightPx: 80,
              leftVal: '4px',
              widthVal: 'calc(100% - 28px)',
              isShort: false,
              isTimeInvalid: false,
              isAllDayOoo: false,
              isContinuationFromYesterday: true,
              isProposed: false,
              isDraft: false,
              isSelected: true,
              isHighlighted: true,
              isDimmed: false,
              isFilteredOut: false,
              autoPlaced: true,
              timeLabel: '09:00',
              ariaLabel: 'Sprint Sync, 09:00 to 10:00',
              collaborators: ['Alice', 'Bob'],
              recurrenceId: 'rec-1',
              noteId: 'note-42',
            },
            {
              key: '2026-10-05:prop:prop-1:660',
              id: 'prop-1',
              title: 'AI Proposal Block',
              type: 'work',
              topPx: 880,
              heightPx: 80,
              leftVal: '4px',
              widthVal: 'calc(100% - 28px)',
              isShort: false,
              isTimeInvalid: false,
              isAllDayOoo: false,
              isContinuationFromYesterday: false,
              isProposed: true,
              isDraft: false,
              source: 'Agent',
              isSelected: false,
              isHighlighted: false,
              isDimmed: false,
              isFilteredOut: false,
              autoPlaced: false,
              timeLabel: '11:00 - 12:00',
              ariaLabel: 'AI Proposal Block, Proposed',
              collaborators: [],
            },
            {
              key: '2026-10-05:prop:draft-1:780',
              id: 'draft-1',
              title: 'Draft Block',
              type: 'call',
              topPx: 1040,
              heightPx: 40,
              leftVal: '4px',
              widthVal: 'calc(100% - 28px)',
              isShort: false,
              isTimeInvalid: false,
              isAllDayOoo: false,
              isContinuationFromYesterday: false,
              isProposed: true,
              isDraft: true,
              source: 'Draft',
              isSelected: false,
              isHighlighted: false,
              isDimmed: false,
              isFilteredOut: false,
              autoPlaced: false,
              timeLabel: '13:00 - 13:30',
              ariaLabel: 'Draft Block, Draft',
              collaborators: [],
            },
          ],
        },
      ],
    };

    act(() => {
      plannerStoreBridge.syncGrid?.(gridState);
    });

    const regularCard = document.querySelector('[data-event-id="ev-1"]') as HTMLElement;
    expect(regularCard.classList.contains('selected')).toBe(true);
    expect(regularCard.classList.contains('highlighted')).toBe(true);
    expect(regularCard.classList.contains('auto-placed')).toBe(true);
    expect(regularCard.querySelector('.planner-continuation-badge')?.textContent).toBe('cont. from yesterday');
    expect(regularCard.textContent).toContain('Alice, Bob');

    fireEvent.click(regularCard);
    expect(selectPlannerEvent).toHaveBeenCalledWith('ev-1');
    fireEvent.doubleClick(regularCard);
    expect(openPlanEventModalById).toHaveBeenCalledWith('ev-1');
    fireEvent.contextMenu(regularCard);
    expect(showPlannerEventContextMenu).toHaveBeenCalledTimes(1);

    const regActionBtns = regularCard.querySelectorAll('.planner-event-act-btn');
    expect(regActionBtns.length).toBe(5);
    fireEvent.click(regActionBtns[0]);
    expect(openPlanEventModalById).toHaveBeenCalledTimes(2);
    fireEvent.click(regActionBtns[1]);
    expect(openPlannerSeriesModal).toHaveBeenCalledWith('rec-1', 'ev-1');
    fireEvent.click(regActionBtns[2]);
    expect(duplicatePlannerEventById).toHaveBeenCalledWith('ev-1');
    fireEvent.click(regActionBtns[3]);
    expect(openPlannerLinkedNote).toHaveBeenCalledWith('note-42');
    fireEvent.click(regActionBtns[4]);
    expect(deletePlannerEventWithDissolve).toHaveBeenCalledWith('ev-1');

    const topHandle = regularCard.querySelector('.planner-event-resize-handle.top') as HTMLElement;
    const bottomHandle = regularCard.querySelector('.planner-event-resize-handle.bottom') as HTMLElement;
    expect(regularCard.getAttribute('draggable')).toBe('true');
    fireEvent.mouseEnter(topHandle);
    expect(regularCard.getAttribute('draggable')).toBe('false');
    fireEvent.mouseLeave(topHandle);
    expect(regularCard.getAttribute('draggable')).toBe('true');

    fireEvent.mouseDown(bottomHandle);
    expect(_startPlannerEventResize).toHaveBeenCalledTimes(1);
    expect(_startPlannerEventResize.mock.calls[0][1]).toBe('ev-1');
    expect(_startPlannerEventResize.mock.calls[0][2]).toBe('bottom');

    const proposalCard = document.querySelector('[data-event-id="prop-1"]') as HTMLElement;
    expect(proposalCard.querySelector('.planner-proposal-badge')?.textContent).toBe('Agent');
    const propBtns = proposalCard.querySelectorAll('.planner-event-act-btn');
    expect(propBtns.length).toBe(3);
    fireEvent.click(propBtns[0]);
    expect(openPlanEventModalFromProposal).toHaveBeenCalledWith('prop-1');
    fireEvent.click(propBtns[1]);
    expect(quickAcceptPlannerProposal).toHaveBeenCalledWith('prop-1');
    fireEvent.click(propBtns[2]);
    expect(dismissPlannerProposal).toHaveBeenCalledWith('prop-1');

    const draftCard = document.querySelector('[data-event-id="draft-1"]') as HTMLElement;
    expect(draftCard.getAttribute('data-is-draft')).toBe('true');
    const draftBtns = draftCard.querySelectorAll('.planner-event-act-btn');
    expect(draftBtns.length).toBe(2);
    fireEvent.click(draftBtns[1]);
    expect(dismissPlannerProposal).toHaveBeenCalledWith('draft-1');
  });

  it("gives the tour the circle that starts today's review", () => {
    const at = (left: number) => ({ top: 0, left, width: 10, height: 10 }) as DOMRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return at(this === document.querySelectorAll('.planner-header-reviewed')[1] ? 60 : 50);
    });
    render(<PlannerPanel />);
    const day = (dateNum: number, isToday: boolean) => ({
      dateStr: `2026-10-0${dateNum}`, dayName: 'Mon', dateNum, isToday, isReviewed: false, isFuture: false, hasGapBefore: false,
      plannedH: '0', availableH: '0', percentage: 0, hue: 0, scoreCls: '', isCoveredByOoo: false,
      oooHeaders: [], offHoursZones: [], unplannedSlots: [], events: [],
    });
    act(() => {
      plannerStoreBridge.syncGrid?.({ weekTitle: { mode: 'single', text: 'Oct' }, days: [day(5, false), day(6, true)] } as unknown as PlannerGridState);
    });
    expect(resolveTutorialTargetRect('.planner-header-reviewed')?.left).toBe(60);
  });

  it('highlights the time of the tour block exactly, and plans the block with a click', () => {
    const scheduleIntroBlock = vi.fn();
    vi.stubGlobal('TutorialController', { scheduleIntroBlock });
    window.handlePlannerEmptyMouseDown = vi.fn();
    render(<PlannerPanel />);
    const day = (dateStr: string) => ({
      dateStr, dayName: 'Mon', dateNum: 5, isToday: false, isReviewed: false, isFuture: true, hasGapBefore: false,
      plannedH: '0', availableH: '8', percentage: 0, hue: 0, scoreCls: '', isCoveredByOoo: false,
      oooHeaders: [], offHoursZones: [], unplannedSlots: [], events: [],
    });
    act(() => {
      plannerStoreBridge.syncGrid?.({ weekTitle: { mode: 'single', text: 'Oct 5' }, days: [day('2026-10-05'), day('2026-10-06')] } as unknown as PlannerGridState);
      setTutorialCreateBlockTarget({ date: '2026-10-06', startTime: '10:15', endTime: '10:30' });
    });

    const targets = document.querySelectorAll<HTMLElement>('.tutorial-target-slot');
    expect(targets).toHaveLength(1);
    const halfHour = Array.from(document.querySelectorAll<HTMLElement>('.planner-empty-slot')).find((el) => el.title.includes('10:00'));
    const pxPerMinute = parseFloat(halfHour!.style.top) / 600;
    expect(parseFloat(targets[0].style.top)).toBeCloseTo(615 * pxPerMinute);
    fireEvent.mouseDown(targets[0]);
    fireEvent.click(targets[0]);
    expect(scheduleIntroBlock).toHaveBeenCalledTimes(1);
    expect(window.handlePlannerEmptyMouseDown).not.toHaveBeenCalled();
    act(() => resetTutorialStore());
    vi.unstubAllGlobals();
  });
});
