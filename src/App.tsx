import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';

/**
 * Root shell for migrated React modules in Secretary.
 */
export function App(): React.ReactElement {
  return (
    <ErrorBoundary name="AppRoot">
      <ToastContainer />
    </ErrorBoundary>
  );
}

export default App;
