// Puts tasks and decisions around the selected text.
import { isElement } from '../../services/nodes';
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { hasContent, rangeInLine, selectedLines } from './selectedText';

const MARKERS = '.note-todo, .note-decision-wrapper';

export function closestMarker(node: Node | null): HTMLElement | null {
  return (node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement)?.closest<HTMLElement>(MARKERS) || null;
}

/** Leaves the spaces at both ends outside, so that the words do not stick to the marker. */
function withoutOuterSpaces(range: Range): Range {
  const { startContainer: start, endContainer: end } = range;
  if (start.nodeType === Node.TEXT_NODE) {
    const limit = start === end ? range.endOffset : (start as Text).length;
    while (range.startOffset < limit && /\s/.test((start as Text).data[range.startOffset])) range.setStart(start, range.startOffset + 1);
  }
  if (end.nodeType === Node.TEXT_NODE) {
    const limit = start === end ? range.startOffset : 0;
    while (range.endOffset > limit && /\s/.test((end as Text).data[range.endOffset - 1])) range.setEnd(end, range.endOffset - 1);
  }
  return range;
}

/**
 * Creates a marker for each selected line, or an empty one at the caret. The formats, links and mentions in the
 * text stay, and pictures follow the marker. `create` returns the marker and its element for the text.
 */
export async function markSelection(
  editorEl: HTMLElement,
  placeholder: string,
  create: (text: string) => Promise<{ marker: HTMLElement; textEl: HTMLElement }> | { marker: HTMLElement; textEl: HTMLElement },
): Promise<HTMLElement[]> {
  const selection = editorWindow().getSelection();
  if (!selection?.rangeCount || !editorEl.contains(selection.getRangeAt(0).commonAncestorContainer)) return [];
  const range = selection.getRangeAt(0).cloneRange();
  const around = [closestMarker(range.startContainer), closestMarker(range.endContainer)];
  if (around[0] && around[0] === around[1]) {
    // No marker can be inside another one, so the new one follows it
    range.setStartAfter(around[0]);
    range.collapse(true);
  } else {
    if (around[0]) range.setStartBefore(around[0]);
    if (around[1]) range.setEndAfter(around[1]);
  }

  const parts = range.toString().trim()
    ? selectedLines(editorEl, range).map(line => rangeInLine(range, line)).filter((part): part is Range => !!part && !!part.toString().trim()).map(withoutOuterSpaces)
    : [];
  if (!parts.length) {
    range.collapse(false);
    parts.push(range);
  }

  const texts: HTMLElement[] = [];
  for (const part of parts) {
    const content = part.cloneContents();
    content.querySelectorAll('.note-todo-badge, .pill-decision, .todo-urgency-label').forEach(el => el.remove());
    content.querySelectorAll(MARKERS).forEach(el => el.replaceWith((el.textContent || '').trim()));
    const pictures = Array.from(content.querySelectorAll('img'));
    pictures.forEach(img => img.remove());
    content.querySelectorAll('input').forEach(el => el.remove());
    const text = (content.textContent || '').trim();
    const { marker, textEl } = await create(text || placeholder);
    if (text) textEl.replaceChildren(content);
    else textEl.textContent = placeholder;
    const checkbox = part.cloneContents().querySelector('input[type="checkbox"]');
    const parent = part.startContainer.nodeType === Node.ELEMENT_NODE ? (part.startContainer as Element) : part.startContainer.parentElement;
    const box = checkbox ? parent?.closest('li')?.querySelector('input[type="checkbox"]') : null;
    if (box) part.setStartAfter(box);
    part.deleteContents();
    part.insertNode(marker);
    marker.after(...pictures);
    for (const side of [marker.previousSibling, marker.nextSibling]) {
      if (isElement(side) && !hasContent(side) && side.matches('b, strong, i, em, u, s, strike, mark, code, a, span')) side.remove();
    }
    texts.push(textEl);
  }
  return texts;
}

/** Enter in a task or decision: the text goes on in a new line or a new item below it. */
export function breakLineAfterMarker(marker: HTMLElement, editorEl: HTMLElement): void {
  const block = marker.parentElement?.closest<HTMLElement>('li, p, h1, h2, h3, h4, h5, h6, td, th, blockquote, div') || null;
  let line: HTMLElement;
  if (!block || block === editorEl || !editorEl.contains(block) || /^(TD|TH)$/.test(block.tagName)) {
    line = document.createElement('p');
    marker.after(line);
  } else {
    const isItem = block.tagName === 'LI';
    const sublists = Array.from(block.children).filter(child => /^(UL|OL)$/.test(child.tagName));
    const rest = editorDocument().createRange();
    rest.setStartAfter(marker);
    if (sublists[0]) rest.setEndBefore(sublists[0]);
    else rest.setEnd(block, block.childNodes.length);
    line = document.createElement(isItem ? 'li' : 'p');
    const checkbox = isItem ? Array.from(block.children).find(child => child.matches('input[type="checkbox"]')) : null;
    if (checkbox) {
      line.style.listStyleType = 'none';
      const copy = checkbox.cloneNode(false) as HTMLInputElement;
      copy.checked = false;
      copy.removeAttribute('checked');
      line.appendChild(copy);
    }
    line.append(rest.extractContents());
    if (checkbox && !(line.textContent || '').trim()) line.append(' ');
    line.append(...sublists);
    block.after(line);
  }
  if (!line.hasChildNodes() || (!(line.textContent || '').trim() && !line.querySelector('img, input, ul, ol'))) line.innerHTML = '<br>';

  const range = editorDocument().createRange();
  range.selectNodeContents(line);
  const checkbox = line.querySelector(':scope > input[type="checkbox"]');
  if (checkbox) range.setStartAfter(checkbox);
  range.collapse(true);
  editorEl.focus();
  const selection = editorWindow().getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
