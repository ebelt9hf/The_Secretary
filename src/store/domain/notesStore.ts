import type { Draft } from '../../types/draft';
import type { RetroNoteEntry } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const initialManifest = Array.isArray((globalThis as Record<string, unknown>).manifest)
  ? ((globalThis as Record<string, unknown>).manifest as RetroNoteEntry[])
  : [];

export const notesRepository = createStateRepository({
  manifest: initialManifest,
});

export const getNotes = (): RetroNoteEntry[] => notesRepository.get('manifest');

// The only place that changes the entries of the note list, and the note that is open in the editor
// (`setCurrentNote` in selectionStore.ts opens or closes one). Everything that shows the list hears about each change.
// `ensureGlobals` takes over a list that was put on the window directly, as tests do.

/** Replaces the whole list, for example after loading, or without the notes that were deleted. */
export function setNotes(notes: readonly object[]): void {
  notesRepository.ensureGlobals();
  notesRepository.set('manifest', notes as RetroNoteEntry[]);
}

/**
 * Changes one note, with new values or with a function that changes it. The note stays the same object, because
 * the editor holds on to the open one while it saves. Saving is up to the caller.
 */
export function changeNote<T extends object>(note: T, change: Partial<Draft<T>> | ((draft: Draft<T>) => void)): void {
  if (typeof change === 'function') change(note as Draft<T>);
  else Object.assign(note, change);
  touchNotes();
}

export const touchNotes = notesRepository.touch;
export const subscribeToNotes = notesRepository.subscribe;
export const useNotes = (): RetroNoteEntry[] => notesRepository.useValue('manifest');
