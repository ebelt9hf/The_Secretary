import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, Root } from 'react-dom/client';
import App, { AppMode } from './App';
import { setAppModeStore, setReactMountPendingStore } from './store/appChromeStore';
import { initMarkdownService } from './services/markdownService';
import { startSecretaryApp } from './services/bootstrapService';
import { installPopoverManager } from './modules/popoverManager';
import { installPwaManager } from './modules/pwaManager';
import { installAppIcons } from './modules/appIcons';
import { installKnowledgeGraphViewer } from './modules/knowledgeGraph';
import { installRetroModule } from './modules/retro';
import { installTutorialModule } from './modules/tutorial';
import { installSettingsModule } from './modules/settings';
import { installShellModule } from './modules/shell';
import { installWindowSyncModule } from './modules/windowSync';
import { installDemoWorkspaceModule } from './modules/demoWorkspace';
import { installAppExitModule } from './modules/appExit';
import { installWorkspaceModule } from './modules/workspace';
import { installCloudSetupModule } from './modules/cloudSetup';
import { installCloudAccountModule } from './modules/cloudAccount';
import { installCalendarSyncModule } from './modules/calendarSync';
import { installPrefsModule } from './modules/prefs';
import { installStashServiceModule } from './modules/stashService';
import { installFocusModule } from './modules/focus';
import { installOmnibarModule } from './modules/omnibar';
import { installNotesModule } from './modules/notes';
import { installTodosBoardModule } from './modules/todosBoard';
import { installBoardModule } from './modules/board';
import { installPlannerProposalsModule } from './modules/plannerProposals';
import { installPlannerAutobalanceModule } from './modules/plannerAutobalance';
import { installPlannerModule } from './modules/planner';
import { installCollabLinksModule } from './modules/collabLinks';
import { installCollabModule } from './modules/collab';
import { installTopicMemoryModule } from './modules/topicMemory';
import { installPromptsModule } from './modules/prompts';
import { installLlmModule } from './modules/llm';
import { installLlmRefactorModule } from './modules/llmRefactor';
import { installDailyReviewModule } from './modules/dailyReview';
import { installOverlayMediaModule } from './modules/overlayMedia';
import { installOverlayModalsModule } from './modules/overlayModals';
import { installOverlayModule } from './modules/overlay';
import { installChatModule } from './modules/chat';
import { installI18nModule } from './modules/i18n';
import { installCryptoEngine } from './modules/cryptoEngine';
import { installImageOptimizer } from './modules/imageOptimizer';
import { installSyncPipeline } from './modules/syncPipeline';
import { installVaultIdb } from './modules/vaultIdb';
import { installFsModule } from './modules/fs';
import { installPlatformModule } from './modules/platform';
import { installAppStateModule } from './modules/appState';
import { installStorageMigration } from './modules/storageMigration';
import { installUtilsModule } from './modules/utils';
import { installStorageApi } from './modules/storageApi';
import { installFirebaseSync } from './modules/firebaseSync';
import { installGlobalEventBus } from './services/eventBus';
import { initEventBusSubscriptions } from './services/eventBusSubscriptions';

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
  let container = document.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    document.body.appendChild(container);
  }
  const appMode = resolveAppMode(container);
  setAppModeStore(appMode);
  setReactMountPendingStore(true);
  installGlobalEventBus();
  initEventBusSubscriptions();
  initMarkdownService();
  installAppStateModule();
  installUtilsModule();
  installI18nModule();
  installPlatformModule();
  installFsModule();
  installCryptoEngine();
  installImageOptimizer();
  installVaultIdb();
  installFirebaseSync();
  installSyncPipeline();
  installStorageApi();
  installStorageMigration();
  installSettingsModule();
  installShellModule();
  installWindowSyncModule();
  installDemoWorkspaceModule();
  installAppExitModule();
  installWorkspaceModule();
  installCloudSetupModule();
  installCloudAccountModule();
  installCalendarSyncModule();
  installPrefsModule();
  installStashServiceModule();
  installFocusModule();
  installOmnibarModule();
  installNotesModule();
  installTodosBoardModule();
  installBoardModule();
  installPlannerProposalsModule();
  installPlannerAutobalanceModule();
  installPlannerModule();
  installCollabLinksModule();
  installCollabModule();
  installTopicMemoryModule();
  installPromptsModule();
  installLlmModule();
  installLlmRefactorModule();
  installDailyReviewModule();
  installOverlayMediaModule();
  installOverlayModalsModule();
  installOverlayModule();
  installChatModule();
  installPopoverManager();
  installPwaManager();
  installAppIcons();
  installKnowledgeGraphViewer();
  installRetroModule();
  installTutorialModule();
  if (!rootInstance) {
    rootInstance = createRoot(container);
  }
  try {
    flushSync(() => {
      rootInstance!.render(
        <StrictMode>
          <App appMode={appMode} />
        </StrictMode>,
      );
    });
  } finally {
    setReactMountPendingStore(false);
  }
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
