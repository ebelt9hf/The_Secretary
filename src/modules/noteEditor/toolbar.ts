// The toolbar: which formats are active, and its two menus.
import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import {
  getContainerElement, getFormatAaButtonElement, getFormatAaPopoverElement, getInsertItemsButtonElement,
  getInsertItemsPopoverElement, getMainEditorElement, getSummaryEditorElement,
} from '../../store/noteEditorHostStore';
import type { NoteEditorFormatKey } from '../../types/secretary';
import { isSelectionInChecklist } from './checklist';
import {
  _floatingFormatToolbar, hideFloatingFormatToolbar, showFloatingFormatToolbarForSelection,
} from './floatingToolbar';
import { _getClosestTag, _isNodeWithinSelector } from './inlineFormat';
import { getNoteEditorUI, overlayWin, setNoteEditorUI } from './shared';
import { editorState } from './state';
import { attachRichTextShortcutsAndToolbar } from './typingShortcuts';

/** Publishes the active formats (`formatStates`) that NoteEditorToolbar renders as `.fmt-btn.on`. */
export function _setToolbarFormatStates(next: Partial<Record<NoteEditorFormatKey, boolean>>): void {
  const prev: Record<string, boolean | undefined> = (getNoteEditorUI('formatStates') as Record<string, boolean | undefined> | undefined) || {};
  const nextRec: Record<string, boolean | undefined> = next as Record<string, boolean | undefined>;
  const keys = new Set([...Object.keys(prev), ...Object.keys(nextRec)]);
  if ([...keys].some((key) => !!prev[key] !== !!nextRec[key])) setNoteEditorUI('formatStates', next);
}

/** Clears the pressed buttons; the 'Aa' marker stays until the next selection, as before. */
export function _clearToolbarFormatStates(): void {
  _setToolbarFormatStates({ hasActiveStyle: !!getNoteEditorUI('formatStates')?.hasActiveStyle });
}

/** The formats at the selection in the editor `ta`, or null if the selection is not in it. */
export function getActiveFormats(ta: HTMLElement): Partial<Record<NoteEditorFormatKey, boolean>> | null {
  const selection = editorWindow().getSelection();
  const anchorNode = selection?.anchorNode || null;
  const focusNode = selection?.focusNode || null;
  const inEditor = !!(selection && selection.rangeCount > 0 && anchorNode && focusNode && ta.contains(anchorNode) && ta.contains(focusNode));

  if (!inEditor) return null;

  const isCollapsed = !!selection.isCollapsed;
  const anchorBold = _isNodeWithinSelector(anchorNode, ta, 'strong, b');
  const focusBold = _isNodeWithinSelector(focusNode, ta, 'strong, b');
  const anchorItalic = _isNodeWithinSelector(anchorNode, ta, 'em, i');
  const focusItalic = _isNodeWithinSelector(focusNode, ta, 'em, i');
  const anchorUnderline = _isNodeWithinSelector(anchorNode, ta, 'u');
  const focusUnderline = _isNodeWithinSelector(focusNode, ta, 'u');
  const anchorStrike = _isNodeWithinSelector(anchorNode, ta, 'strike, s, del');
  const focusStrike = _isNodeWithinSelector(focusNode, ta, 'strike, s, del');
  const anchorCode = _isNodeWithinSelector(anchorNode, ta, 'code');
  const focusCode = _isNodeWithinSelector(focusNode, ta, 'code');
  const anchorMark = _isNodeWithinSelector(anchorNode, ta, 'mark');
  const focusMark = _isNodeWithinSelector(focusNode, ta, 'mark');

  const hasQueryCmd = typeof editorDocument().queryCommandState === 'function';
  const isBold = isCollapsed ? ((hasQueryCmd && editorDocument().queryCommandState('bold')) || anchorBold) : (anchorBold && focusBold);
  const isItalic = isCollapsed ? ((hasQueryCmd && editorDocument().queryCommandState('italic')) || anchorItalic) : (anchorItalic && focusItalic);
  const isUnderline = isCollapsed ? ((hasQueryCmd && editorDocument().queryCommandState('underline')) || anchorUnderline) : (anchorUnderline && focusUnderline);
  const isStrike = isCollapsed ? ((hasQueryCmd && editorDocument().queryCommandState('strikeThrough')) || anchorStrike) : (anchorStrike && focusStrike);


  // 2. Traverse up from anchor to check container tags
  let isH1 = false;
  let isH2 = false;
  let isH3 = false;
  let isBlockquote = false;
  const isCode = isCollapsed ? anchorCode : (anchorCode && focusCode);
  const isMark = isCollapsed ? anchorMark : (anchorMark && focusMark);
  let isUl = false;
  let isOl = false;
  const isChecklist = isSelectionInChecklist();

  const anchorH1 = _getClosestTag(anchorNode, ta, 'h1');
  const focusH1 = _getClosestTag(focusNode, ta, 'h1');
  const anchorH2 = _getClosestTag(anchorNode, ta, 'h2');
  const focusH2 = _getClosestTag(focusNode, ta, 'h2');
  const anchorH3 = _getClosestTag(anchorNode, ta, 'h3');
  const focusH3 = _getClosestTag(focusNode, ta, 'h3');
  const anchorQuote = _getClosestTag(anchorNode, ta, 'blockquote');
  const focusQuote = _getClosestTag(focusNode, ta, 'blockquote');
  const anchorUl = _getClosestTag(anchorNode, ta, 'ul');
  const focusUl = _getClosestTag(focusNode, ta, 'ul');
  const anchorOl = _getClosestTag(anchorNode, ta, 'ol');
  const focusOl = _getClosestTag(focusNode, ta, 'ol');

  isH1 = isCollapsed ? !!anchorH1 : !!anchorH1 && !!focusH1 && anchorH1 === focusH1;
  isH2 = isCollapsed ? !!anchorH2 : !!anchorH2 && !!focusH2 && anchorH2 === focusH2;
  isH3 = isCollapsed ? !!anchorH3 : !!anchorH3 && !!focusH3 && anchorH3 === focusH3;
  isBlockquote = isCollapsed ? !!anchorQuote : !!anchorQuote && !!focusQuote && anchorQuote === focusQuote;
  isUl = isCollapsed ? !!anchorUl : !!anchorUl && !!focusUl && anchorUl === focusUl;
  isOl = isCollapsed ? !!anchorOl : !!anchorOl && !!focusOl && anchorOl === focusOl;

  const hasFormatActive = isH1 || isH2 || isH3 || isBold || isItalic || isUnderline || isStrike || isCode || isMark || isBlockquote;
  return {
    bold: !!isBold,
    italic: !!isItalic,
    underline: !!isUnderline,
    strike: !!isStrike,
    h1: isH1,
    h2: isH2,
    h3: isH3,
    p: !isH1 && !isH2 && !isH3 && !isBlockquote && inEditor,
    quote: isBlockquote,
    code: !!isCode,
    highlight: !!isMark,
    ul: isUl,
    ol: isOl,
    checklist: !!isChecklist,
    hasActiveStyle: !!hasFormatActive,
  };
}
overlayWin().getActiveFormats = getActiveFormats; // FormatToolbar.tsx shows them for the editor it belongs to

/** Shows the active formats on the toolbar of the note editor. */
export function updateToolbarActiveStates(): void {
  const ta = editorState._lastFocusedEditor || getMainEditorElement();
  if (!ta) return;
  const isNoteEditor = ta.id === 'edit-textarea' || ta.id === 'edit-summary';
  const formats = isNoteEditor ? getActiveFormats(ta) : null;
  if (formats) _setToolbarFormatStates(formats);
  else _clearToolbarFormatStates();
}

// NoteEditorToolbar renders both popovers and their buttons from formatPopover and insertPopover.
export function closeFormatAaPopover(): void {
  setNoteEditorUI('formatPopover', null);
  window.PopoverManager?.close?.('format-aa-popover');
}

export function toggleFormatAaPopover(event?: Event): void {
  if (event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
  }
  const popover = getFormatAaPopoverElement();
  const btn = getFormatAaButtonElement();
  if (!popover || !btn) return;

  if (getNoteEditorUI('formatPopover')) {
    closeFormatAaPopover();
    return;
  }

  // Position popover directly below the 'Aa' button
  const rect = btn.getBoundingClientRect();
  setNoteEditorUI('formatPopover', { top: rect.bottom + 6, left: Math.max(12, rect.left) });

  if (window.PopoverManager) {
    window.PopoverManager.register('format-aa-popover', popover, {
      ignoreElements: [btn],
      onClose: () => closeFormatAaPopover()
    });
  }

  if (typeof updateToolbarActiveStates === 'function') {
    updateToolbarActiveStates();
  }
}

if (typeof window !== 'undefined') {
  overlayWin().toggleFormatAaPopover = toggleFormatAaPopover;
}

export function toggleInsertItemsPopover(event?: Event): void {
  if (event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
  }
  const popover = getInsertItemsPopoverElement();
  const btn = getInsertItemsButtonElement();
  if (!popover || !btn) return;

  if (getNoteEditorUI('insertPopover')) {
    closeInsertItemsPopover();
    return;
  }

  // Close format Aa popover if open
  closeFormatAaPopover();

  // Position popover directly below the 'Insert' button
  const rect = btn.getBoundingClientRect();
  const popoverWidth = 270;
  const left = Math.min(editorWindow().innerWidth - popoverWidth - 12, Math.max(12, rect.left));
  setNoteEditorUI('insertPopover', { top: rect.bottom + 6, left });

  if (window.PopoverManager) {
    window.PopoverManager.register('insert-items-popover', popover, {
      ignoreElements: [btn],
      onClose: () => {
        closeInsertItemsPopover();
      }
    });
  }
}

export function closeInsertItemsPopover(): void {
  setNoteEditorUI('insertPopover', null);
  if (window.PopoverManager && typeof window.PopoverManager.close === 'function') {
    window.PopoverManager.close('insert-items-popover');
  }
}

if (typeof window !== 'undefined') {
  overlayWin().toggleInsertItemsPopover = toggleInsertItemsPopover;
  overlayWin().closeInsertItemsPopover = closeInsertItemsPopover;
}

// NoteEditorToolbar disables the task menu, H3, link, table and checklist buttons in the summary.
export function updateToolbarForFocusedElement(focusedEl: Element | null): void {
  setNoteEditorUI('isSummaryFocused', !!focusedEl && focusedEl.id === 'edit-summary');
}

listenInNoteDocuments('selectionchange', () => {
  const selection = editorWindow().getSelection();
  const anchorNode = selection?.anchorNode || null;
  const ta = getMainEditorElement();
  const summary = getSummaryEditorElement();
  const wsSummary = getContainerElement('ws-dossier-summary');
  const scratchEditor = getContainerElement('scratchpad-modal-editor');
  const refactorEditor = getContainerElement('refactor-proposal-preview-pane');

  if (ta && anchorNode && ta.contains(anchorNode)) {
    editorState._lastFocusedEditor = ta;
    updateToolbarForFocusedElement(ta);
    updateToolbarActiveStates();
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(ta);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (summary && anchorNode && summary.contains(anchorNode)) {
    editorState._lastFocusedEditor = summary;
    updateToolbarForFocusedElement(summary);
    updateToolbarActiveStates();
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(summary);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (wsSummary && anchorNode && wsSummary.contains(anchorNode)) {
    editorState._lastFocusedEditor = wsSummary;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(wsSummary);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (scratchEditor && anchorNode && scratchEditor.contains(anchorNode)) {
    editorState._lastFocusedEditor = scratchEditor;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(scratchEditor);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (refactorEditor && anchorNode && refactorEditor.contains(anchorNode)) {
    editorState._lastFocusedEditor = refactorEditor;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(refactorEditor);
    } else {
      hideFloatingFormatToolbar();
    }
  } else {
    // Selection outside any editor
    const activeEl = editorDocument().activeElement;
    if (!_floatingFormatToolbar || (!_floatingFormatToolbar.contains(activeEl) && !_floatingFormatToolbar.contains(anchorNode))) {
      hideFloatingFormatToolbar();
    }
  }
});

// Focus listeners
const _toolbarFocusListenerElements = new WeakSet<HTMLElement>();
(function() {
  const setupFocusListeners = (): void => {
    if (typeof document === 'undefined') return;
    const ta = getMainEditorElement();
    const summary = getSummaryEditorElement();
    if (ta) {
      if (!_toolbarFocusListenerElements.has(ta)) {
        _toolbarFocusListenerElements.add(ta);
        ta.addEventListener('focus', () => {
          editorState._lastFocusedEditor = ta;
          updateToolbarForFocusedElement(ta);
          updateToolbarActiveStates();
        });
        ta.addEventListener('keyup', () => updateToolbarActiveStates());
        ta.addEventListener('mouseup', () => updateToolbarActiveStates());
        ta.addEventListener('blur', () => {
          _clearToolbarFormatStates();
        }, true);
        attachRichTextShortcutsAndToolbar(ta);
      }
    }
    if (summary) {
      if (!_toolbarFocusListenerElements.has(summary)) {
        _toolbarFocusListenerElements.add(summary);
        summary.addEventListener('focus', () => {
          editorState._lastFocusedEditor = summary;
          updateToolbarForFocusedElement(summary);
          updateToolbarActiveStates();
        });
        summary.addEventListener('keyup', () => updateToolbarActiveStates());
        summary.addEventListener('mouseup', () => updateToolbarActiveStates());
        summary.addEventListener('blur', () => {
          _clearToolbarFormatStates();
        }, true);
        attachRichTextShortcutsAndToolbar(summary);
      }
    }
  };
  
  // Set them up initially and whenever note is opened
  setTimeout(setupFocusListeners, 100);
  overlayWin()._setupEditorToolbarFocusListeners = setupFocusListeners;
})();
