import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { QuickStashModal } from './components/QuickStashModal';
import { KnowledgeGraphModal } from './components/KnowledgeGraphModal';

/**
 * Root shell for migrated React modules in Secretary.
 */
export function App(): React.ReactElement {
  return (
    <ErrorBoundary name="AppRoot">
      <ToastContainer />
      <QuickStashModal />
      <KnowledgeGraphModal />
    </ErrorBoundary>
  );
}

export default App;
