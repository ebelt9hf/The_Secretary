import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../bridge/useI18n';
import type {
  RetroNoteEntry,
  RetroPlannerEvent,
  RetroRuntimeSnapshot,
  RetroTimeAllocation,
  RetroTodoEntry,
  RetroWeekBounds,
} from '../types/secretary';
import { getNotes, subscribeToNotes } from '../store/domain/notesStore';
import { getPlannerEvents, subscribeToPlannerEvents } from '../store/domain/plannerDataStore';
import { getSettings } from '../store/domain/settingsStore';
import { getTodos, subscribeToTodos } from '../store/domain/todosStore';
import { useActiveTab } from '../store/navigationStore';
import {
  navigateRetroWeekStore,
  requestRetroRefresh,
  useRetroStore,
} from '../store/retroStore';

interface RetroDaySegment {
  cat: 'deep' | 'sync' | 'call' | 'ooo' | 'admin';
  widthPct: number;
  hours: number;
}

interface RetroWorkdayRow {
  dateStr: string;
  dayName: string;
  dayNumber: number;
  isToday: boolean;
  isFuture: boolean;
  isReviewed: boolean;
  isOooDay: boolean;
  coveringOoo: RetroPlannerEvent | null;
  summaryNote: RetroNoteEntry | null;
  noteFullHtml: string;
  daySegments: RetroDaySegment[];
  plannedTotal: number;
  completedCount: number;
}

interface RetroComputedView {
  bounds: RetroWeekBounds;
  allocation: RetroTimeAllocation;
  focusRate: number;
  allReviewed: boolean;
  summariesCount: number;
  workdays: RetroWorkdayRow[];
  completedTodos: RetroTodoEntry[];
  debtTodos: RetroTodoEntry[];
}

const QUADRANT_COLORS: Record<string, string> = {
  Q1: '#ef4444',
  Q2: '#f59e0b',
  Q3: '#6366f1',
  Q4: '#14b8a6',
};

/** One action can change several lists in a row, and each recalculation reads the week's notes. */
const DATA_CHANGE_DELAY_MS = 150;

const ALLOCATION_CATEGORIES: Array<'deep' | 'sync' | 'call' | 'ooo' | 'admin'> = [
  'deep',
  'sync',
  'call',
  'ooo',
  'admin',
];

function getRuntimeSnapshot(): RetroRuntimeSnapshot {
  if (typeof window !== 'undefined' && typeof window.getRetroRuntimeSnapshot === 'function') {
    return window.getRetroRuntimeSnapshot();
  }
  return {
    getTodoQuadrant: typeof window !== 'undefined' ? window.getTodoQuadrant : undefined,
    isDailyReviewDateReviewed:
      typeof window !== 'undefined' ? window.isDailyReviewDateReviewed : undefined,
    getCoveringOooEvent: typeof window !== 'undefined' ? window.getCoveringOooEvent : undefined,
    formatLocalDateValue: typeof window !== 'undefined' ? window.formatLocalDateValue : undefined,
    parseNoteHTML: typeof window !== 'undefined' ? window.parseNoteHTML : undefined,
    openTodoOverlay: typeof window !== 'undefined' ? window.openTodoOverlay : undefined,
    openNoteOverlay: typeof window !== 'undefined' ? window.openNoteOverlay : undefined,
    selectPlannerEvent: typeof window !== 'undefined' ? window.selectPlannerEvent : undefined,
    _getDayCapacity: typeof window !== 'undefined' ? window._getDayCapacity : undefined,
  };
}

function formatLocalDateFallback(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseTimeMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function categorizeEventFallback(ev: RetroPlannerEvent): 'deep' | 'sync' | 'call' | 'ooo' | 'admin' {
  const type = String(ev?.type || '').toLowerCase();
  if (type === 'work' || type === 'deep') return 'deep';
  if (type === 'sync') return 'sync';
  if (type === 'call') return 'call';
  if (type === 'ooo') return 'ooo';
  return 'admin';
}

function hoursBetweenFallback(start?: string, end?: string): number {
  const s = parseTimeMinutes(start);
  const e = parseTimeMinutes(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / 60;
}

function computeAllocationFallback(events: RetroPlannerEvent[]): RetroTimeAllocation {
  const totals = { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0 };
  for (const ev of events || []) {
    const cat = categorizeEventFallback(ev);
    totals[cat] += hoursBetweenFallback(ev.startTime, ev.endTime);
  }
  const total = totals.deep + totals.sync + totals.call + totals.ooo + totals.admin;
  return { ...totals, total };
}

function computeWeekBoundsFallback(
  baseDate: Date,
  t: (key: string, fallback?: string, params?: Record<string, string | number>) => string,
  formatDate: (d: Date) => string,
): RetroWeekBounds {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const weekMonday = new Date(d.setDate(diff));
  const weekSunday = new Date(weekMonday);
  weekSunday.setDate(weekMonday.getDate() + 6);
  weekSunday.setHours(23, 59, 59, 999);

  const targetThursday = new Date(weekMonday);
  targetThursday.setDate(weekMonday.getDate() + 3);
  const year = targetThursday.getFullYear();

  const target = new Date(weekMonday.valueOf());
  const dayNr = (weekMonday.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);

  const locale = (typeof window !== 'undefined' && window.getAppLocale?.()) || 'en-US';
  const startStr = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(weekMonday);
  const endStr = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(weekSunday);
  const weekStr = `${year}-W${String(weekNumber).padStart(2, '0')}`;
  const rangeLabel = t('retro.rangeLabel', `Week of ${startStr} to ${endStr}`, {
    start: startStr,
    end: endStr,
  });

  return {
    weekMonday,
    weekSunday,
    weekNumber,
    year,
    weekStr,
    startStr,
    endStr,
    rangeLabel,
    sundayDateStr: formatDate(weekSunday),
  };
}

function sanitizeSummaryHtml(html: string): string {
  if (typeof window !== 'undefined') {
    if (typeof window.sanitizeHTML === 'function') {
      return window.sanitizeHTML(html);
    }
    if (window.DOMPurify?.sanitize) {
      return window.DOMPurify.sanitize(html);
    }
  }
  return html;
}

function isSummaryCandidate(n: RetroNoteEntry): boolean {
  if (Array.isArray(n.major_topic_tags) && n.major_topic_tags.includes('Daily Summary')) return true;
  if (typeof window !== 'undefined' && typeof window.isDailySummaryNote === 'function') {
    return window.isDailySummaryNote(n);
  }
  if (
    typeof n.title === 'string' &&
    /^(Résumé quotidien|Daily Summary|Daily Review|Tagesrückblick|Denní přehled|Revisión diaria|Napi áttekintés|Revisione giornaliera|Dagelijkse review|Przegląd dzienny|Revizuire zilnică|Ежедневный обзор|Daglig genomgång|Günlük İnceleme|Щоденний огляд)\b/i.test(
      n.title,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * React Retrospective & Analytics Panel portaled into #retro-panel.
 * Registers `window.__secretaryRetroBridge` so tab switching, week navigation,
 * and note-save refreshes drive React state cleanly without imperative HTML strings.
 */
export function RetroPanel(): React.ReactElement {
  const { selectedDateMs, refreshTick } = useRetroStore();
  const { lang, t } = useI18n();
  const isActive = useActiveTab() === 'retro';
  const [view, setView] = useState<RetroComputedView | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dataTick, setDataTick] = useState<number>(0);

  useEffect(() => {
    window.__secretaryRetroBridge = {
      renderRetroPanel: (options) => {
        requestRetroRefresh(options);
      },
      navigateRetroWeek: (offset: number) => {
        navigateRetroWeekStore(offset);
      },
    };

    const onDailyReviewNoteChanged = () => {
      setDataTick((n) => n + 1);
    };
    window.addEventListener('daily-review-note-changed', onDailyReviewNoteChanged);

    return () => {
      window.removeEventListener('daily-review-note-changed', onDailyReviewNoteChanged);
      delete window.__secretaryRetroBridge;
    };
  }, []);

  // Opening the tab recalculates anyway, so changes only matter while it is showing.
  useEffect(() => {
    if (!isActive) return;
    let timer: number | undefined;
    const onDataChanged = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setDataTick((n) => n + 1), DATA_CHANGE_DELAY_MS);
    };
    const unsubscribers = [subscribeToNotes, subscribeToTodos, subscribeToPlannerEvents].map(
      (subscribe) => subscribe(onDataChanged),
    );

    return () => {
      window.clearTimeout(timer);
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [isActive]);

  useEffect(() => {
    let isCancelled = false;

    const computeRetro = async () => {
      const snap = getRuntimeSnapshot();
      const formatDate = snap.formatLocalDateValue || formatLocalDateFallback;
      const baseDate = new Date(selectedDateMs);

      if (typeof window !== 'undefined') {
        window.selectedRetroDate = baseDate;
      }

      const bounds =
        typeof window !== 'undefined' && typeof window.getRetroWeekBounds === 'function'
          ? window.getRetroWeekBounds(baseDate)
          : computeWeekBoundsFallback(baseDate, t, formatDate);

      const { weekMonday, weekSunday } = bounds;
      const manifestList = getNotes();
      const todosList = getTodos();
      const eventsList = getPlannerEvents();

      setIsLoading(true);

      const notesThisWeek = manifestList.filter(
        (n) =>
          n.date &&
          new Date(`${n.date}T00:00:00`) >= weekMonday &&
          new Date(`${n.date}T00:00:00`) <= weekSunday,
      );

      let highlights: unknown[] = [];
      if (typeof window !== 'undefined' && typeof window.scanWeekHighlights === 'function') {
        try {
          const scanned = await window.scanWeekHighlights(notesThisWeek);
          highlights = scanned?.highlights || [];
        } catch (err) {
          console.warn('scanWeekHighlights failed:', err);
        }
      }
      if (isCancelled) return;

      const completedTodos = todosList.filter((todo) => {
        if (todo.priority !== 'Done' || !todo.modified) return false;
        const modDate = new Date(`${todo.modified}T00:00:00`);
        return modDate >= weekMonday && modDate <= weekSunday;
      });

      const scheduledThisWeek = eventsList.filter((ev) => {
        if (!ev.date) return false;
        return (
          weekSunday >= new Date(`${ev.date}T00:00:00`) &&
          weekMonday <= new Date(`${ev.endDate || ev.date}T23:59:59`)
        );
      });

      const debtTodos: RetroTodoEntry[] = [];
      const seenTodoIds = new Set<string>();
      eventsList
        .filter((ev) => ev.date && new Date(`${ev.date}T00:00:00`) <= weekSunday)
        .forEach((ev) => {
          if (ev.todoId && !seenTodoIds.has(ev.todoId)) {
            seenTodoIds.add(ev.todoId);
            const todo = todosList.find((item) => item.id === ev.todoId);
            if (todo && todo.priority !== 'Done') debtTodos.push(todo);
          }
        });

      todosList.forEach((todo) => {
        if (todo.priority !== 'Done' && !seenTodoIds.has(todo.id)) {
          const createdDate = todo.created ? new Date(`${todo.created}T00:00:00`) : null;
          if (!createdDate || createdDate <= weekSunday) {
            seenTodoIds.add(todo.id);
            debtTodos.push(todo);
          }
        }
      });

      const allocation =
        typeof window !== 'undefined' && typeof window.retroComputeTimeAllocation === 'function'
          ? window.retroComputeTimeAllocation(scheduledThisWeek)
          : computeAllocationFallback(scheduledThisWeek);

      let stashEntriesWeek = 0;
      try {
        if (typeof window !== 'undefined' && window.StashService?.list) {
          const stashItems = await window.StashService.list();
          stashEntriesWeek = stashItems.filter((item) => {
            const created = new Date(item.created);
            return created >= weekMonday && created <= weekSunday;
          }).length;
        }
      } catch (err) {
        console.warn('Weekly stash count error', err);
      }
      if (isCancelled) return;

      const focusRate = allocation.total > 0 ? (allocation.deep / allocation.total) * 100 : 0;
      const interruptionIndex = allocation.deep > 0 ? stashEntriesWeek / allocation.deep : 0;
      if (typeof window !== 'undefined') {
        window._lastRetroTimeStats = { allocation, stashEntriesWeek, focusRate, interruptionIndex };
        window._lastScannedHighlights = highlights;
        window._lastScannedVelocity = completedTodos;
        window._lastScannedDebt = debtTodos;
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStr = formatDate(today);
      const rawDayNames =
        typeof window !== 'undefined' && typeof window.t === 'function'
          ? window.t('week.dayNames')
          : undefined;
      const dayNames = Array.isArray(rawDayNames)
        ? (rawDayNames as string[])
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const workingDays = getSettings().ui?.workingDays || [1, 2, 3, 4, 5];

      const dailySummariesThisWeek = manifestList.filter((n) => {
        if (!n.date) return false;
        const d = new Date(`${n.date}T00:00:00`);
        if (d < weekMonday || d > weekSunday) return false;
        return isSummaryCandidate(n);
      });

      let allReviewed = true;
      let summariesCount = 0;
      const workdays: RetroWorkdayRow[] = [];

      for (let i = 0; i < 7; i++) {
        const colDate = new Date(weekMonday);
        colDate.setDate(weekMonday.getDate() + i);
        const dateStr = formatDate(colDate);
        const isFuture = colDate > today;
        const isReviewed = snap.isDailyReviewDateReviewed ? snap.isDailyReviewDateReviewed(dateStr) : false;
        const jsDay = colDate.getDay();
        const isWorkingDay = workingDays.includes(jsDay);
        const summaryNote = dailySummariesThisWeek.find((n) => n.date === dateStr) || null;

        const coveringOoo = snap.getCoveringOooEvent
          ? snap.getCoveringOooEvent(dateStr) || null
          : eventsList.find(
              (ev) =>
                ev.type === 'ooo' &&
                (ev.allDay || (!ev.startTime && !ev.endTime)) &&
                ev.date &&
                dateStr >= ev.date &&
                dateStr <= (ev.endDate || ev.date),
            ) || null;
        const isOooDay = Boolean(coveringOoo);

        if (!isReviewed && !isFuture && isWorkingDay && !isOooDay) {
          allReviewed = false;
        }

        if (!isWorkingDay && !summaryNote && !eventsList.some((ev) => ev.date === dateStr)) {
          continue;
        }

        const dayName = dayNames[jsDay === 0 ? 6 : jsDay - 1] || '';
        const dayEvents = eventsList.filter(
          (ev) => ev.date && dateStr >= ev.date && dateStr <= (ev.endDate || ev.date),
        );
        const dayTotals = { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0 };
        dayEvents.forEach((ev) => {
          const cat =
            typeof window !== 'undefined' && typeof window.retroCategorizeEvent === 'function'
              ? window.retroCategorizeEvent(ev)
              : categorizeEventFallback(ev);
          const hrs =
            typeof window !== 'undefined' && typeof window.retroHoursBetween === 'function'
              ? window.retroHoursBetween(ev.startTime, ev.endTime)
              : hoursBetweenFallback(ev.startTime, ev.endTime);
          dayTotals[cat] += hrs;
        });

        const plannedTotal =
          dayTotals.deep + dayTotals.sync + dayTotals.call + dayTotals.ooo + dayTotals.admin;
        const capacity = snap._getDayCapacity ? snap._getDayCapacity(dateStr) : { availableMins: 570 };
        const dayDenominator = Math.max((capacity?.availableMins || 570) / 60, plannedTotal, 1);

        const daySegments: RetroDaySegment[] = ALLOCATION_CATEGORIES.filter((cat) => dayTotals[cat] > 0).map(
          (cat) => ({
            cat,
            widthPct: (dayTotals[cat] / dayDenominator) * 100,
            hours: dayTotals[cat],
          }),
        );

        const completedCount = !isFuture
          ? todosList.filter((item) => item.priority === 'Done' && item.modified === dateStr).length
          : 0;

        let noteFullHtml = '';
        if (summaryNote) {
          summariesCount++;
          try {
            const raw =
              window.StorageAPI?.getNoteFromCache?.(summaryNote.path) ||
              (window.StorageAPI?.readNoteContent
                ? await window.StorageAPI.readNoteContent(summaryNote.path)
                : '');
            if (isCancelled) return;
            if (raw) {
              if (snap.parseNoteHTML) {
                const parsed = snap.parseNoteHTML(raw);
                noteFullHtml = parsed.mainHTML || parsed.html || raw;
              } else {
                noteFullHtml = raw;
              }
            }
          } catch (err) {
            console.warn('Failed to read note HTML for daily summary', err);
          }
          if (!noteFullHtml) {
            noteFullHtml =
              summaryNote.preview ||
              summaryNote.summary ||
              `<p><em>${t('retro.noSummaries', 'No daily summary.')}</em></p>`;
          }
          noteFullHtml = sanitizeSummaryHtml(noteFullHtml);
        }

        workdays.push({
          dateStr,
          dayName,
          dayNumber: colDate.getDate(),
          isToday: dateStr === todayStr,
          isFuture,
          isReviewed,
          isOooDay,
          coveringOoo,
          summaryNote,
          noteFullHtml,
          daySegments,
          plannedTotal,
          completedCount,
        });
      }

      if (isCancelled) return;
      setView({
        bounds,
        allocation,
        focusRate,
        allReviewed,
        summariesCount,
        workdays,
        completedTodos,
        debtTodos,
      });
      setIsLoading(false);
    };

    void computeRetro();
    return () => {
      isCancelled = true;
    };
  }, [selectedDateMs, refreshTick, dataTick, lang, t]);

  const snap = getRuntimeSnapshot();
  const bounds = view?.bounds;
  const allocation = view?.allocation || { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0, total: 0 };
  const completedTodos = view?.completedTodos || [];
  const debtTodos = view?.debtTodos || [];

  const getCategoryLabel = (cat: 'deep' | 'sync' | 'call' | 'ooo' | 'admin'): string => {
    switch (cat) {
      case 'deep':
        return t('retro.deepLabel', 'Deep Work');
      case 'sync':
        return t('retro.syncLabel', 'Sync');
      case 'call':
        return t('retro.callLabel', 'Call/Meeting');
      case 'ooo':
        return t('retro.oooLabel', 'OOO');
      case 'admin':
        return t('retro.adminLabel', 'Admin');
    }
  };

  const getCategoryDesc = (cat: 'deep' | 'sync' | 'call' | 'ooo' | 'admin'): string => {
    switch (cat) {
      case 'deep':
        return t('retro.deepDesc', 'Focus time on complex task execution');
      case 'sync':
        return t('retro.syncDesc', 'Collaboration and alignment discussions');
      case 'call':
        return t('retro.callDesc', 'Scheduled calls and video meetings');
      case 'ooo':
        return t('retro.oooDesc', 'Out-of-office, leaves, holidays, or personal time off');
      case 'admin':
        return t('retro.adminDesc', 'Operational chores, status updates, or email checks');
    }
  };

  const formatTaskCount = (count: number): string => {
    if (typeof window !== 'undefined' && typeof window.word === 'function') {
      return `${count} ${window.word('task', count)}`;
    }
    const rawNouns =
      typeof window !== 'undefined' && typeof window.t === 'function' ? window.t('nouns.task') : undefined;
    if (Array.isArray(rawNouns) && rawNouns.length >= 2) {
      return `${count} ${count === 1 ? rawNouns[0] : rawNouns[1]}`;
    }
    return `${count} ${count === 1 ? 'task' : 'tasks'}`;
  };

  const handleFreeze = () => {
    if (!bounds || typeof window === 'undefined' || typeof window.freezeRetroAction !== 'function') return;
    void window.freezeRetroAction(
      String(bounds.year),
      String(bounds.weekNumber),
      bounds.startStr,
      bounds.endStr,
      bounds.sundayDateStr,
    );
  };

  const initRetroHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.reactRetroHostInit) return;
    el.dataset.reactRetroHostInit = '1';
    el.style.display = 'none';
    el.style.padding = '1rem';
    el.style.flex = '1';
    el.style.overflowY = 'auto';
  }, []);

  return (
    <div id="retro-panel" className="retro-panel" ref={initRetroHost}>
      <div data-react-retro="true">
        <div className="retro-header">
          <div className="retro-title-row">
            <h2 className="retro-title">{t('topbar.retro', 'Retrospective')}</h2>
            <div className="retro-week-title">
              {bounds ? `${bounds.rangeLabel} (${bounds.weekStr})` : t('retro.scanProgress', 'Scanning notes...')}
            </div>
          </div>
          <div className="retro-nav-group">
            <button
              type="button"
              className="retro-nav-btn"
              onClick={() => navigateRetroWeekStore(-7)}
              title={t('retro.prevWeekTooltip', 'Navigate retrospective to the previous week')}
            >
              {t('retro.prevWeek', '‹ Previous')}
            </button>
            <button
              type="button"
              className="retro-nav-btn"
              onClick={() => navigateRetroWeekStore(0)}
              title={t('retro.todayTooltip', 'Reset retrospective navigation to the current week')}
            >
              {t('retro.today', 'Today')}
            </button>
            <button
              type="button"
              className="retro-nav-btn"
              onClick={() => navigateRetroWeekStore(7)}
              title={t('retro.nextWeekTooltip', 'Navigate retrospective to the next week')}
            >
              {t('retro.nextWeek', 'Next ›')}
            </button>
            <button
              type="button"
              className="retro-nav-btn primary"
              onClick={handleFreeze}
              disabled={!bounds}
              title={t('retro.freezeTooltip', "Generate and save a permanent Markdown note of this week's retro data")}
            >
              {t('retro.freeze', 'Freeze Retrospective')}
            </button>
          </div>
        </div>

        <div className="retro-summaries-section" id="retro-summaries-section">
          <div className="retro-summaries-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span style={{ fontSize: '1.2rem' }} aria-hidden="true">📝</span>
              <h3 className="retro-col-title">{t('retro.columnSummaries', 'Daily Summaries')}</h3>
              <span className="retro-col-badge" id="badge-summaries">
                {view?.summariesCount ?? 0}
              </span>
            </div>
            <div
              id="retro-checklist-trophy"
              style={{
                display: view?.allReviewed ? 'block' : 'none',
                fontSize: '1.2rem',
                cursor: 'help',
              }}
              title={t(
                'retro.weekFullyReviewedTooltip',
                'Week fully reviewed!',
                {
                  completed: completedTodos.length,
                  deep: allocation.deep.toFixed(1),
                  rate: (view?.focusRate ?? 0).toFixed(1),
                },
              )}
            >
              🏆
            </div>
          </div>

          <div className="retro-allocation-bar-container">
            <div
              className="retro-stack-bar thin"
              id="retro-stack-bar"
              title={t(
                'retro.timeAllocationTooltip',
                'Distribution of time spent across different activity categories this week.',
              )}
            >
              {allocation.total > 0 ? (
                ALLOCATION_CATEGORIES.filter((cat) => allocation[cat] > 0).map((cat) => (
                  <div
                    key={cat}
                    className={`retro-stack-seg ${cat}`}
                    style={{ width: `${((allocation[cat] / allocation.total) * 100).toFixed(2)}%` }}
                    title={`${getCategoryLabel(cat)}: ${allocation[cat].toFixed(1)}h`}
                  />
                ))
              ) : (
                <>
                  <div className="retro-stack-seg deep" style={{ width: '25%' }} title={getCategoryDesc('deep')} />
                  <div className="retro-stack-seg sync" style={{ width: '25%' }} title={getCategoryDesc('sync')} />
                  <div className="retro-stack-seg call" style={{ width: '25%' }} title={getCategoryDesc('call')} />
                  <div className="retro-stack-seg admin" style={{ width: '25%' }} title={getCategoryDesc('admin')} />
                </>
              )}
            </div>
            <div className="retro-stack-legend thin-legend" id="retro-stack-legend">
              {allocation.total > 0 &&
                ALLOCATION_CATEGORIES.filter((cat) => allocation[cat] > 0).map((cat) => (
                  <span key={cat} className="retro-legend-item" title={getCategoryDesc(cat)}>
                    <span className={`retro-legend-dot ${cat}`} />
                    {`${getCategoryLabel(cat)}: ${allocation[cat].toFixed(1)}h`}
                  </span>
                ))}
            </div>
          </div>

          <div className="retro-workdays-list" id="retro-workdays-list">
            {isLoading && !view ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }} className="retro-loading">
                {t('retro.scanProgress', 'Scanning notes...')}
              </div>
            ) : !view || view.workdays.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '2rem',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                }}
              >
                {t('retro.noSummaries', 'No daily summary.')}
              </div>
            ) : (
              view.workdays.map((row) => {
                const cellCls = `planner-header-cell retro-day-cell${
                  row.isFuture ? ' future-day' : row.isOooDay ? ' ooo-day' : ' reviewable'
                }${row.isToday ? ' today' : ''}${row.isReviewed ? ' reviewed' : ''}${
                  row.isOooDay ? ' is-ooo' : ''
                }`;

                const dayTooltip = row.isOooDay
                  ? t('retro.oooAutoReviewedTooltip', 'Out of Office: automatically reviewed, no review needed')
                  : row.isFuture
                    ? t('retro.futureDayTooltip', 'Future day - cannot be reviewed yet')
                    : row.isReviewed
                      ? t('retro.reopenReviewTooltip', "Click to reopen this day's review")
                      : t('retro.reviewDayTooltip', 'Click to review this day');

                const handleDayClick = (e: React.MouseEvent) => {
                  if (!row.isFuture && !row.isOooDay) {
                    window.startDailyReview?.(row.dateStr);
                  } else if (row.isOooDay && row.coveringOoo?.id) {
                    e.stopPropagation();
                    snap.selectPlannerEvent?.(row.coveringOoo.id);
                  }
                };

                return (
                  <div
                    key={row.dateStr}
                    className={`retro-day-summary-row${row.isOooDay && !row.summaryNote ? ' is-ooo' : ''}`}
                  >
                    <div className="retro-day-summary-col-left">
                      <div className={cellCls} onClick={handleDayClick} title={dayTooltip}>
                        {(row.isReviewed || !row.isFuture) && (
                          <span className="planner-header-reviewed" title={dayTooltip}>
                            ✓
                          </span>
                        )}
                        <span className="planner-header-day">{row.dayName}</span>
                        <span className="planner-header-date">{row.dayNumber}</span>
                        <div className="retro-day-stacked-bar">
                          {row.daySegments.length > 0 ? (
                            row.daySegments.map((seg) => (
                              <div
                                key={seg.cat}
                                className={`retro-day-bar-seg ${seg.cat}`}
                                style={{ width: `${seg.widthPct.toFixed(2)}%` }}
                                title={`${getCategoryLabel(seg.cat)}: ${seg.hours.toFixed(1)}h`}
                              />
                            ))
                          ) : (
                            <div className="retro-day-bar-seg unplanned" style={{ width: '100%' }} />
                          )}
                        </div>
                        <div className="retro-day-stats-label">
                          {row.isFuture
                            ? `${t('retro.plannedLabel', 'Planned')}: ${row.plannedTotal.toFixed(1)}h`
                            : row.coveringOoo
                              ? `🏖️ ${row.coveringOoo.title || t('retro.oooLabel', 'OOO')}`
                              : formatTaskCount(row.completedCount)}
                        </div>
                      </div>
                    </div>

                    <div className="retro-day-summary-col-right">
                      {row.summaryNote ? (
                        <div
                          className="retro-day-summary-card has-note"
                          data-note-path={row.summaryNote.path}
                          data-note-id={row.summaryNote.id || ''}
                          data-date={row.dateStr}
                        >
                          <div className="retro-day-summary-top">
                            <div
                              className="retro-day-summary-title-row"
                              onClick={() => snap.openNoteOverlay?.(row.summaryNote!.path)}
                              title={t('editor.openNoteTooltip', 'Open this note in reading view')}
                            >
                              <span className="retro-day-summary-icon" aria-hidden="true">📄</span>
                              <strong className="retro-day-summary-title">
                                {row.summaryNote.title || row.dayName}
                              </strong>
                              <span className="retro-day-summary-date">{row.summaryNote.date}</span>
                            </div>
                            <button
                              type="button"
                              className="retro-open-note-btn"
                              onClick={() => snap.openNoteOverlay?.(row.summaryNote!.path)}
                              title={t('editor.openNoteTooltip', 'Open this note in reading view')}
                            >
                              {`${t('common.open', 'Open')} ↗`}
                            </button>
                          </div>
                          <div
                            className="retro-summary-full-html note-content prose"
                            data-note-path={row.summaryNote.path}
                            data-note-id={row.summaryNote.id || ''}
                            data-date={row.dateStr}
                            dangerouslySetInnerHTML={{ __html: row.noteFullHtml }}
                          />
                        </div>
                      ) : row.isOooDay && row.coveringOoo ? (
                        <div
                          className="retro-day-summary-card is-ooo"
                          title={t(
                            'retro.oooAutoReviewedTooltip',
                            'Out of Office: automatically reviewed, no review needed',
                          )}
                        >
                          <div className="retro-ooo-summary-content">
                            <div className="retro-ooo-badge-row">
                              <span className="retro-ooo-icon" aria-hidden="true">🏖️</span>
                              <strong className="retro-ooo-title">
                                {row.coveringOoo.title || t('planner.ooo', 'Out of Office (OOO)')}
                              </strong>
                              <span className="retro-ooo-chip">
                                {t('retro.oooAutoReviewedBadge', 'Auto-reviewed')}
                              </span>
                            </div>
                            <div className="retro-ooo-desc">
                              {t(
                                'retro.oooNoReviewNeeded',
                                'No daily review or agent synthesis needed for absence days.',
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="retro-day-summary-card no-note">
                          <div className="retro-day-summary-empty-inner">
                            <div
                              style={{
                                fontSize: '0.88rem',
                                color: 'var(--text-muted)',
                                fontStyle: 'italic',
                              }}
                            >
                              {t('retro.noSummaries', 'No daily summary.')}
                            </div>
                            {!row.isFuture && (
                              <button
                                type="button"
                                className="retro-start-day-review-btn"
                                onClick={() => window.startDailyReview?.(row.dateStr)}
                                title={t('retro.startReviewTooltip', 'Open daily review wizard for this day')}
                              >
                                {t('retro.startDayReview', 'Start Daily Review')}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="retro-bottom-grid">
          <div className="retro-col" id="retro-col-debt">
            <div className="retro-col-header">
              <h3 className="retro-col-title">{`⚠️ ${t('retro.columnDebt', 'Debt')}`}</h3>
              <span className="retro-col-badge" id="badge-debt">
                {debtTodos.length}
              </span>
            </div>
            {debtTodos.length > 0 ? (
              <div
                className="retro-list"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                  gap: '0.8rem',
                }}
              >
                {debtTodos.map((todo) => {
                  const q = snap.getTodoQuadrant ? snap.getTodoQuadrant(todo) : todo.quadrant || 'Q2';
                  const qBg = QUADRANT_COLORS[q] || '#f59e0b';
                  return (
                    <div
                      key={todo.id}
                      className="retro-item-card"
                      onClick={() => snap.openTodoOverlay?.(todo.id)}
                      title={t('common.clickToOpenTodo', 'Click to open todo')}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ color: 'var(--text)' }}>
                          {todo.isHighPriority ? '★ ' : ''}
                          {todo.title}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            background: `color-mix(in srgb, ${qBg} 15%, var(--card-bg))`,
                            color: qBg,
                            border: `1px solid color-mix(in srgb, ${qBg} 40%, transparent)`,
                            fontWeight: 700,
                          }}
                        >
                          {`${q} (${todo.priority})`}
                        </span>
                      </div>
                      <div className="retro-item-meta">
                        {`${t('retro.owner', 'Owner')}: ${todo.owner || t('retro.notAssigned', 'Not assigned')}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', textAlign: 'center', padding: '2rem' }}>
                {isLoading && !view
                  ? t('retro.loadDebtProgress', 'Loading debt...')
                  : t('retro.noDebt', 'No active debt.')}
              </div>
            )}
          </div>

          <div className="retro-col" id="retro-col-velocity">
            <div className="retro-col-header">
              <h3 className="retro-col-title">{`⚡ ${t('retro.columnVelocity', 'Velocity')}`}</h3>
              <span className="retro-col-badge" id="badge-velocity">
                {completedTodos.length}
              </span>
            </div>
            {completedTodos.length > 0 ? (
              <div
                className="retro-list"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.8rem',
                  overflowY: 'auto',
                  maxHeight: '800px',
                  paddingRight: '4px',
                }}
              >
                {completedTodos.map((todo) => {
                  const q = snap.getTodoQuadrant ? snap.getTodoQuadrant(todo) : todo.quadrant || 'Q2';
                  const qBg = QUADRANT_COLORS[q] || '#f59e0b';
                  return (
                    <div
                      key={todo.id}
                      className="retro-item-card"
                      onClick={() => snap.openTodoOverlay?.(todo.id)}
                      title={t('common.clickToOpenTodo', 'Click to open todo')}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ color: 'var(--text)' }}>
                          {todo.isHighPriority ? '★ ' : ''}
                          {todo.title}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            background: `color-mix(in srgb, ${qBg} 15%, var(--card-bg))`,
                            color: qBg,
                            border: `1px solid color-mix(in srgb, ${qBg} 40%, transparent)`,
                            fontWeight: 700,
                          }}
                        >
                          {`${q} (${todo.priority})`}
                        </span>
                      </div>
                      <div className="retro-item-meta">
                        {`${t('retro.completedOn', 'Completed on')} ${todo.modified || ''}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', textAlign: 'center', padding: '2rem' }}>
                {isLoading && !view
                  ? t('retro.loadCompletedProgress', 'Loading completed tasks...')
                  : t('retro.noVelocity', 'No tasks completed this week.')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
