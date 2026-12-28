import React from 'react';
import { useActiveTab } from '../store/navigationStore';
import { NotesBoardView } from './board/NotesBoardView';
import { TodosBoardView } from './board/TodosBoardView';
import {
  registerNotesBoardSlotElement,
  registerSwimlaneBoardElement,
  registerTodosBoardSlotElement,
  useWorkspaceBoardState,
} from '../store/workspaceBoardStore';

/**
 * React Workspace Board Host portaling into #swimlane-board.
 * Renders React NotesBoardView inside #notes-board-slot and TodosBoardView
 * inside #todos-board-slot across isolated sibling slots.
 */
export function WorkspaceBoardHost(): React.ReactElement {
  const activeTab = useActiveTab();
  const boardState = useWorkspaceBoardState();
  const mode = boardState.mode;
  const hasMaximized =
    mode === 'notes' &&
    boardState.notesBoard?.kind === 'lanes' &&
    boardState.notesBoard.lanes.some((lane) => lane.isMax);

  return (
    <div
      id="swimlane-board"
      ref={registerSwimlaneBoardElement}
      className={hasMaximized ? 'has-maximized' : undefined}
      style={{
        display: activeTab === 'notes' || activeTab === 'todos' ? 'flex' : 'none',
        flexDirection: 'column',
        gap: '0.6rem',
        padding: '1rem',
        width: '100%',
      }}
    >
      <div
        ref={registerNotesBoardSlotElement}
        id="notes-board-slot"
          data-react-workspace-board="true"
          data-board-slot="notes"
          data-active={mode === 'notes' ? 'true' : 'false'}
          style={{
            display: mode === 'notes' ? 'flex' : 'none',
            flexDirection: 'column',
            gap: '0.6rem',
            width: '100%',
          }}
        >
          {boardState.notesBoard ? <NotesBoardView state={boardState.notesBoard} /> : null}
        </div>
        <div
          ref={registerTodosBoardSlotElement}
          id="todos-board-slot"
          data-react-workspace-board="true"
          data-board-slot="todos"
          data-active={mode === 'todos' ? 'true' : 'false'}
          style={{
            display: mode === 'todos' ? 'flex' : 'none',
            flexDirection: 'column',
            gap: '0.6rem',
            width: '100%',
          }}
        >
        {boardState.todosBoard ? <TodosBoardView state={boardState.todosBoard} /> : null}
      </div>
    </div>
  );
}
