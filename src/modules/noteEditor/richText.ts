// The formats that the toolbar and the menus apply to the text.
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { scheduleAutoSave } from './autosave';
import { insertChecklistItemRichText, isSelectionInChecklist, removeChecklistItemRichText } from './checklist';
import {
  _getEditorSelectionRange, _isRangeWithText, _removeInlineTagFromSelection, _selectionHasInlineFormat,
  cleanHeaderFormatting, getSelectionTagNode, isSelectionInTag,
} from './inlineFormat';
import { openMathFormulaEditor } from './mathEditor';
import { editorState } from './state';
import { updateToolbarActiveStates } from './toolbar';
import { syncPreview } from './viewMode';

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showPromptDialog(msg: string, def?: string, opts?: Record<string, unknown>): Promise<string | null>;

export function insertTextIntoNoteEditor(text: string): void {
  if (!text) return;
  const ta = getMainEditorElement();
  if (!ta) return;

  if (ta.contentEditable === 'true') {
    ta.focus();
    document.execCommand('insertHTML', false, `<p>${escH(text)}</p>`);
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

export function wrapSelectionInTag(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();

  const el = document.createElement(tagName);
  if (selectedText) {
    const fragment = range.extractContents();
    el.appendChild(fragment);
    if (el.querySelector('ul, ol, li')) {
      el.classList.add('highlight-block');
    }
    range.insertNode(el);
    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(el);
    selection.addRange(newRange);
  } else {
    el.innerHTML = '&#8203;';
    range.deleteContents();
    range.insertNode(el);
    selection.removeAllRanges();
    const newRange = document.createRange();
    if (el.firstChild) newRange.setStart(el.firstChild, 1);
    newRange.collapse(true);
    selection.addRange(newRange);
  }
}

export function wrapSelectionInCodeBlock(): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();

  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.textContent = selectedText || `// ${t('editor.code')}`;
  pre.appendChild(code);
  
  range.deleteContents();
  range.insertNode(pre);
}

export function insertTableRichText(): void {
  const html = '<table style="border-collapse: collapse; width: 100%; border: 1px solid var(--card-border); margin: 10px 0;">' +
    '<thead><tr style="background: var(--card-bg-alt);">' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 1 })) + '</th>' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 2 })) + '</th>' +
    '</tr></thead>' +
    '<tbody><tr>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 1 })) + '</td>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 2 })) + '</td>' +
    '</tr></tbody>' +
  '</table><p><br></p>';
  document.execCommand('insertHTML', false, html);
}

export async function formatRichTextInEditor(editorEl: HTMLElement | null, cmd: string): Promise<void> {
  if (!editorEl) return;
  editorState._lastFocusedEditor = editorEl;
  editorEl.focus();

  if (editorEl.id === 'edit-summary') {
    if (cmd === 'h3' || cmd === 'link' || cmd === 'table' || cmd === 'checklist') {
      if (typeof toast === 'function') {
        toast(typeof t === 'function' ? (t('summary.unauthorizedAction') || "Action non autorisée dans le résumé.") : "Action non autorisée dans le résumé.", true);
      }
      return;
    }
  }

  const range = _getEditorSelectionRange(editorEl);
  const hasSelectionText = _isRangeWithText(range);

  const inlineRemoveSelectorByCmd: Record<string, string> = {
    bold: 'strong, b',
    italic: 'em, i',
    underline: 'u',
    strike: 'strike, s, del',
    mark: 'mark',
    code: 'code'
  };

  if (cmd in inlineRemoveSelectorByCmd) {
    if (hasSelectionText) {
      const selector = inlineRemoveSelectorByCmd[cmd];
      const alreadyFormatted = _selectionHasInlineFormat(editorEl, selector, range);
      if (alreadyFormatted) {
        _removeInlineTagFromSelection(editorEl, selector, range);
      } else if (cmd === 'bold') {
        document.execCommand('bold', false);
      } else if (cmd === 'italic') {
        document.execCommand('italic', false);
      } else if (cmd === 'underline') {
        document.execCommand('underline', false);
      } else if (cmd === 'strike') {
        document.execCommand('strikeThrough', false);
      } else if (cmd === 'mark') {
        wrapSelectionInTag('mark');
      } else if (cmd === 'code') {
        wrapSelectionInTag('code');
      }
    } else if (cmd === 'bold') {
      document.execCommand('bold', false);
    } else if (cmd === 'italic') {
      document.execCommand('italic', false);
    } else if (cmd === 'underline') {
      document.execCommand('underline', false);
    } else if (cmd === 'strike') {
      document.execCommand('strikeThrough', false);
    } else if (cmd === 'mark') {
      const markNode = getSelectionTagNode('mark');
      if (markNode && markNode.parentNode) {
        let nextSibling = markNode.nextSibling;
        if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
          nextSibling = document.createTextNode('\u200B');
          markNode.parentNode.insertBefore(nextSibling, markNode.nextSibling);
        }
        const textSib = nextSibling as Text;
        const newRange = document.createRange();
        const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
        newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
        newRange.collapse(true);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
      } else {
        wrapSelectionInTag('mark');
      }
    } else if (cmd === 'code') {
      const codeNode = getSelectionTagNode('code');
      if (codeNode && codeNode.parentNode) {
        let nextSibling = codeNode.nextSibling;
        if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
          nextSibling = document.createTextNode('\u200B');
          codeNode.parentNode.insertBefore(nextSibling, codeNode.nextSibling);
        }
        const textSib = nextSibling as Text;
        const newRange = document.createRange();
        const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
        newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
        newRange.collapse(true);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
      } else {
        wrapSelectionInTag('code');
      }
    }

    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
    return;
  }

  if (cmd === 'h1' || cmd === 'h1set') {
    if (isSelectionInTag('h1')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h1>');
      cleanHeaderFormatting('h1');
    }
  } else if (cmd === 'h2' || cmd === 'h2set') {
    if (isSelectionInTag('h2')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h2>');
      cleanHeaderFormatting('h2');
    }
  } else if (cmd === 'h3') {
    if (isSelectionInTag('h3')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h3>');
      cleanHeaderFormatting('h3');
    }
  } else if (cmd === 'p' || cmd === 'body') {
    document.execCommand('formatBlock', false, '<p>');
  } else if (cmd === 'ul') {
    document.execCommand('insertUnorderedList', false);
  } else if (cmd === 'ol') {
    document.execCommand('insertOrderedList', false);
  } else if (cmd === 'blockquote') {
    if (isSelectionInTag('blockquote')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<blockquote>');
    }
  } else if (cmd === 'math') {
    if (typeof openMathFormulaEditor === 'function') openMathFormulaEditor(null, editorEl);
    return;
  } else if (cmd === 'link') {
    const selection = window.getSelection();
    let savedRange: Range | null = null;
    let selectedText = '';
    if (selection && selection.rangeCount > 0 && selection.anchorNode && editorEl.contains(selection.anchorNode)) {
      savedRange = selection.getRangeAt(0).cloneRange();
      selectedText = selection.toString();
    }
    const url = await showPromptDialog(typeof t === 'function' ? t('prompt.enterUrl') || 'Enter URL:' : 'Enter URL:', 'https://');
    if (url && url.trim()) {
      editorEl.focus();
      if (savedRange) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
      }
      let finalUrl = url.trim();
      if (/^www\./i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
      const textToUse = selectedText || finalUrl;
      const anchorHtml = `<a href="${escA(finalUrl)}" target="_blank" rel="noopener noreferrer">${escH(textToUse)}</a>`;
      document.execCommand('insertHTML', false, anchorHtml);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
    }
    return;
  } else if (cmd === 'hr') {
    document.execCommand('insertHorizontalRule', false);
  } else if (cmd === 'checklist') {
    if (typeof isSelectionInChecklist === 'function' && isSelectionInChecklist()) {
      if (typeof removeChecklistItemRichText === 'function') removeChecklistItemRichText();
    } else if (typeof insertChecklistItemRichText === 'function') {
      insertChecklistItemRichText();
    }
  } else if (cmd === 'codeblock') {
    if (typeof wrapSelectionInCodeBlock === 'function') wrapSelectionInCodeBlock();
  } else if (cmd === 'table') {
    if (typeof insertTableRichText === 'function') insertTableRichText();
  } else if (cmd === 'clear') {
    document.execCommand('removeFormat', false);
    document.execCommand('formatBlock', false, '<p>');

    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const clearRange = selection.getRangeAt(0);
      const marks = editorEl.querySelectorAll('mark, code');
      marks.forEach(m => {
        if (clearRange.intersectsNode ? clearRange.intersectsNode(m) : (selection.containsNode && selection.containsNode(m, true))) {
          const textNode = document.createTextNode(m.textContent || '');
          m.parentNode?.replaceChild(textNode, m);
        }
      });
    }
  }

  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
}

window.focusAndSelectElementContents = function(el: HTMLElement | null): void {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
};
