import React from 'react';
import { useWindowManager } from './hooks/useWindowManager';
import { ErrorBoundary } from './components/ErrorBoundary';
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
import { ConnectScreen } from './components/ConnectScreen';
import { NotesSubRow } from './components/NotesSubRow';
import { FilterBar } from './components/FilterBar';
import { OmnibarUI } from './components/OmnibarUI';
import { PrefsPanel } from './components/prefs/PrefsPanel';
import { FloatingChatHeader } from './components/FloatingChatHeader';
import { AIChatPanel } from './components/AIChatPanel';
import { NotesChrome } from './components/NotesChrome';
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

/**
 * Root shell for migrated React modules in Secretary.
 */
export function App(): React.ReactElement {
  useWindowManager();

  return (
    <ErrorBoundary name="AppRoot">
      <ConnectScreen />
      <TopbarNav />
      <NotesSubRow />
      <FilterBar />
      <NotesChrome />
      <WorkspaceBoardHost />
      <PlannerPanel />
      <TeamPanel />
      <ErrorBoundary name="DailyReviewOverlay">
        <DailyReviewOverlay />
      </ErrorBoundary>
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
      <ErrorBoundary name="PrefsPanel">
        <PrefsPanel />
      </ErrorBoundary>
      <FloatingChatHeader />
      <AIChatPanel />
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
      <RetroPanel />
      <FocusPipHud />
      <OmnibarUI />
    </ErrorBoundary>
  );
}

export default App;
