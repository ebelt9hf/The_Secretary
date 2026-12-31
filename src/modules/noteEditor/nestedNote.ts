// A second note, opened on top of the first.
import { noteEditorStoreBridge } from '../../store/noteEditorHostStore';
import { saveCurrentNote } from './autosave';
import { resolveNoteImages } from './images';
import { appBridge, setOverlaysUI } from './shared';
import { editorState } from './state';
import type { OverlayNoteRecord, OverlaySnapshotItem } from './types';

declare const manifest: OverlayNoteRecord[];
declare let editMode: boolean;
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
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function colorForGroup(group: string): { bg: string; text: string; [key: string]: any };

export async function openNestedNote(path: string): Promise<void> {
  const editorBridge = noteEditorStoreBridge;
  if (!editorBridge || typeof editorBridge.syncNestedNote !== 'function') return;

  editorState.currentNestedNotePath = path;
  setOverlaysUI('nestedNote', true);
  const loadingTitle = t('common.loading') || 'Loading…';

  editorBridge.syncNestedNote({
    visible: true,
    loading: true,
    path,
    title: loadingTitle,
    date: '',
    tags: [],
    bodyHtml: '',
  });

  try {
    const html = await StorageAPI.readNoteContent(path);
    if (editorState.currentNestedNotePath !== path) return;
    const parsed = parseNoteHTML(html);

    // Resolve any pasted images/tokens
    let finalHTML = parsed.mainHTML || '';
    if (parsed.images) {
      const parsedImages = parsed.images;
      Object.keys(parsedImages).forEach(tok => {
        finalHTML = finalHTML.replaceAll(tok, () => parsedImages[tok]);
      });
    }
    finalHTML = await resolveNoteImages(finalHTML);
    if (editorState.currentNestedNotePath !== path) return;

    const noteTitle = parsed.title || path.split('/').pop() || '';
    const rawTags = [...(parsed.group_tags || []), ...(parsed.major_topic_tags || []), ...(parsed.topic_tags || [])];
    const tags = rawTags.map(tagLabel => {
      const tc = colorForGroup(tagLabel);
      return { label: tagLabel, bg: tc.bg, text: tc.text };
    });

    editorBridge.syncNestedNote({
      visible: true,
      loading: false,
      path,
      title: noteTitle,
      date: parsed.date || '',
      tags,
      bodyHtml: finalHTML,
    });
  } catch (e: unknown) {
    if (editorState.currentNestedNotePath !== path) return;
    const errTitle = t('common.couldNotLoadNote') || 'Error';
    editorBridge.syncNestedNote({
      visible: true,
      loading: false,
      path,
      title: errTitle,
      date: '',
      tags: [],
      bodyHtml: '',
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

export function closeNestedNoteOverlay(): void {
  const editorBridge = noteEditorStoreBridge;
  if (editorBridge && typeof editorBridge.syncNestedNote === 'function') {
    editorBridge.syncNestedNote({
      visible: false,
      loading: false,
      path: null,
      title: '',
      tags: [],
      bodyHtml: '',
    });
  }
  editorState.currentNestedNotePath = null;
  setOverlaysUI('nestedNote', false);
}
if (typeof window !== 'undefined') {
  window.openNestedNote = openNestedNote;
}

export function popoutNestedNoteToWindow(): void {
  if (!editorState.currentNestedNotePath) return;
  if (editMode && typeof saveCurrentNote === 'function') {
    saveCurrentNote(true);
  }
  const path = editorState.currentNestedNotePath;
  const note = (manifest || []).find(n => n.path === path);
  const noteId = note ? note.id : null;
  const bridge = appBridge();
  if (bridge?.noteWindow?.open) {
    bridge.noteWindow.open(noteId, path);
    closeNestedNoteOverlay();
  }
}
window.popoutNestedNoteToWindow = popoutNestedNoteToWindow;
