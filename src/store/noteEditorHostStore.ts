import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  NestedNoteState,
  NoteEditorAiControlsState,
  NoteEditorBridgeApi,
  NoteEditorHost,
  NoteImageStripItem,
} from '../types/secretary';

const DEFAULT_AI_CONTROLS: NoteEditorAiControlsState = {
  synced: false,
  actionState: 'idle',
  llmEnabled: true,
};

const DEFAULT_NESTED_NOTE: NestedNoteState = {
  visible: false,
  loading: false,
  path: null,
  title: '',
  tags: [],
  bodyHtml: '',
};

export interface NoteImageStripState {
  synced: boolean;
  items: NoteImageStripItem[];
}

const DEFAULT_IMAGE_STRIP: NoteImageStripState = {
  synced: false,
  items: [],
};

let currentHost: NoteEditorHost = 'overlay';
let aiControlsState: NoteEditorAiControlsState = { ...DEFAULT_AI_CONTROLS };
let nestedNoteState: NestedNoteState = { ...DEFAULT_NESTED_NOTE };
let imageStripState: NoteImageStripState = { ...DEFAULT_IMAGE_STRIP };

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

export function setNestedNoteState(next: NestedNoteState): void {
  nestedNoteState = {
    ...next,
    tags: Array.isArray(next.tags) ? [...next.tags] : [],
  };
  emit();
}

export function setNoteImageStripItems(items: NoteImageStripItem[]): void {
  imageStripState = {
    synced: true,
    items: Array.isArray(items) ? [...items] : [],
  };
  emit();
}

export function resetNoteEditorHostStore(): void {
  currentHost = 'overlay';
  aiControlsState = { ...DEFAULT_AI_CONTROLS };
  nestedNoteState = { ...DEFAULT_NESTED_NOTE };
  imageStripState = { ...DEFAULT_IMAGE_STRIP };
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

export function useNestedNoteState(): NestedNoteState {
  return useSyncExternalStore(
    subscribe,
    () => nestedNoteState,
    () => nestedNoteState,
  );
}

export function useNoteImageStrip(): NoteImageStripState {
  return useSyncExternalStore(
    subscribe,
    () => imageStripState,
    () => imageStripState,
  );
}

export const noteEditorStoreBridge: NoteEditorBridgeApi = {
  setHost: (nextHost: NoteEditorHost) => {
    try {
      flushSync(() => {
        setNoteEditorHost(nextHost);
      });
    } catch {
      setNoteEditorHost(nextHost);
    }
  },
  getHost: getNoteEditorHost,
  syncAiControls: setNoteEditorAiControls,
  syncNestedNote: setNestedNoteState,
  syncImageStrip: setNoteImageStripItems,
  flush: () => {
    try {
      flushSync(() => {});
    } catch {
      // ignore when called inside an active render/effect
    }
  },
};
