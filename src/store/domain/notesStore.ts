import type { RetroNoteEntry } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const initialManifest = Array.isArray((globalThis as Record<string, unknown>).manifest)
  ? ((globalThis as Record<string, unknown>).manifest as RetroNoteEntry[])
  : [];

export const notesRepository = createStateRepository({
  manifest: initialManifest,
});

export const getNotes = (): RetroNoteEntry[] => notesRepository.get('manifest');
export const setNotes = (notes: RetroNoteEntry[]): void => notesRepository.set('manifest', notes);
export const touchNotes = notesRepository.touch;
export const subscribeToNotes = notesRepository.subscribe;
export const useNotes = (): RetroNoteEntry[] => notesRepository.useValue('manifest');
