// Bold, italic and other formats within a line.

export function getSelectionTagNode(tagName: string): Element | null {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  return parent && typeof parent.closest === 'function' ? parent.closest(tagName) : null;
}

export function isSelectionInTag(tagName: string): boolean {
  return !!getSelectionTagNode(tagName);
}

export function cleanHeaderFormatting(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const block = parent?.closest?.(tagName);
  if (block) {
    block.removeAttribute('style');
    const children = block.querySelectorAll<HTMLElement>('[style], font');
    children.forEach(child => {
      if (child.tagName.toLowerCase() === 'font') {
        child.removeAttribute('size');
        child.removeAttribute('face');
        child.removeAttribute('color');
        if (child.attributes.length === 0) {
          _unwrapNodePreserveChildren(child);
        }
      } else {
        child.style.fontSize = '';
        child.style.fontWeight = '';
        if (!child.getAttribute('style')) {
          child.removeAttribute('style');
        }
        if (child.tagName.toLowerCase() === 'span' && child.attributes.length === 0) {
          _unwrapNodePreserveChildren(child);
        }
      }
    });
  }
}

export function _unwrapNodePreserveChildren(node: Node | null | undefined): void {
  if (!node || !node.parentNode) return;
  const parent = node.parentNode;
  while (node.firstChild) {
    parent.insertBefore(node.firstChild, node);
  }
  parent.removeChild(node);
}

export function _getEditorSelectionRange(editorEl: HTMLElement | null): Range | null {
  const selection = window.getSelection();
  if (!editorEl || !selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const anchorNode = selection.anchorNode;
  const focusNode = selection.focusNode;
  if (!anchorNode || !focusNode) return null;
  if (!editorEl.contains(anchorNode) || !editorEl.contains(focusNode)) return null;
  return range;
}

export function _isRangeWithText(range: Range | null | undefined): boolean {
  return !!range && !range.collapsed && (range.toString() || '').trim().length > 0;
}

export function _isRangeInsideEditor(editorEl: HTMLElement | null, range: Range | null | undefined): boolean {
  if (!editorEl || !range) return false;
  const startNode = range.startContainer;
  const endNode = range.endContainer;
  return !!(startNode && endNode && editorEl.contains(startNode) && editorEl.contains(endNode));
}

export function _isNodeWithinSelector(node: Node | null, root: HTMLElement | null, selector: string): boolean {
  if (!node || !root) return false;
  const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  const closest = parent && typeof parent.closest === 'function' ? parent.closest(selector) : null;
  return !!(closest && root.contains(closest));
}

export function _getClosestTag(node: Node | null, root: HTMLElement | null, selector: string): Element | null {
  if (!node || !root) return null;
  const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  const found = parent && typeof parent.closest === 'function' ? parent.closest(selector) : null;
  return found && root.contains(found) ? found : null;
}

export function _clearPendingInlineFormatting(cmd: string): void {
  if (cmd === 'bold' && document.queryCommandState('bold')) {
    document.execCommand('bold', false);
  } else if (cmd === 'italic' && document.queryCommandState('italic')) {
    document.execCommand('italic', false);
  } else if (cmd === 'underline' && document.queryCommandState('underline')) {
    document.execCommand('underline', false);
  } else if (cmd === 'strike' && document.queryCommandState('strikeThrough')) {
    document.execCommand('strikeThrough', false);
  }
}
