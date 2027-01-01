// A right click beside a line of the text.
import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { getContainerElement, getMainEditorElement, getSummaryEditorElement } from '../../store/noteEditorHostStore';
import { isNoteEditorViewMode } from './shared';
import { editorState } from './state';
import { enterOverlayEditMode } from './viewMode';

export function getCaretRangeFromPoint(x: number, y: number): Range | null {
  if (editorDocument().caretRangeFromPoint) {
    return editorDocument().caretRangeFromPoint(x, y);
  }
  const docAny = editorDocument() as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (docAny.caretPositionFromPoint) {
    const pos = docAny.caretPositionFromPoint(x, y);
    if (pos && pos.offsetNode) {
      const range = editorDocument().createRange();
      range.setStart(pos.offsetNode, pos.offset);
      range.collapse(true);
      return range;
    }
  }
  return null;
}

export function handleEditorRowRightClick(e: MouseEvent): void {
  // Only primary mouse button (left-click), no keyboard modifiers, single click
  if (e.button !== 0 || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.detail > 1) return;

  const target = e.target as Element | null;
  if (!target) return;

  // Ignore interactive UI elements inside or above the editor
  if (target.closest('a, button, input, select, textarea, .summary-ai-btn, .fmt-btn, .img-resize-toolbar, .table-context-toolbar, .metadata-summary-proposal-box, .note-card-context-menu, .note-todo, .note-decision-wrapper, .pill-decision, .pill-mention, .pill-delegation, .note-summary-header, .note-body-header')) {
    return;
  }

  // Find target editor
  let targetEditor: HTMLElement | null = null;
  if (target.closest('#edit-summary')) {
    targetEditor = getSummaryEditorElement();
  } else if (target.closest('#refactor-proposal-preview-pane')) {
    targetEditor = getContainerElement('refactor-proposal-preview-pane');
  } else if (target.closest('#edit-textarea, .editor-page, #edit-pane-left, .edit-editor-pane, .edit-body')) {
    targetEditor = getMainEditorElement();
  }

  if (!targetEditor) return;

  // If the user clicked DIRECTLY inside the editor, let native browser contenteditable handle caret placement!
  if (targetEditor.contains(target)) {
    return;
  }

  // If in view mode, switch to edit mode first
  const isViewMode = isNoteEditorViewMode();
  if (isViewMode) {
    if (typeof enterOverlayEditMode === 'function') {
      enterOverlayEditMode();
    }
  }

  if (targetEditor.contentEditable !== 'true' && !targetEditor.isContentEditable) {
    targetEditor.setAttribute('contenteditable', 'true');
  }

  const editorRect = targetEditor.getBoundingClientRect();
  if (!editorRect.width || !editorRect.height) return;

  // User clicked in empty margin or below targetEditor
  if (e.clientY > editorRect.bottom) {
    // Clicked below editor content -> place caret at the end of editor
    e.preventDefault();
    targetEditor.focus();
    if (typeof editorState._lastFocusedEditor !== 'undefined') editorState._lastFocusedEditor = targetEditor;
    const sel = editorWindow().getSelection();
    if (sel) {
      const range = editorDocument().createRange();
      range.selectNodeContents(targetEditor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return;
  }

  const style = window.getComputedStyle(targetEditor);
  const paddingRight = parseFloat(style.paddingRight) || 16;
  const paddingLeft = parseFloat(style.paddingLeft) || 16;
  const rightEdge = editorRect.right - paddingRight;
  const leftEdge = editorRect.left + paddingLeft;

  // Clamped Y inside editor bounds
  const clampedY = Math.max(editorRect.top + 4, Math.min(editorRect.bottom - 4, e.clientY));
  const probeX = e.clientX < editorRect.left ? leftEdge + 2 : rightEdge - 2;
  const range = getCaretRangeFromPoint(probeX, clampedY);

  if (range && targetEditor.contains(range.startContainer)) {
    e.preventDefault();
    targetEditor.focus();
    if (typeof editorState._lastFocusedEditor !== 'undefined') editorState._lastFocusedEditor = targetEditor;
    const sel = editorWindow().getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }
}

listenInNoteDocuments('mousedown', handleEditorRowRightClick);
