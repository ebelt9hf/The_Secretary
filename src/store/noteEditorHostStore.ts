import { useSyncExternalStore } from 'react';
import type { NoteEditorAiControlsState, NoteEditorHost } from '../types/secretary';

const DEFAULT_AI_CONTROLS: NoteEditorAiControlsState = {
  synced: false,
  actionState: 'idle',
  llmEnabled: true,
};

let currentHost: NoteEditorHost = 'overlay';
let aiControlsState: NoteEditorAiControlsState = { ...DEFAULT_AI_CONTROLS };

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getNoteEditorHost(): NoteEditorHost {
  return currentHost;
}

export function setNoteEditorHost(nextHost: NoteEditorHost): void {
  if (currentHost === nextHost) return;
  currentHost = nextHost;
  emit();
}

export function setNoteEditorAiControls(next: NoteEditorAiControlsState): void {
  aiControlsState = {
    synced: next.synced,
    actionState: next.actionState,
    llmEnabled: next.llmEnabled,
    showAnalyze: next.showAnalyze !== undefined ? next.showAnalyze : aiControlsState.showAnalyze,
    showRefactor: next.showRefactor !== undefined ? next.showRefactor : aiControlsState.showRefactor,
    showSummary: next.showSummary !== undefined ? next.showSummary : aiControlsState.showSummary,
  };
  emit();
}

export function resetNoteEditorHostStore(): void {
  currentHost = 'overlay';
  aiControlsState = { ...DEFAULT_AI_CONTROLS };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNoteEditorHost(): NoteEditorHost {
  return useSyncExternalStore(subscribe, getNoteEditorHost, getNoteEditorHost);
}

export function useNoteEditorAiControls(): NoteEditorAiControlsState {
  return useSyncExternalStore(
    subscribe,
    () => aiControlsState,
    () => aiControlsState,
  );
}
