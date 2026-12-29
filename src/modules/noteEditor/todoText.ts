// Tasks that are typed as text, such as "[todo]" and "done".
import { patchNoteSpanInText } from './todoMarkers';
import type { OverlayTodoRecord } from './types';

declare const todosManifest: OverlayTodoRecord[];
declare function generateTodoId(): string;
declare function refreshTodoViews(): void;
declare function saveTodosManifest(): Promise<void>;
declare function getTodoById(id: string): OverlayTodoRecord | null | undefined;
declare function isUserTask(todo: OverlayTodoRecord | null | undefined): boolean;
declare function changeTodoPriority(id: string, priority: string): Promise<void> | void;
declare function updateTodoLinkedNote(todoOrId: OverlayTodoRecord | string, ...args: any[]): Promise<void> | void;
declare function isSameCollaborator(a: string, b: string): boolean;

// Helpers for normalized raw todo tags in textarea
export function normalizeRawTodoTagsInText(text: string): string {
  return text.replace(/\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi, (_match, priority: string, contentText: string) => {
    let pr = priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    return `{todo:${pr}:${id}${status ? `:${status}` : ''}|${contentText}}`;
  });
}

export function normalizeRawTodoTagsInTextAndAdjustCursor(ta: HTMLTextAreaElement | null): void {
  if (!ta) return;
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;

  let newVal = '';
  let lastIdx = 0;
  let cursorShiftStart = 0;
  let cursorShiftEnd = 0;

  const regex = /\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(val)) !== null) {
    const matchIdx = match.index;
    const matchLen = match[0].length;

    let pr = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    const replacement = `{todo:${pr}:${id}${status ? `:${status}` : ''}|${match[2]}}`;

    newVal += val.substring(lastIdx, matchIdx) + replacement;

    const diff = replacement.length - matchLen;
    if (matchIdx < start) {
      cursorShiftStart += diff;
    }
    if (matchIdx < end) {
      cursorShiftEnd += diff;
    }

    lastIdx = matchIdx + matchLen;
  }

  if (lastIdx === 0) return; // No matches found

  newVal += val.substring(lastIdx);
  ta.value = newVal;
  ta.selectionStart = start + cursorShiftStart;
  ta.selectionEnd = end + cursorShiftEnd;
}

export async function processDoneCommandsInText(text: string, taElement: HTMLTextAreaElement | null = null): Promise<void> {
  if (!text) return;
  const regex = /!done\s*(?:@([a-zA-ZÀ-ÿ0-9_-]+)\s*)?"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  let modifiedManifest = false;

  while ((match = regex.exec(text)) !== null) {
    const employee = match[1];
    const taskTitle = match[2].trim().toLowerCase();

    // Find the todo in todosManifest
    const matchedTodo = todosManifest.find(todo => {
      if (todo.priority === 'Done') return false; // already done
      const titleMatch = (todo.title || '').trim().toLowerCase() === taskTitle;
      if (!titleMatch) return false;

      if (employee) {
        return isSameCollaborator(todo.owner || '', employee);
      }
      return isUserTask(todo);
    });

    if (matchedTodo) {
      const prevPriority = matchedTodo.priority;
      const prevStatus = matchedTodo.status || '';
      changeTodoPriority(matchedTodo.id, 'Done');
      const updatedTodo = getTodoById(matchedTodo.id) || matchedTodo;

      // Update linked note if applicable
      await updateTodoLinkedNote(updatedTodo, updatedTodo.title, 'Done', updatedTodo.originalPriority || prevPriority || '', prevStatus);

      // If we have a textarea, update its content directly
      if (taElement) {
        const cursorStart = taElement.selectionStart;
        const cursorEnd = taElement.selectionEnd;
        taElement.value = patchNoteSpanInText(taElement.value, matchedTodo.noteTodoMarkerId || matchedTodo.id, {
          setAttr: {
            'data-todo-priority': 'Done',
            'data-todo-original-priority': updatedTodo.originalPriority || prevPriority || '',
            'data-todo-status': prevStatus
          }
        });
        taElement.selectionStart = cursorStart;
        taElement.selectionEnd = cursorEnd;
      }
      modifiedManifest = true;
    }
  }

  if (modifiedManifest) {
    await saveTodosManifest();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
  }
}
