// Checklists in the text.
import { editorDocument, editorWindow } from '../../services/noteSessions';

export function isSelectionInChecklist(): boolean {
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount) return false;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  const li = parent?.closest?.('li');
  return !!(li && li.querySelector('input[type="checkbox"]'));
}

export function removeChecklistItemRichText(): void {
  const selection = editorWindow().getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const li = parent?.closest?.('li');
  if (li) {
    const checkbox = li.querySelector('input[type="checkbox"]');
    if (checkbox) checkbox.remove();
    
    const p = document.createElement('p');
    while (li.firstChild) {
      p.appendChild(li.firstChild);
    }
    
    const ul = li.closest('ul');
    if (!p.textContent?.trim() && !p.querySelector('img')) p.innerHTML = '<br>';
    if (ul && ul.parentNode) {
      // The line takes the place it had: after the items above it and before those below it
      const rest = ul.cloneNode(false) as HTMLElement;
      while (li.nextSibling) rest.appendChild(li.nextSibling);
      ul.after(p);
      if (rest.querySelector('li')) p.after(rest);
      li.remove();
      if (!ul.querySelector('li')) {
        ul.remove();
      }
    } else if (li.parentNode) {
      li.parentNode.replaceChild(p, li);
    }
    
    const newRange = editorDocument().createRange();
    newRange.selectNodeContents(p);
    newRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(newRange);
    p.focus();
  }
}
