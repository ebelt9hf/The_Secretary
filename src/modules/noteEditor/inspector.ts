// The panel beside the note, with everything that belongs to it.
import { editorDocument, editorWindow, listenInNoteDocuments, listenInNoteWindows, perNote } from '../../services/noteSessions';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { changeTodo } from '../../store/domain/todosStore';
import {
  getInspectorPanelElement, getInspectorResizeHandleElement, getMainEditorElement, getOverlayMainLayoutElement,
} from '../../store/noteEditorHostStore';
import { noteInspectorStoreBridge } from '../../store/noteInspectorStore';
import type { NoteInspectorState, NoteInspectorTabId } from '../../types/secretary';
import { saveCurrentNote } from './autosave';
import { _dismissDecisionPicker } from './decisionPicker';
import { closeLinkNotePicker, getNotesSharingTags, getPastSeriesNotesForNote, openLinkNotePicker } from './linkedNotes';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { isNoteEditorViewMode, overlayWin } from './shared';
import { editorState } from './state';
import { populateTagEditor, readTagEditor } from './tagEditor';
import { patchNoteSpanInText } from './todoMarkers';
import type {
  OverlayColleagueRecord, OverlayDecisionRecord, OverlayNoteRecord, OverlayPlannerEvent, OverlaySnapshotItem,
  OverlayTodoRecord,
} from './types';
import { setOverlayViewMode, syncPreview } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const todosManifest: OverlayTodoRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare let plannerLoadState: string;
declare let activeTab: string;
declare let relatedNotesOpen: boolean;
declare let noteInspectorPaneWidth: number;
declare let decisionsList: OverlayDecisionRecord[];
declare let metadataHydrationProgress: { done?: number; total?: number; running?: boolean } | undefined;
declare const noteContentCache: Record<string, { text?: string } | undefined>;
declare const htmlLRUCache: Map<string, { text?: string }>;
declare const collaboratorsMap: Map<string, OverlayColleagueRecord> | Record<string, OverlayColleagueRecord> | undefined;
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
declare const LLMService: {
  isEnabled: () => boolean;
  generateNoteSummary?: (note: OverlayNoteRecord, noteContent: string) => Promise<string>;
} | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(d: Date): string;
declare function rebuildNoteGraphIndex(opts?: Record<string, unknown>): Promise<void>;
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void>;
declare function saveTodosManifest(): Promise<void>;
declare function changeTodoPriority(id: string, priority: string): Promise<void> | void;
declare function getPlannerEventLinkedNoteIds(ev: OverlayPlannerEvent, opts?: { includePrimary?: boolean }): string[];
declare function normalizePlannerLinkedNoteIds(ids: unknown, primaryId?: string): string[];
declare function setPlannerEventAssociatedNote(eventId: string, noteId: string, opts?: Record<string, unknown> | boolean): Promise<void> | void;
declare function extractPlannerCollaborators(ev: OverlayPlannerEvent): string[];
declare function colorForGroup(group: string): { bg: string; text: string; [key: string]: any };
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function getAllKnownCollaboratorNames(): string[];
declare function getCollaboratorDisplayName(idOrName: string): string;
declare function isUserCollaborator(name: string): boolean;
declare function getAllMetadataDecisionEntries(): OverlayDecisionRecord[];
declare function getMetadataDecisionEntriesForNote(noteOrId: OverlayNoteRecord | string): OverlayDecisionRecord[];
declare function getMetadataDecisionEntriesForMajor(major?: string | null): OverlayDecisionRecord[];
declare function searchMetadataDecisionEntries(query: string, opts?: Record<string, unknown>): OverlayDecisionRecord[];
declare function isNoteDecisionMetadataReady(note?: OverlayNoteRecord | null): boolean;
declare function getBacklinksForNote(note: OverlayNoteRecord, options?: { onComplete?: () => void }): Promise<Array<{ title?: string; path: string; date?: string }>>;
declare function getUnlinkedMentionsForNote(note: OverlayNoteRecord): Promise<Array<{ note?: OverlayNoteRecord; mNote?: OverlayNoteRecord; snippet?: string; title?: string; path?: string; date?: string }>>;
declare function unmountAiLane(): void;

export function _getInspectorPaneBounds(containerWidth: number): { minW: number; maxW: number } {
  const safeWidth = Math.max(320, Math.floor(containerWidth || 0));
  const minW = 180;
  const maxByRatio = Math.max(minW, Math.floor(safeWidth * 0.5));
  const maxByContainer = Math.max(minW, safeWidth - 140);
  const maxW = Math.max(minW, Math.min(560, maxByRatio, maxByContainer));
  return { minW: Math.min(minW, maxW), maxW };
}

export function _applyInspectorPaneWidth(): void {
  const panel = getInspectorPanelElement();
  const main = getOverlayMainLayoutElement();
  if (!panel || !main || panel.classList.contains('collapsed') || panel.style.display === 'none') return;

  const mainW = main.getBoundingClientRect().width;
  if (!mainW) return;
  const { minW, maxW } = _getInspectorPaneBounds(mainW);
  const desired = (typeof noteInspectorPaneWidth === 'number' && !isNaN(noteInspectorPaneWidth))
    ? noteInspectorPaneWidth
    : (panel.getBoundingClientRect().width || 320);
  const clamped = Math.max(minW, Math.min(maxW, desired));

  panel.style.width = `${Math.round(clamped)}px`;
  panel.style.minWidth = `${Math.round(minW)}px`;
  panel.style.maxWidth = `${Math.round(maxW)}px`;
  noteInspectorPaneWidth = Math.round(clamped);
}

/** Dragging the edge of the panel. */
const paneResize = perNote(() => ({
  dragging: false,
  mainRect: null as DOMRect | null,
  panel: null as HTMLElement | null,
  handle: null as HTMLElement | null,
}));

export function _initInspectorPaneResizeHandle(): void {
  const panel = getInspectorPanelElement();
  const main = getOverlayMainLayoutElement();
  const handle = getInspectorResizeHandleElement();
  if (!panel || !main || !handle) return;

  const st = paneResize.get();
  st.panel = panel;
  st.handle = handle;

  handle.onmousedown = (e: MouseEvent) => {
    if (!st.panel || st.panel.classList.contains('collapsed') || st.panel.style.display === 'none') return;
    st.dragging = true;
    st.mainRect = main.getBoundingClientRect();
    st.handle?.classList.add('dragging');
    editorDocument().body.classList.add('note-inspector-resizing');
    e.preventDefault();
  };

}

listenInNoteDocuments('mousemove', (e: MouseEvent) => {
  const st = paneResize.get();
  if (!st.dragging || !st.mainRect || !st.panel) return;
  const { minW, maxW } = _getInspectorPaneBounds(st.mainRect.width);
  const next = st.mainRect.right - e.clientX;
  const width = Math.max(minW, Math.min(maxW, next));
  noteInspectorPaneWidth = Math.round(width);
  st.panel.style.width = `${noteInspectorPaneWidth}px`;
  st.panel.style.minWidth = `${Math.round(minW)}px`;
  st.panel.style.maxWidth = `${Math.round(maxW)}px`;
});

listenInNoteDocuments('mouseup', () => {
  const st = paneResize.get();
  if (!st.dragging) return;
  st.dragging = false;
  if (st.handle) st.handle.classList.remove('dragging');
  editorDocument().body.classList.remove('note-inspector-resizing');
  if (typeof noteInspectorPaneWidth === 'number' && noteInspectorPaneWidth > 0) {
    try { localStorage.setItem('secretaryNoteInspectorPaneWidth', String(noteInspectorPaneWidth)); } catch (e) {}
  }
});

listenInNoteWindows('resize', () => {
  if (getInspectorPanelElement() && !paneResize.get().dragging) _applyInspectorPaneWidth();
});

export function toggleNoteInspectorCollapsed(): void {
  relatedNotesOpen = !relatedNotesOpen;
  try { localStorage.setItem('secretaryRelatedNotesOpen', relatedNotesOpen ? '1' : '0'); } catch(err) {}
  renderInspectorPanel();
}

export function expandNoteInspectorFromDrag(event: unknown): void {
  const e = event as MouseEvent;
  const panel = getInspectorPanelElement();
  if (!panel || e.button !== 0) return;
  const downX = e.clientX;
  let isMouseDown = true;
  let didDrag = false;

  const onMouseMove = (moveEvt: MouseEvent) => {
    if (!isMouseDown) return;
    const diff = downX - moveEvt.clientX;
    if (diff > 6) {
      didDrag = true;
      isMouseDown = false;
      editorWindow().removeEventListener('mousemove', onMouseMove);
      editorWindow().removeEventListener('mouseup', onMouseUp);

      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();

      const main = getOverlayMainLayoutElement();
      if (main) {
        const mainRect = main.getBoundingClientRect();
        const { minW, maxW } = _getInspectorPaneBounds(mainRect.width);
        const next = mainRect.right - moveEvt.clientX;
        const width = Math.max(minW, Math.min(maxW, next));
        noteInspectorPaneWidth = Math.round(width);
        panel.style.width = `${noteInspectorPaneWidth}px`;
        panel.style.minWidth = `${Math.round(minW)}px`;
        panel.style.maxWidth = `${Math.round(maxW)}px`;

        const st = paneResize.get();
        st.dragging = true;
        st.mainRect = mainRect;
        st.handle?.classList.add('dragging');
        editorDocument().body.classList.add('note-inspector-resizing');
      }
    }
  };

  const onMouseUp = () => {
    isMouseDown = false;
    editorWindow().removeEventListener('mousemove', onMouseMove);
    editorWindow().removeEventListener('mouseup', onMouseUp);
    if (!didDrag) {
      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();
    }
  };

  editorWindow().addEventListener('mousemove', onMouseMove);
  editorWindow().addEventListener('mouseup', onMouseUp);
}

export function openInspectorLinkNotePicker(anchorEl: HTMLElement | null): void {
  openLinkNotePicker(anchorEl);
}

export function openInspectorBlocAssocPicker(anchorEl: HTMLElement | null, eventId: string): void {
  if (!currentNote?.id || typeof plannerEvents === 'undefined') return;
  const ev = plannerEvents.find(item => item && item.id === eventId);
  if (!ev) return;
  const currentAssociated = (typeof getPlannerEventLinkedNoteIds === 'function')
    ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false })
    : [];
  openLinkNotePicker(anchorEl, {
    activeNoteId: currentNote.id,
    excludeNoteIds: [currentNote.id, ...currentAssociated],
    placeholder: t('editor.inspectorAssocPickerPlaceholder') || 'Search note to associate...',
    emptyText: t('editor.inspectorAssocPickerEmpty') || 'No note available to associate.',
    onSelect: async (noteMeta: OverlayNoteRecord) => {
      if (typeof setPlannerEventAssociatedNote !== 'function' || !noteMeta.id) return;
      await setPlannerEventAssociatedNote(ev.id, noteMeta.id, true);
      if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote?.id);
      await renderInspectorPanel();
    }
  });
}

export async function removeInspectorBlocAssocNote(eventId: string, assocId: string): Promise<void> {
  if (typeof setPlannerEventAssociatedNote !== 'function' || !currentNote?.id) return;
  await setPlannerEventAssociatedNote(eventId, assocId, false);
  if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
  await renderInspectorPanel();
}

export async function linkifyInspectorUnlinkedMention(notePath: string): Promise<void> {
  try {
    let noteText: string | undefined = (htmlLRUCache.get(notePath)?.text) || (noteContentCache[notePath]?.text);
    if (!noteText && StorageAPI && StorageAPI.readNoteContent) {
      const raw = await StorageAPI.readNoteContent(notePath) as unknown;
      noteText = typeof raw === 'string' ? raw : ((raw as { text?: string } | null)?.text || '');
    }
    if (noteText && currentNote?.title) {
      const escapeReg = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parser = new DOMParser();
      const doc = parser.parseFromString(noteText, 'text/html');
      const mainEl = doc.querySelector('main') || doc.body;

      let modified = false;
      const textNodes: Text[] = [];
      const walk = (node: Node): void => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.parentElement && !['SCRIPT', 'STYLE', 'A', 'CODE', 'PRE'].includes(node.parentElement.tagName)) {
            textNodes.push(node as Text);
          }
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          Array.from(node.childNodes).forEach(walk);
        }
      };
      walk(mainEl);

      const regex = new RegExp(`(^|[^[\\w])(${escapeReg(currentNote.title)})(?=[^\\]\\w]|$)`, 'i');
      for (const tNode of textNodes) {
        if (tNode.nodeValue && regex.test(tNode.nodeValue)) {
          tNode.nodeValue = tNode.nodeValue.replace(regex, (_match, before: string) => `${before}[[${currentNote.title}]]`);
          modified = true;
          break;
        }
      }

      if (modified) {
        const nextText = doc.documentElement.outerHTML;
        await StorageAPI.writeNoteContent(notePath, nextText);
        const cacheEntry = noteContentCache[notePath];
        if (cacheEntry) cacheEntry.text = nextText;
        toast(t('editor.mentionLinkified') || 'Mention linked successfully!');
        if (typeof rebuildNoteGraphIndex === 'function') await rebuildNoteGraphIndex();
        if (typeof renderInspectorPanel === 'function') await renderInspectorPanel();
      }
    }
  } catch (err) {
    console.warn('Could not linkify mention', err);
  }
}

export async function completeInspectorLinkedTodo(todoId: string): Promise<void> {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  changeTodoPriority(todo.id, 'Done');
  await saveTodosManifest();

  const ta = getMainEditorElement();
  if (ta) {
    const isRich = ta.contentEditable === 'true';
    if (isRich) {
      const marker = ta.querySelector(`[data-todo-id="${todo.id}"]`);
      if (marker) {
        marker.setAttribute('data-todo-priority', 'Done');
        marker.removeAttribute('data-todo-status');
        marker.classList.add('note-todo-done');
        marker.classList.remove('note-todo-wip');
      }
    } else {
      const taInput = ta as unknown as HTMLTextAreaElement;
      taInput.value = patchNoteSpanInText(taInput.value, todo.id, {
        setAttr: {
          'data-todo-priority': 'Done',
          'data-todo-original-priority': todo.originalPriority || todo.priority || '',
          'data-todo-status': todo.status || ''
        },
        addClass: 'note-todo-done'
      });
    }
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  syncPreview();
  if (typeof renderBoard === 'function') renderBoard();
  await renderInspectorPanel();
  toast(t('common.todoMarkedDone'));
}

export function updateInspectorAiSuggestionAssignee(idx: number, nextAssigneeId: string): void {
  const setAssigneeFn = overlayWin().setAiSuggestionAssignee as ((i: number, label: string) => void) | undefined;
  if (typeof setAssigneeFn !== 'function') return;
  const assigneeLabel = (typeof getColleagueLabelById === 'function')
    ? getColleagueLabelById(nextAssigneeId || '', nextAssigneeId || '')
    : (nextAssigneeId || '');
  setAssigneeFn(idx, assigneeLabel || '');
  toast(t('editor.delegationUpdatedOnProposal'));
}

export async function updateInspectorLinkedTodoOwner(todoId: string, nextOwnerId: string): Promise<void> {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  const targetOwnerId = String(nextOwnerId || '').trim() || 'me';
  if ((todo.ownerId || todo.owner || 'me') === targetOwnerId) return;
  changeTodo(todo, {
    ownerId: targetOwnerId,
    owner: (typeof getColleagueLabelById === 'function')
      ? getColleagueLabelById(targetOwnerId, targetOwnerId)
      : targetOwnerId,
    modified: formatLocalDateValue(new Date()),
  });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderBoard === 'function') renderBoard();
  toast(t('editor.todoDelegationSaved'));
}

if (typeof window !== 'undefined') {
  window._applyInspectorPaneWidth = _applyInspectorPaneWidth;
  window._initInspectorPaneResizeHandle = _initInspectorPaneResizeHandle;
  window.toggleNoteInspectorCollapsed = toggleNoteInspectorCollapsed;
  window.expandNoteInspectorFromDrag = expandNoteInspectorFromDrag;
  window.openInspectorLinkNotePicker = openInspectorLinkNotePicker;
  window.openInspectorBlocAssocPicker = openInspectorBlocAssocPicker;
  window.removeInspectorBlocAssocNote = removeInspectorBlocAssocNote;
  window.linkifyInspectorUnlinkedMention = linkifyInspectorUnlinkedMention;
  window.completeInspectorLinkedTodo = completeInspectorLinkedTodo;
  window.updateInspectorAiSuggestionAssignee = updateInspectorAiSuggestionAssignee;
  window.updateInspectorLinkedTodoOwner = updateInspectorLinkedTodoOwner;
}

export async function _buildInspectorStatePayload(currentNoteId: string | null | undefined, aiEnabled: boolean, isCollapsed: boolean): Promise<NoteInspectorState> {
  const activeTab: NoteInspectorTabId = (editorState.activeInspectorTab === 'B' || editorState.activeInspectorTab === 'C') ? editorState.activeInspectorTab : 'A';
  const payload: NoteInspectorState = {
    synced: true,
    visible: !!currentNote,
    collapsed: !!isCollapsed,
    currentNoteId: currentNoteId || '',
    activeTab,
    aiEnabled: !!aiEnabled,
    blocAssocStatus: 'empty',
    blocAssocEvents: [],
    backlinks: [],
    outgoingMentions: [],
    unlinkedMentions: [],
    pastSeriesNotes: [],
    similarNotes: [],
    showDecisionPicker: !!editorState.showDecisionPicker,
    decisionPickerQuery: editorState.decisionPickerQuery || '',
    decisionOptions: [],
    isDecisionMetadataLoading: false,
    activeDecisions: [],
    supersededDecisions: [],
    aiTodoSuggestions: [],
    linkedTodos: [],
    collaboratorGroups: [],
    knownCollaborators: [],
  };

  if (!currentNote || isCollapsed) {
    return payload;
  }

  const winManifest = overlayWin().manifest;
  const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest
    : (Array.isArray(winManifest) ? winManifest : []);

  if (activeTab === 'A') {
    if (currentNote.id) {
      if (!Array.isArray(plannerEvents) || (typeof plannerLoadState !== 'undefined' && (plannerLoadState === 'loading' || plannerLoadState === 'idle'))) {
        payload.blocAssocStatus = 'loading';
      } else {
        const curNoteId = String(currentNote.id || '').trim();
        const primaryEvents = plannerEvents
          .filter(ev => ev && String(ev.noteId || '').trim() === curNoteId)
          .sort((a, b) => {
            const d = String(a.date || '').localeCompare(String(b.date || ''));
            return d !== 0 ? d : String(a.startTime || '').localeCompare(String(b.startTime || ''));
          });
        payload.blocAssocStatus = primaryEvents.length ? 'ready' : 'empty';
        payload.blocAssocEvents = primaryEvents.map(ev => {
          const typeLabel = t(`planner.${String(ev.type || '').toLowerCase()}`) || String(ev.type || 'bloc');
          const assocIds = (typeof getPlannerEventLinkedNoteIds === 'function')
            ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false }).filter(id => String(id || '').trim() !== curNoteId)
            : [];
          return {
            id: ev.id,
            headerText: `${ev.date || ''} ${ev.startTime || ''}-${ev.endTime || ''} · ${typeLabel}`,
            associatedNotes: assocIds.map(assocId => {
              const noteMeta = curManifest.find(n => String(n?.id || '').trim() === String(assocId || '').trim());
              return { id: assocId, title: noteMeta?.title || assocId, path: noteMeta?.path || '' };
            }),
          };
        });
      }
    }

    try {
      const shownNote = currentNote;
      const backlinks = await getBacklinksForNote(shownNote, {
        onComplete: async () => {
          if (currentNote !== shownNote) return;
          const all = await getBacklinksForNote(shownNote);
          if (all.length !== backlinks.length && currentNote === shownNote) await renderInspectorPanel();
        },
      });
      payload.backlinks = backlinks.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    const ta = getMainEditorElement();
    const taArea = ta as unknown as { value?: string } | null;
    const textVal = (ta ? (ta.contentEditable === 'true' ? ta.textContent : taArea?.value) : currentNote.mainHTML) || '';
    const outgoingMatches: string[] = [];
    const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
    let match: RegExpExecArray | null;
    while ((match = wikiLinkRegex.exec(textVal)) !== null) {
      outgoingMatches.push(match[1].trim());
    }
    if (ta && ta.querySelectorAll) {
      ta.querySelectorAll('.note-link, .wiki-link, a[data-note-path], a[data-note-id]').forEach(a => {
        const id = a.getAttribute('data-note-id');
        const path = a.getAttribute('data-note-path');
        const resolved = (id ? curManifest.find(n => n.id === id) : null) || (path ? curManifest.find(n => n.path === path) : null);
        const title = resolved?.title || (a.textContent || '').replace(/^📝\s*/, '').trim();
        if (title) outgoingMatches.push(title);
      });
    }
    payload.outgoingMentions = Array.from(new Set(outgoingMatches)).map(title => {
      const found = curManifest.find(n => (n.title || '').toLowerCase() === title.toLowerCase());
      return { title, path: found?.path || null };
    });

    try {
      if (typeof getUnlinkedMentionsForNote === 'function') {
        const unlinked = await getUnlinkedMentionsForNote(currentNote);
        payload.unlinkedMentions = unlinked.map(({ note: mNote, snippet }) => ({
          title: mNote?.title || '',
          path: mNote?.path || '',
          snippet: snippet || '',
        }));
      }
    } catch (e) { console.warn('Could not compute unlinked mentions', e); }

    try {
      const pastSeries = getPastSeriesNotesForNote(currentNote);
      payload.pastSeriesNotes = pastSeries.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    try {
      const similar = getNotesSharingTags(currentNote);
      payload.similarNotes = similar.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }
  } else if (activeTab === 'B') {
    const activeMajor = (currentNote.major_topic_tags || [])[0];
    const decisionMetadataReady = (typeof isNoteDecisionMetadataReady === 'function')
      ? isNoteDecisionMetadataReady(currentNote)
      : false;
    const isDecisionMetadataLoading = !decisionMetadataReady && !!metadataHydrationProgress?.running;
    const noteDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')
      ? getMetadataDecisionEntriesForNote(currentNote)
      : [];
    const majorDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForMajor === 'function')
      ? getMetadataDecisionEntriesForMajor(activeMajor)
      : [];
    const decisionSource = (() => {
      if (!(decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')) {
        return isDecisionMetadataLoading ? [] : decisionsList;
      }
      const seen = new Set<string>();
      const merged: OverlayDecisionRecord[] = [];
      for (const d of [...noteDecisionSource, ...majorDecisionSource]) {
        const key = `${d.status || 'active'}::${d.notePath || ''}::${d.text || ''}::${d.isLinked ? '1' : '0'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(d);
      }
      return merged;
    })();

    const query = (editorState.decisionPickerQuery || '').toLowerCase().trim();
    let optionsList = decisionSource;
    if (editorState.showDecisionPicker) {
      if (decisionMetadataReady && typeof searchMetadataDecisionEntries === 'function') {
        optionsList = query
          ? searchMetadataDecisionEntries(query, { major: activeMajor })
          : (activeMajor ? getMetadataDecisionEntriesForMajor(activeMajor) : getAllMetadataDecisionEntries());
      } else if (query) {
        optionsList = decisionSource.filter(d => d.text.toLowerCase().includes(query) || (d.noteTitle || '').toLowerCase().includes(query));
      }
      payload.decisionOptions = optionsList.map(d => ({
        text: d.text || '',
        notePath: d.notePath || '',
        noteTitle: d.noteTitle || '',
        date: d.date || '',
        status: d.status || 'active',
      }));
    }

    const filterNoteOrMajor = (d: OverlayDecisionRecord, expectedStatus: string) => {
      if (d.status !== expectedStatus) return false;
      const isFromCurrentNote = (currentNote?.id && d.noteId === currentNote.id) || (currentNote?.path && d.notePath === currentNote.path);
      const hasSameMajor = (currentNote?.major_topic_tags || []).some(major =>
        (d.major_topic_tags || []).map(x => x.toLowerCase()).includes(major.toLowerCase())
      );
      return isFromCurrentNote || hasSameMajor;
    };

    payload.isDecisionMetadataLoading = isDecisionMetadataLoading;
    payload.activeDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'active'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'active' }));
    payload.supersededDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'superseded'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'superseded' }));
  } else if (activeTab === 'C') {
    const aiSuggestions = (Array.isArray(window._lastLLMSuggestions) ? window._lastLLMSuggestions : []) as Array<{ action?: string; properties?: Record<string, any> }>;
    const aiStates = (Array.isArray(window._lastLLMProposalStates) ? window._lastLLMProposalStates : []) as string[];
    payload.aiTodoSuggestions = aiSuggestions
      .map((item, idx) => ({ item, idx, state: aiStates[idx] || 'pending' }))
      .filter(entry => entry.item?.action === 'create_todo' && entry.state !== 'rejected')
      .map(({ item, idx, state }) => ({
        idx,
        title: String(item?.properties?.title || t('common.untitled') || 'Untitled').trim(),
        priority: String(item?.properties?.priority || 'Medium'),
        state,
        assignee: String(item?.properties?.assignee || ''),
      }));

    const linkedTodos = (todosManifest || [])
      .filter(todo => todo && todo.priority !== 'Done' && todo.noteId === currentNote?.id)
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    payload.linkedTodos = linkedTodos.map(todo => ({
      id: todo.id,
      title: String(todo.title || '').trim() || (t('common.untitled') || 'Untitled'),
      priority: todo.priority || 'Medium',
      owner: todo.ownerId || todo.owner || 'me',
    }));

    const knownCollaborators: string[] = typeof getAllKnownCollaboratorNames === 'function'
      ? getAllKnownCollaboratorNames()
      : (typeof collaboratorsMap !== 'undefined' && collaboratorsMap
          ? (collaboratorsMap instanceof Map ? Array.from(collaboratorsMap.keys()) : Object.keys(collaboratorsMap))
          : []);
    const knownByKey = new Map(knownCollaborators.map(name => [String(name || '').trim().toLowerCase(), name]));
    const resolveCollaboratorName = (name: string): string => {
      const clean = String(name || '').trim();
      if (!clean || isUserCollaborator(clean)) return '';
      const lower = clean.toLowerCase();
      if (knownByKey.has(lower)) return knownByKey.get(lower) || '';
      if (typeof getCollaboratorDisplayName === 'function') return getCollaboratorDisplayName(clean);
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    };

    const noteCollaborators = new Set<string>();
    (currentNote.topic_tags || []).forEach(tag => {
      const matched = resolveCollaboratorName(tag);
      if (matched) noteCollaborators.add(matched);
    });
    if (typeof plannerEvents !== 'undefined') {
      plannerEvents
        .filter(ev => ev.noteId === currentNote?.id && ((ev.type || '').toLowerCase() === 'call' || (ev.type || '').toLowerCase() === 'sync'))
        .forEach(evt => {
          if (evt.collaborators && Array.isArray(evt.collaborators)) {
            evt.collaborators.forEach(collab => {
              const matched = resolveCollaboratorName(collab);
              if (matched) noteCollaborators.add(matched);
            });
          }
        });
    }

    payload.collaboratorGroups = Array.from(noteCollaborators).map(tag => ({
      name: tag,
      tasks: (todosManifest || [])
        .filter(item => item.priority !== 'Done' && item.owner && item.owner.trim().toLowerCase() === tag.toLowerCase())
        .map(task => ({ id: task.id, title: task.title || '', priority: task.priority || 'Medium' })),
    }));
    payload.knownCollaborators = knownCollaborators
      .filter(name => !isUserCollaborator(name))
      .sort()
      .map(name => {
        const color = colorForGroup(name);
        return { name, bg: color.bg, text: color.text };
      });
  }

  return payload;
}

export async function renderInspectorPanel(): Promise<void> {
  const inspectorBridge = noteInspectorStoreBridge;
  if (!inspectorBridge || typeof inspectorBridge.syncState !== 'function') return;

  const currentNoteId = currentNote ? (currentNote.id || null) : null;
  const aiEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();

  if (typeof unmountAiLane === 'function') {
    unmountAiLane();
  }

  const isCollapsed = typeof relatedNotesOpen !== 'undefined' ? !relatedNotesOpen : true;
  const payload = await _buildInspectorStatePayload(currentNoteId, aiEnabled, isCollapsed);
  inspectorBridge.syncState(payload);
}

window.switchInspectorTab = function(tab: NoteInspectorTabId | string): void {
  editorState.activeInspectorTab = tab as NoteInspectorTabId;
  editorState.showDecisionPicker = false;
  editorState.decisionPickerQuery = '';
  editorDocument().removeEventListener('click', _dismissDecisionPicker);
  closeLinkNotePicker();
  renderInspectorPanel();
};

window.convertToSyncCall = async function(collaboratorName: string): Promise<void> {
  if (!currentNote) return;

  // 1. Pre-populate group tags in editor UI with 'Sync'
  const currentGroups = readTagEditor('editor-group') || [];
  if (!currentGroups.includes('Sync')) {
    currentGroups.push('Sync');
  }
  populateTagEditor('editor-group', currentGroups, 'group');

  // 2. Pre-populate topic tags in editor UI with collaboratorName
  const currentTopics = readTagEditor('editor-topic') || [];
  const cleanName = collaboratorName.trim().charAt(0).toUpperCase() + collaboratorName.trim().slice(1);
  if (!currentTopics.includes(cleanName)) {
    currentTopics.push(cleanName);
  }
  populateTagEditor('editor-topic', currentTopics, 'topic');

  // 3. Save the note
  await saveCurrentNote();

  // Link newly created/converted sync note to the collaborator's next scheduled sync planner event
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    const key = cleanName.trim().toLowerCase();
    const unsyncedSyncEv = plannerEvents.find(ev => {
      if ((ev.type || '').toLowerCase() !== 'sync') return false;
      if (ev.noteId) return false;
      const names = typeof extractPlannerCollaborators === 'function' ? extractPlannerCollaborators(ev) : [ev.title || ''];
      return names.some(n => n.trim().toLowerCase() === key);
    });

    if (unsyncedSyncEv && currentNote.id) {
      changePlannerEvent(unsyncedSyncEv, { noteId: currentNote.id });
      if (typeof normalizePlannerLinkedNoteIds === 'function') {
        changePlannerEvent(unsyncedSyncEv, { linkedNoteIds: normalizePlannerLinkedNoteIds([currentNote.id, ...(unsyncedSyncEv.linkedNoteIds || [])], currentNote.id) });
      }
      if (typeof savePlanner === 'function') {
        await savePlanner();
      }
      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }
    }
  }

  // 4. Update view metadata elements just in case we are in view mode
  const isViewMode = (typeof isNoteEditorViewMode === 'function' && isNoteEditorViewMode());
  if (isViewMode) {
    setOverlayViewMode(true);
  }

  // 5. Re-render the inspector panel
  await renderInspectorPanel();
};
