// The selected text and its lines, and the formats that apply to exactly this text.
import { isElement } from '../../services/nodes';
import { editorDocument, editorWindow } from '../../services/noteSessions';

const BLOCKS = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|UL|OL|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|PRE|HR)$/;
const ONLY_BLOCKS_INSIDE = /^(UL|OL|TABLE|THEAD|TBODY|TFOOT|TR)$/;
const INLINE_FORMATS = 'b, strong, i, em, u, s, strike, del, mark, code, a, span, font';

export function isBlockNode(node: Node | null | undefined): node is HTMLElement {
  return !!node && BLOCKS.test((node as Element).tagName || '');
}

export function isBlank(text: string | null | undefined): boolean {
  return !(text || '').replace(/[\s\u200B\u00A0]/g, '');
}

/** Whether there is anything to see in the node: text, a picture or a checkbox. */
export function hasContent(node: Node): boolean {
  return !isBlank(node.textContent) || (node.nodeType !== Node.TEXT_NODE && !!(node as Element).querySelector?.('img, input, table, hr'));
}

/** A line of text: neighbouring nodes in a block, such as a paragraph, an item or a cell. */
export interface TextLine {
  container: HTMLElement;
  nodes: Node[];
}

function collectLines(container: HTMLElement, lines: TextLine[]): void {
  const children = Array.from(container.childNodes);
  const hasBlocks = children.some(isBlockNode);
  if (!hasBlocks) {
    if (!ONLY_BLOCKS_INSIDE.test(container.tagName) && container.tagName !== 'HR') lines.push({ container, nodes: children });
    return;
  }
  let nodes: Node[] = [];
  const endLine = (): void => {
    if (!ONLY_BLOCKS_INSIDE.test(container.tagName) && nodes.some(node => hasContent(node) || (node as Element).matches?.('img, input'))) {
      lines.push({ container, nodes });
    }
    nodes = [];
  };
  for (const child of children) {
    if (isBlockNode(child)) {
      endLine();
      collectLines(child, lines);
    } else {
      nodes.push(child);
    }
  }
  endLine();
}

export function rangeOfLine(line: TextLine): Range {
  const range = editorDocument().createRange();
  if (line.nodes.length) {
    range.setStartBefore(line.nodes[0]);
    range.setEndAfter(line.nodes[line.nodes.length - 1]);
  } else {
    range.selectNodeContents(line.container);
  }
  return range;
}

/** The part of the range that is in the line, or null if none is. */
export function rangeInLine(range: Range, line: TextLine): Range | null {
  const part = rangeOfLine(line);
  if (range.comparePoint(part.endContainer, part.endOffset) < 0 || range.comparePoint(part.startContainer, part.startOffset) > 0) return null;
  if (part.comparePoint(range.startContainer, range.startOffset) === 0) part.setStart(range.startContainer, range.startOffset);
  if (part.comparePoint(range.endContainer, range.endOffset) === 0) part.setEnd(range.endContainer, range.endOffset);
  return part;
}

export function selectedLines(editorEl: HTMLElement, range: Range): TextLine[] {
  const all: TextLine[] = [];
  collectLines(editorEl, all);
  const lines = all.filter(line => rangeInLine(range, line));
  if (range.collapsed || lines.length < 2) return lines.slice(0, range.collapsed ? 1 : undefined);
  // A selection often reaches the start of the next line or begins at the end of the line above, which are not meant
  const untouched = (line: TextLine): boolean => {
    const part = rangeInLine(range, line);
    return !part || (hasContent(rangeOfLine(line).cloneContents()) && !hasContent(part.cloneContents()));
  };
  return lines.filter((line, i) => (i > 0 && i < lines.length - 1) || !untouched(line));
}

/** The text nodes in the range that can be formatted. Text of mentions, tasks and decisions counts only from within them. */
function textsInRange(editorEl: HTMLElement, range: Range): Text[] {
  const hostOf = (node: Node): Element | null => {
    const host = (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement)?.closest('[contenteditable]') || null;
    return host && editorEl.contains(host) ? host : editorEl;
  };
  const host = hostOf(range.commonAncestorContainer);
  const texts: Text[] = [];
  const walker = editorDocument().createTreeWalker(editorEl, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (!text.length || !range.intersectsNode(text) || hostOf(text) !== host) continue;
    if (text.parentElement && ONLY_BLOCKS_INSIDE.test(text.parentElement.tagName)) continue;
    if (isBlank(text.data) && isBlockNode(text.parentElement) && Array.from(text.parentElement?.children || []).some(isBlockNode)) continue;
    if (text === range.startContainer && range.startOffset >= text.length) continue;
    if (text === range.endContainer && range.endOffset === 0) continue;
    texts.push(text);
  }
  return texts;
}

function closestIn(editorEl: HTMLElement, node: Node, selector: string): HTMLElement | null {
  const found = node.parentElement?.closest<HTMLElement>(selector) || null;
  return found && found !== editorEl && editorEl.contains(found) ? found : null;
}

/** Whether all of the selected text has the format. */
export function isFormatted(editorEl: HTMLElement, range: Range, selector: string): boolean {
  const texts = textsInRange(editorEl, range);
  const visible = texts.filter(text => !isBlank(text.data));
  const checked = visible.length ? visible : texts;
  return checked.length > 0 && checked.every(text => closestIn(editorEl, text, selector));
}

/** Cuts the texts at the ends of the range, so that whole text nodes are selected. */
function cutTexts(editorEl: HTMLElement, range: Range): Text[] {
  const { startContainer, startOffset, endContainer, endOffset } = range;
  return textsInRange(editorEl, range).map(text => {
    if (text === endContainer && endOffset < text.length) text.splitText(endOffset);
    return text === startContainer && startOffset > 0 ? text.splitText(startOffset) : text;
  });
}

function selectTexts(texts: Text[]): void {
  const selection = editorWindow().getSelection();
  const last = texts[texts.length - 1];
  if (!selection || !last) return;
  const range = editorDocument().createRange();
  range.setStart(texts[0], 0);
  range.setEnd(last, last.length);
  selection.removeAllRanges();
  selection.addRange(range);
}

function unwrap(el: Element): void {
  el.replaceWith(...Array.from(el.childNodes));
}

/** Removes the format around the text only: the parts before and after it keep the format. */
function removeAround(editorEl: HTMLElement, text: Text | HTMLImageElement, selector: string): void {
  for (let el = closestIn(editorEl, text, selector); el; el = closestIn(editorEl, text, selector)) {
    const rest = editorDocument().createRange();
    rest.setStartAfter(text);
    rest.setEndAfter(el);
    const after = rest.extractContents();
    if (after.textContent || after.querySelector('img, br')) el.after(after);
    const own = editorDocument().createRange();
    own.setStartBefore(text);
    own.setEndAfter(el);
    const middle = own.extractContents();
    const inner = middle.firstElementChild;
    el.after(middle);
    if (!el.textContent && !el.querySelector('img, br')) el.remove();
    if (!inner) return;
    unwrap(inner);
  }
}

export function removeFormat(editorEl: HTMLElement, range: Range, selector: string): void {
  const texts = cutTexts(editorEl, range);
  const pictures = Array.from(editorEl.querySelectorAll('img')).filter(img => range.intersectsNode(img) && !img.closest('[contenteditable="false"]'));
  [...texts, ...pictures].forEach(node => removeAround(editorEl, node, selector));
  selectTexts(texts);
}

/** Puts the selected text of each line into an element. Formats in the text and the lines themselves stay. */
export function addFormat(editorEl: HTMLElement, range: Range, selector: string, create: () => HTMLElement): void {
  const texts = cutTexts(editorEl, range);
  const selected = new Set<Node>(texts);
  const onlySelected = (el: Element): boolean => {
    const walker = editorDocument().createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if ((walker.currentNode as Text).length && !selected.has(walker.currentNode)) return false;
    return true;
  };
  const tops: ChildNode[] = [];
  for (const text of texts) {
    if (closestIn(editorEl, text, selector)) continue;
    let top: ChildNode = text;
    for (let up = top.parentElement; up && up !== editorEl && up.matches(INLINE_FORMATS) && !up.hasAttribute('contenteditable') && onlySelected(up); up = top.parentElement) top = up;
    if (!tops.includes(top)) tops.push(top);
  }

  for (let i = 0; i < tops.length;) {
    // Neighbours get one element, also with a mention or picture between them
    const group: ChildNode[] = [tops[i++]];
    for (let next = group[0].nextSibling, between: ChildNode[] = []; next && i < tops.length; next = next.nextSibling) {
      if (next === tops[i]) {
        group.push(...between, next);
        between = [];
        i++;
      } else if (next.nodeType === Node.TEXT_NODE ? !(next as Text).length : (next as Element).matches('img, [contenteditable="false"]')) {
        between.push(next);
      } else {
        break;
      }
    }
    if (isBlank(group.map(node => node.textContent).join('')) && isBlockNode(group[0].parentElement) && tops.length > 1) continue;
    const el = create();
    group[0].before(el);
    el.append(...group);
    el.querySelectorAll(selector).forEach(inner => { if (!inner.closest('[contenteditable="false"]')) unwrap(inner); });
    const isSame = (node: Node | null): node is HTMLElement => isElement(node) && node.tagName === el.tagName && !el.attributes.length && !node.attributes.length;
    if (isSame(el.previousSibling)) {
      el.prepend(...Array.from(el.previousSibling.childNodes));
      el.previousSibling.remove();
    }
    if (isSame(el.nextSibling)) {
      el.append(...Array.from(el.nextSibling.childNodes));
      el.nextSibling.remove();
    }
  }
  selectTexts(texts);
}

/** Ends the format at the caret, so that the text typed next has none. In the middle, the rest keeps it. */
export function leaveFormat(el: Element): void {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount || !el.parentNode) return;
  const rest = selection.getRangeAt(0).cloneRange();
  if (!el.contains(rest.endContainer)) return;
  rest.collapse(false);
  rest.setEndAfter(el);
  const after = rest.extractContents();
  // Without this character, browsers would put the caret back into the format
  const place = document.createTextNode('\u200B');
  el.after(place);
  if ((after.textContent || '').replace(/\u200B/g, '') || after.querySelector('img')) place.after(after);
  if (!(el.textContent || '').replace(/\u200B/g, '') && !el.querySelector('img')) el.remove();
  selection.collapse(place, 1);
}

/** Puts the focus into the editor, but keeps the caret where it is, also within a task or decision. */
export function focusEditor(editorEl: HTMLElement): void {
  const selection = editorWindow().getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  if (!editorEl.contains(editorDocument().activeElement) || !range || !editorEl.contains(range.commonAncestorContainer)) editorEl.focus();
  if (selection && range && editorEl.contains(range.commonAncestorContainer)) {
    const now = selection.rangeCount ? selection.getRangeAt(0) : null;
    if (now && now.startContainer === range.startContainer && now.startOffset === range.startOffset
      && now.endContainer === range.endContainer && now.endOffset === range.endOffset) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
