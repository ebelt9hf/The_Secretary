import React, { useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { PortalSlot } from './PortalSlot';
import { NotesBoardView } from './board/NotesBoardView';
import type { NotesBoardViewState, WorkspaceBoardMode } from '../types/secretary';
import {
  setWorkspaceBoardModeStore,
  syncNotesBoardStore,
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

/**
 * React Workspace Board Host portaling into #swimlane-board.
 * Renders React NotesBoardView inside #notes-board-slot while keeping
 * #todos-board-slot as an isolated sibling host until Todos board migrates.
 */
export function WorkspaceBoardHost(): React.ReactElement {
  const boardState = useWorkspaceBoardState();
  const mode = boardState.mode;

  useLayoutEffect(() => {
    window.__secretaryWorkspaceBoardBridge = {
      setMode: setModeWithFlush,
      getHost: getBoardSlotHost,
      syncNotesBoard: syncNotesBoardWithFlush,
    };

    return () => {
      delete window.__secretaryWorkspaceBoardBridge;
    };
  }, []);

  return (
    <PortalSlot targetId="swimlane-board" clearOnMount>
      <>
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
        />
      </>
    </PortalSlot>
  );
}
