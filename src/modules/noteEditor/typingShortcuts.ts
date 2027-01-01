// What typing does by itself, such as lists after a dash.
import { isImage, isTextNode } from '../../services/nodes';
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { removeChecklistItemRichText } from './checklist';
import {
  _floatingFormatToolbar, hideFloatingFormatToolbar, showFloatingFormatToolbarForSelection,
} from './floatingToolbar';
import {
  checkAndConvertBlockPrefix, getCaretOffsetInLi, indentSelectedLines, moveSelectedListItems, normalizeListStructure,
  outdentListItem, resolveLiFromBoundary, restoreCaretInLi,
} from './lists';
import { formatRichTextInEditor } from './richText';
import { leaveFormat } from './selectedText';
import { overlayWin } from './shared';
import { copyWithMarkers } from './pasteContent';
import { handleTableEdgeKey, moveToNextCell } from './tables';
import { updateToolbarActiveStates } from './toolbar';
import { attachUndo } from './undo';

declare function handleImagePaste(e: ClipboardEvent, editorEl?: HTMLElement): void;
declare function hideImageActiveOverlay(): void;

export function handleRichTextInputShortcuts(e: KeyboardEvent, editorEl: HTMLElement | null): boolean {
  if (!editorEl || !editorEl.isContentEditable) return false;
  if (e.defaultPrevented) return true;
  const key = e.key;
  if (/^(Backspace|ArrowUp|ArrowDown)$/.test(key) && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && handleTableEdgeKey(e, editorEl)) return true;

  if (key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const selection = editorWindow().getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const li = resolveLiFromBoundary(range.startContainer, range.startOffset);
      if (li && editorEl.contains(li)) {
        const caretOffset = getCaretOffsetInLi(li);
        if (caretOffset === 0) {
          e.preventDefault();
          outdentListItem(li, editorEl);
          normalizeListStructure(editorEl);
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
      }
    }
  }

  if (key === 'ArrowRight' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const selection = editorWindow().getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = editorDocument().createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.END_TO_END, markRange) >= 0) {
          e.preventDefault();
          leaveFormat(mark);
          if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
          return true;
        }
      }
    }
  }

  if (key === 'ArrowLeft' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const selection = editorWindow().getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = editorDocument().createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.START_TO_START, markRange) <= 0) {
          e.preventDefault();
          let prevSibling = mark.previousSibling;
          if (!prevSibling || prevSibling.nodeType !== Node.TEXT_NODE) {
            prevSibling = document.createTextNode('\u200B');
            mark.parentNode.insertBefore(prevSibling, mark);
          }
          const textSib = prevSibling as Text;
          const newRange = editorDocument().createRange();
          const targetOffset = (textSib.nodeValue && textSib.nodeValue.endsWith('\u200B')) ? Math.max(0, textSib.length - 1) : textSib.length;
          newRange.setStart(textSib, targetOffset);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
          return true;
        }
      }
    }
  }

  if (key === 'Tab') {
    const selection = editorWindow().getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);

      // 1. Table cell navigation
      const tableNode = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as Element | null);
      const cell = tableNode ? tableNode.closest<HTMLTableCellElement>('td, th') : null;
      if (cell && editorEl.contains(cell)) {
        e.preventDefault();
        moveToNextCell(cell, e.shiftKey);
        return true;
      }

      // 2. Leaves a mention or delegation. In a list, Tab indents the item instead.
      const anchorParent = selection.anchorNode && selection.anchorNode.nodeType === Node.TEXT_NODE
        ? selection.anchorNode.parentElement
        : (selection.anchorNode as Element | null);
      const focusParent = selection.focusNode && selection.focusNode.nodeType === Node.TEXT_NODE
        ? selection.focusNode.parentElement
        : (selection.focusNode as Element | null);
      const mention = (anchorParent && anchorParent.closest ? anchorParent.closest('.pill-mention, .pill-delegation') : null)
        || (focusParent && focusParent.closest ? focusParent.closest('.pill-mention, .pill-delegation') : null);
      if (mention && editorEl.contains(mention) && selection.isCollapsed && !mention.closest('li')) {
        e.preventDefault();
        const newRange = editorDocument().createRange();
        newRange.setStartAfter(mention);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
        return true;
      }

      // 3. List items
      if (moveSelectedListItems(selection, editorEl, e.shiftKey)) {
        e.preventDefault();
        editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }

      e.preventDefault();
      // 4. A sign at the start of the line, such as "-" or "1.", starts a list
      if (!e.shiftKey && range.collapsed && checkAndConvertBlockPrefix(range.startContainer, range.startOffset, editorEl, selection)) return true;

      // 5. Other text
      if (e.shiftKey || !range.collapsed) indentSelectedLines(range, editorEl, e.shiftKey);
      else if (tableNode?.closest('pre')) editorDocument().execCommand('insertText', false, '    ');
      else editorDocument().execCommand('insertHTML', false, '&nbsp;&nbsp;&nbsp;&nbsp;');
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
  }

  if (key === ' ') {
    const selection = editorWindow().getSelection();
    if (!selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    const container = range.startContainer;
    
    if (container.nodeType === Node.TEXT_NODE) {
      const text = container.textContent || '';
      const offset = range.startOffset;

      const converted = checkAndConvertBlockPrefix(container, offset, editorEl, selection);
      if (converted) {
        e.preventDefault();
        return true;
      }

      const beforeCursor = text.substring(0, offset);

      // Inline markdown shortcuts auto-conversion on space (e.g. **bold**, *italic*, `code`, ~~strike~~, ==mark==)
      const inlineMatch = beforeCursor.match(/(\*\*|__|\*|_|`|~~|==)([^\s\x01].*?)\1$/);
      const isFormat = !!inlineMatch && !inlineMatch[2].startsWith(inlineMatch[1][0]) && !inlineMatch[2].endsWith(inlineMatch[1][0])
        && !container.parentElement?.closest('pre, code')
        && !/\s$/.test(inlineMatch[2])
        // Signs within a word or calculation, as in snake_case_ or 2*3*4, are no format
        && !(/^[_*]_?$/.test(inlineMatch[1]) && /[\p{L}\p{N}]/u.test(beforeCursor[beforeCursor.length - inlineMatch[0].length - 1] || ''));
      if (inlineMatch && isFormat) {
        const fullMatch = inlineMatch[0];
        const delimiter = inlineMatch[1];
        const content = inlineMatch[2];
        const matchStart = offset - fullMatch.length;

        let tag = 'strong';
        if (delimiter === '*' || delimiter === '_') tag = 'em';
        else if (delimiter === '`') tag = 'code';
        else if (delimiter === '~~') tag = 's';
        else if (delimiter === '==') tag = 'mark';

        e.preventDefault();
        const beforeText = text.substring(0, matchStart);
        const afterText = text.substring(offset);

        const el = document.createElement(tag);
        el.textContent = content;
        const spaceNode = document.createTextNode('\u00A0');

        const frag = document.createDocumentFragment();
        if (beforeText) frag.appendChild(document.createTextNode(beforeText));
        frag.appendChild(el);
        frag.appendChild(spaceNode);
        if (afterText) frag.appendChild(document.createTextNode(afterText));

        const parent = container.parentNode;
        if (parent) parent.replaceChild(frag, container);

        const newRange = editorDocument().createRange();
        newRange.setStartAfter(spaceNode);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
        editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }
  }

  // Handle Enter key inside list items or at end of headings
  // In a task or decision, handleRichEditorKeydown breaks the line
  if (key === 'Enter' && !e.shiftKey && !(e.target as Element | null)?.closest?.('.note-todo-text, .note-decision-text')) {
    const selection = editorWindow().getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = range.startContainer;
      const li = resolveLiFromBoundary(container, range.startOffset)
        || (container.nodeType === Node.ELEMENT_NODE ? (container as Element).closest('li') : container.parentElement?.closest('li'));

      if (li && editorEl.contains(li)) {
        const textOnly = li.cloneNode(true) as HTMLElement;
        const childLists = textOnly.querySelectorAll('ul, ol');
        childLists.forEach(cl => cl.remove());
        const isChecklistLi = !!textOnly.querySelector('input[type="checkbox"]');
        const hasOtherMedia = !!textOnly.querySelector('img, table, iframe, video, audio, .pill-mention, .pill-delegation');
        const liText = (textOnly.textContent || '').replace(/[\s\u200B\u00A0]/g, '');

        if (!hasOtherMedia && (!liText || liText === '')) {
          e.preventDefault();
          if (isChecklistLi && !li.parentElement?.closest('li')) {
            removeChecklistItemRichText();
          } else {
            outdentListItem(li, editorEl);
          }
          normalizeListStructure(editorEl);
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }

        // Browsers split an item with a picture, table or mention unreliably, so it is done here
        const caretCell = (container.nodeType === Node.ELEMENT_NODE ? (container as Element) : container.parentElement)?.closest('td, th');
        const parentList = li.parentElement;
        const inOneItem = range.collapsed || resolveLiFromBoundary(range.endContainer, range.endOffset) === li;
        if (hasOtherMedia && inOneItem && parentList && /^(UL|OL)$/.test(parentList.tagName) && !(caretCell && li.contains(caretCell))) {
          e.preventDefault();
          if (typeof hideImageActiveOverlay === 'function') hideImageActiveOverlay();
          if (!range.collapsed) range.deleteContents();

          const newLi = document.createElement('li');
          if (isChecklistLi) {
            newLi.style.listStyleType = 'none';
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.style.marginRight = '6px';
            chk.style.verticalAlign = 'middle';
            newLi.appendChild(chk);
          }
          const isEmpty = (part: DocumentFragment): boolean => !(part.textContent || '').replace(/[\s\u200B\u00A0]/g, '');
          const before = editorDocument().createRange();
          before.selectNodeContents(li);
          before.setEnd(range.startContainer, range.startOffset);
          const textBefore = before.cloneContents();
          const sublist = Array.from(li.children).find(child => /^(UL|OL)$/.test(child.tagName));
          const after = editorDocument().createRange();
          after.selectNodeContents(li);
          if (sublist) after.setEndBefore(sublist);
          after.setStart(range.startContainer, range.startOffset);
          const textAfter = after.cloneContents();

          if (isEmpty(textBefore) && !textBefore.querySelector('img') && !isEmpty(textAfter)) {
            // At the start of the item: an empty item above it
            newLi.appendChild(isChecklistLi ? document.createTextNode(' ') : document.createElement('br'));
            parentList.insertBefore(newLi, li);
          } else {
            // The text after the caret goes to the new item. Without any, a picture stays, also if the caret is before it.
            if (!isEmpty(textAfter) || textAfter.querySelector('.pill-mention, .pill-delegation, table')) {
              const rest = after.extractContents();
              rest.querySelectorAll('input[type="checkbox"]').forEach(chk => chk.remove());
              newLi.appendChild(rest);
            } else {
              newLi.appendChild(isChecklistLi ? document.createTextNode(' ') : document.createElement('br'));
            }
            // Sub-items stay below the caret, so that the new item appears directly below this one
            newLi.append(...Array.from(li.children).filter(child => /^(UL|OL)$/.test(child.tagName)));
            li.after(newLi);
            // The room for text between a picture and the sub-items is not needed any more
            const last = li.lastChild;
            if (isTextNode(last) && last.data === '\u00a0' && isImage(last.previousSibling)) last.data = ' ';
          }
          restoreCaretInLi(newLi, true);
          normalizeListStructure(editorEl);
          newLi.scrollIntoView?.({ block: 'nearest' });
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }

        if (isChecklistLi) {
          e.preventDefault();
          if (parentList) {
            const nextRange = range.cloneRange();
            nextRange.selectNodeContents(li);
            try {
              nextRange.setStart(range.endContainer, range.endOffset);
            } catch (_) {}

            const fragment = nextRange.extractContents();
            const newLi = document.createElement('li');
            newLi.style.listStyleType = 'none';

            const newChk = document.createElement('input');
            newChk.type = 'checkbox';
            newChk.style.marginRight = '6px';
            newChk.style.verticalAlign = 'middle';
            newLi.appendChild(newChk);

            if (fragment && fragment.childNodes.length > 0) {
              fragment.querySelectorAll?.('input[type="checkbox"]')?.forEach(c => c.remove());
              newLi.appendChild(fragment);
            }
            if (!(newLi.textContent || '').trim() && newLi.childNodes.length <= 1) {
              const textNode = document.createTextNode(' ');
              newLi.appendChild(textNode);
            }

            parentList.insertBefore(newLi, li.nextSibling);
            restoreCaretInLi(newLi, true);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }
      }

      // Exit heading on Enter at end
      const heading = container.nodeType === Node.ELEMENT_NODE
        ? (container as Element).closest('h1, h2, h3, h4')
        : container.parentElement?.closest('h1, h2, h3, h4');
      if (heading && editorEl.contains(heading) && range.collapsed) {
        const headingLen = (heading.textContent || '').length;
        if (range.startOffset >= headingLen && heading.parentNode) {
          e.preventDefault();
          const p = document.createElement('p');
          p.innerHTML = '<br>';
          heading.parentNode.insertBefore(p, heading.nextSibling);

          const newRange = editorDocument().createRange();
          newRange.setStart(p, 0);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          p.focus();
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
      }
    }
  }

  // Keyboard shortcut formatters (Ctrl/Cmd + B, I, U, etc.)
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 'b') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'bold');
      return true;
    } else if (k === 'i') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'italic');
      return true;
    } else if (k === 'u') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'underline');
      return true;
    } else if (k === 'x' && e.shiftKey) {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'strike');
      return true;
    } else if (k === 'h' && e.shiftKey) {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'mark');
      return true;
    } else if (k === 'k') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'link');
      return true;
    }
  }

  return false;
}

const _attachedRichShortcutEditors = new WeakSet<HTMLElement>();

export function attachRichTextShortcutsAndToolbar(editorEl: HTMLElement | null, _options: Record<string, unknown> = {}): void {
  if (!editorEl || _attachedRichShortcutEditors.has(editorEl)) return;
  _attachedRichShortcutEditors.add(editorEl);
  if (editorEl.id === 'edit-textarea' || editorEl.id === 'edit-summary') attachUndo(editorEl);

  editorEl.addEventListener('keydown', (e: KeyboardEvent) => {
    handleRichTextInputShortcuts(e, editorEl);
  });

  editorEl.addEventListener('paste', (e: ClipboardEvent) => {
    handleImagePaste(e);
  });

  editorEl.addEventListener('copy', (e: ClipboardEvent) => { copyWithMarkers(e, editorEl); });
  editorEl.addEventListener('cut', (e: ClipboardEvent) => {
    if (copyWithMarkers(e, editorEl)) editorDocument().execCommand('delete', false);
  });

  const checkSelection = () => {
    showFloatingFormatToolbarForSelection(editorEl);
  };

  editorEl.addEventListener('mouseup', () => {
    setTimeout(checkSelection, 10);
  });

  editorEl.addEventListener('keyup', (e: KeyboardEvent) => {
    if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
      setTimeout(checkSelection, 10);
    }
  });

  editorEl.addEventListener('blur', () => {
    setTimeout(() => {
      const activeEl = editorDocument().activeElement;
      if (!_floatingFormatToolbar || !_floatingFormatToolbar.contains(activeEl)) {
        hideFloatingFormatToolbar();
      }
    }, 200);
  });
}

if (typeof window !== 'undefined') {
  overlayWin().attachRichTextShortcutsAndToolbar = attachRichTextShortcutsAndToolbar;
  window.formatRichTextInEditor = formatRichTextInEditor;
  window.handleRichTextInputShortcuts = handleRichTextInputShortcuts;
  window.showFloatingFormatToolbarForSelection = showFloatingFormatToolbarForSelection;
  window.hideFloatingFormatToolbar = hideFloatingFormatToolbar;
}
