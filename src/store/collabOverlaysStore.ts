import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  AssignTagGroupModalState,
  AssociateNoteModalState,
  CollabContextMenuState,
  CollabDetailsState,
  CollabMergeModalState,
  CollabOverlaysBridgeApi,
  CollabProgressState,
  CreateWorkstreamModalState,
  EditorAutocompleteState,
  MeetingPrepBriefingModalState,
  PostMeetingSyncModalState,
  ScheduleMeetingModalState,
  TeamAssignModalState,
  TeamSettingsModalState,
  WorkstreamScratchpadModalState,
  WorkstreamSynthesisModalState,
} from '../types/secretary';

/** A note linked to the decision in the decision dialog (`#modal-edit-decision`). */
export interface DecisionNoteLink {
  notePath: string;
  noteTitle: string;
  date: string;
}

/** The decision dialog (`#modal-edit-decision`), written by js/app-collab.js. */
export interface DecisionEditModalState {
  /** Changes on each opening, so the note search starts empty. */
  session: number;
  isNew: boolean;
  decisionId: string;
  text: string;
  status: string;
  authority: string;
  impact: string;
  rationale: string;
  /** Opened from the note editor, so the dialog must sit above it. */
  isAboveNoteEditor: boolean;
  assocNotes: DecisionNoteLink[];
  /** Notes that can still be linked, for the search box. */
  searchNotes: (query: string) => DecisionNoteLink[];
  onAddNote: (note: DecisionNoteLink) => void;
  onRemoveNote: (index: number) => void;
  onOpenNote: (notePath: string) => void;
}

/** The fields of the decision dialog that the user edits. */
export type DecisionEditFormField = 'text' | 'status' | 'authority' | 'impact' | 'rationale';

/** The workstream deletion dialog (`#modal-delete-workstream`), written by js/app-collab.js. */
export interface DeleteWorkstreamModalState {
  topicName: string;
  onConfirm: () => void;
}

/** What src/modules/collab.ts calls (`collabDialogsStoreBridge`). */
export interface CollabDialogsBridgeApi {
  openDecisionEditModal: (next: Omit<DecisionEditModalState, 'session'>) => void;
  updateDecisionEditModal: (next: Partial<Omit<DecisionEditModalState, 'session'>>) => void;
  getDecisionEditModal: () => DecisionEditModalState | null;
  openDeleteWorkstreamModal: (next: DeleteWorkstreamModalState) => void;
}

export interface CollabOverlaysState {
  autocomplete: EditorAutocompleteState | null;
  progress: CollabProgressState | null;
  mergeModal: CollabMergeModalState | null;
  contextMenu: CollabContextMenuState | null;
  collabDetails: CollabDetailsState | null;
  teamAssignModal: TeamAssignModalState | null;
  teamSettingsModal: TeamSettingsModalState | null;
  associateNoteModal: AssociateNoteModalState | null;
  scratchpadModal: WorkstreamScratchpadModalState | null;
  createWorkstreamModal: CreateWorkstreamModalState | null;
  assignTagGroupModal: AssignTagGroupModalState | null;
  workstreamSynthesisModal: WorkstreamSynthesisModalState | null;
  meetingPrepBriefingModal: MeetingPrepBriefingModalState | null;
  scheduleMeetingModal: ScheduleMeetingModalState | null;
  postMeetingSyncModal: PostMeetingSyncModalState | null;
  decisionEditModal: DecisionEditModalState | null;
  deleteWorkstreamModal: DeleteWorkstreamModalState | null;
}

const DEFAULT_STATE: CollabOverlaysState = {
  autocomplete: null,
  progress: null,
  mergeModal: null,
  contextMenu: null,
  collabDetails: null,
  teamAssignModal: null,
  teamSettingsModal: null,
  associateNoteModal: null,
  scratchpadModal: null,
  createWorkstreamModal: null,
  assignTagGroupModal: null,
  workstreamSynthesisModal: null,
  meetingPrepBriefingModal: null,
  scheduleMeetingModal: null,
  postMeetingSyncModal: null,
  decisionEditModal: null,
  deleteWorkstreamModal: null,
};

let state: CollabOverlaysState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function showEditorAutocompleteStore(next: EditorAutocompleteState): void {
  state = { ...state, autocomplete: next };
  notify();
}

export function updateEditorAutocompleteSelectionStore(selectedIndex: number): void {
  if (!state.autocomplete) return;
  state = {
    ...state,
    autocomplete: {
      ...state.autocomplete,
      selectedIndex,
    },
  };
  notify();
}

export function closeEditorAutocompleteStore(): void {
  if (!state.autocomplete) return;
  state = { ...state, autocomplete: null };
  notify();
}

export function showCollabProgressStore(next: CollabProgressState): void {
  state = { ...state, progress: next };
  notify();
}

export function updateCollabProgressStore(status: string, percent: number): void {
  if (!state.progress) return;
  state = {
    ...state,
    progress: {
      ...state.progress,
      status,
      percent,
    },
  };
  notify();
}

export function hideCollabProgressStore(): void {
  if (!state.progress) return;
  state = { ...state, progress: null };
  notify();
}

export function openCollabMergeModalStore(next: CollabMergeModalState): void {
  state = { ...state, mergeModal: next };
  notify();
}

export function closeCollabMergeModalStore(): void {
  if (!state.mergeModal) return;
  state = { ...state, mergeModal: null };
  notify();
}

export function openCollabContextMenuStore(next: CollabContextMenuState): void {
  state = { ...state, contextMenu: next };
  notify();
}

export function closeCollabContextMenuStore(): void {
  if (!state.contextMenu) return;
  state = { ...state, contextMenu: null };
  notify();
}

export function syncCollabDetailsStore(next: CollabDetailsState | null): void {
  state = { ...state, collabDetails: next };
  notify();
}

export function openTeamAssignModalStore(next: TeamAssignModalState): void {
  state = { ...state, teamAssignModal: next };
  notify();
}

export function closeTeamAssignModalStore(): void {
  if (!state.teamAssignModal) return;
  state = { ...state, teamAssignModal: null };
  notify();
}

export function openTeamSettingsModalStore(next: TeamSettingsModalState): void {
  state = { ...state, teamSettingsModal: next };
  notify();
}

export function closeTeamSettingsModalStore(): void {
  if (!state.teamSettingsModal) return;
  state = { ...state, teamSettingsModal: null };
  notify();
}

export function openAssociateNoteModalStore(next: AssociateNoteModalState): void {
  state = { ...state, associateNoteModal: next };
  notify();
}

export function closeAssociateNoteModalStore(): void {
  if (!state.associateNoteModal) return;
  state = { ...state, associateNoteModal: null };
  notify();
}

export function openWorkstreamScratchpadModalStore(next: WorkstreamScratchpadModalState): void {
  state = { ...state, scratchpadModal: next };
  notify();
}

export function closeWorkstreamScratchpadModalStore(): void {
  if (!state.scratchpadModal) return;
  state = { ...state, scratchpadModal: null };
  notify();
}

export function openCreateWorkstreamModalStore(next: CreateWorkstreamModalState): void {
  state = { ...state, createWorkstreamModal: next };
  notify();
}

export function closeCreateWorkstreamModalStore(): void {
  if (!state.createWorkstreamModal) return;
  state = { ...state, createWorkstreamModal: null };
  notify();
}

export function openAssignTagGroupModalStore(next: AssignTagGroupModalState): void {
  state = { ...state, assignTagGroupModal: next };
  notify();
}

export function closeAssignTagGroupModalStore(): void {
  if (!state.assignTagGroupModal) return;
  state = { ...state, assignTagGroupModal: null };
  notify();
}

export function openWorkstreamSynthesisModalStore(next: WorkstreamSynthesisModalState): void {
  state = { ...state, workstreamSynthesisModal: next };
  notify();
}

export function updateWorkstreamSynthesisModalStore(
  updater:
    | Partial<WorkstreamSynthesisModalState>
    | ((prev: WorkstreamSynthesisModalState) => WorkstreamSynthesisModalState),
): void {
  if (!state.workstreamSynthesisModal) return;
  const next =
    typeof updater === 'function'
      ? updater(state.workstreamSynthesisModal)
      : { ...state.workstreamSynthesisModal, ...updater };
  state = { ...state, workstreamSynthesisModal: next };
  notify();
}

export function closeWorkstreamSynthesisModalStore(): void {
  if (!state.workstreamSynthesisModal) return;
  state = { ...state, workstreamSynthesisModal: null };
  notify();
}

export function openMeetingPrepBriefingModalStore(next: MeetingPrepBriefingModalState): void {
  state = { ...state, meetingPrepBriefingModal: next };
  notify();
}

export function updateMeetingPrepBriefingModalStore(
  next: Partial<MeetingPrepBriefingModalState>,
): void {
  if (!state.meetingPrepBriefingModal) return;
  state = {
    ...state,
    meetingPrepBriefingModal: { ...state.meetingPrepBriefingModal, ...next },
  };
  notify();
}

export function closeMeetingPrepBriefingModalStore(): void {
  if (!state.meetingPrepBriefingModal) return;
  state = { ...state, meetingPrepBriefingModal: null };
  notify();
}

export function openScheduleMeetingModalStore(next: ScheduleMeetingModalState): void {
  state = { ...state, scheduleMeetingModal: next };
  notify();
}

export function closeScheduleMeetingModalStore(): void {
  if (!state.scheduleMeetingModal) return;
  state = { ...state, scheduleMeetingModal: null };
  notify();
}

export function openPostMeetingSyncModalStore(next: PostMeetingSyncModalState): void {
  state = { ...state, postMeetingSyncModal: next };
  notify();
}

export function updatePostMeetingSyncModalStore(
  next: Partial<PostMeetingSyncModalState>,
): void {
  if (!state.postMeetingSyncModal) return;
  state = {
    ...state,
    postMeetingSyncModal: { ...state.postMeetingSyncModal, ...next },
  };
  notify();
}

export function closePostMeetingSyncModalStore(): void {
  if (!state.postMeetingSyncModal) return;
  state = { ...state, postMeetingSyncModal: null };
  notify();
}

let decisionEditSession = 0;

export function openDecisionEditModalStore(next: Omit<DecisionEditModalState, 'session'>): void {
  decisionEditSession += 1;
  state = { ...state, decisionEditModal: { ...next, session: decisionEditSession } };
  notify();
}

export function updateDecisionEditModalStore(
  next: Partial<Omit<DecisionEditModalState, 'session'>>,
): void {
  if (!state.decisionEditModal) return;
  state = { ...state, decisionEditModal: { ...state.decisionEditModal, ...next } };
  notify();
}

export function setDecisionEditFieldStore(field: DecisionEditFormField, value: string): void {
  updateDecisionEditModalStore({ [field]: value });
}

export function getDecisionEditModalStore(): DecisionEditModalState | null {
  return state.decisionEditModal;
}

export function openDeleteWorkstreamModalStore(next: DeleteWorkstreamModalState): void {
  state = { ...state, deleteWorkstreamModal: next };
  notify();
}

export function resetCollabOverlaysStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCollabOverlaysState(): CollabOverlaysState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** One part of the state, so a component re-renders only when that part changes. */
export function useCollabOverlaysSelector<T>(select: (current: CollabOverlaysState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

function withFlush<T extends unknown[]>(fn: (...args: T) => void): (...args: T) => void {
  return (...args: T): void => {
    try {
      flushSync(() => {
        fn(...args);
      });
    } catch {
      fn(...args);
    }
  };
}

export const collabOverlaysStoreBridge: CollabOverlaysBridgeApi = {
  showAutocomplete: withFlush(showEditorAutocompleteStore),
  updateAutocompleteSelection: withFlush(updateEditorAutocompleteSelectionStore),
  closeAutocomplete: withFlush(closeEditorAutocompleteStore),
  showProgress: withFlush(showCollabProgressStore),
  updateProgress: withFlush(updateCollabProgressStore),
  hideProgress: withFlush(hideCollabProgressStore),
  openMergeModal: withFlush(openCollabMergeModalStore),
  closeMergeModal: withFlush(closeCollabMergeModalStore),
  openContextMenu: withFlush(openCollabContextMenuStore),
  closeContextMenu: withFlush(closeCollabContextMenuStore),
  syncCollabDetails: withFlush(syncCollabDetailsStore),
  openTeamAssignModal: withFlush(openTeamAssignModalStore),
  closeTeamAssignModal: withFlush(closeTeamAssignModalStore),
  openTeamSettingsModal: withFlush(openTeamSettingsModalStore),
  closeTeamSettingsModal: withFlush(closeTeamSettingsModalStore),
  openAssociateNoteModal: withFlush(openAssociateNoteModalStore),
  closeAssociateNoteModal: withFlush(closeAssociateNoteModalStore),
  openScratchpadModal: withFlush(openWorkstreamScratchpadModalStore),
  closeScratchpadModal: withFlush(closeWorkstreamScratchpadModalStore),
  openCreateWorkstreamModal: withFlush(openCreateWorkstreamModalStore),
  closeCreateWorkstreamModal: withFlush(closeCreateWorkstreamModalStore),
  openAssignTagGroupModal: withFlush(openAssignTagGroupModalStore),
  closeAssignTagGroupModal: withFlush(closeAssignTagGroupModalStore),
  openWorkstreamSynthesisModal: withFlush(openWorkstreamSynthesisModalStore),
  updateWorkstreamSynthesisModal: withFlush(updateWorkstreamSynthesisModalStore),
  closeWorkstreamSynthesisModal: withFlush(closeWorkstreamSynthesisModalStore),
  openMeetingPrepBriefingModal: withFlush(openMeetingPrepBriefingModalStore),
  updateMeetingPrepBriefingModal: withFlush(updateMeetingPrepBriefingModalStore),
  closeMeetingPrepBriefingModal: withFlush(closeMeetingPrepBriefingModalStore),
  openScheduleMeetingModal: withFlush(openScheduleMeetingModalStore),
  closeScheduleMeetingModal: withFlush(closeScheduleMeetingModalStore),
  openPostMeetingSyncModal: withFlush(openPostMeetingSyncModalStore),
  updatePostMeetingSyncModal: withFlush(updatePostMeetingSyncModalStore),
  closePostMeetingSyncModal: withFlush(closePostMeetingSyncModalStore),
};

export const collabDialogsStoreBridge: CollabDialogsBridgeApi = {
  openDecisionEditModal: withFlush(openDecisionEditModalStore),
  updateDecisionEditModal: withFlush(updateDecisionEditModalStore),
  getDecisionEditModal: getDecisionEditModalStore,
  openDeleteWorkstreamModal: withFlush(openDeleteWorkstreamModalStore),
};
