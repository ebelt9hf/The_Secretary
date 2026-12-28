import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<NotesChromeState>({
  workstreamBar: { ...DEFAULT_STATE.workstreamBar },
  breadcrumbBar: { ...DEFAULT_STATE.breadcrumbBar },
  scrollHud: { ...DEFAULT_STATE.scrollHud },
});

export function syncWorkstreamBarStore(next: NotesWorkstreamBarState): void {
  store.patchState({
    workstreamBar: {
      visible: Boolean(next.visible),
      workstreams: Array.isArray(next.workstreams) ? [...next.workstreams] : [],
      activeWorkstream: next.activeWorkstream ?? null,
    },
  });
}

export function syncBreadcrumbBarStore(next: NotesBreadcrumbBarState): void {
  store.patchState({
    breadcrumbBar: {
      visible: Boolean(next.visible),
      activeGroup: next.activeGroup ?? null,
      groupColorText: next.groupColorText ?? null,
      activeFilterValue: next.activeFilterValue ?? null,
      readerTargetValue: next.readerTargetValue ?? null,
    },
  });
}

export function syncScrollHudStore(next: NotesScrollHudState): void {
  store.setState((prev) => ({
    ...prev,
    scrollHud: {
      visible: Boolean(next.visible),
      active: Boolean(next.active),
      label: String(next.label || ''),
      isToday: Boolean(next.isToday),
      // Without a new position it stays where it is, so that it does not jump while it fades out
      topPos: typeof next.topPos === 'number' ? next.topPos : prev.scrollHud.topPos,
    },
  }));
}

let notesScrollHudEl: HTMLElement | null = null;

export function registerNotesScrollHudElement(el: HTMLElement | null): void {
  notesScrollHudEl = el;
}

export function getNotesScrollHudElement(): HTMLElement | null {
  return notesScrollHudEl;
}

export function resetNotesChromeStore(): void {
  notesScrollHudEl = null;
  store.setState({
    workstreamBar: { ...DEFAULT_STATE.workstreamBar },
    breadcrumbBar: { ...DEFAULT_STATE.breadcrumbBar },
    scrollHud: { ...DEFAULT_STATE.scrollHud },
  });
}

export const useNotesChromeState = store.useStore;
