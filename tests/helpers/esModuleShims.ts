import { installPopoverManager } from '../../src/modules/popoverManager';
import { installPwaManager } from '../../src/modules/pwaManager';
import { installAppIcons } from '../../src/modules/appIcons';
import { installKnowledgeGraphViewer } from '../../src/modules/knowledgeGraph';
import { installRetroModule } from '../../src/modules/retro';
import { installTutorialModule } from '../../src/modules/tutorial';
import { installI18nModule } from '../../src/modules/i18n';
import { installCryptoEngine } from '../../src/modules/cryptoEngine';
import { installImageOptimizer } from '../../src/modules/imageOptimizer';
import { installSyncPipeline } from '../../src/modules/syncPipeline';
import { installVaultIdb } from '../../src/modules/vaultIdb';
import { installFsModule } from '../../src/modules/fs';
import { installPlatformModule } from '../../src/modules/platform';
import { installAppStateModule } from '../../src/modules/appState';
import { installStorageMigration } from '../../src/modules/storageMigration';
import { installUtilsModule } from '../../src/modules/utils';
import { installStorageApi } from '../../src/modules/storageApi';
import { installFirebaseSync } from '../../src/modules/firebaseSync';
import { installSettingsModule } from '../../src/modules/settings';
import { installShellModule } from '../../src/modules/shell';
import { installWindowSyncModule } from '../../src/modules/windowSync';
import { installDemoWorkspaceModule } from '../../src/modules/demoWorkspace';
import { installAppExitModule } from '../../src/modules/appExit';
import { installWorkspaceModule } from '../../src/modules/workspace';
import { installCloudSetupModule } from '../../src/modules/cloudSetup';
import { installCloudAccountModule } from '../../src/modules/cloudAccount';
import { installCalendarSyncModule } from '../../src/modules/calendarSync';
import { installPrefsModule } from '../../src/modules/prefs';
import { installStashServiceModule } from '../../src/modules/stashService';
import { installFocusModule } from '../../src/modules/focus';
import { installOmnibarModule } from '../../src/modules/omnibar';
import { installNotesModule } from '../../src/modules/notes';
import { installTodosBoardModule } from '../../src/modules/todosBoard';
import { installBoardModule } from '../../src/modules/board';
import { installPlannerProposalsModule } from '../../src/modules/plannerProposals';
import { installPlannerAutobalanceModule } from '../../src/modules/plannerAutobalance';
import { installPlannerModule } from '../../src/modules/planner';
import { installCollabLinksModule } from '../../src/modules/collabLinks';
import { installCollabModule } from '../../src/modules/collab';
import { installTopicMemoryModule } from '../../src/modules/topicMemory';
import { installPromptsModule } from '../../src/modules/prompts';
import { installLlmModule } from '../../src/modules/llm';
import { installLlmRefactorModule } from '../../src/modules/llmRefactor';
import { installDailyReviewModule } from '../../src/modules/dailyReview';
import { installOverlayMediaModule } from '../../src/modules/overlayMedia';
import { installOverlayModalsModule } from '../../src/modules/overlayModals';
import { installOverlayModule } from '../../src/modules/overlay';
import { installChatModule } from '../../src/modules/chat';

export interface EsModuleShimEntry {
  legacyPath: string;
  migratedPath: string;
  install: () => void;
}

export const ES_MODULE_SHIMS: EsModuleShimEntry[] = [
  {
    legacyPath: 'js/app-popover-manager.js',
    migratedPath: 'src/modules/popoverManager.ts',
    install: () => {
      installPopoverManager();
    },
  },
  {
    legacyPath: 'js/app-pwa.js',
    migratedPath: 'src/modules/pwaManager.ts',
    install: () => {
      installPwaManager();
    },
  },
  {
    legacyPath: 'js/app-icons.js',
    migratedPath: 'src/modules/appIcons.ts',
    install: () => {
      installAppIcons();
    },
  },
  {
    legacyPath: 'js/app-graph-view.js',
    migratedPath: 'src/modules/knowledgeGraph.ts',
    install: () => {
      installKnowledgeGraphViewer();
    },
  },
  {
    legacyPath: 'js/app-retro.js',
    migratedPath: 'src/modules/retro.ts',
    install: () => {
      installRetroModule();
    },
  },
  {
    legacyPath: 'js/app-tutorial.js',
    migratedPath: 'src/modules/tutorial.ts',
    install: () => {
      installTutorialModule();
    },
  },
  {
    legacyPath: 'js/app-i18n.js',
    migratedPath: 'src/modules/i18n.ts',
    install: () => {
      installI18nModule();
    },
  },
  {
    legacyPath: 'js/app-crypto.js',
    migratedPath: 'src/modules/cryptoEngine.ts',
    install: () => {
      installCryptoEngine();
    },
  },
  {
    legacyPath: 'js/app-image-optimizer.js',
    migratedPath: 'src/modules/imageOptimizer.ts',
    install: () => {
      installImageOptimizer();
    },
  },
  {
    legacyPath: 'js/app-sync-pipeline.js',
    migratedPath: 'src/modules/syncPipeline.ts',
    install: () => {
      installSyncPipeline();
    },
  },
  {
    legacyPath: 'js/app-idb.js',
    migratedPath: 'src/modules/vaultIdb.ts',
    install: () => {
      if (!(globalThis as Record<string, unknown>).VaultIDBStorage) {
        installVaultIdb();
      }
    },
  },
  {
    legacyPath: 'js/app-fs.js',
    migratedPath: 'src/modules/fs.ts',
    install: () => {
      installFsModule();
    },
  },
  {
    legacyPath: 'js/app-platform.js',
    migratedPath: 'src/modules/platform.ts',
    install: () => {
      installPlatformModule();
    },
  },
  {
    legacyPath: 'js/app-state.js',
    migratedPath: 'src/modules/appState.ts',
    install: () => {
      installAppStateModule();
    },
  },
  {
    legacyPath: 'js/storage-migration.js',
    migratedPath: 'src/modules/storageMigration.ts',
    install: () => {
      installStorageMigration();
    },
  },
  {
    legacyPath: 'js/app-utils.js',
    migratedPath: 'src/modules/utils.ts',
    install: () => {
      installUtilsModule();
    },
  },
  {
    legacyPath: 'js/app-storage.js',
    migratedPath: 'src/modules/storageApi.ts',
    install: () => {
      installStorageApi();
    },
  },
  {
    legacyPath: 'js/app-firebase-sync.js',
    migratedPath: 'src/modules/firebaseSync.ts',
    install: () => {
      installFirebaseSync();
    },
  },
  {
    legacyPath: 'js/app-settings.js',
    migratedPath: 'src/modules/settings.ts',
    install: () => {
      installSettingsModule();
    },
  },
  {
    legacyPath: 'js/app-shell.js',
    migratedPath: 'src/modules/shell.ts',
    install: () => {
      installShellModule();
    },
  },
  {
    legacyPath: 'js/app-window-sync.js',
    migratedPath: 'src/modules/windowSync.ts',
    install: () => {
      installWindowSyncModule();
    },
  },
  {
    legacyPath: 'js/app-demo-workspace.js',
    migratedPath: 'src/modules/demoWorkspace.ts',
    install: () => {
      installDemoWorkspaceModule();
    },
  },
  {
    legacyPath: 'js/app-exit.js',
    migratedPath: 'src/modules/appExit.ts',
    install: () => {
      installAppExitModule();
    },
  },
  {
    legacyPath: 'js/app-workspace.js',
    migratedPath: 'src/modules/workspace.ts',
    install: () => {
      installWorkspaceModule();
    },
  },
  {
    legacyPath: 'js/app-cloud-setup.js',
    migratedPath: 'src/modules/cloudSetup.ts',
    install: () => {
      installCloudSetupModule();
    },
  },
  {
    legacyPath: 'js/app-cloud-account.js',
    migratedPath: 'src/modules/cloudAccount.ts',
    install: () => {
      installCloudAccountModule();
    },
  },
  {
    legacyPath: 'js/app-calendar-sync.js',
    migratedPath: 'src/modules/calendarSync.ts',
    install: () => {
      installCalendarSyncModule();
    },
  },
  {
    legacyPath: 'js/app-prefs.js',
    migratedPath: 'src/modules/prefs.ts',
    install: () => {
      installPrefsModule();
    },
  },
  {
    legacyPath: 'js/app-stash-service.js',
    migratedPath: 'src/modules/stashService.ts',
    install: () => {
      installStashServiceModule();
    },
  },
  {
    legacyPath: 'js/app-focus.js',
    migratedPath: 'src/modules/focus.ts',
    install: () => {
      installFocusModule();
    },
  },
  {
    legacyPath: 'js/app-omnibar.js',
    migratedPath: 'src/modules/omnibar.ts',
    install: () => {
      installOmnibarModule();
    },
  },
  {
    legacyPath: 'js/app-notes.js',
    migratedPath: 'src/modules/notes.ts',
    install: () => {
      installNotesModule();
    },
  },
  {
    legacyPath: 'js/app-todos-board.js',
    migratedPath: 'src/modules/todosBoard.ts',
    install: () => {
      installTodosBoardModule();
    },
  },
  {
    legacyPath: 'js/app-board.js',
    migratedPath: 'src/modules/board.ts',
    install: () => {
      installBoardModule();
    },
  },
  {
    legacyPath: 'js/app-planner-proposals.js',
    migratedPath: 'src/modules/plannerProposals.ts',
    install: () => {
      installPlannerProposalsModule();
    },
  },
  {
    legacyPath: 'js/app-planner-autobalance.js',
    migratedPath: 'src/modules/plannerAutobalance.ts',
    install: () => {
      installPlannerAutobalanceModule();
    },
  },
  {
    legacyPath: 'js/app-planner.js',
    migratedPath: 'src/modules/planner.ts',
    install: () => {
      installPlannerModule();
    },
  },
  {
    legacyPath: 'js/app-collab-links.js',
    migratedPath: 'src/modules/collabLinks.ts',
    install: () => {
      installCollabLinksModule();
    },
  },
  {
    legacyPath: 'js/app-collab.js',
    migratedPath: 'src/modules/collab.ts',
    install: () => {
      installCollabModule();
    },
  },
  {
    legacyPath: 'js/app-topic-memory.js',
    migratedPath: 'src/modules/topicMemory.ts',
    install: () => {
      installTopicMemoryModule();
    },
  },
  {
    legacyPath: 'js/app-prompts.js',
    migratedPath: 'src/modules/prompts.ts',
    install: () => {
      installPromptsModule();
    },
  },
  {
    legacyPath: 'js/app-llm.js',
    migratedPath: 'src/modules/llm.ts',
    install: () => {
      installLlmModule();
    },
  },
  {
    legacyPath: 'js/app-llm-refactor.js',
    migratedPath: 'src/modules/llmRefactor.ts',
    install: () => {
      installLlmRefactorModule();
    },
  },
  {
    legacyPath: 'js/app-dailyreview.js',
    migratedPath: 'src/modules/dailyReview.ts',
    install: () => {
      installDailyReviewModule();
    },
  },
  {
    legacyPath: 'js/app-overlay-media.js',
    migratedPath: 'src/modules/overlayMedia.ts',
    install: () => {
      installOverlayMediaModule();
    },
  },
  {
    legacyPath: 'js/app-overlay-modals.js',
    migratedPath: 'src/modules/overlayModals.ts',
    install: () => {
      installOverlayModalsModule();
    },
  },
  {
    legacyPath: 'js/app-overlay.js',
    migratedPath: 'src/modules/overlay.ts',
    install: () => {
      installOverlayModule();
    },
  },
  {
    legacyPath: 'js/app-chat.js',
    migratedPath: 'src/modules/chat.ts',
    install: () => {
      installChatModule();
    },
  },
];
