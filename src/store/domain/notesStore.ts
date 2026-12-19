import type { RetroNoteEntry } from '../../types/secretary';
import { createDomainStore } from './createDomainStore';

const store = createDomainStore('notes');

export const getNotes = (): RetroNoteEntry[] => store.get('manifest');
export const setNotes = (notes: RetroNoteEntry[]): void => store.set('manifest', notes);
export const touchNotes = store.touch;
export const subscribeToNotes = store.subscribe;
export const useNotes = (): RetroNoteEntry[] => store.useValue('manifest');
