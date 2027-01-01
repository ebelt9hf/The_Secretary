// The formats that the toolbar and the menus apply to the text.
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { _getEditorSelectionRange, _isRangeWithText, cleanHeaderFormatting, getSelectionTagNode } from './inlineFormat';
import { toggleChecklist, toggleList } from './lists';
import { completeUrl } from './links';
import { openMathFormulaEditor } from './mathEditor';
import { addFormat, focusEditor, isFormatted, leaveFormat, removeFormat } from './selectedText';
import { editorState } from './state';
import { insertBlockHtml, preparePlainLines, setBlockTag, toggleCodeBlock } from './textBlocks';
import { updateToolbarActiveStates } from './toolbar';
import { saveUndoState } from './undo';
import { syncPreview } from './viewMode';

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showPromptDialog(msg: string, def?: string, opts?: Record<string, unknown>): Promise<string | null>;

export function insertTextIntoNoteEditor(text: string): void {
  if (!text) return;
  const ta = getMainEditorElement();
  if (!ta) return;

  if (ta.contentEditable === 'true') {
    ta.focus();
    editorDocument().execCommand('insertHTML', false, `<p>${escH(text)}</p>`);
  } else {
    const taArea = ta as unknown as HTMLTextAreaElement;
    const start = taArea.selectionStart || taArea.value.length;
    const end = taArea.selectionEnd || taArea.value.length;
    const before = taArea.value.slice(0, start);
    const after = taArea.value.slice(end);
    taArea.value = `${before}\n\n${text}\n\n${after}`;
  }

  if (typeof syncPreview === 'function') syncPreview();
  if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
}
window.insertTextIntoNoteEditor = insertTextIntoNoteEditor;

export async function formatRichText(cmd: string): Promise<void> {
  const ta = editorState._lastFocusedEditor || getMainEditorElement();
  if (!ta) return;
  return formatRichTextInEditor(ta, cmd);
}

const INLINE_FORMATS: Record<string, { selector: string; tag: string; command?: string }> = {
  bold: { selector: 'strong, b', tag: 'b', command: 'bold' },
  italic: { selector: 'em, i', tag: 'i', command: 'italic' },
  underline: { selector: 'u', tag: 'u', command: 'underline' },
  strike: { selector: 'strike, s, del', tag: 's', command: 'strikeThrough' },
  mark: { selector: 'mark', tag: 'mark' },
  code: { selector: 'code', tag: 'code' },
};

/** Formats all of the selected text, or none of it if all has the format already. */
function toggleSelectedFormat(editorEl: HTMLElement, range: Range, cmd: string): void {
  const { selector, tag, command } = INLINE_FORMATS[cmd];
  const wanted = !isFormatted(editorEl, range, selector);
  const now = (): Range => _getEditorSelectionRange(editorEl) || range;
  const isDone = (): boolean => isFormatted(editorEl, now(), selector) === wanted;
  // The command of the browser can be undone. In a heading it would remove the weight of the heading.
  const node = range.commonAncestorContainer;
  const inHeading = !!(node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement)?.closest('h1, h2, h3, h4, h5, h6')
    || !!range.cloneContents().querySelector('h1, h2, h3, h4, h5, h6');
  // It would also remove the checkboxes of selected items
  const hasCheckbox = Array.from(editorEl.querySelectorAll('li')).some(li => range.intersectsNode(li) && li.querySelector('input'));
  if (command && !hasCheckbox && !(cmd === 'bold' && inHeading)) {
    editorDocument().execCommand(command, false);
    if (!isDone()) editorDocument().execCommand(command, false);
  }
  if (isDone()) return;
  if (wanted) addFormat(editorEl, now(), selector, () => document.createElement(tag));
  else removeFormat(editorEl, now(), selector);
}

/** Starts or ends a highlight or code at the caret. */
function toggleFormatAtCaret(tag: string): void {
  const el = getSelectionTagNode(tag);
  if (el) {
    leaveFormat(el);
    return;
  }
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount) return;
  const added = document.createElement(tag);
  added.textContent = '\u200B';
  selection.getRangeAt(0).insertNode(added);
  if (added.firstChild) selection.collapse(added.firstChild, 1);
}

/** Asks for the address and links the selected text, or changes the link at the caret. */
async function editLink(editorEl: HTMLElement): Promise<void> {
  const range = _getEditorSelectionRange(editorEl)?.cloneRange() || null;
  const link = getSelectionTagNode('a') as HTMLAnchorElement | null;
  const old = link && editorEl.contains(link) && !link.classList.contains('note-link') ? link.getAttribute('href') : null;
  const entered = (await showPromptDialog(t('prompt.enterUrl') || 'Enter URL:', old || 'https://'))?.trim();
  if (!entered) return;
  const url = completeUrl(entered);
  const createLink = (): HTMLAnchorElement => {
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  if (old && link?.isConnected) {
    link.setAttribute('href', url);
  } else {
    editorEl.focus();
    const selection = editorWindow().getSelection();
    if (range && selection && editorEl.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    if (range && _isRangeWithText(range)) {
      removeFormat(editorEl, range, 'a:not(.note-link)');
      addFormat(editorEl, _getEditorSelectionRange(editorEl) || range, 'a', createLink);
    } else if (selection?.rangeCount) {
      const added = createLink();
      added.textContent = url;
      const at = selection.getRangeAt(0);
      at.insertNode(added);
      at.setStartAfter(added);
      at.collapse(true);
    }
  }
  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  updateToolbarActiveStates();
}

/** Removes the formats of the selected text only. Links, lists, tasks and mentions stay. */
function clearFormats(editorEl: HTMLElement): void {
  const range = _getEditorSelectionRange(editorEl);
  if (range && _isRangeWithText(range)) {
    editorDocument().execCommand('removeFormat', false);
    const formats = 'b, strong, i, em, u, s, strike, del, mark, code, font';
    removeFormat(editorEl, _getEditorSelectionRange(editorEl) || range, formats);
  }
  setBlockTag(editorEl, 'p', true);
}

export function insertTableRichText(editorEl: HTMLElement): void {
  const html = '<table style="border-collapse: collapse; width: 100%; border: 1px solid var(--card-border); margin: 10px 0;">' +
    '<thead><tr style="background: var(--card-bg-alt);">' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 1 })) + '</th>' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 2 })) + '</th>' +
    '</tr></thead>' +
    '<tbody><tr>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 1 })) + '</td>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 2 })) + '</td>' +
    '</tr></tbody>' +
  '</table>';
  insertBlockHtml(editorEl, html);
}

export async function formatRichTextInEditor(editorEl: HTMLElement | null, cmd: string): Promise<void> {
  if (!editorEl) return;
  editorState._lastFocusedEditor = editorEl;
  focusEditor(editorEl);
  saveUndoState(editorEl);

  if (editorEl.id === 'edit-summary') {
    if (cmd === 'h3' || cmd === 'link' || cmd === 'table' || cmd === 'checklist') {
      if (typeof toast === 'function') {
        toast(typeof t === 'function' ? (t('summary.unauthorizedAction') || "Action non autorisée dans le résumé.") : "Action non autorisée dans le résumé.", true);
      }
      return;
    }
  }

  const range = _getEditorSelectionRange(editorEl);

  if (cmd in INLINE_FORMATS) {
    const { tag, command } = INLINE_FORMATS[cmd];
    if (range && _isRangeWithText(range)) toggleSelectedFormat(editorEl, range, cmd);
    else if (command) editorDocument().execCommand(command, false);
    else toggleFormatAtCaret(tag);
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    updateToolbarActiveStates();
    return;
  }

  if (/^h[123](set)?$/.test(cmd)) {
    const tag = cmd.slice(0, 2);
    setBlockTag(editorEl, tag);
    cleanHeaderFormatting(tag);
  } else if (cmd === 'p' || cmd === 'body') {
    setBlockTag(editorEl, 'p');
  } else if (cmd === 'blockquote') {
    setBlockTag(editorEl, 'blockquote');
  } else if (cmd === 'ul' || cmd === 'ol') {
    preparePlainLines(editorEl);
    toggleList(editorEl, cmd);
  } else if (cmd === 'checklist') {
    preparePlainLines(editorEl);
    toggleChecklist(editorEl);
  } else if (cmd === 'math') {
    if (typeof openMathFormulaEditor === 'function') openMathFormulaEditor(null, editorEl);
    return;
  } else if (cmd === 'link') {
    await editLink(editorEl);
    return;
  } else if (cmd === 'hr') {
    insertBlockHtml(editorEl, '<hr>');
  } else if (cmd === 'codeblock') {
    toggleCodeBlock(editorEl);
  } else if (cmd === 'table') {
    insertTableRichText(editorEl);
  } else if (cmd === 'clear') {
    clearFormats(editorEl);
  }

  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
}

window.focusAndSelectElementContents = function(el: HTMLElement | null): void {
  if (!el) return;
  el.focus();
  const range = editorDocument().createRange();
  range.selectNodeContents(el);
  const sel = editorWindow().getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
};
