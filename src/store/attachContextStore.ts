import { useSyncExternalStore } from 'react';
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

let currentState: AttachContextState = { ...INITIAL_STATE };
let nextSeq = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openAttachContextModal(payload: AttachContextPayload = {}): void {
  currentState = {
    isOpen: true,
    openSeq: nextSeq++,
    tab: payload.tab || 'notes',
    searchQuery: payload.searchQuery ?? '',
    attachedNotes: Array.isArray(payload.attachedNotes) ? [...payload.attachedNotes] : [],
    attachedTasks: Array.isArray(payload.attachedTasks) ? [...payload.attachedTasks] : [],
    attachedEvents: Array.isArray(payload.attachedEvents) ? [...payload.attachedEvents] : [],
    notes: Array.isArray(payload.notes) ? payload.notes : currentState.notes,
    tasks: Array.isArray(payload.tasks) ? payload.tasks : currentState.tasks,
    events: Array.isArray(payload.events) ? payload.events : currentState.events,
  };
  emit();
}

export function updateAttachContextState(partial: AttachContextPayload): void {
  currentState = {
    ...currentState,
    ...(partial.tab !== undefined ? { tab: partial.tab } : {}),
    ...(partial.searchQuery !== undefined ? { searchQuery: partial.searchQuery } : {}),
    ...(Array.isArray(partial.attachedNotes) ? { attachedNotes: [...partial.attachedNotes] } : {}),
    ...(Array.isArray(partial.attachedTasks) ? { attachedTasks: [...partial.attachedTasks] } : {}),
    ...(Array.isArray(partial.attachedEvents) ? { attachedEvents: [...partial.attachedEvents] } : {}),
    ...(Array.isArray(partial.notes) ? { notes: partial.notes } : {}),
    ...(Array.isArray(partial.tasks) ? { tasks: partial.tasks } : {}),
    ...(Array.isArray(partial.events) ? { events: partial.events } : {}),
  };
  emit();
}

export function closeAttachContextModal(): void {
  if (!currentState.isOpen) return;
  currentState = {
    ...currentState,
    isOpen: false,
  };
  emit();
}

export function resetAttachContextStore(): void {
  currentState = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AttachContextState {
  return currentState;
}

export function useAttachContextState(): AttachContextState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export const attachContextStoreBridge: AttachContextBridgeApi = {
  open: openAttachContextModal,
  update: updateAttachContextState,
  close: closeAttachContextModal,
};
