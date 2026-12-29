// Marks a note as reviewed.
import { changeNote } from '../../store/domain/notesStore';
import { noteEditorStoreBridge } from '../../store/noteEditorHostStore';
import type { Draft } from '../../types/draft';
import { dailyReviewCtrl, setNoteEditorUI } from './shared';
import type { OverlayNoteRecord, OverlaySaveChanges, OverlaySnapshotItem } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare let activeTab: string;
declare const StorageAPI: {
  _deleteNoteTier1?: (id: string, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  writeAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  readAsset?: (relPath: string) => Promise<string | null>;
  on?: (event: string, cb: (e: any) => void) => void;
  saveSnapshot?: (path: string, html: string, reason?: string) => Promise<void>;
  listSnapshots: (path: string) => Promise<OverlaySnapshotItem[]>;
  restoreSnapshot: (path: string, snapshotId: string) => Promise<string>;
  getNoteFromCache: (path: string) => string | null | undefined;
};
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function applyNoteEdits(originalHtml: string | null | undefined, changes: OverlaySaveChanges): string;
declare function updateNoteAtPath(path: string, updater: (data: Draft<OverlayNoteRecord>) => Promise<OverlayNoteRecord> | OverlayNoteRecord): Promise<void>;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function renderPlanner(): void;
declare function updateNoteInCollabIndex(noteOrPath: OverlayNoteRecord | string): Promise<void> | void;

export async function finalizeReviewedNoteSnapshot(noteSnapshot: OverlayNoteRecord | null | undefined): Promise<boolean> {
  if (!noteSnapshot || !noteSnapshot.path) return false;

  try {
    const originalHTML = noteSnapshot.originalHTML || await StorageAPI.readNoteContent(noteSnapshot.path);
    const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
    const changes: OverlaySaveChanges = {
      title: noteSnapshot.title ?? parsed?.title ?? '',
      date: noteSnapshot.date ?? parsed?.date ?? '',
      group_tags: noteSnapshot.group_tags ?? parsed?.group_tags ?? [],
      major_topic_tags: noteSnapshot.major_topic_tags ?? parsed?.major_topic_tags ?? [],
      topic_tags: noteSnapshot.topic_tags ?? parsed?.topic_tags ?? [],
      extra_tags: noteSnapshot.extra_tags ?? parsed?.extra_tags ?? [],
      mainHTML: noteSnapshot.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
      summary: noteSnapshot.summary ?? parsed?.summary ?? '',
      reviewed: true
    };

    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(noteSnapshot.path, updatedHTML);

    const modified = new Date().toISOString();
    upsertManifest({
      ...noteSnapshot,
      ...changes,
      reviewed: true,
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
      path: noteSnapshot.path,
      modified
    });

    try { await updateNoteInCollabIndex(noteSnapshot.path as unknown as OverlayNoteRecord); } catch (e) {}
    return true;
  } catch (e) {
    console.error('Finalize note review failed:', e);
    return false;
  }
}

export function updateReviewNoteButtonState(): void {
  if (!currentNote) return;

  const hostMode = (typeof window !== 'undefined' && noteEditorStoreBridge?.getHost)
    ? noteEditorStoreBridge.getHost()
    : null;
  const drCtrl = dailyReviewCtrl();
  const isDailyReviewActive = hostMode
    ? hostMode === 'daily-review-step3'
    : (
        !!drCtrl
        && drCtrl.currentStep === 4
        && typeof activeTab !== 'undefined'
        && activeTab === 'daily-review'
      );

  // NoteEditorHeader renders the validate button's label and tooltip from isNoteReviewed.
  setNoteEditorUI('isNoteReviewed', !!currentNote.reviewed);
  setNoteEditorUI('isValidateVisible', !!isDailyReviewActive);
  setNoteEditorUI('isCloseVisible', !isDailyReviewActive);
}

export async function toggleCurrentNoteReviewed(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const targetState = !currentNote.reviewed;
  const drCtrl = dailyReviewCtrl();
  if (drCtrl && typeof drCtrl.toggleNoteReviewed === 'function') {
    await drCtrl.toggleNoteReviewed(currentNote.path, targetState);
  } else {
    changeNote(currentNote, { reviewed: targetState });
    await updateNoteAtPath(currentNote.path, data => {
      data.reviewed = targetState;
      return data;
    });
  }
  updateReviewNoteButtonState();
}
window.updateReviewNoteButtonState = updateReviewNoteButtonState;
window.toggleCurrentNoteReviewed = toggleCurrentNoteReviewed;
