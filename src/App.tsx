import React, { useLayoutEffect } from 'react';
import {
  registerAppBodyElement,
  registerAppMainElement,
  registerScreenMainElement,
  setAppModeStore,
} from './store/appChromeStore';
import { useActiveTab, useScreen } from './store/navigationStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WindowControls } from './components/WindowControls';
import { ToastContainer } from './components/ToastContainer';
import { SystemDialogHost } from './components/SystemDialogHost';
import { MigrationProgressModal } from './components/MigrationProgressModal';
import { LinkNotePicker } from './components/LinkNotePicker';
import { UncertaintyHoverPopover } from './components/UncertaintyHoverPopover';
import { InlineCorrectionMenu } from './components/InlineCorrectionMenu';
import { PlannerDialogsHost } from './components/PlannerDialogsHost';
import { PlannerContextMenu } from './components/PlannerContextMenu';
import { CollabOverlaysHost } from './components/collab/CollabOverlaysHost';
import { BoardOverlaysHost } from './components/board/BoardOverlaysHost';
import { TodosOverlaysHost } from './components/board/TodosOverlaysHost';
import { NoteRecoveryModalsHost } from './components/note-editor/NoteEditorModalsContent';
import { NoteEditorOverlaysHost } from './components/note-editor/NoteEditorOverlaysHost';
import { QuickStashModal } from './components/QuickStashModal';
import { KnowledgeGraphModal } from './components/KnowledgeGraphModal';
import { TrashBinModal } from './components/TrashBinModal';
import { RetroPanel } from './components/RetroPanel';
import { TopbarNav } from './components/TopbarNav';
import { FocusPipHud } from './components/FocusPipHud';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { AppChromeBridgeHost, AppVersionBanner } from './components/AppVersionBanner';
import { TutorialOverlay } from './components/TutorialOverlay';
import { ConnectScreen } from './components/ConnectScreen';
import { NotesSubRow } from './components/NotesSubRow';
import { FilterBar } from './components/FilterBar';
import { OmnibarModal } from './components/OmnibarUI';
import { PrefsPanel } from './components/prefs/PrefsPanel';
import { FloatingChatWindow } from './components/FloatingChatWindow';
import {
  NotesChromeBridgeHost,
  NotesMainChrome,
  NotesWorkstreamBar,
} from './components/NotesChrome';
import { PlannerPanel } from './components/PlannerPanel';
import { TeamPanel } from './components/TeamPanel';
import { DailyReviewOverlay } from './components/daily-review/DailyReviewOverlay';
import { WorkspaceBoardHost } from './components/WorkspaceBoardHost';
import { NoteEditorOverlay } from './components/note-editor/NoteEditorOverlay';
import { TodoEditOverlay } from './components/todo-editor/TodoEditOverlay';
import { TodoMatrixPickerModal } from './components/todo-editor/TodoMatrixPickerModal';
import { WorkspaceModals } from './components/modals/WorkspaceModals';
import { RefactorModals } from './components/modals/RefactorModals';
import { CloudSyncModals } from './components/modals/CloudSyncModals';
import { AccountModals } from './components/modals/AccountModals';

export type AppMode = 'main' | 'note-window' | 'secretary-window';

export interface AppProps {
  appMode?: AppMode;
}

/**
 * Root shell for Secretary rendering the full workspace layout, panels, overlays, and modals.
 */
export function App({ appMode }: AppProps = {}): React.ReactElement {
  const screen = useScreen();
  const activeTab = useActiveTab();
  const isNoteWindow =
    appMode === 'note-window' ||
    (appMode === undefined &&
      typeof document !== 'undefined' &&
      Boolean(document.body?.classList.contains('note-window-standalone')));
  const isSecretaryWindow =
    appMode === 'secretary-window' ||
    (appMode === undefined &&
      typeof document !== 'undefined' &&
      Boolean(document.body?.classList.contains('secretary-window-standalone')));
  const isStandaloneChildWindow = isNoteWindow || isSecretaryWindow;

  useLayoutEffect(() => {
    if (appMode) {
      setAppModeStore(appMode);
    }
    if (typeof document === 'undefined' || !document.body) return;
    if (appMode === 'note-window') {
      document.body.classList.add('focused-note-mode', 'note-window-standalone');
    } else if (appMode === 'secretary-window') {
      document.body.classList.add('is-electron', 'chat-window-mode', 'secretary-window-standalone');
    }
  }, [appMode]);

  return (
    <ErrorBoundary name="AppRoot">
      <WindowControls />
      <AppChromeBridgeHost />
      {isStandaloneChildWindow ? (
        <div
          ref={registerScreenMainElement}
          id="screen-main"
          className="active"
          style={{ display: 'block', height: '100vh', width: '100vw', overflow: 'hidden' }}
        />
      ) : (
        <>
          <NotesChromeBridgeHost />
          <ConnectScreen />
          <div ref={registerScreenMainElement} id="screen-main" className={screen === 'main' ? 'active' : undefined}>
            <div className="topbar">
              <TopbarNav />
              <NotesSubRow />
              <NotesWorkstreamBar />
            </div>
            <AppVersionBanner variant="main" />
            <AppUpdateBanner variant="main" />
            <FilterBar />
            <div className="app-body" id="app-body" ref={registerAppBodyElement}>
              <div
                className="app-main"
                id="app-main"
                ref={registerAppMainElement}
                style={{
                  width: '100%',
                  overflow:
                    activeTab === 'notes' || activeTab === 'todos' || activeTab === 'prefs'
                      ? undefined
                      : 'hidden',
                }}
              >
                <NotesMainChrome />
                <WorkspaceBoardHost />
                <PlannerPanel />
                <ErrorBoundary name="PrefsPanel">
                  <PrefsPanel />
                </ErrorBoundary>
                <TeamPanel />
                <RetroPanel />
                <ErrorBoundary name="DailyReviewOverlay">
                  <DailyReviewOverlay />
                </ErrorBoundary>
              </div>
            </div>
          </div>
          <FocusPipHud />
        </>
      )}
      <ErrorBoundary name="NoteEditorOverlay">
        <NoteEditorOverlay />
      </ErrorBoundary>
      <ErrorBoundary name="TodoEditOverlay">
        <TodoEditOverlay />
        <TodoMatrixPickerModal />
      </ErrorBoundary>
      <ErrorBoundary name="WorkspaceModals">
        <WorkspaceModals />
        <RefactorModals />
        <UncertaintyHoverPopover />
        <InlineCorrectionMenu />
      </ErrorBoundary>
      <ErrorBoundary name="CloudAccountModals">
        <CloudSyncModals />
        <AccountModals />
      </ErrorBoundary>
      <FloatingChatWindow standalone={isSecretaryWindow} />
      <ToastContainer />
      <SystemDialogHost />
      <MigrationProgressModal />
      <LinkNotePicker />
      <PlannerDialogsHost />
      <PlannerContextMenu />
      <CollabOverlaysHost />
      <BoardOverlaysHost />
      <TodosOverlaysHost />
      <NoteRecoveryModalsHost />
      <NoteEditorOverlaysHost />
      <QuickStashModal />
      <KnowledgeGraphModal />
      <TrashBinModal />
      <TutorialOverlay />
      <OmnibarModal />
    </ErrorBoundary>
  );
}

export default App;
