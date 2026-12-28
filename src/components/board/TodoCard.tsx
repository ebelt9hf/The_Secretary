import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { TodoCardCallbacks, TodoCardData } from '../../types/secretary';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  ChecklistIcon,
  GitBranchIcon,
  LockIcon,
  MessageSquareIcon,
  RefreshIcon,
  StarIcon,
  UsersIcon,
} from '../ui/Icons';
import { TagChip } from '../ui/TagChip';

export interface TodoCardProps {
  card: TodoCardData;
  callbacks: TodoCardCallbacks;
}

/**
 * Reusable declarative Todo card used in Todos lanes, list views, and Eisenhower quadrant overlays.
 */
export function TodoCard({ card, callbacks }: TodoCardProps): React.ReactElement {
  const { t } = useI18n();

  const cardClasses = [
    'sl-card',
    'todo-board-card',
    card.isHighPriority ? 'todo-high-priority' : '',
    card.hasNextStep ? 'todo-commitment-ring' : '',
    card.isWip ? 'todo-board-card-wip' : '',
    card.isWontDo ? 'todo-board-card-wontdo' : '',
    card.isDone ? 'todo-board-card-done' : '',
    card.urgencyClass || '',
    card.isImportantManager ? 'todo-board-card-important' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const prioSuffix = (
    card.isDone ? 'done' : card.isWontDo ? 'wontdo' : card.isWip ? 'wip' : card.priority
  ).toLowerCase();

  const hasBadges = Boolean(
    card.workstreamName ||
      card.blockedByNames ||
      card.checklistText ||
      card.recurrenceFreq ||
      card.isImportantManager ||
      card.managerBadgeTooltip ||
      card.workSessionText ||
      card.meetingTitle ||
      card.pendingComm,
  );

  return (
    <div
      className={cardClasses}
      draggable
      data-todo-id={card.id}
      data-priority={card.priority}
      data-quadrant={card.quadrant}
      title={t('todo.clickToOpen', 'Click to open task')}
      onClick={() => callbacks.onOpenTodo(card.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        callbacks.onTodoContextMenu(e, card.id);
      }}
    >
      <div className="todo-card-header">
        <span className="grip-icon" aria-hidden="true">
          ⠿
        </span>
        <button
          type="button"
          className={`todo-star-toggle${card.isHighPriority ? ' starred' : ''}`}
          aria-label={t('todo.starPriority', 'Star priority')}
          aria-pressed={card.isHighPriority}
          title={t('todo.starPriority', 'Star priority')}
          onClick={(e) => {
            e.stopPropagation();
            callbacks.onToggleTodoStar(card.id);
          }}
        >
          {card.isHighPriority ? '★' : '☆'}
        </button>
        {card.rank ? <span className="todo-rank-badge">{`#${card.rank}`}</span> : null}
        {card.showPriorityBadge ? (
          <TagChip
            variant="priority"
            className={`sl-badge-${card.badgeKind} todo-priority-badge todo-priority-${prioSuffix}`}
            style={{ marginLeft: 'auto' }}
            label={card.badgeText}
          />
        ) : null}
      </div>

      <div className="todo-card-title">{card.title}</div>

      {hasBadges ? (
        <div style={{ marginTop: '0.2rem', display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
          {card.workstreamName ? (
            <TagChip
              variant="priority"
              className="todo-badge-workstream"
              icon={<GitBranchIcon size={11} />}
              label={card.workstreamName}
              tooltip={`${t('todo.workstreamLabel', 'Workstream')}: ${card.workstreamName}`}
            />
          ) : null}

          {card.blockedByNames ? (
            <TagChip
              variant="status"
              className="todo-badge-blocked"
              bg="rgba(239,68,68,0.15)"
              color="var(--color-danger-text)"
              style={{
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 'var(--radius-xs)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              icon={<LockIcon size={11} />}
              label={t('todo.blockedBy', 'Blocked')}
              tooltip={`${t('todo.blockedBadgeTitle', 'Blocked by unresolved prerequisites')}: ${card.blockedByNames}`}
            />
          ) : null}

          {card.checklistText ? (
            <TagChip
              variant="status"
              className="todo-badge-checklist"
              bg={card.checklistDone ? 'rgba(16,185,129,0.15)' : 'var(--card-border)'}
              color={card.checklistDone ? '#10b981' : 'var(--text-muted)'}
              style={{
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 'var(--radius-xs)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              icon={<ChecklistIcon size={11} />}
              label={card.checklistText}
              tooltip={`${t('todo.checklistProgress', 'Subtasks')}: ${card.checklistText}`}
            />
          ) : null}

          {card.recurrenceFreq ? (
            <TagChip
              variant="status"
              className="todo-badge-recurrence"
              bg="rgba(99,102,241,0.15)"
              color="var(--accent-text)"
              style={{
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 'var(--radius-xs)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              icon={<RefreshIcon size={11} />}
              label={card.recurrenceFreq}
              tooltip={`${t('todo.recurringTask', 'Recurring Task')} (${card.recurrenceFreq})`}
            />
          ) : null}

          {card.managerBadgeTooltip ? (
            <span className="todo-badge-manager" title={card.managerBadgeTooltip}>
              <StarIcon size={11} />
              <span>{t('todo.fromManager', 'Manager')}</span>
            </span>
          ) : null}

          {card.workSessionText ? (
            <span
              className="todo-badge-work-session"
              title={t('todo.workSessionScheduled', 'Work session scheduled')}
            >
              <CalendarIcon size={11} />
              <span>{card.workSessionText}</span>
            </span>
          ) : null}

          {card.meetingTitle ? (
            <span
              className="todo-badge-meeting"
              title={t('todo.meetingAssociated', 'Meeting associated')}
            >
              <UsersIcon size={11} />
              <span>{card.meetingTitle}</span>
            </span>
          ) : null}

          {card.pendingComm ? (
            <span
              className="todo-badge-pending-comm"
              title={t('todo.pendingCommunication', 'Pending communication')}
              onClick={(e) => e.stopPropagation()}
            >
              <MessageSquareIcon size={11} />
              <span>{t('todo.pendingCommunication', 'Pending Comm')}</span>
              <button
                type="button"
                className="btn-confirm-comm"
                title={t('todo.confirmCommunicated', 'Confirm communicated')}
                onClick={(e) => {
                  e.stopPropagation();
                  callbacks.onConfirmTodoAssignment(card.id);
                }}
              >
                <CheckIcon size={11} />
                <span>{t('todo.confirmCommunicated', 'Confirm')}</span>
              </button>
            </span>
          ) : null}
        </div>
      ) : null}

      {card.directReportOptions && card.directReportOptions.length > 0 ? (
        <div className="todo-urge-delegate-box" onClick={(e) => e.stopPropagation()}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangleIcon size={12} />
            <span>{`${t('todo.urgeDelegate', 'Urged to Delegate')}:`}</span>
          </span>
          <select
            id={`todo-delegate-select-${card.id}`}
            name={`todo-delegate-select-${card.id}`}
            className="todo-delegate-select"
            defaultValue=""
            title={t(
              'todo.assignToDirectReportTooltip',
              'Select a team member to delegate this task to',
            )}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              callbacks.onAssignTodoToDirectReport(card.id, e.target.value);
            }}
          >
            <option value="">{`-- ${t('todo.assignToDirectReport', 'Assign')} --`}</option>
            {card.directReportOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className={`todo-card-meta${card.metaText ? '' : ' empty'}`}>{card.metaText}</div>
      <div className={`todo-card-context${card.contextText ? '' : ' empty'}`}>
        {card.contextText}
      </div>
    </div>
  );
}
