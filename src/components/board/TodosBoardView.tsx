import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { TodosBoardViewState } from '../../types/secretary';
import { DelegatedGanttView } from './DelegatedGanttView';
import { EisenhowerMatrixView } from './EisenhowerMatrixView';
import { TodosKanbanView } from './TodosKanbanView';

export interface TodosBoardViewProps {
  state: TodosBoardViewState;
}

/**
 * React Todos & Eisenhower Matrix Board host rendered inside #todos-board-slot.
 */
export function TodosBoardView({ state }: TodosBoardViewProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      className="react-todos-board-host"
      data-react-todos-board="true"
      data-todos-render-key={state.renderKey}
      style={{ width: '100%' }}
    >
      <div className="eisenhower-container">
        <EisenhowerMatrixView state={state} />
        {state.doneLane.visible ? (
          <TodosKanbanView
            laneId="todo-Done"
            priority="Done"
            title={t('todo.doneSectionTitle', 'Completed Tasks')}
            collapsed={state.doneLane.collapsed}
            cards={state.doneLane.cards}
            callbacks={state.callbacks}
            onToggleLane={state.callbacks.onToggleLane}
          />
        ) : null}
        <DelegatedGanttView gantt={state.gantt} callbacks={state.callbacks} />
      </div>
    </div>
  );
}
