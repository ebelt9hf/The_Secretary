import {
  getMainEditorElement,
  getNoteEditorHostContainer,
  getSummaryEditorElement,
  noteEditorStoreBridge,
} from '../../store/noteEditorHostStore';
import { setNoteInspectorCollapsed } from '../../store/noteInspectorStore';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { definePart } from './controller';
import { drWin } from './shared';
import type { DailyReviewNoteItem } from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const manifest: DailyReviewNoteItem[];
declare let relatedNotesOpen: boolean | null | undefined;
declare function updateLLMToolbarVisibility(): void;

/** The note editor inside the review, and notes that are open in a window of their own. */
export const noteEditorPart = definePart({
  mountStep3NoteEditor(): void {
    const editorContainer = getNoteEditorHostContainer('daily-review-step3');
    if (!editorContainer) return;

    this.setView({ step3EmptyMessageVisible: false });

    const noteEditorBridge = noteEditorStoreBridge;
    if (noteEditorBridge && noteEditorBridge.getHost() !== 'daily-review-step3') {
      noteEditorBridge.setHost('daily-review-step3');
    }

    if (typeof relatedNotesOpen !== 'undefined') {
      relatedNotesOpen = false;
    }
    setNoteInspectorCollapsed(true);
    this.setStep3OverlayActionMode(true);
    this.hideStep3NotePreviewPane();
    if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  },

  restoreStep3NoteEditor(): void {
    const noteEditorBridge = noteEditorStoreBridge;
    if (noteEditorBridge && noteEditorBridge.getHost() !== 'overlay') {
      noteEditorBridge.setHost('overlay');
    }
    if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
    this.updateNoteEditorLockState(null);
    this.setStep3OverlayActionMode(false);
  },

  focusLockedNoteWindow(): void {
    const locked = this.lockedNoteWindow;
    const noteWin = drWin().AppBridge?.noteWindow;
    if (locked && noteWin) {
      noteWin.open(locked.noteId, locked.notePath);
    }
  },

  initOpenNotesListener(): void {
    if (this._openNotesListenerBound) return;
    this._openNotesListenerBound = true;
    const noteWin = drWin().AppBridge?.noteWindow;
    if (noteWin?.onOpenNotesChanged) {
      noteWin.onOpenNotesChanged(() => {
        this.handleOpenNotesChanged();
      });
    }
  },

  handleOpenNotesChanged(): void {
    if (this.currentStep === 4) {
      this.updateStep3NotesListBadges();
      this.updateNoteEditorLockState(this.activeNotePath);
    } else if (this.currentStep === 5) {
      const reviewDateStr = this.getReviewDateValue();
      const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
      this.updateNoteEditorLockState(summaryPath, 'dr-step5-editor-container');
    }
  },

  updateStep3NotesListBadges(): void {
    this._syncStep3NotesListToReact();
  },

  updateNoteSummaryBadge(notePath: string, summaryText = ''): void {
    if (!notePath) return;

    if (Array.isArray(this.todayNotes)) {
      const targetNote = this.todayNotes.find(n => n.path === notePath || n.id === notePath);
      if (targetNote) {
        changeNote(targetNote, { summary: summaryText });
      }
    }

    this._syncStep3NotesListToReact();
  },

  updateNoteEditorLockState(notePath: string | null, targetContainerId = 'dr-note-review-editor-container'): void {
    const host = targetContainerId === 'dr-step5-editor-container' ? 'step5' : 'step3';
    const editorContainer = getNoteEditorHostContainer(
      host === 'step5' ? 'daily-review-step5' : 'daily-review-step3',
    );
    const textarea = getMainEditorElement();
    const summaryArea = getSummaryEditorElement();

    if (!notePath || !editorContainer) {
      this.lockedNoteWindow = null;
      this.setView({ noteLock: null });
      noteEditorRepository.set('isExternalLocked', false);
      if (textarea) textarea.contentEditable = 'true';
      if (summaryArea) summaryArea.contentEditable = 'true';
      return;
    }

    const note: Partial<DailyReviewNoteItem> = (this.todayNotes || []).find(n => n.path === notePath)
      || (typeof manifest !== 'undefined' ? manifest.find(n => n.path === notePath) : null)
      || { path: notePath };
    const noteWin = drWin().AppBridge?.noteWindow;
    const isNoteOpen = noteWin ? noteWin.isNoteOpen(note?.id, notePath) : false;

    if (isNoteOpen) {
      this.lockedNoteWindow = { noteId: note?.id || null, notePath };
      this.setView({ noteLock: { host, noteId: note?.id || null, notePath } });
      noteEditorRepository.set('isExternalLocked', true);
      if (textarea) textarea.contentEditable = 'false';
      if (summaryArea) summaryArea.contentEditable = 'false';
    } else {
      this.lockedNoteWindow = null;
      this.setView({ noteLock: null });
      noteEditorRepository.set('isExternalLocked', false);
      if (textarea) textarea.contentEditable = 'true';
      if (summaryArea) summaryArea.contentEditable = 'true';
    }
  },

  isCurrentNoteLocked(path?: string | null): boolean {
    const targetPath = path || this.activeNotePath;
    if (!targetPath) return false;
    if (this.currentStep !== 4 && this.currentStep !== 5) return false;
    const note = (this.todayNotes || []).find(n => n.path === targetPath)
      || (typeof manifest !== 'undefined' ? manifest.find(n => n.path === targetPath) : null);
    const noteWin = drWin().AppBridge?.noteWindow;
    return noteWin ? noteWin.isNoteOpen(note?.id, targetPath) : false;
  },
});
