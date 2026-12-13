import React, { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type {
  PlannerAutoBalanceAssignment,
  PlannerAutoBalanceLimit,
  PlannerAutoBalanceOpenPayload,
  PlannerAutoBalanceScope,
} from '../../types/secretary';
import { CalendarIcon, CloseIcon, ScaleIcon } from '../ui/Icons';

interface PlannerAutoBalanceModalProps {
  payload: PlannerAutoBalanceOpenPayload & { requestId: number };
  onClose: () => void;
}

function getSelectedIdsForLimit(
  candidates: PlannerAutoBalanceOpenPayload['candidates'],
  limit: Exclude<PlannerAutoBalanceLimit, 'custom'>,
): string[] {
  if (limit === 'top3') {
    return candidates.slice(0, 3).map((c) => c.id);
  }
  if (limit === 'top5') {
    return candidates.slice(0, 5).map((c) => c.id);
  }
  if (limit === 'q1q2') {
    return candidates.filter((c) => c.quadrant === 'Q1' || c.quadrant === 'Q2').map((c) => c.id);
  }
  return candidates.map((c) => c.id);
}

/**
 * Interactive Auto-Balance scheduling preview and confirmation modal.
 */
export function PlannerAutoBalanceModal({
  payload,
  onClose,
}: PlannerAutoBalanceModalProps): React.ReactElement {
  const { t } = useI18n();
  const [scope, setScope] = useState<PlannerAutoBalanceScope>(payload.initialScope);
  const [limit, setLimit] = useState<PlannerAutoBalanceLimit>(payload.initialLimit);
  const [meetingBufferEnabled, setMeetingBufferEnabled] = useState<boolean>(
    payload.initialBufferEnabled,
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(payload.initialSelectedIds);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  useEffect(() => {
    setScope(payload.initialScope);
    setLimit(payload.initialLimit);
    setMeetingBufferEnabled(payload.initialBufferEnabled);
    setSelectedIds(payload.initialSelectedIds);
    setIsApplying(false);
  }, [payload]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const simulatedAssignments = useMemo(
    () => payload.simulate({ scope, selectedIds, meetingBufferEnabled }),
    [payload, scope, selectedIds, meetingBufferEnabled],
  );

  const assignmentMap = useMemo(() => {
    const map = new Map<string, PlannerAutoBalanceAssignment>();
    simulatedAssignments.forEach((a) => map.set(a.todoId, a));
    return map;
  }, [simulatedAssignments]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const fitCount = simulatedAssignments.length;

  const limitTooltip = t(
    'planner.autoBalanceLimitTooltip',
    'Select this preset group of priority tasks',
  );

  const handleApply = async (): Promise<void> => {
    if (fitCount === 0 || isApplying) return;
    setIsApplying(true);
    onClose();
    try {
      await payload.onApply({ scope, selectedIds, meetingBufferEnabled });
    } catch (err) {
      console.warn('[PlannerAutoBalanceModal] apply failed:', err);
    }
  };

  return (
    <div
      id="planner-autobalance-modal"
      className="planner-modal-overlay"
      data-react-planner-autobalance="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('planner.autoBalanceTitle', 'Auto-Balance Schedule')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="planner-autobalance-card" onClick={(event) => event.stopPropagation()}>
        <div className="planner-autobalance-header">
          <div className="planner-autobalance-title-wrap">
            <span className="planner-autobalance-header-icon">
              <ScaleIcon size={18} />
            </span>
            <h3 className="planner-autobalance-title">
              {t('planner.autoBalanceTitle', 'Auto-Balance Schedule')}
            </h3>
          </div>
          <button
            type="button"
            className="planner-modal-close"
            id="autobalance-modal-close"
            title={t('common.closeTooltip', 'Close dialog')}
            aria-label={t('common.closeTooltip', 'Close dialog')}
            onClick={onClose}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="planner-autobalance-body">
          <div className="planner-autobalance-section">
            <div className="planner-autobalance-section-label">
              {t('planner.autoBalanceScope', 'Schedule Scope')}
            </div>
            <div
              className="planner-autobalance-pill-group"
              role="group"
              aria-label={t('planner.autoBalanceScope', 'Schedule Scope')}
            >
              <button
                type="button"
                className={`planner-autobalance-pill${scope === 'today' ? ' active' : ''}`}
                data-scope="today"
                title={t(
                  'planner.autoBalanceScopeTodayTooltip',
                  'Schedule tasks into remaining free slots today',
                )}
                onClick={() => setScope('today')}
              >
                {payload.todayHasRemainingHours
                  ? t('planner.autoBalanceScopeToday', 'Today')
                  : t('planner.nextWorkingDay', 'Next Day')}
              </button>
              <button
                type="button"
                className={`planner-autobalance-pill${scope === 'next3days' ? ' active' : ''}`}
                data-scope="next3days"
                title={t(
                  'planner.autoBalanceScopeNext3DaysTooltip',
                  'Schedule tasks across the next 3 working days',
                )}
                onClick={() => setScope('next3days')}
              >
                {t('planner.autoBalanceScopeNext3Days', 'Next 3 Days')}
              </button>
              <button
                type="button"
                className={`planner-autobalance-pill${scope === 'week' ? ' active' : ''}`}
                data-scope="week"
                title={t(
                  'planner.autoBalanceScopeWeekTooltip',
                  'Schedule tasks across the rest of the visible week',
                )}
                onClick={() => setScope('week')}
              >
                {t('planner.autoBalanceScopeWeek', 'Rest of Week')}
              </button>
            </div>
          </div>

          <div className="planner-autobalance-controls-row">
            <div className="planner-autobalance-section" style={{ marginBottom: 0 }}>
              <div className="planner-autobalance-section-label">
                {t('planner.autoBalanceLimit', 'Tasks to Plan')}
              </div>
              <div
                className="planner-autobalance-pill-group"
                role="group"
                aria-label={t('planner.autoBalanceLimit', 'Tasks to Plan')}
              >
                {(
                  [
                    { id: 'top3', key: 'planner.autoBalanceTop3', fallback: 'Top 3' },
                    { id: 'top5', key: 'planner.autoBalanceTop5', fallback: 'Top 5' },
                    { id: 'q1q2', key: 'planner.autoBalanceQ1Q2', fallback: 'Urgent (Q1/Q2)' },
                    { id: 'all', key: 'planner.autoBalanceAll', fallback: 'All' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`planner-autobalance-pill${limit === preset.id ? ' active' : ''}`}
                    data-limit={preset.id}
                    title={limitTooltip}
                    onClick={() => {
                      setLimit(preset.id);
                      setSelectedIds(getSelectedIdsForLimit(payload.candidates, preset.id));
                    }}
                  >
                    {t(preset.key, preset.fallback)}
                  </button>
                ))}
              </div>
            </div>

            <label
              htmlFor="autobalance-buffer-cb"
              className="planner-autobalance-buffer-toggle"
              title={t(
                'planner.autoBalanceMeetingBufferTooltip',
                'Reserve 30% buffer in free time for unexpected meetings and calls',
              )}
            >
              <input
                type="checkbox"
                id="autobalance-buffer-cb"
                name="autobalance-buffer-cb"
                checked={meetingBufferEnabled}
                onChange={(event) => setMeetingBufferEnabled(event.target.checked)}
              />
              <span className="planner-autobalance-buffer-text">
                {t('planner.autoBalanceMeetingBuffer', 'Leave room for meetings')}
              </span>
            </label>
          </div>

          <div className="planner-autobalance-preview-section">
            <div className="planner-autobalance-preview-header">
              <span className="planner-autobalance-preview-title">
                {t('planner.autoBalancePreviewHeading', 'Proposed Schedule')}
              </span>
              <span className="planner-autobalance-count-badge">
                {fitCount} / {payload.candidates.length}
              </span>
            </div>

            <div className="planner-autobalance-list" id="autobalance-items-list">
              {payload.candidates.length === 0 ? (
                <div className="planner-autobalance-empty">
                  {t('planner.autoBalanceNoTasks', 'No actionable backlog tasks available to schedule.')}
                </div>
              ) : (
                payload.candidates.map((todo) => {
                  const isChecked = selectedSet.has(todo.id);
                  const assignment = assignmentMap.get(todo.id);
                  const cbId = `autobalance-task-${todo.id}`;
                  return (
                    <div
                      key={todo.id}
                      className={`planner-autobalance-item${isChecked ? ' is-selected' : ''}${
                        assignment ? ' has-slot' : ' no-slot'
                      }`}
                    >
                      <label
                        htmlFor={cbId}
                        className="planner-autobalance-item-left"
                        title={
                          isChecked
                            ? t('planner.uncheckTaskTooltip', 'Deselect this task from scheduling')
                            : t('planner.checkTaskTooltip', 'Select this task for scheduling')
                        }
                      >
                        <input
                          type="checkbox"
                          id={cbId}
                          name={cbId}
                          className="autobalance-task-cb"
                          data-todoid={todo.id}
                          checked={isChecked}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setLimit('custom');
                            setSelectedIds((prev) =>
                              checked
                                ? prev.includes(todo.id)
                                  ? prev
                                  : [...prev, todo.id]
                                : prev.filter((id) => id !== todo.id),
                            );
                          }}
                        />
                        <span
                          className="planner-autobalance-quad-tag"
                          style={{
                            backgroundColor: `${todo.quadColor}22`,
                            color: todo.quadColor,
                            borderColor: `${todo.quadColor}55`,
                          }}
                        >
                          {todo.quadrant}
                        </span>
                        <div className="planner-autobalance-item-info">
                          <span className="planner-autobalance-item-title">{todo.title}</span>
                          <span className="planner-autobalance-item-dur">
                            {todo.durationMins}m
                          </span>
                        </div>
                      </label>

                      <div className="planner-autobalance-slot-badge">
                        {assignment ? (
                          <span
                            className="planner-autobalance-slot-time"
                            title={`${assignment.date} ${assignment.startTime} – ${assignment.endTime}`}
                          >
                            <CalendarIcon size={11} style={{ marginRight: '3px', verticalAlign: 'middle' }} />
                            {assignment.date === payload.todayStr
                              ? t('planner.autoBalanceScopeToday', 'Today')
                              : assignment.date}{' '}
                            {assignment.startTime} – {assignment.endTime}
                          </span>
                        ) : (
                          <span
                            className="planner-autobalance-slot-none"
                            title={t(
                              'planner.autoBalanceNoSlots',
                              'No free time slots available in this period.',
                            )}
                          >
                            {t('planner.autoBalanceNoSlots', 'No free slot')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="planner-autobalance-footer">
          <button
            type="button"
            className="btn btn-secondary"
            id="autobalance-cancel-btn"
            title={t('common.cancelTooltip', 'Cancel this dialog and discard unsaved changes')}
            onClick={onClose}
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            id="autobalance-apply-btn"
            disabled={fitCount === 0 || isApplying}
            title={t(
              'planner.autoBalanceApplyTooltip',
              'Create scheduled work blocks for the {count} fitting tasks',
              { count: fitCount },
            )}
            onClick={() => {
              void handleApply();
            }}
          >
            {t('planner.autoBalanceApply', 'Plan {count} Tasks', { count: fitCount })}
          </button>
        </div>
      </div>
    </div>
  );
}
