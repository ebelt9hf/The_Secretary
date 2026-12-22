import { createExternalStore } from './createExternalStore';
import type {
  AttachContextBridgeApi,
  RetroNoteEntry,
  RetroPlannerEvent,
  RetroTodoEntry,
} from '../types/secretary';

export type AttachContextTab = 'notes' | 'tasks' | 'events' | 'decisions';

export interface AttachContextPayload {
  tab?: AttachContextTab;
  searchQuery?: string;
  attachedNotes?: string[];
  attachedTasks?: string[];
  attachedEvents?: string[];
  notes?: RetroNoteEntry[];
  tasks?: RetroTodoEntry[];
  events?: RetroPlannerEvent[];
}

export interface AttachContextState {
  isOpen: boolean;
  openSeq: number;
  tab: AttachContextTab;
  searchQuery: string;
  attachedNotes: string[];
  attachedTasks: string[];
  attachedEvents: string[];
  notes: RetroNoteEntry[];
  tasks: RetroTodoEntry[];
  events: RetroPlannerEvent[];
}

const INITIAL_STATE: AttachContextState = {
  isOpen: false,
  openSeq: 0,
  tab: 'notes',
  searchQuery: '',
  attachedNotes: [],
  attachedTasks: [],
  attachedEvents: [],
  notes: [],
  tasks: [],
  events: [],
};

const store = createExternalStore<AttachContextState>({ ...INITIAL_STATE });
let nextSeq = 1;

export function openAttachContextModal(payload: AttachContextPayload = {}): void {
  store.setState((prev) => ({
    isOpen: true,
    openSeq: nextSeq++,
    tab: payload.tab || 'notes',
    searchQuery: payload.searchQuery ?? '',
    attachedNotes: Array.isArray(payload.attachedNotes) ? [...payload.attachedNotes] : [],
    attachedTasks: Array.isArray(payload.attachedTasks) ? [...payload.attachedTasks] : [],
    attachedEvents: Array.isArray(payload.attachedEvents) ? [...payload.attachedEvents] : [],
    notes: Array.isArray(payload.notes) ? payload.notes : prev.notes,
    tasks: Array.isArray(payload.tasks) ? payload.tasks : prev.tasks,
    events: Array.isArray(payload.events) ? payload.events : prev.events,
  }));
}

export function updateAttachContextState(partial: AttachContextPayload): void {
  store.patchState({
    ...(partial.tab !== undefined ? { tab: partial.tab } : {}),
    ...(partial.searchQuery !== undefined ? { searchQuery: partial.searchQuery } : {}),
    ...(Array.isArray(partial.attachedNotes) ? { attachedNotes: [...partial.attachedNotes] } : {}),
    ...(Array.isArray(partial.attachedTasks) ? { attachedTasks: [...partial.attachedTasks] } : {}),
    ...(Array.isArray(partial.attachedEvents) ? { attachedEvents: [...partial.attachedEvents] } : {}),
    ...(Array.isArray(partial.notes) ? { notes: partial.notes } : {}),
    ...(Array.isArray(partial.tasks) ? { tasks: partial.tasks } : {}),
    ...(Array.isArray(partial.events) ? { events: partial.events } : {}),
  });
}

export function closeAttachContextModal(): void {
  if (!store.getState().isOpen) return;
  store.patchState({ isOpen: false });
}

export function resetAttachContextStore(): void {
  store.setState({ ...INITIAL_STATE });
}

export const useAttachContextState = store.useStore;

export const attachContextStoreBridge: AttachContextBridgeApi = {
  open: openAttachContextModal,
  update: updateAttachContextState,
  close: closeAttachContextModal,
};
