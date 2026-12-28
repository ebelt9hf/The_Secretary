// Bold, italic and other formats within a line.
import { wrapSelectionInTag } from './richText';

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

export function _removeInlineTagFromSelection(editorEl: HTMLElement | null, selector: string, range: Range | null): void {
  if (!editorEl || !range) return;
  const scope = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? (range.commonAncestorContainer as Element)
    : range.commonAncestorContainer.parentElement;
  if (!scope) return;

  const nodes: Element[] = [];
  if (scope.matches && scope.matches(selector) && editorEl.contains(scope)) {
    nodes.push(scope);
  }

  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Element;
    if (!editorEl.contains(node) || !node.matches || !node.matches(selector)) continue;
    try {
      if (range.intersectsNode(node)) nodes.push(node);
    } catch (_) {
      // Ignore detached/intersection errors and continue.
    }
  }

  const containerParent = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
    ? range.commonAncestorContainer.parentElement
    : (range.commonAncestorContainer as Element);
  const containerMatch = containerParent && containerParent.closest ? containerParent.closest(selector) : null;
  if (containerMatch && editorEl.contains(containerMatch)) {
    nodes.push(containerMatch);
  }

  [...new Set(nodes)].forEach(_unwrapNodePreserveChildren);
}

export function _selectionHasInlineFormat(editorEl: HTMLElement | null, selector: string, range: Range | null): boolean {
  if (!editorEl || !range || !_isRangeInsideEditor(editorEl, range)) return false;

  const walkNode = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? (range.commonAncestorContainer as Element)
    : range.commonAncestorContainer.parentElement;
  if (!walkNode) return false;

  if (walkNode.matches && walkNode.matches(selector) && editorEl.contains(walkNode)) {
    return true;
  }

  const walker = document.createTreeWalker(walkNode, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Element;
    if (!editorEl.contains(node) || !node.matches || !node.matches(selector)) continue;
    try {
      if (range.intersectsNode(node)) return true;
    } catch (_) {
      // Ignore transient range errors.
    }
  }
  return false;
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

export function toggleInlineTagSelection(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const existingTag = parent?.closest?.(tagName);
  if (existingTag && existingTag.parentNode) {
    const parentNode = existingTag.parentNode;
    const textNode = document.createTextNode(existingTag.textContent || '');
    parentNode.replaceChild(textNode, existingTag);
    
    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(textNode);
    selection.addRange(newRange);
  } else {
    wrapSelectionInTag(tagName);
  }
}
