import { useSyncExternalStore } from 'react';
import type { NoteEditorHost } from '../types/secretary';

let currentHost: NoteEditorHost = 'overlay';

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

export function resetNoteEditorHostStore(): void {
  currentHost = 'overlay';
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
