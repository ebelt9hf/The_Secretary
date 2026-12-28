// The calendar: the days with their events, free slots and hours outside work.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { iconHtml } from '../../services/iconHtml';
import { EVENT, STOP, onAction } from '../../services/inlineActions';
import type {
  PlannerGridDay, PlannerGridEventItem, PlannerGridOffHoursZone, PlannerGridState, PlannerGridUnplannedSlot,
  PlannerGridWeekTitle,
} from '../../types/secretary';
import { drawCurrentTimeLine, schedulePlannerCurrentTimeLineRefresh } from './currentTime';
import { _getPlannerIsoWeekNumber, getPlannerDaysToDisplay, hasPlannerDayGap } from './days';
import { _dragCreateState, removePlannerCreatePreview, syncPlannerModalCreationPreview } from './dragCreate';
import { _activeCreationModalValues, openPlanEventModal } from './eventModal';
import { _renderPlannerSvgIcon } from './icons';
import { getPlannerEventLinkedTodoIds } from './links';
import { _plannerBridge, plWin } from './shared';
import { minutesToTime } from './slots';
import type { PlannerEventItem, PlannerProposalItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare let plannerProposals: PlannerProposalItem[];
declare let showPlannerProposals: boolean;
declare let _plannerTypeFilter: string | null;
declare const workStartTime: string;
declare const workEndTime: string;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getAppLocale(): string;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function isPlannerProposalInPast(proposal: PlannerProposalItem | null | undefined, now?: Date): boolean;
declare function parsePlannerDuration(val: unknown, fallback?: number | null): number | null;
declare function isDateCoveredByOoo(dateStr: unknown, events?: PlannerEventItem[] | null): boolean;
declare function isDailyReviewDateReviewed(dateStr: string): boolean;

export function _buildPlannerGridState(): PlannerGridState {
  const days = getPlannerDaysToDisplay();
  const locale = (typeof getAppLocale === 'function') ? getAppLocale() : 'en';

  let weekTitle: PlannerGridWeekTitle;
  if (days.length === 0) {
    weekTitle = { mode: 'empty', text: '' };
  } else if (days.length === 1) {
    const d = days[0];
    const options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' };
    weekTitle = { mode: 'single', text: new Intl.DateTimeFormat(locale, options).format(d) };
  } else {
    const startStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[0]);
    const endStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[days.length - 1]);
    const year = days[0].getFullYear();
    const weekNum = _getPlannerIsoWeekNumber(days[0]);
    weekTitle = { mode: 'range', text: `${startStr} – ${endStr}, ${year}`, weekNum };
  }

  const todayStr = formatLocalDateValue(new Date());
  const rawDayNames = typeof t === 'function' ? t('week.dayNames') : null;
  const dayNames = Array.isArray(rawDayNames) ? rawDayNames : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const gridDays: PlannerGridDay[] = days.map((colDate, idx) => {
    const colDateStr = formatLocalDateValue(colDate);
    const isToday = colDateStr === todayStr;
    const isReviewed = (typeof isDailyReviewDateReviewed === 'function') ? isDailyReviewDateReviewed(colDateStr) : false;
    const isFuture = colDateStr > todayStr;
    const hasGapBefore = idx > 0 && hasPlannerDayGap(days[idx - 1], colDate);
    const jsDay = colDate.getDay();
    const dayName = dayNames[jsDay === 0 ? 6 : jsDay - 1] || '';
    const dateNum = colDate.getDate();

    const { plannedMins, availableMins } = _getDayCapacity(colDateStr);
    const plannedH = (plannedMins / 60).toFixed(1).replace('.0', '');
    const availableH = (availableMins / 60).toFixed(1).replace('.0', '');
    const ratio = availableMins > 0 ? Math.min(1, plannedMins / availableMins) : 0;
    const percentage = Math.round(ratio * 100);
    const hue = Math.round(120 - ratio * 120);
    const scoreCls = ratio >= 1 ? 'phc-full' : ratio >= 0.75 ? 'phc-high' : ratio >= 0.4 ? 'phc-mid' : 'phc-low';

    const coveringOooHeaders = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
      ? plannerEvents.filter(ev => ev.type === 'ooo' && (ev.allDay || (!ev.startTime && !ev.endTime)) && colDateStr >= ev.date && colDateStr <= (ev.endDate || ev.date))
      : [];
    const isCoveredByOoo = (typeof isDateCoveredByOoo === 'function')
      ? isDateCoveredByOoo(colDateStr)
      : (coveringOooHeaders.length > 0);
    const oooHeaders = coveringOooHeaders.map(ev => ({
      id: ev.id,
      title: ev.title || t('planner.oooFullDayBanner'),
    }));

    const { offHoursZones, unplannedSlots } = _computePlannerDayZonesData(colDateStr);
    const events = _buildPlannerDayGridEvents(colDateStr);

    return {
      dateStr: colDateStr,
      dayName,
      dateNum,
      isToday,
      isReviewed,
      isFuture,
      hasGapBefore,
      plannedH,
      availableH,
      percentage,
      hue,
      scoreCls,
      isCoveredByOoo,
      oooHeaders,
      offHoursZones,
      unplannedSlots,
      events,
    };
  });

  return { weekTitle, days: gridDays };
}

// ── Calendar Grid Area ──
export function renderCalendarGrid() {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if (bridge && typeof bridge.syncGrid === 'function') {
    bridge.syncGrid(_buildPlannerGridState());
    drawCurrentTimeLine();
    schedulePlannerCurrentTimeLineRefresh();
    if (_activeCreationModalValues) {
      syncPlannerModalCreationPreview(_activeCreationModalValues);
    } else if (!_dragCreateState) {
      removePlannerCreatePreview();
    }
  }
}

// Render planned blocks in the day column
export function isPlannerEventLinked(evtA: PlannerEventItem | null | undefined, evtB: PlannerEventItem | null | undefined): boolean {
  if (!evtA || !evtB) return false;
  if (evtA.id === evtB.id) return true;
  if (evtA.type === 'prep' && evtA.prepForEventId === evtB.id) return true;
  if (evtB.type === 'prep' && evtB.prepForEventId === evtA.id) return true;
  if (evtA.noteId && evtB.noteId && evtA.noteId === evtB.noteId) return true;
  if (evtA.todoId && evtB.todoId && evtA.todoId === evtB.todoId) return true;
  const todosA = new Set(getPlannerEventLinkedTodoIds(evtA));
  const todosB = getPlannerEventLinkedTodoIds(evtB);
  if (todosB.some(id => todosA.has(id))) return true;
  return false;
}

interface PlannerDayLayoutInternalItem {
  event: PlannerEventItem | PlannerProposalItem;
  start: number;
  end: number;
  isTimeInvalid?: boolean;
  isContinuationFromYesterday?: boolean;
  isAllDayOoo?: boolean;
  isProposed?: boolean;
  colIdx?: number;
  totalCols?: number;
}

export function _computePlannerDayEventLayoutItems(dateStr: string): Array<PlannerGridEventItem & { _rawEvent: PlannerEventItem | PlannerProposalItem }> {
  // 1. Find events that start today (excluding full-day OOO — those are shown as banners in the header)
  const startsToday = plannerEvents.filter(e => e.date === dateStr && !(e.type === 'ooo' && e.allDay));

  // 2. Find events that started yesterday but cross midnight (end on dateStr)
  let startsYesterday: PlannerEventItem[] = [];
  try {
    const parsedPrev = parseLocalDateValue(dateStr);
    if (parsedPrev) {
      const prevDate = new Date(parsedPrev);
      prevDate.setDate(prevDate.getDate() - 1);
      const prevDateStr = formatLocalDateValue(prevDate);
      startsYesterday = plannerEvents.filter(e => e.date === prevDateStr && timeToMinutes(e.endTime) < timeToMinutes(e.startTime));
    }
  } catch (err) {
    console.error('Failed to get yesterday date:', err);
  }

  // 3. Find covering all-day OOO events
  const coveringOooEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents.filter(e => e.type === 'ooo' && e.allDay && dateStr >= e.date && dateStr <= (e.endDate || e.date))
    : [];

  // 4. Map to rendering item format: { event, start, end }
  const defaultWorkStartMins = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const defaultWorkEndMins = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const fallbackStart = !isNaN(defaultWorkStartMins) ? defaultWorkStartMins : 540;
  const fallbackEnd = (!isNaN(defaultWorkEndMins) && defaultWorkEndMins > fallbackStart) ? defaultWorkEndMins : Math.min(1440, fallbackStart + 570);

  const todayItems: PlannerDayLayoutInternalItem[] = startsToday.map(e => {
    let start = timeToMinutes(e.startTime, false);
    let end = timeToMinutes(e.endTime, true);
    const isTimeInvalid = isNaN(start) || isNaN(end) || (end <= start && !(end === 1440 && start < 1440));

    if (isTimeInvalid) {
      start = fallbackStart;
      const dur = parseInt(String(e.duration ?? ''), 10) || 30;
      end = start + dur;
    }

    const crossesMidnight = !isTimeInvalid && (end < start);
    return {
      event: e,
      start: start,
      end: crossesMidnight ? 1440 : end,
      isTimeInvalid: isTimeInvalid
    };
  });

  const yesterdayItems: PlannerDayLayoutInternalItem[] = startsYesterday.map(e => {
    const end = timeToMinutes(e.endTime);
    return {
      event: e,
      start: 0,
      end: isNaN(end) ? 0 : end,
      isContinuationFromYesterday: true
    };
  });

  const oooItems: PlannerDayLayoutInternalItem[] = coveringOooEvents.map(e => ({
    event: e,
    start: fallbackStart,
    end: fallbackEnd,
    isAllDayOoo: true
  }));

  let proposalItems: PlannerDayLayoutInternalItem[] = [];
  const MAX_DAY_PROPOSALS_RENDERED = 50;
  const isProposalsActive = (typeof showPlannerProposals !== 'undefined' && showPlannerProposals) || (typeof window !== 'undefined' && plWin().showPlannerProposals);
  const currentProposals = (typeof plannerProposals !== 'undefined' && typeof getPlannerProposals === 'function')
    ? getPlannerProposals()
    : (typeof plannerProposals !== 'undefined' ? plannerProposals : (typeof window !== 'undefined' && Array.isArray(plWin().plannerProposals) ? plWin().plannerProposals : []));
  if (isProposalsActive && Array.isArray(currentProposals)) {
    let dayProposals = currentProposals.filter(p => {
      if (!p || p.status !== 'pending') return false;
      if (plannerEvents.some(e => e && e.proposalId === p.id)) return false;
      if (typeof isPlannerProposalInPast === 'function' && isPlannerProposalInPast(p)) return false;
      return p.date === dateStr;
    });
    if (dayProposals.length > MAX_DAY_PROPOSALS_RENDERED) {
      dayProposals = dayProposals.slice(0, MAX_DAY_PROPOSALS_RENDERED);
    }
    proposalItems = dayProposals.map(p => {
      let start = timeToMinutes(p.startTime, false);
      let end = timeToMinutes(p.endTime, true);
      const isTimeInvalid = isNaN(start) || isNaN(end) || (end <= start && !(end === 1440 && start < 1440));
      if (isTimeInvalid) {
        start = fallbackStart;
        const dur = (typeof parsePlannerDuration === 'function' ? parsePlannerDuration(p.duration, 30) : null) ?? (parseInt(String(p.duration ?? ''), 10) || 30);
        end = start + dur;
      }
      return {
        event: p,
        start: start,
        end: end,
        isProposed: true,
        isTimeInvalid: isTimeInvalid
      };
    });
  }

  const allItems = [...todayItems, ...yesterdayItems, ...oooItems, ...proposalItems].filter(item => item.end > item.start);
  if (allItems.length === 0) return [];

  const activeSelectedId = (typeof selectedPlannerEventId !== 'undefined') ? selectedPlannerEventId : null;
  const selectedEvent = activeSelectedId ? plannerEvents.find(e => e.id === activeSelectedId) : null;

  const sortedEvents = allItems.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - a.end; // longer events first
  });

  // Group into contiguous overlapping clusters
  const clusters: PlannerDayLayoutInternalItem[][] = [];
  let currentCluster: PlannerDayLayoutInternalItem[] = [];
  let clusterEnd = -1;

  for (const item of sortedEvents) {
    if (currentCluster.length === 0 || item.start < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.end;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // Assign columns side-by-side within each cluster
  for (const cluster of clusters) {
    const columns: PlannerDayLayoutInternalItem[][] = [];
    for (const item of cluster) {
      let placed = false;
      for (let i = 0; i < columns.length; i++) {
        const lastInCol = columns[i][columns[i].length - 1];
        if (item.start >= lastInCol.end) {
          columns[i].push(item);
          item.colIdx = i;
          placed = true;
          break;
        }
      }
      if (!placed) {
        columns.push([item]);
        item.colIdx = columns.length - 1;
      }
    }
    const numCols = columns.length;
    for (const item of cluster) {
      item.totalCols = numCols;
    }
  }

  const matchesTypeFilter = (evType: string | undefined, filter: string | null) => {
    if (!filter) return true;
    if (filter === 'call') return evType === 'call' || evType === 'sync';
    if (filter === 'work') return evType === 'work' || evType === 'todo';
    if (filter === 'prep') return evType === 'prep';
    return evType === filter;
  };

  return sortedEvents.map((item, idx) => {
    const event = item.event as PlannerEventItem;
    const topPx = item.start * (80 / 60);
    const heightPx = (item.end - item.start) * (80 / 60);
    const colIdx = item.colIdx || 0;
    const totalCols = item.totalCols || 1;
    const rightGutter = 24;
    const leftVal = totalCols > 1
      ? `calc(4px + ${colIdx} * ((100% - ${rightGutter + 4}px) / ${totalCols}))`
      : '4px';
    const widthVal = totalCols > 1
      ? `calc(((100% - ${rightGutter + 4}px) / ${totalCols}) - 3px)`
      : `calc(100% - ${rightGutter + 4}px)`;
    const isShort = (item.end - item.start) <= 15;
    const safeType = event.type && /^[a-z]+$/.test(event.type) ? event.type : 'work';

    const _t = (typeof t === 'function') ? t : ((k: string) => k);
    if (item.isProposed) {
      const isDraft = !!(event.isDraft || event.source === 'Draft');
      const timeLabel = item.isTimeInvalid ? '??:??' : `${event.startTime} - ${event.endTime}`;
      const ariaLabel = isDraft
        ? `${event.title || 'Draft Event'}, ${_t('planner.draftBadge') || 'Draft'}`
        : `${event.title || 'Proposed Event'}, ${_t('planner.proposedByAgent')}`;
      return {
        key: `${dateStr}:prop:${event.id || idx}:${item.start}`,
        id: event.id,
        title: event.title || _t('planner.blockLabel') || 'Event',
        type: safeType,
        topPx,
        heightPx,
        leftVal,
        widthVal,
        isShort,
        isTimeInvalid: !!item.isTimeInvalid,
        isAllDayOoo: false,
        isContinuationFromYesterday: false,
        isProposed: true,
        isDraft,
        source: event.source || undefined,
        isSelected: false,
        isHighlighted: false,
        isDimmed: false,
        isFilteredOut: false,
        autoPlaced: false,
        timeLabel,
        ariaLabel,
        collaborators: [],
        recurrenceId: undefined,
        noteId: undefined,
        _rawEvent: event,
      };
    }

    const isSelected = activeSelectedId === event.id;
    let isHighlighted = false;
    let isDimmed = false;
    if (selectedEvent) {
      if (event.id === activeSelectedId || isPlannerEventLinked(selectedEvent, event)) {
        isHighlighted = true;
      } else {
        isDimmed = true;
      }
    }
    const activeTypeFilter = (typeof _plannerTypeFilter !== 'undefined') ? _plannerTypeFilter : null;
    const isFilteredOut = !!(activeTypeFilter && !matchesTypeFilter(event.type, activeTypeFilter));
    const timeLabel = item.isAllDayOoo
      ? (_t('planner.allDayBadge') || 'All day')
      : (item.isTimeInvalid ? '??:??' : (event.startTime || '??:??'));
    const ariaLabel = `${event.title || 'Event'}${item.isAllDayOoo ? `, ${_t('planner.allDayBadge') || 'All day'}` : (event.startTime && event.endTime ? `, ${event.startTime} to ${event.endTime}` : '')}`;

    return {
      key: `${dateStr}:${item.isContinuationFromYesterday ? 'cont' : 'ev'}:${event.id || idx}:${item.start}`,
      id: event.id,
      title: event.title || _t('planner.oooFullDayBanner') || 'Out of Office',
      type: safeType,
      topPx,
      heightPx,
      leftVal,
      widthVal,
      isShort,
      isTimeInvalid: !!item.isTimeInvalid,
      isAllDayOoo: !!item.isAllDayOoo,
      isContinuationFromYesterday: !!item.isContinuationFromYesterday,
      isProposed: false,
      isDraft: false,
      source: undefined,
      isSelected,
      isHighlighted,
      isDimmed,
      isFilteredOut,
      autoPlaced: !!event.autoPlaced,
      timeLabel,
      ariaLabel,
      collaborators: Array.isArray(event.collaborators) ? [...event.collaborators] : [],
      recurrenceId: event.recurrenceId || undefined,
      noteId: event.noteId || undefined,
      _rawEvent: event,
    };
  });
}

export function _buildPlannerDayGridEvents(dateStr: string): PlannerGridEventItem[] {
  return _computePlannerDayEventLayoutItems(dateStr).map(({ _rawEvent, ...rest }) => rest);
}

export function renderPlannerEventsForDayHTML(dateStr: string): string {
  const layoutItems = _computePlannerDayEventLayoutItems(dateStr);
  if (layoutItems.length === 0) return '';

  let html = '';

  for (const item of layoutItems) {
    const event = item._rawEvent as PlannerEventItem;
    const top = item.topPx;
    const height = item.heightPx;
    const leftVal = item.leftVal;
    const widthVal = item.widthVal;

    if (item.isProposed) {
      const isDraft = item.isDraft;
      let cardClsFinal = `planner-event-card proposed-event ${isDraft ? 'event-draft ' : ''}event-${item.type}`;
      if (item.isShort) cardClsFinal += ' short-event';
      if (item.isTimeInvalid) cardClsFinal += ' invalid-time';

      const quickActionsHtml = isDraft
        ? `
          <div class="planner-event-quick-actions"${onAction('click', STOP)}>
            <button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['openPlanEventModalFromProposal', event.id])} title="${escA(t('planner.editDraftTooltip') || 'Edit draft')}">${_renderPlannerSvgIcon('pencil', 12)}</button>
            <button type="button" class="planner-event-act-btn planner-event-act-btn--danger"${onAction('click', STOP, ['dismissPlannerProposal', event.id])} title="${escA(t('planner.discardDraftTooltip') || 'Discard draft')}">${_renderPlannerSvgIcon('trash', 12)}</button>
          </div>
        `
        : `
          <div class="planner-event-quick-actions"${onAction('click', STOP)}>
            <button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['openPlanEventModalFromProposal', event.id])} title="${escA(t('planner.acceptProposalTooltip'))}">${_renderPlannerSvgIcon('pencil', 12)}</button>
            <button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['quickAcceptPlannerProposal', event.id])} title="${escA(t('planner.quickAcceptProposalTooltip'))}">${_renderPlannerSvgIcon('check', 12)}</button>
            <button type="button" class="planner-event-act-btn planner-event-act-btn--danger"${onAction('click', STOP, ['dismissPlannerProposal', event.id])} title="${escA(t('planner.dismissProposalTooltip'))}">${_renderPlannerSvgIcon('close', 12)}</button>
          </div>
        `;

      const badgeHtml = isDraft
        ? `
          <div class="planner-proposal-badge planner-draft-badge">
            <svg class="app-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            <span>${escH(t('planner.draftBadge') || 'Draft')}</span>
          </div>
        `
        : `
          <div class="planner-proposal-badge">
            <svg class="app-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>
            <span>${escH(event.source || t('planner.proposedBadge'))}</span>
          </div>
        `;

      html += `
        <div class="${cardClsFinal}" 
          style="top: ${top}px; height: ${height}px; left: ${leftVal}; width: ${widthVal};"
          data-event-id="${escA(event.id)}"
          data-is-proposed="true"
          ${isDraft ? 'data-is-draft="true"' : ''}
          ${onAction('mousedown', STOP)}
          ${onAction('click', STOP, ['openPlanEventModalFromProposal', event.id])}
          title="${escA(isDraft ? (t('planner.editDraftTooltip') || 'Edit draft') : (t('planner.clickToReviewProposalTooltip')))}"
          role="button"
          tabindex="0"
          aria-label="${escA(item.ariaLabel)}"
        >
          ${quickActionsHtml}
          <div class="planner-event-main-col">
            <div class="planner-event-title">
              ${escH(item.title)}
            </div>
            ${badgeHtml}
          </div>
          <div class="planner-event-time-col">
            <span class="planner-event-time-pill">${escH(item.timeLabel)}</span>
          </div>
        </div>
      `;
      continue;
    }

    let cardClsFinal = `planner-event-card event-${item.type}`;
    if (item.isAllDayOoo) cardClsFinal += ' event-allday-ooo';
    if (item.isSelected) cardClsFinal += ' selected';
    if (item.isHighlighted) cardClsFinal += ' highlighted';
    if (item.isDimmed) cardClsFinal += ' dimmed';
    if (item.isFilteredOut) cardClsFinal += ' event-dimmed-by-filter';
    if (item.autoPlaced) cardClsFinal += ' auto-placed';
    if (item.isShort) cardClsFinal += ' short-event';
    if (item.isTimeInvalid) cardClsFinal += ' invalid-time';

    const collabText = (item.collaborators.length > 0)
      ? `<span style="font-size:var(--font-size-caption);opacity:0.85;display:block;margin-top:2px;">${iconHtml('users', 11)} ${escH(item.collaborators.join(', '))}</span>`
      : '';

    const contBadge = item.isContinuationFromYesterday
      ? `<span class="planner-continuation-badge">${escH(t('planner.continuedFromYesterday') || 'cont. from yesterday')}</span>`
      : '';

    html += `
      <div class="${cardClsFinal}" 
        style="top: ${top}px; height: ${height}px; left: ${leftVal}; width: ${widthVal};"
        draggable="true"
        data-event-id="${escA(event.id)}"
        ${onAction('dragstart', ['handlePlannerEventDragStart', EVENT, event.id])}
        ${onAction('mousedown', STOP)}
        ${onAction('click', STOP, ['selectPlannerEvent', event.id])}
        ${onAction('dblclick', STOP, ['openPlanEventModalById', event.id])}
        ${onAction('contextmenu', ['showPlannerEventContextMenu', EVENT, event.id])}
        role="button"
        tabindex="0"
        aria-label="${escA(item.ariaLabel)}"
      >
        <div class="planner-event-quick-actions"${onAction('click', STOP)}>
          <button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['openPlanEventModalById', event.id])} title="${escA(t('planner.editBlockTooltip') || t('planner.quickEdit') || 'Edit')}">${_renderPlannerSvgIcon('pencil', 12)}</button>
          ${event.recurrenceId ? `<button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['openPlannerSeriesModal', event.recurrenceId, event.id])} title="${escA(t('planner.editSeriesTooltip') || 'Edit entire recurring series')}">${_renderPlannerSvgIcon('repeat', 12)}</button>` : ''}
          <button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['duplicatePlannerEventById', event.id])} title="${escA(t('planner.quickDuplicate') || 'Duplicate')}">${_renderPlannerSvgIcon('copy', 12)}</button>
          ${event.noteId ? `<button type="button" class="planner-event-act-btn"${onAction('click', STOP, ['openPlannerLinkedNote', event.noteId])} title="${escA(t('planner.quickOpenNote') || 'Open Note')}">${_renderPlannerSvgIcon('fileText', 12)}</button>` : ''}
          <button type="button" class="planner-event-act-btn planner-event-act-btn--danger"${onAction('click', STOP, ['deletePlannerEventWithDissolve', event.id])} title="${escA(t('planner.quickDelete') || 'Delete')}">${_renderPlannerSvgIcon('trash', 12)}</button>
        </div>
        <div class="planner-event-main-col">
          <div class="planner-event-title">
            ${escH(item.title)}
          </div>
          ${contBadge}
          ${item.isShort ? '' : collabText}
        </div>
        <div class="planner-event-time-col">
          <span class="planner-event-time-pill">${escH(item.timeLabel)}</span>
        </div>
        <div class="planner-event-resize-handle top" data-resize-id="${escA(event.id)}"></div>
        <div class="planner-event-resize-handle bottom" data-resize-id="${escA(event.id)}"></div>
      </div>
    `;
  }

  return html;
}
plWin().renderPlannerEventsForDayHTML = renderPlannerEventsForDayHTML;

export function _computePlannerDayZonesData(dateStr: string): { offHoursZones: PlannerGridOffHoursZone[]; unplannedSlots: PlannerGridUnplannedSlot[] } {
  const workStartMin = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const workEndMin = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const gridStart = 0; // 00:00
  const gridEnd = 1440; // 24:00
  const pxPerMin = 80 / 60;

  const offHoursZones: PlannerGridOffHoursZone[] = [];
  const preWorkH = Math.max(0, workStartMin - gridStart);
  if (preWorkH > 0) {
    offHoursZones.push({ topPx: 0, heightPx: preWorkH * pxPerMin });
  }
  const postWorkStart = Math.min(gridEnd, workEndMin);
  const postWorkH = gridEnd - postWorkStart;
  if (postWorkH > 0) {
    offHoursZones.push({ topPx: (postWorkStart - gridStart) * pxPerMin, heightPx: postWorkH * pxPerMin });
  }

  const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const dayEvents = eventsList
    .filter(e => e && e.date === dateStr)
    .map(e => ({ s: timeToMinutes(e.startTime), en: timeToMinutes(e.endTime) }))
    .filter(e => !isNaN(e.s) && !isNaN(e.en) && e.en > e.s)
    .sort((a, b) => a.s - b.s);

  const unplannedSlots: PlannerGridUnplannedSlot[] = [];
  let cursor = Math.max(gridStart, workStartMin);
  const workEnd = Math.min(gridEnd, workEndMin);

  for (const ev of dayEvents) {
    const evStart = Math.max(workStartMin, ev.s);
    const evEnd = Math.min(workEndMin, ev.en);
    if (evStart > cursor && cursor < workEnd) {
      const gapStart = cursor;
      const gapEnd = Math.min(evStart, workEnd);
      if (gapEnd > gapStart) {
        unplannedSlots.push({
          topPx: (gapStart - gridStart) * pxPerMin,
          heightPx: (gapEnd - gapStart) * pxPerMin,
          startTime: minutesToTime(gapStart),
          endTime: minutesToTime(gapEnd),
        });
      }
    }
    if (evEnd > cursor) cursor = evEnd;
  }

  if (cursor < workEnd) {
    unplannedSlots.push({
      topPx: (cursor - gridStart) * pxPerMin,
      heightPx: (workEnd - cursor) * pxPerMin,
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(workEnd),
    });
  }

  return { offHoursZones, unplannedSlots };
}

// Click empty space cell to schedule
export function clickEmptySlot(dateStr: string, startTime: string, endTime: string) {
  openPlanEventModal({
    type: 'call',
    title: '',
    date: dateStr,
    startTime: startTime,
    endTime: endTime
  });
}

// Returns { plannedMins, availableMins } for a given date string.
// availableMins = workday minutes (workStartTime to workEndTime).
// plannedMins   = total event minutes that fall within that window.
export function _getDayCapacity(dateStr: string): { plannedMins: number; availableMins: number } {
  const workStartMin = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const workEndMin = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const availableMins = Math.max(0, workEndMin - workStartMin);

  const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const dayEvents = eventsList.filter(ev => ev && ev.date === dateStr);
  let plannedMins = 0;
  dayEvents.forEach(ev => {
    const s = Math.max(workStartMin, timeToMinutes(ev.startTime));
    const e = Math.min(workEndMin, timeToMinutes(ev.endTime));
    if (e > s) plannedMins += (e - s);
  });

  return { plannedMins, availableMins };
}
