// What the notes and todos boards are narrowed down to. Change the filters and search options with
// the module functions that also redraw the board (`setFilter`, `toggleSearchOption`, `toggleShowDone`).
import type { NoteFilter } from '../types/secretary';
import { createStateRepository } from './createStateRepository';

export const filterRepository = createStateRepository({
  activeFilter: null as NoteFilter | null,
  activeGroup: 'All',
  searchQuery: '',
  searchInContent: true,
  searchCaseSensitive: false,
  searchRegex: false,
  showDoneTodos: false,
});

export const useActiveFilter = () => filterRepository.useValue('activeFilter');
export const useActiveGroup = () => filterRepository.useValue('activeGroup');

export const setSearchQuery = (query: string): void => filterRepository.set('searchQuery', query);
export const useSearchQuery = () => filterRepository.useValue('searchQuery');
export const useSearchInContent = () => filterRepository.useValue('searchInContent');
export const useSearchCaseSensitive = () => filterRepository.useValue('searchCaseSensitive');
export const useSearchRegex = () => filterRepository.useValue('searchRegex');

export const useShowDoneTodos = () => filterRepository.useValue('showDoneTodos');
