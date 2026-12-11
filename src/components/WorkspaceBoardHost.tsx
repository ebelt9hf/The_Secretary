import React, { useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { PortalSlot } from './PortalSlot';
import type { WorkspaceBoardMode } from '../types/secretary';
import {
  setWorkspaceBoardModeStore,
  useWorkspaceBoardMode,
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

/**
 * React Workspace Board Host portaling into #swimlane-board.
 * Maintains two clean childless leaf slots (#notes-board-slot and #todos-board-slot)
 * so Notes and Todos boards never wipe each other's DOM or collide with React reconciliation.
 */
export function WorkspaceBoardHost(): React.ReactElement {
  const mode = useWorkspaceBoardMode();

  useLayoutEffect(() => {
    window.__secretaryWorkspaceBoardBridge = {
      setMode: setModeWithFlush,
      getHost: getBoardSlotHost,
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
        />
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
