// Headings, quotes, code blocks, lines and tables: what applies to whole lines of the text.
import { isTextNode } from '../../services/nodes';
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { leaveList } from './lists';
import { closestMarker } from './noteMarkers';
import { hasContent, isBlockNode, rangeOfLine, selectedLines, type TextLine } from './selectedText';

const LINE_BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE)$/;

function currentRange(editorEl: HTMLElement): Range | null {
  const selection = editorWindow().getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return range && editorEl.contains(range.commonAncestorContainer) ? range : null;
}

function isWithin(editorEl: HTMLElement, line: TextLine, selector: string): boolean {
  const found = line.container.closest(selector);
  return !!found && found !== editorEl && editorEl.contains(found);
}

/** Remembers the selection by its texts, because the blocks around them are replaced. */
function rememberTexts(range: Range): () => boolean {
  const { startContainer, startOffset, endContainer, endOffset } = range;
  return () => {
    if (startContainer.nodeType !== Node.TEXT_NODE || endContainer.nodeType !== Node.TEXT_NODE || !startContainer.isConnected || !endContainer.isConnected) return false;
    editorWindow().getSelection()?.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
    return true;
  };
}

function putCaretAtEnd(el: Node): void {
  const selection = editorWindow().getSelection();
  const range = editorDocument().createRange();
  range.selectNodeContents(el);
  // An empty line only has a line break: the caret goes before it
  range.collapse(!(el.textContent || ''));
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Takes the block out of the quote. What is above and below it stays a quote. */
function leaveQuote(editorEl: HTMLElement, block: HTMLElement): void {
  for (let quote = block.parentElement?.closest('blockquote'); quote && editorEl.contains(quote) && quote !== editorEl; quote = block.parentElement?.closest('blockquote')) {
    if (block.parentElement !== quote) return;
    const below = quote.cloneNode(false) as HTMLElement;
    while (block.nextSibling) below.appendChild(block.nextSibling);
    quote.after(block);
    if (hasContent(below)) block.after(below);
    if (!hasContent(quote)) quote.remove();
  }
}

/** Makes the line a block of its own that is in no list, and returns this block. */
function ownBlock(line: TextLine): HTMLElement {
  if (line.container.tagName === 'LI') {
    const p = leaveList(line.container);
    if (p) return p;
  }
  if (LINE_BLOCK.test(line.container.tagName) && !line.container.id && !Array.from(line.container.childNodes).some(isBlockNode)) return line.container;
  const p = document.createElement('p');
  if (line.nodes.length) (line.nodes[0] as ChildNode).before(p);
  else line.container.prepend(p);
  p.append(...line.nodes);
  if (!p.hasChildNodes()) p.innerHTML = '<br>';
  return p;
}

function changeTag(block: HTMLElement, tag: string): HTMLElement[] {
  if (block.tagName === 'PRE') {
    const texts = (block.textContent || '').replace(/\n+$/, '').split('\n');
    const lines = texts.map(text => {
      const el = document.createElement(tag);
      if (text) el.textContent = text;
      else el.innerHTML = '<br>';
      return el;
    });
    block.replaceWith(...lines);
    return lines;
  }
  if (block.tagName.toLowerCase() === tag) return [block];
  const el = document.createElement(tag);
  el.append(...Array.from(block.childNodes));
  if (!el.hasChildNodes()) el.innerHTML = '<br>';
  block.replaceWith(el);
  return [el];
}

/** Gives the selected lines the tag, such as h2 or blockquote. Lines that all have it already become plain text. */
export function setBlockTag(editorEl: HTMLElement, tag: string, keepLists = false): void {
  const range = currentRange(editorEl);
  if (!range) return;
  const selected = selectedLines(editorEl, range);
  if (!selected.length) return;
  const wanted = tag !== 'p' && selected.every(line => isWithin(editorEl, line, tag)) ? 'p' : tag;
  // A line that is plain text already stays as it is
  const lines = wanted === 'p'
    ? selected.filter(line => line.container.tagName !== 'P' || isWithin(editorEl, line, 'blockquote')).filter(line => !keepLists || !isWithin(editorEl, line, 'li'))
    : selected;
  if (!lines.length) return;

  const restore = rememberTexts(range);
  let last: HTMLElement | null = null;
  for (const line of lines) {
    const block = ownBlock(line);
    if (wanted === 'p' || wanted === 'blockquote') leaveQuote(editorEl, block);
    const changed = changeTag(block, wanted);
    last = changed[changed.length - 1];
  }
  if (!restore() && last) putCaretAtEnd(last);
}

/** Turns headings and code into plain lines, because no list may be inside them. */
export function preparePlainLines(editorEl: HTMLElement): void {
  const range = currentRange(editorEl);
  if (!range) return;
  const lines = selectedLines(editorEl, range).filter(line => /^(H[1-6]|PRE)$/.test(line.container.tagName));
  if (!lines.length) return;
  const restore = rememberTexts(range);
  let last: HTMLElement | null = null;
  for (const line of lines) {
    const changed = changeTag(line.container, 'p');
    last = changed[changed.length - 1];
  }
  if (!restore() && last) putCaretAtEnd(last);
}

function plainText(nodes: Node[]): string {
  return nodes.map(node => {
    if (node.nodeType === Node.TEXT_NODE) return (node as Text).data;
    return (node as Element).tagName === 'BR' ? '\n' : plainText(Array.from(node.childNodes));
  }).join('');
}

/** Puts the selected lines into one code block, or turns a code block back into text. */
export function toggleCodeBlock(editorEl: HTMLElement): void {
  const range = currentRange(editorEl);
  if (!range) return;
  const lines = selectedLines(editorEl, range);
  if (!lines.length) return;
  if (lines.every(line => isWithin(editorEl, line, 'pre'))) {
    setBlockTag(editorEl, 'p');
    return;
  }

  const blocks = lines.map(ownBlock);
  const text = blocks.map(block => plainText(Array.from(block.childNodes)).replace(/\u200B/g, '').replace(/\u00A0/g, ' ').replace(/\n$/, '')).join('\n');
  const pictures = blocks.flatMap(block => Array.from(block.querySelectorAll('img')));
  const pre = document.createElement('pre');
  const code = document.createElement('code');
  // A code block without a line break at its end would show no empty last line
  code.textContent = text || '\n';
  pre.appendChild(code);
  blocks[0].before(pre);
  if (pictures.length) {
    const p = document.createElement('p');
    p.append(...pictures);
    pre.after(p);
  }
  blocks.forEach(block => block.remove());
  const selection = editorWindow().getSelection();
  if (code.firstChild) selection?.collapse(code.firstChild, text.length);
}

/** Divides the paragraph around a block, because no block may be inside a paragraph. */
export function splitLineAround(block: HTMLElement): void {
  const line = block.parentElement;
  if (!line || !/^(P|H[1-6])$/.test(line.tagName)) return;
  const below = line.cloneNode(false) as HTMLElement;
  while (block.nextSibling) below.append(block.nextSibling);
  line.after(block);
  if (hasContent(below)) block.after(below);
  if (!hasContent(line)) line.remove();
}

/** Inserts a line or table below the selected text. With the caret in a paragraph, the text is divided there. */
export function insertBlockHtml(editorEl: HTMLElement, html: string): void {
  const range = currentRange(editorEl);
  const selection = editorWindow().getSelection();
  if (!range || !selection) return;
  const lines = selectedLines(editorEl, range);
  const line = lines[lines.length - 1];

  const holder = document.createElement('div');
  holder.innerHTML = html;
  const block = holder.firstElementChild as HTMLElement;
  if (!line) {
    editorEl.append(block);
  } else if (LINE_BLOCK.test(line.container.tagName) && line.container !== editorEl) {
    const { container } = line;
    container.after(block);
    if (container.tagName === 'P') {
      const rest = editorDocument().createRange();
      rest.selectNodeContents(container);
      rest.setStart(range.endContainer, range.endOffset);
      const text = rest.cloneContents();
      // The caret may be within a task, which is not divided
      if (range.collapsed && hasContent(text) && !text.querySelector('[contenteditable="false"]') && !closestMarker(range.endContainer)) {
        const below = document.createElement('p');
        below.append(rest.extractContents());
        block.after(below);
      }
      if (!hasContent(container)) container.remove();
    }
  } else {
    const end = rangeOfLine(line);
    end.collapse(false);
    end.insertNode(block);
  }
  if (block.parentElement?.closest('li, td, th')) {
    if (block.classList.contains('note-math-block')) {
      const place = isTextNode(block.nextSibling) ? block.nextSibling : document.createTextNode('\u200B');
      if (!place.isConnected) block.after(place);
      selection.collapse(place, place.data === '\u200B' ? 1 : 0);
    } else {
      selection.collapse(line.container, Array.prototype.indexOf.call(line.container.childNodes, block));
    }
    return;
  }
  const below = document.createElement('p');
  below.innerHTML = '<br>';
  block.after(below);
  putCaretAtEnd(below);
}

/** Enter in a code block: a new line, or a paragraph below the block after an empty last line. */
export function breakLineInCode(pre: HTMLElement): void {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const before = editorDocument().createRange();
  before.selectNodeContents(pre);
  before.setEnd(range.startContainer, range.startOffset);
  const offset = before.toString().length;
  const text = pre.textContent || '';
  if (isLeaving(text, offset)) {
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    (pre.querySelector('code') || pre).textContent = text.replace(/\n+$/, '');
    pre.after(p);
    if (!pre.textContent) pre.remove();
    putCaretAtEnd(p);
    return;
  }
  // The last line break is not shown, so the end of the block needs a second one
  const code = pre.querySelector('code') || pre;
  code.textContent = `${text.slice(0, offset)}\n${text.slice(offset) || '\n'}`;
  if (code.firstChild) selection.collapse(code.firstChild, offset + 1);
}

/** Puts pasted text into a code block as it is. */
export function insertTextInCode(pre: HTMLElement, text: string): void {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount || !text) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const before = editorDocument().createRange();
  before.selectNodeContents(pre);
  before.setEnd(range.startContainer, range.startOffset);
  const offset = before.toString().length;
  const old = pre.textContent || '';
  const code = pre.querySelector('code') || pre;
  code.textContent = old.slice(0, offset) + text + old.slice(offset);
  if (code.firstChild) selection.collapse(code.firstChild, offset + text.length);
}

function isLeaving(text: string, offset: number): boolean {
  return /^\n?$/.test(text.slice(offset)) && (offset === 0 || text[offset - 1] === '\n');
}
