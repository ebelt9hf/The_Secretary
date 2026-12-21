import { useSyncExternalStore } from 'react';
import type {
  NotesBreadcrumbBarState,
  NotesScrollHudState,
  NotesWorkstreamBarState,
} from '../types/secretary';

export interface NotesChromeState {
  workstreamBar: NotesWorkstreamBarState;
  breadcrumbBar: NotesBreadcrumbBarState;
  scrollHud: NotesScrollHudState;
}

const DEFAULT_STATE: NotesChromeState = {
  workstreamBar: {
    visible: false,
    workstreams: [],
    activeWorkstream: null,
  },
  breadcrumbBar: {
    visible: false,
    activeGroup: null,
    groupColorText: null,
    activeFilterValue: null,
    readerTargetValue: null,
  },
  scrollHud: {
    visible: false,
    active: false,
    label: '',
    isToday: false,
    topPos: null,
  },
};

let state: NotesChromeState = {
  workstreamBar: { ...DEFAULT_STATE.workstreamBar },
  breadcrumbBar: { ...DEFAULT_STATE.breadcrumbBar },
  scrollHud: { ...DEFAULT_STATE.scrollHud },
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncWorkstreamBarStore(next: NotesWorkstreamBarState): void {
  state = {
    ...state,
    workstreamBar: {
      visible: Boolean(next.visible),
      workstreams: Array.isArray(next.workstreams) ? [...next.workstreams] : [],
      activeWorkstream: next.activeWorkstream ?? null,
    },
  };
  notify();
}

export function syncBreadcrumbBarStore(next: NotesBreadcrumbBarState): void {
  state = {
    ...state,
    breadcrumbBar: {
      visible: Boolean(next.visible),
      activeGroup: next.activeGroup ?? null,
      groupColorText: next.groupColorText ?? null,
      activeFilterValue: next.activeFilterValue ?? null,
      readerTargetValue: next.readerTargetValue ?? null,
    },
  };
  notify();
}

export function syncScrollHudStore(next: NotesScrollHudState): void {
  state = {
    ...state,
    scrollHud: {
      visible: Boolean(next.visible),
      active: Boolean(next.active),
      label: String(next.label || ''),
      isToday: Boolean(next.isToday),
      // Without a new position it stays where it is, so that it does not jump while it fades out
      topPos: typeof next.topPos === 'number' ? next.topPos : state.scrollHud.topPos,
    },
  };
  notify();
}

export function resetNotesChromeStore(): void {
  state = {
    workstreamBar: { ...DEFAULT_STATE.workstreamBar },
    breadcrumbBar: { ...DEFAULT_STATE.breadcrumbBar },
    scrollHud: { ...DEFAULT_STATE.scrollHud },
  };
  notify();
}

export function useNotesChromeState(): NotesChromeState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
