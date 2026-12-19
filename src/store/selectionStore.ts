// What the user has opened or selected. Change these with the classic functions that also
// open or redraw the item (`openNoteOverlay`, `selectPlannerEvent`, `openLaneFocus`).
import type { OpenNote } from '../types/secretary';
import { createRepositoryStore } from './createRepositoryStore';

const { get, useValue } = createRepositoryStore(() => window.SecretaryUI.selection);

/** The editor updates this object in place while saving, so read it when needed instead of keeping it. */
export const getCurrentNote = (): OpenNote | null => get('currentNote');
/** Re-renders when a note is opened, replaced or closed, not while it is being edited. */
export const useCurrentNote = () => useValue('currentNote');

export const useSelectedPlannerEventId = () => useValue('selectedPlannerEventId');
export const useNotesReaderTarget = () => useValue('notesReaderTarget');
export const useExpandedLaneVal = () => useValue('expandedLaneVal');
