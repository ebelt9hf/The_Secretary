// Which screen and view mode is showing. Change these with the classic functions that also
// show the panel and redraw it (`switchTab`, `setNotesViewMode`, `setPlannerViewMode`).
import { createRepositoryStore } from './createRepositoryStore';

const { useValue } = createRepositoryStore(() => window.SecretaryUI.navigation);

export const useScreen = () => useValue('screen');
export const useActiveTab = () => useValue('activeTab');
export const useBoardMode = () => useValue('boardMode');
export const useNotesViewMode = () => useValue('notesViewMode');
export const usePlannerViewMode = () => useValue('plannerViewMode');
