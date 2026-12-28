// Connects the elements of the editor with their actions.
import {
  getContainerElement, getDateInputElement, getMainEditorElement, getNoteEditOverlayElement, getSummaryEditorElement,
  getTitleInputElement,
} from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { _updateMetaTitlePreview, scheduleEditorInputRefresh, updateTitleRenameHint } from './fields';
import { showInlineCollaboratorSelector } from './inlineTodoFields';
import { handleEditorKeydown, handleRichEditorKeydown } from './keyboard';
import { openExternalLink, openNoteFromLink } from './links';
import { openMathFormulaEditor } from './mathEditor';
import { isNoteEditorViewMode, overlayWin } from './shared';
import { openTodoFromMarkerEditMode } from './todoMarkers';
import { enterOverlayEditMode } from './viewMode';

declare let _isFocusedMode: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function handleDecisionClick(el: Element, e?: Event): void;
declare function handleImagePaste(e: ClipboardEvent, editorEl?: HTMLElement): void;
declare function handleImageDrop(e: DragEvent, editorEl?: HTMLElement): void;
declare function handleImageClickForResize(e: MouseEvent, editorEl?: HTMLElement): void;
declare function hideResizeToolbar(): void;
declare function handleTableContext(e: Event, editorEl?: HTMLElement): void;
declare function hideTableToolbar(): void;
declare function handleEditorAutocomplete(e: Event, editorEl?: HTMLElement): void;
declare function handleAutocompleteKeydown(e: KeyboardEvent, editorEl?: HTMLElement): boolean | void;
declare function closeAutocomplete(e?: Event): void;

/**
 * Bind Note Editor DOM event listeners idempotently across both classic HTML templates
 * and React-portaled NoteEditorOverlay mounts.
 */
export function bindNoteEditorDomEvents(): void {
  if (typeof document === 'undefined') return;

  const overlay = getNoteEditOverlayElement();
  if (overlay && overlay.dataset.noteEditorBound !== '1') {
    overlay.dataset.noteEditorBound = '1';
    overlay.addEventListener('paste', (e: ClipboardEvent) => { if (typeof handleImagePaste === 'function') handleImagePaste(e); });
  }

  const titleInput = getTitleInputElement();
  if (titleInput && titleInput.dataset.noteEditorBound !== '1') {
    titleInput.dataset.noteEditorBound = '1';
    titleInput.addEventListener('input', () => {
      scheduleAutoSave();
      updateTitleRenameHint();
      if (_isFocusedMode) {
        const val = getTitleInputElement()?.value?.trim();
        document.title = (val || (typeof t === 'function' ? t('common.untitled') : 'Untitled')) + ' — ' + (typeof t === 'function' ? t('app.name') : 'Secretary');
      }
    });
  }

  const dateInput = getDateInputElement();
  if (dateInput && dateInput.dataset.noteEditorBound !== '1') {
    dateInput.dataset.noteEditorBound = '1';
    dateInput.addEventListener('input', () => {
      scheduleAutoSave();
      _updateMetaTitlePreview();
    });
  }

  const nnContent = getContainerElement('nn-content');
  if (nnContent && nnContent.dataset.noteEditorBound !== '1') {
    nnContent.dataset.noteEditorBound = '1';
    nnContent.addEventListener('paste', (e: ClipboardEvent) => { if (typeof handleImagePaste === 'function') handleImagePaste(e); });
    nnContent.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    nnContent.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    nnContent.addEventListener('keyup', (e: KeyboardEvent) => {
      if (typeof handleEditorAutocomplete === 'function') handleEditorAutocomplete(e);
    });
    nnContent.addEventListener('click', (e: MouseEvent) => {
      if (typeof closeAutocomplete === 'function') closeAutocomplete(e);
    });
    nnContent.addEventListener('keydown', (e: KeyboardEvent) => {
      if (typeof handleAutocompleteKeydown === 'function' && handleAutocompleteKeydown(e)) {
        return;
      }
    });
  }

  const summaryEl = getSummaryEditorElement();
  if (summaryEl && summaryEl.dataset.noteEditorBound !== '1') {
    summaryEl.dataset.noteEditorBound = '1';
    summaryEl.addEventListener('click', (e: MouseEvent) => { if (typeof handleImageClickForResize === 'function') handleImageClickForResize(e); });
    summaryEl.addEventListener('input', () => { scheduleEditorInputRefresh(); scheduleAutoSave(); });
    summaryEl.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    summaryEl.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    summaryEl.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const linkEl = target.closest('a, .wiki-link, .note-link');
      if (linkEl) {
        const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
        if (isNoteLink) {
          e.preventDefault();
          e.stopPropagation();
          openNoteFromLink(linkEl);
          return;
        }
        const href = linkEl.getAttribute('href');
        if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            openExternalLink(href);
            return;
          }
        }
      }

      const mathMarker = target.closest('.note-math, .note-math-block');
      if (mathMarker) {
        const isView = isNoteEditorViewMode();
        if (!isView) {
          e.stopPropagation();
          e.preventDefault();
          openMathFormulaEditor(mathMarker, getSummaryEditorElement());
          return;
        }
      }

      const isViewMode = isNoteEditorViewMode();
      if (isViewMode) {
        if (target.closest('a, .note-todo, button')) return;
        enterOverlayEditMode();
      }
    });
  }

  const ta = getMainEditorElement();
  if (ta && ta.dataset.noteEditorBound !== '1') {
    ta.dataset.noteEditorBound = '1';
    ta.addEventListener('click', (e: MouseEvent) => { if (typeof handleImageClickForResize === 'function') handleImageClickForResize(e); });
    ta.addEventListener('input', () => { scheduleEditorInputRefresh(); scheduleAutoSave(); });
    ta.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    ta.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    ta.addEventListener('keydown', (e: KeyboardEvent) => { if (typeof handleEditorKeydown === 'function') handleEditorKeydown(e); });
    ta.addEventListener('keydown', (e: KeyboardEvent) => { if (typeof handleRichEditorKeydown === 'function') handleRichEditorKeydown(e); });
    ta.addEventListener('keyup', (e: KeyboardEvent) => {
      if (typeof handleEditorAutocomplete === 'function') handleEditorAutocomplete(e);
      if (typeof handleTableContext === 'function') handleTableContext(e);
    });
    ta.addEventListener('click', (e: MouseEvent) => {
      if (typeof closeAutocomplete === 'function') closeAutocomplete(e);
      if (typeof handleTableContext === 'function') handleTableContext(e);

      const target = e.target as Element | null;
      if (!target) return;

      const linkEl = target.closest('a, .wiki-link, .note-link');
      if (linkEl) {
        const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
        if (isNoteLink) {
          e.preventDefault();
          e.stopPropagation();
          openNoteFromLink(linkEl);
          return;
        }
        const href = linkEl.getAttribute('href');
        if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            openExternalLink(href);
            return;
          }
        }
      }

      const mathMarker = target.closest('.note-math, .note-math-block');
      if (mathMarker) {
        const isView = isNoteEditorViewMode();
        if (!isView) {
          e.stopPropagation();
          e.preventDefault();
          openMathFormulaEditor(mathMarker, getMainEditorElement());
          return;
        }
      }

      const todoMarker = target.closest('.note-todo, .note-todo-link, [data-todo-id]');
      if (todoMarker) {
        let id = todoMarker.getAttribute('data-todo-id');
        if (!id && todoMarker.tagName === 'A') {
          const href = todoMarker.getAttribute('href') || '';
          if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
        }
        if (id && typeof openTodoFromMarkerEditMode === 'function') {
          openTodoFromMarkerEditMode(id);
          return;
        }
      }

      const decisionMarker = target.closest('.note-decision-wrapper, .pill-decision, .note-decision-badge');
      if (decisionMarker) {
        const wrapper = decisionMarker.closest('.note-decision-wrapper') || decisionMarker;
        if (typeof handleDecisionClick === 'function') {
          handleDecisionClick(wrapper, e);
          return;
        }
      }

      const isViewMode = isNoteEditorViewMode();
      if (isViewMode) {
        if (target.closest('a, .note-todo, .note-decision-wrapper, button, .fmt-btn')) return;
        enterOverlayEditMode();
      }
    });
    ta.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as Element | null;
      const pill = target?.closest?.('.pill-mention, .pill-delegation, .owner-tag, .inline-reassign-owner');
      if (!pill) return;
      if (ta.contentEditable !== 'true') return;
      e.preventDefault();
      e.stopPropagation();
      showInlineCollaboratorSelector(pill);
    });
    // Double-click to open edit todo or decision modal dialog
    ta.addEventListener('dblclick', (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const marker = target.closest('.note-todo, .note-todo-link, [data-todo-id]');
      if (marker) {
        let id = marker.getAttribute('data-todo-id');
        if (!id && marker.tagName === 'A') {
          const href = marker.getAttribute('href') || '';
          if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
        }
        if (id && typeof openTodoFromMarkerEditMode === 'function') {
          openTodoFromMarkerEditMode(id);
          return;
        }
      }
      const decisionMarker = target.closest('.note-decision-wrapper');
      if (decisionMarker) {
        if (typeof handleDecisionClick === 'function') {
          handleDecisionClick(decisionMarker, e);
          return;
        }
      }
    });
    // Delegate blur handler for draft element committing (capture phase required because blur does not bubble)
    ta.addEventListener('blur', (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const isTodoText = target.classList.contains('note-todo-text');
      const isDecisionText = target.classList.contains('note-decision-text');
      if (!isTodoText && !isDecisionText) return;

      const wrapper = target.closest('.note-todo, .note-decision-wrapper');
      if (wrapper) {
        if (wrapper.classList.contains('note-todo-draft') || wrapper.classList.contains('note-decision-draft')) {
          wrapper.classList.remove('note-todo-draft');
          wrapper.classList.remove('note-decision-draft');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }, true);
  }

  if (typeof window !== 'undefined' && typeof overlayWin()._setupEditorToolbarFocusListeners === 'function') {
    overlayWin()._setupEditorToolbarFocusListeners();
  }
}
if (typeof window !== 'undefined') {
  overlayWin().bindNoteEditorDomEvents = bindNoteEditorDomEvents;
}

window.addEventListener('dragover', (e: DragEvent) => {
  e.preventDefault();
}, false);

window.addEventListener('drop', (e: DragEvent) => {
  // If drop occurred outside an explicit text editor or file drop area, prevent BrowserWindow from navigating
  const targetEl = e.target as Element | null;
  if (!targetEl || !(targetEl.closest && targetEl.closest('#edit-textarea, .dropzone, input[type="file"], .attachment-drop-area'))) {
    e.preventDefault();
  }
}, false);

// Hide floating table toolbars on window resize
window.addEventListener('resize', () => {
  if (typeof hideTableToolbar === 'function') hideTableToolbar();
  if (typeof hideResizeToolbar === 'function') hideResizeToolbar();
});
