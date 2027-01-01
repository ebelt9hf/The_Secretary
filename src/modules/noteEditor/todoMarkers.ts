// The tasks in the text of a note.
import { editorWindow } from '../../services/noteSessions';
import { changeNote } from '../../store/domain/notesStore';
import { addTodos, changeTodo } from '../../store/domain/todosStore';
import { getContainerElement, getMainEditorElement } from '../../store/noteEditorHostStore';
import { renderInspectorPanel } from './inspector';
import { markSelection } from './noteMarkers';
import { focusEditor } from './selectedText';
import { _uiRepo, setNoteEditorUI } from './shared';
import { addTagPill, readTagEditor } from './tagEditor';
import type { OverlayNoteRecord, OverlaySnapshotItem, OverlayTodoRecord } from './types';
import { syncPreview } from './viewMode';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const todosManifest: OverlayTodoRecord[];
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
declare function formatLocalDateValue(d: Date): string;
declare function generateTodoId(): string;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function renderBoard(): void;
declare function saveTodosManifest(): Promise<void>;
declare function getTodoById(id: string): OverlayTodoRecord | null | undefined;
declare function getTodoQuadrant(todo: OverlayTodoRecord | null | undefined): string;
declare function getTodoEffectivePriority(todo: OverlayTodoRecord | null | undefined): string;
declare function cleanTaskTitleText(title: string): string;
declare function getCleanTaskTitle(todo: OverlayTodoRecord): string;
declare function changeTodoPriority(id: string, priority: string): Promise<void> | void;
declare function openTodoOverlay(id: string, priority?: string): Promise<void> | void;
declare function getNoteWorkstreamName(note: OverlayNoteRecord | null | undefined): string;
declare function encodeTagListToStorage(list: readonly string[]): string;
declare function decodeTagListFromStorage(raw: string): string[];

export function todoTagText(level: string): string | null {
  if (!level) return null;
  if (level === 'High') return 'TODO HIGH';
  if (level === 'Medium') return 'TODO MED';
  if (level === 'WIP') return 'TODO WIP';
  if (level === 'Low') return 'TODO LOW';
  return null;
}

export function getTodoMarkerState(marker: Element | null): { priority: string; status: string; rawPriority: string } {
  let rawPriority = marker?.getAttribute('data-todo-priority') || 'Medium';
  rawPriority = rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1).toLowerCase();
  if (rawPriority === 'Med') rawPriority = 'Medium';
  if (rawPriority === 'Wip') rawPriority = 'WIP';
  
  const status = marker?.getAttribute('data-todo-status') || (rawPriority === 'WIP' ? 'WIP' : '');
  const priority = rawPriority === 'WIP'
    ? (marker?.getAttribute('data-todo-base-priority') || 'Medium')
    : rawPriority;
  return { priority, status, rawPriority };
}

export async function toggleTodoPriority(level: string): Promise<void> {
  const containerId = 'editor-extra';
  const el = getContainerElement(containerId);
  if (!el) return;
  const desired = todoTagText(level);

  // If there's an active selection in the editor, wrap it as an inline todo marker
  const ta = getMainEditorElement();
  if (ta?.isContentEditable) focusEditor(ta);
  else if (ta) ta.focus();
  try {
    const isRich = ta && ta.contentEditable === 'true';
    const sel = editorWindow().getSelection();
    const taInput = ta as unknown as HTMLTextAreaElement | null;
    // In the text, a task can also start empty at the caret
    const hasSelection = isRich
      ? !!sel?.rangeCount
      : !!(taInput && taInput.selectionStart !== taInput.selectionEnd);
    if (hasSelection) {
      if (await wrapSelectionWithTodo(level)) { toast(t('common.selectionMarkedTodo', { level: level === 'WIP' ? t('todo.wip') : t(`todo.${level.toLowerCase()}`) })); return; }
    }
  } catch (e) { /* ignore selection errors */ }

  const existing = readTagEditor(containerId);
  const allTodoTags = ['TODO HIGH', 'TODO MED', 'TODO WIP', 'TODO LOW'];
  if (desired && existing.includes(desired)) {
    [...el.querySelectorAll<HTMLElement>('.tag-pill')].forEach(p => { if (p.dataset.tag === desired) p.remove(); });
    updateTodoButtonsState();
    return;
  }
  [...el.querySelectorAll<HTMLElement>('.tag-pill')].forEach(p => { if (p.dataset.tag && allTodoTags.includes(p.dataset.tag)) p.remove(); });
  const css = 'extra-tag ' + (level === 'High' ? 'todo-high' : level === 'Medium' ? 'todo-med' : level === 'WIP' ? 'todo-wip' : 'todo-low');
  if (desired) addTagPill(el, desired, 'extra', css);
  updateTodoButtonsState();
}

export function updateTodoButtonsState(): void {
  const existing = readTagEditor('editor-extra');
  setNoteEditorUI('hasTodoTag', existing.some(tg => tg.startsWith('TODO ')));
}

/** The task as it stands in the text: its label and its text. */
export function createTodoMarker(id: string, priority: string, status = ''): { marker: HTMLElement; textEl: HTMLElement } {
  const marker = document.createElement('span');
  marker.className = 'note-todo';
  marker.dataset.todoId = id;
  marker.dataset.todoPriority = priority;
  marker.dataset.importance = priority;
  if (status) marker.dataset.todoStatus = status;
  marker.setAttribute('contenteditable', 'false');

  const badge = document.createElement('span');
  badge.className = `note-todo-badge imp-${priority.toLowerCase()}`;
  badge.setAttribute('contenteditable', 'false');
  badge.title = t('editor.importanceTitle', { level: priority });
  badge.textContent = `⚡ ${status === 'WIP' ? 'WIP' : priority.toUpperCase()}`;

  const textEl = document.createElement('span');
  textEl.className = 'note-todo-text';
  textEl.setAttribute('contenteditable', 'true');
  marker.append(badge, ' ', textEl);
  return { marker, textEl };
}

export async function wrapSelectionWithTodo(level: string): Promise<boolean> {
  const ta = getMainEditorElement();
  if (!ta) return false;
  const isRich = ta.contentEditable === 'true';
  const ids: string[] = [];
  let start: number | null = null;
  let end: number | null = null;

  if (!isRich) {
    const taInput = ta as unknown as HTMLTextAreaElement;
    start = taInput.selectionStart;
    end = taInput.selectionEnd;
  }

  const statusAttr = level === 'WIP' ? 'WIP' : '';
  const priorityAttr = level === 'WIP' ? 'Medium' : (level || 'Medium');
  const quadrant = priorityAttr === 'High' ? 'Q1' : priorityAttr === 'Low' ? 'Q3' : 'Q2';

  const date = formatLocalDateValue(new Date());
  const noteWs = (typeof currentNote !== 'undefined' && currentNote)
    ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
    : '';
  const addTodo = async (title: string): Promise<string> => {
    const id = generateTodoId();
    ids.push(id);
    if (typeof todosManifest === 'undefined' || !Array.isArray(todosManifest)) return id;
    addTodos({
      id,
      title,
      priority: priorityAttr,
      status: statusAttr || undefined,
      eisenhowerQuadrant: quadrant,
      owner: 'me',
      noteId: (typeof currentNote !== 'undefined' && currentNote) ? currentNote.id || '' : '',
      noteTodoMarkerId: id,
      workstream: noteWs || '',
      major_topic_tags: noteWs ? [noteWs] : [],
      context: '',
      created: date,
      modified: date,
    });
    if (typeof saveTodosManifest === 'function') await saveTodosManifest();
    return id;
  };

  if (isRich) {
    const texts = await markSelection(ta, t('todo.newTodo'), async text => {
      const { marker, textEl } = createTodoMarker(await addTodo(text), priorityAttr, statusAttr);
      marker.dataset.todoQuadrant = quadrant;
      return { marker, textEl };
    });
    if (!texts.length) return false;
    window.focusAndSelectElementContents?.(texts[texts.length - 1]);

    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    if (typeof start !== 'number' || typeof end !== 'number' || start === end) return false;
    const sel = taInput.value.slice(start, end);
    const id = await addTodo(sel);
    const todoSyntax = `{todo:${priorityAttr}:${id}${statusAttr ? `:${statusAttr}` : ''}|${sel}}`;
    const newVal = taInput.value.slice(0, start) + todoSyntax + taInput.value.slice(end);
    taInput.value = newVal;
    taInput.selectionStart = taInput.selectionEnd = start + todoSyntax.length;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ensure extra tag present
  const containerId = 'editor-extra';
  const el = getContainerElement(containerId);
  const desired = todoTagText(level);
  if (el && desired && !readTagEditor(containerId).includes(desired)) {
    const css = 'extra-tag ' + (level === 'High' ? 'todo-high' : level === 'Medium' ? 'todo-med' : level === 'WIP' ? 'todo-wip' : 'todo-low');
    addTagPill(el, desired, 'extra', css);
  }
  updateTodoButtonsState();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof syncPreview === 'function') syncPreview();

  // Directly open the interactive todo overlay modal instead of old prompt dialog
  if (ids.length === 1 && typeof openTodoOverlay === 'function') {
    setTimeout(() => {
      openTodoOverlay(ids[0]);
    }, 50);
  }

  return true;
}

export async function createTodoFromMarker(todoId: string): Promise<void> {
  try {
    if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) { 
      const msg = (typeof t === 'function') ? t('common.noNoteSelected') : 'No note selected';
      toast(msg, true); return; 
    }
    const doc = new DOMParser().parseFromString(currentNote.originalHTML || '<!doctype html><html><head></head><body></body></html>', 'text/html');
    const marker = doc.querySelector(`[data-todo-id="${todoId}"]`);
    if (!marker) { 
      const msg = (typeof t === 'function') ? t('common.markerNotFound') : 'Marker not found';
      toast(msg, true); return; 
    }
    // Title should be the selected text (inner text). Description can be supplied via data-todo-desc
    const textSpan = marker.querySelector('.note-todo-text');
    const titleText = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(marker).slice(0, 120) : ((textSpan ? textSpan.textContent : marker.textContent) || '').replace(/^todo urgency:\s*(?:High|Medium|Low|Q1|Q2|Q3|Q4|\s*)*/i, '').trim().slice(0, 120);
    const descAttr = marker.getAttribute('data-todo-desc');
    const context = (descAttr && descAttr.trim()) ? descAttr.trim() : '';
    const markerState = getTodoMarkerState(marker);
    const date = formatLocalDateValue(new Date());
    const noteWs = (typeof currentNote !== 'undefined' && currentNote)
      ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
      : '';
    // Create manifest entry — use the marker's data-todo-id as the todo id
    const todo: OverlayTodoRecord = {
      id:               todoId,
      title:            titleText || `${typeof t === 'function' ? t('todo.newShort') : 'New Todo'} ${date}`,
      priority:         markerState.priority,
      status:           markerState.status || undefined,
      owner:            'me',
      noteId:           currentNote.id || '',
      noteTodoMarkerId: todoId,
      workstream:       noteWs || '',
      major_topic_tags: noteWs ? [noteWs] : [],
      context:          context,
      created:          date,
      modified:         date,
    };
    addTodos(todo);
    await saveTodosManifest();
    renderBoard();
    // Add extra-tags meta in note HTML
    const desiredTag = todoTagText(markerState.status === 'WIP' ? 'WIP' : markerState.priority);
    let meta = doc.querySelector('meta[name="extra-tags"]');
    if (!meta) {
      meta = doc.createElement('meta');
      meta.setAttribute('name', 'extra-tags');
      doc.head.appendChild(meta);
    }
    const existing = decodeTagListFromStorage(meta.getAttribute('content') || '');
    if (desiredTag && !existing.includes(desiredTag)) existing.push(desiredTag);
    meta.setAttribute('content', encodeTagListToStorage(existing));
    const newHTML = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    await StorageAPI.writeNoteContent(currentNote.path, newHTML);
    changeNote(currentNote, {
      originalHTML: newHTML,
      mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
    });
    upsertManifest(currentNote);
    await saveManifest();
    syncPreview();
    renderBoard();
    const msg = (typeof t === 'function') ? t('common.todoCreatedWithPriority', { priority: markerState.status === 'WIP' ? t('todo.wip') : t(`todo.${markerState.priority.toLowerCase()}`) }) : 'Todo created';
    toast(msg);
  } catch (e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.createTodoFailed', { message: (e as { message?: string })?.message || String(e) }) : 'Failed to create todo';
    toast(msg, true); 
  }
}
export async function openTodoFromMarker(todoId: string): Promise<void> {
  if (_uiRepo('refactor')?.get('isProposalsOpen')) {
    return;
  }
  let todo = getTodoById(todoId);
  if (!todo) {
    await createTodoFromMarker(todoId);
    todo = getTodoById(todoId);
  }
  if (todo) {
    await openTodoOverlay(todoId);
  }
}
window.openTodoFromMarker = openTodoFromMarker;

export async function openTodoFileInModal(path: string): Promise<void> {
  try {
    const parts = path.split('/');
    if (parts.length < 3) { 
      const msg = (typeof t === 'function') ? t('common.invalidPath') : 'Invalid path';
      toast(msg, true); return; 
    }
    const priority = parts[1];
    const filename = parts.slice(2).join('/');
    await openTodoOverlay(filename, priority);
  } catch (e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.couldNotOpenTodo', { message: (e as { message?: string })?.message || String(e) }) : 'Could not open todo';
    toast(msg, true); 
  }
}

export async function markTodoDoneFromMarker(todoId: string): Promise<void> {
  try {
    if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) return;
    const todo = getTodoById(todoId);
    if (!todo) { 
      const msg = (typeof t === 'function') ? t('common.todoNotFoundManifest') : 'Todo not found in manifest';
      toast(msg, true); return; 
    }
    changeTodoPriority(todoId, 'Done');
    await saveTodosManifest();
    // Update span in the saved note
    const doc = new DOMParser().parseFromString(currentNote.originalHTML || '', 'text/html');
    const marker = doc.querySelector(`[data-todo-id="${todoId}"]`);
    if (marker) {
      marker.setAttribute('data-todo-priority', 'Done');
      marker.setAttribute('data-todo-original-priority', todo.originalPriority || todo.priority || '');
      if (todo.status === 'WIP') marker.setAttribute('data-todo-status', 'WIP');
      else marker.removeAttribute('data-todo-status');
      applyTodoPriorityToMarker(marker, 'Done', todo.originalPriority || todo.priority || '', todo.status || '');
      const newHTML = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
      await StorageAPI.writeNoteContent(currentNote.path, newHTML);
      changeNote(currentNote, {
        originalHTML: newHTML,
        mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
      });
      upsertManifest(currentNote);
      await saveManifest();
      syncPreview();
    }
    toast((typeof t === 'function') ? t('common.todoMarkedDone') : 'Todo marked done');
  } catch(e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.failed', { message: (e as { message?: string })?.message || String(e) }) : 'Failed';
    toast(msg, true); 
  }
}

// Auto-create todos for any note-todo markers present in the saved note that
// don't yet have a corresponding todo in the todos manifest. Called after a
// final save when closing the overlay.
export async function createMissingTodosForCurrentNote(): Promise<void> {
  if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) return;
  try {
    const activeHTML = getMainEditorElement()?.innerHTML || currentNote.mainHTML || currentNote.originalHTML || '';
    const doc = new DOMParser().parseFromString(`<div>${activeHTML}</div>`, 'text/html');
    const markers = doc.querySelectorAll('.note-todo[data-todo-id]');
    const newTodos: OverlayTodoRecord[] = [];
    let created = 0;
    for (const m of markers) {
      const id = m.getAttribute('data-todo-id');
      if (!id) continue;
      const title = ((typeof getTodoMarkerTitleText === 'function')
        ? getTodoMarkerTitleText(m).slice(0, 120)
        : ((typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(m.textContent || '') : (m.textContent || '').trim().slice(0, 120))) || `Todo ${formatLocalDateValue(new Date())}`;
      const descAttr = m.getAttribute('data-todo-desc');
      const context = (descAttr && descAttr.trim()) ? descAttr.trim() : ((typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(m).slice(0, 400) : (m.textContent || '').trim().slice(0, 400));
      const date = formatLocalDateValue(new Date());
      const markerState = getTodoMarkerState(m);
      
      const existing = getTodoById(id) || newTodos.find(td => td.id === id);
      if (existing) {
        let modified = false;
        if (title && existing.title !== title) {
          changeTodo(existing, { title });
          modified = true;
        }
        if (markerState.priority && existing.priority !== markerState.priority) {
          changeTodo(existing, { priority: markerState.priority });
          modified = true;
        }
        if (existing.status !== (markerState.status || undefined)) {
          changeTodo(existing, { status: markerState.status || undefined });
          modified = true;
        }
        if (modified) {
          changeTodo(existing, { modified: date });
          created++;
        }
        continue;
      }
      
      const noteWs = (typeof currentNote !== 'undefined' && currentNote)
        ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
        : '';
      const todo: OverlayTodoRecord = {
        id,
        title,
        priority: markerState.priority,
        status: markerState.status || undefined,
        owner: 'me',
        noteId: currentNote.id || '',
        noteTodoMarkerId: id,
        workstream: noteWs || '',
        major_topic_tags: noteWs ? [noteWs] : [],
        context,
        created: date,
        modified: date,
      };
      newTodos.push(todo);
      created++;
    }
    if (newTodos.length) addTodos(...newTodos);
    if (created) {
      await saveTodosManifest();
      renderBoard();
      const msg = (typeof t === 'function') ? t('common.todoCreatedFromMarkers', { count: created }) : `Created ${created} todos from markers`;
      toast(msg);
    }
  } catch (e) { console.error('createMissingTodosForCurrentNote failed', e); }
}

export function applyTodoPriorityToMarker(marker: Element | null, priority: string, originalPriority = '', status = ''): void {
  if (!marker) return;
  marker.setAttribute('data-todo-priority', priority);
  if (status === 'WIP') marker.setAttribute('data-todo-status', 'WIP');
  else if (status === 'wont_do') marker.setAttribute('data-todo-status', 'wont_do');
  else marker.removeAttribute('data-todo-status');
  if (originalPriority) marker.setAttribute('data-todo-original-priority', originalPriority);
  else marker.removeAttribute('data-todo-original-priority');
  if (priority === 'Done') marker.classList.add('note-todo-done');
  else marker.classList.remove('note-todo-done');
  if (status === 'WIP') marker.classList.add('note-todo-wip');
  else marker.classList.remove('note-todo-wip');
  if (status === 'wont_do') marker.classList.add('note-todo-wontdo');
  else marker.classList.remove('note-todo-wontdo');
  const htmlMarker = marker as HTMLElement;
  if (!htmlMarker.title) htmlMarker.title = (typeof t === 'function' ? t('common.clickToOpenTodo') : '') || 'Click to open todo';

  const impBadge = marker.querySelector<HTMLElement>('.note-todo-badge[class*="imp-"]');
  if (impBadge) {
    const impClass = (priority || 'medium').toLowerCase();
    impBadge.className = `note-todo-badge imp-${impClass}`;
    impBadge.title = t('editor.importanceTitle', { level: priority });
    impBadge.textContent = `⚡ ${status === 'WIP' ? 'WIP' : (status === 'wont_do' ? "WON'T DO" : (priority || 'MEDIUM').toUpperCase())}`;
  }
}

export function getTodoMarkerTitleText(marker: Element | null): string {
  if (!marker) return '';
  const textSpan = marker.querySelector('.note-todo-text');
  if (textSpan) {
    return (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(textSpan.textContent || '') : (textSpan.textContent || '').trim();
  }
  const clone = marker.cloneNode(true) as Element;
  clone.querySelectorAll('.note-todo-badge, .todo-urgency-label, .owner-tag, .inline-reassign-owner').forEach(el => el.remove());
  const raw = clone.textContent || '';
  return (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(raw) : raw.trim();
}
window.getTodoMarkerTitleText = getTodoMarkerTitleText;

/** Changes the text only if it differs, because the text in the note may have formats, links and mentions. */
function setTaskText(textEl: Element, title: string): void {
  const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();
  const shown = typeof cleanTaskTitleText === 'function' ? cleanTaskTitleText(textEl.textContent || '') : textEl.textContent || '';
  if (normalize(shown) !== normalize(title)) textEl.textContent = title;
}

// Update a note-todo span's text + priority inside a full note HTML string (disk)
export function updateNoteTodoMarkerInHTML(html: string, todoId: string, newText: string, newPriority?: string, originalPriority = '', status = ''): string {
  if (!todoId) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const marker = doc.querySelector(`[data-todo-id="${CSS.escape(todoId)}"]`);
  if (!marker) return html;
  if (newText) {
    const cleanText = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(newText) : newText;
    const textSpan = marker.querySelector('.note-todo-text');
    if (textSpan) setTaskText(textSpan, cleanText);
    else marker.textContent = cleanText;
  }
  if (newPriority) applyTodoPriorityToMarker(marker, newPriority, originalPriority, status);
  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
}

// Patch the opening tag of a note-todo span inside a raw markdown+html string (textarea)
export function patchNoteSpanInText(text: string, todoId: string, { setAttr = {}, addClass = '' }: { setAttr?: Record<string, string>; addClass?: string } = {}): string {
  void addClass;
  const escapedId = todoId.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const re = new RegExp(`\\{todo:([a-zA-Z]+):(${escapedId})(?::([a-zA-Z_]+))?\\|([^\\}]+)\\}`, 'g');
  return text.replace(re, (_match, priority, id, status, contentText) => {
    const nextPriority = setAttr['data-todo-priority'] || priority;
    const nextStatus = setAttr['data-todo-status'] !== undefined ? setAttr['data-todo-status'] : (status || '');
    return `{todo:${nextPriority}:${id}${nextStatus ? `:${nextStatus}` : ''}|${contentText}}`;
  });
}

// Forward-sync: refresh span text + priority in a rendered container from the manifest
export async function syncTodoMarkersFromDOM(container: HTMLElement | null): Promise<void> {
  if (!container) return;
  const markers = container.querySelectorAll<HTMLElement>('.note-todo[data-todo-id]');
  for (const m of markers) {
    const todoId = m.getAttribute('data-todo-id');
    if (!todoId) continue;
    const todo = getTodoById(todoId);
    if (!todo) continue;
    
    const cleanTitle = (typeof getCleanTaskTitle === 'function') ? getCleanTaskTitle(todo) : (todo.title || todoId);
    const textSpan = m.querySelector('.note-todo-text');
    if (textSpan) setTaskText(textSpan, cleanTitle);
    else m.textContent = cleanTitle;
    
    m.title = t('common.clickToOpenTodo');
    applyTodoPriorityToMarker(m, todo.priority || 'Medium', todo.originalPriority || '', todo.status || '');
  }
}

// Build the compact todo action bar DOM element from a HTML string
// isEditMode: true → actions operate on textarea content; false → operate on saved note
export function buildTodoActionBarEl(htmlString: string | null | undefined, isEditMode: boolean): HTMLDivElement | null {
  const tmp = new DOMParser().parseFromString('<div>' + (htmlString || '') + '</div>', 'text/html');
  const markers = tmp.querySelectorAll('.note-todo');
  if (!markers.length) return null;

  const bar = document.createElement('div');
  bar.className = 'note-todo-bar';
  const lbl = document.createElement('span');
  lbl.className = 'note-todo-bar-label';
  lbl.textContent = t('todo.actionBarLabel');
  bar.appendChild(lbl);

  markers.forEach(m => {
    const id       = m.getAttribute('data-todo-id') || '';
    // Look up live state from manifest
    const todo     = id ? getTodoById(id) : null;
    const markerState = getTodoMarkerState(m);
    const priority = todo ? getTodoEffectivePriority(todo) : markerState.priority;
    const status = todo ? todo.status || markerState.status : markerState.status;
    const isDone   = todo ? todo.priority === 'Done' : (m.classList.contains('note-todo-done') || m.getAttribute('data-todo-priority') === 'Done');
    const rawText = todo ? (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || '')) : getTodoMarkerTitleText(m);
    const text = ((typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(rawText) : (rawText || '')).slice(0, 70);
    const hasLinkedTodo = !!todo;
    const itemLabel = text || t('common.thisTodo');

    const item = document.createElement('span');
    item.className = 'note-todo-bar-item';
    item.title = hasLinkedTodo ? t('common.clickToOpenNamed', { value: itemLabel }) : t('common.clickToCreateNamed', { value: itemLabel });

    const qStr = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : priority;
    const badge = document.createElement('span');
    badge.className = `note-todo-badge p-${(isDone ? 'done' : status === 'WIP' ? 'wip' : priority).toLowerCase()}`;
    badge.textContent = isDone
      ? `${t('todo.done').toUpperCase()} · ${qStr}`
      : status === 'WIP'
        ? `${t('todo.wip')} · ${qStr}`
        : qStr;
    item.appendChild(badge);

    const textSpan = document.createElement('span');
    textSpan.textContent = text;
    item.appendChild(textSpan);

    if (isDone) {
      // nothing extra
    } else if (!hasLinkedTodo) {
      const btn = document.createElement('button');
      btn.className = 'note-todo-action-btn';
      btn.textContent = t('todo.createAction');
      btn.title = t('common.clickToCreateNamed', { value: itemLabel });
      btn.onclick = () => isEditMode ? createTodoFromMarkerEditMode(id) : createTodoFromMarker(id);
      item.appendChild(btn);
    } else {
      const btnOpen = document.createElement('button');
      btnOpen.className = 'note-todo-action-btn';
      btnOpen.textContent = t('todo.openAction');
      btnOpen.title = t('todo.openDetailsAction');
      btnOpen.onclick = () => isEditMode ? openTodoFromMarkerEditMode(id) : openTodoFromMarker(id);
      item.appendChild(btnOpen);
      const btnDone = document.createElement('button');
      btnDone.className = 'note-todo-action-btn';
      btnDone.textContent = t('todo.doneAction');
      btnDone.title = t('todo.markDoneAction');
      btnDone.onclick = () => isEditMode ? markTodoDoneFromMarkerEditMode(id) : markTodoDoneFromMarker(id);
      item.appendChild(btnDone);
    }
    bar.appendChild(item);
  });
  return bar;
}

// Edit-mode versions of the three todo actions (work on textarea content, not saved HTML)
export async function createTodoFromMarkerEditMode(todoId: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  const marker = ta.querySelector(`[data-todo-id="${todoId}"]`);
  if (!marker) { toast(t('common.markerNotFound'), true); return; }
  if (!currentNote || !currentNote.path) { toast(t('common.saveTheNoteFirst'), true); return; }
  const titleText = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(marker).slice(0, 120) : ((marker.querySelector('.note-todo-text')?.textContent || marker.textContent) || '').trim().slice(0, 120);
  const descAttr = marker.getAttribute('data-todo-desc');
  const context = (descAttr && descAttr.trim()) ? descAttr.trim() : '';
  const markerState = getTodoMarkerState(marker);
  const date = formatLocalDateValue(new Date());
  const noteWs = (typeof currentNote !== 'undefined' && currentNote)
    ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
    : '';
  const todo: OverlayTodoRecord = {
      id:               todoId,
      title:            titleText || `${t('todo.newShort')} ${date}`,
      priority:         markerState.priority,
      status:           markerState.status || undefined,
    owner:            'me',
    noteId:           currentNote.id || '',
    noteTodoMarkerId: todoId,
    workstream:       noteWs || '',
    major_topic_tags: noteWs ? [noteWs] : [],
    context:          context,
    created:          date,
    modified:         date,
  };
  if (!getTodoById(todoId)) {
    addTodos(todo);
    await saveTodosManifest();
  }
  renderBoard();
  ta.dispatchEvent(new Event('input'));
  toast(t('common.todoCreatedWithPriority', { priority: markerState.status === 'WIP' ? t('todo.wip') : t(`todo.${markerState.priority.toLowerCase()}`) }));
}

export async function openTodoFromMarkerEditMode(todoId: string): Promise<void> {
  if (_uiRepo('refactor')?.get('isProposalsOpen')) {
    return;
  }
  let todo = getTodoById(todoId);
  if (!todo) {
    await createTodoFromMarkerEditMode(todoId);
    todo = getTodoById(todoId);
  }
  if (todo) {
    await openTodoOverlay(todoId);
  }
}
window.openTodoFromMarkerEditMode = openTodoFromMarkerEditMode;

export async function markTodoDoneFromMarkerEditMode(todoId: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  const todo = getTodoById(todoId);
  if (!todo) { toast(t('common.todoNotFoundManifest'), true); return; }
  changeTodoPriority(todoId, 'Done');
  await saveTodosManifest();
  const isRich = ta.contentEditable === 'true';
  if (isRich) {
    const marker = ta.querySelector(`[data-todo-id="${todoId}"]`);
    if (marker) {
      marker.setAttribute('data-todo-priority', 'Done');
      marker.setAttribute('data-todo-original-priority', todo.originalPriority || todo.priority || '');
      marker.removeAttribute('data-todo-status');
      marker.classList.add('note-todo-done');
      marker.classList.remove('note-todo-wip');
    }
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    taInput.value = patchNoteSpanInText(taInput.value, todoId, {
      setAttr: {
        'data-todo-priority': 'Done',
        'data-todo-original-priority': todo.originalPriority || todo.priority || '',
        'data-todo-status': todo.status || ''
      },
      addClass: 'note-todo-done'
    });
  }
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  syncPreview();
  await renderInspectorPanel();
  toast(t('common.todoMarkedDone'));
}
