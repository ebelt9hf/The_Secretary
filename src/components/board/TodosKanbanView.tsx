import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { TodoCardCallbacks, TodoCardData } from '../../types/secretary';
import { TodosListView } from './TodosListView';

export interface TodosKanbanViewProps {
  laneId: string;
  priority: string;
  title: string;
  collapsed: boolean;
  cards: TodoCardData[];
  callbacks: TodoCardCallbacks;
  onToggleLane: (laneId: string) => void;
}

/**
 * Collapsible Kanban/swimlane container for Todo cards (e.g. Completed Tasks lane).
 */
export function TodosKanbanView({
  laneId,
  priority,
  title,
  collapsed,
  cards,
  callbacks,
  onToggleLane,
}: TodosKanbanViewProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      className={`sl-lane todo-board-lane todo-board-lane-done${collapsed ? ' collapsed' : ''}`}
      data-lane={laneId}
      data-priority={priority}
      style={
        {
          '--todo-lane-bg': 'var(--card-bg-alt)',
          '--todo-lane-border': 'var(--card-border)',
          '--todo-lane-accent': 'var(--text-muted)',
          marginTop: '0.75rem',
        } as React.CSSProperties
      }
      onClick={collapsed ? () => onToggleLane(laneId) : undefined}
    >
      <div
        className="sl-lane-header"
        onClick={(e) => {
          e.stopPropagation();
          onToggleLane(laneId);
        }}
        title={t('todo.clickToCollapse', 'Collapse or expand lane')}
      >
        <span className="sl-lane-swatch" style={{ background: 'var(--text-muted)' }} />
        <span className="sl-lane-name">{title}</span>
        <span className="sl-lane-count">{`(${cards.length})`}</span>
        <span className={`sl-lane-toggle-icon${collapsed ? ' collapsed' : ''}`} />
      </div>
      {!collapsed ? (
        <div className="sl-cards todo-lane-cards" data-priority={priority}>
          <TodosListView cards={cards} callbacks={callbacks} />
        </div>
      ) : null}
    </div>
  );
}
