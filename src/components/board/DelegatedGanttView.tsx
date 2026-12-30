import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { timeTicks } from '../../modules/graphCanvas';
import { appLocale } from '../../services/dateNames';
import { isPhone } from '../../services/touch';
import { registerDelegatedGanttSection } from '../../store/workspaceBoardStore';
import type { TodosBoardViewState } from '../../types/secretary';
import { EmptyState } from '../ui/EmptyState';
import {
  CheckIcon,
  ClockIcon,
  DocIcon,
  EditIcon,
  MessageSquareIcon,
  UserIcon,
  UsersIcon,
} from '../ui/Icons';
import { SegmentedControl } from '../ui/TabBar';

export interface DelegatedGanttViewProps {
  gantt: TodosBoardViewState['gantt'];
  callbacks: TodosBoardViewState['callbacks'];
}

function renderMilestoneIcon(type: string): React.ReactElement {
  if (type === 'feedback_received') return <CheckIcon size={11} strokeWidth={2.5} />;
  if (type === 'awaiting_feedback') return <ClockIcon size={11} strokeWidth={2.2} />;
  if (type === 'sync_meeting') return <UsersIcon size={11} strokeWidth={2.2} />;
  return <MessageSquareIcon size={11} strokeWidth={2.2} />;
}

type Weeks = DelegatedGanttViewProps['gantt']['weeks'];

const startOf = (date: string, days = 0): number => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day + days).getTime();
};

/** Dates for the headings when there is no room for each week: months, quarters or years. Null: show the weeks. */
export function headingDates(weeks: Weeks, width: number): Array<{ left: number; label: string }> | null {
  // On a phone, a week has only its number, and only every second one is shown
  if (!weeks.length || !width || width / weeks.length >= (isPhone() ? 18 : 64)) return null;
  const from = startOf(weeks[0].startDateStr);
  const to = startOf(weeks[weeks.length - 1].startDateStr, 7);
  const roomOf = (label: string): number => label.length * 8 + 8;
  const dates = timeTicks(from, to, width * 0.92, appLocale()) // the room that a month with its year needs
    .map(({ time, label }) => ({ left: ((time - from) / (to - from)) * 100, label }))
    .filter(({ left }) => left < 100)
    // At the end, a line without its name instead of half a name
    .map(({ left, label }) => ({ left, label: ((100 - left) / 100) * width < roomOf(label) ? '' : label }));
  const first = new Date(from).toLocaleDateString(appLocale(), { month: 'short', year: 'numeric' });
  if (((dates[0]?.left ?? 100) / 100) * width > roomOf(first)) dates.unshift({ left: 0, label: first });
  return dates;
}

/** The lines between the weeks of one row are a background: an element for each week makes thousands of them. */
export function WeekGrid({ weeks, title, lines, onChooseWeek }: {
  weeks: Array<{ startDateStr: string; isCurrentWeek?: boolean }>;
  title: string;
  /** Where the lines are instead of between the weeks, in percent */
  lines?: number[];
  onChooseWeek: (startDate: string) => void;
}): React.ReactElement {
  const hoverRef = useRef<HTMLDivElement | null>(null);
  const width = 100 / weeks.length;
  const current = weeks.findIndex((w) => w.isCurrentWeek);
  const weekAt = (e: React.MouseEvent<HTMLElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(((e.clientX - rect.left) / (rect.width || 1)) * weeks.length);
    return Math.min(weeks.length - 1, Math.max(0, index));
  };
  return (
    <div
      className="delegated-timeline-grid-bg"
      style={lines ? {
        backgroundImage: lines.map(() => 'linear-gradient(var(--week-line), var(--week-line))').join(', ') || 'none',
        backgroundPosition: lines.map((left) => `${left}% 0`).join(', '),
        backgroundSize: '1px 100%',
        backgroundRepeat: 'no-repeat',
      } : { backgroundSize: `${width}% 100%` }}
      title={title}
      onMouseMove={(e) => {
        if (hoverRef.current) hoverRef.current.style.left = `${weekAt(e) * width}%`;
      }}
      onDoubleClick={(e) => {
        const week = weeks[weekAt(e)];
        if (week) onChooseWeek(week.startDateStr);
      }}
    >
      {current >= 0 ? (
        <div className="delegated-week-grid-cell is-current-week" style={{ left: `${current * width}%`, width: `${width}%` }} />
      ) : null}
      <div ref={hoverRef} className="delegated-week-grid-cell is-hovered" style={{ width: `${width}%` }} />
    </div>
  );
}

/**
 * Declarative Delegated & Follow-up Tasks Gantt Timeline view.
 */
export function DelegatedGanttView({ gantt, callbacks }: DelegatedGanttViewProps): React.ReactElement {
  const { t } = useI18n();
  const collapsedSet = new Set(gantt.collapsedGroups);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const [scaleWidth, setScaleWidth] = useState(0);
  const locale = appLocale();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the language changes the names
  const dates = useMemo(() => headingDates(gantt.weeks, scaleWidth), [gantt.weeks, scaleWidth, locale]);
  const lines = useMemo(() => dates?.map(({ left }) => left), [dates]);

  useLayoutEffect(() => {
    const scale = scaleRef.current;
    if (!scale) return;
    const measure = () => setScaleWidth(scale.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(scale);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    registerDelegatedGanttSection(sectionRef.current);
    return () => {
      registerDelegatedGanttSection(null);
    };
  }, []);

  return (
    <div ref={sectionRef} className="delegated-section-container" id="delegated-tasks-gantt-section">
      <div className="delegated-section-header">
        <div className="delegated-section-header-left">
          <span className="ui-icon-wrap" style={{ color: 'var(--accent-text)' }}>
            <UsersIcon size={18} />
          </span>
          <div>
            <h3 className="delegated-section-title">
              {t('todo.delegatedMatrixTitle', 'Delegated & Follow-up Tasks')}{' '}
              <span className="delegated-total-count">{`(${gantt.metrics.totalCount})`}</span>
            </h3>
            <p className="delegated-section-subtitle">
              {t(
                'todo.delegatedMatrixSubtitle',
                'Visual Gantt view grouped by workstream for tasks owned by or delegated to team members.',
              )}
            </p>
          </div>
        </div>

        <div className="delegated-section-header-right">
          <SegmentedControl
            className="gantt-segmented-ctrl gantt-scope-segmented"
            optionClassName="gantt-seg-btn"
            style={{ background: undefined, border: undefined, borderRadius: undefined, padding: undefined }}
            ariaLabel={t('todo.ganttScopeTooltip', 'Filter Gantt view')}
            value={gantt.scope}
            onChange={callbacks.onSetGanttScope}
            options={[
              {
                id: 'delegated',
                label: t('todo.ganttScopeDelegated', 'Delegated'),
                tooltip: t('todo.ganttScopeTooltip', 'Filter Gantt view'),
              },
              {
                id: 'all',
                label: t('todo.ganttScopeAll', 'All Tasks'),
                tooltip: t('todo.ganttScopeTooltip', 'Filter Gantt view'),
              },
            ]}
          />

          <SegmentedControl
            className="gantt-segmented-ctrl gantt-scale-segmented"
            optionClassName="gantt-seg-btn"
            style={{ background: undefined, border: undefined, borderRadius: undefined, padding: undefined }}
            ariaLabel={t('todo.ganttScaleTooltip', 'Timeline zoom and scale')}
            value={gantt.timeScale}
            onChange={callbacks.onSetGanttTimeScale}
            options={[
              {
                id: '4w',
                label: t('todo.ganttScale4w', '4w'),
                tooltip: t('todo.ganttScaleTooltip', 'Timeline zoom and scale'),
              },
              {
                id: '8w',
                label: t('todo.ganttScale8w', '8w'),
                tooltip: t('todo.ganttScaleTooltip', 'Timeline zoom and scale'),
              },
              {
                id: '12w',
                label: t('todo.ganttScale12w', '12w'),
                tooltip: t('todo.ganttScaleTooltip', 'Timeline zoom and scale'),
              },
              {
                id: 'fit',
                label: t('todo.ganttScaleFit', 'Fit'),
                tooltip: t('todo.ganttScaleTooltip', 'Timeline zoom and scale'),
              },
            ]}
          />

          <div className="delegated-kpi-chips">
            <span
              className="delegated-kpi-chip"
              title={t(
                'todo.delegatedSummaryCount',
                `${gantt.metrics.totalCount} tasks across ${gantt.groups.length} workstreams`,
                { count: gantt.metrics.totalCount, workstreams: gantt.groups.length },
              )}
            >
              <strong>{gantt.metrics.totalCount}</strong>{' '}
              {t('todo.delegatedMatrixTitle', 'Delegated')}
            </span>
            {gantt.metrics.overdueCount > 0 ? (
              <span
                className="delegated-kpi-chip is-danger"
                title={t('todo.delegatedOverdueCount', `${gantt.metrics.overdueCount} overdue`, {
                  count: gantt.metrics.overdueCount,
                })}
              >
                <strong>{gantt.metrics.overdueCount}</strong> {t('todo.overdue', 'Overdue')}
              </span>
            ) : null}
            {gantt.metrics.awaitingFeedbackCount > 0 ? (
              <span
                className="delegated-kpi-chip is-warning"
                title={t(
                  'todo.delegatedAwaitingFeedbackCount',
                  `${gantt.metrics.awaitingFeedbackCount} awaiting feedback`,
                  { count: gantt.metrics.awaitingFeedbackCount },
                )}
              >
                <strong>{gantt.metrics.awaitingFeedbackCount}</strong>{' '}
                <ClockIcon size={11} /> {t('todo.awaitingFeedback', 'Awaiting')}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            title={t('todo.newDelegatedTaskTooltip', 'Create a new delegated task')}
            onClick={() => callbacks.onOpenNewTodo({ ownerId: 'colleague' })}
          >
            {`+ ${t('todo.newDelegatedTask', 'New Delegated Task')}`}
          </button>
        </div>
      </div>

      <div className="delegated-timeline-canvas-card">
        <div className="delegated-timeline-canvas-header">
          <div className="col-lbl col-task">{t('todo.colTask', 'Task & Assignee')}</div>
          <div className="col-lbl col-dates">{t('todo.colDates', 'Lifecycle Dates')}</div>
          <div className="col-lbl col-gantt">
            <div ref={scaleRef} className="delegated-week-scale-wrap">
              {dates ? dates.map(({ left, label }) => (
                <div key={left} className="delegated-date-heading" style={{ left: `${left}%` }}>{label}</div>
              )) : gantt.weeks.map((w) => (
                <div
                  key={w.startDateStr}
                  className={`delegated-week-col-header${w.isCurrentWeek ? ' is-current-week' : ''}`}
                  style={{ flex: '1 1 0', minWidth: 0 }}
                >
                  <div className="week-title-row">
                    <span className="week-num">{w.key}</span>
                    {w.isCurrentWeek ? (
                      <span className="current-week-badge">{t('todo.todayMarker', 'Today')}</span>
                    ) : null}
                  </div>
                  <div className="week-date-range">{w.dateLabel}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="delegated-groups-container">
          {gantt.groups.length === 0 ? (
            <EmptyState
              className="delegated-empty-state"
              icon={<UsersIcon size={36} strokeWidth={1.8} />}
              title={t('todo.noDelegatedTasks', 'No delegated tasks')}
              description={t(
                'todo.noDelegatedTasksDesc',
                'Tasks assigned to colleagues or delegated will appear here in a visual Gantt timeline.',
              )}
            />
          ) : (
            gantt.groups.map((group) => {
              const isCollapsed = collapsedSet.has(group.workstream);
              return (
                <div key={group.workstream} className="delegated-workstream-group">
                  <div
                    className="delegated-group-header"
                    title={t('todo.toggleWorkstreamGroupTooltip', 'Toggle workstream group')}
                    onClick={() => callbacks.onToggleGanttWorkstreamGroup(group.workstream)}
                  >
                    <div className="delegated-group-header-left">
                      <span className="delegated-group-swatch" />
                      <span className="delegated-group-name">{group.workstream}</span>
                      <span className="delegated-group-count">{`(${group.rows.length})`}</span>
                    </div>
                    <div className="delegated-group-header-right">
                      <button
                        type="button"
                        className="btn-add-ws-task"
                        title={t('todo.ganttAddTaskToWorkstreamTooltip', 'Add task to workstream')}
                        onClick={(e) => {
                          e.stopPropagation();
                          callbacks.onAddQuickTaskToWorkstream(group.workstream);
                        }}
                      >
                        {`+ ${t('todo.ganttAddTaskToWorkstream', 'Add task')}`}
                      </button>
                      <span className={`delegated-group-toggle-icon${isCollapsed ? ' collapsed' : ''}`}>
                        ▼
                      </span>
                    </div>
                  </div>

                  {!isCollapsed ? (
                    <div className="delegated-group-rows">
                      {group.rows.map((row) => {
                        const barClass = row.isOverdue
                          ? 'is-overdue'
                          : row.isBounded
                            ? 'is-bounded'
                            : 'is-open-ended';
                        return (
                          <div
                            key={row.todoId}
                            className="delegated-task-row"
                            data-todo-id={row.todoId}
                            onDoubleClick={() => callbacks.onOpenTodo(row.todoId)}
                          >
                            <div className="delegated-task-info-col">
                              <input
                                type="checkbox"
                                id={`delegated-task-done-${row.todoId}`}
                                name={`delegated-task-done-${row.todoId}`}
                                className="delegated-task-done-chk"
                                title={t('todo.markDoneTooltip', 'Mark task as completed')}
                                onChange={() => callbacks.onToggleTodoDoneFromGantt(row.todoId)}
                              />
                              <span
                                className="delegated-quad-badge"
                                style={{ background: row.quadrantColor }}
                                title={row.quadrantActionTitle}
                              >
                                {row.quadrant}
                              </span>
                              <div className="delegated-task-title-group" title={row.cleanTitle}>
                                <div className="delegated-task-title-text">{row.cleanTitle}</div>
                                <div className="delegated-task-meta-pills">
                                  <span
                                    className="delegated-owner-pill"
                                    title={`${t('todo.ownerLabel', 'Assignee')}: @${row.ownerName}`}
                                  >
                                    <UserIcon size={10} />
                                    {`@${row.ownerName}`}
                                  </span>
                                  {row.askedByName ? (
                                    <span
                                      className="delegated-askedby-pill"
                                      title={`${t('todo.askedByLabel', 'Asked by')}: ${row.askedByName}`}
                                    >
                                      <ClockIcon size={10} />
                                      {row.askedByName}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                              <div className="delegated-task-actions">
                                <button
                                  type="button"
                                  className="btn-delegated-action"
                                  title={t(
                                    'todo.pushTo1on1Tooltip',
                                    'Add follow-up to 1-on-1 sync notes',
                                  )}
                                  onClick={() => callbacks.onPushTodoTo1on1(row.todoId)}
                                >
                                  <DocIcon size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-delegated-action"
                                  title={t(
                                    'todo.quickUpdateTooltip',
                                    'Log a quick status update or checkpoint',
                                  )}
                                  onClick={(e) => callbacks.onOpenQuickUpdate(row.todoId, e)}
                                >
                                  <MessageSquareIcon size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-delegated-action"
                                  title={t('todo.editTodoTooltip', 'Edit full task details')}
                                  onClick={() => callbacks.onOpenTodo(row.todoId)}
                                >
                                  <EditIcon size={12} />
                                </button>
                              </div>
                            </div>

                            <div className="delegated-lifecycle-col">
                              <div
                                className="delegated-date-chip"
                                title={t('todo.createdDateTooltip', 'Created date')}
                              >
                                <span className="date-lbl">{t('todo.createdShort', 'Cr:')}</span>
                                <span className="date-val">{row.createdDate?.slice(0, 10) || '—'}</span>
                              </div>
                              <div
                                className="delegated-date-chip"
                                title={t('todo.delegatedDateTooltip', 'Date delegated')}
                              >
                                <span className="date-lbl">{t('todo.delegatedShort', 'Del:')}</span>
                                <span className="date-val">{row.delegatedDate?.slice(0, 10)}</span>
                              </div>
                              {row.dueDate ? (
                                <div
                                  className={`delegated-date-chip ${row.isOverdue ? 'date-overdue' : 'date-due'}`}
                                  title={t('todo.dueDateTooltip', 'Expected return date')}
                                >
                                  <span className="date-lbl">{t('todo.dueShort', 'Due:')}</span>
                                  <span className="date-val">{row.dueDate}</span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-set-ret-date"
                                  title={t('todo.setDueDateTooltip', 'Set expected return date')}
                                  onClick={() => callbacks.onSetDelegatedReturnDate(row.todoId)}
                                >
                                  {`+ ${t('todo.setReturnDate', 'Due Date')}`}
                                </button>
                              )}
                            </div>

                            <div className="delegated-timeline-col">
                              <WeekGrid
                                weeks={gantt.weeks}
                                lines={lines}
                                title={t(
                                  'todo.ganttQuickSchedule',
                                  'Double-click to set due date for this week',
                                )}
                                onChooseWeek={(date) =>
                                  callbacks.onScheduleTodoAtDateFromGantt(row.todoId, date)
                                }
                              />

                              <div
                                className="delegated-today-marker-line"
                                style={{ left: `${gantt.todayPct.toFixed(2)}%` }}
                                title={t('todo.todayMarker', 'Today')}
                              >
                                <span className="delegated-today-marker-label">
                                  {t('todo.todayMarker', 'Today')}
                                </span>
                              </div>

                              <div
                                className={`delegated-gantt-bar-wrap ${barClass}`}
                                data-todo-id={row.todoId}
                                data-start-date={row.delegatedDate}
                                data-due-date={row.dueDate}
                                style={
                                  {
                                    left: `${row.barLeftPct.toFixed(2)}%`,
                                    width: `${row.barWidthPct.toFixed(2)}%`,
                                    '--bar-bg': row.quadrantColor || 'var(--accent)',
                                  } as React.CSSProperties
                                }
                                title={`${row.cleanTitle} (${
                                  row.isBounded
                                    ? row.isOverdue
                                      ? t('todo.overdue', 'Overdue')
                                      : t('todo.inProgress', 'In Progress')
                                    : `${row.daysDelegated}d waiting`
                                })`}
                                onMouseEnter={(e) => callbacks.onGanttHoverEnter(e, row.todoId)}
                                onMouseLeave={callbacks.onGanttHoverLeave}
                              >
                                <div
                                  className="gantt-resize-handle handle-start"
                                  data-handle="start"
                                  title={t(
                                    'todo.ganttResizeStartTooltip',
                                    'Drag to change start date',
                                  )}
                                />
                                <div className="delegated-bar-fill" />
                                <div className="delegated-bar-inner-label">
                                  <span className="bar-title-text">{row.cleanTitle}</span>
                                  <span className="bar-duration-badge">
                                    {row.isBounded
                                      ? row.isOverdue
                                        ? t('todo.overdue', 'Overdue')
                                        : `${row.durationDays}d`
                                      : `${row.daysDelegated}d`}
                                  </span>
                                </div>
                                {!row.isBounded ? (
                                  <div className="delegated-open-ended-arrow">➔</div>
                                ) : null}
                                <div
                                  className="gantt-resize-handle handle-end"
                                  data-handle="end"
                                  title={t(
                                    'todo.ganttResizeEndTooltip',
                                    'Drag to change due date / duration',
                                  )}
                                />
                              </div>

                              {row.milestoneFlags.map((flag) => {
                                const flagClass =
                                  flag.type === 'feedback_received'
                                    ? 'flag-feedback-received'
                                    : flag.type === 'awaiting_feedback'
                                      ? 'flag-awaiting-feedback'
                                      : flag.type === 'sync_meeting'
                                        ? 'flag-sync-meeting'
                                        : 'flag-update';
                                return (
                                  <div
                                    key={`${row.todoId}-flag-${flag.updateIndex}`}
                                    className={`delegated-flag-pin ${flagClass}`}
                                    style={{ left: `${flag.leftPct.toFixed(2)}%` }}
                                    title={`[${flag.date}] ${flag.type}: ${flag.text}`}
                                    onMouseEnter={(e) =>
                                      callbacks.onGanttMilestoneHoverEnter(
                                        e,
                                        row.todoId,
                                        flag.updateIndex,
                                      )
                                    }
                                    onMouseLeave={callbacks.onGanttHoverLeave}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      callbacks.onOpenTodo(row.todoId);
                                    }}
                                  >
                                    <span className="flag-icon">
                                      {renderMilestoneIcon(flag.type)}
                                    </span>
                                  </div>
                                );
                              })}

                              {row.latestUpdateText ? (
                                <div
                                  className="delegated-inline-status"
                                  style={{ left: `${row.inlineStatusLeftPct.toFixed(2)}%` }}
                                  title={row.latestUpdateText}
                                >
                                  {row.latestUpdateText}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
