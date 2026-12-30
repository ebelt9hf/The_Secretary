// Earlier versions of a note, and reading it again when the file changed.
import { resetUndo } from './undo';
import { closeAppModal, openAppModal } from '../../store/modalStore';
import { getDateInputElement, getMainEditorElement, getSummaryEditorElement, getTitleInputElement } from '../../store/noteEditorHostStore';
import { noteEditorModalsStoreBridge } from '../../store/noteEditorModalsStore';
import { setCurrentNote } from '../../store/selectionStore';
import { autoSaveNote, clearAutoSave, scheduleAutoSave } from './autosave';
import { _updateMetaTitlePreview } from './fields';
import { processAndExternalizeImages, resolveNoteImages } from './images';
import { syncImageStrip } from './imageStrip';
import { renderInspectorPanel } from './inspector';
import { updateNoteWindowTitle } from './noteWindow';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { _setUI, overlayWin, setNoteEditorUI } from './shared';
import { populateTagEditor, readTagEditor } from './tagEditor';
import type { OverlayNoteRecord, OverlaySnapshotItem } from './types';
import { syncPreview } from './viewMode';
import { populateWorkstreamEditor } from './workstreams';

declare const currentNote: OverlayNoteRecord | null | undefined;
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
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function renderLatexInElement(el: Element): void;
declare function applyNoteEdits(originalHTML: string | null | undefined, changes: Partial<OverlayNoteRecord>): string;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;

export async function openNoteHistoryModal(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  await renderNoteHistoryList();
  openAppModal('modal-note-history');
}
overlayWin().openNoteHistoryModal = openNoteHistoryModal;

export async function renderNoteHistoryList(): Promise<void> {
  if (!currentNote || !currentNote.path) return;

  const snapshots = await StorageAPI.listSnapshots(currentNote.path);

  const modalsBridge = noteEditorModalsStoreBridge;
  if (modalsBridge && typeof modalsBridge.syncNoteHistory === 'function') {
    _setUI('shareExport', { isHistoryEmpty: !snapshots || snapshots.length === 0 });
    const mapped = (snapshots || []).map((snap) => {
      const dateStr = snap.timestamp ? new Date(snap.timestamp).toLocaleString() : snap.dateStr;
      let localizedReason = snap.reason || 'snapshot';
      if (snap.reason === 'conflict-declined-remote') {
        localizedReason = (typeof t === 'function' ? t('sync.historyDeclinedRemote') : null) || 'Conflict: Declined Remote';
      } else if (snap.reason === 'conflict-declined-local') {
        localizedReason = (typeof t === 'function' ? t('sync.historyDeclinedLocal') : null) || 'Conflict: Declined Local';
      } else if (snap.reason === 'save-error' || snap.reason === 'save-failed') {
        localizedReason = (typeof t === 'function' ? t('history.reasonSaveError') : null) || 'Automatic backup (Save failed)';
      }
      return {
        id: snap.id,
        dateStr: String(dateStr || ''),
        localizedReason: String(localizedReason || ''),
        size: Number(snap.size || 0),
      };
    });
    modalsBridge.syncNoteHistory({
      snapshots: mapped,
      onRestore: async (snapshotId: string) => {
        await restoreSnapshotFromUI(snapshotId);
      },
    });
  }
}
window.renderNoteHistoryList = renderNoteHistoryList;

/** Keeps the note as it is in the editor now: with its title, date, tags and summary, not only the text. */
export async function saveSnapshotOfEditor(reason: string): Promise<void> {
  const note = currentNote;
  const ta = getMainEditorElement();
  if (!note?.path || !ta) return;
  const summaryEl = getSummaryEditorElement();
  for (const el of [ta, summaryEl]) {
    el?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(box => box.toggleAttribute('checked', box.checked));
  }
  const text = typeof window.cleanHtmlBeforeSave === 'function' ? window.cleanHtmlBeforeSave(ta.innerHTML) : ta.innerHTML;
  const summary = summaryEl ? summaryEl.innerHTML : note.summary || '';
  const changes = {
    ...note,
    title: getTitleInputElement()?.value.trim() || note.title || '',
    date: getDateInputElement()?.value.trim() || note.date || '',
    group_tags: readTagEditor('editor-group'),
    major_topic_tags: readTagEditor('editor-major'),
    topic_tags: readTagEditor('editor-topic'),
    extra_tags: readTagEditor('editor-extra'),
  };
  const html = applyNoteEdits(note.originalHTML, {
    ...changes,
    mainHTML: await processAndExternalizeImages(text),
    summary: await processAndExternalizeImages(summary),
  });
  await StorageAPI.saveSnapshot?.(note.path, html, reason);
}

/** Some versions only have the text of the note. The rest is then taken from the note as it is. */
function completeVersion(html: string, note: OverlayNoteRecord): string {
  if (/<(html|main|head)[\s>]/i.test(html)) return html;
  return applyNoteEdits(note.originalHTML, { ...note, mainHTML: html });
}

export async function restoreSnapshotFromUI(snapshotId: string): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const confirmed = await showConfirmDialog(t('confirm.rollbackNote') || 'Roll back note to this revision? An automatic snapshot of your current content will be preserved.', { confirmLabel: t('history.restore') || 'Restore' });
  if (!confirmed) return;

  try {
    // What was typed last belongs to the version that is kept
    clearAutoSave();
    await autoSaveNote({ silent: true });
    const note = currentNote;
    const saved = await StorageAPI.restoreSnapshot(note.path || '', snapshotId);
    const restored = completeVersion(saved, note);
    if (restored !== saved) await StorageAPI.writeNoteContent(note.path || '', restored);
    await showNoteHTMLInEditor(restored);
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();

    await renderNoteHistoryList();
    closeAppModal('modal-note-history');
    toast(t('history.restoredSuccess') || 'Note restored to selected revision!');
  } catch (err: unknown) {
    toast((err as { message?: string })?.message || String(err), true);
  }
}
window.restoreSnapshotFromUI = restoreSnapshotFromUI;

export async function createManualSnapshotFromUI(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  try {
    await saveSnapshotOfEditor('manual');
    await renderNoteHistoryList();
    toast(t('history.snapshotCreated') || 'Snapshot saved successfully!');
  } catch (err: unknown) {
    toast((err as { message?: string })?.message || String(err), true);
  }
}
overlayWin().createManualSnapshotFromUI = createManualSnapshotFromUI;

/** Shows a saved version of the open note in the editor: text, summary, title, date and tags. */
async function showNoteHTMLInEditor(html: string): Promise<void> {
  const parsed = parseNoteHTML(html);
  setCurrentNote({ ...currentNote, originalHTML: html, ...parsed });
  if (!currentNote) return; // it was set just above
  setNoteEditorUI('title', currentNote.title || '');
  setNoteEditorUI('date', currentNote.date || '');
  const summaryEl = getSummaryEditorElement();
  if (summaryEl) {
    summaryEl.innerHTML = await resolveNoteImages(currentNote.summary || '<p><br></p>');
    if (typeof renderLatexInElement === 'function') renderLatexInElement(summaryEl);
    resetUndo(summaryEl);
  }
  
  const ta = getMainEditorElement();
  if (ta) {
    let cleanHTML = parsed.mainHTML || '<p><br></p>';
    if (typeof resolveNoteImages === 'function') {
      cleanHTML = await resolveNoteImages(cleanHTML, { whileScrolling: true });
    }
    if (typeof window.cleanHtmlBeforeSave === 'function') {
      cleanHTML = window.cleanHtmlBeforeSave(cleanHTML);
    }
    ta.innerHTML = cleanHTML;
    if (typeof renderLatexInElement === 'function') renderLatexInElement(ta);
    resetUndo(ta);
  }
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('editor-group', currentNote.group_tags, 'group');
    populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
    populateTagEditor('editor-topic', currentNote.topic_tags, 'topic');
    populateTagEditor('editor-extra', currentNote.extra_tags, 'extra');
  }
  if (typeof populateWorkstreamEditor === 'function') populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();
  syncPreview();
  updateNoteWindowTitle(currentNote);
  if (typeof renderInspectorPanel === 'function') renderInspectorPanel().catch(() => {});
  if (typeof syncImageStrip === 'function') syncImageStrip();
  if (typeof _renderPlannerBlocksForNote === 'function' && currentNote?.id) {
    _renderPlannerBlocksForNote(currentNote.id);
  }
}

export async function reloadNoteFromDisk(): Promise<void> {
  if (!currentNote?.path) return;
  try {
    const html = await StorageAPI.readNoteContent(currentNote.path);
    await showNoteHTMLInEditor(html);
    dismissReloadBanner();
    toast(t('common.noteReloaded'));
  } catch(e: unknown) { toast(t('common.reloadFailed', { message: (e as { message?: string })?.message || String(e) }), true); }
}

export function dismissReloadBanner(): void {
  setNoteEditorUI('isReloadBannerVisible', false);
}
