import React, { useCallback, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { NotesBoardView } from './board/NotesBoardView';
import { TodosBoardView } from './board/TodosBoardView';
import type {
  NotesBoardViewState,
  TodosBoardViewState,
  WorkspaceBoardMode,
} from '../types/secretary';
import {
  setWorkspaceBoardModeStore,
  syncNotesBoardStore,
  syncTodosBoardStore,
  useWorkspaceBoardState,
} from '../store/workspaceBoardStore';

function getBoardSlotHost(mode: WorkspaceBoardMode): HTMLElement | null {
  return document.getElementById(mode === 'todos' ? 'todos-board-slot' : 'notes-board-slot');
}

function setModeWithFlush(mode: WorkspaceBoardMode): HTMLElement | null {
  try {
    flushSync(() => {
      setWorkspaceBoardModeStore(mode);
    });
  } catch {
    setWorkspaceBoardModeStore(mode);
  }
  return getBoardSlotHost(mode);
}

function syncNotesBoardWithFlush(next: NotesBoardViewState | null): HTMLElement | null {
  const host = getBoardSlotHost('notes');
  if (host && host.getAttribute('data-react-notes-populated') !== 'true') {
    host.innerHTML = '';
    host.setAttribute('data-react-notes-populated', 'true');
  }
  try {
    flushSync(() => {
      syncNotesBoardStore(next);
    });
  } catch {
    syncNotesBoardStore(next);
  }
  return getBoardSlotHost('notes');
}

function syncTodosBoardWithFlush(next: TodosBoardViewState | null): HTMLElement | null {
  const host = getBoardSlotHost('todos');
  if (host && host.getAttribute('data-react-todos-populated') !== 'true') {
    host.innerHTML = '';
    host.setAttribute('data-react-todos-populated', 'true');
  }
  try {
    flushSync(() => {
      syncTodosBoardStore(next);
    });
  } catch {
    syncTodosBoardStore(next);
  }
  return getBoardSlotHost('todos');
}

/**
 * React Workspace Board Host portaling into #swimlane-board.
 * Renders React NotesBoardView inside #notes-board-slot and TodosBoardView
 * inside #todos-board-slot across isolated sibling slots.
 */
export function WorkspaceBoardHost(): React.ReactElement {
  const boardState = useWorkspaceBoardState();
  const mode = boardState.mode;

  useLayoutEffect(() => {
    window.__secretaryWorkspaceBoardBridge = {
      setMode: setModeWithFlush,
      getHost: getBoardSlotHost,
      syncNotesBoard: syncNotesBoardWithFlush,
      syncTodosBoard: syncTodosBoardWithFlush,
    };

    return () => {
      delete window.__secretaryWorkspaceBoardBridge;
    };
  }, []);

  const initBoardHost = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.dataset.reactBoardHostInit) return;
    el.dataset.reactBoardHostInit = '1';
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.gap = '.6rem';
    el.style.padding = '1rem';
    el.style.width = '100%';
  }, []);

  return (
    <div id="swimlane-board" ref={initBoardHost}>
      <div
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
