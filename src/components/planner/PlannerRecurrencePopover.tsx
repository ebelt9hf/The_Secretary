import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { PlannerRecurrenceDraft } from '../../types/secretary';
import { RefreshIcon } from '../ui/Icons';

export const PLANNER_WEEKDAY_DEFS = [
  { day: 1, key: 'setupWizard.dayMon', fullKey: 'setupWizard.dayMonFull', fallback: 'Mon', fallbackFull: 'Monday' },
  { day: 2, key: 'setupWizard.dayTue', fullKey: 'setupWizard.dayTueFull', fallback: 'Tue', fallbackFull: 'Tuesday' },
  { day: 3, key: 'setupWizard.dayWed', fullKey: 'setupWizard.dayWedFull', fallback: 'Wed', fallbackFull: 'Wednesday' },
  { day: 4, key: 'setupWizard.dayThu', fullKey: 'setupWizard.dayThuFull', fallback: 'Thu', fallbackFull: 'Thursday' },
  { day: 5, key: 'setupWizard.dayFri', fullKey: 'setupWizard.dayFriFull', fallback: 'Fri', fallbackFull: 'Friday' },
  { day: 6, key: 'setupWizard.daySat', fullKey: 'setupWizard.daySatFull', fallback: 'Sat', fallbackFull: 'Saturday' },
  { day: 0, key: 'setupWizard.daySun', fullKey: 'setupWizard.daySunFull', fallback: 'Sun', fallbackFull: 'Sunday' },
] as const;

export function formatPlannerRecurrenceSummary(
  draft: PlannerRecurrenceDraft,
  startDate: string,
  t: (key: string, fallback?: string) => string,
): string {
  if (!draft.enabled) {
    return t('planner.recurrence') || 'Recurrence';
  }
  const winFormatter = (
    window as unknown as {
      formatPlannerRecurrenceRuleSummary?: (rule: Record<string, unknown>, startDate?: string) => string;
    }
  ).formatPlannerRecurrenceRuleSummary;
  if (typeof winFormatter === 'function') {
    const monthlyNth =
      draft.monthlyType === 'nth_workday' ? draft.monthlyWorkdayNth : draft.monthlyWeekdayNth;
    return winFormatter(
      {
        interval: draft.interval,
        unit: draft.unit,
        workdaysOnly: draft.workdaysOnly,
        weekdays: draft.weekdays,
        monthlyType: draft.monthlyType,
        monthlyDay: draft.monthlyDay,
        monthlyNth,
        monthlyWeekday: draft.monthlyWeekday,
        until: draft.noEnd ? null : draft.until || null,
      },
      startDate,
    );
  }
  const unitLabel = t(`planner.${draft.unit}Label`) || draft.unit;
  return `${t('planner.repeatLabel') || 'Every'} ${draft.interval} ${unitLabel}`;
}

export interface PlannerRecurrencePopoverProps {
  isOpen: boolean;
  value: PlannerRecurrenceDraft;
  onChange: (next: PlannerRecurrenceDraft) => void;
  onApply: () => void;
  onCancel: () => void;
}

/**
 * Controlled recurrence configuration popover overlay anchored inside `PlannerEventModal`.
 */
export function PlannerRecurrencePopover({
  isOpen,
  value,
  onChange,
  onApply,
  onCancel,
}: PlannerRecurrencePopoverProps): React.ReactElement | null {
  const { t } = useI18n();

  if (!isOpen) return null;

  const update = (patch: Partial<PlannerRecurrenceDraft>): void => {
    onChange({ ...value, ...patch });
  };

  const toggleWeekday = (dayNum: number): void => {
    const hasDay = value.weekdays.includes(dayNum);
    if (hasDay && value.weekdays.length <= 1) return;
    const nextDays = hasDay
      ? value.weekdays.filter((d) => d !== dayNum)
      : [...value.weekdays, dayNum];
    update({ weekdays: nextDays });
  };

  const monthlyNthOrderOpts = [
    { value: 1, label: t('planner.nthFirst') || '1st' },
    { value: 2, label: t('planner.nthSecond') || '2nd' },
    { value: 3, label: t('planner.nthThird') || '3rd' },
    { value: 4, label: t('planner.nthFourth') || '4th' },
    { value: -1, label: t('planner.nthLast') || 'Last' },
  ];

  return (
    <>
      <div
        className="planner-recurrence-backdrop"
        style={{ display: 'block' }}
        onClick={(e) => {
          e.stopPropagation();
          onApply();
        }}
      />
      <div
        id="pe-recurrence-overlay"
        className="planner-recurrence-overlay"
        style={{ display: 'flex' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ marginTop: 0, color: 'var(--accent-text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RefreshIcon size={16} />
          <span>{t('planner.recurrence') || 'Recurrence'}</span>
        </h3>

        <label
          htmlFor="pe-recurrence-enabled"
          style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer', marginBottom: '0.5rem', fontWeight: 600 }}
        >
          <input
            type="checkbox"
            id="pe-recurrence-enabled"
            checked={value.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            title={t('planner.repeatEvent') || 'Repeat this event'}
          />
          <span>{t('planner.repeatEvent') || 'Repeat this event'}</span>
        </label>

        <div
          id="pe-recurrence-overlay-content"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            fontSize: 'var(--font-size-ui)',
            opacity: value.enabled ? 1 : 0.5,
            pointerEvents: value.enabled ? 'auto' : 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span>{t('planner.repeatLabel') || 'Every'}</span>
            <input
              type="number"
              id="pe-recurrence-interval"
              value={value.interval}
              min={1}
              max={99}
              className="field-input"
              onChange={(e) => update({ interval: Math.max(1, parseInt(e.target.value || '1', 10) || 1) })}
              style={{ width: '60px', textAlign: 'center' }}
              title={t('planner.repeatLabel') || 'Repeat interval'}
            />
            <span>{t('planner.everyLabel') || 'unit(s)'}</span>
            <select
              id="pe-recurrence-unit"
              className="field-input"
              value={value.unit}
              onChange={(e) => update({ unit: e.target.value as PlannerRecurrenceDraft['unit'] })}
              style={{ width: '100px' }}
              title={t('planner.everyLabel') || 'Repeat unit'}
            >
              <option value="day">{t('planner.dayLabel') || 'day(s)'}</option>
              <option value="week">{t('planner.weekLabel') || 'week(s)'}</option>
              <option value="month">{t('planner.monthLabel') || 'month(s)'}</option>
              <option value="year">{t('planner.yearLabel') || 'year(s)'}</option>
            </select>
          </div>

          {value.unit === 'day' ? (
            <div id="pe-recurrence-daily-wrap" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <label
                htmlFor="pe-recurrence-workdays-only"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                title={t('planner.repeatWorkdaysOnlyTooltip') || 'Schedule on Mon-Fri only'}
              >
                <input
                  type="checkbox"
                  id="pe-recurrence-workdays-only"
                  checked={value.workdaysOnly}
                  onChange={(e) => update({ workdaysOnly: e.target.checked })}
                  style={{ accentColor: 'var(--accent)' }}
                  title={t('planner.repeatWorkdaysOnlyTooltip') || 'Schedule on Mon-Fri only'}
                />
                <span>{t('planner.repeatWorkdaysOnly') || 'Workdays only (Mon-Fri)'}</span>
              </label>
            </div>
          ) : null}

          {value.unit === 'week' ? (
            <div id="pe-recurrence-weekly-wrap" style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <span style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                {t('planner.repeatDaysLabel') || 'Repeat on'}:
              </span>
              <div id="pe-recurrence-weekdays" style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {PLANNER_WEEKDAY_DEFS.map((d) => {
                  const isSel = value.weekdays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      className={`btn btn-sm planner-weekday-pill${isSel ? ' active' : ''}`}
                      data-day={d.day}
                      onClick={() => toggleWeekday(d.day)}
                      title={`${t('planner.weekdayToggleTooltip') || 'Toggle day'}: ${t(d.fullKey) || d.fallbackFull}`}
                      style={{
                        minWidth: '32px',
                        padding: '2px 6px',
                        fontSize: 'var(--font-size-caption)',
                        fontWeight: 600,
                        textAlign: 'center',
                        borderRadius: 'var(--radius-sm)',
                        ...(isSel
                          ? { background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }
                          : {}),
                      }}
                    >
                      {t(d.key) || d.fallback}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {value.unit === 'month' ? (
            <div id="pe-recurrence-monthly-wrap" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)' }}>
                  {t('planner.monthlyPatternLabel') || 'Monthly pattern'}:
                </span>
                <select
                  id="pe-recurrence-monthly-type"
                  className="field-input"
                  value={value.monthlyType}
                  onChange={(e) => update({ monthlyType: e.target.value as PlannerRecurrenceDraft['monthlyType'] })}
                  style={{ flex: 1, minWidth: '170px', fontSize: 'var(--font-size-small)' }}
                  title={t('planner.monthlyPatternLabel') || 'Monthly pattern'}
                >
                  <option value="day_of_month">{t('planner.monthlyOnDay') || 'On day of the month'}</option>
                  <option value="nth_workday">{t('planner.monthlyOnNthWorkday') || 'On the work day of the month'}</option>
                  <option value="nth_weekday">{t('planner.monthlyOnNthWeekday') || 'On the weekday of the month'}</option>
                </select>
              </div>

              {value.monthlyType === 'day_of_month' ? (
                <div id="pe-recurrence-monthly-day-sub" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: 'var(--font-size-small)' }}>{t('planner.onDayLabel') || 'on day'}:</span>
                  <input
                    type="number"
                    id="pe-recurrence-monthly-day"
                    className="field-input"
                    value={value.monthlyDay}
                    min={1}
                    max={31}
                    onChange={(e) => update({ monthlyDay: Math.min(31, Math.max(1, parseInt(e.target.value || '1', 10) || 1)) })}
                    style={{ width: '55px', textAlign: 'center', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnDayTooltip') || 'Day number of the month'}
                  />
                </div>
              ) : null}

              {value.monthlyType === 'nth_workday' ? (
                <div id="pe-recurrence-monthly-nth-workday-sub" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: 'var(--font-size-small)' }}>{t('planner.onTheLabel') || 'on the'}:</span>
                  <select
                    id="pe-recurrence-monthly-workday-nth"
                    className="field-input"
                    value={String(value.monthlyWorkdayNth)}
                    onChange={(e) => update({ monthlyWorkdayNth: parseInt(e.target.value, 10) || 1 })}
                    style={{ width: '90px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWorkdayTooltip') || 'Ordinal workday of month'}
                  >
                    {monthlyNthOrderOpts.map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: 'var(--font-size-small)' }}>{t('planner.workdayLabel') || 'work day'}</span>
                </div>
              ) : null}

              {value.monthlyType === 'nth_weekday' ? (
                <div id="pe-recurrence-monthly-nth-weekday-sub" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 'var(--font-size-small)' }}>{t('planner.onTheLabel') || 'on the'}:</span>
                  <select
                    id="pe-recurrence-monthly-weekday-nth"
                    className="field-input"
                    value={String(value.monthlyWeekdayNth)}
                    onChange={(e) => update({ monthlyWeekdayNth: parseInt(e.target.value, 10) || 1 })}
                    style={{ width: '85px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWeekdayTooltip') || 'Ordinal weekday of month'}
                  >
                    {monthlyNthOrderOpts.map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    id="pe-recurrence-monthly-weekday"
                    className="field-input"
                    value={String(value.monthlyWeekday)}
                    onChange={(e) => update({ monthlyWeekday: parseInt(e.target.value, 10) })}
                    style={{ flex: 1, minWidth: '100px', fontSize: 'var(--font-size-small)' }}
                    title={t('planner.monthlyOnNthWeekdayTooltip') || 'Weekday of month'}
                  >
                    {PLANNER_WEEKDAY_DEFS.map((d) => (
                      <option key={d.day} value={String(d.day)}>
                        {t(d.fullKey) || d.fallbackFull}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span>{t('planner.untilLabel') || 'Until'}</span>
            <input
              type="date"
              id="pe-recurrence-until"
              className="field-input"
              value={value.until}
              disabled={value.noEnd}
              onChange={(e) => update({ until: e.target.value })}
              style={{ width: '140px', opacity: value.noEnd ? 0.5 : 1 }}
              title={t('planner.endDateTooltip') || 'Date when this recurring event stops'}
            />
          </div>

          <label
            htmlFor="pe-recurrence-no-end"
            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer' }}
            title={t('planner.noEndDateTooltip') || 'Allow recurrence to continue indefinitely without an end date'}
          >
            <input
              type="checkbox"
              id="pe-recurrence-no-end"
              checked={value.noEnd}
              onChange={(e) => update({ noEnd: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }}
              title={t('planner.noEndDateTooltip') || 'Allow recurrence to continue indefinitely without an end date'}
            />
            <span>{t('planner.noEndDateLabel') || 'No end date'}</span>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '1rem' }}>
          <button
            type="button"
            className="btn btn-save"
            onClick={onApply}
            title={t('planner.applyRecurrenceTooltip') || 'Apply recurrence rule to this event'}
          >
            {t('planner.recurrenceApply') || 'Apply'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onCancel}
            title={t('planner.cancelRecurrenceTooltip') || 'Cancel and discard recurrence settings'}
          >
            {t('planner.recurrenceCancel') || 'Cancel'}
          </button>
        </div>
      </div>
    </>
  );
}
