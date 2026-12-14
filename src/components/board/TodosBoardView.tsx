import React from 'react';
import type { TodosBoardViewState } from '../../types/secretary';

export interface TodosBoardViewProps {
  state: TodosBoardViewState;
}

/**
 * React Todos & Eisenhower Matrix Board host rendered inside #todos-board-slot.
 */
export function TodosBoardView({ state }: TodosBoardViewProps): React.ReactElement {
  return (
    <div
      className="react-todos-board-host"
      data-react-todos-board="true"
      data-todos-render-key={state.renderKey}
      style={{ width: '100%' }}
      dangerouslySetInnerHTML={{ __html: state.html }}
    />
  );
}
