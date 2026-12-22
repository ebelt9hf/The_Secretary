import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, Root } from 'react-dom/client';
import App, { AppMode } from './App';
import { initMarkdownService } from './services/markdownService';
import { startSecretaryApp } from './services/bootstrapService';
import { installPopoverManager } from './modules/popoverManager';
import { installPwaManager } from './modules/pwaManager';
import { installAppIcons } from './modules/appIcons';
import { installKnowledgeGraphViewer } from './modules/knowledgeGraph';
import { installGlobalEventBus } from './services/eventBus';
import { initEventBusSubscriptions } from './services/eventBusSubscriptions';
import {
  computeRetroWeekBounds,
  retroCategorizeEvent,
  retroComputeTimeAllocation,
  retroHoursBetween,
} from './services/retroService';

export type { AppMode };

let rootInstance: Root | null = null;

function resolveAppMode(container: HTMLElement): AppMode {
  const mode = container.dataset?.appMode;
  if (mode === 'note-window' || mode === 'secretary-window') {
    return mode;
  }
  return 'main';
}

export function mountSecretaryReactApp(): void {
  if (typeof document === 'undefined') return;
  installGlobalEventBus();
  initEventBusSubscriptions();
  initMarkdownService();
  installPopoverManager();
  installPwaManager();
  installAppIcons();
  installKnowledgeGraphViewer();
  if (typeof window !== 'undefined') {
    window.__secretaryRetroService = {
      retroHoursBetween,
      retroCategorizeEvent,
      retroComputeTimeAllocation,
      computeRetroWeekBounds,
    };
  }
  let container = document.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    document.body.appendChild(container);
  }
  const appMode = resolveAppMode(container);
  if (!rootInstance) {
    rootInstance = createRoot(container);
  }
  flushSync(() => {
    rootInstance!.render(
      <StrictMode>
        <App appMode={appMode} />
      </StrictMode>,
    );
  });
  if (typeof window !== 'undefined') {
    window.__SECRETARY_REACT_MOUNTED__ = true;
    const queue = window.__secretaryReactMountQueue;
    if (Array.isArray(queue) && queue.length > 0) {
      window.__secretaryReactMountQueue = [];
      for (const fn of queue) {
        try {
          if (typeof fn === 'function') fn();
        } catch (err) {
          console.error('Error in post-React-mount callback:', err);
        }
      }
    }
  }
}

if (typeof document !== 'undefined') {
  const boot = () => {
    mountSecretaryReactApp();
    startSecretaryApp();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
