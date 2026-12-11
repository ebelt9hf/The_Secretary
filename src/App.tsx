import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { QuickStashModal } from './components/QuickStashModal';
import { KnowledgeGraphModal } from './components/KnowledgeGraphModal';
import { TrashBinModal } from './components/TrashBinModal';
import { RetroPanel } from './components/RetroPanel';
import { TopbarNav } from './components/TopbarNav';
import { FocusPipHud } from './components/FocusPipHud';
import { NotesSubRow } from './components/NotesSubRow';
import { FilterBar } from './components/FilterBar';

/**
 * Root shell for migrated React modules in Secretary.
 */
export function App(): React.ReactElement {
  return (
    <ErrorBoundary name="AppRoot">
      <TopbarNav />
      <NotesSubRow />
      <FilterBar />
      <ToastContainer />
      <QuickStashModal />
      <KnowledgeGraphModal />
      <TrashBinModal />
      <RetroPanel />
      <FocusPipHud />
    </ErrorBoundary>
  );
}

export default App;
