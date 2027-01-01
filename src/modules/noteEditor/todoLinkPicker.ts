// The dialog that links an existing task in the text.
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { changeTodo } from '../../store/domain/todosStore';
import { getContainerElement, getMainEditorElement, getTodoLinkButtonElement } from '../../store/noteEditorHostStore';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import type { TodoLinkPickerItem } from '../../types/secretary';
import { renderInspectorPanel } from './inspector';
import { markSelection } from './noteMarkers';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { addTagPill, readTagEditor } from './tagEditor';
import { applyTodoPriorityToMarker, createTodoMarker, todoTagText, updateTodoButtonsState } from './todoMarkers';
import type { OverlayNoteRecord, OverlayTodoRecord } from './types';
import { saveUndoState } from './undo';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const todosManifest: OverlayTodoRecord[];
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function saveTodosManifest(): Promise<void>;
declare function getTodoQuadrant(todo: OverlayTodoRecord | null | undefined): string;
declare function getTodoEffectivePriority(todo: OverlayTodoRecord | null | undefined): string;
declare function isTodoWip(todo: OverlayTodoRecord | null | undefined): boolean;
declare function syncPlannerAssociationsFromNote(noteId: string, linkedIdsOrOpts?: string[] | Record<string, unknown>): Promise<void> | void;
declare function insertAtCursor(textOrEditor: HTMLElement | string | Node, text?: string): void;

let _savedTodoRange: Range | null = null;

export function showLinkTodoPicker(event?: Event): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && overlaysBridge.isTodoLinkPickerOpen?.()) {
    closeLinkTodoPicker();
    return; // second click toggles closed
  }

  const selection = editorWindow().getSelection();
  if (selection && selection.rangeCount > 0) {
    _savedTodoRange = selection.getRangeAt(0).cloneRange();
  } else {
    _savedTodoRange = null;
  }

  const evtTarget = event ? ((event.currentTarget as HTMLElement | null) || (event.target as HTMLElement | null)) : null;
  const btn = evtTarget || getTodoLinkButtonElement() || editorDocument().body;
  const rect = (btn && typeof btn.getBoundingClientRect === 'function')
    ? btn.getBoundingClientRect()
    : { bottom: 60, left: 100 };

  if (overlaysBridge && typeof overlaysBridge.openTodoLinkPicker === 'function') {
    const mappedTodos: Array<TodoLinkPickerItem & { rawTodo?: OverlayTodoRecord }> = (todosManifest || []).map((todo) => {
      const priority = getTodoEffectivePriority(todo);
      const isWip = isTodoWip(todo);
      const quadrant = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : priority;
      return {
        id: todo.id,
        title: todo.title || '',
        priority: todo.priority || priority || 'Medium',
        quadrant: quadrant || priority || 'Medium',
        isWip,
        isDone: todo.priority === 'Done',
        rawTodo: todo,
      };
    });
    overlaysBridge.openTodoLinkPicker({
      top: (rect.bottom || 60) + 4,
      left: rect.left || 100,
      todos: mappedTodos,
      onSelectTodo: (rawTodo: TodoLinkPickerItem['rawTodo']) => insertLinkedTodo(rawTodo as OverlayTodoRecord),
      onClose: () => closeLinkTodoPicker(),
    });
  }
}

export function closeLinkTodoPicker(): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.closeTodoLinkPicker === 'function') {
    overlaysBridge.closeTodoLinkPicker();
  }
}

export async function insertLinkedTodo(todo: OverlayTodoRecord): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  ta.focus();
  const priority = getTodoEffectivePriority(todo);
  const status = todo.status || '';
  const isRich = ta.contentEditable === 'true';

  if (isRich) {
    const selection = editorWindow().getSelection();
    const range = _savedTodoRange && ta.contains(_savedTodoRange.commonAncestorContainer) ? _savedTodoRange : editorDocument().createRange();
    if (range !== _savedTodoRange) range.selectNodeContents(ta);
    // The task keeps its own title, so it follows the selected text
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
    _savedTodoRange = null;

    saveUndoState(ta);
    const [textEl] = await markSelection(ta, todo.title || t('llm.todo'), () => {
      const created = createTodoMarker(todo.id, priority, status);
      applyTodoPriorityToMarker(created.marker, priority, '', status);
      return created;
    });
    const marker = textEl?.closest('.note-todo');
    if (marker) {
      const space = document.createTextNode('\u00A0');
      marker.after(space);
      selection?.collapse(space, 1);
    }
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const todoSyntax = `{todo:${priority}:${todo.id}${status ? `:${status}` : ''}|${todo.title || 'Todo'}}`;
    insertAtCursor(ta, todoSyntax);
    _savedTodoRange = null;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Ensure the matching TODO tag is in extra_tags
  const desiredTag = todoTagText(status === 'WIP' ? 'WIP' : priority);
  if (desiredTag) {
    const el = getContainerElement('editor-extra');
    if (el && !readTagEditor('editor-extra').includes(desiredTag)) {
      const css = 'extra-tag ' + (status === 'WIP' ? 'todo-wip' : priority === 'High' ? 'todo-high' : priority === 'Medium' ? 'todo-med' : 'todo-low');
      addTagPill(el, desiredTag, 'extra', css);
      updateTodoButtonsState();
    }
  }

  if (currentNote?.id && todo && !todo.noteId) {
    changeTodo(todo, { noteId: currentNote.id });
    if (typeof saveTodosManifest === 'function') {
      try { await saveTodosManifest(); } catch (e) {}
    }
  }

  if (typeof renderInspectorPanel === 'function') {
    renderInspectorPanel().catch(() => {});
  }

  if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
    try {
      await syncPlannerAssociationsFromNote(currentNote.id, { addedTodoId: todo.id });
      if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
    } catch (e) {
      console.warn('Could not sync planner todo association from note link', e);
    }
  }
}
