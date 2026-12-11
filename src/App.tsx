import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';

/**
 * Root shell for migrated React modules in Secretary.
 */
export function App(): React.ReactElement {
  return <ErrorBoundary name="AppRoot">{null}</ErrorBoundary>;
}

export default App;
