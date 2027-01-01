import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getContainerRefRegistrar } from '../../store/noteEditorHostStore';
import { useI18n } from '../../bridge/useI18n';
import type {
  PlannerSeriesModalPayload,
  PlannerSeriesSaveValues,
} from '../../types/secretary';
import {
  calcDurationMinutes as calcDurationMins,
  minutesToTime,
  parseTimeToMinutes as timeToMinutes,
} from '../../services/dateTime';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  DocIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  TrashIcon,
  UsersIcon,
} from '../ui/Icons';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import { DialogWindowButton } from '../ui/DialogHost';

const STANDARD_DURATIONS = [15, 30, 45, 60, 90, 120, 180] as const;

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function canonList(arr: string[] | undefined): string[] {
  return (arr || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean).sort();
}

function listsEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function TagSmallIcon({ size = 15 }: { size?: number }): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
  );
}

function GlobeIcon(): React.ReactElement {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function SaveDiskIcon(): React.ReactElement {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}

interface PlannerSeriesModalProps {
  payload: PlannerSeriesModalPayload & { requestId: number };
  onClose: () => void;
}

const SCOPE_DIMENSIONS = [
  { key: 'title', labelKey: 'planner.titleAndType', fallback: 'Title & Type' },
  { key: 'schedule', labelKey: 'planner.seriesScheduleSettings', fallback: 'Schedule' },
  { key: 'tags', labelKey: 'planner.tags', fallback: 'Tags' },
  { key: 'collab', labelKey: 'planner.collaborators', fallback: 'Participants' },
  { key: 'template', labelKey: 'planner.meetingNoteLayout', fallback: 'Layout' },
] as const;

const CLOSE_BUTTON_STYLE: React.CSSProperties = {
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '4px',
};

/**
 * Full-featured Recurring Series editor modal hosted via `PlannerDialogsHost`.
 * Preserves `#ps-*` element IDs and unmanaged inputs/selects so imperative planner
 * series helpers read and sync DOM state seamlessly.
 */
export function PlannerSeriesModal({
  payload,
  onClose,
}: PlannerSeriesModalProps): React.ReactElement {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const upcomingDividerRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState(payload.baseTitle);
  const [type, setType] = useState(payload.baseType);
  const [startTime, setStartTime] = useState(payload.baseStartTime);
  const [duration, setDuration] = useState(
    payload.isCustomDur ? 'custom' : String(payload.baseDuration),
  );
  const [endTime, setEndTime] = useState(payload.baseEndTime);
  const [interval, setIntervalVal] = useState(payload.baseInterval);
  const [unit, setUnit] = useState(payload.baseUnit);
  const [workdaysOnly, setWorkdaysOnly] = useState(payload.workdaysOnly);
  const [weekdays, setWeekdays] = useState<number[]>(() =>
    payload.weekdays.filter((w) => w.selected).map((w) => w.day),
  );
  const [monthlyType, setMonthlyType] = useState(payload.monthlyType || 'day_of_month');
  const [monthlyDay, setMonthlyDay] = useState(payload.monthlyDay);
  const [monthlyWorkdayNth, setMonthlyWorkdayNth] = useState(
    parseInt(payload.monthlyNth || '1', 10) || 1,
  );
  const [monthlyWeekdayNth, setMonthlyWeekdayNth] = useState(
    parseInt(payload.monthlyNth || '1', 10) || 1,
  );
  const [monthlyWeekday, setMonthlyWeekday] = useState(payload.monthlyWeekday);
  const [noEndDate, setNoEndDate] = useState(!payload.baseUntil);
  const [untilDate, setUntilDate] = useState(payload.baseUntil);
  const [noteTemplateId, setNoteTemplateId] = useState(payload.baseTemplateId);
  const [groupTags, setGroupTags] = useState<string[]>(payload.baseGroupTags || []);
  const [majorTags, setMajorTags] = useState<string[]>(payload.baseMajorTags || []);
  const [topicTags, setTopicTags] = useState<string[]>(payload.baseTopicTags || []);
  const [collabIds, setCollabIds] = useState<string[]>(payload.baseCollabIds || []);
  const [globalScope, setGlobalScope] = useState('coming');
  const [scopes, setScopes] = useState<Record<(typeof SCOPE_DIMENSIONS)[number]['key'], string>>({
    title: 'all_history',
    schedule: 'all_history',
    tags: 'all_history',
    collab: 'all_history',
    template: 'all_history',
  });
  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<string>>(
    () => new Set(payload.sessions.map((s) => s.id)),
  );
  const prevDirtyRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    setTitle(payload.baseTitle);
    setType(payload.baseType);
    setStartTime(payload.baseStartTime);
    setDuration(payload.isCustomDur ? 'custom' : String(payload.baseDuration));
    setEndTime(payload.baseEndTime);
    setIntervalVal(payload.baseInterval);
    setUnit(payload.baseUnit);
    setWorkdaysOnly(payload.workdaysOnly);
    setWeekdays(payload.weekdays.filter((w) => w.selected).map((w) => w.day));
    setMonthlyType(payload.monthlyType || 'day_of_month');
    setMonthlyDay(payload.monthlyDay);
    setMonthlyWorkdayNth(parseInt(payload.monthlyNth || '1', 10) || 1);
    setMonthlyWeekdayNth(parseInt(payload.monthlyNth || '1', 10) || 1);
    setMonthlyWeekday(payload.monthlyWeekday);
    setNoEndDate(!payload.baseUntil);
    setUntilDate(payload.baseUntil);
    setNoteTemplateId(payload.baseTemplateId);
    setGroupTags(payload.baseGroupTags || []);
    setMajorTags(payload.baseMajorTags || []);
    setTopicTags(payload.baseTopicTags || []);
    setCollabIds(payload.baseCollabIds || []);
    setGlobalScope('coming');
    setScopes({
      title: 'all_history',
      schedule: 'all_history',
      tags: 'all_history',
      collab: 'all_history',
      template: 'all_history',
    });
    setSelectedSessionIds(new Set(payload.sessions.map((s) => s.id)));
    prevDirtyRef.current = {};
  }, [payload]);

  const dirtyMap = useMemo(() => {
    const isTitleDirty =
      title.trim() !== (payload.baseTitle || '').trim() ||
      type !== (payload.baseType || 'work');
    const isScheduleDirty =
      startTime !== (payload.baseStartTime || '09:00') ||
      endTime !== (payload.baseEndTime || '10:00');
    const isTagsDirty =
      !listsEqual(canonList(payload.baseGroupTags), canonList(groupTags)) ||
      !listsEqual(canonList(payload.baseMajorTags), canonList(majorTags)) ||
      !listsEqual(canonList(payload.baseTopicTags), canonList(topicTags));
    const isCollabDirty = !listsEqual(
      canonList(payload.baseCollabIds),
      canonList(collabIds),
    );
    const isTemplateDirty = noteTemplateId !== (payload.baseTemplateId || 'standard');
    return {
      title: isTitleDirty,
      schedule: isScheduleDirty,
      tags: isTagsDirty,
      collab: isCollabDirty,
      template: isTemplateDirty,
    };
  }, [title, type, startTime, endTime, groupTags, majorTags, topicTags, collabIds, noteTemplateId, payload]);

  useEffect(() => {
    const nextUpdates: Partial<Record<(typeof SCOPE_DIMENSIONS)[number]['key'], string>> = {};
    for (const dim of SCOPE_DIMENSIONS) {
      const wasDirty = Boolean(prevDirtyRef.current[dim.key]);
      const isDirty = Boolean(dirtyMap[dim.key]);
      if (!wasDirty && isDirty) {
        nextUpdates[dim.key] = globalScope;
      }
      prevDirtyRef.current[dim.key] = isDirty;
    }
    if (Object.keys(nextUpdates).length > 0) {
      setScopes((prev) => ({ ...prev, ...nextUpdates }));
    }
  }, [dirtyMap, globalScope]);

  const ruleSummaryText = useMemo(() => {
    if (typeof payload.onComputeRuleSummary === 'function') {
      return payload.onComputeRuleSummary({
        interval: Number(interval) || 1,
        unit,
        workdaysOnly,
        weekdays,
        monthlyType,
        monthlyDay: Number(monthlyDay) || 1,
        monthlyNth: monthlyType === 'nth_workday' ? monthlyWorkdayNth : monthlyWeekdayNth,
        monthlyWeekday,
      });
    }
    return payload.ruleSummaryText;
  }, [
    payload,
    interval,
    unit,
    workdaysOnly,
    weekdays,
    monthlyType,
    monthlyDay,
    monthlyWorkdayNth,
    monthlyWeekdayNth,
    monthlyWeekday,
  ]);

  const requestClose = (): void => {
    if (window.closePlannerSeriesModal) {
      window.closePlannerSeriesModal();
    } else {
      onClose();
    }
  };

  useEffect(() => {
    const el = overlayRef.current;
    const unmountWidgets = payload.onMountTagWidgets?.({
      onGroupTagsChange: (tags) => setGroupTags([...tags]),
      onMajorTagsChange: (tags) => setMajorTags([...tags]),
      onTopicTagsChange: (tags) => setTopicTags([...tags]),
      onCollaboratorIdsChange: (ids) => setCollabIds([...ids]),
    });
    const unmountCleanup = el ? payload.onMount?.(el) : undefined;
    const scrollTimer = setTimeout(() => {
      if (
        upcomingDividerRef.current &&
        typeof upcomingDividerRef.current.scrollIntoView === 'function'
      ) {
        upcomingDividerRef.current.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }, 60);
    return () => {
      clearTimeout(scrollTimer);
      if (typeof unmountWidgets === 'function') {
        unmountWidgets();
      }
      if (typeof unmountCleanup === 'function') {
        unmountCleanup();
      }
    };
  }, [payload]);
  useEscapeToClose(requestClose);

  const handleStartTimeInput = (nextStart: string) => {
    setStartTime(nextStart);
    if (duration !== 'custom') {
      const s = timeToMinutes(nextStart);
      if (!Number.isNaN(s)) {
        setEndTime(minutesToTime(s + (parseInt(duration, 10) || 30), 1439));
      }
    } else {
      const dur = calcDurationMins(nextStart, endTime);
      const isStd = STANDARD_DURATIONS.includes(dur as (typeof STANDARD_DURATIONS)[number]);
      setDuration(isStd ? String(dur) : 'custom');
    }
  };

  const handleDurationChange = (nextDur: string) => {
    setDuration(nextDur);
    if (nextDur !== 'custom') {
      const s = timeToMinutes(startTime);
      if (!Number.isNaN(s)) {
        setEndTime(minutesToTime(s + (parseInt(nextDur, 10) || 30), 1439));
      }
    }
  };

  const handleEndTimeInput = (nextEnd: string) => {
    setEndTime(nextEnd);
    const dur = calcDurationMins(startTime, nextEnd);
    const isStd = STANDARD_DURATIONS.includes(dur as (typeof STANDARD_DURATIONS)[number]);
    setDuration(isStd ? String(dur) : 'custom');
  };

  const handleNoEndDateChange = (checked: boolean) => {
    setNoEndDate(checked);
    if (checked) {
      setUntilDate('');
    } else if (!untilDate) {
      const d = new Date();
      d.setMonth(d.getMonth() + 6);
      setUntilDate(formatLocalDate(d));
    }
    window._togglePlannerSeriesNoEndDate?.(checked);
  };

  const handleEndDatePreset = (preset: '3m' | '6m' | '1y' | 'now') => {
    setNoEndDate(false);
    const d = new Date();
    if (preset === '3m') d.setMonth(d.getMonth() + 3);
    else if (preset === '6m') d.setMonth(d.getMonth() + 6);
    else if (preset === '1y') d.setFullYear(d.getFullYear() + 1);
    setUntilDate(formatLocalDate(d));
    window._setPlannerSeriesEndDatePreset?.(preset);
  };

  const handleToggleWeekday = (day: number, btnEl: HTMLElement | null) => {
    setWeekdays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day];
      next.sort((a, b) => a - b);
      return next;
    });
    window._togglePlannerWeekdayPill?.(btnEl);
  };

  const handleSave = () => {
    if (typeof payload.onSave === 'function') {
      const saveValues: PlannerSeriesSaveValues = {
        title: title.trim(),
        type,
        startTime,
        endTime,
        noEndDate,
        untilDate: noEndDate ? null : untilDate || null,
        noteTemplateId,
        interval: Number(interval) || 1,
        unit,
        workdaysOnly: unit === 'day' && workdaysOnly,
        weekdays: unit === 'week' ? [...weekdays].sort((a, b) => a - b) : [],
        monthlyType,
        monthlyDay: Number(monthlyDay) || 1,
        monthlyWorkdayNth: Number(monthlyWorkdayNth) || 1,
        monthlyWeekdayNth: Number(monthlyWeekdayNth) || 1,
        monthlyWeekday: Number(monthlyWeekday) || 0,
        globalScope,
        scopeTitle: scopes.title,
        scopeSchedule: scopes.schedule,
        scopeTags: scopes.tags,
        scopeCollab: scopes.collab,
        scopeTemplate: scopes.template,
        selectedEventIds: Array.from(selectedSessionIds),
        groupTags: [...groupTags],
        majorTags: [...majorTags],
        topicTags: [...topicTags],
        collaboratorIds: [...collabIds],
      };
      void payload.onSave(saveValues);
      return;
    }
    void window.savePlannerSeriesFromModal?.(payload.recurrenceId);
  };

  return (
    <div
      ref={overlayRef}
      id="planner-series-modal"
      className="planner-series-modal-overlay active"
      data-react-planner-series-modal="true"
    >
      <div
        className="planner-series-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ps-modal-title"
      >
        <div className="planner-series-modal-header">
          <div className="planner-series-modal-header-left">
            <h2 className="planner-series-modal-title" id="ps-modal-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <RefreshIcon size={18} />
                <span>{t('planner.editSeriesTitle', 'Edit Recurring Series')}</span>
              </span>
            </h2>
            <span className="planner-series-rule-badge" id="ps-rule-badge">
              {ruleSummaryText}
            </span>
          </div>
          <DialogWindowButton />
          <button
            type="button"
            className="btn-icon"
            onClick={requestClose}
            title={t('common.closeTooltip', 'Close dialog')}
            aria-label={t('common.closeTooltip', 'Close dialog')}
            style={CLOSE_BUTTON_STYLE}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="planner-series-modal-body">
          <div className="planner-series-settings-pane">
            <div
              style={{
                fontWeight: 700,
                fontSize: 'var(--font-size-body)',
                color: 'var(--accent-text)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <SettingsIcon size={15} />
              <span>{t('planner.seriesPropertiesSettings', 'Series Details')}</span>
            </div>

            <div className="field-row">
              <label htmlFor="ps-title" className="field-label">
                {t('planner.title', 'Title')}
              </label>
              <input
                type="text"
                id="ps-title"
                name="ps-title"
                className="field-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('planner.eventTitlePlaceholder', 'Series title…')}
                title={t('planner.titleTooltip', 'Enter title for this scheduled block')}
              />
            </div>

            <div className="field-row">
              <label htmlFor="ps-type" className="field-label">
                {t('planner.type', 'Type')}
              </label>
              <select
                id="ps-type"
                name="ps-type"
                className="field-input"
                value={type}
                onChange={(e) => setType(e.target.value)}
                title={t('planner.typeTooltip', 'Select the event type for this series')}
              >
                <option value="call">{t('planner.call', 'Call')}</option>
                <option value="sync">{t('planner.sync', 'Sync')}</option>
                <option value="work">{t('planner.work', 'Work')}</option>
                <option value="custom">{t('planner.custom', 'Custom')}</option>
                <option value="ooo">{t('planner.ooo', 'Out of Office')}</option>
              </select>
            </div>

            <div
              style={{
                fontWeight: 700,
                fontSize: 'var(--font-size-ui)',
                color: 'var(--text)',
                marginTop: '0.4rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ClockIcon size={15} />
              <span>{t('planner.seriesScheduleSettings', 'Schedule & Timing')}</span>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', width: '100%' }}>
              <div style={{ flex: 1, minWidth: '100px' }}>
                <label
                  htmlFor="ps-start-time"
                  className="field-label"
                  style={{ fontSize: 'var(--font-size-small)' }}
                >
                  {t('planner.startTime', 'Start')}
                </label>
                <input
                  type="time"
                  id="ps-start-time"
                  name="ps-start-time"
                  className="field-input"
                  value={startTime}
                  title={t('planner.startTimeTooltip', 'Set the start time for this block')}
                  onChange={(e) => handleStartTimeInput(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ flex: 1, minWidth: '100px' }}>
                <label
                  htmlFor="ps-duration"
                  className="field-label"
                  style={{ fontSize: 'var(--font-size-small)' }}
                >
                  {t('planner.durationLabel', 'Duration')}
                </label>
                <select
                  id="ps-duration"
                  name="ps-duration"
                  className="field-input"
                  value={duration}
                  title={t('planner.durationTooltip', 'Select duration for this block')}
                  onChange={(e) => handleDurationChange(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="15">{t('planner.duration15m', '15 min')}</option>
                  <option value="30">{t('planner.duration30m', '30 min')}</option>
                  <option value="45">{t('planner.duration45m', '45 min')}</option>
                  <option value="60">{t('planner.duration1h', '1 h')}</option>
                  <option value="90">{t('planner.duration1h30m', '1 h 30')}</option>
                  <option value="120">{t('planner.duration2h', '2 h')}</option>
                  <option value="180">{t('planner.duration3h', '3 h')}</option>
                  <option value="custom">{t('planner.customEndTime', 'Custom end time')}</option>
                </select>
              </div>

              <div
                id="ps-end-time-field"
                style={{
                  flex: 1,
                  minWidth: '100px',
                  display: duration === 'custom' ? 'block' : 'none',
                }}
              >
                <label
                  htmlFor="ps-end-time"
                  className="field-label"
                  style={{ fontSize: 'var(--font-size-small)' }}
                >
                  {t('planner.endTime', 'End')}
                </label>
                <input
                  type="time"
                  id="ps-end-time"
                  name="ps-end-time"
                  className="field-input"
                  value={endTime}
                  title={t('planner.endTimeTooltip', 'Set the end time for this block')}
                  onChange={(e) => handleEndTimeInput(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div
              style={{
                background: 'var(--card-bg-alt)',
                padding: '0.65rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
                marginTop: '0.35rem',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  marginBottom: '0.45rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <RefreshIcon size={15} />
                <span>{t('planner.seriesRecurrenceSettings', 'Series Recurrence')}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.45rem',
                }}
              >
                <label htmlFor="ps-recurrence-interval" style={{ fontSize: 'var(--font-size-small)' }}>
                  {t('planner.repeatLabel', 'Every')}
                </label>
                <input
                  type="number"
                  id="ps-recurrence-interval"
                  name="ps-recurrence-interval"
                  value={interval}
                  min={1}
                  max={99}
                  className="field-input"
                  onChange={(e) => setIntervalVal(parseInt(e.target.value, 10) || 1)}
                  style={{ width: '55px', textAlign: 'center' }}
                  title={t('planner.repeatLabel', 'Repeat interval')}
                />
                <select
                  id="ps-recurrence-unit"
                  name="ps-recurrence-unit"
                  className="field-input"
                  value={unit}
                  onChange={(e) => {
                    setUnit(e.target.value);
                    window._togglePlannerRecurrenceUnit?.(e.target.value, 'ps');
                  }}
                  style={{ width: '105px' }}
                  title={t('planner.everyLabel', 'Repeat unit')}
                >
                  <option value="day">{t('planner.dayLabel', 'day(s)')}</option>
                  <option value="week">{t('planner.weekLabel', 'week(s)')}</option>
                  <option value="month">{t('planner.monthLabel', 'month(s)')}</option>
                  <option value="year">{t('planner.yearLabel', 'year(s)')}</option>
                </select>
              </div>

              <div
                id="ps-recurrence-daily-wrap"
                style={{
                  display: unit === 'day' ? 'flex' : 'none',
                  alignItems: 'center',
                  gap: '0.35rem',
                  marginBottom: '0.45rem',
                }}
              >
                <label
                  htmlFor="ps-recurrence-workdays-only"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                  title={t('planner.repeatWorkdaysOnlyTooltip', 'Repeat only Monday through Friday')}
                >
                  <input
                    type="checkbox"
                    id="ps-recurrence-workdays-only"
                    name="ps-recurrence-workdays-only"
                    checked={workdaysOnly}
                    onChange={(e) => setWorkdaysOnly(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span style={{ fontSize: 'var(--font-size-small)' }}>
                    {t('planner.repeatWorkdaysOnly', 'Workdays only (Mon-Fri)')}
                  </span>
                </label>
              </div>

              <div
                id="ps-recurrence-weekly-wrap"
                style={{
                  display: unit === 'week' ? 'flex' : 'none',
                  flexDirection: 'column',
                  gap: '0.3rem',
                  marginBottom: '0.45rem',
                }}
              >
                <span style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                  {t('planner.repeatDaysLabel', 'Repeat on')}:
                </span>
                <div
                  id="ps-recurrence-weekdays"
                  style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}
                >
                  {payload.weekdays.map((d) => {
                    const isSel = weekdays.includes(d.day);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        className={`btn btn-sm planner-weekday-pill ${isSel ? 'active' : ''}`}
                        data-day={d.day}
                        onClick={(e) => handleToggleWeekday(d.day, e.currentTarget)}
                        title={`${t('planner.weekdayToggleTooltip', 'Toggle weekday')}: ${t(
                          d.fullKey,
                          d.fallbackFull,
                        )}`}
                        style={{
                          minWidth: '32px',
                          padding: '2px 6px',
                          fontSize: 'var(--font-size-caption)',
                          fontWeight: 600,
                          textAlign: 'center',
                          borderRadius: 'var(--radius-sm)',
                          ...(isSel
                            ? {
                                background: 'var(--accent)',
                                color: '#fff',
                                borderColor: 'var(--accent)',
                              }
                            : undefined),
                        }}
                      >
                        {t(d.key, d.fallback)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                id="ps-recurrence-monthly-wrap"
                style={{
                  display: unit === 'month' ? 'flex' : 'none',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  marginBottom: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <label
                    htmlFor="ps-recurrence-monthly-type"
                    style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}
                  >
                    {t('planner.monthlyPatternLabel', 'Monthly pattern')}:
                  </label>
                  <select
                    id="ps-recurrence-monthly-type"
                    name="ps-recurrence-monthly-type"
                    className="field-input"
                    value={monthlyType}
                    onChange={(e) => {
                      setMonthlyType(e.target.value);
                      window._togglePlannerMonthlyType?.(e.target.value, 'ps');
                    }}
                    style={{ flex: 1, minWidth: '170px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyPatternLabel', 'Monthly pattern')}
                  >
                    <option value="day_of_month">
                      {t('planner.monthlyOnDay', 'On day of the month')}
                    </option>
                    <option value="nth_workday">
                      {t('planner.monthlyOnNthWorkday', 'On the work day of the month')}
                    </option>
                    <option value="nth_weekday">
                      {t('planner.monthlyOnNthWeekday', 'On the weekday of the month')}
                    </option>
                  </select>
                </div>

                <div
                  id="ps-recurrence-monthly-day-sub"
                  style={{
                    display: monthlyType === 'day_of_month' ? 'flex' : 'none',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <label htmlFor="ps-recurrence-monthly-day" style={{ fontSize: 'var(--font-size-small)' }}>
                    {t('planner.onDayLabel', 'on day')}:
                  </label>
                  <input
                    type="number"
                    id="ps-recurrence-monthly-day"
                    name="ps-recurrence-monthly-day"
                    className="field-input"
                    value={monthlyDay}
                    min={1}
                    max={31}
                    onChange={(e) => setMonthlyDay(parseInt(e.target.value, 10) || 1)}
                    style={{ width: '55px', textAlign: 'center', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnDayTooltip', 'Day of the month')}
                  />
                </div>

                <div
                  id="ps-recurrence-monthly-nth-workday-sub"
                  style={{
                    display: monthlyType === 'nth_workday' ? 'flex' : 'none',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <label htmlFor="ps-recurrence-monthly-workday-nth" style={{ fontSize: 'var(--font-size-small)' }}>
                    {t('planner.onTheLabel', 'on the')}:
                  </label>
                  <select
                    id="ps-recurrence-monthly-workday-nth"
                    name="ps-recurrence-monthly-workday-nth"
                    className="field-input"
                    value={String(monthlyWorkdayNth)}
                    onChange={(e) => setMonthlyWorkdayNth(parseInt(e.target.value, 10) || 1)}
                    style={{ width: '90px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWorkdayTooltip', 'Workday ordinal')}
                  >
                    <option value="1">{t('planner.nthFirst', '1st')}</option>
                    <option value="2">{t('planner.nthSecond', '2nd')}</option>
                    <option value="3">{t('planner.nthThird', '3rd')}</option>
                    <option value="4">{t('planner.nthFourth', '4th')}</option>
                    <option value="-1">{t('planner.nthLast', 'Last')}</option>
                  </select>
                  <span style={{ fontSize: 'var(--font-size-small)' }}>
                    {t('planner.workdayLabel', 'work day')}
                  </span>
                </div>

                <div
                  id="ps-recurrence-monthly-nth-weekday-sub"
                  style={{
                    display: monthlyType === 'nth_weekday' ? 'flex' : 'none',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <label htmlFor="ps-recurrence-monthly-weekday-nth" style={{ fontSize: 'var(--font-size-small)' }}>
                    {t('planner.onTheLabel', 'on the')}:
                  </label>
                  <select
                    id="ps-recurrence-monthly-weekday-nth"
                    name="ps-recurrence-monthly-weekday-nth"
                    className="field-input"
                    value={String(monthlyWeekdayNth)}
                    onChange={(e) => setMonthlyWeekdayNth(parseInt(e.target.value, 10) || 1)}
                    style={{ width: '85px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWeekdayTooltip', 'Weekday ordinal')}
                  >
                    <option value="1">{t('planner.nthFirst', '1st')}</option>
                    <option value="2">{t('planner.nthSecond', '2nd')}</option>
                    <option value="3">{t('planner.nthThird', '3rd')}</option>
                    <option value="4">{t('planner.nthFourth', '4th')}</option>
                    <option value="-1">{t('planner.nthLast', 'Last')}</option>
                  </select>
                  <select
                    id="ps-recurrence-monthly-weekday"
                    name="ps-recurrence-monthly-weekday"
                    className="field-input"
                    value={String(monthlyWeekday)}
                    onChange={(e) => setMonthlyWeekday(parseInt(e.target.value, 10))}
                    style={{ flex: 1, minWidth: '100px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWeekdayTooltip', 'Weekday of month')}
                  >
                    {payload.weekdays.map((d) => (
                      <option key={d.day} value={String(d.day)}>
                        {t(d.fullKey, d.fallbackFull)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div
              style={{
                background: 'var(--card-bg-alt)',
                padding: '0.65rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--card-border)',
                marginTop: '0.2rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '0.45rem',
                }}
              >
                <label
                  htmlFor="ps-until-date"
                  style={{ fontSize: 'var(--font-size-small)', fontWeight: 600, color: 'var(--text)' }}
                >
                  {t('planner.endDateLabel', 'End date')}
                </label>
                <label
                  htmlFor="ps-no-end-date"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: 'var(--font-size-small)',
                    cursor: 'pointer',
                  }}
                  title={t(
                    'planner.noEndDateTooltip',
                    'Allow recurrence to continue indefinitely without an end date',
                  )}
                >
                  <input
                    type="checkbox"
                    id="ps-no-end-date"
                    name="ps-no-end-date"
                    checked={noEndDate}
                    onChange={(e) => handleNoEndDateChange(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>{t('planner.noEndDate', 'No end date')}</span>
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  id="ps-until-date"
                  name="ps-until-date"
                  className="field-input"
                  value={untilDate}
                  disabled={noEndDate}
                  onChange={(e) => setUntilDate(e.target.value)}
                  style={
                    noEndDate
                      ? { opacity: 0.5, flex: 1, minWidth: '130px' }
                      : { flex: 1, minWidth: '130px' }
                  }
                  title={t('planner.endDateTooltip', 'Date when this recurring series stops')}
                />
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleEndDatePreset('3m')}
                    title={t(
                      'planner.quickAdd3MonthsTooltip',
                      'Set end date to 3 months from today',
                    )}
                  >
                    {t('planner.quickAdd3Months', '+3m')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleEndDatePreset('6m')}
                    title={t(
                      'planner.quickAdd6MonthsTooltip',
                      'Set end date to 6 months from today',
                    )}
                  >
                    {t('planner.quickAdd6Months', '+6m')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleEndDatePreset('1y')}
                    title={t('planner.quickAdd1YearTooltip', 'Set end date to 1 year from today')}
                  >
                    {t('planner.quickAdd1Year', '+1y')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleEndDatePreset('now')}
                    title={t(
                      'planner.quickEndNowTooltip',
                      'Set end date to today to end future recurrence',
                    )}
                  >
                    {t('planner.quickEndNow', 'End now')}
                  </button>
                </div>
              </div>
            </div>

            <div className="field-row" style={{ marginTop: '0.3rem' }}>
              <label
                htmlFor="ps-note-template"
                className="field-label"
                title={t(
                  'planner.meetingNoteLayoutTooltip',
                  'Template used when generating notes for sessions in this series',
                )}
              >
                {t('planner.meetingNoteLayout', 'Meeting Note Layout')}
              </label>
              <select
                id="ps-note-template"
                name="ps-note-template"
                className="field-input"
                value={noteTemplateId}
                onChange={(e) => setNoteTemplateId(e.target.value)}
                title={t(
                  'planner.meetingNoteLayoutTooltip',
                  'Template used when generating notes for sessions in this series',
                )}
              >
                {payload.availableTemplates.map((tmpl) => (
                  <option key={tmpl.id} value={tmpl.id}>
                    {tmpl.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: '0.3rem' }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  marginBottom: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <TagSmallIcon size={15} />
                <span>{t('planner.tags', 'Tags')}</span>
              </div>
              <div className="field-row" style={{ marginBottom: '0.4rem' }}>
                <span className="field-label" style={{ fontSize: 'var(--font-size-small)' }}>
                  {t('planner.groupTags', 'Groups')}
                </span>
                <div id="ps-group-tags" ref={getContainerRefRegistrar('ps-group-tags')} className="tag-editor-container" style={{ flex: 1 }} />
              </div>
              <div className="field-row" style={{ marginBottom: '0.4rem' }}>
                <span className="field-label" style={{ fontSize: 'var(--font-size-small)' }}>
                  {t('planner.majorTopicTags', 'Majors')}
                </span>
                <div id="ps-major-tags" ref={getContainerRefRegistrar('ps-major-tags')} className="tag-editor-container" style={{ flex: 1 }} />
              </div>
              <div className="field-row" style={{ marginBottom: '0.4rem' }}>
                <span className="field-label" style={{ fontSize: 'var(--font-size-small)' }}>
                  {t('planner.topicTags', 'Topics')}
                </span>
                <div id="ps-topic-tags" ref={getContainerRefRegistrar('ps-topic-tags')} className="tag-editor-container" style={{ flex: 1 }} />
              </div>
            </div>

            <div style={{ marginTop: '0.3rem' }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--text)',
                  marginBottom: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <UsersIcon size={15} />
                <span>{t('planner.collaborators', 'Participants')}</span>
              </div>
              <div id="ps-collaborators-list" ref={getContainerRefRegistrar('ps-collaborators-list')} style={{ width: '100%' }} />
            </div>

            <div
              style={{
                background: 'color-mix(in srgb, var(--accent) 8%, var(--card-bg-alt))',
                padding: '0.75rem 0.85rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid color-mix(in srgb, var(--accent) 25%, var(--card-border))',
                marginTop: '0.5rem',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-ui)',
                  color: 'var(--accent-text)',
                  marginBottom: '0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <GlobeIcon />
                  <span>{t('planner.propagationOptionsTitle', 'Apply Changes To')}</span>
                </span>
              </div>

              <select
                id="ps-global-scope"
                name="ps-global-scope"
                className="field-input"
                value={globalScope}
                title={t(
                  'planner.globalScopeTooltip',
                  'Default propagation scope for modified series settings',
                )}
                onChange={(e) => {
                  const val = e.target.value;
                  setGlobalScope(val);
                  setScopes({
                    title: val,
                    schedule: val,
                    tags: val,
                    collab: val,
                    template: val,
                  });
                  window._applyPlannerSeriesGlobalScope?.(val);
                }}
                style={{ width: '100%', marginBottom: '0.5rem', fontWeight: 600 }}
              >
                <option value="coming">
                  {t('planner.allComingSessions', 'Upcoming sessions only')}
                </option>
                <option value="all_history">
                  {t('planner.allSessionsHistory', 'All sessions (past & future)')}
                </option>
                <option value="unmodified">
                  {t('planner.onlyUnmodifiedSessions', 'Only unmodified sessions for this setting')}
                </option>
                <option value="selection">
                  {t('planner.selectedSessionsOnly', 'Selected sessions only')}
                </option>
              </select>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: 'var(--font-size-small)' }}>
                {SCOPE_DIMENSIONS.map((dim) => {
                  const isDirty = Boolean(dirtyMap[dim.key]);
                  return (
                    <div
                      key={dim.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                      }}
                    >
                      <label
                        htmlFor={`ps-scope-${dim.key}`}
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {t(dim.labelKey, dim.fallback)}:
                      </label>
                      <select
                        id={`ps-scope-${dim.key}`}
                        name={`ps-scope-${dim.key}`}
                        className="field-input"
                        disabled={!isDirty}
                        value={scopes[dim.key]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setScopes((prev) => ({ ...prev, [dim.key]: val }));
                        }}
                        style={{
                          padding: '2px 6px',
                          fontSize: 'var(--font-size-caption)',
                          width: '180px',
                          opacity: isDirty ? 1 : 0.55,
                          cursor: isDirty ? 'pointer' : 'not-allowed',
                        }}
                        title={
                          isDirty
                            ? t(
                                'planner.dimensionScopeTooltip',
                                'Choose how changes to this field propagate across the series',
                              )
                            : t(
                                'planner.scopeDisabledNoChangesTooltip',
                                'No changes made to this field',
                              )
                        }
                      >
                        <option value="all_history">
                          {t('planner.allSessionsHistory', 'All sessions')}
                        </option>
                        <option value="coming">
                          {t('planner.allComingSessions', 'Upcoming sessions')}
                        </option>
                        <option value="unmodified">
                          {t('planner.onlyUnmodifiedSessions', 'Unmodified only')}
                        </option>
                        <option value="selection">
                          {t('planner.selectedSessionsOnly', 'Selected only')}
                        </option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="planner-series-explorer-pane">
            <div className="planner-series-explorer-header">
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 'var(--font-size-body)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <CalendarIcon size={16} />
                <span>{t('planner.sessionsExplorerTitle', 'Series Sessions')}</span>
                <span
                  style={{
                    fontSize: 'var(--font-size-small)',
                    fontWeight: 600,
                    padding: '0.1rem 0.5rem',
                    background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                    color: 'var(--accent-text)',
                    borderRadius: 'var(--radius-full)',
                  }}
                >
                  {payload.sessions.length}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSelectedSessionIds(new Set(payload.sessions.map((s) => s.id)));
                    window._togglePlannerSeriesSessionSelection?.(true);
                  }}
                  title={t('planner.selectAllTooltip', 'Select all sessions in this series')}
                >
                  {t('common.selectAll', 'Select all')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSelectedSessionIds(new Set());
                    window._togglePlannerSeriesSessionSelection?.(false);
                  }}
                  title={t('planner.deselectAllTooltip', 'Deselect all sessions in this series')}
                >
                  {t('common.deselectAll', 'Deselect all')}
                </button>
              </div>
            </div>

            <div className="planner-series-sessions-scroll" id="ps-sessions-scroll">
              {payload.sessions.map((item, idx) => {
                const showUpcomingDivider =
                  (idx === payload.firstUpcomingIndex && idx > 0) || (idx === 0 && !item.isPast);
                const showPastDivider = idx === 0 && item.isPast;
                const noteBtnTitle = item.hasNote
                  ? t(
                      'planner.openSessionNoteTooltip',
                      'Open note for this session in the note editor',
                    )
                  : t(
                      'planner.createSessionNoteTooltip',
                      'Create note for this session with the series layout',
                    );

                return (
                  <React.Fragment key={item.id}>
                    {showUpcomingDivider ? (
                      <div
                        ref={upcomingDividerRef}
                        className="planner-series-divider planner-series-divider--upcoming"
                        id="ps-upcoming-divider"
                      >
                        <span>{t('planner.upcomingSessionsHeader', 'Upcoming Sessions')}</span>
                      </div>
                    ) : null}
                    {showPastDivider ? (
                      <div className="planner-series-divider">
                        <span>{t('planner.pastSessionsHeader', 'Past Sessions')}</span>
                      </div>
                    ) : null}

                    <div
                      className={`planner-series-session-card ${item.isPast ? 'is-past' : ''}`}
                      data-event-id={item.id}
                      onDoubleClick={() => window._handlePlannerSeriesCardDblClick?.(item.id)}
                      title={t(
                        'planner.doubleClickSessionToEdit',
                        'Double-click to edit this session block',
                      )}
                    >
                      <div className="planner-series-session-card-header">
                        <div className="planner-series-session-card-left">
                          <input
                            type="checkbox"
                            id={`ps-session-cb-${item.id}`}
                            name={`ps-session-cb-${item.id}`}
                            className="planner-series-session-checkbox"
                            data-event-id={item.id}
                            checked={selectedSessionIds.has(item.id)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelectedSessionIds((prev) => {
                                const next = new Set(prev);
                                if (checked) next.add(item.id);
                                else next.delete(item.id);
                                return next;
                              });
                            }}
                            title={t(
                              'planner.selectSessionCheckboxTooltip',
                              'Include this session when applying selected-session changes',
                            )}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <span className="planner-series-session-date">{item.date}</span>
                          <span className="planner-series-session-time">
                            {item.startTime} - {item.endTime}
                          </span>
                          <span
                            style={{
                              fontSize: 'var(--font-size-small)',
                              fontWeight: 500,
                              color: 'var(--text)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: '180px',
                            }}
                          >
                            {item.title}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            className={`planner-session-note-btn ${
                              item.hasNote ? 'has-note' : 'no-note'
                            }`}
                            onClick={(e) => window._handlePlannerSeriesNoteClick?.(e, item.id)}
                            title={noteBtnTitle}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {item.hasNote ? (
                                <DocIcon size={12} />
                              ) : (
                                <>
                                  <PlusIcon size={11} />
                                  <DocIcon size={12} />
                                </>
                              )}
                              <span>{t('planner.noteLabel', 'Note')}</span>
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="planner-drift-chips">
                        <span
                          className={`planner-drift-badge ${
                            item.isScheduleDrifted
                              ? 'planner-drift-badge--override'
                              : 'planner-drift-badge--match'
                          }`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            {item.isScheduleDrifted ? (
                              <AlertTriangleIcon size={12} />
                            ) : (
                              <CheckIcon size={12} />
                            )}
                            <span>
                              {item.isScheduleDrifted
                                ? t('planner.statusRescheduled', 'Rescheduled')
                                : t('planner.statusOnSchedule', 'On schedule')}
                            </span>
                          </span>
                        </span>

                        <span
                          className={`planner-drift-badge ${
                            item.isDurationDrifted
                              ? 'planner-drift-badge--override'
                              : 'planner-drift-badge--match'
                          }`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <ClockIcon size={12} />
                            <span>
                              {item.isDurationDrifted
                                ? t('planner.statusDurationCustom', 'Modified duration')
                                : t('planner.statusDurationSame', 'Same duration')}{' '}
                              ({item.duration}m)
                            </span>
                          </span>
                        </span>

                        <span
                          className={`planner-drift-badge ${
                            item.isTagsDrifted
                              ? 'planner-drift-badge--override'
                              : 'planner-drift-badge--match'
                          }`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <TagSmallIcon size={12} />
                            <span>
                              {item.isTagsDrifted
                                ? t('planner.statusTagsCustom', 'Different tags')
                                : t('planner.statusTagsSame', 'Same tags')}
                            </span>
                          </span>
                        </span>

                        {item.isTagsDrifted && item.tags.length > 0
                          ? item.tags.map((tag) => (
                              <span key={tag} className="planner-diff-tag-pill">
                                {tag}
                              </span>
                            ))
                          : null}

                        <span
                          className={`planner-drift-badge ${
                            item.isCollabDrifted
                              ? 'planner-drift-badge--override'
                              : 'planner-drift-badge--match'
                          }`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <UsersIcon size={12} />
                            <span>
                              {item.isCollabDrifted
                                ? t('planner.statusCollabsCustom', 'Modified participants')
                                : t('planner.statusCollabsSame', 'Same participants')}
                            </span>
                          </span>
                        </span>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>

        <div className="planner-series-modal-footer">
          <button
            type="button"
            className="btn"
            style={{
              color: '#dc2626',
              borderColor: '#fca5a5',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
            onClick={() => {
              void window.deletePlannerSeries?.(payload.recurrenceId);
            }}
            title={t('planner.deleteEventTooltip', 'Delete entire recurring series')}
          >
            <TrashIcon size={14} />
            <span>{t('planner.deleteEvent', 'Delete Series')}</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button
              type="button"
              className="btn"
              onClick={requestClose}
              title={t('common.cancelTooltip', 'Cancel this dialog and discard unsaved changes')}
            >
              {t('editor.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="btn btn-save"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              onClick={handleSave}
              title={t(
                'planner.seriesModalSaveTooltip',
                'Apply changes and update recurring series',
              )}
            >
              <SaveDiskIcon />
              <span>{t('planner.seriesModalSave', 'Save Series')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
