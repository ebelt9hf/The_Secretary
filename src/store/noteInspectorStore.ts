import { isPhone } from '../services/touch';
import { createNoteStore } from './createExternalStore';
import type { NoteInspectorBridgeApi, NoteInspectorState } from '../types/secretary';

const DEFAULT_INSPECTOR_STATE: NoteInspectorState = {
  synced: false,
  visible: false,
  collapsed: isPhone(),
  tabsVisible: true,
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

const store = createNoteStore<NoteInspectorState>(() => ({ ...DEFAULT_INSPECTOR_STATE }));

export function setNoteInspectorState(next: NoteInspectorState): void {
  const prevTabsVisible = store.getState().tabsVisible;
  store.setState({
    ...next,
    tabsVisible: next.tabsVisible !== undefined ? next.tabsVisible : prevTabsVisible,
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
  });
}

export function setNoteInspectorCollapsed(collapsed: boolean): void {
  if (store.getState().collapsed === collapsed) return;
  store.patchState({ collapsed });
}

export function resetNoteInspectorStore(): void {
  store.setState({ ...DEFAULT_INSPECTOR_STATE });
}

export function setNoteInspectorTabsVisible(visible: boolean): void {
  const prev = store.getState();
  const nextVisible = Boolean(visible);
  if (prev.tabsVisible === nextVisible) return;
  store.patchState({ tabsVisible: nextVisible });
}

export function getNoteInspectorState(): NoteInspectorState {
  return store.getState();
}

export const useNoteInspectorState = store.useStore;

export const noteInspectorStoreBridge: NoteInspectorBridgeApi = {
  syncState: setNoteInspectorState,
};
