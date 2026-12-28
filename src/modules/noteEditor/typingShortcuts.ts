// What typing does by itself, such as lists after a dash.
import { removeChecklistItemRichText } from './checklist';
import {
  _floatingFormatToolbar, hideFloatingFormatToolbar, showFloatingFormatToolbarForSelection,
} from './floatingToolbar';
import {
  checkAndConvertBlockPrefix, collectSelectedListItems, getCaretOffsetInLi, indentListItem, normalizeListStructure,
  outdentListItem, resolveLiFromBoundary, restoreCaretInLi, setCaretOffsetInLi,
} from './lists';
import { formatRichTextInEditor } from './richText';
import { overlayWin } from './shared';
import { updateToolbarActiveStates } from './toolbar';

declare const _activeEditorImage: HTMLImageElement | null | undefined;
declare function handleImagePaste(e: ClipboardEvent, editorEl?: HTMLElement): void;
declare function hideImageActiveOverlay(): void;
declare function tableAddRow(tableOrCell: HTMLElement, idxOrDir?: number | string): void;

export function handleRichTextInputShortcuts(e: KeyboardEvent, editorEl: HTMLElement | null): boolean {
  if (!editorEl || !editorEl.isContentEditable) return false;
  if (e.defaultPrevented) return true;
  const key = e.key;

  if (key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const selection = window.getSelection();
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
    const selection = window.getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = document.createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.END_TO_END, markRange) >= 0) {
          e.preventDefault();
          let nextSibling = mark.nextSibling;
          if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
            nextSibling = document.createTextNode('\u200B');
            mark.parentNode.insertBefore(nextSibling, mark.nextSibling);
          }
          const textSib = nextSibling as Text;
          const newRange = document.createRange();
          const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
          newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
          return true;
        }
      }
    }
  }

  if (key === 'ArrowLeft' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const selection = window.getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = document.createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.START_TO_START, markRange) <= 0) {
          e.preventDefault();
          let prevSibling = mark.previousSibling;
          if (!prevSibling || prevSibling.nodeType !== Node.TEXT_NODE) {
            prevSibling = document.createTextNode('\u200B');
            mark.parentNode.insertBefore(prevSibling, mark);
          }
          const textSib = prevSibling as Text;
          const newRange = document.createRange();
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
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);

      // 1. Table cell navigation
      const tableNode = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as Element | null);
      const cell = tableNode ? tableNode.closest<HTMLElement>('td, th') : null;
      if (cell && editorEl.contains(cell)) {
        e.preventDefault();
        const table = cell.closest('table');
        if (table) {
          const cells = Array.from(table.querySelectorAll<HTMLElement>('th, td'));
          const idx = cells.indexOf(cell);
          if (!e.shiftKey) {
            if (idx < cells.length - 1) {
              const nextCell = cells[idx + 1];
              const r = document.createRange();
              r.selectNodeContents(nextCell);
              r.collapse(true);
              selection.removeAllRanges();
              selection.addRange(r);
              nextCell.focus();
            } else if (typeof tableAddRow === 'function') {
              tableAddRow(cell, 'below');
            }
          } else {
            if (idx > 0) {
              const prevCell = cells[idx - 1];
              const r = document.createRange();
              r.selectNodeContents(prevCell);
              r.collapse(true);
              selection.removeAllRanges();
              selection.addRange(r);
              prevCell.focus();
            }
          }
          return true;
        }
      }

      // 2. Mention / delegation pills navigation
      const anchorParent = selection.anchorNode && selection.anchorNode.nodeType === Node.TEXT_NODE
        ? selection.anchorNode.parentElement
        : (selection.anchorNode as Element | null);
      const focusParent = selection.focusNode && selection.focusNode.nodeType === Node.TEXT_NODE
        ? selection.focusNode.parentElement
        : (selection.focusNode as Element | null);
      const mention = (anchorParent && anchorParent.closest ? anchorParent.closest('.pill-mention, .pill-delegation') : null)
        || (focusParent && focusParent.closest ? focusParent.closest('.pill-mention, .pill-delegation') : null);
      if (mention && editorEl.contains(mention)) {
        e.preventDefault();
        const newRange = document.createRange();
        newRange.setStartAfter(mention);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
        return true;
      }

      // 3. List item indentation / outdentation
      const selectedLis = collectSelectedListItems(selection, editorEl);
      if (selectedLis.length > 0) {
        e.preventDefault();
        const lisInOrder = e.shiftKey ? selectedLis.slice().reverse() : selectedLis.slice();

        for (const li of lisInOrder) {
          if (!editorEl.contains(li)) continue;
          const caretOffset = getCaretOffsetInLi(li);
          const ok = e.shiftKey ? outdentListItem(li, editorEl) : indentListItem(li);
          if (ok) {
            setCaretOffsetInLi(li, caretOffset);
          }
        }
        
        // 4. Block prefix transformation on Tab (e.g. *, -, +, 1., 1), A., A), a., a) followed by Tab)
        if (!e.shiftKey && range.startContainer.nodeType === Node.TEXT_NODE) {
          const converted = checkAndConvertBlockPrefix(range.startContainer, range.startOffset, editorEl, selection);
          if (converted) {
            e.preventDefault();
            return true;
          }
        }

        normalizeListStructure(editorEl);
        editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }

    // Default Tab in rich text: insert 4 non-breaking spaces
    e.preventDefault();
    document.execCommand('insertHTML', false, '&nbsp;&nbsp;&nbsp;&nbsp;');
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  if (key === ' ') {
    const selection = window.getSelection();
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

      // Check if container is inside a list item already
      const parentLi = container.parentElement ? container.parentElement.closest('li') : null;
      
      // 1. Block prefix transformation at beginning of line
      if (!parentLi) {
        let block = container.parentElement;
        while (block && block !== editorEl && !/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/i.test(block.tagName)) {
          block = block.parentElement;
        }

        const isBullet = beforeCursor === '*' || beforeCursor === '-' || beforeCursor === '+' || beforeCursor === '•';
        const isNumeric = /^(\d+)[.)]$/.test(beforeCursor);
        const isAlpha = /^([a-zA-Z])[.)]$/.test(beforeCursor);
        const isChecklist = beforeCursor === '[]' || beforeCursor === '[ ]' || beforeCursor === '[x]' || beforeCursor === '[X]';
        const isH1 = beforeCursor === '#';
        const isH2 = beforeCursor === '##';
        const isH3 = beforeCursor === '###';
        const isH4 = beforeCursor === '####';
        const isQuote = beforeCursor === '>';

        if (isBullet || isNumeric || isAlpha || isChecklist || isH1 || isH2 || isH3 || isH4 || isQuote) {
          e.preventDefault();
          const remainingText = text.substring(offset);
          
          if (isChecklist) {
            const isChecked = beforeCursor.includes('x') || beforeCursor.includes('X');
            const ul = document.createElement('ul');
            ul.style.listStyleType = 'none';
            ul.style.paddingLeft = '1.2rem';

            const liEl = document.createElement('li');
            liEl.style.listStyleType = 'none';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.style.marginRight = '6px';
            checkbox.style.verticalAlign = 'middle';
            if (isChecked) checkbox.checked = true;

            liEl.appendChild(checkbox);
            if (remainingText) liEl.appendChild(document.createTextNode(remainingText));
            else liEl.appendChild(document.createTextNode(' '));
            ul.appendChild(liEl);

            if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
              block.parentNode.replaceChild(ul, block);
            } else {
              container.textContent = '';
              range.deleteContents();
              range.insertNode(ul);
            }

            restoreCaretInLi(liEl, true);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          } else if (isBullet || isNumeric || isAlpha) {
            const listTag = isBullet ? 'ul' : 'ol';
            const listEl = document.createElement(listTag);
            if (isAlpha) {
              const firstChar = beforeCursor[0];
              listEl.setAttribute('type', firstChar === firstChar.toUpperCase() ? 'A' : 'a');
            }
            const liEl = document.createElement('li');
            container.textContent = remainingText;

            if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
              while (block.firstChild) {
                liEl.appendChild(block.firstChild);
              }
              if (liEl.innerHTML.trim() === '') liEl.innerHTML = '<br>';
              listEl.appendChild(liEl);
              block.parentNode.replaceChild(listEl, block);
            } else {
              if (remainingText) liEl.textContent = remainingText;
              else liEl.innerHTML = '<br>';
              listEl.appendChild(liEl);
              range.deleteContents();
              range.insertNode(listEl);
            }

            const newRange = document.createRange();
            if (liEl.firstChild && liEl.firstChild.nodeType === Node.TEXT_NODE) {
              newRange.setStart(liEl.firstChild, 0);
            } else {
              newRange.selectNodeContents(liEl);
            }
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          } else if (isH1 || isH2 || isH3 || isH4 || isQuote) {
            const tag = isH1 ? 'h1' : (isH2 ? 'h2' : (isH3 ? 'h3' : (isH4 ? 'h4' : 'blockquote')));
            const newBlock = document.createElement(tag);
            container.textContent = remainingText;

            if (block && block !== editorEl && block.parentNode) {
              while (block.firstChild) {
                newBlock.appendChild(block.firstChild);
              }
              if (newBlock.innerHTML.trim() === '') newBlock.innerHTML = '<br>';
              block.parentNode.replaceChild(newBlock, block);
            } else {
              if (remainingText) newBlock.textContent = remainingText;
              else newBlock.innerHTML = '<br>';
              range.deleteContents();
              range.insertNode(newBlock);
            }

            const newRange = document.createRange();
            if (newBlock.firstChild && newBlock.firstChild.nodeType === Node.TEXT_NODE) {
              newRange.setStart(newBlock.firstChild, 0);
            } else {
              newRange.selectNodeContents(newBlock);
            }
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }
      }

      // 2. Inline markdown shortcuts auto-conversion on space (e.g. **bold**, *italic*, `code`, ~~strike~~, ==mark==)
      const inlineMatch = beforeCursor.match(/(\*\*|__|\*|_|`|~~|==)([^\s\x01].*?)\1$/);
      if (inlineMatch) {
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

        const newRange = document.createRange();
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
  if (key === 'Enter' && !e.shiftKey) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = range.startContainer;
      const li = resolveLiFromBoundary(container, range.startOffset)
        || (container.nodeType === Node.ELEMENT_NODE ? (container as Element).closest('li') : container.parentElement?.closest('li'));

      if (li && editorEl.contains(li)) {
        const checkbox = li.querySelector('input[type="checkbox"]');
        const isChecklistLi = !!checkbox;
        const textOnly = li.cloneNode(true) as HTMLElement;
        const childLists = textOnly.querySelectorAll('ul, ol');
        childLists.forEach(cl => cl.remove());
        const hasOtherMedia = !!textOnly.querySelector('img, table, iframe, video, audio, .pill-mention, .pill-delegation');
        const liText = (textOnly.textContent || '').replace(/[\s\u200B\u00A0]/g, '');

        if (!hasOtherMedia && (!liText || liText === '')) {
          e.preventDefault();
          if (isChecklistLi) {
            removeChecklistItemRichText();
          } else {
            outdentListItem(li, editorEl);
          }
          normalizeListStructure(editorEl);
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }

        const img = li.querySelector('img');
        if (img) {
          const parentList = li.parentElement;
          if (parentList && /^(UL|OL)$/.test(parentList.tagName)) {
            // Check content before caret
            let preText = '';
            let preImgCount = 0;
            try {
              const preRange = document.createRange();
              preRange.selectNodeContents(li);
              preRange.setEnd(range.startContainer, range.startOffset);
              preText = preRange.toString().replace(/[\s\u200B\u00A0]/g, '');
              preImgCount = preRange.cloneContents().querySelectorAll('img').length;
            } catch (_) {}

            // Check content after caret (excluding nested sublists)
            let postText = '';
            const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
            try {
              const postRange = document.createRange();
              postRange.selectNodeContents(li);
              if (sublists.length > 0) {
                try { postRange.setEndBefore(sublists[0]); } catch (_) {}
              }
              postRange.setStart(range.endContainer, range.endOffset);
              postText = postRange.toString().replace(/[\s\u200B\u00A0]/g, '');
            } catch (_) {}

            const isAtVeryStart = (preText === '' && preImgCount === 0);
            const isAtOrAfterImage = (postText === '');

            // Case A: Caret is at the very beginning of a bullet item that has substantive text before image
            // -> User wants an empty bullet point ABOVE this item, leaving this item and its image intact.
            if (isAtVeryStart && postText !== '') {
              e.preventDefault();
              const newLi = document.createElement('li');
              if (isChecklistLi) {
                newLi.style.listStyleType = 'none';
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.style.marginRight = '6px';
                chk.style.verticalAlign = 'middle';
                newLi.appendChild(chk);
                newLi.appendChild(document.createTextNode(' '));
              } else {
                newLi.innerHTML = '<br>';
              }
              parentList.insertBefore(newLi, li);
              restoreCaretInLi(newLi, true);
              normalizeListStructure(editorEl);
              editorEl.dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            }

            // Case B: Caret is on/after the image, or between text and image with no text following
            // (e.g. user typed bullet text, pasted image, now presses Enter to create next bullet item)
            // OR the bullet item only contains the image!
            // -> Current item keeps the image and text intact.
            // -> New empty bullet point is created below.
            if (isAtOrAfterImage || (typeof _activeEditorImage !== 'undefined' && _activeEditorImage === img)) {
              e.preventDefault();
              if (typeof hideImageActiveOverlay === 'function') hideImageActiveOverlay();

              const newLi = document.createElement('li');
              if (isChecklistLi) {
                newLi.style.listStyleType = 'none';
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.style.marginRight = '6px';
                chk.style.verticalAlign = 'middle';
                newLi.appendChild(chk);
                newLi.appendChild(document.createTextNode(' '));
              } else {
                newLi.innerHTML = '<br>';
              }
              parentList.insertBefore(newLi, li.nextSibling);
              restoreCaretInLi(newLi, true);
              normalizeListStructure(editorEl);
              editorEl.dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            }
          }
        }

        if (isChecklistLi) {
          e.preventDefault();
          const parentList = li.parentElement;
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

        // If list item contains media (such as an image) or text, cleanly create/split next <li> in list
        if (hasOtherMedia || li.querySelector('img')) {
          e.preventDefault();
          const parentList = li.parentElement;
          if (parentList && /^(UL|OL)$/.test(parentList.tagName)) {
            const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
            const nextRange = range.cloneRange();
            nextRange.selectNodeContents(li);
            if (sublists.length > 0) {
              try {
                nextRange.setEndBefore(sublists[0]);
              } catch (_) {}
            }
            try {
              nextRange.setStart(range.endContainer, range.endOffset);
            } catch (_) {}

            const fragment = nextRange.extractContents();
            const newLi = document.createElement('li');
            newLi.appendChild(fragment);

            if (newLi.innerHTML.trim() === '') {
              newLi.innerHTML = '<br>';
            }

            parentList.insertBefore(newLi, li.nextSibling);

            restoreCaretInLi(newLi, true);
            normalizeListStructure(editorEl);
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

          const newRange = document.createRange();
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

  editorEl.addEventListener('keydown', (e: KeyboardEvent) => {
    handleRichTextInputShortcuts(e, editorEl);
  });

  editorEl.addEventListener('paste', (e: ClipboardEvent) => {
    handleImagePaste(e);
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
      const activeEl = document.activeElement;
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
