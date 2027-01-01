// Undo and redo in the note. The browser only knows its own changes and loses text when lists, pictures or
// other parts were changed by the app, so the editor remembers its states itself.

import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { restoreLoadedImages, watchNoteImages, withoutLoadedImages } from './imagesWhileScrolling';

interface SavedPoint {
  path: number[];
  offset: number;
}

interface SavedState {
  html: string;
  from: SavedPoint | null;
  to: SavedPoint | null;
}

interface UndoHistory {
  undo: SavedState[];
  redo: SavedState[];
  current: SavedState;
  /** Whether anything was changed since the text was loaded. Formulas are drawn later, which is no step. */
  isChanged: boolean;
  typingTimer: ReturnType<typeof setTimeout> | null;
}

const MAX_STEPS = 200;
const MAX_LENGTH = 40_000_000;
const TYPING_PAUSE_MS = 1000;
const histories = new WeakMap<HTMLElement, UndoHistory>();
let isRestoring = false;

function savePoint(editorEl: HTMLElement, node: Node | null, offset: number): SavedPoint | null {
  const path: number[] = [];
  let at: Node | null = node;
  while (at && at !== editorEl) {
    const parent: Node | null = at.parentNode;
    if (!parent) return null;
    path.unshift(Array.prototype.indexOf.call(parent.childNodes, at));
    at = parent;
  }
  return at ? { path, offset } : null;
}

function readState(editorEl: HTMLElement): SavedState {
  const selection = editorWindow().getSelection();
  return {
    html: withoutLoadedImages(editorEl.innerHTML),
    from: savePoint(editorEl, selection?.anchorNode || null, selection?.anchorOffset || 0),
    to: savePoint(editorEl, selection?.focusNode || null, selection?.focusOffset || 0),
  };
}

function findPoint(editorEl: HTMLElement, point: SavedPoint): [Node, number] {
  let node: Node = editorEl;
  for (const index of point.path) {
    const child = node.childNodes[index];
    if (!child) return [node, node.childNodes.length];
    node = child;
  }
  const length = node.nodeType === Node.TEXT_NODE ? (node as Text).length : node.childNodes.length;
  return [node, Math.min(point.offset, length)];
}

/** Replaces only the blocks that differ, so that pictures do not load again and the page does not jump. */
function writeState(editorEl: HTMLElement, state: SavedState): void {
  const template = document.createElement('template');
  template.innerHTML = state.html;
  restoreLoadedImages(template.content);
  template.content.querySelectorAll('.editor-img-selected').forEach(img => img.classList.remove('editor-img-selected'));
  const wanted = Array.from(template.content.childNodes);
  const present = Array.from(editorEl.childNodes);
  let start = 0;
  while (start < wanted.length && start < present.length && present[start].isEqualNode(wanted[start])) start++;
  let end = 0;
  while (end < wanted.length - start && end < present.length - start
    && present[present.length - 1 - end].isEqualNode(wanted[wanted.length - 1 - end])) end++;
  const after = present[present.length - end] || null;
  present.slice(start, present.length - end).forEach(node => node.remove());
  wanted.slice(start, wanted.length - end).forEach(node => editorEl.insertBefore(node, after));

  editorEl.focus({ preventScroll: true });
  if (!state.from || !state.to) return;
  const from = findPoint(editorEl, state.from);
  const to = findPoint(editorEl, state.to);
  editorWindow().getSelection()?.setBaseAndExtent(from[0], from[1], to[0], to[1]);
  (from[0].nodeType === Node.TEXT_NODE ? from[0].parentElement : (from[0] as Element))?.scrollIntoView?.({ block: 'nearest' });
}

function addStep(history: UndoHistory, next: SavedState): void {
  history.undo.push(history.current);
  history.redo = [];
  history.current = next;
  let length = 0;
  for (let i = history.undo.length - 1; i >= 0; i--) {
    length += history.undo[i].html.length;
    if (history.undo.length - i > MAX_STEPS || length > MAX_LENGTH) {
      history.undo.splice(0, i + 1);
      break;
    }
  }
}

/** Saves the state before a change, so that it becomes a step of its own. */
export function saveUndoState(editorEl: HTMLElement | null): void {
  const history = editorEl && histories.get(editorEl);
  if (!history || !editorEl.isContentEditable || isRestoring) return;
  if (history.typingTimer) clearTimeout(history.typingTimer);
  history.typingTimer = null;
  const now = readState(editorEl);
  if (now.html !== history.current.html && history.isChanged) addStep(history, now);
  else if (now.from || !history.isChanged) history.current = now;
}

/** Forgets all steps. Needed when the editor gets another text, such as another note or a change from another device. */
export function resetUndo(editorEl: HTMLElement | null): void {
  const history = editorEl && histories.get(editorEl);
  if (!history) return;
  if (history.typingTimer) clearTimeout(history.typingTimer);
  histories.set(editorEl, newHistory(editorEl));
}

function newHistory(editorEl: HTMLElement): UndoHistory {
  return { undo: [], redo: [], current: readState(editorEl), isChanged: false, typingTimer: null };
}

export function undoOrRedo(editorEl: HTMLElement, isRedo: boolean): void {
  const history = histories.get(editorEl);
  if (!history) return;
  saveUndoState(editorEl);
  const state = (isRedo ? history.redo : history.undo).pop();
  if (!state) return;
  (isRedo ? history.undo : history.redo).push(history.current);
  isRestoring = true;
  try {
    writeState(editorEl, state);
    history.current = { ...state, html: withoutLoadedImages(editorEl.innerHTML) };
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  } finally {
    isRestoring = false;
  }
}

export function attachUndo(editorEl: HTMLElement): void {
  if (histories.has(editorEl)) return;
  histories.set(editorEl, newHistory(editorEl));
  watchNoteImages(editorEl);

  editorEl.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!editorEl.isContentEditable || e.isComposing) return;
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (key === 'z' || (key === 'y' && !e.metaKey))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      undoOrRedo(editorEl, key === 'y' || e.shiftKey);
      return;
    }
    // Shortcuts and keys such as Tab and Enter change more than the text, so what was typed before is a step
    if (e.metaKey || e.ctrlKey || /^(tab|enter|arrow.*|home|end)$/.test(key)) saveUndoState(editorEl);
  }, true);

  // The menu of the desktop app and of the browser
  editorEl.addEventListener('beforeinput', (e: InputEvent) => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
      e.preventDefault();
      undoOrRedo(editorEl, e.inputType === 'historyRedo');
    } else if (!/^(insertText|deleteContent(Back|For)ward|insertCompositionText)$/.test(e.inputType)) {
      saveUndoState(editorEl);
    }
  }, true);

  editorEl.addEventListener('input', (e: Event) => {
    const history = histories.get(editorEl);
    if (!history || isRestoring) return;
    history.isChanged = true;
    const { inputType, isComposing } = e as InputEvent;
    if (!/^(insertText|deleteContent(Back|For)ward|insertCompositionText)$/.test(inputType || '')) {
      saveUndoState(editorEl);
      return;
    }
    if (history.typingTimer) clearTimeout(history.typingTimer);
    history.typingTimer = setTimeout(() => { if (!isComposing) saveUndoState(editorEl); }, TYPING_PAUSE_MS);
  }, true);

}

// A click on a button of the toolbar or elsewhere in the text ends what was typed before it
listenInNoteDocuments('mousedown', () => {
  editorDocument().querySelectorAll<HTMLElement>('#edit-textarea, #edit-summary').forEach(saveUndoState);
}, true);
