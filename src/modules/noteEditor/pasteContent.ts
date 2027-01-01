// Inserts pasted text where the caret is, and copies tasks and decisions as a whole.
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { removeTypedMarker } from './lists';
import { closestMarker } from './noteMarkers';
import { hasContent, isBlockNode } from './selectedText';
import { saveUndoState } from './undo';

declare function escH(value: string): string;

const isBlock = (node: Node | null | undefined): boolean => isBlockNode(node) || (node as Element | null)?.tagName === 'FIGURE';
const isList = (node: Node | null | undefined): boolean => /^(UL|OL)$/.test((node as Element | null)?.tagName || '');

function caretAt(node: Node, offset: number): void {
  editorWindow().getSelection()?.collapse(node, offset);
}

function makeBlock(tag: string, nodes: Node[] = []): HTMLElement {
  const el = document.createElement(tag);
  el.append(...nodes);
  return el;
}

/** Text between the blocks becomes a block as well. */
function toBlocks(holder: HTMLElement): HTMLElement[] {
  const blocks: HTMLElement[] = [];
  let run: Node[] = [];
  const endRun = (): void => {
    if (run.some(hasContent)) blocks.push(makeBlock('p', run));
    run = [];
  };
  for (const node of Array.from(holder.childNodes)) {
    if (isBlock(node)) {
      endRun();
      blocks.push(node as HTMLElement);
    } else {
      run.push(node);
    }
  }
  endRun();
  return blocks;
}

function toItems(blocks: HTMLElement[]): HTMLElement[] {
  return blocks.flatMap(block => {
    if (isList(block)) return Array.from(block.children).filter(child => child.tagName === 'LI') as HTMLElement[];
    return [makeBlock('li', /^(P|DIV|H[1-6]|BLOCKQUOTE)$/.test(block.tagName) ? Array.from(block.childNodes) : [block])];
  });
}

/** Adds the nodes to the text of the item, which ends before its sub-list. */
function addToItem(li: HTMLElement, nodes: Node[]): void {
  const place = Array.from(li.children).find(isList) || null;
  nodes.forEach(node => li.insertBefore(node, isList(node) ? null : place));
}

function pasteIntoItem(li: HTMLElement, items: HTMLElement[], range: Range): void {
  items.forEach(removeTypedMarker);
  const subLists = Array.from(li.children).filter(isList);
  const tailRange = editorDocument().createRange();
  tailRange.setStart(range.startContainer, range.startOffset);
  if (subLists[0]) tailRange.setEndBefore(subLists[0]);
  else tailRange.setEnd(li, li.childNodes.length);
  const tail = Array.from(tailRange.extractContents().childNodes).filter(hasContent);

  Array.from(li.childNodes).forEach(node => {
    if (!isList(node) && !hasContent(node) && (node as Element).tagName !== 'INPUT') node.remove();
  });
  const [first, ...others] = items;
  if (li.querySelector(':scope > input')) first.querySelector(':scope > input')?.remove();
  subLists.forEach(list => list.remove());
  li.append(...Array.from(first.childNodes));
  let last = li;
  for (const item of others) {
    last.after(item);
    last = item;
  }
  // The caret goes between the pasted text and the text that was behind it
  const mark = document.createTextNode('');
  addToItem(last, [mark, ...tail]);
  if (subLists.length) last.append(...subLists);
  if (!hasContent(li)) li.prepend(document.createElement('br'));
  putCaretAtMark(mark);
}

function putCaretAtMark(mark: Text): void {
  const before = mark.previousSibling;
  const parent = mark.parentNode as Node;
  const index = Array.prototype.indexOf.call(parent.childNodes, mark);
  mark.remove();
  if (before?.nodeType === Node.TEXT_NODE) caretAt(before, (before as Text).length);
  else caretAt(parent, index);
}

function pasteIntoBlock(block: HTMLElement, blocks: HTMLElement[], range: Range): void {
  const tailRange = editorDocument().createRange();
  tailRange.selectNodeContents(block);
  tailRange.setStart(range.startContainer, range.startOffset);
  const tail = Array.from(tailRange.extractContents().childNodes).filter(hasContent);
  const [first] = blocks;
  let rest = blocks;
  if (hasContent(block)) {
    if (first.tagName === 'P') {
      block.append(...Array.from(first.childNodes));
      rest = blocks.slice(1);
    }
    block.after(...rest);
  } else {
    block.replaceWith(...rest);
  }

  let last = rest[rest.length - 1] || block;
  if (tail.length && last.tagName !== 'P') {
    const below = makeBlock(block.tagName);
    last.after(below);
    last = below;
  } else if (/^(TABLE|HR|FIGURE|PRE)$/.test(last.tagName)) {
    const below = last.nextElementSibling?.tagName === 'P' ? (last.nextElementSibling as HTMLElement) : makeBlock('p', [document.createElement('br')]);
    if (!below.isConnected) last.after(below);
    caretAt(below, 0);
    return;
  }
  const mark = document.createTextNode('');
  const end = isList(last) ? Array.from(last.querySelectorAll('li')).pop() || last : last;
  end.append(mark, ...tail);
  putCaretAtMark(mark);
}

/** Inserts cleaned HTML at the caret, in place of the selected text. */
export function pasteHtml(editorEl: HTMLElement, html: string): void {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount || !editorEl.contains(selection.getRangeAt(0).commonAncestorContainer)) {
    editorDocument().execCommand('insertHTML', false, html);
    return;
  }
  const holder = document.createElement('div');
  holder.innerHTML = html;

  if (closestMarker(selection.getRangeAt(0).commonAncestorContainer)) {
    // A task or decision is one line of text
    holder.querySelectorAll('p, li, td, th, h1, h2, h3, br, blockquote, pre').forEach(el => el.before(' '));
    const text = (holder.textContent || '').replace(/\s+/g, ' ').trim();
    editorDocument().execCommand('insertText', false, text);
    return;
  }
  if (!Array.from(holder.childNodes).some(isBlock)) {
    editorDocument().execCommand('insertHTML', false, html);
    return;
  }

  const blocks = toBlocks(holder);
  const [first] = blocks;
  if (!first) return;
  if (blocks.length === 1 && /^(P|DIV)$/.test(first.tagName)) {
    editorDocument().execCommand('insertHTML', false, first.innerHTML);
    return;
  }

  saveUndoState(editorEl);
  if (!selection.isCollapsed) editorDocument().execCommand('delete', false);
  const range = selection.getRangeAt(0);
  const element = range.startContainer.nodeType === Node.ELEMENT_NODE ? (range.startContainer as Element) : range.startContainer.parentElement;
  const place = element?.closest<HTMLElement>('li, p, div, h1, h2, h3, h4, h5, h6, blockquote, td, th, pre') || null;
  if (!place || place === editorEl || !editorEl.contains(place) || /^(TD|TH|PRE)$/.test(place.tagName)) {
    const last = blocks[blocks.length - 1];
    if (place === editorEl && !hasContent(editorEl)) editorEl.replaceChildren();
    const at = selection.getRangeAt(0);
    const content = document.createDocumentFragment();
    content.append(...blocks);
    at.insertNode(content);
    if (/^(TABLE|HR|FIGURE)$/.test(last.tagName)) {
      const below = makeBlock('p', [document.createElement('br')]);
      last.after(below);
      caretAt(below, 0);
    } else {
      const end = editorDocument().createRange();
      end.selectNodeContents(last);
      end.collapse(false);
      selection.removeAllRanges();
      selection.addRange(end);
    }
    return;
  }
  if (blocks.length === 1 && /^H[1-6]$/.test(first.tagName) && hasContent(place)) {
    editorDocument().execCommand('insertHTML', false, first.innerHTML);
    return;
  }
  if (place.tagName === 'LI') pasteIntoItem(place, toItems(blocks), range);
  else pasteIntoBlock(place, blocks, range);
}

/** Inserts plain text. Each line becomes an item in a list, and a space in a task or decision. */
export function pasteText(editorEl: HTMLElement, text: string): void {
  const selection = editorWindow().getSelection();
  const node = selection?.rangeCount ? selection.getRangeAt(0).startContainer : null;
  const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  if (closestMarker(node)) {
    editorDocument().execCommand('insertText', false, lines.map(line => line.trim()).filter(Boolean).join(' '));
  } else if (lines.length > 1 && element && editorEl.contains(element) && !element.closest('pre')) {
    const place = element.closest('li, td, th')?.tagName;
    if (place === 'TD' || place === 'TH') {
      editorDocument().execCommand('insertText', false, lines.join('\n'));
      return;
    }
    const kept = place === 'LI' ? lines.filter((line, i) => i === 0 || line.trim()) : lines;
    const toHtml = (line: string): string => escH(place === 'LI' ? line.trim() : line).replace(/^\s+/, spaces => '\u00A0'.repeat(spaces.length));
    pasteHtml(editorEl, kept.map(line => `<p>${toHtml(line) || (place === 'LI' ? '' : '<br>')}</p>`).join(''));
  } else {
    editorDocument().execCommand('insertText', false, lines.length > 1 ? text : lines[0]);
  }
}

const KEPT_AROUND = 'ul, ol, table, thead, tbody, tr, b, strong, i, em, u, s, mark, code, a';

/**
 * The browser leaves the labels of tasks and decisions out of a copy, because they cannot be selected as text.
 * Without them, the copy would be no task. Returns true if the selection was copied here.
 */
export function copyWithMarkers(e: ClipboardEvent, editorEl: HTMLElement): boolean {
  const selection = editorWindow().getSelection();
  if (!e.clipboardData || !selection?.rangeCount || selection.isCollapsed || editorEl.querySelector('.editor-img-selected')) return false;
  const range = selection.getRangeAt(0);
  if (!editorEl.contains(range.commonAncestorContainer) || closestMarker(range.commonAncestorContainer)) return false;
  const holder = document.createElement('div');
  holder.append(range.cloneContents());
  if (!holder.querySelector('.note-todo-badge, .pill-decision')) return false;
  const common = range.commonAncestorContainer;
  for (let up = common.nodeType === Node.ELEMENT_NODE ? (common as Element) : common.parentElement; up && up !== editorEl; up = up.parentElement) {
    if (!up.matches(KEPT_AROUND)) {
      if (up.matches('li, td, th, p, blockquote')) break;
      continue;
    }
    const around = up.cloneNode(false) as HTMLElement;
    around.append(...Array.from(holder.childNodes));
    holder.append(around);
  }
  e.preventDefault();
  e.clipboardData.setData('text/html', `<meta charset="utf-8">${holder.innerHTML}`);
  e.clipboardData.setData('text/plain', selection.toString());
  return true;
}
