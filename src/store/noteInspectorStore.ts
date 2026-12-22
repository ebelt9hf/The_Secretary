import { useSyncExternalStore } from 'react';
import type { NoteInspectorBridgeApi, NoteInspectorState } from '../types/secretary';

const DEFAULT_INSPECTOR_STATE: NoteInspectorState = {
  synced: false,
  visible: false,
  collapsed: false,
  currentNoteId: '',
  activeTab: 'A',
  aiEnabled: false,
  blocAssocStatus: 'empty',
  blocAssocEvents: [],
  backlinks: [],
  outgoingMentions: [],
  unlinkedMentions: [],
  pastSeriesNotes: [],
  similarNotes: [],
  showDecisionPicker: false,
  decisionPickerQuery: '',
  decisionOptions: [],
  isDecisionMetadataLoading: false,
  activeDecisions: [],
  supersededDecisions: [],
  aiTodoSuggestions: [],
  linkedTodos: [],
  collaboratorGroups: [],
  knownCollaborators: [],
};

let currentState: NoteInspectorState = { ...DEFAULT_INSPECTOR_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function setNoteInspectorState(next: NoteInspectorState): void {
  currentState = {
    ...next,
    blocAssocEvents: Array.isArray(next.blocAssocEvents) ? [...next.blocAssocEvents] : [],
    backlinks: Array.isArray(next.backlinks) ? [...next.backlinks] : [],
    outgoingMentions: Array.isArray(next.outgoingMentions) ? [...next.outgoingMentions] : [],
    unlinkedMentions: Array.isArray(next.unlinkedMentions) ? [...next.unlinkedMentions] : [],
    pastSeriesNotes: Array.isArray(next.pastSeriesNotes) ? [...next.pastSeriesNotes] : [],
    similarNotes: Array.isArray(next.similarNotes) ? [...next.similarNotes] : [],
    decisionOptions: Array.isArray(next.decisionOptions) ? [...next.decisionOptions] : [],
    activeDecisions: Array.isArray(next.activeDecisions) ? [...next.activeDecisions] : [],
    supersededDecisions: Array.isArray(next.supersededDecisions) ? [...next.supersededDecisions] : [],
    aiTodoSuggestions: Array.isArray(next.aiTodoSuggestions) ? [...next.aiTodoSuggestions] : [],
    linkedTodos: Array.isArray(next.linkedTodos) ? [...next.linkedTodos] : [],
    collaboratorGroups: Array.isArray(next.collaboratorGroups) ? [...next.collaboratorGroups] : [],
    knownCollaborators: Array.isArray(next.knownCollaborators) ? [...next.knownCollaborators] : [],
  };
  emit();
}

export function resetNoteInspectorStore(): void {
  currentState = { ...DEFAULT_INSPECTOR_STATE };
  emit();
}

export function useNoteInspectorState(): NoteInspectorState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => currentState,
    () => currentState,
  );
}

export const noteInspectorStoreBridge: NoteInspectorBridgeApi = {
  syncState: setNoteInspectorState,
};
