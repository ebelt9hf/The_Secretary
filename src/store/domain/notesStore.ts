import type { RetroNoteEntry } from '../../types/secretary';
import { createRepositoryStore } from '../createRepositoryStore';

const store = createRepositoryStore(() => window.SecretaryState.notes);

export const getNotes = (): RetroNoteEntry[] => store.get('manifest');
export const setNotes = (notes: RetroNoteEntry[]): void => store.set('manifest', notes);
export const touchNotes = store.touch;
export const subscribeToNotes = store.subscribe;
export const useNotes = (): RetroNoteEntry[] => store.useValue('manifest');
