import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { noteEditorRepository } from '../../store/ui/noteEditorRepository';
import { definePart } from './controller';
import { drWin, _stripHtml } from './shared';
import type { DailyReviewNoteItem, DailyReviewPlannerEvent, DailyReviewParsedNote, StorageAPIShape } from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const manifest: DailyReviewNoteItem[];
declare const currentNote: DailyReviewNoteItem | null | undefined;
declare let metadataCollapsed: boolean;
declare const StorageAPI: StorageAPIShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function renderPlanner(): void;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function upsertManifest(entry: Record<string, unknown>): void;
declare function openNoteOverlay(
  path: string,
  a?: unknown,
  b?: unknown,
  c?: boolean,
  d?: unknown,
  opts?: Record<string, unknown>,
): Promise<void>;
declare function setOverlayViewMode(viewMode: boolean): void;
declare function _applyMetadataCollapseState(): void;
declare function _updateMetaTitlePreview(): void;
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function deleteCurrentNote(): Promise<void>;
declare function broadcastSync(payload: Record<string, unknown>): void;
declare function finalizeReviewedNoteSnapshot(snapshot: DailyReviewNoteItem): Promise<boolean>;
declare function updateReviewNoteButtonState(): void;

/** Step 3: reviewing the notes of the day. */
export const notesStepPart = definePart({
  _syncStep3NotesListToReact(explicitUnassociated: DailyReviewPlannerEvent[] | null = null): boolean {
    const bridge = dailyReviewStoreBridge;
    if (!bridge || typeof bridge.syncStep3NotesList !== 'function') return false;

    const reviewDateStr = this.getReviewDateValue();
    const notesList = Array.isArray(this.todayNotes) ? this.todayNotes : [];
    const unassociatedEvents = Array.isArray(explicitUnassociated)
      ? explicitUnassociated
      : this._buildStep3UnassociatedEvents(reviewDateStr);
    const isDummy = (title: string | undefined, id: string) => !title || title === id || title === 'Untitled' || title === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(title) || /^note[-_]/.test(title);
    const manifestArr = typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [];
    const noteWin = drWin().AppBridge?.noteWindow;

    bridge.syncStep3NotesList({
      emptyAll: notesList.length === 0 && unassociatedEvents.length === 0,
      emptyNotesMessage: notesList.length === 0 && unassociatedEvents.length > 0,
      notes: notesList.map(note => {
        const noteId = note.id || (note.path ? note.path.replace(/^notes\//i, '').replace(/\.html$/i, '') : '');
        let displayTitle = note.title;
        if (isDummy(displayTitle, noteId)) {
          const cachedHtml = (typeof StorageAPI !== 'undefined' && StorageAPI.getNoteFromCache) ? StorageAPI.getNoteFromCache(note.path || noteId) : null;
          if (cachedHtml && typeof parseNoteHTML === 'function') {
            const parsed = parseNoteHTML(cachedHtml);
            if (parsed.title && !isDummy(parsed.title, noteId)) {
              displayTitle = parsed.title;
            }
          }
        }
        const prop = this.noteProposals && this.noteProposals[note.path];
        return {
          path: note.path,
          displayTitle: displayTitle || note.title || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note'),
          active: this.activeNotePath === note.path,
          reviewed: Boolean(note.reviewed),
          finalizing: this._finalizingNotePath === note.path,
          hasSummary: _stripHtml(note.summary).trim().length > 0,
          isOpenInWindow: Boolean(noteWin?.isNoteOpen?.(note.id, note.path)),
          proposalStatus: prop && prop.status ? prop.status : 'idle',
        };
      }),
      unassociatedEvents: unassociatedEvents.map(ev => {
        const isAssociated = Boolean(ev.noteId);
        const linkedNote = isAssociated ? manifestArr.find(n => n && n.id === ev.noteId) : null;
        return {
          id: ev.id,
          title: ev.title || t('common.untitled'),
          timeRange: `${ev.startTime || ''} - ${ev.endTime || ''}`,
          context: ev.context || '',
          isAssociated,
          isIgnored: Boolean(this.ignoredBlockIds && this.ignoredBlockIds.has(ev.id)),
          linkedNoteTitle: linkedNote?.title || '',
        };
      }),
    });
    return true;
  },

  /**
   * Render Step 4: Split-screen note normalizer
   */
  async renderStep3(): Promise<void> {
    this.toggleStep3EditorPane(this.step3NotePaneVisible !== false);

    const reviewDateStr = this.getReviewDateValue();

    this.todayNotes = this.collectTodayNotes(reviewDateStr);

    const unassociatedEvents = this._buildStep3UnassociatedEvents(reviewDateStr);

    if (this.todayNotes.length === 0 && unassociatedEvents.length === 0) {
      this.ensureStep3EditorPaneVisible();
      this.restoreStep3NoteEditor();
      this._syncStep3NotesListToReact(unassociatedEvents);
      this.setView({ step3EmptyMessageVisible: true, proposalReadyBannerVisible: false });
      
      this.updateStep3DeleteButtonState();
      return;
    }

    if (this.todayNotes.length > 0) {
      this.mountStep3NoteEditor();
      this._syncStep3NotesListToReact(unassociatedEvents);

      // Auto-select first note if none active
      if (this.todayNotes.length > 0 && !this.activeNotePath) {
        this.selectNoteForReview(this.todayNotes[0].path);
      } else if (this.activeNotePath) {
        // Re-evaluate active note selection
        const exists = this.todayNotes.some(n => n.path === this.activeNotePath);
        if (!exists) {
          this.selectNoteForReview(this.todayNotes[0].path);
        } else {
          this.selectNoteForReview(this.activeNotePath);
        }
      }
    } else {
      // If there are no today's notes but we have unassociated blocks
      this.restoreStep3NoteEditor();
      this._syncStep3NotesListToReact(unassociatedEvents);
      this.setView({ step3EmptyMessageVisible: true, proposalReadyBannerVisible: false });
    }

    this.updateStep3DeleteButtonState();
  },

  toggleBlockIgnored(eventId: string): void {
    if (this.ignoredBlockIds.has(eventId)) {
      this.ignoredBlockIds.delete(eventId);
    } else {
      this.ignoredBlockIds.add(eventId);
    }
    this.saveIgnoredBlocks();
    this.renderStep3();
  },

  async deleteCurrentNote(): Promise<void> {
    const deletedPath = this.activeNotePath || (typeof currentNote !== 'undefined' && currentNote ? currentNote.path : null);
    if (!deletedPath) return;

    const currentIndex = this.todayNotes.findIndex(note => note.path === deletedPath);
    await deleteCurrentNote();

    if (currentIndex >= 0) {
      const fallbackNote = this.todayNotes[currentIndex + 1] || this.todayNotes[currentIndex - 1] || null;
      this.activeNotePath = fallbackNote ? fallbackNote.path : null;
    } else {
      this.activeNotePath = null;
    }

    await this.renderStep3();
  },

  /**
   * Select a note inside the Step 3 Split Screen View
   */
  async selectNoteForReview(path: string): Promise<void> {
    if (typeof currentNote !== 'undefined' && currentNote && currentNote.path !== path) await this.saveOpenNote();
    this.activeNotePath = path;

    // Update active highlight classes
    this._syncStep3NotesListToReact();

    // Mount embedded Step 4 editor before populating it so React portal DOM exists synchronously
    this.mountStep3NoteEditor();

    // Call openNoteOverlay to populate it
    if (typeof openNoteOverlay === 'function') {
      await openNoteOverlay(path, null, null, false, null, { sameWindow: true, embeddedInDailyReview: true });
      if (typeof setOverlayViewMode === 'function') setOverlayViewMode(false);
      if (typeof metadataCollapsed !== 'undefined') {
        metadataCollapsed = true;
        if (typeof _applyMetadataCollapseState === 'function') _applyMetadataCollapseState();
        if (typeof _updateMetaTitlePreview === 'function') _updateMetaTitlePreview();
      }

      this.setStep3OverlayActionMode(true);
      this.hideStep3NotePreviewPane();
      this.updateNoteEditorLockState(path);
      
      // Intercept overlay and force it to stay hidden as overlay dialog
      this.setNoteEditOverlayVisible(false);
    }

    // If this note already has a ready proposal, show integrated proposal review
    const proposal = this.noteProposals && this.noteProposals[path];
    if (proposal && proposal.status === 'ready') {
      await this.renderIntegratedProposalView(path);
    } else {
      this.switchToRawEditor();
    }

    // Refresh mark reviewed button state
    this.updateMarkReviewedButtonState();
    this.updateStep3DeleteButtonState();
  },

  updateStep3DeleteButtonState(): void {},

  setStep3NoteItemState(notePath: string, { finalizing = false, reviewed = null }: { finalizing?: boolean; reviewed?: boolean | null } = {}): void {
    if (!notePath) return;
    this._finalizingNotePath = finalizing ? notePath : (this._finalizingNotePath === notePath ? null : this._finalizingNotePath);
    if (Array.isArray(this.todayNotes) && reviewed !== null) {
      const target = this.todayNotes.find(n => n && n.path === notePath);
      if (target) changeNote(target, { reviewed: Boolean(reviewed) });
    }
    this._syncStep3NotesListToReact();
  },

  isNoteReviewed(note: DailyReviewNoteItem | string | null | undefined): boolean {
    if (!note) return false;
    if (typeof note === 'object' && note.reviewed === true) return true;
    const path = typeof note === 'string' ? note : note.path;
    const id = typeof note === 'object' ? note.id : null;
    const allNotes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : (Array.isArray(this.todayNotes) ? this.todayNotes : []);
    const found = allNotes.find(m => (path && m.path === path) || (id && m.id === id));
    return !!(found && found.reviewed);
  },

  updateMarkReviewedButtonState(): void {},

  async toggleNoteReviewed(notePath: string, isReviewed: boolean): Promise<void> {
    const activeNote = typeof currentNote !== 'undefined' ? currentNote : null;
    let noteSnapshot: DailyReviewNoteItem;
    
    if (activeNote && activeNote.path === notePath) {
      noteSnapshot = { ...activeNote, reviewed: isReviewed };
      changeNote(activeNote, { reviewed: isReviewed });
    } else {
      const found = (typeof manifest !== 'undefined' ? manifest : []).find(n => n.path === notePath);
      if (!found) return;
      noteSnapshot = { ...found, reviewed: isReviewed };
    }

    this.setStep3NoteItemState(notePath, { finalizing: true });

    try {
      const originalHTML = await StorageAPI.readNoteContent(notePath);
      const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
      const changes = {
        title: noteSnapshot.title ?? parsed?.title ?? '',
        date: noteSnapshot.date ?? parsed?.date ?? '',
        group_tags: noteSnapshot.group_tags ?? parsed?.group_tags ?? [],
        major_topic_tags: noteSnapshot.major_topic_tags ?? parsed?.major_topic_tags ?? [],
        topic_tags: noteSnapshot.topic_tags ?? parsed?.topic_tags ?? [],
        extra_tags: noteSnapshot.extra_tags ?? parsed?.extra_tags ?? [],
        mainHTML: noteSnapshot.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
        summary: noteSnapshot.summary ?? parsed?.summary ?? '',
        reviewed: isReviewed
      };

      const updatedHTML = applyNoteEdits(originalHTML, changes);
      await StorageAPI.writeNoteContent(notePath, updatedHTML);

      const modified = new Date().toISOString();
      upsertManifest({
        ...noteSnapshot,
        ...changes,
        reviewed: isReviewed,
        originalHTML: updatedHTML,
        modified
      });
      await saveManifest({ force: true });

      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }

      broadcastSync({
        type: 'NOTE_SAVED',
        noteId: noteSnapshot.id || '',
        path: notePath,
        modified: new Date().toISOString()
      });

      const noteEntry = this.todayNotes.find(n => n.path === notePath);
      if (noteEntry) changeNote(noteEntry, { reviewed: isReviewed });
      
      this.setStep3NoteItemState(notePath, { finalizing: false, reviewed: isReviewed });
      this.updateMarkReviewedButtonState();
      
      if (activeNote && activeNote.path === notePath) {
        noteEditorRepository.set('isNoteReviewed', Boolean(isReviewed));
      }

      toast(isReviewed ? (t('dailyreview.noteValidatedToast') || 'Note validated') : t('dailyreview.noteUnvalidated'));
    } catch (e) {
      console.error('Toggle note reviewed failed:', e);
      this.setStep3NoteItemState(notePath, { finalizing: false, reviewed: !isReviewed });
      toast(t('dailyreview.noteReviewSaveFailed') || 'Save failed', true);
    }
  },

  /**
   * Mark current active note as reviewed
   */
  async markCurrentNoteAsReviewed(): Promise<void> {
    const allReviewed = this.todayNotes.every(note => this.isNoteReviewed(note));

    if (allReviewed) {
      this.navigateStep(1);
      return;
    }

    const activeNote = typeof currentNote !== 'undefined' ? currentNote : null;
    if (!this.activeNotePath || !activeNote) return;

    const notePath = this.activeNotePath;
    const noteSnapshot = { ...activeNote, reviewed: true };

    changeNote(activeNote, { reviewed: true });
    this.setStep3NoteItemState(notePath, { finalizing: true });

    const savePromise = typeof finalizeReviewedNoteSnapshot === 'function'
      ? finalizeReviewedNoteSnapshot(noteSnapshot)
      : Promise.resolve(false);

    // Switch to the next note sequentially if available
    const currentIndex = this.todayNotes.findIndex(n => n.path === this.activeNotePath);
    if (currentIndex >= 0 && currentIndex < this.todayNotes.length - 1) {
      const nextNote = this.todayNotes[currentIndex + 1];
      this.activeNotePath = nextNote.path;
      await this.selectNoteForReview(nextNote.path);
    }

    const saved = await savePromise;
    this.setStep3NoteItemState(notePath, { finalizing: false, reviewed: saved ? true : false });
    if (saved) {
      const noteEntry = this.todayNotes.find(n => n.path === notePath);
      if (noteEntry) changeNote(noteEntry, { reviewed: true });
      toast(t('dailyreview.noteValidatedToast'));
    } else {
      changeNote(activeNote, { reviewed: false });
      const noteEntry = this.todayNotes.find(n => n.path === notePath);
      if (noteEntry) changeNote(noteEntry, { reviewed: false });
      toast(t('dailyreview.noteReviewSaveFailed'), true);
    }
    if (typeof updateReviewNoteButtonState === 'function') {
      updateReviewNoteButtonState();
    }
  },
});
