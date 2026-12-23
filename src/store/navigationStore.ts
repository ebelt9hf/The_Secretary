// Which screen and view mode is showing. Change these with the module functions that also
// show the panel and redraw it (`switchTab`, `setNotesViewMode`, `setPlannerViewMode`).
import type { PlannerShellState, WorkspaceBoardMode } from '../types/secretary';
import { createStateRepository } from './createStateRepository';

export const navigationRepository = createStateRepository({
  screen: 'connect' as 'connect' | 'main',
  activeTab: 'notes',
  boardMode: 'notes' as WorkspaceBoardMode,
  notesViewMode: 'map' as 'map' | 'reader',
  plannerViewMode: '3days' as PlannerShellState['viewMode'],
});

export const useScreen = () => navigationRepository.useValue('screen');
export const useActiveTab = () => navigationRepository.useValue('activeTab');
export const useBoardMode = () => navigationRepository.useValue('boardMode');
export const useNotesViewMode = () => navigationRepository.useValue('notesViewMode');
export const usePlannerViewMode = () => navigationRepository.useValue('plannerViewMode');
