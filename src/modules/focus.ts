/**
 * Focus Lane Mode, inline focus editor, tag drag-and-drop, and Mini PiP HUD controller.
 * Replaces legacy `js/app-focus.js`.
 */
import { EVENT, STOP, onAction } from '../services/inlineActions';
import { sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import type React from 'react';
import { getAppMainElement } from '../store/appChromeStore';
import {
  startFocusPip,
  stopFocusPip,
  toggleFocusPipRunning,
  triggerFocusPipCelebration,
} from '../store/focusPipStore';
import {
  getFocusContainerElement,
  getFocusNoteCardElement,
  getFocusNotePreviewElement,
  getFocusRightScrollElement,
  getSwimlaneBoardElement,
  setWorkspaceBoardModeWithFlush,
  syncNotesBoardWithFlush,
} from '../store/workspaceBoardStore';
import type {
  FocusLaneTreeGroupNode,
  FocusLaneViewState,
} from '../types/secretary';
import { changeNote } from '../store/domain/notesStore';

interface FocusNoteEntry {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly modified?: string;
  readonly summary?: string;
  readonly preview?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
}

interface FocusPreviewHighlight {
  text?: string;
  [key: string]: unknown;
}

interface FocusPreviewData {
  text?: string;
  highlights?: FocusPreviewHighlight[];
}

interface FocusNoteCacheEntry {
  html: string;
  mainHTML?: string;
  summaryHTML?: string;
  previewData?: FocusPreviewData;
  md?: string;
}

interface FocusParsedNote {
  title?: string;
  summary?: string;
  mainHTML?: string;
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
}

interface FocusPlannerEvent {
  readonly type?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly recurrenceId?: string;
}

interface FocusWindow {
  _secretary_focus_resize_bound?: boolean;
  AppBridge?: {
    focusWindow?: { openPip: () => void };
    windowControls?: { close?: () => void };
  };
}

const focusWin = (): FocusWindow => window as unknown as FocusWindow;

declare let expandedLaneVal: string | null;
declare let focusModeFullScreen: boolean;
declare let focusSelectedPaths: Set<string> | null;
declare let focusNoteCache: Record<string, FocusNoteCacheEntry>;
declare let focusSaveTimers: Record<string, ReturnType<typeof setTimeout> | undefined>;
declare let focusNotesListCollapsed: boolean;
declare let focusDrawerOpen: boolean;
declare let focusDrawerMode: 'tags' | string | null;
declare let activeFilter: { type: string; value: string } | null;

declare const focusTreeOpenNodes: Set<string>;
declare const focusCollapsedNotes: Set<string>;
declare const focusNotesTreeEnabled: boolean;
declare const laneAxis: string;
declare const weekCutoffWeeks: number;
declare const manifest: FocusNoteEntry[];
declare const notePreviewCache: Record<string, FocusPreviewData | string>;
declare const previewLRUCache: Map<string, unknown>;
declare const PREVIEW_LRU_LIMIT: number;
declare const cardClickTimers: Record<string, ReturnType<typeof setTimeout> | undefined>;
declare const collapsedCards: Set<string>;
declare const currentFocusNote: FocusNoteEntry | null | undefined;
declare const activeFocusLaneVal: string | null | undefined;
declare const StorageAPI: {
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
};

declare function renderBoard(): void;
declare function updateUrlHash(): void;
declare function getStartOfDay(): Date;
declare function addDays(date: Date, days: number): Date;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getNoteWeekKey(dateOrStr: Date | string): { key: string };
declare function getWeekLaneLabel(laneVal: string, currentWeekKey: string, lastWeekKey: string): string;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function openLabelManager(type: string, value: string): void;
declare function toast(msg: string, isError?: boolean): void;
declare function getFilteredNotes(): Promise<FocusNoteEntry[]>;
declare function getAllNotes(): Promise<FocusNoteEntry[]>;
declare function getPlannerEventsForNote(noteId: string): FocusPlannerEvent[];
declare function colorForGroup(label: string): { bg: string; text: string };
declare function pathToId(path: string): string;
declare function openNoteOverlayInEditMode(path: string): void;
declare function openNoteOverlay(
  path: string,
  arg2?: null,
  arg3?: null,
  arg4?: boolean,
  arg5?: null,
  opts?: { collapseMetadata?: boolean; fromBloc?: boolean },
): void;
declare function onLabelNavContextMenu(event: Event, nodeType: string, value: string): void;
declare function onNoteCardContextMenu(event: Event, path: string): void;
declare function parseNoteHTML(raw: string): FocusParsedNote;
declare function resolveNoteImages(html: string): Promise<string>;
declare function extractNotePreviewData(html: string): FocusPreviewData;
declare function buildNoteHighlightSectionHTML(
  highlights: FocusPreviewHighlight[],
  opts?: { compact?: boolean; showAll?: boolean },
): string;
declare function openTodoFromMarker(todoId: string): void;
declare function getNoteByPath(path: string): FocusNoteEntry | null;
declare function htmlToPlainText(html: string): string;
declare function knownTagsForType(type: string): string[];
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function saveManifest(): Promise<void>;
declare function renderFilterChips(): void;
declare function lruGet(cache: Map<string, unknown>, key: string, opts?: Record<string, unknown>): FocusPreviewData | string | null | undefined;
declare function lruSet(cache: Map<string, unknown>, key: string, val: unknown, limit: number): void;

function getFocusNoteInlineTextarea(path: string): HTMLTextAreaElement | null {
  const card = getFocusNoteCardElement(path);
  return card ? card.querySelector('textarea') : null;
}

function getFocusNoteSaveIndicator(path: string): HTMLElement | null {
  const card = getFocusNoteCardElement(path);
  return card ? card.querySelector<HTMLElement>('.fl-save-ind') : null;
}

// ── Secretary: Focus / Lane Expanded View ──
function openLaneFocus(laneVal: string): void {
  expandedLaneVal    = laneVal;
  focusModeFullScreen = false;
  focusSelectedPaths = null;   // reset → all selected
  focusNoteCache     = {};
  focusSaveTimers    = {};
  // Ensure both tag-bank drawer and notes list are collapsed when opening focus view
  focusNotesListCollapsed = true;
  focusDrawerOpen = false;
  focusDrawerMode = null;
  persistFocusPaneState();
  renderBoard();
  // Ensure the new focus view starts at the top, especially when opening from deep week lanes.
  setTimeout(() => {
    const main = getAppMainElement();
    if (main) main.scrollTop = 0;
    const focusScroll = getFocusRightScrollElement();
    if (focusScroll) focusScroll.scrollTop = 0;
  }, 0);
  updateUrlHash();
}

function closeLaneFocus(): void {
  flushAllFocusTextareas();
  expandedLaneVal    = null;
  focusModeFullScreen = false;
  renderBoard();
  updateUrlHash();
}

function toggleFocusFullScreen(): void {
  focusModeFullScreen = !focusModeFullScreen;
  // Let the renderer update the UI consistently — avoid direct innerHTML manipulation
  renderBoard();
}

function persistFocusPaneState(): void {
  try {
    localStorage.setItem('secretaryFocusNotesListCollapsed', focusNotesListCollapsed ? '1' : '0');
    localStorage.setItem('secretaryFocusDrawerOpen', focusDrawerOpen ? '1' : '0');
    localStorage.setItem('secretaryFocusDrawerMode', focusDrawerMode || '');
  } catch {}
}

function getFocusSidePaneMode(): 'notes' | 'tags' | null {
  if (focusDrawerOpen && focusDrawerMode === 'tags') return 'tags';
  if (!focusNotesListCollapsed) return 'notes';
  return null;
}

function openFocusSidePane(mode: 'notes' | 'tags'): void {
  if (mode === 'notes') {
    focusNotesListCollapsed = false;
    focusDrawerOpen = false;
    focusDrawerMode = null;
  } else if (mode === 'tags') {
    focusNotesListCollapsed = true;
    focusDrawerOpen = true;
    focusDrawerMode = 'tags';
  }
  persistFocusPaneState();
  renderBoard();
}

function closeFocusSidePane(): void {
  focusNotesListCollapsed = true;
  focusDrawerOpen = false;
  focusDrawerMode = null;
  persistFocusPaneState();
  renderBoard();
}

/** Capture textarea values into cache before any re-render */
function flushAllFocusTextareas(): void {
  // No-op: inline editing removed from reading view; editing uses the overlay dialog
}

function getFocusLaneNotes(items: FocusNoteEntry[], laneVal: string): FocusNoteEntry[] {
  if (laneAxis === 'week') {
    const today = getStartOfDay();
    const cutoffDate = addDays(today, -weekCutoffWeeks * 7);
    return items.filter(n => {
      if (!n.date) return laneVal === '__older__';
      const d = parseLocalDateValue(n.date);
      if (!d || isNaN(d.getTime()) || d < cutoffDate) return laneVal === '__older__';
      return getNoteWeekKey(n.date).key === laneVal;
    });
  }
  const field = laneAxis === 'group' ? 'group_tags' : 'major_topic_tags';
  return items.filter(n => ((n[field] || [])[0] || '(Untagged)') === laneVal);
}

function getFocusLaneTitle(laneVal: string): string {
  if (laneAxis !== 'week') return laneVal;
  if (laneVal === '__older__') return t('board.olderNotesLane');
  if (!/^\d{4}-W\d{2}$/.test(String(laneVal || ''))) return laneVal;
  const today = getStartOfDay();
  const currentWeekKey = getNoteWeekKey(today).key;
  const lastWeekKey = getNoteWeekKey(addDays(today, -7)).key;
  return getWeekLaneLabel(laneVal, currentWeekKey, lastWeekKey);
}

function buildFocusNotesTreeHTML(laneNotes: FocusNoteEntry[]): string {
  if (!laneNotes || !laneNotes.length) return `<span style="color:#aaa;font-size:var(--font-size-small);padding:.3rem .4rem">${escH(t('focus.noNotesInLane'))}</span>`;
  const groups: Record<string, Record<string, Record<string, FocusNoteEntry[]>>> = {};
  for (const n of laneNotes) {
    const g = ((n.group_tags||[])[0]) || '(Untagged)';
    const m = ((n.major_topic_tags||[])[0]) || '(Untagged)';
    const tt = ((n.topic_tags||[])[0]) || '(Untagged)';
    if (!groups[g]) groups[g] = {};
    if (!groups[g][m]) groups[g][m] = {};
    if (!groups[g][m][tt]) groups[g][m][tt] = [];
    groups[g][m][tt].push(n);
  }

  let html = '<div class="fl-tree-root">';
  for (const g of Object.keys(groups).sort((a,b)=>a.localeCompare(b))) {
    const groupNotesArr = Object.values(groups[g]).flatMap(m=>Object.values(m).flat());
    const groupCount = groupNotesArr.length;
    const gKey = 'group::' + g;
    const gOpen = focusTreeOpenNodes.has(gKey);
    html += `<div class="fl-tree-node fl-tree-node-group" data-type="group" data-value="${escA(g)}">
      <div class="fl-tree-header" data-type="group" data-value="${escA(g)}"${onAction('contextmenu', ['onLabelNavContextMenu', EVENT, 'group', g])}>
        <button class="fl-tree-toggle" aria-expanded="${gOpen ? 'true' : 'false'}" title="${escA(t('focus.toggleSection'))}">▸</button>
        <span class="fl-tree-label" draggable="true" data-type="group" data-value="${escA(g)}">${escH(g)}</span>
        <button class="fl-tree-check"${onAction('click', STOP, ['focusToggleTreeNode', 'group', g])} title="${escA(t('focus.toggleAllNotesNode'))}">☑</button>
        <span class="fl-tree-count">${groupCount}</span>
      </div>
      <div class="fl-tree-children ${gOpen ? '' : 'collapsed'}">`;
    for (const m of Object.keys(groups[g]).sort((a,b)=>a.localeCompare(b))) {
      const majorNotesArr = Object.values(groups[g][m]).flatMap(arr=>arr);
      const majorCount = majorNotesArr.length;
      const mKey = 'major::' + m;
      const mOpen = focusTreeOpenNodes.has(mKey);
      html += `<div class="fl-tree-node fl-tree-node-major" data-type="major" data-value="${escA(m)}">
        <div class="fl-tree-header" data-type="major" data-value="${escA(m)}"${onAction('contextmenu', ['onLabelNavContextMenu', EVENT, 'major', m])}>
          <button class="fl-tree-toggle" aria-expanded="${mOpen ? 'true' : 'false'}" title="${escA(t('focus.toggleSection'))}">▸</button>
          <span class="fl-tree-label" draggable="true" data-type="major" data-value="${escA(m)}">${escH(m)}</span>
          <button class="fl-tree-check"${onAction('click', STOP, ['focusToggleTreeNode', 'major', m])} title="${escA(t('focus.toggleAllNotesNode'))}">☑</button>
          <span class="fl-tree-count">${majorCount}</span>
        </div>
        <div class="fl-tree-children ${mOpen ? '' : 'collapsed'}">`;
      for (const tt of Object.keys(groups[g][m]).sort((a,b)=>a.localeCompare(b))) {
        const notes = groups[g][m][tt];
        const ttKey = 'topic::' + tt;
        const ttOpen = focusTreeOpenNodes.has(ttKey);
        html += `<div class="fl-tree-node fl-tree-node-topic" data-type="topic" data-value="${escA(tt)}">
          <div class="fl-tree-header" data-type="topic" data-value="${escA(tt)}"${onAction('contextmenu', ['onLabelNavContextMenu', EVENT, 'topic', tt])}>
            <button class="fl-tree-toggle" aria-expanded="${ttOpen ? 'true' : 'false'}" title="${escA(t('focus.toggleSection'))}">▸</button>
            <span class="fl-tree-label" draggable="true" data-type="topic" data-value="${escA(tt)}">${escH(tt)}</span>
            <button class="fl-tree-check"${onAction('click', STOP, ['focusToggleTreeNode', 'topic', tt])} title="${escA(t('focus.toggleAllNotesNode'))}">☑</button>
            <span class="fl-tree-count">${notes.length}</span>
          </div>
          <div class="fl-tree-children ${ttOpen ? '' : 'collapsed'}">`;
        for (const n of notes) {
          const checked = focusSelectedPaths ? focusSelectedPaths.has(n.path) : true;
          html += `<div class="fl-tree-leaf${checked ? ' checked' : ''}" data-path="${escA(n.path)}"${onAction('click', ['focusNoteToggle', n.path])}${onAction('contextmenu', ['onNoteCardContextMenu', EVENT, n.path])}><span class="fl-note-item-title">${escH(n.title || n.path.split('/').pop() || '')}</span><span class="fl-note-item-date">${escH(n.date || '')}</span></div>`;
        }
        html += `</div></div>`;
      }
      html += `</div></div>`;
    }
    html += `</div></div>`;
  }
  html += '</div>';
  return html;
}

// Initialize dynamic event handlers for the rebuilt tree (single/double click, expand/collapse)
function initFocusTreeEvents(): void {
  const board = getSwimlaneBoardElement();
  if (!board) return;
  board.querySelectorAll<HTMLElement>('.fl-tree-header').forEach(hdr => {
    const node = hdr.closest<HTMLElement>('.fl-tree-node');
    const type = hdr.dataset.type || (node && node.dataset.type) || '';
    const value = hdr.dataset.value || (node && node.dataset.value) || '';
    const key = type + '::' + value;

    // click / dblclick: expand/collapse or apply filter
    hdr.addEventListener('click', (e: Event) => {
      e.stopPropagation();
      clearTimeout(focusTreeClickTimers[key]);
      focusTreeClickTimers[key] = setTimeout(() => {
        delete focusTreeClickTimers[key];
        const children = node?.querySelector('.fl-tree-children');
        if (!children) return;
        const isCollapsed = children.classList.contains('collapsed');
        const toggleBtn = hdr.querySelector('.fl-tree-toggle');
        if (isCollapsed) {
          children.classList.remove('collapsed');
          if (toggleBtn) toggleBtn.setAttribute('aria-expanded','true');
          focusTreeOpenNodes.add(key);
        } else {
          children.classList.add('collapsed');
          if (toggleBtn) toggleBtn.setAttribute('aria-expanded','false');
          focusTreeOpenNodes.delete(key);
        }
      }, 260);
    });
    hdr.addEventListener('dblclick', (e: Event) => {
      e.stopPropagation();
      clearTimeout(focusTreeClickTimers[key]);
      focusApplyFilter(type, value);
    });

    // drag/drop from tag bank or other labels
    hdr.addEventListener('dragover', (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const types = Array.from(e.dataTransfer.types || []);
      if (!types.includes('text/plain') && !types.includes('application/x-secretary-label')) return;
      e.preventDefault();
      hdr.classList.add('fl-drop-active');
      e.dataTransfer.dropEffect = 'copy';
    });
    hdr.addEventListener('dragleave', () => {
      hdr.classList.remove('fl-drop-active');
    });
    hdr.addEventListener('drop', async (e: DragEvent) => {
      e.preventDefault();
      hdr.classList.remove('fl-drop-active');
      if (!e.dataTransfer) return;
      try {
        // Label dragged from tree (move/merge) - custom mime
        if (e.dataTransfer.types.includes('application/x-secretary-label')) {
          const payload = JSON.parse(e.dataTransfer.getData('application/x-secretary-label')) as { type?: string; value?: string };
          if (payload && payload.type && payload.value) {
            // If same type, open label manager on target to allow edit / merge
            if (payload.type === type) {
              openLabelManager(type, value);
            } else {
              toast(t('common.cannotMoveBetweenTagTypes'));
            }
            return;
          }
        }
        // Tag chip dropped from tag bank (text/plain)
        if (e.dataTransfer.types.includes('text/plain')) {
          const { tag, tagType } = JSON.parse(e.dataTransfer.getData('text/plain')) as { tag: string; tagType: string };
          await focusApplyTagToNode(type, value, tag, tagType);
          return;
        }
      } catch(err) {
        console.warn('Tree drop error', err);
        toast(t('common.couldNotAddTag'), true);
      }
    });
  });

  // make tree labels draggable (for label-to-label operations)
  board.querySelectorAll<HTMLElement>('.fl-tree-label[draggable="true"]').forEach(lbl => {
    lbl.addEventListener('dragstart', (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const type = lbl.dataset.type || lbl.getAttribute('data-type');
      const value = lbl.dataset.value || lbl.getAttribute('data-value');
      e.dataTransfer.setData('application/x-secretary-label', JSON.stringify({ type, value }));
      e.dataTransfer.effectAllowed = 'move';
    });
  });

  // clicking a leaf should scroll corresponding note card into view
  board.querySelectorAll<HTMLElement>('.fl-tree-leaf').forEach(leaf => {
    leaf.addEventListener('click', () => {
      // Allow the existing onclick handler to toggle selection, then scroll after re-render
      setTimeout(() => {
        const path = leaf.dataset.path;
        if (!path) return;
        const card = getFocusNoteCardElement(path);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    });
  });
}

function buildFocusNotesTreeData(laneNotes: FocusNoteEntry[]): FocusLaneTreeGroupNode[] {
  if (!laneNotes || !laneNotes.length) return [];
  const groups: Record<string, Record<string, Record<string, FocusNoteEntry[]>>> = {};
  for (const n of laneNotes) {
    const g = ((n.group_tags || [])[0]) || '(Untagged)';
    const m = ((n.major_topic_tags || [])[0]) || '(Untagged)';
    const tt = ((n.topic_tags || [])[0]) || '(Untagged)';
    if (!groups[g]) groups[g] = {};
    if (!groups[g][m]) groups[g][m] = {};
    if (!groups[g][m][tt]) groups[g][m][tt] = [];
    groups[g][m][tt].push(n);
  }
  return Object.keys(groups).sort((a, b) => a.localeCompare(b)).map((g) => {
    const groupNotesArr = Object.values(groups[g]).flatMap(m => Object.values(m).flat());
    const majors = Object.keys(groups[g]).sort((a, b) => a.localeCompare(b)).map((m) => {
      const majorNotesArr = Object.values(groups[g][m]).flatMap(arr => arr);
      const topics = Object.keys(groups[g][m]).sort((a, b) => a.localeCompare(b)).map((tt) => ({
        name: tt,
        isOpen: focusTreeOpenNodes.has('topic::' + tt),
        notes: groups[g][m][tt].map(n => ({
          path: n.path,
          title: n.title || n.path.split('/').pop() || '',
          date: n.date || '',
          checked: focusSelectedPaths ? focusSelectedPaths.has(n.path) : true,
        })),
      }));
      return {
        name: m,
        isOpen: focusTreeOpenNodes.has('major::' + m),
        notesCount: majorNotesArr.length,
        topics,
      };
    });
    return {
      name: g,
      isOpen: focusTreeOpenNodes.has('group::' + g),
      notesCount: groupNotesArr.length,
      majors,
    };
  });
}

async function renderExpandedLaneView(): Promise<void> {
  const board = setWorkspaceBoardModeWithFlush('notes') || getSwimlaneBoardElement();
  if (!board) return;

  const laneVal = expandedLaneVal;
  if (!laneVal) return;

  // Build both the full and filtered item sets so the left tree remains visible
  const itemsFiltered = await getFilteredNotes();
  const itemsAll = await getAllNotes();

  const laneNotesFiltered = getFocusLaneNotes(itemsFiltered, laneVal)
    .slice().sort((a, b) => {
      const da = a.date || '';
      const db = b.date || '';
      if (db !== da) return db.localeCompare(da);
      return (a.title || '').localeCompare(b.title || '');
    });

  const laneNotesAll = getFocusLaneNotes(itemsAll, laneVal)
    .slice().sort((a, b) => {
      const da = a.date || '';
      const db = b.date || '';
      if (db !== da) return db.localeCompare(da);
      return (a.title || '').localeCompare(b.title || '');
    });

  // Init selection on first open — keep selection aligned with filtered set
  if (focusSelectedPaths === null) {
    focusSelectedPaths = new Set(laneNotesFiltered.map(n => n.path));
  }
  const selectedPaths = focusSelectedPaths;

  const allGroups = [...new Set(manifest.flatMap(n => n.group_tags || []))].sort();
  const allMajors = [...new Set(manifest.flatMap(n => n.major_topic_tags || []))].sort();
  const allTopics = [...new Set(manifest.flatMap(n => n.topic_tags || []))].sort();
  const sidePaneMode = getFocusSidePaneMode();
  const visibleNotes = laneNotesFiltered.filter(n => selectedPaths.has(n.path));

  if (board.id === 'notes-board-slot') {
    const viewState: FocusLaneViewState = {
      kind: 'focus',
      laneVal,
      laneTitle: getFocusLaneTitle(laneVal),
      totalNotesCount: laneNotesAll.length,
      isFullScreen: Boolean(focusModeFullScreen),
      sidePaneMode: sidePaneMode || null,
      notesTreeEnabled: Boolean(focusNotesTreeEnabled),
      flatNotes: laneNotesAll.map(n => ({
        path: n.path,
        title: n.title || n.path.split('/').pop() || '',
        date: n.date || '',
        checked: selectedPaths.has(n.path),
      })),
      treeGroups: buildFocusNotesTreeData(laneNotesAll),
      tagBank: { groups: allGroups, majors: allMajors, topics: allTopics },
      visibleCards: visibleNotes.map((n) => {
        const linkedBlocks = (typeof getPlannerEventsForNote === 'function' && n.id)
          ? getPlannerEventsForNote(n.id)
          : [];
        const tags: Array<{ label: string; kind: 'group' | 'major' | 'topic'; bg?: string; text?: string }> = [
          ...(n.group_tags || []).map(lbl => ({ label: lbl, kind: 'group' as const })),
          ...(n.major_topic_tags || []).map(lbl => ({ label: lbl, kind: 'major' as const })),
          ...(n.topic_tags || []).map((lbl) => {
            const tc = colorForGroup(lbl);
            return { label: lbl, kind: 'topic' as const, bg: tc.bg, text: tc.text };
          }),
        ];
        return {
          path: n.path,
          title: n.title || n.path.split('/').pop() || '',
          date: n.date || '',
          previewDomId: `${pathToId(n.path)}-preview`,
          isCollapsed: focusCollapsedNotes.has(n.path),
          tags,
          plannerBlocks: linkedBlocks.map(ev => ({
            type: ev.type || '',
            date: ev.date || '',
            startTime: ev.startTime || '',
            endTime: ev.endTime || '',
            isPrep: ev.type === 'prep',
            isSeries: Boolean(ev.recurrenceId),
          })),
        };
      }),
      callbacks: {
        onBackToBoard: () => closeLaneFocus(),
        onToggleNotesList: () => toggleFocusNotesList(),
        onToggleTagsDrawer: () => toggleFocusDrawer('tags'),
        onOpenSidePane: (mode) => openFocusSidePane(mode),
        onCloseSidePane: () => closeFocusSidePane(),
        onOpenPip: () => openFocusPipMode(),
        onToggleFullScreen: () => toggleFocusFullScreen(),
        onToggleNoteSelection: (path) => void focusNoteToggle(path),
        onToggleTreeNode: (nodeType, value) => void focusToggleTreeNode(nodeType, value),
        onLabelContextMenu: (e, nodeType, value) => onLabelNavContextMenu(e?.nativeEvent || (e as unknown as Event), nodeType, value),
        onToggleCardCollapse: (e, path) => toggleFocusNoteCard(e?.nativeEvent || (e as unknown as MouseEvent), path),
        onEditNote: (path) => openNoteOverlayInEditMode(path),
        onOpenNoteFromBloc: (path) => openNoteOverlay(path, null, null, false, null, { collapseMetadata: true, fromBloc: true }),
        onCardContextMenu: (e, path) => onNoteCardContextMenu(e?.nativeEvent || (e as unknown as Event), path),
      },
    };
    syncNotesBoardWithFlush(viewState);

    wireFocusPreviewTodoClicks();
    initFocusTreeEvents();
    board.querySelectorAll<HTMLElement>('.fl-tagbank-chip').forEach(chip => {
      chip.addEventListener('dragstart', focusTagDragStart);
    });
    board.querySelectorAll<HTMLElement>('.fl-note-tags-area').forEach(zone => {
      zone.addEventListener('dragover',  focusTagDropOver);
      zone.addEventListener('dragleave', focusTagDropLeave);
      zone.addEventListener('drop',      focusTagDrop);
    });
    board.querySelectorAll<HTMLElement>('.fl-note-card').forEach(card => {
      card.addEventListener('dragover',  focusTagDropOver);
      card.addEventListener('dragleave', focusTagDropLeave);
      card.addEventListener('drop',      focusTagDrop);
    });
    await loadFocusNoteContents(visibleNotes);
    setTimeout(adjustTagButtonAnimation, 60);
    return;
  }
}

async function loadFocusNoteContents(notes: FocusNoteEntry[]): Promise<void> {
  for (const n of notes) {
    const el = getFocusNotePreviewElement(n.path);
    if (!el) continue;
    try {
      let mainHTML: string;
      let previewData: FocusPreviewData | undefined;
      let summaryHTML = '';
      if (focusNoteCache[n.path]?.mainHTML != null) {
        mainHTML = focusNoteCache[n.path].mainHTML || '';
        summaryHTML = focusNoteCache[n.path].summaryHTML || '';
        previewData = focusNoteCache[n.path].previewData || extractNotePreviewData(mainHTML || '');
      } else {
        const rawHtml = await StorageAPI.readNoteContent(n.path);
        const parsed = parseNoteHTML(rawHtml);
        summaryHTML = parsed.summary || '';
        mainHTML = parsed.mainHTML || `<p><em style="color:#aaa">${escH(t('focus.emptyNote'))}</em></p>`;
        if (typeof resolveNoteImages === 'function') {
          mainHTML = await resolveNoteImages(mainHTML);
          if (summaryHTML) summaryHTML = await resolveNoteImages(summaryHTML);
        }
        previewData = extractNotePreviewData(mainHTML || '');
        focusNoteCache[n.path] = { html: rawHtml, mainHTML, summaryHTML, previewData };
      }
      notePreviewCache[n.path] = previewData || { text: '', highlights: [] };
      if (el.isConnected) {
        const highlightHTML = buildNoteHighlightSectionHTML(previewData?.highlights || [], { compact: false });
        const summaryBlock = summaryHTML ? `<div class="fl-note-summary" style="font-style:italic;color:var(--text);margin-bottom:0.75rem;padding:0.5rem 0.75rem;background:var(--card-bg-alt);border-left:3px solid var(--accent);border-radius:var(--radius-sm);">${summaryHTML}</div>` : '';
        el.innerHTML = `${summaryBlock}${highlightHTML}${mainHTML}`;
      }
    } catch {
      if (el.isConnected) el.innerHTML = `<em style="color:#b91c1c;font-size:var(--font-size-small)">${escH(t('focus.couldNotLoadNote'))}</em>`;
    }
  }
}

function wireFocusPreviewTodoClicks(): void {
  const board = getSwimlaneBoardElement();
  if (!board || board.dataset.focusTodoClicksBound === '1') return;
  board.dataset.focusTodoClicksBound = '1';
  board.addEventListener('click', (e: Event) => {
    const target = e.target as Element | null;
    const marker = target?.closest('.note-todo[data-todo-id]');
    if (!marker || !marker.closest('.fl-note-preview')) return;
    const todoId = marker.getAttribute('data-todo-id');
    if (!todoId || typeof openTodoFromMarker !== 'function') return;
    e.preventDefault();
    e.stopPropagation();
    openTodoFromMarker(todoId);
  });
}

function adjustTagButtonAnimation(): void {
  const container = getFocusContainerElement();
  if (!container) return;
  const tagsBtn = container.querySelector<HTMLElement>('.fl-topbar-btn[data-target="tags"]');
  const notesBtn = container.querySelector<HTMLElement>('.fl-topbar-btn[data-target="notes"]');
  if (tagsBtn) tagsBtn.style.transform = '';
  if (notesBtn) notesBtn.style.transform = '';
}
function toggleFocusNotesList(): void {
  if (getFocusSidePaneMode() === 'notes') closeFocusSidePane();
  else openFocusSidePane('notes');
}

function toggleFocusDrawer(mode: string): void {
  if (mode !== 'tags') {
    closeFocusSidePane();
    return;
  }
  if (getFocusSidePaneMode() === 'tags') closeFocusSidePane();
  else openFocusSidePane('tags');
}

let focusTreeClickTimers: Record<string, ReturnType<typeof setTimeout> | undefined> = {};
function focusTreeNodeClick(e: Event, type: string, value: string): void {
  e.stopPropagation();
  const key = type + '::' + value;
  clearTimeout(focusTreeClickTimers[key]);
  focusTreeClickTimers[key] = setTimeout(() => {
    delete focusTreeClickTimers[key];
    const summary = e.currentTarget as Element | null;
    const details = summary?.closest('details');
    if (details) details.open = !details.open;
  }, 260);
}
function focusTreeNodeDblClick(e: Event, type: string, value: string): void {
  e.stopPropagation();
  const key = type + '::' + value;
  clearTimeout(focusTreeClickTimers[key]);
  focusApplyFilter(type, value);
}
function focusApplyFilter(type: string, value: string): void {
  if (!type) return;
  activeFilter = { type: type === 'group' ? 'group' : type === 'major' ? 'major' : 'topic', value };
  try { localStorage.setItem('secretaryActiveFilter', JSON.stringify(activeFilter)); } catch {}
  toast(t('common.filterApplied', { value }));
  renderBoard();
}

async function focusToggleTreeNode(type: string, value: string): Promise<void> {
  if (!expandedLaneVal) return;
  const items = await getFilteredNotes();
  const laneNotes = getFocusLaneNotes(items, expandedLaneVal);
  if (focusSelectedPaths === null) focusSelectedPaths = new Set(laneNotes.map(n => n.path));
  const selectedPaths = focusSelectedPaths;
  const paths = laneNotes.filter(n => {
    if (type === 'group') return ((n.group_tags || [])[0] || '(Untagged)') === value;
    if (type === 'major') return ((n.major_topic_tags || [])[0] || '(Untagged)') === value;
    return ((n.topic_tags || [])[0] || '(Untagged)') === value;
  }).map(n => n.path);
  const allSelected = paths.length > 0 && paths.every(p => selectedPaths.has(p));
  if (allSelected) {
    for (const p of paths) selectedPaths.delete(p);
  } else {
    for (const p of paths) selectedPaths.add(p);
  }
  renderBoard();
}

// ═══ Focus-view note card: toggle minimize ═══
function toggleFocusNoteCard(event: MouseEvent, path: string): void {
  event.stopPropagation();
  // Always clear any pending single-click timer first
  clearTimeout(cardClickTimers['fl-' + path]);
  delete cardClickTimers['fl-' + path];
  // For double-click, let ondblclick handle it — don't toggle collapse
  if (event.detail >= 2) return;
  // Single click: debounce so it won't fire if a second click follows
  cardClickTimers['fl-' + path] = setTimeout(() => {
    delete cardClickTimers['fl-' + path];
    const card = getFocusNoteCardElement(path);
    if (!card) return;
    const body = card.querySelector('.fl-note-card-body');
    const icon = card.querySelector('.fl-note-toggle-icon');
    if (focusCollapsedNotes.has(path)) {
      focusCollapsedNotes.delete(path);
      if (body) body.classList.remove('collapsed');
      if (icon) icon.classList.remove('collapsed');
    } else {
      focusCollapsedNotes.add(path);
      if (body) body.classList.add('collapsed');
      if (icon) icon.classList.add('collapsed');
    }
  }, 260);
}

// ═══ Focus-view inline tag input ═══
function openFocusTagInput(event: Event, path: string, type: string): void {
  event.stopPropagation();
  const span = event.currentTarget as HTMLElement | null;
  const row  = span?.closest<HTMLElement>('.fl-note-tag-row');
  if (!row || !span || row.querySelector('.sl-card-tag-input')) return;
  _showInlineTagInput(row, span, path, type);
}

// Recompute button animations on resize (bind once)
if (!focusWin()._secretary_focus_resize_bound) {
  window.addEventListener('resize', () => setTimeout(() => {
    if (getFocusContainerElement()) adjustTagButtonAnimation();
  }, 80));
  focusWin()._secretary_focus_resize_bound = true;
}

// ═══ Board note card: single vs double click on header ═══
function handleCardHeaderClick(event: MouseEvent, path: string): void {
  event.stopPropagation();
  const header = event.currentTarget as HTMLElement | null;
  if (event.detail >= 2) {
    clearTimeout(cardClickTimers[path]);
    delete cardClickTimers[path];
    openNoteOverlay(path);
    return;
  }
  clearTimeout(cardClickTimers[path]);
  cardClickTimers[path] = setTimeout(() => {
    delete cardClickTimers[path];
    const card = header?.closest('.sl-card');
    if (!card) return;
    const body = card.querySelector<HTMLElement>('.sl-card-body');
    const icon = card.querySelector('.sl-card-toggle-icon');
    if (collapsedCards.has(path)) {
      collapsedCards.delete(path);
      if (body) body.style.display = '';
      if (icon) icon.classList.remove('collapsed');
    } else {
      collapsedCards.add(path);
      if (body) body.style.display = 'none';
      if (icon) icon.classList.add('collapsed');
    }
    try { localStorage.setItem('secretaryCollapsedCards', JSON.stringify([...collapsedCards])); } catch {}
  }, 230);
}

function applyBoardCardPreviewData(card: HTMLElement | null, previewAreaEl: HTMLElement | null, data: FocusPreviewData | null): void {
  if (!card || !previewAreaEl) return;
  const path = card.dataset.path || previewAreaEl.dataset.path;
  const n = path ? getNoteByPath(path) : null;
  const highlightsContainer = previewAreaEl.querySelector<HTMLElement>('.sl-card-highlights-container');
  const previewTextEl = previewAreaEl.querySelector<HTMLElement>('.sl-card-preview-text');

  if (n && n.summary) {
    if (highlightsContainer) highlightsContainer.innerHTML = '';
    if (previewTextEl) {
      previewTextEl.innerHTML = sanitizeUntrustedHtml(n.summary);
      previewTextEl.style.fontStyle = 'italic';
      previewTextEl.style.color = 'var(--text)';
    }
    const plainTextSummary = typeof htmlToPlainText === 'function' ? htmlToPlainText(n.summary) : n.summary;
    card.title = plainTextSummary ? t('board.openNoteWithSummary', { summary: plainTextSummary }) : t('board.openNoteAction');
    return;
  }

  const hasHighlights = !!(data?.highlights && data.highlights.length);
  if (highlightsContainer) {
    highlightsContainer.innerHTML = hasHighlights && data?.highlights ? buildNoteHighlightSectionHTML(data.highlights, { compact: true, showAll: false }) : '';
  }
  const previewFallback = data?.text || n?.preview || '';
  if (previewTextEl) {
    previewTextEl.textContent = previewFallback;
    previewTextEl.style.fontStyle = '';
    previewTextEl.style.color = '';
  }
  if (card) {
    const plainTextSummary = typeof htmlToPlainText === 'function' ? htmlToPlainText(previewFallback) : previewFallback;
    card.title = plainTextSummary ? t('board.openNoteWithSummary', { summary: plainTextSummary }) : t('board.openNoteAction');
  }
}

// ═══ Board note card: inline +tag ═══
function openCardTagInput(event: Event, path: string, type: string): void {
  event.stopPropagation();
  const btn = event.currentTarget as HTMLElement | null;
  const row = btn?.closest<HTMLElement>('.sl-card-tag-row');
  if (!row || !btn || row.querySelector('.sl-card-tag-input')) return;
  _showInlineTagInput(row, btn, path, type);
}

/** Shared helper: render an inline tag <input> with autocomplete before `refEl` inside `row`. */
function _showInlineTagInput(row: HTMLElement, refEl: HTMLElement, path: string, type: string): void {
  const listId = 'sl-tag-list-' + type + '-' + Date.now();
  const list   = document.createElement('datalist');
  list.id      = listId;
  knownTagsForType(type).forEach(tagVal => {
    const opt = document.createElement('option');
    opt.value = tagVal;
    list.appendChild(opt);
  });
  const input = document.createElement('input');
  input.type      = 'text';
  input.className = 'sl-card-tag-input';
  input.id        = 'sl-card-tag-input-' + Date.now();
  input.name      = 'sl-card-tag-input';
  input.title     = t('focus.addTagPlaceholder') || 'Add tag';
  input.placeholder = t('focus.addTagPlaceholder');
  input.setAttribute('list', listId);
  row.insertBefore(list, refEl);
  row.insertBefore(input, refEl);
  input.focus();
  const cleanup = () => {
    if (input.parentNode) input.remove();
    if (list.parentNode)  list.remove();
  };
  input.addEventListener('keydown', async (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      const val = input.value.trim();
      cleanup();
      if (val) await addTagToNote(path, type, val);
    } else if (e.key === 'Escape') {
      cleanup();
    }
  });
  input.addEventListener('blur', () => setTimeout(cleanup, 200));
}

async function addTagToNote(path: string, type: string, tagValue: string): Promise<void> {
  try {
    const html   = await StorageAPI.readNoteContent(path);
    const parsed = parseNoteHTML(html);
    const field  = type === 'group' ? 'group_tags' : type === 'major' ? 'major_topic_tags' : 'topic_tags';
    const existing = parsed[field] || [];
    if (existing.includes(tagValue)) return;
    const changes: Record<string, unknown> & {
      group_tags: string[];
      major_topic_tags: string[];
      topic_tags: string[];
    } = {
      title:            parsed.title || '',
      date:             manifest.find(m => m.path === path)?.date || '',
      group_tags:       [...(parsed.group_tags        || [])],
      major_topic_tags: [...(parsed.major_topic_tags  || [])],
      topic_tags:       [...(parsed.topic_tags        || [])],
      extra_tags:       [...(parsed.extra_tags        || [])],
      mainHTML:         parsed.mainHTML || '',
    };
    changes[field] = [...existing, tagValue];
    const updated = applyNoteEdits(html, changes);
    await StorageAPI.writeNoteContent(path, updated);
    const entry = manifest.find(m => m.path === path);
    if (entry) changeNote(entry, { [field]: changes[field] });
    await saveManifest();
    renderFilterChips();
    toast(t('common.tagAdded', { tag: tagValue }));
    renderBoard();
  } catch(e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.couldNotSaveTag', { message: msg }));
  }
}

// ═══ Lazy card-preview loading ═══
function initCardPreviews(): void {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el   = entry.target as HTMLElement;
      const path = el.dataset.path;
      if (!path) continue;
      observer.unobserve(el);
      const cached = lruGet(previewLRUCache, path, { hitScope: 'caches', hitKey: 'previewHits', missKey: 'previewMisses' }) || notePreviewCache[path];
      if (cached != null) {
        const data: FocusPreviewData = typeof cached === 'object' ? cached : { text: cached || '', highlights: [] };
        const card = el.closest<HTMLElement>('.sl-card');
        applyBoardCardPreviewData(card, el, data);
      } else {
        void loadCardPreview(path, el);
      }
    }
  }, { rootMargin: '400px 0px' });

  const board = getSwimlaneBoardElement();
  (board ? board.querySelectorAll<HTMLElement>('.sl-card-preview-area[data-path]') : []).forEach(el => {
    const path = el.dataset.path || '';
    const cached = lruGet(previewLRUCache, path, { hitScope: 'caches', hitKey: 'previewHits', missKey: 'previewMisses' }) || notePreviewCache[path];
    if (cached != null) {
      const data: FocusPreviewData = typeof cached === 'object' ? cached : { text: cached || '', highlights: [] };
      const card = el.closest<HTMLElement>('.sl-card');
      applyBoardCardPreviewData(card, el, data);
    } else {
      observer.observe(el);
    }
  });
}

async function loadCardPreview(path: string, el: HTMLElement): Promise<void> {
  try {
    const html   = await StorageAPI.readNoteContent(path);
    const parsed = parseNoteHTML(html);
    const data   = extractNotePreviewData(parsed.mainHTML || '');
    notePreviewCache[path] = data;
    lruSet(previewLRUCache, path, data, PREVIEW_LRU_LIMIT);
    if (el.isConnected) {
      const card = el.closest<HTMLElement>('.sl-card');
      applyBoardCardPreviewData(card, el, data);
    }
  } catch {
    notePreviewCache[path] = { text: '', highlights: [] };
    lruSet(previewLRUCache, path, notePreviewCache[path], PREVIEW_LRU_LIMIT);
    if (el.isConnected) {
      const card = el.closest<HTMLElement>('.sl-card');
      applyBoardCardPreviewData(card, el, { text: '', highlights: [] });
    }
  }
}

function autoResizeFocusTextarea(ta: HTMLTextAreaElement): void {
  ta.style.height = 'auto';
  ta.style.height = Math.max(80, ta.scrollHeight) + 'px';
}

function onFocusNoteInput(path: string): void {
  const ta = getFocusNoteInlineTextarea(path);
  if (ta) { autoResizeFocusTextarea(ta); if (focusNoteCache[path]) focusNoteCache[path].md = ta.value; }
  const ind = getFocusNoteSaveIndicator(path);
  if (ind) { ind.textContent = t('common.saveIndicatorSaving'); ind.className = 'fl-save-ind fl-si-saving'; }
  clearTimeout(focusSaveTimers[path]);
  focusSaveTimers[path] = setTimeout(() => void saveFocusNote(path), 600);
}

async function saveFocusNote(path: string): Promise<void> {
  const ta  = getFocusNoteInlineTextarea(path);
  const ind = getFocusNoteSaveIndicator(path);
  const cache = focusNoteCache[path];
  if (!cache) return;
  const parsed = parseNoteHTML(cache.html);
  const entry  = manifest.find(m => m.path === path);
  const changes = {
    title:             parsed.title || entry?.title || '',
    date:              entry?.date || '',
    group_tags:        parsed.group_tags        || [],
    major_topic_tags:  parsed.major_topic_tags  || [],
    topic_tags:        parsed.topic_tags        || [],
    extra_tags:        parsed.extra_tags        || [],
    mainHTML:          ta ? ta.innerHTML : (parsed.mainHTML || ''),
  };
  try {
    const updated = applyNoteEdits(cache.html, changes);
    await StorageAPI.writeNoteContent(path, updated);
    cache.html = updated;
    if (entry) { changeNote(entry, { modified: new Date().toISOString() }); }
    await saveManifest();
    if (ind) { ind.textContent = t('common.saveIndicatorSaved'); ind.className = 'fl-save-ind fl-si-saved'; }
    setTimeout(() => { const el = getFocusNoteSaveIndicator(path); if (el) el.textContent = ''; }, 2000);
  } catch {
    if (ind) { ind.textContent = t('common.saveIndicatorError'); ind.className = 'fl-save-ind fl-si-error'; }
  }
}

function insertFocusMd(path: string, type: string): void {
  const ta = getFocusNoteInlineTextarea(path);
  if (!ta) return;
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.slice(s, e);
  const pre = ta.value.slice(0, s), post = ta.value.slice(e);
  let ins = '';
  switch(type) {
    case 'bold':   ins = `**${sel || 'text'}**`; break;
    case 'italic': ins = `*${sel || 'text'}*`;   break;
    case 'h3':     ins = `\n### ${sel || 'Heading'}\n`; break;
    case 'ul':     ins = `\n- ${sel || 'item'}`;  break;
    case 'hr':     ins = `\n---\n`;               break;
  }
  ta.value = pre + ins + post;
  const cursor = pre.length + ins.length;
  ta.setSelectionRange(cursor, cursor);
  ta.focus();
  onFocusNoteInput(path);
}

async function focusNoteToggle(path: string): Promise<void> {
  if (!focusSelectedPaths) focusSelectedPaths = new Set();
  if (focusSelectedPaths.has(path)) focusSelectedPaths.delete(path);
  else focusSelectedPaths.add(path);
  renderBoard();
}
// Tag bank DnD
function focusTagDragStart(e: DragEvent): void {
  const chip = e.currentTarget as HTMLElement | null;
  if (!e.dataTransfer || !chip) return;
  e.dataTransfer.setData('text/plain', JSON.stringify({ tag: chip.dataset.tag, tagType: chip.dataset.tagType }));
  e.dataTransfer.effectAllowed = 'copy';
}
function focusTagDropOver(e: DragEvent): void {
  if (!e.dataTransfer || !e.dataTransfer.types.includes('text/plain')) return;
  e.preventDefault();
  (e.currentTarget as HTMLElement | null)?.classList.add('fl-drop-active');
  e.dataTransfer.dropEffect = 'copy';
}
function focusTagDropLeave(e: DragEvent): void {
  (e.currentTarget as HTMLElement | null)?.classList.remove('fl-drop-active');
}
async function focusTagDrop(e: DragEvent): Promise<void> {
  e.preventDefault();
  let zone = e.currentTarget as HTMLElement | null;
  if (!zone || !e.dataTransfer) return;
  zone.classList.remove('fl-drop-active');
  let path = zone.dataset.path;
  if (!path) {
    const card = zone.closest<HTMLElement>('.fl-note-card');
    if (card) { path = card.dataset.path; zone = card; }
  }
  if (!path) return;
  try {
    const { tag, tagType } = JSON.parse(e.dataTransfer.getData('text/plain')) as { tag: string; tagType: string };
    // Ensure note is in cache
    if (!focusNoteCache[path]) {
      const html = await StorageAPI.readNoteContent(path);
      const mainHTML = parseNoteHTML(html).mainHTML || '';
      focusNoteCache[path] = { html, mainHTML };
    }
    const cache = focusNoteCache[path];
    const parsed = parseNoteHTML(cache.html);
    const entry  = manifest.find(m => m.path === path);
    const ta     = getFocusNoteInlineTextarea(path);
    const changes = {
      title:            parsed.title || entry?.title || '',
      date:             entry?.date || '',
      group_tags:       [...(parsed.group_tags        || [])],
      major_topic_tags: [...(parsed.major_topic_tags  || [])],
      topic_tags:       [...(parsed.topic_tags        || [])],
      extra_tags:       [...(parsed.extra_tags        || [])],
      mainHTML:         ta ? ta.innerHTML : (parsed.mainHTML || ''),
    };
    if      (tagType === 'group'  && !changes.group_tags.includes(tag))       changes.group_tags.push(tag);
    else if (tagType === 'major'  && !changes.major_topic_tags.includes(tag)) changes.major_topic_tags.push(tag);
    else if (tagType === 'topic'  && !changes.topic_tags.includes(tag))       changes.topic_tags.push(tag);
    else { toast(t('common.tagAlreadySet', { tag })); return; }

    const updated = applyNoteEdits(cache.html, changes);
    await StorageAPI.writeNoteContent(path, updated);
    cache.html = updated;
    if (entry) changeNote(entry, { group_tags: changes.group_tags, major_topic_tags: changes.major_topic_tags, topic_tags: changes.topic_tags, modified: new Date().toISOString() });
    await saveManifest();
    toast(t('common.tagAdded', { tag }));

    // Patch just the tags area in the DOM (avoid full re-render)
    const cardEl = getFocusNoteCardElement(path);
    if (cardEl) {
      const tagsArea = cardEl.querySelector<HTMLElement>('.fl-note-tags-display') || cardEl.querySelector<HTMLElement>('.fl-note-tags-area');
      if (tagsArea) {
        const tagSpans = [
          ...changes.group_tags.map(lbl =>       `<span class="fl-note-tag fl-nt-group">${escH(lbl)}</span>`),
          ...changes.major_topic_tags.map(lbl => `<span class="fl-note-tag fl-nt-major">${escH(lbl)}</span>`),
          ...changes.topic_tags.map(lbl =>       `<span class="fl-note-tag fl-nt-topic">${escH(lbl)}</span>`),
        ].join('');
        tagsArea.innerHTML = tagSpans + `<span class="fl-note-tag-drop">+ ${escH(t('notes.targetTag'))}</span>`;
        tagsArea.addEventListener('dragover',  focusTagDropOver);
        tagsArea.addEventListener('dragleave', focusTagDropLeave);
        tagsArea.addEventListener('drop',      focusTagDrop);
      }
    }
  } catch(err) { console.warn('Focus tag drop error', err); toast(t('common.couldNotAddTag'), true); }
}

// Apply a tag (from the tag bank) to all notes under a given tree node (group/major/topic)
async function focusApplyTagToNode(targetType: string, targetValue: string, tagValue: string, tagType: string): Promise<void> {
  if (!expandedLaneVal) return;
  const items = await getAllNotes();
  const laneNotes = getFocusLaneNotes(items, expandedLaneVal);
  const paths = laneNotes.filter(n => {
    if (targetType === 'group') return ((n.group_tags || [])[0] || '(Untagged)') === targetValue;
    if (targetType === 'major') return ((n.major_topic_tags || [])[0] || '(Untagged)') === targetValue;
    return ((n.topic_tags || [])[0] || '(Untagged)') === targetValue;
  }).map(n => n.path);
  if (!paths.length) { toast(t('focus.noNotesInNode') || 'No notes found'); return; }
  let changed = 0;
  for (const path of paths) {
    try {
      const html = await StorageAPI.readNoteContent(path);
      const parsed = parseNoteHTML(html);
      const entry = manifest.find(m => m.path === path);
      const field = tagType === 'group' ? 'group_tags' : tagType === 'major' ? 'major_topic_tags' : 'topic_tags';
      const existing = parsed[field] || [];
      if (existing.includes(tagValue)) continue;
      const changes = {
        title: parsed.title || entry?.title || '',
        date: entry?.date || '',
        group_tags: [...(parsed.group_tags || [])],
        major_topic_tags: [...(parsed.major_topic_tags || [])],
        topic_tags: [...(parsed.topic_tags || [])],
        extra_tags: [...(parsed.extra_tags || [])],
        mainHTML: parsed.mainHTML || '',
      };
      if (field === 'group_tags') changes.group_tags.push(tagValue);
      else if (field === 'major_topic_tags') changes.major_topic_tags.push(tagValue);
      else changes.topic_tags.push(tagValue);
      const updated = applyNoteEdits(html, changes);
      await StorageAPI.writeNoteContent(path, updated);
      if (entry) changeNote(entry, { group_tags: changes.group_tags, major_topic_tags: changes.major_topic_tags, topic_tags: changes.topic_tags, modified: new Date().toISOString() });
      changed++;
    } catch(err) { console.warn('focusApplyTagToNode error', err); }
  }
  if (changed) {
    await saveManifest();
    toast(t('common.tagAdded', { tag: tagValue }));
    renderBoard();
  } else {
    toast(t('common.tagAlreadySet', { tag: tagValue }));
  }
}

// ── Focus Mode Mini PiP HUD Window Controller ──
function openFocusPipMode(): void {
  focusWin().AppBridge?.focusWindow?.openPip();
}

function renderFocusPipHud(): void {
  const activeTitle = (typeof currentFocusNote !== 'undefined' && currentFocusNote?.title)
    ? currentFocusNote.title
    : ((typeof activeFocusLaneVal !== 'undefined' && activeFocusLaneVal) ? getFocusLaneTitle(activeFocusLaneVal) : '');
  startFocusPip(activeTitle || '');
}

function toggleFocusPipTimer(): void {
  toggleFocusPipRunning();
}

function closeFocusPipWindow(): void {
  stopFocusPip();
  if (focusWin().AppBridge?.windowControls?.close) {
    focusWin().AppBridge?.windowControls?.close?.();
  } else {
    window.close();
  }
}

function _triggerFocusCelebration() {
  triggerFocusPipCelebration();
}

export function installFocusModule(): void {
  focusTreeClickTimers = {};
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
    expandedLaneVal: null,
    focusModeFullScreen: false,
    focusSelectedPaths: null,
    focusNoteCache: {},
    focusSaveTimers: {},
    focusNotesListCollapsed: true,
    focusDrawerOpen: false,
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (typeof g[k] === 'undefined') g[k] = v;
    if (typeof globalThis !== 'undefined' && typeof (globalThis as unknown as Record<string, unknown>)[k] === 'undefined') {
      (globalThis as unknown as Record<string, unknown>)[k] = g[k];
    }
  }
  const exportsObj: Record<string, unknown> = {
    openLaneFocus,
    closeLaneFocus,
    toggleFocusFullScreen,
    persistFocusPaneState,
    getFocusSidePaneMode,
    openFocusSidePane,
    closeFocusSidePane,
    flushAllFocusTextareas,
    getFocusLaneNotes,
    getFocusLaneTitle,
    buildFocusNotesTreeHTML,
    initFocusTreeEvents,
    buildFocusNotesTreeData,
    renderExpandedLaneView,
    loadFocusNoteContents,
    wireFocusPreviewTodoClicks,
    adjustTagButtonAnimation,
    toggleFocusNotesList,
    toggleFocusDrawer,
    focusTreeNodeClick,
    focusTreeNodeDblClick,
    focusApplyFilter,
    focusToggleTreeNode,
    toggleFocusNoteCard,
    openFocusTagInput,
    handleCardHeaderClick,
    applyBoardCardPreviewData,
    openCardTagInput,
    _showInlineTagInput,
    addTagToNote,
    initCardPreviews,
    loadCardPreview,
    autoResizeFocusTextarea,
    onFocusNoteInput,
    saveFocusNote,
    insertFocusMd,
    focusNoteToggle,
    focusTagDragStart,
    focusTagDropOver,
    focusTagDropLeave,
    focusTagDrop,
    focusApplyTagToNode,
    openFocusPipMode,
    renderFocusPipHud,
    toggleFocusPipTimer,
    closeFocusPipWindow,
    _triggerFocusCelebration,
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

