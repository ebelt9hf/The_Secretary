import { useSyncExternalStore } from 'react';
import type { WorkspaceBoardMode } from '../types/secretary';

let currentMode: WorkspaceBoardMode = 'notes';
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setWorkspaceBoardModeStore(mode: WorkspaceBoardMode): void {
  if (currentMode === mode) return;
  currentMode = mode;
  notify();
}

export function resetWorkspaceBoardStore(): void {
  currentMode = 'notes';
  notify();
}

export function useWorkspaceBoardMode(): WorkspaceBoardMode {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => currentMode,
    () => currentMode,
  );
}
