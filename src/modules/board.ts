// ── Secretary: Notes Board ──
import { isPhone } from '../services/touch';
import { EVENT, STOP, onAction } from '../services/inlineActions';
import { sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import { dayHeading } from '../services/dateNames';
import type React from 'react';
import { noteEditorRepository } from '../store/ui/noteEditorRepository';
import {
  getMapScrollSentinelElement,
  addReaderNotesWithFlush,
  getReaderNoteElement,
  getSwimlaneBoardElement,
  setReaderActiveIdxStore,
  setReaderNoteContentStore,
  setWorkspaceBoardModeWithFlush,
  syncNotesBoardWithFlush,
} from '../store/workspaceBoardStore';
import {
  closeBreadcrumbDropdownWithAttrs,
  closeLabelManagerDropdownStore,
  focusLabelManagerPrimaryInputStore,
  getLabelManagerFormValues,
  getOpenBreadcrumbLevelSnapshot,
  openBoardContextMenuStore,
  openBreadcrumbDropdownStore,
  pickLabelManagerSuggestionStore,
  registerOpenBreadcrumbTrigger,
  syncLabelManagerWithFlush,
} from '../store/boardOverlaysStore';
import {
  getNotesScrollHudElement,
  syncBreadcrumbBarStore,
  syncScrollHudStore,
  syncWorkstreamBarStore,
} from '../store/notesChromeStore';
import {
  getAppBodyElement,
  getAppMainElement,
} from '../store/appChromeStore';
import {
  getMainEditorElement,
} from '../store/noteEditorHostStore';
import {
  refreshFilterBarStore,
  setNotesToolbarState,
  toggleNotesFilterBarStore,
} from '../store/notesToolbarStore';
import {
  openTrashBin,
  refreshTrashBin,
} from '../store/trashBinStore';
import { closeAppModal, openAppModal } from '../store/modalStore';
import type {
  BreadcrumbDropdownIcon,
  FilterBarSnapshot,
  NotesBoardCardData,
  NotesBoardCardTag,
  NotesBoardLaneData,
  NotesBoardLanesCallbacks,
  NotesBoardMapMilestoneData,
  NotesBoardSubTabData,
  NotesBoardViewState,
} from '../types/secretary';
import { iconHtml } from '../services/iconHtml';
import { changePlannerEvent } from '../store/domain/plannerDataStore';
import { changeTodo } from '../store/domain/todosStore';
import { changeNote, setNotes } from '../store/domain/notesStore';
import { setCurrentNote } from '../store/selectionStore';

interface BoardPlannerEvent {
  readonly id: string;
  readonly type?: string;
  readonly title?: string;
  readonly noteTitle?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly noteId?: string;
  readonly notePath?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly recurrenceId?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly workstream?: string;
  readonly [key: string]: unknown;
}

interface BoardNoteRecord {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly time?: string;
  readonly modified?: string;
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly other_tags?: readonly string[];
  readonly summary?: string;
  readonly preview?: string;
  readonly mainHTML?: string;
  readonly isPlannedNote?: boolean;
  readonly isPastBlocWithoutNote?: boolean;
  readonly event?: BoardPlannerEvent;
  readonly [key: string]: unknown;
}

interface BoardTodoRecord {
  readonly id: string;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly workstream?: string;
  readonly major_topic_tags?: readonly string[];
  readonly [key: string]: unknown;
}

interface BoardParsedNote {
  id?: string;
  title?: string;
  date?: string;
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
  mainHTML?: string;
  summary?: string;
  [key: string]: unknown;
}

interface BoardLabelManagerState {
  type: string;
  label: string;
  tab: 'rename' | 'merge' | 'promote' | 'split';
  partitionType: string;
  promoteType: string;
  mergeTargetValue?: string;
  mergeTargetNonce?: number;
}

interface BoardTopicMemoryEntry {
  key?: string;
  topicName?: string;
  status?: string;
  pinned?: boolean;
}

declare const manifest: BoardNoteRecord[];
declare const todosManifest: BoardTodoRecord[];
declare const plannerEvents: BoardPlannerEvent[];
declare const currentNote: BoardNoteRecord | null | undefined;
declare let activeFilter: { type: string; value: string } | null;
declare let activeGroup: string;
declare let laneAxis: string;
declare let laneSubcols: Record<string, string>;
declare let laneSortMode: string;
declare let groupNavState: string;
declare let notesViewMode: string;
declare let mapZoomLevel: string;
declare let notesReaderTarget: { type: string; value: string } | null;
declare let weekSubGrouping: string;
declare let searchQuery: string;
declare let searchInContent: boolean;
declare let searchCaseSensitive: boolean;
declare let searchRegex: boolean;
declare let labelManagerState: BoardLabelManagerState | null;
declare let _topicMemoriesIndexCache: { topics?: BoardTopicMemoryEntry[] } | null | undefined;

declare const activeTab: string;
declare const boardMode: string;
declare const collapsedLanes: Set<string>;
declare const maximizedLanes: Set<string>;
declare const laneLimits: Record<string, number>;
declare const expandedLaneVal: string | null | undefined;
declare const weekCutoffWeeks: number;
declare const notesTreeOpenNodes: Set<string>;
declare const notePreviewCache: Record<string, { text?: string; highlights?: string[] } | string | undefined>;
declare const noteContentCache: Record<string, { modified?: string; text: string } | undefined>;
declare const htmlLRUCache: Map<string, { modified?: string; text: string }>;
declare const HTML_LRU_LIMIT: number;
declare const _topicMemoryFileCache: Map<string, BoardTopicMemoryEntry> | undefined;
declare const workstreamCustomOrder: string[] | undefined;
declare const favoriteRegistryProjects: Set<string> | undefined;

declare const StorageAPI: {
  readManyNotes: (paths: string[], onNote: (path: string, content: string) => void, options?: { onlyOnDevice?: boolean; isStopped?: () => boolean }) => Promise<void>;
  _deleteNoteTier1?: (noteId: string | null, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  restoreFromTrash: (filename: string) => Promise<{ path: string; content: string; title?: string }>;
  permanentDeleteFromTrash: (filename: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
};

declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function word(nounKey: string, count: number): string;
declare function slugify(text: string): string;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function showConfirmDialog(message: string, options?: Record<string, unknown>): Promise<boolean>;
declare function showPromptDialog(message: string, defaultValue?: string, options?: Record<string, unknown>): Promise<string | null>;
declare function getNoteByPath(path: string): BoardNoteRecord | null;
declare function saveManifest(options?: { force?: boolean }): Promise<void>;
declare function saveTodosManifest(options?: Record<string, unknown>): Promise<void>;
declare function savePlanner(): Promise<void>;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function renderTodosBoard(): void;
declare function refreshTodoViews(): void;
declare function addRestoredNote(path: string, html: string, title?: string): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function readNoteText(html: string): string;
declare function parseNoteHTML(html: string): BoardParsedNote;
declare function applyNoteEdits(originalHTML: string, changes: Record<string, unknown>): string;
declare function htmlToPlainText(html: string | null | undefined): string;
declare function buildNoteHighlightSectionHTML(highlights: string[], opts?: { compact?: boolean; label?: string | null; showAll?: boolean }): string;
declare function openNoteOverlay(
  path: string | null,
  group?: string | null,
  major?: string | null,
  arg4?: boolean,
  arg5?: unknown,
  options?: Record<string, unknown>
): Promise<unknown> | unknown;
declare function openNoteOverlayInEditMode(path: string): Promise<unknown> | unknown;
declare function closeNoteOverlay(forceCloseAll?: boolean): Promise<void>;
declare function openNoteForEvent(event: BoardPlannerEvent | unknown): Promise<unknown> | unknown;
declare function populateTagEditor(containerId: string, tags: readonly string[], type: string, onChange?: unknown): void;
declare function updateTitleRenameHint(): void;
declare function syncPreview(): void;
declare function getStartOfDay(): Date;
declare function addDays(date: Date, days: number): Date;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function formatLocalDateValue(date: Date | string): string;
declare function formatMonthShort(date: Date): string;
declare function getDayName(index: number): string;
declare function parseFlexibleTimestamp(dateStr: string | number | null | undefined): number;
declare function colorForGroup(name: unknown): { bg: string; text: string };
declare function hslWithAlpha(hsl: string, alpha: number | string): string;
declare function lruGet<K, V>(cacheMap: Map<K, V>, key: K, opts?: Record<string, unknown>): V | undefined;
declare function lruSet<K, V>(cacheMap: Map<K, V>, key: K, value: V, limit: number): void;
declare function detectWorkstreamsForNote(note: BoardNoteRecord): string[];
declare function normalizeWorkstreamKey(name: string): string;
declare function sanitizeTopicMemoryKey(name: string): string;
declare function getPlannerEventsForNote(noteId: string): BoardPlannerEvent[];
declare function initCardPreviews(): void;
declare function renderExpandedLaneView(): Promise<void>;
declare function openLaneFocus(laneVal: string): void;
declare function closeLaneFocus(): void;
declare function updateSubRowVisibility(): void;
declare function prefsLaneSortChanged(val: string): void;
declare function getLabelTypeTitle(type: string): string;
declare function knownTagsForType(type: string): string[];
declare function getNotesByLabel(type: string, label: string): BoardNoteRecord[];
declare function getSplitBuckets(sourceType: string, sourceLabel: string, partitionType: string): Array<[string, BoardNoteRecord[]]>;
declare function renameLabelAcrossNotes(type: string, fromLabel: string, toLabel: string): Promise<number>;
declare function mergeLabelAcrossNotes(type: string, sourceLabel: string, targetLabel: string): Promise<number>;
declare function promoteLabelAcrossNotes(sourceType: string, label: string, targetType: string, targetLabel?: string): Promise<number>;
declare function splitLabelAcrossNotes(sourceType: string, sourceLabel: string, partitionType: string, bucketMappings: Record<string, string>): Promise<number>;
declare function removeLabelAcrossNotes(type: string, label: string): Promise<number>;
declare function resolveNoteImages(html: string): Promise<string>;

const boardWin = (): Record<string, any> => window as unknown as Record<string, any>;
const boardGlobal = (): Record<string, any> => globalThis as unknown as Record<string, any>;

// ═══ Notes Board DnD ═══

let _draggingFromLane: string | null = null; // set on dragstart, used to block same-lane hover

function attachNotesBoardDnD(): void {
  // Drag and drop handlers are bound declaratively inside NotesBoardView.tsx
}

function noteBoardDragStart(e: React.DragEvent<HTMLElement> | DragEvent): void {
  const target = e.currentTarget as HTMLElement | null;
  const card = target?.closest('.sl-card') as HTMLElement | null;
  if (!card || !e.dataTransfer) return;
  _draggingFromLane = card.dataset.laneVal ?? null;
  e.dataTransfer.setData('text/plain', JSON.stringify({
    path:    card.dataset.path,
    laneVal: card.dataset.laneVal
  }));
  e.dataTransfer.effectAllowed = 'copyMove';
  card.classList.add('note-dragging');
}

function noteBoardDragEnd(e: React.DragEvent<HTMLElement> | DragEvent): void {
  _draggingFromLane = null;
  const target = e?.currentTarget as HTMLElement | null;
  const card = target?.closest?.('.sl-card');
  if (card) card.classList.remove('note-dragging');
}

// ─── Event delegation: board-level click listener (one-time setup) ────────────
let _boardInteractionsReady = false;
function setupBoardInteractions(): void {
  const board = getSwimlaneBoardElement();
  if (typeof initNotesScrollIndicator === 'function') {
    initNotesScrollIndicator();
  }
  if (!board || _boardInteractionsReady) return;
  _boardInteractionsReady = true;
}

// Right-click context menu on note cards — offers quick actions (edit/open/create/copy/delete)
function onNoteCardContextMenu(e: React.MouseEvent | MouseEvent, path: string): void {
  try {
    e.preventDefault();
    openBoardContextMenuStore({
      id: 'note-card-context-menu',
      className: 'note-card-context-menu',
      pageX: e.pageX,
      pageY: e.pageY,
      zIndex: 4000,
      items: [
        { id: 'edit', icon: 'edit', label: t('editor.editNote') || 'Edit Note', title: t('editor.editNoteTooltip'), onClick: async () => { await openNoteOverlayInEditMode(path); } },
        { id: 'open', icon: 'doc', label: t('board.openNote') || 'Open Note', title: t('board.openNoteTooltip'), onClick: async () => { await openNoteOverlay(path); } },
        { id: 'new-window', icon: 'newWindow', label: t('board.openInNewWindow') || 'Open in New Window', title: t('editor.openInNewWindowTooltip'), onClick: async () => { await openNoteOverlay(path, null, null, false, null, { openInNewWindow: true }); } },
        { id: 'new-from-this', icon: 'plus', label: t('board.newNoteFromThis') || 'New Note from This', title: t('board.newNoteFromThisTooltip'), onClick: async () => createNewNoteFromNote(path) },
        { id: 'copy-tags', icon: 'copy', label: t('board.copyTags') || 'Copy Tags', title: t('board.copyTagsTooltip'), onClick: async () => copyNoteTagsToClipboard(path) },
        { id: 'delete', icon: 'trash', label: t('editor.deleteNote') || 'Delete Note', title: t('editor.deleteNoteTooltip'), danger: true, onClick: async () => deleteNoteFromCard(path) },
      ],
    });
  } catch (err) { console.warn('Context menu failed', err); }
}

function onNoteCardClick(e: React.MouseEvent | MouseEvent, path: string): void {
  if (!e || e.defaultPrevented) return;
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    e.stopPropagation();
    openNoteOverlay(path, null, null, false, null, { openInNewWindow: true });
  }
}

function onNoteCardAuxClick(e: React.MouseEvent | MouseEvent, path: string): void {
  if (e && e.button === 1) {
    e.preventDefault();
    e.stopPropagation();
    openNoteOverlay(path, null, null, false, null, { openInNewWindow: true });
  }
}

function onLabelNavContextMenu(e: React.MouseEvent | MouseEvent, type: string, label: string): boolean {
  try {
    e.preventDefault();
    if (!label || label === '(Untagged)' || type === 'week') return false;
    openBoardContextMenuStore({
      id: 'label-nav-context-menu',
      className: 'note-card-context-menu label-nav-context-menu',
      pageX: e.pageX,
      pageY: e.pageY,
      zIndex: 2000,
      items: [
        {
          id: 'edit-label',
          icon: 'edit',
          label: `${t('board.editLabel') || 'Edit Label'}: ${label}`,
          title: t('board.editLabelTooltip', { value: label }),
          onClick: async () => openLabelManager(type, label),
        },
      ],
    });
    return false;
  } catch (err) {
    console.warn('Label context menu failed', err);
    return false;
  }
}

// Delete a note by path with confirmation dialog (no delayed delete/undo)
async function deleteNoteFromCard(path: string): Promise<void> {
  try {
    const meta = (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null)
      || (manifest && manifest.find(m => m && (m.path === path || m.path?.replace(/\\/g, '/') === String(path).replace(/\\/g, '/'))));
    if (!meta) return;
    const name = meta.title || path.split(/[\/\\]/).pop();
    const confirmed = await showConfirmDialog(t('confirm.deleteNote', { name }), { isDanger: true, confirmLabel: t('common.delete') || 'Delete' });
    if (!confirmed) return;

    // Move to Trash
    const deletedNoteId = meta.id || null;
    const targetPath = meta.path || String(path).replace(/\\/g, '/');

    // 1. Immediately delete from Tier 1 (RAM & IDB)
    try {
      if (typeof StorageAPI !== 'undefined' && StorageAPI._deleteNoteTier1) {
        await StorageAPI._deleteNoteTier1(deletedNoteId, targetPath);
      }
    } catch (e) {}

    const idx = manifest.findIndex(m => m && (m.path === targetPath || m.path === path || m.id === meta.id));
    if (idx >= 0) setNotes([...manifest.slice(0, idx), ...manifest.slice(idx + 1)]);

    // 2. Immediately clean up plannerEvents in memory
    if (deletedNoteId && typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
      let plannerChanged = false;
      plannerEvents.forEach(pe => {
        if (!pe) return;
        if (String(pe.noteId || '').trim() === deletedNoteId) {
          changePlannerEvent(pe, { noteId: '' });
          plannerChanged = true;
        }
        if (Array.isArray(pe.linkedNoteIds) && pe.linkedNoteIds.includes(deletedNoteId)) {
          changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => id !== deletedNoteId) });
          plannerChanged = true;
        }
      });
      if (plannerChanged) {
        if (typeof savePlanner === 'function') savePlanner().catch(() => {});
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
      }
    }

    // 3. Immediately clean up todosManifest in memory
    if (deletedNoteId && typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
      let todosChanged = false;
      todosManifest.forEach(td => {
        if (!td) return;
        if (String(td.noteId || '').trim() === deletedNoteId) {
          changeTodo(td, { noteId: '' });
          todosChanged = true;
        }
        if (Array.isArray(td.linkedNoteIds) && td.linkedNoteIds.includes(deletedNoteId)) {
          changeTodo(td, { linkedNoteIds: td.linkedNoteIds.filter(id => id !== deletedNoteId) });
          todosChanged = true;
        }
      });
      if (todosChanged && typeof saveTodosManifest === 'function') {
        saveTodosManifest().catch(() => {});
      }
    }

    // Close overlay if open for this note
    try {
      const curP = currentNote?.path ? currentNote.path.replace(/\\/g, '/') : null;
      if (curP && (curP === targetPath || currentNote?.id === meta.id)) {
        await closeNoteOverlay();
        setCurrentNote(null);
      }
    } catch(e) {}

    broadcastSync({ type: 'NOTE_DELETED', noteId: deletedNoteId, path: targetPath });
    toast(t('trash.noteMovedToTrash') || t('common.noteDeleted'));
    renderBoard();
    if (typeof renderPlanner === 'function') renderPlanner();

    await StorageAPI.moveToTrash(targetPath, { title: meta.title });
    await saveManifest();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.deleteFailed', { message: msg }), true);
  }
}

async function createNewNoteFromNote(path: string): Promise<void> {
  try {
    const html = await StorageAPI.readNoteContent(path);
    const parsed = parseNoteHTML(html);
    const grp = parsed.group_tags && parsed.group_tags[0] ? parsed.group_tags[0] : null;
    const maj = parsed.major_topic_tags && parsed.major_topic_tags[0] ? parsed.major_topic_tags[0] : null;
    // The tags and title below go into the editor of this window
    await openNoteOverlay(null, grp, maj, false, null, { sameWindow: true });
    // populate topic + extra tags
    try { populateTagEditor('editor-topic', parsed.topic_tags || [], 'topic'); } catch(e) {}
    try { populateTagEditor('editor-extra', parsed.extra_tags || [], 'extra'); } catch(e) {}
    noteEditorRepository.set('title', t('common.copyOf', { value: parsed.title || t('common.untitledNote') }));
    const ta = getMainEditorElement();
    if (ta) {
      if (ta.contentEditable === 'true') ta.innerHTML = '<p><br></p>';
      else (ta as unknown as HTMLTextAreaElement).value = '';
    }
    updateTitleRenameHint(); syncPreview();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.couldNotCreateNote', { message: msg }), true);
  }
}

async function copyNoteTagsToClipboard(path: string): Promise<void> {
  try {
    const html = await StorageAPI.readNoteContent(path);
    const parsed = parseNoteHTML(html);
    const parts: string[] = [];
    if ((parsed.group_tags||[]).length) parts.push(`${t('axis.groups')}: ` + parsed.group_tags!.join(', '));
    if ((parsed.major_topic_tags||[]).length) parts.push(`${t('week.major')}: ` + parsed.major_topic_tags!.join(', '));
    if ((parsed.topic_tags||[]).length) parts.push(`${t('axis.topics')}: ` + parsed.topic_tags!.join(', '));
    if ((parsed.extra_tags||[]).length) parts.push(`${t('editor.extra')}: ` + parsed.extra_tags!.join(', '));
    const txt = parts.join(' | ') || '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt);
      toast(t('common.copyTagsSuccess'));
    } else {
      await showPromptDialog(t('prompt.copyTags'), txt);
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.copyFailed', { message: msg }), true);
  }
}

// Duplicate definition removed — the undo-capable deleteNoteFromCard above is the only implementation.

// ═══ Trash Bin UI Handlers (React TrashBinModal) ═══
async function openTrashBinModal(): Promise<void> {
  openTrashBin();
}
boardWin().openTrashBinModal = openTrashBinModal;

async function renderTrashBinList(): Promise<void> {
  refreshTrashBin();
}
boardWin().renderTrashBinList = renderTrashBinList;

async function restoreNoteFromTrashUI(filename: string): Promise<void> {
  try {
    const { path, content, title } = await StorageAPI.restoreFromTrash(filename);
    await addRestoredNote(path, content, title);
    await renderTrashBinList();
    toast(t('trash.noteRestored') || 'Note restored successfully!');
    renderBoard();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    toast(t('common.saveFailed', { message: msg }), true);
  }
}
boardWin().restoreNoteFromTrashUI = restoreNoteFromTrashUI;

async function permanentDeleteTrashUI(filename: string): Promise<void> {
  const confirmed = await showConfirmDialog(t('confirm.permanentDelete') || 'Permanently delete this note? This action cannot be undone.', { isDanger: true });
  if (!confirmed) return;
  try {
    await StorageAPI.permanentDeleteFromTrash(filename);
    await renderTrashBinList();
    toast(t('trash.permanentlyDeleted') || 'Note permanently deleted.');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    toast(msg, true);
  }
}
boardWin().permanentDeleteTrashUI = permanentDeleteTrashUI;

async function emptyTrashFromUI(): Promise<void> {
  const confirmed = await showConfirmDialog(t('confirm.emptyTrash') || 'Permanently empty the entire trash bin? This action cannot be undone.', { isDanger: true });
  if (!confirmed) return;
  try {
    await StorageAPI.emptyTrash();
    await renderTrashBinList();
    toast(t('trash.trashEmptied') || 'Trash emptied.');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    toast(msg, true);
  }
}
boardWin().emptyTrashFromUI = emptyTrashFromUI;

function noteBoardLaneDragOver(e: React.DragEvent<HTMLElement> | DragEvent): void {
  const lane = e.currentTarget as HTMLElement | null;
  if (!lane || !e.dataTransfer || !e.dataTransfer.types.includes('text/plain')) return;
  if (lane.dataset.laneVal === _draggingFromLane) return; // same lane — no highlight, no drop
  e.preventDefault();
  lane.classList.add('note-drag-over');
  e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move';
}

function noteBoardLaneDragLeave(e: React.DragEvent<HTMLElement> | DragEvent): void {
  const lane = e.currentTarget as HTMLElement | null;
  lane?.classList.remove('note-drag-over');
}

async function noteBoardLaneDrop(e: React.DragEvent<HTMLElement> | DragEvent): Promise<void> {
  e.preventDefault();
  const lane = e.currentTarget as HTMLElement | null;
  if (!lane || !e.dataTransfer) return;
  lane.classList.remove('note-drag-over');
  try {
    const data = JSON.parse(e.dataTransfer.getData('text/plain')) as { path: string; laneVal: string };
    const { path, laneVal: fromVal } = data;
    const toVal = lane.dataset.laneVal;
    if (!toVal || toVal === fromVal) return;
    await retagNoteForLane(path, fromVal, toVal, e.ctrlKey);
  } catch(err) { console.warn('Note drop error', err); }
}

/**
 * Update a note's lane tag (group or major, based on laneAxis).
 * addOnly=true (Ctrl): adds toVal without removing fromVal.
 * addOnly=false: replaces fromVal with toVal.
 */
async function retagNoteForLane(path: string, fromVal: string, toVal: string, addOnly: boolean): Promise<void> {
  const entry = (typeof getNoteByPath === 'function' ? getNoteByPath(path) : null)
    || (manifest && manifest.find(m => m && (m.path === path || m.path?.replace(/\\/g, '/') === String(path).replace(/\\/g, '/'))));
  if (!entry) return;
  const targetPath = entry.path || String(path).replace(/\\/g, '/');
  let html: string;
  try { html = await StorageAPI.readNoteContent(targetPath); }
  catch(e) { toast(t('common.couldNotReadNote'), true); return; }

  const parsed = parseNoteHTML(html);
  const field = laneAxis === 'group' ? 'group_tags' : 'major_topic_tags';
  let tags = [...((parsed[field] as string[] | undefined) || [])];

  if (addOnly) {
    if (toVal !== '(Untagged)' && !tags.includes(toVal)) tags.push(toVal);
    else return; // nothing to do
  } else {
    tags = tags.filter(tag => tag !== fromVal);
    if (toVal !== '(Untagged)' && !tags.includes(toVal)) tags.push(toVal);
  }

  const changes = {
    title:             parsed.title || entry.title,
    date:              entry.date || '',
    group_tags:        field === 'group_tags'        ? tags : (parsed.group_tags || []),
    major_topic_tags:  field === 'major_topic_tags'  ? tags : (parsed.major_topic_tags || []),
    topic_tags:        parsed.topic_tags || [],
    extra_tags:        parsed.extra_tags || [],
    mainHTML:          parsed.mainHTML || '',
  };

  const updatedHTML = applyNoteEdits(html, changes);
  await StorageAPI.writeNoteContent(path, updatedHTML);
  changeNote(entry, {
    group_tags:       changes.group_tags,
    major_topic_tags: changes.major_topic_tags,
    modified:         new Date().toISOString(),
  });
  await saveManifest();
  toast(addOnly ? t('common.tagAdded', { tag: toVal }) : t('board.movedTo', { value: toVal }));
  renderBoard();
}
function renderGroupFilterChips(): void { /* groups rendered in the right filter panel via renderFilterChips() */ }

function clearGroupFilter(): void {
  activeGroup = 'All';
  renderBoard();
}

function renderHierarchicalNotes(): void { /* removed — replaced by renderBoard() */ }

// ─── ISO-week helper ───────────────────────────────────────────────────────
function getNoteWeekKey(dateStr: Date | string | null | undefined): { key: string; label: string } {
  if (!dateStr) return { key: '0000-W00', label: t('week.unknown') };
  const d = dateStr instanceof Date ? dateStr : parseLocalDateValue(dateStr);
  if (!d || isNaN(d.getTime())) return { key: '0000-W00', label: t('week.unknown') };
  // Monday of the week
  const daysFromMon = (d.getDay() + 6) % 7;
  const monday = new Date(d); monday.setDate(d.getDate() - daysFromMon);
  // ISO week & year (based on Thursday)
  const thu = new Date(monday); thu.setDate(monday.getDate() + 3);
  const jan4 = new Date(thu.getFullYear(), 0, 4);
  const jan4Mon = new Date(jan4); jan4Mon.setDate(jan4.getDate() - (jan4.getDay() + 6) % 7);
  const weekNum = Math.round((monday.getTime() - jan4Mon.getTime()) / (7 * 86400000)) + 1;
  const isoYear = thu.getFullYear();
  const monthName = formatMonthShort(monday);
  const year = monday.getFullYear();
  return {
    key: `${isoYear}-W${String(weekNum).padStart(2,'0')}`,
    label: `W${weekNum} – ${monthName} ${year}`
  };
}

// ─── Week axis helpers ────────────────────────────────────────────────────────
function getWeekLaneColor(index: number, total: number): { bg: string; text: string } {
  // Gradient: newest = green (hue 140) → oldest = amber/red (hue 30)
  const isDark = document.body && document.body.getAttribute('data-theme') === 'dark';
  if (total <= 1) {
    return isDark
      ? { bg: 'hsl(140,40%,18%)', text: 'hsl(140,85%,75%)' }
      : { bg: 'hsl(140,55%,94%)', text: 'hsl(140,45%,28%)' };
  }
  const hue = Math.round(140 - (index / (total - 1)) * 110);
  if (isDark) {
    return { bg: `hsl(${hue},40%,18%)`, text: `hsl(${hue},85%,75%)` };
  }
  return { bg: `hsl(${hue},55%,94%)`, text: `hsl(${hue},45%,28%)` };
}

function getWeekLaneLabel(isoKey: string, currentWeekKey: string, lastWeekKey: string): string {
  if (isoKey === '__older__') return t('board.olderNotesLane');
  const [yearStr, wPart] = isoKey.split('-W');
  const weekNum = parseInt(wPart, 10);
  const year    = parseInt(yearStr, 10);
  // Compute Monday of the given ISO week
  const jan4    = new Date(year, 0, 4);
  const jan4Mon = new Date(jan4);
  jan4Mon.setDate(jan4.getDate() - (jan4.getDay() + 6) % 7);
  const monday  = new Date(jan4Mon);
  monday.setDate(jan4Mon.getDate() + (weekNum - 1) * 7);
  const monthName  = formatMonthShort(monday);
  const thisYear   = new Date().getFullYear();
  const yearSuffix = year !== thisYear ? ` ${year}` : '';
  let label = `W${weekNum} – ${monthName}${yearSuffix}`;
  if (isoKey === currentWeekKey)   label += ` · ${t('board.currentWeek')}`;
  else if (isoKey === lastWeekKey) label += ` · ${t('board.lastWeek')}`;
  return label;
}

const _DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function getNoteSubGroupKey(n: BoardNoteRecord): string {
  switch (weekSubGrouping) {
    case 'day': {
      if (!n.date) return '7'; // unknown → sort to end
      const d = new Date(n.date);
      if (isNaN(d.getTime())) return '7';
      return String((d.getDay() + 6) % 7); // Mon=0 … Sun=6, unknown=7
    }
    case 'group': return (n.group_tags         && n.group_tags[0])         || '(Untagged)';
    case 'major': return (n.major_topic_tags   && n.major_topic_tags[0])   || '(Untagged)';
    case 'topic': return (n.topic_tags         && n.topic_tags[0])         || '(Untagged)';
    default:      return '?';
  }
}

function getNoteSubGroupLabel(key: string): string {
  if (weekSubGrouping === 'day') {
    const idx = parseInt(key, 10);
    return isNaN(idx) ? t('week.unknown') : getDayName(idx);
  }
  return key;
}

// ─── Week-axis lane rendering ─────────────────────────────────────────────────
async function renderWeekAxisBoard(board: HTMLElement, items: BoardNoteRecord[]): Promise<void> {
  const today       = getStartOfDay();
  const cutoffDate  = addDays(today, -weekCutoffWeeks * 7);
  const { key: currentWeekKey } = getNoteWeekKey(today);
  const { key: lastWeekKey }    = getNoteWeekKey(addDays(today, -7));

  const weekMap    = new Map<string, BoardNoteRecord[]>(); // isoKey → notes[]
  const olderNotes: BoardNoteRecord[] = [];
  for (const n of items) {
    if (!n.date) { olderNotes.push(n); continue; }
    const d = parseLocalDateValue(n.date);
    if (!d || isNaN(d.getTime()) || d < cutoffDate) { olderNotes.push(n); continue; }
    const { key } = getNoteWeekKey(n.date);
    if (!weekMap.has(key)) weekMap.set(key, []);
    weekMap.get(key)!.push(n);
  }

  const weekKeys   = [...weekMap.keys()].sort((a, b) => b.localeCompare(a)); // newest first
  const total      = weekKeys.length;

  const weekLanesData = weekKeys.map((weekKey, index) => {
    const label = getWeekLaneLabel(weekKey, currentWeekKey, lastWeekKey);
    const color = getWeekLaneColor(index, total);
    return _buildWeekLaneData(weekKey, label, weekMap.get(weekKey) || [], color);
  });
  if (olderNotes.length > 0) {
    const olderColor = { bg: 'hsl(220, 14%, 96%)', text: 'hsl(215, 16%, 47%)' };
    weekLanesData.push(_buildWeekLaneData('__older__', t('board.olderNotesLane'), olderNotes, olderColor));
  }

  if (!weekLanesData.length) {
    _syncNotesBoardIfReact(board, { kind: 'empty', message: t('board.noNotesMatchFilter') });
    renderGroupNav();
    return;
  }

  // Preserve horizontal scroll positions across renders
  const savedScrollPositions = new Map<string, number>();
  board.querySelectorAll('.sl-cards[data-lane-val]').forEach(el => {
    const laneVal = el.getAttribute('data-lane-val');
    if (laneVal != null) savedScrollPositions.set(laneVal, el.scrollLeft);
  });

  _syncNotesBoardIfReact(board, { kind: 'lanes', lanes: weekLanesData, callbacks: _buildNotesBoardCallbacks() });

  savedScrollPositions.forEach((scrollLeft, laneVal) => {
    const el = board.querySelector(`.sl-cards[data-lane-val="${CSS.escape(laneVal)}"]`);
    if (el) el.scrollLeft = scrollLeft;
  });

  if (maximizedLanes.size > 0) {
    board.classList.add('has-maximized');
  } else {
    board.classList.remove('has-maximized');
  }
  setupBoardInteractions();
  // Week axis: no DnD — date is read-only via week lane
  initLaneHScroll();
  initCardPreviews();
  renderFilterBarChips();
  renderGroupNav();
}


// ─── Lane scroll helpers & infinite loading ────────────────────────────────────
let _laneLoadingTimers: Record<string, ReturnType<typeof setTimeout> | undefined> = {};
let _laneSentinelObserver: IntersectionObserver | null = null;

function triggerInfiniteLaneLoad(laneVal: string): void {
  if (!laneVal || _laneLoadingTimers[laneVal]) return;
  _laneLoadingTimers[laneVal] = setTimeout(() => {
    delete _laneLoadingTimers[laneVal];
    const currentLimit = laneLimits[laneVal] || 30;
    laneLimits[laneVal] = currentLimit + 30;
    renderBoard();
  }, 40);
}

function initLaneHScroll(): void {
  const board = getSwimlaneBoardElement();
  if (!board) return;

  if (_laneSentinelObserver) {
    _laneSentinelObserver.disconnect();
    _laneSentinelObserver = null;
  }

  // IntersectionObserver to auto-load when sentinel approaches view
  if (typeof IntersectionObserver !== 'undefined') {
    _laneSentinelObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const laneVal = entry.target.getAttribute('data-lane-load-sentinel');
          if (laneVal) triggerInfiniteLaneLoad(laneVal);
        }
      }
    }, {
      rootMargin: '0px 350px 0px 0px',
      threshold: 0.01
    });

    board.querySelectorAll('.sl-lane-loading-sentinel').forEach(el => {
      _laneSentinelObserver!.observe(el);
    });
  }

  // Horizontal scroll listener on each lane's card container as a seamless endless scroll stream
  board.querySelectorAll('.sl-cards[data-lane-val]').forEach(container => {
    container.addEventListener('scroll', () => {
      if (container.scrollLeft + container.clientWidth >= container.scrollWidth - 350) {
        const laneVal = container.getAttribute('data-lane-val');
        const sentinel = container.querySelector('.sl-lane-loading-sentinel');
        if (laneVal && sentinel) {
          triggerInfiniteLaneLoad(laneVal);
        }
      }
    }, { passive: true });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
function toggleSearchOption(opt: string): void {
  if (opt === 'content') searchInContent = !searchInContent;
  else if (opt === 'case') searchCaseSensitive = !searchCaseSensitive;
  else if (opt === 'regex') searchRegex = !searchRegex;
  renderBoard();
}

function setFilter(type: string, value: string): Promise<void> | void {
  mapMilestonesLimit = firstMilestones();
  if (type === 'group') {
    if ((activeFilter?.type === 'group' && activeFilter?.value === value) || (activeGroup === value && !activeFilter)) {
      activeFilter = null;
      activeGroup = 'All';
    } else {
      activeFilter = { type: 'group', value };
      activeGroup = value;
    }
  } else {
    activeGroup = 'All';
    activeFilter = (activeFilter?.type === type && activeFilter?.value === value) ? null : { type, value };
  }
  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
  renderFilterBarChips();
  return renderBoard();
}

function toggleGroupsMode(): void { /* removed — no left sidebar in swimlane design */ }

// ═══ Filter Bar ═══
function compareLaneOrderValues(a: string, b: string, latestByValue: Map<string, string> = new Map()): number {
  if (a === '(Untagged)') return 1;
  if (b === '(Untagged)') return -1;
  if (laneSortMode === 'recent') {
    const da = latestByValue.get(a) || '';
    const db = latestByValue.get(b) || '';
    if (da === db) return a.localeCompare(b);
    return db.localeCompare(da);
  }
  return a.localeCompare(b);
}

function getOrderedTagsFromNotes(
  notes: BoardNoteRecord[],
  getTags: (note: BoardNoteRecord) => readonly string[] | undefined
): string[] {
  const latestByValue = new Map<string, string>();
  const values = new Set<string>();
  for (const note of notes || []) {
    const date = formatLocalDateValue(note?.date || '');
    for (const rawValue of (getTags(note) || [])) {
      const value = String(rawValue || '').trim();
      if (!value) continue;
      values.add(value);
      const prev = latestByValue.get(value);
      if (!prev || date > prev) latestByValue.set(value, date);
    }
  }
  return [...values].sort((a, b) => compareLaneOrderValues(a, b, latestByValue));
}

function getLanePrimaryValue(note: BoardNoteRecord | null | undefined, axis = laneAxis): string {
  const values = axis === 'group' ? (note?.group_tags || []) : (note?.major_topic_tags || []);
  return values[0] || '(Untagged)';
}

function getOrderedLaneValues(notes: BoardNoteRecord[], axis = laneAxis): string[] {
  return getOrderedTagsFromNotes(notes, note => [getLanePrimaryValue(note, axis)]);
}

function setLaneHover(laneVal: string | null): void {
  const board = getSwimlaneBoardElement();
  if (!board) return;
  board.querySelectorAll('.sl-lane.lane-hovered').forEach(el => el.classList.remove('lane-hovered'));
  if (!laneVal) return;
  board.querySelectorAll('.sl-lane').forEach(el => {
    if ((el as HTMLElement).dataset.lane === laneVal) el.classList.add('lane-hovered');
  });
}

function clearLaneHover(): void {
  setLaneHover(null);
}

function renderFilterChips(): void {
  renderBoard();
}

function renderSidebarGroups(): void { /* removed — groups are now swimlane headers */ }

function clearFilter(): void {
  mapMilestonesLimit = firstMilestones();
  activeGroup = 'All';
  activeFilter = null;
  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
  renderFilterBarChips();
  renderBoard();
}

// ═══ Swimlane board ═══

async function getAllNotes(): Promise<BoardNoteRecord[]> {
  const byPath = new Map<string, BoardNoteRecord>();
  for (const note of manifest) {
    if (!note?.path) continue;
    const current = byPath.get(note.path);
    if (!current) {
      byPath.set(note.path, { ...note });
      continue;
    }
    const preferred = ((note.group_tags || []).length + (note.major_topic_tags || []).length + (note.topic_tags || []).length + (note.extra_tags || []).length) >=
      ((current.group_tags || []).length + (current.major_topic_tags || []).length + (current.topic_tags || []).length + (current.extra_tags || []).length)
      ? note
      : current;
    byPath.set(note.path, {
      ...current,
      ...note,
      id: preferred.id || current.id || note.id || '',
      title: preferred.title || current.title || note.title || '',
      path: preferred.path || current.path || note.path,
      group_tags: [...new Set([...(current.group_tags || []), ...(note.group_tags || [])])],
      major_topic_tags: [...new Set([...(current.major_topic_tags || []), ...(note.major_topic_tags || [])])],
      topic_tags: [...new Set([...(current.topic_tags || []), ...(note.topic_tags || [])])],
      extra_tags: [...new Set([...(current.extra_tags || []), ...(note.extra_tags || [])])],
      date: preferred.date || current.date || note.date || '',
      modified: preferred.modified || current.modified || note.modified || '',
    });
  }
  return [...byPath.values()];
}

/**
 * The notes for the filter and the search. Reading texts can take a while, so `onTitleMatches` gets
 * what is found in titles and tags first, and nothing more is read once `isStopped`.
 */
async function getFilteredNotes(
  { isStopped, onTitleMatches }: { isStopped?: () => boolean; onTitleMatches?: (items: BoardNoteRecord[]) => void } = {}
): Promise<BoardNoteRecord[]> {
  let items = await getAllNotes();
  if (activeGroup && activeGroup !== 'All') {
    if (activeGroup === '(Untagged)') {
      items = items.filter(n => !n.group_tags || !n.group_tags.length || n.group_tags.includes('(Untagged)'));
    } else {
      items = items.filter(n => n.group_tags?.includes(activeGroup));
    }
  }
  if (activeFilter) {
    const { type, value } = activeFilter;
    items = items.filter(n => {
      if (type === 'workstream') {
        const wsName = getNoteWorkstreamName(n);
        const wsList = (typeof getNoteWorkstreams === 'function' ? getNoteWorkstreams(n) : []);
        return wsName === value ||
               wsList.includes(value) ||
               (n.workstream && n.workstream === value);
      }
      if (type === 'group') {
        return value === '(Untagged)'
          ? (!n.group_tags || !n.group_tags.length || n.group_tags.includes('(Untagged)'))
          : n.group_tags?.includes(value);
      }
      if (type === 'major') {
        return value === '(Untagged)'
          ? (!n.major_topic_tags || !n.major_topic_tags.length || n.major_topic_tags.includes('(Untagged)'))
          : n.major_topic_tags?.includes(value);
      }
      return value === '(Untagged)'
        ? (!n.topic_tags || !n.topic_tags.length || n.topic_tags.includes('(Untagged)'))
        : n.topic_tags?.includes(value);
    });
  }
  if (searchQuery) {
    const q = String(searchQuery || '').trim();
    const qLower = q.toLowerCase();
    let re: RegExp | null = null;
    if (searchRegex) {
      try { re = new RegExp(q, searchCaseSensitive ? '' : 'i'); } catch(e) { re = null; }
    }
    const metaMatches = items.filter(n => {
      const title = n.title || '';
      const tags = [...(n.group_tags||[]), ...(n.major_topic_tags||[]), ...(n.topic_tags||[]), ...(n.extra_tags||[])];
      if (re) return re.test(title) || tags.some(tag => re!.test(tag));
      if (searchCaseSensitive) return title.includes(q) || tags.some(tag => tag.includes(q));
      return title.toLowerCase().includes(qLower) || tags.some(tag => tag.toLowerCase().includes(qLower));
    });
    if (searchInContent) {
      const found = new Set(metaMatches);
      const toCheck = items.filter(n => !found.has(n));
      onTitleMatches?.(metaMatches);
      const matches = (text: string): boolean => {
        if (re) return re.test(text);
        return searchCaseSensitive ? text.includes(q) : text.toLowerCase().includes(qLower);
      };
      const inText = new Set<BoardNoteRecord>();
      const unread = new Map<string, BoardNoteRecord>();
      for (const n of toCheck) {
        const cached = lruGet(htmlLRUCache, n.path, { hitScope: 'caches', hitKey: 'htmlHits', missKey: 'htmlMisses' }) || noteContentCache[n.path];
        if (!cached || cached.modified !== n.modified) unread.set(n.path, n);
        else if (matches(cached.text)) inText.add(n);
      }
      await StorageAPI.readManyNotes([...unread.keys()], (path, html) => {
        const n = unread.get(path)!;
        const payload = { modified: n.modified || '', text: readNoteText(html) };
        noteContentCache[path] = payload;
        lruSet(htmlLRUCache, path, payload, HTML_LRU_LIMIT);
        if (matches(payload.text)) inText.add(n);
      }, { isStopped });
      items = [...metaMatches, ...toCheck.filter((n) => inText.has(n))];
    } else {
      items = metaMatches;
    }
  }
  return items;
}

function getNoteWorkstreams(n: BoardNoteRecord | null | undefined): string[] {
  if (!n) return [];
  const results = new Set<string>();
  if (Array.isArray(n.workstreams)) {
    n.workstreams.forEach(w => {
      const trimmed = String(w || '').trim();
      if (trimmed) results.add(trimmed);
    });
  }
  if (typeof n.workstream === 'string' && n.workstream.trim()) {
    n.workstream.split(',').forEach(w => {
      const trimmed = w.trim();
      if (trimmed) results.add(trimmed);
    });
  }
  return [...results];
}
boardWin().getNoteWorkstreams = getNoteWorkstreams;
if (typeof globalThis !== 'undefined') boardGlobal().getNoteWorkstreams = getNoteWorkstreams;

function getNoteWorkstreamName(n: BoardNoteRecord | null | undefined): string {
  if (!n) return '';
  if (n.workstream && typeof n.workstream === 'string' && n.workstream.trim()) {
    return n.workstream.trim();
  }
  if (Array.isArray(n.workstreams) && n.workstreams.length && String(n.workstreams[0] || '').trim()) {
    return String(n.workstreams[0]).trim();
  }
  if (typeof detectWorkstreamsForNote === 'function') {
    try {
      const wsList = detectWorkstreamsForNote(n);
      if (Array.isArray(wsList) && wsList.length && wsList[0]) return String(wsList[0]).trim();
    } catch (e) {}
  }
  const catalog = (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics))
    ? _topicMemoriesIndexCache.topics
    : [];
  const activeWsNames = catalog.filter(item => item && item.status !== 'archived').map(item => item.topicName || item.key).filter((name): name is string => Boolean(name));
  const allTags = [...(n.group_tags || []), ...(n.major_topic_tags || []), ...(n.topic_tags || [])];
  for (const tag of allTags) {
    const cleanTag = String(tag || '').trim().toLowerCase();
    const match = activeWsNames.find(ws => ws.toLowerCase() === cleanTag);
    if (match) return match;
  }
  return '';
}
boardWin().getNoteWorkstreamName = getNoteWorkstreamName;
if (typeof globalThis !== 'undefined') boardGlobal().getNoteWorkstreamName = getNoteWorkstreamName;

function getKnownWorkstreamsList(notes: BoardNoteRecord[] = []): string[] {
  const canonicalMap = new Map<string, { displayName: string; score: number; pinned: boolean }>(); // normalizedKey -> { displayName, score, pinned }
  const archivedSet = new Set<string>();
  const ignoredSet = new Set<string>(['other', 'autre', '(untagged)', '*', 'uncategorized', 'non classé', 'non catégorisé']);

  const normalizeKey = (name: string): string => {
    if (typeof normalizeWorkstreamKey === 'function') {
      return normalizeWorkstreamKey(name);
    }
    if (typeof globalThis !== 'undefined' && typeof boardGlobal().normalizeWorkstreamKey === 'function') {
      return boardGlobal().normalizeWorkstreamKey(name);
    }
    if (!name || typeof name !== 'string') return '';
    const clean = name.trim();
    if (!clean) return '';
    if (typeof sanitizeTopicMemoryKey === 'function') {
      const s = sanitizeTopicMemoryKey(clean);
      if (s) return s;
    }
    return clean.toLowerCase().replace(/[\s\-_]+/g, '_');
  };

  const getScore = (name: string, sourcePriority = 1): number => {
    let score = sourcePriority * 100;
    if (!name) return score;
    // Prefer human-readable formatted names with spaces over underscores/dashes
    if (name.includes(' ') && !name.includes('_')) score += 25;
    // Prefer Title Case / Capitalized letters over all-lowercase
    if (/[A-Z]/.test(name)) score += 15;
    if (/[a-z]/.test(name) && /[A-Z]/.test(name)) score += 10;
    if (name.includes('_') || name.includes('-')) score -= 20;
    if (name === name.toLowerCase()) score -= 10;
    return score;
  };

  const isValidWs = (name: string): boolean => {
    if (!name || typeof name !== 'string') return false;
    const clean = name.trim();
    const norm = normalizeKey(clean);
    return clean.length > 0 && !ignoredSet.has(clean.toLowerCase()) && !ignoredSet.has(norm) && !archivedSet.has(clean.toLowerCase()) && !archivedSet.has(norm);
  };

  const addCandidate = (rawName: string, priority = 1, pinned = false): void => {
    if (!rawName || typeof rawName !== 'string') return;
    const clean = rawName.trim();
    if (!clean) return;
    const norm = normalizeKey(clean);
    if (!norm || ignoredSet.has(clean.toLowerCase()) || ignoredSet.has(norm) || archivedSet.has(clean.toLowerCase()) || archivedSet.has(norm)) {
      return;
    }

    const score = getScore(clean, priority);
    const existing = canonicalMap.get(norm);
    if (!existing || score > existing.score) {
      canonicalMap.set(norm, {
        displayName: clean,
        score,
        pinned: pinned || (existing ? existing.pinned : false)
      });
    } else if (pinned && existing) {
      existing.pinned = true;
    }
  };

  // 1. In-memory topic memories cache or fallback to localStorage (Authoritative source: Workstreams tab)
  let hasAuthoritativeIndex = false;
  const ingestTopicList = (topicArray: BoardTopicMemoryEntry[], priority = 4): void => {
    if (!Array.isArray(topicArray)) return;
    for (const item of topicArray) {
      if (!item) continue;
      const rawKey = (item.key || '').trim();
      const rawName = (item.topicName || rawKey).trim();
      const normKey = normalizeKey(rawKey || rawName);
      if (item.status === 'archived') {
        if (normKey) archivedSet.add(normKey);
        if (rawName) archivedSet.add(rawName.toLowerCase());
        if (rawKey) archivedSet.add(rawKey.toLowerCase());
        if (normKey) canonicalMap.delete(normKey);
      } else if (rawName && isValidWs(rawName)) {
        addCandidate(rawName, priority, !!item.pinned);
      }
    }
  };

  if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
    hasAuthoritativeIndex = true;
    ingestTopicList(_topicMemoriesIndexCache.topics, 4);
  } else if (typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem('secretary_topic_memories_index_v1') || localStorage.getItem('secretary_topic_memories_index');
      if (cached) {
        const parsed = JSON.parse(cached) as { topics?: BoardTopicMemoryEntry[] } | null;
        if (parsed && Array.isArray(parsed.topics)) {
          hasAuthoritativeIndex = true;
          if (typeof _topicMemoriesIndexCache !== 'undefined' && !_topicMemoriesIndexCache) {
            _topicMemoriesIndexCache = parsed;
          }
          ingestTopicList(parsed.topics, 4);
        }
      }
    } catch (_) {}
  }

  // 2. Preloaded file cache in WorkstreamMemoryEngine
  if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map && _topicMemoryFileCache.size > 0) {
    hasAuthoritativeIndex = true;
    for (const [k, mem] of _topicMemoryFileCache.entries()) {
      if (mem) {
        const rawKey = (mem.key || k || '').trim();
        const rawName = (mem.topicName || rawKey).trim();
        const normKey = normalizeKey(rawKey || rawName);
        if (mem.status === 'archived') {
          if (normKey) archivedSet.add(normKey);
          if (rawName) archivedSet.add(rawName.toLowerCase());
          if (rawKey) archivedSet.add(rawKey.toLowerCase());
          if (normKey) canonicalMap.delete(normKey);
        } else if (rawName && isValidWs(rawName)) {
          addCandidate(rawName, 3, !!mem.pinned);
        }
      }
    }
  }

  // 3. Fallback candidate notes and tasks ONLY if no authoritative topic memories index exists at all
  if (!hasAuthoritativeIndex && canonicalMap.size === 0) {
    const candidateNotes = (Array.isArray(notes) && notes.length > 0)
      ? notes
      : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : []);

    for (const n of candidateNotes) {
      if (!n) continue;
      const wsList = typeof getNoteWorkstreams === 'function'
        ? getNoteWorkstreams(n)
        : (Array.isArray(n.workstreams) ? n.workstreams : (typeof n.workstream === 'string' ? n.workstream.split(',') : []));
      wsList.forEach(w => {
        const trimmed = String(w || '').trim();
        if (isValidWs(trimmed)) addCandidate(trimmed, 2);
      });
    }

    const candidateTodos: BoardTodoRecord[] = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
      ? todosManifest
      : ((typeof window !== 'undefined' && Array.isArray(boardWin().todosManifest)) ? (boardWin().todosManifest as BoardTodoRecord[]) : []);

    for (const todo of candidateTodos) {
      if (!todo) continue;
      if (typeof todo.workstream === 'string' && todo.workstream.trim()) {
        const trimmed = todo.workstream.trim();
        if (isValidWs(trimmed)) addCandidate(trimmed, 2);
      }
      if (Array.isArray(todo.major_topic_tags)) {
        todo.major_topic_tags.forEach(tag => {
          const trimmed = String(tag || '').trim();
          if (isValidWs(trimmed)) addCandidate(trimmed, 2);
        });
      }
    }
  }

  // Ensure all archived or ignored entries are pruned
  for (const [normKey, entry] of canonicalMap.entries()) {
    if (!isValidWs(entry.displayName) || archivedSet.has(normKey) || ignoredSet.has(normKey)) {
      canonicalMap.delete(normKey);
    }
  }

  const customOrder: string[] = (typeof workstreamCustomOrder !== 'undefined' && Array.isArray(workstreamCustomOrder))
    ? workstreamCustomOrder
    : (() => {
        try {
          if (typeof localStorage !== 'undefined') {
            const co = localStorage.getItem('secretary_workstream_custom_order');
            if (co) return JSON.parse(co) as string[];
          }
        } catch (_) {}
        return [];
      })();

  const favs: Set<string> = (typeof favoriteRegistryProjects !== 'undefined' && favoriteRegistryProjects instanceof Set)
    ? favoriteRegistryProjects
    : (() => {
        try {
          if (typeof localStorage !== 'undefined') {
            const f = localStorage.getItem('secretary_favorite_registry_projects');
            if (f) return new Set(JSON.parse(f) as string[]);
          }
        } catch (_) {}
        return new Set<string>();
      })();

  const resultList = Array.from(canonicalMap.values()).map(v => v.displayName).filter(Boolean);

  return resultList.sort((a, b) => {
    const normA = normalizeKey(a);
    const normB = normalizeKey(b);

    const idxA = customOrder.findIndex(c => normalizeKey(c) === normA || c === a);
    const idxB = customOrder.findIndex(c => normalizeKey(c) === normB || c === b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;

    const entryA = canonicalMap.get(normA);
    const entryB = canonicalMap.get(normB);
    const isPinnedA = favs.has(a) || !!entryA?.pinned;
    const isPinnedB = favs.has(b) || !!entryB?.pinned;
    if (isPinnedA && !isPinnedB) return -1;
    if (!isPinnedA && isPinnedB) return 1;

    return a.localeCompare(b);
  });
}
boardWin().getKnownWorkstreamsList = getKnownWorkstreamsList;

function _isReactNotesBoardActive(board: HTMLElement | null): boolean {
  return Boolean(
    board &&
    board.id === 'notes-board-slot'
  );
}

function _syncNotesBoardIfReact(board: HTMLElement | null, state: NotesBoardViewState): boolean {
  if (_isReactNotesBoardActive(board)) {
    syncNotesBoardWithFlush(state);
    return true;
  }
  return false;
}

function _buildNotesBoardCallbacks(): NotesBoardLanesCallbacks {
  return {
    onToggleLane: (laneKey) => toggleLane(laneKey),
    onFilterLane: (axisType, laneKey) => setFilter(axisType, laneKey),
    onNewNoteInLane: () => newNoteInLane(),
    onOpenLaneFocus: (laneKey) => openLaneFocus(laneKey),
    onOpenLabelManager: (axis, laneKey) => openLabelManager(axis, laneKey),
    onToggleMaximize: (laneKey) => toggleMaximizedLane(laneKey),
    onRestoreHeight: (laneKey) => restoreDefaultLaneHeight(laneKey),
    onSetSubcol: (laneKey, subVal) => setLaneSubcol(laneKey, subVal),
    onLoadMore: (laneKey) => loadMoreNotesInLane(laneKey),
    onLabelContextMenu: (e, axis, laneKey) => onLabelNavContextMenu(e, axis, laneKey),
    onCardClick: (e, card) => {
      if (card.isPlannedNote) {
        e.stopPropagation();
        if (typeof openNoteForEvent === 'function') {
          openNoteForEvent((typeof plannerEvents !== 'undefined' ? plannerEvents.find(ev => ev.id === card.plannedEventId) : null) || card.plannedEvent);
        }
      } else {
        onNoteCardClick(e, card.path);
      }
    },
    onCardAuxClick: (e, card) => onNoteCardAuxClick(e, card.path),
    onCardDoubleClick: (e, card) => {
      if (card.isPlannedNote) {
        e.stopPropagation();
        if (typeof openNoteForEvent === 'function') {
          openNoteForEvent((typeof plannerEvents !== 'undefined' ? plannerEvents.find(ev => ev.id === card.plannedEventId) : null) || card.plannedEvent);
        }
      } else {
        openNoteOverlay(card.path);
      }
    },
    onCardContextMenu: (e, card) => onNoteCardContextMenu(e, card.path),
    onCardPlannerClick: (_e, card) => {
      if (card.isPlannedNote) {
        if (typeof openNoteForEvent === 'function') {
          openNoteForEvent((typeof plannerEvents !== 'undefined' ? plannerEvents.find(ev => ev.id === card.plannedEventId) : null) || card.plannedEvent);
        }
      } else {
        openNoteOverlay(card.path, null, null, false, null, { collapseMetadata: true, fromBloc: true });
      }
    },
    onDropNoteToLane: (path, fromVal, toVal, addOnly) => retagNoteForLane(path, fromVal, toVal, addOnly),
  };
}

function _buildWeekLaneData(
  laneKey: string,
  laneLabel: string,
  laneNotes: BoardNoteRecord[],
  color: { bg: string; text: string }
): NotesBoardLaneData {
  const isCollapsed = collapsedLanes.has(laneKey);
  const isMax = maximizedLanes.has(laneKey);
  const subGroupMap = new Map<string, BoardNoteRecord[]>();
  const subGroupOrder: string[] = [];
  const sorted = laneNotes.slice().sort((a, b) => (b.date || '') > (a.date || '') ? 1 : -1);
  const currentLimit = laneLimits[laneKey] || 30;
  const sliced = sorted.slice(0, currentLimit);
  for (const n of sliced) {
    const subKey = getNoteSubGroupKey(n);
    if (!subGroupMap.has(subKey)) { subGroupMap.set(subKey, []); subGroupOrder.push(subKey); }
    subGroupMap.get(subKey)!.push(n);
  }
  if (weekSubGrouping === 'day') {
    subGroupOrder.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  } else {
    subGroupOrder.sort((a, b) => {
      if (a === '(Untagged)') return 1;
      if (b === '(Untagged)') return -1;
      return a.localeCompare(b);
    });
  }
  const groups = subGroupOrder.map(subKey => ({
    key: subKey,
    label: getNoteSubGroupLabel(subKey),
    cards: (subGroupMap.get(subKey) || []).map(n => _serializeNoteCardData(n, laneKey, { showDragHandle: false, showContextTags: true })),
  }));
  return {
    laneKey,
    laneLabel,
    laneAxis: 'week',
    colorText: color.text,
    laneSurface: hslWithAlpha(color.text, 0.08),
    laneSurfaceHover: hslWithAlpha(color.text, 0.13),
    totalCount: laneNotes.length,
    isCollapsed,
    isMax,
    isSelectedLane: false,
    canEditLane: false,
    showAddBtn: false,
    canFilterLane: false,
    subtabs: [],
    groups,
    remainingCount: Math.max(0, sorted.length - currentLimit),
  };
}

interface SerializeNoteCardOptions {
  showDragHandle?: boolean;
  showContextTags?: boolean;
  hideTags?: boolean;
  hideTimeBadge?: boolean;
  showCardDate?: boolean;
  tintColor?: string | null;
}

function _serializeNoteCardData(
  n: BoardNoteRecord,
  laneVal: string | null | undefined,
  opts: SerializeNoteCardOptions = {}
): NotesBoardCardData {
  const isPlannedNote = !!n.isPlannedNote;
  const isSelected = !isPlannedNote && currentNote?.path === n.path;
  const showDragHandle = opts.showDragHandle !== false && !isPlannedNote;
  const showContextTags = opts.showContextTags === true;
  const hideTags = opts.hideTags === true;
  const wsName = !hideTags ? getNoteWorkstreamName(n) : '';
  const tags: NotesBoardCardTag[] = [];
  if (!hideTags && !wsName) {
    if (showContextTags) {
      (n.group_tags || []).forEach(tg => tags.push({ label: tg, kind: 'group' }));
      (n.major_topic_tags || []).forEach(tg => tags.push({ label: tg, kind: 'major' }));
    }
    (n.topic_tags || []).forEach(tg => {
      const tc = colorForGroup(tg);
      tags.push({ label: tg, kind: 'topic', bg: tc.bg, text: tc.text });
    });
  }
  const badges: Array<{ kind: 'high' | 'med' | 'wip' | 'low'; badgeText: string }> = [];
  const extra = n.extra_tags || [];
  if (extra.includes('TODO HIGH')) badges.push({ kind: 'high', badgeText: 'Q1' });
  if (extra.includes('TODO MED')) badges.push({ kind: 'med', badgeText: 'Q2' });
  if (extra.includes('TODO WIP')) badges.push({ kind: 'wip', badgeText: 'WIP' });
  if (extra.includes('TODO LOW')) badges.push({ kind: 'low', badgeText: 'Q3' });

  let blockTypeName = 'Block';
  if (n.event && n.event.type) {
    const rawType = String(n.event.type).toLowerCase();
    if (rawType === 'sync') blockTypeName = 'Sync';
    else if (rawType === 'call') blockTypeName = 'Call';
    else if (rawType === 'prep') blockTypeName = 'Prep';
    else if (rawType === 'todo') blockTypeName = 'Todo';
    else if (rawType === 'meeting') blockTypeName = 'Meeting';
    else blockTypeName = rawType.charAt(0).toUpperCase() + rawType.slice(1);
  } else if (n.title && n.title.toLowerCase().includes('sync')) blockTypeName = 'Sync';
  else if (n.title && n.title.toLowerCase().includes('call')) blockTypeName = 'Call';
  else if (n.title && n.title.toLowerCase().includes('prep')) blockTypeName = 'Prep';

  const typeOhneNotizText = t('board.typeOhneNotiz', { type: blockTypeName }) || `${blockTypeName} ohne Notiz`;
  const previewData = notePreviewCache[n.path];
  const cachedPreview = previewData && typeof previewData === 'object' ? (previewData.text || '') : (previewData != null ? previewData : (n.preview || ''));
  const highlights = previewData && typeof previewData === 'object' && Array.isArray(previewData.highlights) ? previewData.highlights : [];
  const hasHighlights = highlights.length > 0;
  const summaryVal = n.summary || cachedPreview || '';
  const plainTextSummary = typeof htmlToPlainText === 'function' ? htmlToPlainText(summaryVal) : summaryVal;
  const cardTitle = isPlannedNote
    ? (t('board.uncreatedNoteTooltip') || 'Planned note from bloc. Double-click to create.')
    : (plainTextSummary ? t('board.openNoteWithSummary', { summary: plainTextSummary }) : t('board.openNoteAction'));

  const linkedBlocks = (!isPlannedNote && typeof getPlannerEventsForNote === 'function' && n.id)
    ? getPlannerEventsForNote(n.id)
    : (n.event ? [n.event] : []);
  const plannerChips = (!opts.hideTimeBadge && linkedBlocks.length > 0)
    ? linkedBlocks.map(ev => ({
        type: ev.type || '',
        title: `${ev.date || ''} ${ev.startTime || ''}–${ev.endTime || ''}`.trim(),
        label: `${ev.startTime || ev.date || ''}${ev.type === 'prep' ? ' (prep)' : ''}${ev.recurrenceId ? ' (series)' : ''}`,
      }))
    : [];

  return {
    path: n.path || '',
    laneVal: laneVal != null ? String(laneVal) : null,
    title: n.title || (n.path ? (n.path.split('/').pop() || '') : ''),
    date: n.date || '',
    showCardDate: Boolean(opts.showCardDate && n.date),
    isPlannedNote,
    plannedEventId: n.event?.id,
    plannedEvent: n.event,
    isSelected,
    showDragHandle,
    workstreamName: wsName,
    tags,
    badges,
    cardTitle,
    tintColor: opts.tintColor || null,
    typeOhneNotizText,
    summaryHtml: (!isPlannedNote && n.summary) ? sanitizeUntrustedHtml(n.summary) : '',
    highlightsHtml: (!isPlannedNote && !n.summary && hasHighlights) ? buildNoteHighlightSectionHTML(highlights, { compact: true, showAll: false }) : '',
    cachedPreviewHtml: (!isPlannedNote && !n.summary) ? escH(cachedPreview || '') : '',
    plannerChips,
  };
}

// ═══ Notes Board ═══
function _boardIconSvg(name: string, size: number): string {
  const s = size;
  switch (name) {
    case 'workstream':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="M18 9a9 9 0 0 0-9 9"/></svg>`;
    case 'calendar':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
    case 'bookOpen':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`;
    default:
      return '';
  }
}

function renderNoteCard(n: BoardNoteRecord, laneVal: string | null | undefined, opts: SerializeNoteCardOptions = {}): string {
  const isPlannedNote   = !!n.isPlannedNote;
  const isSelected     = !isPlannedNote && currentNote?.path === n.path;
  const showDragHandle  = opts.showDragHandle  !== false && !isPlannedNote; // default true
  const showContextTags = opts.showContextTags === true;  // default false
  const hideTags        = opts.hideTags === true;

  const wsName = getNoteWorkstreamName(n);
  let topHeaderTagsHTML = '';

  const workstreamIcon = _boardIconSvg('workstream', 12);
  const calendarIcon   = _boardIconSvg('calendar', 11);

  if (!hideTags) {
    if (wsName) {
      // If note is part of a workstream: do not show standard tags, show workstream pill
      topHeaderTagsHTML = `<div class="sl-card-workstream-pill" title="${escA(t('topbar.workstreamsTooltip') || 'Workstream')}">${workstreamIcon} <span class="ws-name">${escH(wsName)}</span></div>`;
    } else {
      // Tag chips — display only, no click interaction
      const groupTags = (n.group_tags || []).map(tag =>
        `<span class="tag group-tag">${escH(tag)}</span>`
      ).join('');
      const majorTags = (n.major_topic_tags || []).map(tag =>
        `<span class="tag major-tag">${escH(tag)}</span>`
      ).join('');
      const topicTags = (n.topic_tags || []).map(tag => {
        const tc = colorForGroup(tag);
        return `<span class="tag" style="background:${tc.bg};color:${tc.text}">${escH(tag)}</span>`;
      }).join('');

      const tagsHTML = showContextTags
        ? [groupTags, majorTags, topicTags].filter(Boolean).join('')
        : topicTags;

      if (tagsHTML) {
        topHeaderTagsHTML = `<div class="sl-card-tag-row sl-card-tags-top">${tagsHTML}</div>`;
      }
    }
  }

  const badges: string[] = [];
  const extra  = n.extra_tags || [];
  if (extra.includes('TODO HIGH')) badges.push('<span class="sl-badge sl-badge-high">Q1</span>');
  if (extra.includes('TODO MED'))  badges.push('<span class="sl-badge sl-badge-med">Q2</span>');
  if (extra.includes('TODO WIP'))  badges.push('<span class="sl-badge sl-badge-wip">WIP</span>');
  if (extra.includes('TODO LOW'))  badges.push('<span class="sl-badge sl-badge-low">Q3</span>');

  let blockTypeName = 'Block';
  if (n.event && n.event.type) {
    const rawType = String(n.event.type).toLowerCase();
    if (rawType === 'sync') blockTypeName = 'Sync';
    else if (rawType === 'call') blockTypeName = 'Call';
    else if (rawType === 'prep') blockTypeName = 'Prep';
    else if (rawType === 'todo') blockTypeName = 'Todo';
    else if (rawType === 'meeting') blockTypeName = 'Meeting';
    else blockTypeName = rawType.charAt(0).toUpperCase() + rawType.slice(1);
  } else if (n.title && n.title.toLowerCase().includes('sync')) {
    blockTypeName = 'Sync';
  } else if (n.title && n.title.toLowerCase().includes('call')) {
    blockTypeName = 'Call';
  } else if (n.title && n.title.toLowerCase().includes('prep')) {
    blockTypeName = 'Prep';
  }
  const typeOhneNotizText = t('board.typeOhneNotiz', { type: blockTypeName }) || `${blockTypeName} ohne Notiz`;

  const laneAttr      = laneVal != null ? ` data-lane-val="${escA(laneVal)}"` : '';
  const previewData   = notePreviewCache[n.path];
  const cachedPreview = previewData && typeof previewData === 'object' ? (previewData.text || '') : (previewData != null ? previewData : (n.preview || ''));
  const highlights    = previewData && typeof previewData === 'object' && Array.isArray(previewData.highlights) ? previewData.highlights : [];
  const hasHighlights  = highlights.length > 0;

  const summaryVal = n.summary || cachedPreview || '';
  const plainTextSummary = typeof htmlToPlainText === 'function' ? htmlToPlainText(summaryVal) : summaryVal;
  const cardTitle = isPlannedNote
    ? (t('board.uncreatedNoteTooltip') || 'Planned note from bloc. Double-click to create.')
    : (plainTextSummary
      ? t('board.openNoteWithSummary', { summary: plainTextSummary })
      : t('board.openNoteAction'));

  const dragHandleHTML = showDragHandle
    ? `<span class="sl-card-drag-handle" draggable="true"${onAction('dblclick', STOP)} title="${escA(t('board.dragToMoveTooltip'))}">⠿</span>`
    : `<span class="sl-card-drag-handle" style="opacity:0;pointer-events:none;cursor:default">⠿</span>`;

  // Get scheduled planner blocks
  const linkedBlocks = (!isPlannedNote && typeof getPlannerEventsForNote === 'function' && n.id)
    ? getPlannerEventsForNote(n.id)
    : (n.event ? [n.event] : []);

  let blocksHTML = '';
  if (!opts.hideTimeBadge && linkedBlocks.length > 0) {
    blocksHTML = `
      <div class="sl-card-planner-blocks"${isPlannedNote ? onAction('click', STOP, ['openNoteForPlannedEvent', n.event]) : onAction('click', STOP, ['openNoteOverlay', n.path, null, null, false, null, { collapseMetadata: true, fromBloc: true }])}>
        ${linkedBlocks.map(ev => `
          <span class="sl-card-planner-chip sl-card-planner-chip-${ev.type}" title="${escA(ev.date)} ${ev.startTime || ''}–${ev.endTime || ''}">
            ${calendarIcon} <span>${ev.startTime || ev.date}${ev.type === 'prep' ? ' (prep)' : ''}${ev.recurrenceId ? ' (series)' : ''}</span>
          </span>
        `).join('')}
      </div>
    `;
  }

  // Soft Date under title: ONLY render if explicitly requested via opts.showCardDate
  const dateSubtleHTML = (opts.showCardDate && n.date)
    ? `<div class="sl-card-date" style="color: var(--text-muted); font-size: var(--font-size-caption); font-weight: 500; margin-top: 2px;">${escH(n.date)}</div>`
    : '';

  const openActions = isPlannedNote
    ? onAction('click', STOP, ['openNoteForPlannedEvent', n.event]) + onAction('dblclick', STOP, ['openNoteForPlannedEvent', n.event])
    : onAction('click', ['onNoteCardClick', EVENT, n.path])
      + onAction('auxclick', ['onNoteCardAuxClick', EVENT, n.path])
      + onAction('dblclick', ['openNoteOverlay', n.path]);

  const cardClasses = `sl-card note-card${isSelected ? ' selected' : ''}${isPlannedNote ? ' planned-note-card' : ''}`;

  let tintStyle = '';
  if (opts.tintColor) {
    tintStyle = ` style="background: color-mix(in srgb, ${opts.tintColor} 6%, var(--card-bg)); border-color: color-mix(in srgb, ${opts.tintColor} 25%, var(--card-border));"`;
  }

  return `<div class="${cardClasses}" data-path="${escA(n.path)}"${laneAttr}${tintStyle}${openActions}${onAction('contextmenu', ['onNoteCardContextMenu', EVENT, n.path])} title="${escA(cardTitle)}">
    ${dragHandleHTML}
    <div class="sl-card-content">
      <div class="sl-card-header">
        ${topHeaderTagsHTML}
        <div class="sl-card-title">${escH(n.title || n.path.split('/').pop())}</div>
        ${dateSubtleHTML}
      </div>
      <div class="sl-card-body">
        <div class="sl-card-preview-area" data-path="${escA(n.path)}">
          ${isPlannedNote ? `
            <div class="sl-card-preview-text" style="color: var(--text-muted); font-size:var(--font-size-small); line-height:1.45; font-style:italic;">
              ${escH(typeOhneNotizText)}
            </div>
          ` : (n.summary ? `
            <div class="sl-card-highlights-container"></div>
            <div class="sl-card-preview-text" style="color: var(--text-muted); font-size:var(--font-size-small); line-height:1.45;">
              ${n.summary}
            </div>
          ` : `
            <div class="sl-card-highlights-container">
              ${hasHighlights ? buildNoteHighlightSectionHTML(highlights, { compact: true, showAll: false }) : ''}
            </div>
            <div class="sl-card-preview-text" style="color: var(--text-muted); font-size:var(--font-size-small); line-height:1.45;">
              ${escH(cachedPreview || '')}
            </div>
          `)}
          <div class="sl-card-preview-fade"></div>
        </div>
        ${blocksHTML}
        <div class="sl-card-badges${badges.length ? '' : ' empty'}">${badges.length ? badges.join('') : ''}</div>
      </div>
    </div>
  </div>`;
}
/** Before the texts are searched, the notes found by title are shown if it takes longer than this. */
const TITLE_MATCHES_DELAY_MS = 200;
let newestBoardRun = 0;

async function renderBoard(): Promise<void> {
  if (typeof expandedLaneVal !== 'undefined' && expandedLaneVal != null) {
    document.body.classList.add('reading-mode-active');
  } else {
    document.body.classList.remove('reading-mode-active');
  }
  if (activeTab === 'planner') {
    renderPlanner();
    return;
  }
  if (activeTab === 'chat') {
    return;
  }
  if (boardMode === 'todos' && activeTab !== 'prefs') { renderTodosBoard(); renderGroupNav(); return; }
  if (activeTab !== 'notes' && boardMode !== 'todos') { renderGroupNav(); return; }
  if (expandedLaneVal != null) { await renderExpandedLaneView(); renderGroupNav(); return; }
  const board = setWorkspaceBoardModeWithFlush('notes') || getSwimlaneBoardElement();
  if (!board) return;

  // Typing starts a search for each letter: only the newest one may finish
  const run = ++newestBoardRun;
  // The start draws the notes and then opens the tab of the last time
  const tab = activeTab;
  const isStopped = (): boolean => run !== newestBoardRun || activeTab !== tab;
  let firstDrawing: Promise<void> | null = null;
  let firstDrawingTimer: ReturnType<typeof setTimeout> | undefined;
  const items = await getFilteredNotes({
    isStopped,
    onTitleMatches: (matches) => {
      if (!matches.length) return;
      firstDrawingTimer = setTimeout(() => {
        if (!isStopped()) firstDrawing = drawBoardNotes(board, matches);
      }, TITLE_MATCHES_DELAY_MS);
    },
  });
  clearTimeout(firstDrawingTimer);
  await firstDrawing;
  if (isStopped()) return;
  await drawBoardNotes(board, items);
}

async function drawBoardNotes(board: HTMLElement, items: BoardNoteRecord[]): Promise<void> {
  // Update dynamic search match count
  setNotesToolbarState({
    searchMatchText: searchQuery ? t('board.notesFound', { count: items.length }) : ''
  });

  // Dispatch to Notes tab view modes (Map, Tree, Reader)
  if (notesViewMode === 'map') { await renderChronologicalMapView(board, items); return; }
  if (notesViewMode === 'tree') { await renderNotesTreeView(board, items); return; }
  if (notesViewMode === 'reader') { await renderIntegratedReaderView(board, items); return; }

  // Fallback: Dispatch to week-axis renderer when axis = 'week'
  if (laneAxis === 'week') { await renderWeekAxisBoard(board, items); return; }

  const getSubVal = (n: BoardNoteRecord): string => {
    const arr = laneAxis === 'group' ? (n.major_topic_tags || []) : (n.topic_tags || []);
    return arr[0] || '—';
  };

  const laneValues = getOrderedLaneValues(items, laneAxis);

  const lanesData: NotesBoardLaneData[] = [];

  for (const laneVal of laneValues) {
    const laneNotes = items.filter(n => getLanePrimaryValue(n, laneAxis) === laneVal);
    const isCollapsed = collapsedLanes.has(laneVal);
    const isMax = maximizedLanes.has(laneVal);
    const canEditLane = laneAxis !== 'week' && laneVal !== '(Untagged)';
    const isDark = document.body && document.body.getAttribute('data-theme') === 'dark';
    const color = laneVal === '(Untagged)'
      ? (isDark ? { bg: 'hsl(215, 15%, 18%)', text: 'hsl(215, 20%, 75%)' } : { bg: 'hsl(215, 20%, 94%)', text: 'hsl(215, 25%, 35%)' })
      : colorForGroup(laneVal);
    const isSelectedLane = laneAxis === 'group'
      ? activeGroup === laneVal
      : laneAxis === 'major'
        ? (activeFilter?.type === 'major' && activeFilter?.value === laneVal)
        : false;
    const laneSurface = hslWithAlpha(color.text, isSelectedLane ? 0.12 : 0.07);
    const laneSurfaceHover = hslWithAlpha(color.text, isSelectedLane ? 0.18 : 0.11);

    const subVals = ['All', ...new Set(laneNotes.map(getSubVal))].filter((v,i,a) => a.indexOf(v) === i);
    const activeSubCol = laneSubcols[laneVal] || 'All';
    const visibleNotes = activeSubCol === 'All' ? laneNotes : laneNotes.filter(n => getSubVal(n) === activeSubCol);

    const subtabDataList: NotesBoardSubTabData[] = subVals.length > 1
      ? subVals.map(v => {
          if (v === 'All') {
            return { value: v, active: activeSubCol === v, title: t('board.showAllNotes') };
          }
          const sc = colorForGroup(v);
          const subtabTitle = v === '—' ? t('board.showNotesForUnassigned') : t('board.showNotesFor', { value: v });
          return { value: v, active: activeSubCol === v, title: subtabTitle, colorText: sc.text };
        })
      : [];

    // Group notes by ISO week, newest week first
    const sorted = visibleNotes.slice().sort((a,b) => (b.date||'') > (a.date||'') ? 1 : -1);
    const currentLimit = laneLimits[laneVal] || 30;
    const sliced = sorted.slice(0, currentLimit);
    const weekGroups = new Map<string, { label: string; notes: BoardNoteRecord[] }>();
    for (const n of sliced) {
      const { key, label } = getNoteWeekKey(n.date);
      if (!weekGroups.has(key)) weekGroups.set(key, { label, notes: [] });
      weekGroups.get(key)!.notes.push(n);
    }

    const groupsData = [];
    for (const [wKey, { label, notes }] of weekGroups) {
      groupsData.push({
        key: wKey,
        label,
        cards: notes.map(n => _serializeNoteCardData(n, laneVal)),
      });
    }

    lanesData.push({
      laneKey: laneVal,
      laneLabel: laneVal,
      laneAxis,
      colorText: color.text,
      laneSurface,
      laneSurfaceHover,
      totalCount: laneNotes.length,
      isCollapsed,
      isMax,
      isSelectedLane,
      canEditLane,
      showAddBtn: true,
      canFilterLane: true,
      subtabs: subtabDataList,
      groups: groupsData,
      remainingCount: Math.max(0, sorted.length - currentLimit),
    });
  }

  if (!laneValues.length) {
    _syncNotesBoardIfReact(board, { kind: 'empty', message: t('board.noNotesMatchFilter') });
    renderGroupNav();
    return;
  }

  // Preserve horizontal scroll positions across renders
  const savedScrollPositions = new Map<string, number>();
  board.querySelectorAll('.sl-cards[data-lane-val]').forEach(el => {
    const laneVal = el.getAttribute('data-lane-val');
    if (laneVal != null) savedScrollPositions.set(laneVal, el.scrollLeft);
  });

  _syncNotesBoardIfReact(board, { kind: 'lanes', lanes: lanesData, callbacks: _buildNotesBoardCallbacks() });

  savedScrollPositions.forEach((scrollLeft, laneVal) => {
    const el = board.querySelector(`.sl-cards[data-lane-val="${CSS.escape(laneVal)}"]`);
    if (el) el.scrollLeft = scrollLeft;
  });

  if (maximizedLanes.size > 0) {
    board.classList.add('has-maximized');
  } else {
    board.classList.remove('has-maximized');
  }
  setupBoardInteractions(); // no-op after first call — delegation survives re-renders
  attachNotesBoardDnD();
  initLaneHScroll();
  initCardPreviews();
  renderFilterBarChips();
  renderGroupNav();
}



function toggleLane(laneVal: string): void {
  // Cycle states: collapsed -> normal -> maximized -> collapsed
  const isCollapsed = collapsedLanes.has(laneVal);
  const isMax = maximizedLanes.has(laneVal);
  if (isMax) {
    // maximized -> collapse
    maximizedLanes.delete(laneVal);
    collapsedLanes.add(laneVal);
  } else if (isCollapsed) {
    // collapsed -> normal
    collapsedLanes.delete(laneVal);
  } else {
    // normal -> maximized
    maximizedLanes.clear(); // Ensure only one lane is maximized at a time
    maximizedLanes.add(laneVal);
    collapsedLanes.delete(laneVal);
  }
  try { localStorage.setItem('secretaryCollapsedLanes', JSON.stringify([...collapsedLanes])); } catch(e) {}
  renderBoard();
  if (!isMax && !isCollapsed) {
    const main = getAppMainElement();
    if (main) main.scrollTop = 0;
  }
}

function toggleMaximizedLane(laneVal: string): void {
  if (maximizedLanes.has(laneVal)) {
    maximizedLanes.delete(laneVal);
  } else {
    maximizedLanes.clear(); // Ensure only one lane is maximized at a time
    maximizedLanes.add(laneVal);
  }
  collapsedLanes.delete(laneVal);
  try { localStorage.setItem('secretaryCollapsedLanes', JSON.stringify([...collapsedLanes])); } catch(e) {}
  renderBoard();
  if (maximizedLanes.has(laneVal)) { // scroll to top when lane becomes maximized
    const main = getAppMainElement();
    if (main) main.scrollTop = 0;
  }
}

function restoreDefaultLaneHeight(laneVal: string): void {
  maximizedLanes.delete(laneVal);
  collapsedLanes.delete(laneVal);
  try { localStorage.setItem('secretaryCollapsedLanes', JSON.stringify([...collapsedLanes])); } catch(e) {}
  renderBoard();
}

function maximizeLane(laneVal: string): void {
  maximizedLanes.clear(); // Ensure only one lane is maximized at a time
  maximizedLanes.add(laneVal);
  collapsedLanes.delete(laneVal);
  try { localStorage.setItem('secretaryCollapsedLanes', JSON.stringify([...collapsedLanes])); } catch(e) {}
  renderBoard();
  const main = getAppMainElement();
  if (main) main.scrollTop = 0;
}

function minimizeLane(laneVal: string): void {
  maximizedLanes.delete(laneVal);
  collapsedLanes.add(laneVal);
  try { localStorage.setItem('secretaryCollapsedLanes', JSON.stringify([...collapsedLanes])); } catch(e) {}
  renderBoard();
}

function setLaneSubcol(laneVal: string, subVal: string): void {
  laneSubcols[laneVal] = subVal;
  renderBoard();
}

function toggleLaneAxis(): void {
  if (typeof expandedLaneVal !== 'undefined' && expandedLaneVal != null) {
    if (typeof closeLaneFocus === 'function') closeLaneFocus();
  }
  // Legacy toggle: cycles group → major → week → group
  const axes = ['group', 'major', 'week'];
  laneAxis = axes[(axes.indexOf(laneAxis) + 1) % axes.length];
  laneSubcols = {};
  try { localStorage.setItem('secretaryLaneAxis', laneAxis); } catch(e) {}
  if (typeof updateSubRowVisibility === 'function') updateSubRowVisibility();
  renderBoard();
}

function setLaneAxis(axis: string): void {
  if (typeof expandedLaneVal !== 'undefined' && expandedLaneVal != null) {
    if (typeof closeLaneFocus === 'function') closeLaneFocus();
  }
  laneAxis = axis;
  laneSubcols = {};
  try { localStorage.setItem('secretaryLaneAxis', axis); } catch(e) {}
  if (typeof updateSubRowVisibility === 'function') updateSubRowVisibility();
  renderBoard();
}

function setWeekSubGrouping(val: string): void {
  weekSubGrouping = val;
  try { localStorage.setItem('secretaryWeekSubGrouping', val); } catch(e) {}
  setNotesToolbarState({ laneAxis, weekSubGrouping });
  renderBoard();
}




function toggleFilterBar(): void {
  const isNotes = (typeof activeTab === 'undefined' || activeTab === 'notes')
    && (typeof boardMode === 'undefined' || boardMode === 'notes');
  if (!isNotes) return;
  toggleNotesFilterBarStore();
}

function getFilterBarSnapshot(): FilterBarSnapshot {
  const isNotes = (typeof activeTab === 'undefined' || activeTab === 'notes')
    && (typeof boardMode === 'undefined' || boardMode === 'notes');
  return {
    isNotes,
    workstreams: getKnownWorkstreamsList(manifest),
    groups: getOrderedTagsFromNotes(manifest, n => n.group_tags || []),
    majors: getOrderedTagsFromNotes(manifest, n => n.major_topic_tags || []),
    topics: getOrderedTagsFromNotes(manifest, n => n.topic_tags || []),
    activeFilter: typeof activeFilter !== 'undefined' ? activeFilter : null,
    activeGroup: typeof activeGroup !== 'undefined' ? activeGroup : 'All',
  };
}
if (typeof window !== 'undefined') boardWin().getFilterBarSnapshot = getFilterBarSnapshot;

function renderFilterBarChips(): void {
  refreshFilterBarStore();
}

function getNotesNavFiltersOpen(): boolean {
  if (typeof boardWin()._notesNavFiltersOpen !== 'boolean') {
    let open = false;
    try { open = (localStorage.getItem('secretaryNotesNavFiltersOpen') || '0') === '1'; } catch(e) {}
    boardWin()._notesNavFiltersOpen = open;
  }
  return !!boardWin()._notesNavFiltersOpen;
}

function toggleNotesNavFilters(): void {
  boardWin()._notesNavFiltersOpen = !getNotesNavFiltersOpen();
  try { localStorage.setItem('secretaryNotesNavFiltersOpen', boardWin()._notesNavFiltersOpen ? '1' : '0'); } catch(e) {}
  renderGroupNav();
}

function buildGroupNavFiltersSection(): string {
  const groups = getOrderedTagsFromNotes(manifest, n => n.group_tags || []);
  const workstreams = getKnownWorkstreamsList(manifest);
  const majors = getOrderedTagsFromNotes(manifest, n => n.major_topic_tags || []);
  const topics = getOrderedTagsFromNotes(manifest, n => n.topic_tags || []);
  if (!groups.length && !workstreams.length && !majors.length && !topics.length && !activeFilter && activeGroup === 'All') return '';

  const open = getNotesNavFiltersOpen();
  const clearBtn = (activeFilter || activeGroup !== 'All')
    ? `<button class="group-nav-filter-chip danger"${onAction('click', ['clearFilter'])} title="${escA(t('board.clearFilterTooltip'))}">${escH(t('board.clearFilter'))}</button>`
    : '';

  const workstreamIcon = _boardIconSvg('workstream', 12);

  const workstreamRow = workstreams.length
    ? `<div class="group-nav-filter-row">
        <span class="group-nav-filter-label">${escH(t('board.filterWorkstream') || 'Workstream')}</span>
        <div class="group-nav-filter-chips">
          ${workstreams.map(ws => `<button class="group-nav-filter-chip${activeFilter?.type === 'workstream' && activeFilter?.value === ws ? ' active' : ''}"${onAction('click', ['setFilter', 'workstream', ws])} title="${escA(t('board.filterLane', { value: ws }))}">${workstreamIcon} <span>${escH(ws)}</span></button>`).join('')}
        </div>
      </div>`
    : '';

  const groupRow = groups.length
    ? `<div class="group-nav-filter-row">
        <span class="group-nav-filter-label">${escH(t('axis.groups') || 'Group')}</span>
        <div class="group-nav-filter-chips">
          ${groups.map(g => `<button class="group-nav-filter-chip${(activeFilter?.type === 'group' && activeFilter?.value === g) || (activeGroup === g && !activeFilter) ? ' active' : ''}"${onAction('click', ['setFilter', 'group', g])} title="${escA(t('board.filterLane', { value: g }))}">${escH(g)}</button>`).join('')}
        </div>
      </div>`
    : '';

  const majorRow = majors.length
    ? `<div class="group-nav-filter-row">
        <span class="group-nav-filter-label">${escH(t('week.major'))}</span>
        <div class="group-nav-filter-chips">
          ${majors.map(m => `<button class="group-nav-filter-chip${activeFilter?.type === 'major' && activeFilter?.value === m ? ' active' : ''}"${onAction('click', ['setFilter', 'major', m])} title="${escA(t('board.filterLane', { value: m }))}">${escH(m)}</button>`).join('')}
        </div>
      </div>`
    : '';

  const topicRow = topics.length
    ? `<div class="group-nav-filter-row">
        <span class="group-nav-filter-label">${escH(t('week.topic'))}</span>
        <div class="group-nav-filter-chips">
          ${topics.map(topic => `<button class="group-nav-filter-chip${activeFilter?.type === 'topic' && activeFilter?.value === topic ? ' active' : ''}"${onAction('click', ['setFilter', 'topic', topic])} title="${escA(t('board.filterLane', { value: topic }))}">${escH(topic)}</button>`).join('')}
        </div>
      </div>`
    : '';

  return `
    <div class="group-nav-filters${open ? '' : ' collapsed'}">
      <button class="group-nav-filters-header"${onAction('click', ['toggleNotesNavFilters'])} title="${escA(t('subrow.filterTooltip') || 'Toggle filters panel')}">
        <span>${escH(t('subrow.filter') || 'Filter')}</span>
        <span class="group-nav-filters-chevron">▾</span>
      </button>
      <div class="group-nav-filters-body">
        ${workstreamRow}
        ${groupRow}
        ${majorRow}
        ${topicRow}
        ${clearBtn ? `<div class="group-nav-filter-row">${clearBtn}</div>` : ''}
      </div>
    </div>
  `;
}



function defaultSplitPartitionType(type: string): string {
  if (type === 'major') return 'group';
  if (type === 'group') return 'major';
  return 'major';
}

function defaultPromoteTargetType(type: string): string {
  if (type === 'topic') return 'major';
  if (type === 'major') return 'group';
  return 'major';
}

function getLabelManagerTargetInputId(tab = labelManagerState?.tab): string | null {
  if (tab === 'rename') return 'lm-rename-target';
  if (tab === 'merge') return 'lm-merge-target';
  if (tab === 'promote') return 'lm-promote-label';
  return null;
}

function getLabelManagerBadgeStyle(type: string, label: string): { bg: string; text: string } {
  if (type === 'group') return { bg: '#dbeafe', text: '#1e40af' };
  if (type === 'major') return { bg: '#fef3c7', text: '#92400e' };
  return colorForGroup(label);
}

function closeLabelManagerDropdown(): void {
  closeLabelManagerDropdownStore();
}

function focusLabelManagerPrimaryInput(): void {
  focusLabelManagerPrimaryInputStore();
}

function labelManagerPickSuggestion(event: React.MouseEvent | MouseEvent | Event | null | undefined, label: string, inputId: string): void {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!labelManagerState || !label) return;

  if (labelManagerState.tab === 'rename' && inputId === 'lm-rename-target') {
    // Pivot to merge tab immediately!
    labelManagerState.tab = 'merge';
    labelManagerState.mergeTargetValue = label;
    labelManagerState.mergeTargetNonce = (labelManagerState.mergeTargetNonce || 0) + 1;
    renderLabelManager();
    toast(t('common.renamePivotedToMerge') || 'Label already exists; pivoted to merge.');
    return;
  }

  pickLabelManagerSuggestionStore(label, inputId);
}

function getLabelManagerSuggestionType(input: HTMLElement | null | undefined): string {
  if (!input) return labelManagerState?.type || 'topic';
  if (input.dataset.suggestType) return input.dataset.suggestType;
  if (labelManagerState?.tab === 'promote') return labelManagerState.promoteType || defaultPromoteTargetType(labelManagerState.type);
  return labelManagerState?.type || 'topic';
}

function closeLabelManager(): void {
  closeLabelManagerDropdown();
  syncLabelManagerWithFlush(null);
  labelManagerState = null;
  closeAppModal('modal-label-manager');
}

function openLabelManager(type: string, label: string, tab: 'rename' | 'merge' | 'promote' | 'split' = 'rename'): void {
  if (type === 'week' || !label || label === '(Untagged)') return;
  labelManagerState = {
    type,
    label,
    tab,
    partitionType: defaultSplitPartitionType(type),
    promoteType: defaultPromoteTargetType(type),
  };
  renderLabelManager();
  openAppModal('modal-label-manager');
}

function setLabelManagerTab(tab: 'rename' | 'merge' | 'promote' | 'split'): void {
  if (!labelManagerState) return;
  labelManagerState.tab = tab;
  renderLabelManager();
}

function setLabelManagerPartitionType(val: string): void {
  if (!labelManagerState) return;
  labelManagerState.partitionType = val;
  renderLabelManager();
}

function setLabelManagerPromoteType(val: string): void {
  if (!labelManagerState) return;
  labelManagerState.promoteType = val;
  renderLabelManager();
}

function renderLabelManager(): void {
  if (!labelManagerState) return;
  closeLabelManagerDropdown();

  const { type, label, tab, partitionType } = labelManagerState;
  const promoteType = labelManagerState.promoteType || defaultPromoteTargetType(type);
  labelManagerState.promoteType = promoteType;
  const typeTitle = getLabelTypeTitle(type);
  const usageNotes = getNotesByLabel(type, label);
  const partitionOptions = ['group', 'major', 'topic'];
  const splitBuckets = getSplitBuckets(type, label, partitionType);

  const typeBadgeStyle = getLabelManagerBadgeStyle(type, label);
  syncLabelManagerWithFlush({
    type,
      typeTitle,
      label,
      tab,
      mergeTargetValue: labelManagerState.mergeTargetValue,
      mergeTargetNonce: labelManagerState.mergeTargetNonce,
      usageCount: usageNotes.length,
      summaryText: t('editor.labelManagerSummary', { count: usageNotes.length, noteWord: word('note', usageNotes.length) }),
      badgeBg: typeBadgeStyle.bg,
      badgeText: typeBadgeStyle.text,
      promoteType,
      promoteOptions: partitionOptions.filter(pt => pt !== type).map(pt => ({ value: pt, label: getLabelTypeTitle(pt) })),
      partitionType,
      partitionOptions: partitionOptions.map(pt => ({ value: pt, label: getLabelTypeTitle(pt) })),
      splitBuckets: splitBuckets.map(([bucket, notes]) => ({
        bucket,
        count: notes.length,
        safeId: `lm-bucket-${slugify(bucket || 'untagged')}-${Math.random().toString(36).slice(2, 6)}`,
      })),
      getSuggestions: (suggestType: string, query: string) => {
        const q = String(query || '').trim().toLowerCase();
        const labels = [...new Set(knownTagsForType(suggestType).map(v => String(v || '').trim()).filter(Boolean))];
        labels.sort((a, b) => {
          const aq = q && a.toLowerCase().startsWith(q) ? 0 : 1;
          const bq = q && b.toLowerCase().startsWith(q) ? 0 : 1;
          if (aq !== bq) return aq - bq;
          const ae = q && a.toLowerCase() === q ? 0 : 1;
          const be = q && b.toLowerCase() === q ? 0 : 1;
          if (ae !== be) return ae - be;
          return a.localeCompare(b);
        });
        const visible = q ? labels.filter(tag => tag.toLowerCase().includes(q)) : labels;
        return visible.map(tag => {
          const st = getLabelManagerBadgeStyle(suggestType, tag);
          return { tag, bg: st.bg, text: st.text };
        });
      },
      onSetTab: (nextTab) => setLabelManagerTab(nextTab),
      onSetPromoteType: (val) => setLabelManagerPromoteType(val),
      onSetPartitionType: (val) => setLabelManagerPartitionType(val),
      onClose: () => closeLabelManager(),
      onRemove: () => removeLabelFromManager(),
      onApply: () => applyLabelManagerAction(),
    });
  requestAnimationFrame(focusLabelManagerPrimaryInput);
}

async function applyLabelManagerAction(): Promise<void> {
  if (!labelManagerState) return;
  const { type, label, tab, partitionType } = labelManagerState;
  const formValues = getLabelManagerFormValues();
  try {
    let changed = 0;
    if (tab === 'rename') {
      const target = formValues?.renameTarget ?? '';
      if (knownTagsForType(type).includes(target)) {
        // pivot to merge!
        labelManagerState.tab = 'merge';
        labelManagerState.mergeTargetValue = target;
        labelManagerState.mergeTargetNonce = (labelManagerState.mergeTargetNonce || 0) + 1;
        renderLabelManager();
        toast(t('common.renamePivotedToMerge') || 'Label already exists; pivoted to merge.');
        return;
      }
      changed = await renameLabelAcrossNotes(type, label, target);
    } else if (tab === 'merge') {
      const target = formValues?.mergeTarget ?? '';
      changed = await mergeLabelAcrossNotes(type, label, target);
    } else if (tab === 'promote') {
      const toType = formValues?.promoteType || type;
      const target = formValues?.promoteLabel || label;
      if (toType === type) throw new Error(t('board.labelTypeSame'));
      changed = await promoteLabelAcrossNotes(type, label, toType, target);
    } else if (tab === 'split') {
      const mappings = formValues?.splitMappings || {};
      changed = await splitLabelAcrossNotes(type, label, partitionType, mappings);
    }

    if (!changed) {
      toast(t('common.noChangesMade'), true);
      return;
    }
    await rebuildIndexHTML();
    renderFilterChips();
    renderBoard();
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    if (typeof broadcastSync === 'function') {
      broadcastSync({ type: 'MANIFEST_UPDATED' });
      broadcastSync({ type: 'TODOS_UPDATED' });
      broadcastSync({ type: 'PLANNER_UPDATED' });
    }
    toast(t('common.updatedNotes', { count: changed, noteWord: word('note', changed) }));
    closeLabelManager();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.labelUpdateFailed', { message: msg }), true);
  }
}

async function removeLabelFromManager(): Promise<void> {
  if (!labelManagerState) return;
  const { type, label } = labelManagerState;
  const count = getNotesByLabel(type, label).length;
  if (!count) {
    toast(t('common.noNotesUseLabel'), true);
    return;
  }
  const confirmed = await showConfirmDialog(t('confirm.removeLabel', { label, count, noteWord: word('note', count) }), { isDanger: true, confirmLabel: t('editor.labelManagerRemove') || 'Remove' });
  if (!confirmed) return;
  try {
    const changed = await removeLabelAcrossNotes(type, label);
    if (!changed) {
      toast(t('common.noChangesMade'), true);
      return;
    }
    await rebuildIndexHTML();
    renderFilterChips();
    renderBoard();
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    if (typeof broadcastSync === 'function') {
      broadcastSync({ type: 'MANIFEST_UPDATED' });
      broadcastSync({ type: 'TODOS_UPDATED' });
      broadcastSync({ type: 'PLANNER_UPDATED' });
    }
    toast(t('common.labelManagerRemoved', { count: changed, noteWord: word('note', changed) }));
    closeLabelManager();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.labelRemovalFailed', { message: msg }), true);
  }
}

function cycleGroupNavState(): void {
  const states = ['full', 'compact'];
  groupNavState = states[(states.indexOf(groupNavState) + 1) % states.length];
  try { localStorage.setItem('secretaryGroupNavState', groupNavState); } catch(e) {}
  renderGroupNav();
}

function computeGroupNavState(): string {
  const w = getAppBodyElement()?.offsetWidth || 0;
  if (w >= 1200) return 'full';
  return 'compact';
}

let _groupNavResizeObserver: ResizeObserver | null = null;
function setupGroupNavResize(): void {
  if (_groupNavResizeObserver) _groupNavResizeObserver.disconnect();
  const appBody = getAppBodyElement();
  if (!appBody || typeof ResizeObserver === 'undefined') return;
  _groupNavResizeObserver = new ResizeObserver(() => {
    if (activeTab === 'planner' || activeTab === 'team' || activeTab === 'retro' || activeTab === 'prefs') return;
    const next = computeGroupNavState();
    if (next !== groupNavState) { groupNavState = next; renderGroupNav(); }
  });
  _groupNavResizeObserver.observe(appBody);
}

function toggleLaneSortMode(): void {
  const next = laneSortMode === 'recent' ? 'alpha' : 'recent';
  if (typeof prefsLaneSortChanged === 'function') {
    prefsLaneSortChanged(next);
  } else {
    laneSortMode = next;
    try { localStorage.setItem('secretaryLaneSort', next); } catch(e) {}
    renderBoard();
  }
}

function _applyLaneScrollAndPulse(lane: Element): void {
  if (!lane) return;
  const main = getAppMainElement();
  if (main) {
    const mainRect = main.getBoundingClientRect();
    const laneRect = lane.getBoundingClientRect();
    main.scrollBy({ top: laneRect.top - mainRect.top - 8, behavior: 'smooth' });
  } else {
    lane.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  lane.classList.remove('lane-pulse-target');
  void (lane as HTMLElement).offsetWidth;
  lane.classList.add('lane-pulse-target');
  setTimeout(() => lane.classList.remove('lane-pulse-target'), 1200);
}

function scrollToLane(laneVal: string): void {
  const board = getSwimlaneBoardElement();
  const lane = board?.querySelector(`.sl-lane[data-lane="${CSS.escape(laneVal)}"]`);
  if (!lane) {
    requestAnimationFrame(() => {
      const retryBoard = getSwimlaneBoardElement();
      const retryLane = retryBoard?.querySelector(`.sl-lane[data-lane="${CSS.escape(laneVal)}"]`);
      if (retryLane) _applyLaneScrollAndPulse(retryLane);
    });
    return;
  }
  _applyLaneScrollAndPulse(lane);
}

async function navClickLane(laneVal: string): Promise<void> {
  // If a filter is currently active and hiding this lane, reset the filter so the lane is visible
  if (laneAxis === 'group' && activeGroup !== 'All' && activeGroup !== laneVal) {
    activeGroup = 'All';
    renderFilterBarChips();
    await renderBoard();
  } else if (laneAxis === 'major' && activeFilter?.type === 'major' && activeFilter?.value !== laneVal) {
    activeFilter = null;
    renderFilterBarChips();
    await renderBoard();
  }
  scrollToLane(laneVal);
}

async function navDoubleClickLane(laneVal: string): Promise<void> {
  if (laneAxis === 'group') {
    await setFilter('group', laneVal);
  } else if (laneAxis === 'major') {
    await setFilter('major', laneVal);
  }
  scrollToLane(laneVal);
}

function newNoteInLane(): void {
  openNoteOverlay(null);
}

function loadMoreNotesInLane(laneVal: string): void {
  triggerInfiniteLaneLoad(laneVal);
}

// ── Notes Tab View Mode State & Handlers ─────────────────────────────────────
function setNotesViewMode(mode: string): void {
  if (mode === 'tree') mode = 'map';
  if (!['map', 'reader'].includes(mode)) return;
  notesViewMode = mode;
  try { localStorage.setItem('secretaryNotesViewMode', mode); } catch(e) {}
  if (typeof updateSubRowVisibility === 'function') updateSubRowVisibility();
  renderBoard();
}

function setMapZoomLevel(zoom: string): void {
  if (!['weeks', 'months', 'years'].includes(zoom)) return;
  mapZoomLevel = zoom;
  try { localStorage.setItem('secretaryMapZoomLevel', zoom); } catch(e) {}
  if (typeof updateSubRowVisibility === 'function') updateSubRowVisibility();
  renderBoard();
}

function reviewTreeNode(type: string, value: string): void {
  notesReaderTarget = { type, value };
  setNotesViewMode('reader');
}

function clearNotesReaderTarget(): void {
  notesReaderTarget = null;
  renderBoard();
}

function toggleNotesTreeNode(nodeKey: string): void {
  if (notesTreeOpenNodes.has(nodeKey)) {
    notesTreeOpenNodes.delete(nodeKey);
  } else {
    notesTreeOpenNodes.add(nodeKey);
  }
  renderBoard();
}

function expandAllNotesTreeNodes(): void {
  const items = manifest || [];
  for (const n of items) {
    const g = (n.group_tags && n.group_tags[0]) || '(Untagged)';
    const m = (n.major_topic_tags && n.major_topic_tags[0]) || '(Untagged)';
    const tt = (n.topic_tags && n.topic_tags[0]) || '(Untagged)';
    notesTreeOpenNodes.add('group::' + g);
    notesTreeOpenNodes.add('major::' + g + '::' + m);
    notesTreeOpenNodes.add('topic::' + g + '::' + m + '::' + tt);
  }
  renderBoard();
}

function collapseAllNotesTreeNodes(): void {
  notesTreeOpenNodes.clear();
  renderBoard();
}

function getMapMilestoneInfo(dateStr: string | null | undefined, zoomLevel = mapZoomLevel): { key: string; label: string } {
  if (!dateStr) return { key: '__older__', label: t('board.olderNotesLane') || 'Older Notes' };
  const d = parseLocalDateValue(dateStr);
  if (!d || isNaN(d.getTime())) return { key: '__older__', label: t('board.olderNotesLane') || 'Older Notes' };

  if (zoomLevel === 'weeks') {
    return getNoteWeekKey(dateStr);
  }

  if (zoomLevel === 'months') {
    const year = d.getFullYear();
    const monthName = typeof formatMonthShort === 'function' ? formatMonthShort(d) : String(d.getMonth() + 1);
    const key = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${monthName} ${year}`;
    return { key, label };
  }

  if (zoomLevel === 'years') {
    const year = d.getFullYear();
    return { key: `${year}`, label: `${year}` };
  }

  return { key: '__older__', label: t('board.olderNotesLane') || 'Older Notes' };
}

// ── Notes Breadcrumb & Navigation Scrubber ────────────────────────────────────
function renderNotesBreadcrumbBar(): void {
  const isNotes = boardMode === 'notes'
    && activeTab !== 'prefs'
    && activeTab !== 'planner'
    && activeTab !== 'team'
    && activeTab !== 'decisions'
    && activeTab !== 'retro'
    && activeTab !== 'daily-review'
    && activeTab !== 'chat';

  const isReaderView = notesViewMode === 'reader';
  const hasGroupFilter = activeGroup && activeGroup !== 'All';
  const hasTagFilter   = activeFilter && activeFilter.value;
  const hasTarget      = notesReaderTarget && notesReaderTarget.value;

  if (!isNotes || !isReaderView || (!hasGroupFilter && !hasTagFilter && !hasTarget)) {
    syncBreadcrumbBarStore({
      visible: false,
      activeGroup: null,
      groupColorText: null,
      activeFilterValue: null,
      readerTargetValue: null,
    });
    return;
  }

  syncBreadcrumbBarStore({
    visible: true,
    activeGroup: hasGroupFilter ? activeGroup : null,
    groupColorText: hasGroupFilter ? colorForGroup(activeGroup).text : null,
    activeFilterValue: hasTagFilter ? activeFilter!.value : null,
    readerTargetValue: hasTarget ? notesReaderTarget!.value : null,
  });
}

function showBreadcrumbDropdown(event: React.MouseEvent | MouseEvent, levelType: string): void {
  event.stopPropagation();
  const triggerEl = event.currentTarget as HTMLElement | null;
  if (!triggerEl) return;

  const currentlyOpenLevel = getOpenBreadcrumbLevelSnapshot();
  if (currentlyOpenLevel === levelType || triggerEl.getAttribute('data-dropdown-open') === 'true') {
    closeBreadcrumbDropdownWithAttrs();
    triggerEl.removeAttribute('data-dropdown-open');
    return;
  }
  registerOpenBreadcrumbTrigger(triggerEl);

  const manifestList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  let options: Array<{ label: string; value: string; icon: string }> = [];

  if (levelType === 'group') {
    const groups = new Set<string>();
    manifestList.forEach(n => {
      if (n.group_tags && n.group_tags.length) n.group_tags.forEach(g => groups.add(g));
    });
    options = [{ label: t('notes.allGroups') || 'All Groups', value: 'All', icon: '📁' },
      ...[...groups].sort().map(g => ({ label: g, value: g, icon: '🏷️' }))];
  } else if (levelType === 'tag') {
    const tags = new Set<string>();
    manifestList.forEach(n => {
      const allTags = [...(n.group_tags || []), ...(n.major_topic_tags || []), ...(n.topic_tags || []), ...(n.other_tags || [])];
      allTags.forEach(tg => tags.add(tg));
    });
    options = [...tags].sort().map(tg => ({ label: tg, value: tg, icon: '#' }));
  } else if (levelType === 'target') {
    if (notesReaderTarget && notesReaderTarget.type === 'group') {
      const groups = new Set<string>();
      manifestList.forEach(n => {
        if (n.group_tags && n.group_tags.length) n.group_tags.forEach(g => groups.add(g));
      });
      options = [{ label: t('notes.allGroups') || 'All Groups', value: 'All', icon: '📁' },
        ...[...groups].sort().map(g => ({ label: g, value: g, icon: '🏷️' }))];
    } else if (notesReaderTarget && (notesReaderTarget.type === 'major' || notesReaderTarget.type === 'topic' || notesReaderTarget.type === 'tag')) {
      const tags = new Set<string>();
      manifestList.forEach(n => {
        const allTags = [...(n.group_tags || []), ...(n.major_topic_tags || []), ...(n.topic_tags || []), ...(n.other_tags || [])];
        allTags.forEach(tg => tags.add(tg));
      });
      options = [...tags].sort().map(tg => ({ label: tg, value: tg, icon: '#' }));
    } else {
      const targets = new Set<string>();
      manifestList.forEach(n => {
        if (n.date) {
          const year = n.date.slice(0, 4);
          if (/^\d{4}$/.test(year)) targets.add(year);
          const month = n.date.slice(0, 7);
          if (/^\d{4}-\d{2}$/.test(month)) targets.add(month);
        }
      });
      const sortedTargets = [...targets].sort((a, b) => b.localeCompare(a));
      options = sortedTargets.map(trg => ({ label: trg, value: trg, icon: trg.length === 4 ? '📅' : '🚩' }));
    }
  }

  if (!options.length) return;

  const rect = triggerEl.getBoundingClientRect();
  const popoverMaxHeight = 280;
  const popoverWidth = 240;
  const spaceBelow = window.innerHeight - rect.bottom;
  let topPos = rect.bottom + 6;
  if (spaceBelow < 200 && rect.top > 200) {
    topPos = Math.max(10, rect.top - popoverMaxHeight - 6);
  }
  const leftPos = Math.max(10, Math.min(rect.left, window.innerWidth - popoverWidth - 10));
  const iconMap: Record<string, BreadcrumbDropdownIcon> = { '📁': 'folder', '🏷️': 'tag', '#': 'hash', '📅': 'calendar', '🚩': 'pin' };
  openBreadcrumbDropdownStore({
    levelType,
    top: topPos,
    left: leftPos,
    options: options.map(opt => ({
      label: opt.label,
      value: opt.value,
      icon: iconMap[opt.icon] || 'tag',
    })),
    onSelect: (lvl, val) => selectBreadcrumbOption(lvl, val),
  });
}

function selectBreadcrumbOption(levelType: string, value: string): void {
  closeBreadcrumbDropdownWithAttrs();

  if (levelType === 'group') {
    if (value === 'All') {
      activeGroup = 'All';
      if (notesReaderTarget && notesReaderTarget.type === 'group') {
        notesReaderTarget = null;
      }
    } else {
      activeGroup = value;
      if (notesViewMode === 'reader') {
        notesReaderTarget = { type: 'group', value };
      }
    }
    renderBoard();
  } else if (levelType === 'tag') {
    if (notesViewMode === 'reader') {
      notesReaderTarget = { type: 'topic', value };
      renderBoard();
    } else {
      setFilter('topic', value);
    }
  } else if (levelType === 'target') {
    if (notesReaderTarget && notesReaderTarget.type === 'group') {
      if (value === 'All') {
        activeGroup = 'All';
        notesReaderTarget = null;
      } else {
        activeGroup = value;
        notesReaderTarget = { type: 'group', value };
      }
    } else if (notesReaderTarget && (notesReaderTarget.type === 'major' || notesReaderTarget.type === 'topic' || notesReaderTarget.type === 'tag')) {
      notesReaderTarget = { type: 'topic', value };
    } else {
      const type = value.length === 4 ? 'year' : (value.length === 7 ? 'month' : 'milestone');
      notesReaderTarget = { type, value };
    }
    renderBoard();
  }
}

function setGroupFilter(value: string): Promise<void> | void {
  activeGroup = (!value || value === 'All') ? 'All' : value;
  if (notesViewMode === 'reader') {
    if (activeGroup !== 'All') {
      notesReaderTarget = { type: 'group', value: activeGroup };
    } else if (notesReaderTarget?.type === 'group') {
      notesReaderTarget = null;
    }
  }
  if (typeof renderFilterBarChips === 'function') renderFilterBarChips();
  return renderBoard();
}

function setTagFilter(type: string, value: string): Promise<void> | void {
  return setFilter(type, value);
}

function setNotesReaderTarget(type: string, value: string): void {
  if (!type && !value) {
    clearNotesReaderTarget();
    return;
  }
  notesReaderTarget = { type, value };
  if (notesViewMode !== 'reader') {
    setNotesViewMode('reader');
  } else {
    renderBoard();
  }
}

function renderGroupNav(): void {
  renderNotesBreadcrumbBar();
}

function getPlannedNotesFromBlocs(
  existingItems: BoardNoteRecord[] = [],
  allVaultNotes: BoardNoteRecord[] | null = null
): BoardNoteRecord[] {
  if (typeof plannerEvents === 'undefined' || !Array.isArray(plannerEvents)) return [];

  // 1. Identify all events that are already associated with a note in the vault
  const vaultNotes = allVaultNotes || (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : existingItems);
  const allVaultIds = new Set(vaultNotes.map(n => n.id).filter(Boolean));
  const allVaultPaths = new Set(vaultNotes.map(n => n.path).filter(Boolean));
  const existingPaths = new Set((existingItems || []).map(n => n.path).filter(Boolean));
  const plannedNotes: BoardNoteRecord[] = [];
  const todayStr = formatLocalDateValue(new Date());

  for (const ev of plannerEvents) {
    if (!ev || !ev.date) continue;
    if (ev.type === 'custom' || ev.type === 'ooo') continue;

    // Check if event already has a note in the vault (even if filtered out from existingItems)
    const noteId = String(ev.noteId || '').trim();
    if (noteId && allVaultIds.has(noteId)) continue;

    const linkedIds = Array.isArray(ev.linkedNoteIds) ? ev.linkedNoteIds : [];
    if (linkedIds.some(id => allVaultIds.has(String(id).trim()))) continue;

    if (ev.notePath && allVaultPaths.has(ev.notePath)) continue;

    const virtualPath = `virtual:planned:${ev.id}`;
    if (existingPaths.has(virtualPath)) continue;

    const isPastBloc = ev.date < todayStr;
    const defaultTitle = isPastBloc
      ? (t('board.blocWithoutNote') || 'Bloc without Note')
      : (t('board.plannedNote') || 'Planned Note');

    const plannedNote: BoardNoteRecord = {
      isPlannedNote: true,
      isPastBlocWithoutNote: isPastBloc,
      id: `planned-${ev.id}`,
      path: virtualPath,
      title: ev.noteTitle || ev.title || defaultTitle,
      date: ev.date,
      group_tags: [...(ev.group_tags || [])],
      major_topic_tags: [...(ev.major_topic_tags || [])],
      topic_tags: [...(ev.topic_tags || [])],
      workstream: ev.workstream || '',
      summary: `${ev.date} ${ev.startTime || ''} – ${ev.title || ''}`,
      preview: `${defaultTitle} (${ev.date} ${ev.startTime || ''})`,
      event: ev
    };

    // 2. Filter planned notes by activeGroup
    if (typeof activeGroup !== 'undefined' && activeGroup && activeGroup !== 'All') {
      if (activeGroup === '(Untagged)') {
        if (plannedNote.group_tags && plannedNote.group_tags.length && !plannedNote.group_tags.includes('(Untagged)')) {
          continue;
        }
      } else if (!plannedNote.group_tags || !plannedNote.group_tags.includes(activeGroup)) {
        continue;
      }
    }

    // 3. Filter planned notes by activeFilter
    if (typeof activeFilter !== 'undefined' && activeFilter && activeFilter.value) {
      const { type, value } = activeFilter;
      if (type === 'workstream') {
        const matchesWs = plannedNote.workstream === value ||
          (typeof getNoteWorkstreams === 'function' && getNoteWorkstreams(plannedNote).includes(value));
        if (!matchesWs) continue;
      } else if (type === 'group') {
        if (value === '(Untagged)') {
          if (plannedNote.group_tags && plannedNote.group_tags.length && !plannedNote.group_tags.includes('(Untagged)')) continue;
        } else if (!plannedNote.group_tags || !plannedNote.group_tags.includes(value)) {
          continue;
        }
      } else if (type === 'major') {
        if (value === '(Untagged)') {
          if (plannedNote.major_topic_tags && plannedNote.major_topic_tags.length && !plannedNote.major_topic_tags.includes('(Untagged)')) continue;
        } else if (!plannedNote.major_topic_tags || !plannedNote.major_topic_tags.includes(value)) {
          continue;
        }
      } else {
        if (value === '(Untagged)') {
          if (plannedNote.topic_tags && plannedNote.topic_tags.length && !plannedNote.topic_tags.includes('(Untagged)')) continue;
        } else if (!plannedNote.topic_tags || !plannedNote.topic_tags.includes(value)) {
          continue;
        }
      }
    }

    // 4. Filter planned notes by searchQuery
    if (typeof searchQuery !== 'undefined' && searchQuery) {
      const q = String(searchQuery || '').trim();
      if (q) {
        const qLower = q.toLowerCase();
        let re: RegExp | null = null;
        if (typeof searchRegex !== 'undefined' && searchRegex) {
          try { re = new RegExp(q, (typeof searchCaseSensitive !== 'undefined' && searchCaseSensitive) ? '' : 'i'); } catch(e) { re = null; }
        }
        const title = plannedNote.title || '';
        const tags = [...(plannedNote.group_tags || []), ...(plannedNote.major_topic_tags || []), ...(plannedNote.topic_tags || [])];
        const summary = plannedNote.summary || '';
        const preview = plannedNote.preview || '';

        let matches = false;
        if (re) {
          matches = re.test(title) || tags.some(tag => re!.test(tag)) || re.test(summary) || re.test(preview);
        } else if (typeof searchCaseSensitive !== 'undefined' && searchCaseSensitive) {
          matches = title.includes(q) || tags.some(tag => tag.includes(q)) || summary.includes(q) || preview.includes(q);
        } else {
          matches = title.toLowerCase().includes(qLower) || tags.some(tag => tag.toLowerCase().includes(qLower)) || summary.toLowerCase().includes(qLower) || preview.toLowerCase().includes(qLower);
        }
        if (!matches) continue;
      }
    }

    plannedNotes.push(plannedNote);
  }

  return plannedNotes;
}

// ── Chronological Map View Renderer & Infinite Scroll ─────────────────────────
/** Weeks or months of the map to start with. More follow while scrolling. */
function firstMilestones(): number {
  return isPhone() ? 4 : 8;
}
let mapMilestonesLimit = firstMilestones();
let _mapSentinelObserver: IntersectionObserver | null = null;
let _mapLoadingTimer: ReturnType<typeof setTimeout> | null = null;

function isDailySummaryNote(n: BoardNoteRecord | null | undefined): boolean {
  if (!n) return false;
  if (Array.isArray(n.major_topic_tags) && n.major_topic_tags.includes("Daily Summary")) return true;
  if (Array.isArray(n.group_tags) && n.group_tags.includes("Summary") && Array.isArray(n.major_topic_tags) && n.major_topic_tags.some(tag => /daily|journal/i.test(tag))) return true;
  if (typeof n.path === 'string' && (/daily-summary-\d{4}-\d{2}-\d{2}\.html$/.test(n.path) || /daily-review-\d{4}-\d{2}-\d{2}\.html$/.test(n.path))) return true;
  if (typeof n.id === 'string' && (n.id.startsWith('summary-') || n.id.startsWith('daily-summary-'))) return true;
  if (typeof n.title === 'string' && /^(Résumé quotidien|Daily Summary|Daily Review|Tagesrückblick|Denní přehled|Revisión diaria|Napi áttekintés|Revisione giornaliera|Dagelijkse review|Przegląd dzienny|Revizuire zilnică|Ежедневный обзор|Daglig genomgång|Günlük İnceleme|Щоденний огляд)\b/i.test(n.title)) return true;
  return false;
}
if (typeof window !== 'undefined') boardWin().isDailySummaryNote = isDailySummaryNote;

function loadMoreMapMilestones(): void {
  if (_mapLoadingTimer) return;
  _mapLoadingTimer = setTimeout(() => {
    _mapLoadingTimer = null;
    mapMilestonesLimit += 8;
    if (typeof renderBoard === 'function') renderBoard();
  }, 40);
}

function initMapScrollObserver(): void {
  if (_mapSentinelObserver) {
    _mapSentinelObserver.disconnect();
    _mapSentinelObserver = null;
  }
  const sentinel = getMapScrollSentinelElement();
  if (!sentinel) return;

  const appMain = getAppMainElement();
  if (typeof IntersectionObserver !== 'undefined') {
    _mapSentinelObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          loadMoreMapMilestones();
        }
      }
    }, {
      root: appMain || null,
      rootMargin: '350px 0px 350px 0px',
      threshold: 0.01
    });
    _mapSentinelObserver.observe(sentinel);
  }

  if (appMain) {
    const onScroll = (): void => {
      if (appMain.scrollTop + appMain.clientHeight >= appMain.scrollHeight - 350) {
        loadMoreMapMilestones();
      }
    };
    appMain.addEventListener('scroll', onScroll, { passive: true, once: true });
  }
}

async function renderChronologicalMapView(board: HTMLElement, items: BoardNoteRecord[]): Promise<void> {
  const allVaultNotes = (typeof manifest !== 'undefined' && Array.isArray(manifest) && manifest.length > 0)
    ? manifest
    : ((typeof getAllNotes === 'function') ? await getAllNotes() : (items || []));
  const plannedNotes = getPlannedNotesFromBlocs(items, allVaultNotes);
  const allItems = [...(items || []), ...plannedNotes];

  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();

  if (!allItems.length) {
    _syncNotesBoardIfReact(board, { kind: 'empty', message: t('board.noNotesMatchFilter'), padding: '3rem 2rem', fontSize: 'var(--font-size-ui)' });
    renderNotesBreadcrumbBar();
    if (typeof updateNotesScrollIndicator === 'function') updateNotesScrollIndicator();
    return;
  }

  // Milestone grouping
  const milestoneMap = new Map<string, { label: string; notes: BoardNoteRecord[] }>();
  const olderNotes: BoardNoteRecord[] = [];

  const milestoneOfDate = new Map<string, { key: string; label: string }>();
  for (const n of allItems) {
    const date = n.date || '';
    let milestone = milestoneOfDate.get(date);
    if (!milestone) milestoneOfDate.set(date, milestone = getMapMilestoneInfo(date, mapZoomLevel));
    const { key, label } = milestone;
    if (key === '__older__') {
      olderNotes.push(n);
    } else {
      if (!milestoneMap.has(key)) milestoneMap.set(key, { label, notes: [] });
      milestoneMap.get(key)!.notes.push(n);
    }
  }

  const milestoneKeys = [...milestoneMap.keys()].sort((a, b) => b.localeCompare(a));
  const todayStr = formatLocalDateValue(new Date());

  // Ensure mapMilestonesLimit is at least large enough to include today
  const todayMilestoneIdx = milestoneKeys.findIndex(k => k.includes(todayStr.slice(0, 7)) || (milestoneMap.get(k)?.notes || []).some(n => n.date === todayStr));
  if (todayMilestoneIdx >= 0 && todayMilestoneIdx >= mapMilestonesLimit) {
    mapMilestonesLimit = todayMilestoneIdx + firstMilestones() / 2;
  }

  const visibleKeys = milestoneKeys.slice(0, mapMilestonesLimit);
  const hasFutureNotes = plannedNotes.some(n => n.date && n.date > todayStr);

  const appMain = getAppMainElement();
  const isSearchActive = !!(typeof searchQuery !== 'undefined' && searchQuery && searchQuery.trim());
  const prevScrollTop = (!isSearchActive && appMain) ? appMain.scrollTop : null;

  const mapMilestones = visibleKeys.map((key) => {
    const { label, notes } = milestoneMap.get(key)!;
    const isFutureKey = notes.length > 0 && notes.every(n => n.date && n.date > todayStr);
    return _buildMapMilestoneData(key, label, notes, { isFuture: isFutureKey });
  });
  const remainingMilestones = Math.max(0, milestoneKeys.length - mapMilestonesLimit);
  const olderMilestone = (remainingMilestones === 0 && olderNotes.length > 0)
    ? _buildMapMilestoneData('__older__', t('board.olderNotesLane') || 'Older Notes', olderNotes)
    : null;

  _syncNotesBoardIfReact(board, {
    kind: 'map',
    hasFutureNotes,
    milestones: mapMilestones,
    remainingMilestones,
    olderMilestone,
    callbacks: {
      ..._buildNotesBoardCallbacks(),
      onReviewNode: (nodeType, val) => reviewTreeNode(nodeType, val),
      onLoadMoreMilestones: () => loadMoreMapMilestones(),
      onOpenDailySummary: (path) => openNoteOverlay(path),
    },
  });

  setupBoardInteractions();
  if (typeof initCardPreviews === 'function') initCardPreviews();
  if (typeof renderFilterBarChips === 'function') renderFilterBarChips();
  renderNotesBreadcrumbBar();
  if (typeof updateNotesScrollIndicator === 'function') updateNotesScrollIndicator();
  initMapScrollObserver();

  if (appMain && prevScrollTop !== null && prevScrollTop > 0) {
    appMain.scrollTop = prevScrollTop;
  } else {
    const todayEl = board.querySelector('.map-day-section[data-is-today="true"]')
      || board.querySelector(`.map-day-section[data-date^="${todayStr.slice(0, 7)}"]`)
      || board.querySelector(`.map-milestone[data-milestone*="${todayStr.slice(0, 7)}"]`);
    if (todayEl) {
      if (appMain) {
        const containerTop = appMain.getBoundingClientRect().top;
        const elementTop = todayEl.getBoundingClientRect().top;
        appMain.scrollTop = Math.max(0, appMain.scrollTop + (elementTop - containerTop) - stickyWeekHeight(todayEl));
      } else if (typeof todayEl.scrollIntoView === 'function') {
        todayEl.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    } else if (appMain && isSearchActive) {
      appMain.scrollTop = 0;
    }
  }
}

function formatMapDayLabel(dateStr: string | null | undefined): string {
  if (!dateStr || dateStr === 'no-date' || dateStr === '__older__') return t('board.olderNotesLane') || 'Older Notes';
  const ts = (typeof parseFlexibleTimestamp === 'function')
    ? parseFlexibleTimestamp(dateStr)
    : Date.parse(dateStr);
  if (!ts) return dateStr;
  const d = new Date(ts);
  if (isNaN(d.getTime())) return dateStr;
  return dayHeading(d);
}

function getItemTimeInfo(n: BoardNoteRecord): string {
  let timeStr = '';
  if (n.event && n.event.startTime) {
    timeStr = n.event.startTime;
  } else if (n.time) {
    timeStr = n.time;
  } else if (n.date && /\d{1,2}:\d{2}/.test(n.date)) {
    const match = n.date.match(/\d{1,2}:\d{2}/);
    if (match) timeStr = match[0];
  } else if (n.summary && /\b\d{1,2}:\d{2}\b/.test(n.summary)) {
    const match = n.summary.match(/\b\d{1,2}:\d{2}\b/);
    if (match) timeStr = match[0];
  } else if (n.preview && /\b\d{1,2}:\d{2}\b/.test(n.preview)) {
    const match = n.preview.match(/\b\d{1,2}:\d{2}\b/);
    if (match) timeStr = match[0];
  }

  if (timeStr && timeStr.length === 4 && timeStr.indexOf(':') === 1) {
    timeStr = '0' + timeStr;
  }
  return timeStr;
}

function _buildMapMilestoneData(
  milestoneKey: string,
  milestoneLabel: string,
  notes: BoardNoteRecord[],
  opts: { isFuture?: boolean } = {}
): NotesBoardMapMilestoneData {
  const isFuture = !!opts.isFuture;
  const todayStr = formatLocalDateValue(new Date());
  const dayGroups = new Map<string, BoardNoteRecord[]>();
  for (const n of notes) {
    const dStr = n.date || 'no-date';
    if (!dayGroups.has(dStr)) dayGroups.set(dStr, []);
    dayGroups.get(dStr)!.push(n);
  }

  const sortedDates = [...dayGroups.keys()].sort((a, b) => b.localeCompare(a));
  let firstFutureDiff = 0;
  if (isFuture && sortedDates.length > 0 && sortedDates[0] > todayStr) {
    const ts0 = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(sortedDates[0]) : Date.parse(sortedDates[0]);
    const tsToday = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(todayStr) : Date.parse(todayStr);
    if (ts0 && tsToday) {
      firstFutureDiff = Math.max(1, Math.round((ts0 - tsToday) / 86400000));
    }
  }

  const days = sortedDates.map((dStr) => {
    const dayNotes = dayGroups.get(dStr)!;
    const dailySummaryIndex = dayNotes.findIndex(isDailySummaryNote);
    const dailySummaryNote = dailySummaryIndex >= 0 ? dayNotes[dailySummaryIndex] : null;
    const displayDayNotes = dailySummaryNote ? dayNotes.filter((_, idx) => idx !== dailySummaryIndex) : dayNotes;

    const sortedDayNotes = displayDayNotes.slice().sort((a, b) => {
      const timeA = getItemTimeInfo(a) || '99:99';
      const timeB = getItemTimeInfo(b) || '99:99';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return (a.title || '').localeCompare(b.title || '');
    });

    const cards = sortedDayNotes.map((n) => {
      const groupName = (n.group_tags && n.group_tags[0]) || '(Untagged)';
      const color = groupName === '(Untagged)' ? null : colorForGroup(groupName);
      return {
        timeLabel: getItemTimeInfo(n) || '—',
        card: _serializeNoteCardData(n, milestoneKey, {
          showDragHandle: false,
          showContextTags: true,
          showCardDate: false,
          hideTimeBadge: true,
          tintColor: color ? color.text : null,
        }),
      };
    });

    const isDayFuture = dStr > todayStr;
    const isToday = dStr === todayStr;
    let futureIntensity = 0;
    if (isDayFuture) {
      const tsDay = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(dStr) : Date.parse(dStr);
      const tsToday = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(todayStr) : Date.parse(todayStr);
      const dayDiff = (tsDay && tsToday) ? Math.max(1, Math.round((tsDay - tsToday) / 86400000)) : 1;
      futureIntensity = Math.min(22, 5 + Math.round(Math.min(dayDiff, 60) * 0.28));
    }

    return {
      dateStr: dStr,
      label: formatMapDayLabel(dStr),
      isToday,
      isFuture: isDayFuture,
      futureIntensity,
      notesCount: dayNotes.length,
      dailySummaryPath: dailySummaryNote ? dailySummaryNote.path : undefined,
      cards,
    };
  });

  return {
    key: milestoneKey,
    label: milestoneLabel,
    isFuture,
    futureIntensity: isFuture ? Math.min(22, 5 + Math.round(Math.min(firstFutureDiff, 60) * 0.28)) : 0,
    notesCount: notes.length,
    days,
  };
}

function renderMapMilestoneHTML(
  milestoneKey: string,
  milestoneLabel: string,
  notes: BoardNoteRecord[],
  opts: { isFuture?: boolean } = {}
): string {
  const iconRead = _boardIconSvg('bookOpen', 13);
  const isFuture = !!opts.isFuture;
  const todayStr = formatLocalDateValue(new Date());

  // Group notes inside the milestone by date (YYYY-MM-DD)
  const dayGroups = new Map<string, BoardNoteRecord[]>();
  for (const n of notes) {
    const dStr = n.date || 'no-date';
    if (!dayGroups.has(dStr)) dayGroups.set(dStr, []);
    dayGroups.get(dStr)!.push(n);
  }

  // Sort dates descending (newest/future first)
  const sortedDates = [...dayGroups.keys()].sort((a, b) => b.localeCompare(a));
  const daySections: string[] = [];

  let firstFutureDiff = 0;
  if (isFuture && sortedDates.length > 0 && sortedDates[0] > todayStr) {
    const ts0 = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(sortedDates[0]) : Date.parse(sortedDates[0]);
    const tsToday = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(todayStr) : Date.parse(todayStr);
    if (ts0 && tsToday) {
      firstFutureDiff = Math.max(1, Math.round((ts0 - tsToday) / 86400000));
    }
  }

  for (const dStr of sortedDates) {
    const dayNotes = dayGroups.get(dStr)!;
    const dailySummaryIndex = dayNotes.findIndex(isDailySummaryNote);
    const dailySummaryNote = dailySummaryIndex >= 0 ? dayNotes[dailySummaryIndex] : null;
    const displayDayNotes = dailySummaryNote ? dayNotes.filter((_, idx) => idx !== dailySummaryIndex) : dayNotes;

    // Sort items in strict ascending chronological time order (09:00 -> 10:00 -> 13:30 -> 15:00 -> 17:00)
    const sortedDayNotes = displayDayNotes.slice().sort((a, b) => {
      const timeA = getItemTimeInfo(a) || '99:99';
      const timeB = getItemTimeInfo(b) || '99:99';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return (a.title || '').localeCompare(b.title || '');
    });

    const dayCardsHTML = sortedDayNotes.map(n => {
      const groupName = (n.group_tags && n.group_tags[0]) || '(Untagged)';
      const color = groupName === '(Untagged)' ? null : colorForGroup(groupName);
      const timeStr = getItemTimeInfo(n);

      const cardHTML = renderNoteCard(n, milestoneKey, {
        showDragHandle: false,
        showContextTags: true,
        showCardDate: false,
        hideTimeBadge: true,
        tintColor: color ? color.text : null
      });

      return `
        <div class="map-timeline-card-col">
          <div class="map-time-stem-header">
            <div class="map-time-label">${escH(timeStr || '—')}</div>
            <div class="map-time-bar-stem"></div>
          </div>
          ${cardHTML}
        </div>
      `;
    }).join('');

    const isDayFuture = dStr > todayStr;
    const isToday = dStr === todayStr;
    const dayDotColor = isDayFuture ? '#8b5cf6' : (isToday ? 'var(--accent)' : 'var(--accent)');
    const dayLabelText = formatMapDayLabel(dStr);

    let dayBgStyle = '';
    let dayTitleStyle = 'color: var(--text-muted); font-weight: 700;';

    if (isDayFuture) {
      const tsDay = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(dStr) : Date.parse(dStr);
      const tsToday = typeof parseFlexibleTimestamp === 'function' ? parseFlexibleTimestamp(todayStr) : Date.parse(todayStr);
      const dayDiff = (tsDay && tsToday) ? Math.max(1, Math.round((tsDay - tsToday) / 86400000)) : 1;
      const intensity = Math.min(22, 5 + Math.round(Math.min(dayDiff, 60) * 0.28));
      dayBgStyle = `background: color-mix(in srgb, #8b5cf6 ${intensity}%, var(--card-bg)); border-radius: var(--radius-md); padding: 0.65rem 0.85rem; border: 1px dashed color-mix(in srgb, #8b5cf6 30%, transparent);`;
      dayTitleStyle = `color: #8b5cf6; font-weight: 800;`;
    } else if (isToday) {
      dayBgStyle = `background: color-mix(in srgb, var(--accent) 8%, var(--card-bg)); border-radius: var(--radius-md); padding: 0.65rem 0.85rem; border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);`;
      dayTitleStyle = `color: var(--accent); font-weight: 800;`;
    } else {
      dayBgStyle = `padding: 0.4rem 0.2rem;`;
    }

    const dailySummaryBadge = dailySummaryNote ? `
      <span class="map-day-sep" style="opacity:0.4;font-weight:400">-</span>
      <button type="button" class="map-day-daily-summary-badge"${onAction('click', STOP, ['openNoteOverlay', dailySummaryNote.path])} title="${escA(t('notes.openDailySummaryTooltip') || 'Open daily summary for this day')}">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        <span>${escH(t('notes.dailySummary') || 'Daily Summary')}</span>
      </button>
    ` : '';

    daySections.push(`
      <div class="map-day-section" data-date="${escA(dStr)}"${isToday ? ' data-is-today="true"' : ''} style="position:relative;margin-bottom:1.1rem;${dayBgStyle}">
        <div class="map-day-dot" style="position:absolute;left:-27px;top:6px;width:10px;height:10px;border-radius:50%;background:${dayDotColor};border:2px solid var(--bg);box-shadow:0 0 0 2px ${dayDotColor}"></div>
        <div class="map-day-header" style="font-size:var(--font-size-small);margin-bottom:0.5rem;display:flex;align-items:center;flex-wrap:wrap;gap:6px;${dayTitleStyle}">
          <span>${escH(dayLabelText)}</span>
          ${isToday ? `<span style="font-size:var(--font-size-micro);background:var(--accent);color:var(--text-on-accent);padding:1px 6px;border-radius:var(--radius-md);font-weight:700">${escH(t('planner.today') || 'Today')}</span>` : ''}
          <span style="font-size:var(--font-size-caption);opacity:0.6;font-weight:600">(${dayNotes.length})</span>
          ${dailySummaryBadge}
        </div>
        ${sortedDayNotes.length > 0 ? `<div class="sl-week-cards" style="display:flex;flex-wrap:wrap;gap:0.85rem;width:100%;max-width:100%;box-sizing:border-box">${dayCardsHTML}</div>` : ''}
      </div>
    `);
  }

  const dotColor = isFuture ? '#8b5cf6' : 'var(--accent)';

  let headerStyle = '';
  if (isFuture) {
    const intensity = Math.min(22, 5 + Math.round(Math.min(firstFutureDiff, 60) * 0.28));
    headerStyle = `style="background: color-mix(in srgb, #8b5cf6 ${intensity}%, var(--card-bg)); border-color: color-mix(in srgb, #8b5cf6 40%, var(--card-border)); border-bottom: 3px solid #8b5cf6;"`;
  }

  return `
    <div class="map-milestone" data-milestone="${escA(milestoneKey)}" style="position:relative;z-index:1;padding-left:50px">
      <div class="map-milestone-header"${headerStyle}>
        <div style="display:flex;align-items:center;gap:10px">
          <div class="map-node-dot" style="position:absolute;left:-30px;width:16px;height:16px;border-radius:50%;background:${dotColor};border:3px solid var(--bg);box-shadow:0 0 0 2px ${dotColor}"></div>
          <span style="font-size:var(--font-size-body);font-weight:800;letter-spacing:-0.01em;color:${isFuture ? '#8b5cf6' : 'var(--text)'}">${escH(milestoneLabel)}</span>
          <span class="sl-lane-count" style="font-size:var(--font-size-small);background:var(--card-bg-alt);padding:2px 8px;border-radius:var(--radius-lg);color:var(--text-muted);font-weight:600">(${notes.length})</span>
        </div>
        <button class="notes-action-btn"${onAction('click', STOP, ['reviewTreeNode', 'milestone', milestoneKey])} title="${escA(t('notes.reviewBranchTooltip'))}">
          ${iconRead} <span>${escH(t('notes.readerView'))}</span>
        </button>
      </div>
      <div class="map-milestone-content" style="padding:0.25rem 0">
        ${daySections.join('')}
      </div>
    </div>
  `;
}

// ── Modern Apple Photos-Style Visual Tree View Renderer ────────────────────
async function renderNotesTreeView(board: HTMLElement, items: BoardNoteRecord[]): Promise<void> {
  if (!items || !items.length) {
    _syncNotesBoardIfReact(board, { kind: 'empty', message: t('board.noNotesMatchFilter'), padding: '3rem 2rem', fontSize: 'var(--font-size-ui)' });
    renderNotesBreadcrumbBar();
    return;
  }

  const groups: Record<string, Record<string, Record<string, BoardNoteRecord[]>>> = {};
  for (const n of items) {
    const g = (n.group_tags && n.group_tags[0]) || '(Untagged)';
    const m = (n.major_topic_tags && n.major_topic_tags[0]) || '(Untagged)';
    const tt = (n.topic_tags && n.topic_tags[0]) || '(Untagged)';
    if (!groups[g]) groups[g] = {};
    if (!groups[g][m]) groups[g][m] = {};
    if (!groups[g][m][tt]) groups[g][m][tt] = [];
    groups[g][m][tt].push(n);
  }

  const sortedGroups = Object.keys(groups).sort((a, b) => a === '(Untagged)' ? 1 : b === '(Untagged)' ? -1 : a.localeCompare(b));

  const treeGroups = sortedGroups.map((g) => {
    const groupNotesArr = Object.values(groups[g]).flatMap(m => Object.values(m).flat());
    const gKey = 'group::' + g;
    const color = g === '(Untagged)' ? { text: 'var(--text-muted)' } : colorForGroup(g);
    const sortedMajors = Object.keys(groups[g]).sort((a, b) => a === '(Untagged)' ? 1 : b === '(Untagged)' ? -1 : a.localeCompare(b));
    const majors = sortedMajors.map((m) => {
      const majorNotesArr = Object.values(groups[g][m]).flatMap(arr => arr);
      const sortedTopics = Object.keys(groups[g][m]).sort((a, b) => a === '(Untagged)' ? 1 : b === '(Untagged)' ? -1 : a.localeCompare(b));
      const topics = sortedTopics.map((tt) => {
        const topicNotes = groups[g][m][tt];
        return {
          topicName: tt,
          isUntagged: tt === '(Untagged)',
          notesCount: topicNotes.length,
          cards: topicNotes.map(n => _serializeNoteCardData(n, gKey, { showDragHandle: false, showContextTags: false, showCardDate: true, hideTags: false })),
        };
      });
      return {
        majorName: m,
        isUntagged: m === '(Untagged)',
        notesCount: majorNotesArr.length,
        topics,
      };
    });
    return {
      groupName: g,
      isUntagged: g === '(Untagged)',
      colorText: color.text,
      borderAlphaColor: hslWithAlpha(color.text, 0.15),
      headerBorderAlphaColor: hslWithAlpha(color.text, 0.35),
      notesCount: groupNotesArr.length,
      majors,
    };
  });

  _syncNotesBoardIfReact(board, {
    kind: 'tree',
    groups: treeGroups,
    callbacks: {
      ..._buildNotesBoardCallbacks(),
      onReviewNode: (nodeType, val) => reviewTreeNode(nodeType, val),
    },
  });

  setupBoardInteractions();
  initCardPreviews();
  if (typeof renderFilterBarChips === 'function') renderFilterBarChips();
  renderNotesBreadcrumbBar();
}

let isReaderProgrammaticScroll = false;
let readerScrollTimer: ReturnType<typeof setTimeout> | null = null;

function setReaderProgrammaticScroll(val: boolean, timeoutMs = 0): void {
  isReaderProgrammaticScroll = val;
  if (typeof window !== 'undefined') boardWin().isReaderProgrammaticScroll = val;
  if (readerScrollTimer) clearTimeout(readerScrollTimer);
  if (val && timeoutMs > 0) {
    readerScrollTimer = setTimeout(() => {
      isReaderProgrammaticScroll = false;
      if (typeof window !== 'undefined') boardWin().isReaderProgrammaticScroll = false;
    }, timeoutMs);
  }
}

function scrollTocSidebarToItem(activeItem: Element | null): void {
  if (!activeItem) return;
  const sidebar = activeItem.closest('.reader-toc-sidebar') as HTMLElement | null;
  if (!sidebar) return;
  const itemTop = (activeItem as HTMLElement).offsetTop - sidebar.offsetTop;
  const itemBottom = itemTop + (activeItem as HTMLElement).offsetHeight;
  if (itemTop < sidebar.scrollTop) {
    sidebar.scrollTop = Math.max(0, itemTop - 10);
  } else if (itemBottom > sidebar.scrollTop + sidebar.clientHeight) {
    sidebar.scrollTop = itemBottom - sidebar.clientHeight + 10;
  }
}

function scrollToReaderNote(idx: number): void {
  const el = getReaderNoteElement(idx);
  if (!el) return;
  const topOffset = 16;
  const appMain = getAppMainElement();

  setReaderProgrammaticScroll(true, 700);
  setReaderActiveIdxStore(idx);

  if (appMain) {
    const containerTop = appMain.getBoundingClientRect().top;
    const elementTop = el.getBoundingClientRect().top;
    const targetScrollTop = appMain.scrollTop + (elementTop - containerTop) - topOffset;
    appMain.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior: 'smooth'
    });
  } else {
    const elementPosition = el.getBoundingClientRect().top + window.pageYOffset;
    window.scrollTo({
      top: Math.max(0, elementPosition - topOffset),
      behavior: 'smooth'
    });
  }
}
if (typeof window !== 'undefined') {
  boardWin().scrollToReaderNote = scrollToReaderNote;
  boardWin().isReaderProgrammaticScroll = isReaderProgrammaticScroll;
  boardWin().setGroupFilter = setGroupFilter;
  boardWin().setTagFilter = setTagFilter;
  boardWin().setNotesReaderTarget = setNotesReaderTarget;
  boardWin().clearNotesReaderTarget = clearNotesReaderTarget;
  boardWin().selectBreadcrumbOption = selectBreadcrumbOption;
  boardWin().showBreadcrumbDropdown = showBreadcrumbDropdown;
}

let _readerScrollObserver: IntersectionObserver | null = null;

function initReaderScrollObserver(totalNotes: number): void {
  if (typeof IntersectionObserver === 'undefined') return;
  _readerScrollObserver?.disconnect();

  const appMain = getAppMainElement();
  const observer = new IntersectionObserver(entries => {
    if (isReaderProgrammaticScroll) return;
    for (const entry of entries) {
      if (entry.isIntersecting) {
        const idxAttr = entry.target.getAttribute('data-reader-idx');
        const idxNum = idxAttr !== null ? parseInt(idxAttr, 10) : parseInt(entry.target.id.replace('reader-note-', ''), 10);
        if (!Number.isNaN(idxNum)) {
          setReaderActiveIdxStore(idxNum);
        }
      }
    }
  }, {
    root: appMain || null,
    rootMargin: '-50px 0px -60% 0px',
    threshold: 0.1
  });

  for (let idx = 0; idx < totalNotes; idx++) {
    const card = getReaderNoteElement(idx);
    if (card) observer.observe(card);
  }
  _readerScrollObserver = observer;
}

// ── Integrated Reader & Review Mode Renderer ────────────────────────────────
// All notes at once would be a page with thousands of texts, which phones cannot hold.
const READER_NOTES_AT_ONCE = 40;
let _readerContentObserver: IntersectionObserver | null = null;

async function renderIntegratedReaderView(board: HTMLElement, items: BoardNoteRecord[]): Promise<void> {
  let targetItems = items.slice();

  if (notesReaderTarget && notesReaderTarget.type && notesReaderTarget.value) {
    const { type, value } = notesReaderTarget;
    if (type === 'group') {
      targetItems = targetItems.filter(n => (n.group_tags || []).includes(value) || (!n.group_tags?.length && value === '(Untagged)'));
    } else if (type === 'major') {
      targetItems = targetItems.filter(n => (n.major_topic_tags || []).includes(value) || (!n.major_topic_tags?.length && value === '(Untagged)'));
    } else if (type === 'topic' || type === 'tag') {
      targetItems = targetItems.filter(n => (n.topic_tags || []).includes(value) || (n.other_tags || []).includes(value) || (!n.topic_tags?.length && value === '(Untagged)'));
    } else if (type === 'year') {
      targetItems = targetItems.filter(n => n.date && n.date.slice(0, 4) === value);
    } else if (type === 'month') {
      targetItems = targetItems.filter(n => n.date && n.date.slice(0, 7) === value);
    } else if (type === 'week') {
      targetItems = targetItems.filter(n => n.date && (typeof getNoteWeekKey === 'function' ? getNoteWeekKey(n.date).key === value : n.date.includes(value)));
    } else if (type === 'milestone') {
      targetItems = targetItems.filter(n => {
        if (!n.date) return value === '__older__';
        if (typeof getMapMilestoneInfo === 'function' && getMapMilestoneInfo(n.date, mapZoomLevel).key === value) return true;
        if (typeof getMapMilestoneInfo === 'function' && getMapMilestoneInfo(n.date, 'months').key === value) return true;
        if (typeof getMapMilestoneInfo === 'function' && getMapMilestoneInfo(n.date, 'years').key === value) return true;
        if (typeof getMapMilestoneInfo === 'function' && getMapMilestoneInfo(n.date, 'weeks').key === value) return true;
        return n.date.startsWith(value);
      });
    }
  }

  if (!targetItems.length) {
    _syncNotesBoardIfReact(board, {
      kind: 'reader',
      targetTitle: '',
      hasFilterTarget: Boolean(notesReaderTarget),
      notes: [],
      onScrollToNote: () => {},
      onEditNote: () => {},
      onClearFilter: () => clearNotesReaderTarget(),
    });
    renderNotesBreadcrumbBar();
    return;
  }

  const sortedNotes = targetItems.sort((a, b) => (b.date || '') > (a.date || '') ? 1 : -1);

  let targetTypeLabel = '';
  if (notesReaderTarget && notesReaderTarget.type) {
    const tKey = notesReaderTarget.type === 'milestone' ? 'notes.targetMilestone'
      : notesReaderTarget.type === 'week' ? 'notes.targetWeek'
      : notesReaderTarget.type === 'month' ? 'notes.targetMonth'
      : notesReaderTarget.type === 'year' ? 'notes.targetYear'
      : notesReaderTarget.type === 'group' ? 'notes.targetGroup'
      : (notesReaderTarget.type === 'tag' || notesReaderTarget.type === 'topic' || notesReaderTarget.type === 'major') ? 'notes.targetTag'
      : null;
    targetTypeLabel = tKey ? t(tKey) : notesReaderTarget.type.toUpperCase();
  }

  const targetTitle = notesReaderTarget
    ? `${targetTypeLabel}: ${notesReaderTarget.value}`
    : t('notes.readerHeader');

  const readerItems = (from: number, to: number) => sortedNotes.slice(from, to).map(n => ({
    path: n.path,
    title: n.title || t('common.untitledNote'),
    date: n.date || '',
    isDaily: isDailySummaryNote(n),
  }));
  let shownCount = Math.min(sortedNotes.length, READER_NOTES_AT_ONCE);
  _readerContentObserver?.disconnect();
  _readerContentObserver = null;

  _syncNotesBoardIfReact(board, {
    kind: 'reader',
    targetTitle,
    hasFilterTarget: Boolean(notesReaderTarget),
    notes: readerItems(0, shownCount),
    totalCount: sortedNotes.length,
    onShowMore: () => {
      const from = shownCount;
      shownCount = Math.min(sortedNotes.length, from + READER_NOTES_AT_ONCE);
      if (shownCount === from) return;
      addReaderNotesWithFlush(readerItems(from, shownCount));
      loadWhenVisible(from);
      initReaderScrollObserver(shownCount);
    },
    onScrollToNote: (idx) => scrollToReaderNote(idx),
    onEditNote: (path) => openNoteOverlayInEditMode(path),
    onClearFilter: () => clearNotesReaderTarget(),
  });

  const loadedReaderIndices = new Set<number>();
  const loadContentForIdx = async (idx: number): Promise<void> => {
    const n = sortedNotes[idx];
    if (!n || loadedReaderIndices.has(idx)) return;
    loadedReaderIndices.add(idx);
    try {
      const rawHtml = await StorageAPI.readNoteContent(n.path);
      const parsed = parseNoteHTML(rawHtml);
      let mainHTML = parsed.mainHTML || `<p><em style="color:var(--text-muted)">${escH(t('focus.emptyNote'))}</em></p>`;
      if (typeof resolveNoteImages === 'function') {
        mainHTML = await resolveNoteImages(mainHTML);
      }
      const summaryText = parsed.summary || n.summary || '';
      let summaryHTML = '';
      if (summaryText) {
        summaryHTML = `
          <div class="reader-note-summary" style="background:var(--card-bg-alt);border:1px solid var(--card-border);border-left:4px solid var(--accent);border-radius:var(--radius-sm);padding:0.75rem 1rem;margin-bottom:1.2rem;font-size:var(--font-size-ui);line-height:1.5;color:var(--text)">
            <div style="font-weight:700;font-size:var(--font-size-small);color:var(--accent);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:0.35rem;display:flex;align-items:center;gap:5px">
              ${iconHtml('lightbulb')} ${escH(t('notes.summaryHeader') || 'Summary')}
            </div>
            <div>${sanitizeUntrustedHtml(summaryText)}</div>
          </div>
        `;
      }
      setReaderNoteContentStore(idx, summaryHTML + mainHTML);
    } catch(e) {
      setReaderNoteContentStore(idx, `<em style="color:#b91c1c;font-size:var(--font-size-small)">${escH(t('common.couldNotLoadNote'))}</em>`);
    }
  };

  const readerObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        const idx = parseInt(entry.target.getAttribute('data-reader-idx') || '', 10);
        if (!isNaN(idx)) {
          loadContentForIdx(idx);
          observer.unobserve(entry.target);
        }
      }
    }
  }, { rootMargin: '400px 0px 400px 0px' });
  _readerContentObserver = readerObserver;

  function loadWhenVisible(from: number): void {
    for (let idx = from; idx < shownCount; idx++) {
      const cardEl = getReaderNoteElement(idx);
      if (cardEl) readerObserver?.observe(cardEl);
    }
  }

  const initialBatch = Math.min(sortedNotes.length, 12);
  for (let idx = 0; idx < initialBatch; idx++) {
    await loadContentForIdx(idx);
  }
  if (_readerContentObserver !== readerObserver) return; // shown anew in the meantime
  loadWhenVisible(initialBatch);

  setupBoardInteractions();
  if (typeof renderFilterBarChips === 'function') renderFilterBarChips();
  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
  renderNotesBreadcrumbBar();
  initReaderScrollObserver(shownCount);
}

// ── Notes Scrollbar Timeline HUD & Today Indicator ──────────────────────────
let _notesScrollIndicatorInitialized = false;
let _notesScrollHudTimer: ReturnType<typeof setTimeout> | null = null;

function getNotesScrollTimelineInfo(): { label: string; isToday: boolean; isCurrentPeriod: boolean } {
  const appMain = getAppMainElement();
  if (!appMain) return { label: '', isToday: false, isCurrentPeriod: false };

  const now = new Date();
  const todayStr = (typeof formatLocalDateValue === 'function') ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
  const currentWeekInfo = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(todayStr) : { key: '' };
  const currentWeekKey = currentWeekInfo.key;
  const currentMonthKey = todayStr.slice(0, 7);
  const currentYearKey = todayStr.slice(0, 4);

  const mainRect = appMain.getBoundingClientRect();
  const viewportTop = mainRect.top;
  const viewportThreshold = viewportTop + Math.min(220, mainRect.height * 0.4);

  // Find candidate timeline elements
  const candidates = appMain.querySelectorAll('.map-milestone, .map-day-section, .reader-note-card, .tree-group-section, .sl-lane');
  let activeElement: Element | null = null;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.bottom > viewportTop + 10 && r.top <= viewportThreshold) {
      activeElement = el;
      break;
    }
  }

  if (!activeElement && candidates.length > 0) {
    if (appMain.scrollTop === 0) {
      activeElement = candidates[0];
    } else {
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        if (r.bottom > viewportTop) {
          activeElement = el;
          break;
        }
      }
    }
  }

  let label = '';
  let isCurrentPeriod = false;

  const currentMode = (typeof notesViewMode !== 'undefined' ? notesViewMode : 'map');
  const currentZoom = (typeof mapZoomLevel !== 'undefined' ? mapZoomLevel : 'weeks');

  if (activeElement) {
    const milestoneKey = activeElement.getAttribute('data-milestone');
    const dateStr = activeElement.getAttribute('data-date');
    const laneVal = activeElement.getAttribute('data-lane-val');

    if (currentMode === 'map') {
      if (currentZoom === 'weeks') {
        const key = milestoneKey || (dateStr && typeof getNoteWeekKey === 'function' ? getNoteWeekKey(dateStr).key : '');
        if (key === '__older__') {
          label = (typeof t === 'function' ? t('board.olderNotesLane') : null) || 'Older Notes';
        } else if (key === currentWeekKey) {
          label = (typeof t === 'function' ? t('notes.thisWeek') : null) || 'This Week';
          isCurrentPeriod = true;
        } else if (key) {
          const titleEl = activeElement.querySelector('.map-milestone-header span');
          label = (titleEl && titleEl.textContent) ? titleEl.textContent : (typeof getWeekLaneLabel === 'function' ? getWeekLaneLabel(key, currentWeekKey, '') : key);
        }
      } else if (currentZoom === 'months') {
        const key = milestoneKey || (dateStr ? dateStr.slice(0, 7) : '');
        if (key === '__older__') {
          label = (typeof t === 'function' ? t('board.olderNotesLane') : null) || 'Older Notes';
        } else if (key === currentMonthKey) {
          label = (typeof t === 'function' ? t('notes.thisMonth') : null) || 'This Month';
          isCurrentPeriod = true;
        } else if (key) {
          const titleEl = activeElement.querySelector('.map-milestone-header span');
          if (titleEl && titleEl.textContent) {
            label = titleEl.textContent;
          } else {
            const [y, m] = key.split('-');
            const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
            label = (typeof formatMonthShort === 'function' ? formatMonthShort(d) : m) + ' ' + y;
          }
        }
      } else if (currentZoom === 'years') {
        const key = milestoneKey || (dateStr ? dateStr.slice(0, 4) : '');
        if (key === '__older__') {
          label = (typeof t === 'function' ? t('board.olderNotesLane') : null) || 'Older Notes';
        } else if (key === currentYearKey) {
          label = (typeof t === 'function' ? t('notes.thisYear') : null) || 'This Year';
          isCurrentPeriod = true;
        } else if (key) {
          label = key;
        }
      }
    } else if (currentMode === 'reader') {
      const d = dateStr || activeElement.getAttribute('data-date');
      if (d) {
        const wKey = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(d).key : '';
        if (wKey === currentWeekKey) {
          label = (typeof t === 'function' ? t('notes.thisWeek') : null) || 'This Week';
          isCurrentPeriod = true;
        } else {
          label = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(d).label : d;
        }
      }
    } else {
      // Board or Tree mode
      if (laneVal) {
        if (laneVal === currentWeekKey) {
          label = (typeof t === 'function' ? t('notes.thisWeek') : null) || 'This Week';
          isCurrentPeriod = true;
        } else if (laneVal === '__older__') {
          label = (typeof t === 'function' ? t('board.olderNotesLane') : null) || 'Older Notes';
        } else if (laneVal.includes('-W')) {
          label = (typeof getWeekLaneLabel === 'function') ? getWeekLaneLabel(laneVal, currentWeekKey, '') : laneVal;
        } else {
          label = laneVal;
        }
      } else if (dateStr) {
        const wKey = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(dateStr).key : '';
        if (wKey === currentWeekKey) {
          label = (typeof t === 'function' ? t('notes.thisWeek') : null) || 'This Week';
          isCurrentPeriod = true;
        } else {
          label = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(dateStr).label : dateStr;
        }
      }
    }
  }

  // Determine if Today is visible in viewport
  let isToday = false;
  const todayElements = appMain.querySelectorAll('[data-is-today="true"], [data-date="' + todayStr + '"]');
  for (const tel of todayElements) {
    const tr = tel.getBoundingClientRect();
    if (tr.bottom >= mainRect.top && tr.top <= mainRect.bottom) {
      isToday = true;
      break;
    }
  }

  return { label, isToday, isCurrentPeriod };
}

/** The week's header stays at the top while scrolling and would cover what is scrolled to. */
function stickyWeekHeight(el: Element): number {
  const header = el.closest('.map-milestone')?.querySelector<HTMLElement>('.map-milestone-header');
  return Math.max(40, (header?.offsetHeight || 0) + 12);
}

function scrollToTodayNotes(): void {
  const appMain = getAppMainElement();
  if (!appMain) return;
  const todayStr = (typeof formatLocalDateValue === 'function') ? formatLocalDateValue(new Date()) : new Date().toISOString().slice(0, 10);
  const currentWeekKey = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(todayStr).key : '';
  const currentMonthKey = todayStr.slice(0, 7);

  if (notesViewMode === 'map') {
    let target = appMain.querySelector('.map-day-section[data-is-today="true"]')
      || appMain.querySelector(`[data-date="${todayStr}"]`)
      || appMain.querySelector(`.map-milestone[data-milestone="${currentWeekKey}"]`)
      || appMain.querySelector(`.map-milestone[data-milestone="${currentMonthKey}"]`);

    if (!target && typeof mapMilestonesLimit !== 'undefined' && mapMilestonesLimit < 120) {
      mapMilestonesLimit = Math.max(mapMilestonesLimit + 16, 32);
      if (typeof renderBoard === 'function') renderBoard();
      target = appMain.querySelector('.map-day-section[data-is-today="true"]')
        || appMain.querySelector(`[data-date="${todayStr}"]`)
        || appMain.querySelector(`.map-milestone[data-milestone="${currentWeekKey}"]`)
        || appMain.querySelector(`.map-milestone[data-milestone="${currentMonthKey}"]`);
    }

    if (target) {
      const containerTop = appMain.getBoundingClientRect().top;
      const elementTop = target.getBoundingClientRect().top;
      appMain.scrollTo({
        top: Math.max(0, appMain.scrollTop + (elementTop - containerTop) - stickyWeekHeight(target)),
        behavior: 'smooth'
      });
      return;
    }
  }

  const target = appMain.querySelector('.map-day-section[data-is-today="true"]')
    || appMain.querySelector(`[data-date="${todayStr}"]`)
    || appMain.querySelector(`.map-milestone[data-milestone="${currentWeekKey}"]`)
    || appMain.querySelector(`.map-milestone[data-milestone="${currentMonthKey}"]`)
    || appMain.querySelector(`.reader-note-card[data-date="${todayStr}"]`)
    || appMain.querySelector(`.sl-card[data-date="${todayStr}"]`)
    || appMain.querySelector(`.sl-lane[data-lane-val="${currentWeekKey}"]`);

  if (target) {
    const containerTop = appMain.getBoundingClientRect().top;
    const elementTop = target.getBoundingClientRect().top;
    appMain.scrollTo({
      top: Math.max(0, appMain.scrollTop + (elementTop - containerTop) - 40),
      behavior: 'smooth'
    });
  } else {
    appMain.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function updateNotesScrollIndicator(): void {
  const appMain = getAppMainElement();
  if (!appMain) return;

  const syncScrollHud = syncScrollHudStore;

  const isNotes = (typeof activeTab === 'undefined' || activeTab === 'notes')
    && (typeof boardMode === 'undefined' || boardMode === 'notes');

  if (!isNotes) {
    syncScrollHud({
      visible: false,
      active: false,
      label: '',
      isToday: false,
      topPos: null,
    });
    return;
  }

  const scrollableHeight = appMain.scrollHeight - appMain.clientHeight;
  if (scrollableHeight <= 10) {
    syncScrollHud({
      visible: false,
      active: true,
      label: '',
      isToday: false,
      topPos: null,
    });
    return;
  }

  const scrollRatio = Math.max(0, Math.min(1, appMain.scrollTop / scrollableHeight));
  const hud = getNotesScrollHudElement();
  const hudHeight = (hud && hud.offsetHeight) || 30;
  const topOffset = 70;
  const bottomOffset = 40;
  const availableHeight = Math.max(50, appMain.clientHeight - topOffset - bottomOffset - hudHeight);
  const topPos = topOffset + scrollRatio * availableHeight;

  const info = getNotesScrollTimelineInfo();
  if (!info || !info.label) {
    syncScrollHud({
      visible: false,
      active: true,
      label: '',
      isToday: false,
      topPos,
    });
    return;
  }

  syncScrollHud({
    visible: true,
    active: true,
    label: info.label,
    isToday: Boolean(info.isToday),
    topPos,
  });

  if (_notesScrollHudTimer) clearTimeout(_notesScrollHudTimer);
  _notesScrollHudTimer = setTimeout(() => {
    syncScrollHudStore({
      visible: false,
      active: true,
      label: info.label,
      isToday: Boolean(info.isToday),
      topPos,
    });
  }, 1200);
}

function initNotesScrollIndicator(): void {
  const appMain = getAppMainElement();
  if (!appMain) return;

  if (!_notesScrollIndicatorInitialized) {
    _notesScrollIndicatorInitialized = true;
    appMain.addEventListener('scroll', () => {
      updateNotesScrollIndicator();
    }, { passive: true });
    window.addEventListener('resize', () => {
      updateNotesScrollIndicator();
    }, { passive: true });
  }
}

// ── Notes Workstream Filter Bar ──────────────────────────────────────────────
function renderNotesWorkstreamBar(): void {
  const currentTab: string = typeof activeTab === 'undefined' ? 'notes' : activeTab;
  const currentMode: string = typeof boardMode === 'undefined' ? 'notes' : boardMode;
  const isNotes = currentTab === 'notes' && currentMode === 'notes';

  if (!isNotes) {
    syncWorkstreamBarStore({
      visible: false,
      workstreams: [],
      activeWorkstream: null,
    });
    return;
  }

  const workstreams = (typeof getKnownWorkstreamsList === 'function')
    ? getKnownWorkstreamsList(manifest)
    : [];

  const activeWs = activeFilter?.type === 'workstream' ? (activeFilter.value || null) : null;
  syncWorkstreamBarStore({
    visible: true,
    workstreams,
    activeWorkstream: activeWs,
  });
}

export function installBoardModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    attachNotesBoardDnD,
    noteBoardDragStart,
    noteBoardDragEnd,
    setupBoardInteractions,
    onNoteCardContextMenu,
    onNoteCardClick,
    onNoteCardAuxClick,
    onLabelNavContextMenu,
    deleteNoteFromCard,
    createNewNoteFromNote,
    copyNoteTagsToClipboard,
    openTrashBinModal,
    renderTrashBinList,
    restoreNoteFromTrashUI,
    permanentDeleteTrashUI,
    emptyTrashFromUI,
    noteBoardLaneDragOver,
    noteBoardLaneDragLeave,
    noteBoardLaneDrop,
    retagNoteForLane,
    renderGroupFilterChips,
    clearGroupFilter,
    renderHierarchicalNotes,
    getNoteWeekKey,
    getWeekLaneColor,
    getWeekLaneLabel,
    getNoteSubGroupKey,
    getNoteSubGroupLabel,
    renderWeekAxisBoard,
    triggerInfiniteLaneLoad,
    initLaneHScroll,
    toggleSearchOption,
    setFilter,
    toggleGroupsMode,
    compareLaneOrderValues,
    getOrderedTagsFromNotes,
    getLanePrimaryValue,
    getOrderedLaneValues,
    setLaneHover,
    clearLaneHover,
    renderFilterChips,
    renderSidebarGroups,
    clearFilter,
    getAllNotes,
    getFilteredNotes,
    getNoteWorkstreams,
    getNoteWorkstreamName,
    getKnownWorkstreamsList,
    renderNoteCard,
    renderBoard,
    toggleLane,
    toggleMaximizedLane,
    restoreDefaultLaneHeight,
    maximizeLane,
    minimizeLane,
    setLaneSubcol,
    toggleLaneAxis,
    setLaneAxis,
    setWeekSubGrouping,
    toggleFilterBar,
    getFilterBarSnapshot,
    renderFilterBarChips,
    getNotesNavFiltersOpen,
    toggleNotesNavFilters,
    buildGroupNavFiltersSection,
    defaultSplitPartitionType,
    defaultPromoteTargetType,
    getLabelManagerTargetInputId,
    getLabelManagerBadgeStyle,
    closeLabelManagerDropdown,
    focusLabelManagerPrimaryInput,
    labelManagerPickSuggestion,
    getLabelManagerSuggestionType,
    closeLabelManager,
    openLabelManager,
    setLabelManagerTab,
    setLabelManagerPartitionType,
    setLabelManagerPromoteType,
    renderLabelManager,
    applyLabelManagerAction,
    removeLabelFromManager,
    cycleGroupNavState,
    computeGroupNavState,
    setupGroupNavResize,
    toggleLaneSortMode,
    scrollToLane,
    navClickLane,
    navDoubleClickLane,
    newNoteInLane,
    loadMoreNotesInLane,
    setNotesViewMode,
    setMapZoomLevel,
    reviewTreeNode,
    clearNotesReaderTarget,
    toggleNotesTreeNode,
    expandAllNotesTreeNodes,
    collapseAllNotesTreeNodes,
    getMapMilestoneInfo,
    renderNotesBreadcrumbBar,
    showBreadcrumbDropdown,
    selectBreadcrumbOption,
    setGroupFilter,
    setTagFilter,
    setNotesReaderTarget,
    renderGroupNav,
    getPlannedNotesFromBlocs,
    isDailySummaryNote,
    loadMoreMapMilestones,
    initMapScrollObserver,
    renderChronologicalMapView,
    formatMapDayLabel,
    getItemTimeInfo,
    renderMapMilestoneHTML,
    renderNotesTreeView,
    setReaderProgrammaticScroll,
    scrollTocSidebarToItem,
    scrollToReaderNote,
    initReaderScrollObserver,
    renderIntegratedReaderView,
    getNotesScrollTimelineInfo,
    scrollToTodayNotes,
    updateNotesScrollIndicator,
    initNotesScrollIndicator,
    renderNotesWorkstreamBar,
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== 'undefined') {
      g[k] = v;
      if (typeof globalThis !== 'undefined') {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}

if (typeof window !== 'undefined') {
  boardWin().initNotesScrollIndicator = initNotesScrollIndicator;
  boardWin().updateNotesScrollIndicator = updateNotesScrollIndicator;
  boardWin().getNotesScrollTimelineInfo = getNotesScrollTimelineInfo;
  boardWin().scrollToTodayNotes = scrollToTodayNotes;
  boardWin().setNotesViewMode = setNotesViewMode;
  boardWin().toggleSearchOption = toggleSearchOption;
  boardWin().toggleFilterBar = toggleFilterBar;
  boardWin().setFilter = setFilter;
  boardWin().clearFilter = clearFilter;
  boardWin().setLaneAxis = setLaneAxis;
  boardWin().setWeekSubGrouping = setWeekSubGrouping;
  boardWin().renderNotesWorkstreamBar = renderNotesWorkstreamBar;
  boardWin().renderNotesBreadcrumbBar = renderNotesBreadcrumbBar;
  boardWin().isDailySummaryNote = isDailySummaryNote;
  boardWin().loadMoreMapMilestones = loadMoreMapMilestones;
}

