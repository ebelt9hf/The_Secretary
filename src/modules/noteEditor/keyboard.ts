// The keyboard shortcuts of the editor.
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { updateToolbarActiveStates } from './toolbar';
import { handleRichTextInputShortcuts } from './typingShortcuts';
import { zoomEditor } from './zoom';

declare function handleAutocompleteKeydown(e: KeyboardEvent, editorEl?: HTMLElement): boolean | void;

export function handleEditorKeydown(e: KeyboardEvent): void {
  const ta = getMainEditorElement();
  if (!ta || !ta.contains(e.target as Node | null)) return;
  
  const isRich = ta.isContentEditable;
  const key = e.key;

  if (e.defaultPrevented) return;

  // Zoom shortcuts (Ctrl+=, Ctrl+-, Ctrl+0)
  if ((e.ctrlKey || e.metaKey) && (key === '=' || key === '+' || key === '-' || key === '0')) {
    e.preventDefault();
    if (key === '=' || key === '+') {
      zoomEditor(1);
    } else if (key === '-') {
      zoomEditor(-1);
    } else if (key === '0') {
      zoomEditor(0);
    }
    return;
  }

  // Autocomplete keydown handler
  if (typeof handleAutocompleteKeydown === 'function' && handleAutocompleteKeydown(e)) {
    return;
  }

  // Delegate rich text shortcuts (Tab, Space auto-lists, etc.)
  if (isRich) {
    if (typeof handleRichTextInputShortcuts === 'function' && handleRichTextInputShortcuts(e, ta)) {
      return;
    }
  }

  // Enter -> continue lists
  if (key === 'Enter') {
    if (isRich) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const node = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
          ? range.commonAncestorContainer.parentElement
          : (range.commonAncestorContainer as Element | null);
        
        // 0. Enter inside code block (<pre>)
        const codePre = node?.closest?.('pre');
        if (codePre && codePre.parentNode) {
          const text = codePre.textContent || '';
          if (text.endsWith('\n\n') || text.trim() === '') {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            codePre.parentNode.insertBefore(p, codePre.nextSibling);
            const newRange = document.createRange();
            newRange.selectNodeContents(p);
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            p.focus();
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
        }

        // 1. Enter inside colleague text (.pill-mention) -> close element (put cursor after it)
        const mention = node?.closest?.('.pill-mention');
        if (mention) {
          e.preventDefault();
          const br = document.createElement('br');
          const rangeAfter = document.createRange();
          rangeAfter.setStartAfter(mention);
          rangeAfter.collapse(true);
          rangeAfter.insertNode(br);
          
          const newRange = document.createRange();
          newRange.setStartAfter(br);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }

        // 2. Enter inside marked text (<mark>, <code>, etc.) -> close / end the format (type clean text next)
        const markOrInlineFmt = node?.closest?.('mark, code, strong, em, strike, u, a');
        if (markOrInlineFmt) {
          e.preventDefault();
          
          let p = markOrInlineFmt.closest('p, li, h1, h2, h3, div');
          if (p === ta) {
            p = null;
          }
          const pBlock = p || markOrInlineFmt;
          
          // Find everything after the caret inside pBlock
          const nextRange = range.cloneRange();
          nextRange.selectNodeContents(pBlock);
          nextRange.setStart(range.endContainer, range.endOffset);
          const fragment = nextRange.extractContents();
          
          // Re-create next block
          const isInlineBlock = /^(MARK|CODE|STRONG|EM|STRIKE|U|A)$/i.test(pBlock.tagName);
          const nextBlockTag = isInlineBlock ? 'P' : pBlock.tagName;
          const nextBlock = document.createElement(nextBlockTag);
          nextBlock.appendChild(fragment);
          
          // Clean up empty formatting elements in the new block
          const inlineTags = nextBlock.querySelectorAll('mark, code, strong, em, strike, u, a');
          inlineTags.forEach(tagEl => {
            if (tagEl.textContent === '') {
              tagEl.remove();
            }
          });
          
          if (nextBlock.innerHTML.trim() === '') {
            nextBlock.innerHTML = '<br>';
          }
          
          pBlock.parentNode?.insertBefore(nextBlock, pBlock.nextSibling);
          
          // Place caret at start of nextBlock
          const newRange = document.createRange();
          newRange.selectNodeContents(nextBlock);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          nextBlock.focus();
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }

        // 3. Enter inside quote (blockquote)
        const blockquote = node?.closest?.('blockquote');
        if (blockquote) {
          // If the blockquote contains only an empty line or is empty, convert it to standard paragraph
          if ((blockquote.textContent || '').trim() === '') {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            blockquote.parentNode?.replaceChild(p, blockquote);
            
            const newRange = document.createRange();
            newRange.selectNodeContents(p);
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            p.focus();
            
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
        }

        // 4. Enter inside a header element -> split/end the format (make the next block a <p>)
        const header = node?.closest?.('h1, h2, h3, h4, h5, h6');
        if (header && ta.contains(header)) {
          e.preventDefault();
          if (!range.collapsed) {
            range.deleteContents();
          }
          
          // Find everything after the caret inside the header
          const nextRange = range.cloneRange();
          nextRange.selectNodeContents(header);
          nextRange.setStart(range.endContainer, range.endOffset);
          const fragment = nextRange.extractContents();
          
          // The next block should be a <p> (format to text)
          const nextBlock = document.createElement('p');
          nextBlock.appendChild(fragment);
          
          if (nextBlock.innerHTML.trim() === '') {
            nextBlock.innerHTML = '<br>';
          }
          
          header.parentNode?.insertBefore(nextBlock, header.nextSibling);
          
          if (header.innerHTML.trim() === '') {
            header.innerHTML = '<br>';
          }
          
          // Place caret at start of nextBlock
          const newRange = document.createRange();
          newRange.selectNodeContents(nextBlock);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          nextBlock.focus();
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          updateToolbarActiveStates();
          return;
        }
      }
      return;
    }
    const taArea = ta as unknown as HTMLTextAreaElement;
    const val = taArea.value || '';
    const start = taArea.selectionStart || 0;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = val.indexOf('\n', start);
    const lineEnd = (lineEndIdx === -1) ? val.length : lineEndIdx;
    const lineText = val.slice(lineStart, lineEnd);

    const ul = lineText.match(/^(\s*)([-*+])(\s+)(.*)$/);
    if (ul) {
      e.preventDefault();
      const indent = ul[1] || '';
      const marker = ul[2];
      const after = ul[4] || '';
      if (after.trim() === '') {
        const insert = '\n' + indent;
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      } else {
        const insert = '\n' + indent + marker + ' ';
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }

    const ol = lineText.match(/^(\s*)(\d+)\.(\s*)(.*)$/);
    if (ol) {
      e.preventDefault();
      const indent = ol[1] || '';
      const num = parseInt(ol[2], 10) || 0;
      const after = ol[4] || '';
      if (after.trim() === '') {
        const insert = '\n' + indent;
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      } else {
        const next = num + 1;
        const insert = '\n' + indent + next + '. ';
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }
  }
}

export function handleRichEditorKeydown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  const isTodoText = target.classList.contains('note-todo-text');
  const isDecisionText = target.classList.contains('note-decision-text');

  if (!isTodoText && !isDecisionText) return;

  if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();

    const wrapper = target.closest('.note-todo, .note-decision-wrapper');
    if (!wrapper) return;

    const p = document.createElement('p');
    p.innerHTML = '<br>';
    wrapper.insertAdjacentElement('afterend', p);

    const range = document.createRange();
    const selection = window.getSelection();
    range.setStart(p, 0);
    range.setEnd(p, 0);
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    p.focus();

    const ta = getMainEditorElement();
    if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  if (e.key === 'Backspace') {
    if (target.textContent === '') {
      e.preventDefault();
      e.stopPropagation();
      const wrapper = target.closest('.note-todo, .note-decision-wrapper');
      if (wrapper) {
        const range = document.createRange();
        const selection = window.getSelection();
        range.setStartBefore(wrapper);
        range.collapse(true);
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }

        wrapper.remove();

        const ta = getMainEditorElement();
        if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
}
