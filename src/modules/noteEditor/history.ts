// Earlier versions of a note, and reading it again when the file changed.
import { closeAppModal, openAppModal } from '../../store/modalStore';
import { getMainEditorElement, getSummaryEditorElement } from '../../store/noteEditorHostStore';
import { noteEditorModalsStoreBridge } from '../../store/noteEditorModalsStore';
import { setCurrentNote } from '../../store/selectionStore';
import { scheduleAutoSave } from './autosave';
import { _updateMetaTitlePreview } from './fields';
import { resolveNoteImages } from './images';
import { syncImageStrip } from './imageStrip';
import { renderInspectorPanel } from './inspector';
import { updateNoteWindowTitle } from './noteWindow';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { _setUI, overlayWin, setNoteEditorUI } from './shared';
import { populateTagEditor } from './tagEditor';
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

export async function restoreSnapshotFromUI(snapshotId: string): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const confirmed = await showConfirmDialog(t('confirm.rollbackNote') || 'Roll back note to this revision? An automatic snapshot of your current content will be preserved.', { confirmLabel: t('history.restore') || 'Restore' });
  if (!confirmed) return;

  try {
    const restoredContent = await StorageAPI.restoreSnapshot(currentNote.path, snapshotId);
    await showNoteHTMLInEditor(restoredContent);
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
  const ta = getMainEditorElement();
  const taInput = ta as unknown as { value?: string } | null;
  const content = (ta && ta.contentEditable === 'true') ? ta.innerHTML : (currentNote?.mainHTML || taInput?.value || '');

  try {
    await StorageAPI.saveSnapshot?.(currentNote.path, content, 'manual');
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
  }
  
  const ta = getMainEditorElement();
  if (ta) {
    let cleanHTML = parsed.mainHTML || '<p><br></p>';
    if (typeof resolveNoteImages === 'function') {
      cleanHTML = await resolveNoteImages(cleanHTML);
    }
    if (typeof window.cleanHtmlBeforeSave === 'function') {
      cleanHTML = window.cleanHtmlBeforeSave(cleanHTML);
    }
    ta.innerHTML = cleanHTML;
    if (typeof renderLatexInElement === 'function') renderLatexInElement(ta);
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
