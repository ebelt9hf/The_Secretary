// Creates a new note.
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { withNoteWindow } from '../../services/noteWindowReservation';
import { closeAppModal } from '../../store/modalStore';
import { getContainerElement } from '../../store/noteEditorHostStore';
import type { UiValues } from '../../types/secretary';
import { processAndExternalizeImages } from './images';
import { openNoteOverlay } from './open';
import { _setUI, _uiRepo, overlayWin } from './shared';
import { normalizeRawTodoTagsInTextAndAdjustCursor, processDoneCommandsInText } from './todoText';
import type { OverlayNoteRecord, OverlayPlannerEvent, OverlaySnapshotItem } from './types';

declare const plannerEvents: OverlayPlannerEvent[];
declare let activeTab: string;
declare const _imgTokenMap: Record<string, string>;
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
declare function mdToPreviewHTML(md: string): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteOrId: OverlayNoteRecord | string): string;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function buildNewNoteHTML(note: OverlayNoteRecord): string;
declare function switchTab(tab: string): Promise<void> | void;
declare function renderBoard(): void;
declare function renderFilterChips(): void;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void>;
declare function normalizePlannerLinkedNoteIds(ids: unknown, primaryId?: string): string[];
declare function extractPlannerCollaborators(ev: OverlayPlannerEvent): string[];

// New Note modal tab stub for backward compatibility
export function showMdTab(_tab?: string): void {}

export async function showNewNote(): Promise<void> {
  // Changing the tab closes the open note, so it comes first
  await withNoteWindow(async () => {
    if (activeTab !== 'notes') await switchTab('notes');
    await openNoteOverlay(null);
  });
}

export async function createNewNote(): Promise<void> {
  const draft = _uiRepo('newNoteDraft');
  const field = (key: keyof UiValues['newNoteDraft']) => String(draft?.get(key) || '').trim();
  const title = field('title');
  const date  = field('date');
  const group = field('group');
  const major = field('major');
  const topic = field('topic');
  // The task helpers edit the textarea itself (text and cursor); the draft then takes the result.
  const nnContent = getContainerElement('nn-content') as HTMLTextAreaElement | null;
  if (nnContent) {
    normalizeRawTodoTagsInTextAndAdjustCursor(nnContent);
    await processDoneCommandsInText(nnContent.value, nnContent);
  }
  if (nnContent) _setUI('newNoteDraft', { content: nnContent.value });
  const md    = field('content');

  if (!title) { toast(t('common.titleRequired'), true); return; }
  if (!date)  { toast(t('common.dateRequired'),  true); return; }
  await withNoteWindow(() => saveNewNote({ title, date, group, major, topic, md }));
}

async function saveNewNote({ title, date, group, major, topic, md }: Record<'title' | 'date' | 'group' | 'major' | 'topic' | 'md', string>): Promise<void> {

  // Convert markdown → HTML for storage
  let mainHTML = md ? mdToPreviewHTML(md) : '<p></p>';
  for (const token in _imgTokenMap) {
    if (Object.prototype.hasOwnProperty.call(_imgTokenMap, token) && mainHTML.includes(token)) {
      mainHTML = mainHTML.replaceAll(token, () => _imgTokenMap[token]);
    }
  }
  mainHTML = await processAndExternalizeImages(mainHTML);

  const id        = generateNoteId();
  const path      = getCanonicalNotePath(id);

  const note: OverlayNoteRecord = {
    id,
    path, title, date,
    group_tags:       group ? [group] : [],
    major_topic_tags: major ? [major] : [],
    topic_tags:       topic ? [topic] : [],
    extra_tags:       [],
    mainHTML,
  };

  try {
    await StorageAPI.writeNoteContent(path, buildNewNoteHTML(note));
    upsertManifest(note);
    await saveManifest();
    await rebuildIndexHTML();
    renderFilterChips();
    await renderBoard();

    // Link newly created sync note to the collaborator's next scheduled sync planner event
    if (group && group.toLowerCase() === 'sync' && topic && typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
      const key = topic.trim().toLowerCase();
      const unsyncedSyncEv = plannerEvents.find(ev => {
        if ((ev.type || '').toLowerCase() !== 'sync') return false;
        if (ev.noteId) return false;
        const names = typeof extractPlannerCollaborators === 'function' ? extractPlannerCollaborators(ev) : [ev.title || ''];
        return names.some(n => n.trim().toLowerCase() === key);
      });

      if (unsyncedSyncEv) {
        changePlannerEvent(unsyncedSyncEv, { noteId: id });
        if (typeof normalizePlannerLinkedNoteIds === 'function') {
          changePlannerEvent(unsyncedSyncEv, { linkedNoteIds: normalizePlannerLinkedNoteIds([id, ...(unsyncedSyncEv.linkedNoteIds || [])], id) });
        }
        if (typeof savePlanner === 'function') {
          await savePlanner();
        }
        if (typeof renderPlanner === 'function') {
          renderPlanner();
        }
      }
    }

    closeAppModal('modal-new-note');
    _setUI('newNoteDraft', { title: '', content: '', major: '' });
    await openNoteOverlay(path);
    if (activeTab !== 'notes') await switchTab('notes');
    toast(t('common.noteCreated'));
  } catch (e: unknown) { toast(t('common.couldNotCreateNote', { message: (e as { message?: string })?.message || String(e) }), true); }
}
if (typeof window !== 'undefined') {
  overlayWin().createNewNote = createNewNote;
}
