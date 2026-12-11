import React, { StrictMode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import App from './App';

let rootInstance: Root | null = null;

export function mountSecretaryReactApp(): void {
  if (typeof document === 'undefined') return;
  let container = document.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    document.body.appendChild(container);
  }
  if (!rootInstance) {
    rootInstance = createRoot(container);
  }
  rootInstance.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  if (typeof window !== 'undefined') {
    window.__SECRETARY_REACT_MOUNTED__ = true;
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountSecretaryReactApp(), { once: true });
  } else {
    mountSecretaryReactApp();
  }
}
