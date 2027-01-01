// Reading and editing: switching between the two.
import { isInNoteWindow } from '../../services/noteSessions';
import { getMainEditorElement, getSummaryEditorElement, getTitleInputElement } from '../../store/noteEditorHostStore';
import { saveCurrentNote } from './autosave';
import { toggleDecision } from './decisions';
import { _applyMetadataCollapseState } from './fields';
import { openNoteOverlay } from './open';
import { formatRichText } from './richText';
import { _flushNoteEditorUI, overlayWin, setNoteEditorUI } from './shared';
import type { OverlayNoteRecord } from './types';
import { zoomEditor } from './zoom';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare let metadataCollapsed: boolean;
declare let _isFocusedMode: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function renderLatexInElement(el: Element): void;
declare function updateLLMToolbarVisibility(): void;

export function setOverlayViewMode(isView: boolean): void {
  // The rich text areas stay DOM-driven (out of step 3.4); NoteEditorOverlay, NoteEditorHeader and
  // NoteEditorToolbar render the rest from isViewMode.
  const textarea = getMainEditorElement();
  const summaryArea = getSummaryEditorElement();
  if (textarea) textarea.contentEditable = isView ? 'false' : 'true';
  if (summaryArea) summaryArea.contentEditable = isView ? 'false' : 'true';
  setNoteEditorUI('isViewMode', !!isView);
  if (typeof renderLatexInElement === 'function') {
    if (textarea) renderLatexInElement(textarea);
    if (summaryArea) renderLatexInElement(summaryArea);
  }

  setNoteEditorUI('isDeleteVisible', !!currentNote?.path);
  setNoteEditorUI('isNewWindowVisible', !!(currentNote?.id && !_isFocusedMode && !isInNoteWindow()));
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();

  // Apply metadata collapse/view state
  _applyMetadataCollapseState();
}

export function enterOverlayEditMode(): void {
  setOverlayViewMode(false);
  metadataCollapsed = false;
  _applyMetadataCollapseState();
  _flushNoteEditorUI();

  const titleInput = getTitleInputElement();
  const textarea = getMainEditorElement();

  const hasNoTitle = !currentNote || !currentNote.title || currentNote.title === t('common.untitledNote') || currentNote.title.trim() === '';
  if (hasNoTitle) {
    if (titleInput) titleInput.focus();
  } else {
    if (textarea) textarea.focus();
  }
}

export async function openNoteOverlayInEditMode(path: string): Promise<void> {
  await openNoteOverlay(path);
  setOverlayViewMode(false);
}

export function syncPreview(): void {}

export function closePreviewHighlightMenu(): void {}
export function showPreviewHighlightContextMenu(): boolean { return false; }
export function applyNotePaneSessionWidth(): void {}
export function togglePane(): void {}
export function _initNotePaneResizeHandle(): void {}

if (typeof window !== 'undefined') {
  window.togglePane = togglePane;
  window.applyNotePaneSessionWidth = applyNotePaneSessionWidth;
  window.initNotePaneResizeHandle = _initNotePaneResizeHandle;
  overlayWin().insertMd = formatRichText;
  overlayWin().saveCurrentNote = saveCurrentNote;
  overlayWin().zoomEditor = zoomEditor;
  overlayWin().toggleDecision = toggleDecision;
}
