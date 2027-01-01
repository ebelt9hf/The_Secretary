// Lists in the text: creating, indenting and typing in them.
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { selectedLines } from './selectedText';

// A bullet or number that is written as text, such as "- ", "2) " or "iv. ". A word such as "Done. " is none.
const TYPED_MARKER = /^[\s\u200B\u00A0]*(?:[*+\-•]|\d{1,3}[.)]|[a-zA-Z][.)]|[ivx]{2,5}[.)]|[IVX]{2,5}[.)])\s+/;

function isList(node: Node | null | undefined): node is HTMLElement {
  return !!node && /^(UL|OL)$/.test((node as Element).tagName || '');
}

function sublistsOf(li: Element): HTMLElement[] {
  return Array.from(li.children).filter(isList);
}

function hasOwnText(li: Element): boolean {
  return Array.from(li.childNodes).some(child => !isList(child)
    && (!/^[\s\u200B\u00A0]*$/.test(child.textContent || '') || !!(child as Element).matches?.('img') || !!(child as Element).querySelector?.('img')));
}

function hasOwnContent(li: Element): boolean {
  return Array.from(li.childNodes).some(child => {
    if (child.nodeType === Node.TEXT_NODE) return (child.textContent || '').replace(/[\s\u200B\u00A0]/g, '') !== '';
    if (child.nodeType !== Node.ELEMENT_NODE || isList(child)) return false;
    return (child as Element).tagName !== 'BR' || li.childNodes.length > 1;
  });
}

/** An item without a bullet that only holds a list: its items are one level deeper than the item above them. */
function isIndentOnly(li: Element): boolean {
  return (li as HTMLElement).style.listStyleType === 'none' && !hasOwnContent(li);
}

/** A list of the same kind, for items that are moved. */
function emptyListLike(list: Element): HTMLElement {
  const copy = document.createElement(list.tagName.toLowerCase());
  const type = list.getAttribute('type');
  if (type) copy.setAttribute('type', type);
  return copy;
}

/** Removes a bullet or number that was pasted as text at the start of an item. */
export function removeTypedMarker(li: Element): void {
  const first = getFirstTextNode(li);
  if (first?.nodeValue) first.nodeValue = first.nodeValue.replace(TYPED_MARKER, '');
}

export function resolveLiFromBoundary(node: Node | null, offset: number): HTMLLIElement | null {
  if (!node) return null;
  const base = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  if (!base) return null;

  if (base.closest) {
    const direct = base.closest('li');
    if (direct) return direct;
  }

  if (base.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test(base.tagName)) {
    const candidate = base.childNodes[offset] || base.childNodes[offset - 1] || null;
    if (candidate && candidate.nodeType === Node.ELEMENT_NODE) {
      const candEl = candidate as Element;
      if (candEl.tagName === 'LI') return candEl as HTMLLIElement;
      if (candEl.closest) {
        const li = candEl.closest('li');
        if (li) return li;
      }
    }
  }
  return null;
}

/** All items with selected text, also those below another selected item. */
function itemsInSelection(selection: Selection | null, editorEl: HTMLElement): HTMLLIElement[] {
  if (!selection || !selection.rangeCount) return [];

  if (selection.isCollapsed) {
    const singleLi = resolveLiFromBoundary(selection.anchorNode, selection.anchorOffset)
      || resolveLiFromBoundary(selection.focusNode, selection.focusOffset);
    return singleLi && editorEl.contains(singleLi) ? [singleLi] : [];
  }

  const range = selection.getRangeAt(0);
  return Array.from(editorEl.querySelectorAll<HTMLLIElement>('li')).filter(li => {
    if (isIndentOnly(li)) return false;
    // Only the text of the item itself counts: a selected sub-item does not select the item above it
    const own = editorDocument().createRange();
    own.selectNodeContents(li);
    const sublist = sublistsOf(li)[0];
    if (sublist) own.setEndBefore(sublist);
    const startsBeforeEnd = range.comparePoint(own.endContainer, own.endOffset) >= 0;
    const endsAfterStart = range.comparePoint(own.startContainer, own.startOffset) <= 0;
    if (!startsBeforeEnd || !endsAfterStart) return false;
    // A triple click selects up to the start of the next item, which is not meant
    if (li.contains(range.endContainer) && !li.contains(range.startContainer) && hasOwnContent(li)) {
      own.setEnd(range.endContainer, range.endOffset);
      return own.toString() !== '' || !!own.cloneContents().querySelector('img');
    }
    return true;
  });
}

/** The selected items without those below another selected item, because these move along with it. */
export function collectSelectedListItems(selection: Selection | null, editorEl: HTMLElement): HTMLLIElement[] {
  const items = itemsInSelection(selection, editorEl);
  const selected = new Set<Element>(items);
  return items.filter(li => {
    for (let up = li.parentElement?.closest('li'); up; up = up.parentElement?.closest('li')) if (selected.has(up)) return false;
    return true;
  });
}

export function getFirstTextNode(node: Node | null): Text | null {
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) return node as Text;
  for (const child of node.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) continue;
    const found = getFirstTextNode(child);
    if (found) return found;
  }
  return null;
}

export function getLastDeepNode(node: Node | null): Node | null {
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) return node;
  const nonListChildren = Array.from(node.childNodes).filter(c => !(c.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((c as Element).tagName)));
  if (nonListChildren.length === 0) return node;
  const lastChild = nonListChildren[nonListChildren.length - 1];
  return getLastDeepNode(lastChild);
}

export function restoreCaretInLi(li: HTMLElement | null, atStart = false): void {
  if (!li) return;
  const sel = editorWindow().getSelection();
  if (!sel) return;
  const range = editorDocument().createRange();
  
  if (atStart) {
    const firstTextNode = getFirstTextNode(li);
    if (firstTextNode) {
      range.setStart(firstTextNode, 0);
    } else {
      range.selectNodeContents(li);
    }
    range.collapse(true);
  } else {
    const lastNode = getLastDeepNode(li);
    if (lastNode) {
      if (lastNode.nodeType === Node.TEXT_NODE) {
        range.setStart(lastNode, (lastNode as Text).length);
      } else {
        range.selectNodeContents(lastNode);
        range.collapse(false);
      }
    } else {
      range.selectNodeContents(li);
      range.collapse(false);
    }
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

export function getCaretOffsetInLi(li: HTMLElement): number | null {
  const sel = editorWindow().getSelection();
  if (!sel || !sel.rangeCount || !li.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0);

  if (range.startContainer === li) {
    if (range.startOffset === 0) return 0;
    let total = 0;
    for (let i = 0; i < range.startOffset && i < li.childNodes.length; i++) {
      const child = li.childNodes[i];
      if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) break;
      total += child.nodeType === Node.TEXT_NODE ? (child as Text).length : 1;
    }
    return Math.max(1, total);
  }
  
  let offset = 0;
  const walker = editorDocument().createTreeWalker(li, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      let p = node.parentElement;
      while (p && p !== li) {
        if (/^(UL|OL)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node === range.startContainer) {
      offset += Math.min(range.startOffset, node.length);
      break;
    } else {
      offset += node.length;
    }
  }
  return offset;
}

export function setCaretOffsetInLi(li: HTMLElement, offset: number | null | undefined): void {
  if (offset === null || offset === undefined) {
    restoreCaretInLi(li);
    return;
  }
  const sel = editorWindow().getSelection();
  if (!sel) return;
  const range = editorDocument().createRange();
  let current = 0;
  let set = false;
  
  const walker = editorDocument().createTreeWalker(li, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      let p = node.parentElement;
      while (p && p !== li) {
        if (/^(UL|OL)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (current + node.length >= offset) {
      range.setStart(node, Math.max(0, offset - current));
      range.collapse(true);
      set = true;
      break;
    }
    current += node.length;
  }
  
  if (!set) {
    restoreCaretInLi(li);
    return;
  }
  
  sel.removeAllRanges();
  sel.addRange(range);
}

export function normalizeListStructure(container: Element | null): void {
  if (!container) return;

  // 1. A list directly inside a list belongs to the item above it
  for (const list of Array.from(container.querySelectorAll<HTMLElement>('ul, ol'))) {
    const outer = list.parentElement;
    if (!isList(outer)) continue;
    let li = list.previousElementSibling;
    if (li?.tagName !== 'LI') {
      li = document.createElement('li');
      (li as HTMLElement).style.listStyleType = 'none';
      outer.insertBefore(li, list);
    }
    li.appendChild(list);
  }

  // 2. Items that only hold a list
  for (const li of Array.from(container.querySelectorAll('li'))) {
    if (!li.parentElement || hasOwnContent(li)) continue;
    const sublists = sublistsOf(li);
    if (isIndentOnly(li)) {
      const above = li.previousElementSibling;
      if (above?.tagName === 'LI') above.append(...sublists);
      if (!sublistsOf(li).length && !li.querySelector('br')) li.remove();
    } else if (sublists.length === 1 && li.children.length === 1) {
      li.replaceWith(...Array.from(sublists[0].childNodes));
    }
  }

  // 3. Merge lists of the same kind that follow each other
  for (const list of Array.from(container.querySelectorAll<HTMLElement>('ul, ol'))) {
    if (!list.parentElement) continue;
    for (;;) {
      let next = list.nextSibling;
      while (next && next.nodeType === Node.TEXT_NODE && !(next.textContent || '').trim()) next = next.nextSibling;
      if (!isList(next) || next.tagName !== list.tagName) break;
      if ((next.getAttribute('type') || '1') !== (list.getAttribute('type') || '1')) break;
      if (next.style.listStyleType !== list.style.listStyleType) break;
      list.append(...Array.from(next.children));
      next.remove();
    }
  }
}

const BLOCK_TAGS = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|UL|OL|TABLE|TD|TH|PRE|HR)$/;

function isBlock(node: Node | null): boolean {
  return !!node && BLOCK_TAGS.test((node as Element).tagName || '');
}

/**
 * Turns the line into a list, heading or quote if it starts with the sign for it, such as "- ", "1. " or "# ".
 * Only this line changes: other lines of the same paragraph and the formats in the line stay.
 */
export function checkAndConvertBlockPrefix(container: Node, offset: number, editorEl: HTMLElement, selection: Selection | null): boolean {
  if (!container || container.nodeType !== Node.TEXT_NODE) return false;
  const parent = container.parentElement;
  const item = parent?.closest('li');
  if (item && editorEl.contains(item) && !checkboxOf(item) && /^\s*\[[ xX]?\]$/.test((container as Text).data.slice(0, offset)) && getFirstTextNode(item) === container) {
    // "[ ] " at the start of an item gives it a checkbox
    const isChecked = /x/i.test((container as Text).data.slice(0, offset));
    (container as Text).data = (container as Text).data.slice(offset);
    selection?.collapse(container, 0);
    toggleChecklist(editorEl);
    const checkbox = checkboxOf(item);
    if (checkbox) checkbox.checked = isChecked;
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  if (!parent || parent.closest('li, pre, code')) return false;
  if (parent.closest('[contenteditable]') !== editorEl && parent !== editorEl) return false;

  const prefix = (container.textContent || '').substring(0, offset).replace(/\u200B/g, '').trim();
  const isBullet = /^[*\-+•]$/.test(prefix);
  const isNumeric = /^\d{1,3}[.)]$/.test(prefix);
  const isAlpha = /^[a-zA-Z][.)]$/.test(prefix);
  const isChecklist = /^\[[ xX]?\]$/.test(prefix);
  const heading = /^#{1,4}$/.test(prefix) ? 'h' + prefix.length : prefix === '>' ? 'blockquote' : '';
  if (!isBullet && !isNumeric && !isAlpha && !isChecklist && !heading) return false;

  // The line: what lies between two line breaks or blocks. `first` is its first node inside the block.
  let first: Node = container;
  while (first.parentNode !== editorEl && !isBlock(first.parentNode)) {
    if (first.previousSibling && !(first.previousSibling.textContent === '' && first.previousSibling.nodeType === Node.TEXT_NODE)) return false;
    if (!first.parentNode) return false;
    first = first.parentNode;
  }
  const block = first.parentNode as HTMLElement;
  if (/^H[1-6]$/.test(block.tagName) && !heading) return false;
  for (let before = first.previousSibling; before; before = before.previousSibling) {
    if ((before as Element).tagName === 'BR' || isBlock(before)) break;
    if (before.nodeType === Node.ELEMENT_NODE || (before.textContent || '').replace(/[\s\u200B\u00A0]/g, '')) return false;
    first = before;
  }
  const line: Node[] = [];
  let after: Node | null = first;
  while (after && (after as Element).tagName !== 'BR' && !isBlock(after)) {
    line.push(after);
    after = after.nextSibling;
  }

  let target: HTMLElement;
  let added: HTMLElement;
  if (heading) {
    target = added = document.createElement(heading);
  } else {
    added = document.createElement(isBullet || isChecklist ? 'ul' : 'ol');
    target = document.createElement('li');
    if (isAlpha) added.setAttribute('type', prefix[0] === prefix[0].toUpperCase() ? 'A' : 'a');
    if (isNumeric) added.setAttribute('type', '1');
    if (isChecklist) {
      added.style.listStyleType = 'none';
      added.style.paddingLeft = '1.2rem';
      target.style.listStyleType = 'none';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.style.marginRight = '6px';
      checkbox.style.verticalAlign = 'middle';
      if (/x/i.test(prefix)) checkbox.checked = true;
      target.appendChild(checkbox);
    }
    added.appendChild(target);
  }

  const text = container as Text;
  text.data = text.data.substring(offset).replace(/^[\s\u00A0]+/, '');
  const breakBefore = first.previousSibling;
  target.append(...line);
  if (!(target.textContent || '').trim() && !target.querySelector('img')) {
    if (isChecklist) target.appendChild(document.createTextNode(' '));
    else target.innerHTML = '<br>';
  }

  // The line breaks around the line are not needed any more, because it is a block of its own now
  if ((after as Element | null)?.tagName === 'BR') {
    const lineBreak = after as Element;
    after = lineBreak.nextSibling;
    lineBreak.remove();
  }
  if ((breakBefore as Element | null)?.tagName === 'BR') (breakBefore as Element).remove();
  if (block === editorEl || /^(TD|TH)$/.test(block.tagName)) {
    block.insertBefore(added, after);
  } else {
    if (after) {
      const rest = block.cloneNode(false) as HTMLElement;
      rest.removeAttribute('id');
      while (after) {
        const next: Node | null = after.nextSibling;
        rest.appendChild(after);
        after = next;
      }
      block.after(rest);
    }
    block.after(added);
    if (!block.hasChildNodes() || (!(block.textContent || '').trim() && !block.querySelector('*'))) block.remove();
  }

  if (!heading && !isChecklist) normalizeListStructure(editorEl);
  if (isChecklist || !heading) {
    restoreCaretInLi(target, true);
  } else if (selection) {
    const range = editorDocument().createRange();
    const firstText = getFirstTextNode(target);
    if (firstText) range.setStart(firstText, 0);
    else range.selectNodeContents(target);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Moves neighbouring items of a list one level deeper: below the item above them, or just further in if there is none. */
function indentItems(items: HTMLElement[]): boolean {
  const listEl = items[0]?.parentElement;
  if (!isList(listEl)) return false;
  let above = items[0].previousElementSibling as HTMLElement | null;
  if (above?.tagName !== 'LI') {
    above = document.createElement('li');
    above.style.listStyleType = 'none';
    listEl.insertBefore(above, items[0]);
  }
  let sublist = sublistsOf(above).pop();
  if (!sublist || sublist.tagName !== listEl.tagName) {
    sublist = emptyListLike(listEl);
    above.appendChild(sublist);
  }
  sublist.append(...items);
  return true;
}

/** Moves neighbouring items of a sub-list one level up. What follows them in the sub-list stays at its level, below them. */
function outdentItems(items: HTMLElement[]): boolean {
  const listEl = items[0]?.parentElement;
  const parentLi = listEl?.parentElement;
  if (!isList(listEl) || !parentLi || parentLi.tagName !== 'LI' || !isList(parentLi.parentElement)) return false;

  const last = items[items.length - 1];
  const following: Element[] = [];
  for (let next = last.nextElementSibling; next; next = next.nextElementSibling) following.push(next);
  const laterLists = sublistsOf(parentLi).filter(list => listEl.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);

  parentLi.after(...items);
  if (following.length) {
    let sublist = sublistsOf(last).pop();
    if (!sublist || sublist.tagName !== listEl.tagName) {
      sublist = emptyListLike(listEl);
      last.appendChild(sublist);
    }
    sublist.append(...following);
  }
  last.append(...laterLists);
  if (!listEl.querySelector('li')) listEl.remove();
  if (isIndentOnly(parentLi) && !sublistsOf(parentLi).length) parentLi.remove();
  return true;
}

export function indentListItem(li: HTMLElement | null): boolean {
  return li ? indentItems([li]) : false;
}

export function outdentListItem(li: HTMLElement | null, _editorEl?: HTMLElement): boolean {
  if (!li || !isList(li.parentElement)) return false;
  if (outdentItems([li])) {
    restoreCaretInLi(li);
    return true;
  }
  return !!turnItemIntoParagraph(li);
}

/** Tab and Shift+Tab: moves all selected items by one level. They keep their levels among each other, and stay selected. */
export function moveSelectedListItems(selection: Selection, editorEl: HTMLElement, outdent: boolean): boolean {
  if (!collectSelectedListItems(selection, editorEl).length) return false;
  const restoreSelection = rememberSelection(selection, editorEl);
  normalizeListStructure(editorEl);
  restoreSelection();
  const items = collectSelectedListItems(selection, editorEl);

  if (outdent && selection.isCollapsed && items[0] && !items[0].parentElement?.closest('li')) {
    outdentListItem(items[0], editorEl);
    normalizeListStructure(editorEl);
    return true;
  }

  const groups: HTMLElement[][] = [];
  for (const li of items) {
    const group = groups[groups.length - 1];
    if (group && group[group.length - 1].nextElementSibling === li) group.push(li);
    else groups.push([li]);
  }
  for (const group of groups) {
    if (outdent) outdentItems(group);
    else indentItems(group);
  }
  normalizeListStructure(editorEl);
  restoreSelection();
  return true;
}

/** The list buttons of the toolbar: turns the selected lines into a list, or the items of such a list into paragraphs. */
export function checkboxOf(li: Element): HTMLInputElement | null {
  return Array.from(li.children).find((child): child is HTMLInputElement => child.matches('input[type="checkbox"]')) || null;
}

/** Gives the selected lines checkboxes. Lines that all have one already become plain text. */
export function toggleChecklist(editorEl: HTMLElement): void {
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount) return;
  let items = itemsInSelection(selection, editorEl);
  if (items.length && items.every(checkboxOf)) {
    const restoreSelection = rememberSelection(selection, editorEl);
    items.forEach(leaveList);
    normalizeListStructure(editorEl);
    restoreSelection();
    return;
  }

  const range = selection.getRangeAt(0);
  if (!items.length || selectedLines(editorEl, range).some(line => !line.container.closest('li'))) {
    toggleList(editorEl, 'ul');
    items = itemsInSelection(selection, editorEl);
  }
  for (const li of items) {
    if (checkboxOf(li)) continue;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.style.marginRight = '6px';
    checkbox.style.verticalAlign = 'middle';
    li.style.listStyleType = 'none';
    li.prepend(checkbox);
    if (!hasOwnText(li)) {
      Array.from(li.children).forEach(child => { if (child.tagName === 'BR') child.remove(); });
      checkbox.after(' ');
      if (items.length === 1) selection.collapse(checkbox.nextSibling, 1);
    }
  }
}

export function toggleList(editorEl: HTMLElement, tag: 'ul' | 'ol'): void {
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount) return;
  const items = itemsInSelection(selection, editorEl);
  const checkboxes = items.map(checkboxOf).filter(checkbox => !!checkbox);
  if (checkboxes.length) {
    // A checklist becomes a list with bullets or numbers
    checkboxes.forEach(checkbox => checkbox.remove());
    items.forEach(li => {
      li.style.listStyleType = '';
      if (li.parentElement && !Array.from(li.parentElement.children).some(checkboxOf)) li.parentElement.removeAttribute('style');
    });
    if (tag === 'ul' && items.every(li => li.parentElement?.tagName === 'UL')) return;
  } else if (items.length && items.every(li => li.parentElement?.tagName.toLowerCase() === tag)) {
    const restoreSelection = rememberSelection(selection, editorEl);
    items.forEach(leaveList);
    normalizeListStructure(editorEl);
    restoreSelection();
    return;
  }

  if (!items.length) {
    addList(editorEl, tag, selection);
    return;
  }

  const caretOffset = selection.isCollapsed ? getCaretOffsetInLi(items[0]) : null;
  const spans = new Set<Element>(editorEl.querySelectorAll('span'));
  editorDocument().execCommand(tag === 'ul' ? 'insertUnorderedList' : 'insertOrderedList', false);
  if (!selection.rangeCount) return;
  // The browser moves the caret to the start of the item and may write the colors of the item into the text
  editorEl.querySelectorAll('li span[style]').forEach(span => {
    if (!spans.has(span) && span.attributes.length === 1) span.replaceWith(...Array.from(span.childNodes));
  });
  const item = resolveLiFromBoundary(selection.anchorNode, selection.anchorOffset);
  if (item && caretOffset) setCaretOffsetInLi(item, caretOffset);
  // The browser leaves the list inside the paragraph, where no list may be
  const restoreSelection = rememberSelection(selection, editorEl);
  for (const list of Array.from(editorEl.querySelectorAll<HTMLElement>('p > ul, p > ol'))) {
    const p = list.parentElement;
    if (p && Array.from(p.childNodes).every(child => child === list || child.nodeName === 'BR' || !child.textContent)) p.replaceWith(list);
  }
  normalizeListStructure(editorEl);
  restoreSelection();
}

/** Makes each selected line an item. The texts themselves stay, so the selection does too. */
function addList(editorEl: HTMLElement, tag: 'ul' | 'ol', selection: Selection): void {
  const { startContainer, startOffset, endContainer, endOffset } = selection.getRangeAt(0);
  const added: HTMLElement[] = [];
  for (const { container, nodes } of selectedLines(editorEl, selection.getRangeAt(0))) {
    const list = document.createElement(tag);
    const li = document.createElement('li');
    list.appendChild(li);
    const isWhole = container !== editorEl && /^(P|DIV)$/.test(container.tagName) && nodes.length === container.childNodes.length;
    if (isWhole) container.before(list);
    else if (nodes.length) (nodes[0] as ChildNode).before(list);
    else container.prepend(list);
    li.append(...nodes);
    if (isWhole) container.remove();
    if (!li.hasChildNodes()) li.innerHTML = '<br>';
    added.push(li);
  }
  if (!added.length) return;
  normalizeListStructure(editorEl);
  if (hasOwnText(added[0]) && startContainer.nodeType === Node.TEXT_NODE && endContainer.nodeType === Node.TEXT_NODE) {
    selection.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
  } else {
    const last = added[added.length - 1];
    selection.setBaseAndExtent(added[0], 0, last, added.length > 1 ? last.childNodes.length : 0);
  }
}

/** Remembers the selection by the text it starts and ends in, because the lists around the text are changed. */
function rememberSelection(selection: Selection, editorEl: HTMLElement): () => void {
  const range = selection.getRangeAt(0);
  const collapsed = range.collapsed;
  const backward = !collapsed && selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  const holdsLists = (node: Node): boolean => node === editorEl || isList(node) || (node.nodeType === Node.ELEMENT_NODE && isIndentOnly(node as Element));
  let start: [Node, number] = [range.startContainer, range.startOffset];
  let end: [Node, number] = [range.endContainer, range.endOffset];
  if (holdsLists(start[0]) || holdsLists(end[0])) {
    const texts: Text[] = [];
    const walker = editorDocument().createTreeWalker(editorEl, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (range.intersectsNode(walker.currentNode)) texts.push(walker.currentNode as Text);
    const li = resolveLiFromBoundary(range.startContainer, range.startOffset);
    if (holdsLists(start[0])) start = texts.length ? [texts[0], 0] : [li || start[0], 0];
    if (holdsLists(end[0])) end = collapsed ? start : texts.length ? [texts[texts.length - 1], texts[texts.length - 1].length] : start;
  }
  const clamp = ([node, offset]: [Node, number]): [Node, number] =>
    [node, Math.min(offset, node.nodeType === Node.TEXT_NODE ? (node as Text).length : node.childNodes.length)];
  return () => {
    if (!editorEl.contains(start[0]) || !editorEl.contains(end[0])) return;
    const [from, to] = backward ? [clamp(end), clamp(start)] : [clamp(start), clamp(end)];
    selection.setBaseAndExtent(from[0], from[1], to[0], to[1]);
  };
}

/** Takes the item out of all its lists. Returns the paragraph with its text. */
export function leaveList(li: HTMLElement): HTMLElement | null {
  while (outdentItems([li]));
  return turnItemIntoParagraph(li);
}

function turnItemIntoParagraph(li: HTMLElement): HTMLElement | null {
  const listEl = li.parentElement;
  if (!isList(listEl) || !listEl.parentNode) return null;
  const sublists = sublistsOf(li);
  const p = document.createElement('p');
  p.append(...Array.from(li.childNodes).filter(child => !isList(child)));
  Array.from(p.children).forEach(child => {
    if (child.matches('input[type="checkbox"]')) child.remove();
  });
  if (!(p.textContent || '').trim() && p.children.length === 0) p.innerHTML = '<br>';

  // The line takes the place it had: after the items above it and before those below it
  const rest = listEl.cloneNode(false) as HTMLElement;
  while (li.nextSibling) rest.appendChild(li.nextSibling);
  listEl.after(p, ...sublists);
  if (rest.querySelector('li')) (sublists[sublists.length - 1] || p).after(rest);
  li.remove();
  if (!listEl.querySelector('li')) listEl.remove();

  const sel = editorWindow().getSelection();
  if (sel) {
    const range = editorDocument().createRange();
    if (p.firstChild) range.setStart(p.firstChild, 0);
    else range.selectNodeContents(p);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  return p;
}

/** Tab and Shift+Tab outside lists: moves the start of the selected lines, never the selected text itself. */
export function indentSelectedLines(range: Range, editorEl: HTMLElement, outdent: boolean): void {
  const SPACE = '\u00A0'.repeat(4);
  const blocks = Array.from(editorEl.querySelectorAll<HTMLElement>('p, div, h1, h2, h3, h4, h5, h6, blockquote'))
    .filter(el => range.intersectsNode(el) && !el.querySelector('p, div, h1, h2, h3, h4, h5, h6, blockquote, ul, ol, table')
      && !el.closest('li, table, pre') && el.closest('[contenteditable]') === editorEl);
  for (const block of blocks) {
    const first = getFirstTextNode(block);
    if (outdent) {
      const spaces = /^[ \u00A0]{1,4}/.exec(first?.data || '');
      if (first && spaces) first.deleteData(0, spaces[0].length);
    } else if ((block.textContent || '').trim()) {
      first?.insertData(0, SPACE);
    }
  }
}
