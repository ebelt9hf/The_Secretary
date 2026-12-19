// What the notes and todos boards are narrowed down to. Change the filters and search options with
// the classic functions that also redraw the board (`setFilter`, `toggleSearchOption`, `toggleShowDone`).
import { createRepositoryStore } from './createRepositoryStore';

const { set, useValue } = createRepositoryStore(() => window.SecretaryUI.filter);

export const useActiveFilter = () => useValue('activeFilter');
export const useActiveGroup = () => useValue('activeGroup');

export const setSearchQuery = (query: string): void => set('searchQuery', query);
export const useSearchQuery = () => useValue('searchQuery');
export const useSearchInContent = () => useValue('searchInContent');
export const useSearchCaseSensitive = () => useValue('searchCaseSensitive');
export const useSearchRegex = () => useValue('searchRegex');

export const useShowDoneTodos = () => useValue('showDoneTodos');
