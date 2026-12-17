import { useSyncExternalStore } from 'react';
import type {
  AssignTagGroupModalState,
  AssociateNoteModalState,
  CollabContextMenuState,
  CollabDetailsState,
  CollabMergeModalState,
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

export function resetCollabOverlaysStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function useCollabOverlaysState(): CollabOverlaysState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
