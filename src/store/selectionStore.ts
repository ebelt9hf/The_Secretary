// What the user has opened or selected. Change these with the module functions that also
// open or redraw the item (`openNoteOverlay`, `selectPlannerEvent`, `openLaneFocus`).
import type { OpenNote } from '../types/secretary';
import { createStateRepository } from './createStateRepository';

export const selectionRepository = createStateRepository({
  currentNote: null as OpenNote | null,
  selectedPlannerEventId: null as string | null,
  notesReaderTarget: null as { type: string; value: string } | null,
  expandedLaneVal: null as string | null,
}, { perNoteKeys: ['currentNote'] });

/** `changeNote` updates this object in place while the editor saves, so read it when needed instead of keeping it. */
export const getCurrentNote = (): OpenNote | null => selectionRepository.get('currentNote');
/** Opens, replaces or closes (null) the note that the editor works on. The only place that does. */
export function setCurrentNote(note: object | null): void {
  selectionRepository.ensureGlobals();
  selectionRepository.set('currentNote', note as OpenNote | null);
}
/** Re-renders when a note is opened, replaced or closed, not while it is being edited. */
export const useCurrentNote = () => selectionRepository.useValue('currentNote');

export const useSelectedPlannerEventId = () => selectionRepository.useValue('selectedPlannerEventId');
export const useNotesReaderTarget = () => selectionRepository.useValue('notesReaderTarget');
export const useExpandedLaneVal = () => selectionRepository.useValue('expandedLaneVal');
