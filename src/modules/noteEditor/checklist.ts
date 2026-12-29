// Checklists in the text.

export function insertChecklistItemRichText(): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();
  const node = range.startContainer;
  const paragraph = (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element))?.closest('p');

  const li = document.createElement('li');
  li.style.listStyleType = 'none';
  
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.style.marginRight = '6px';
  checkbox.style.verticalAlign = 'middle';
  
  const text = document.createTextNode(selectedText || ' Task');
  li.appendChild(checkbox);
  li.appendChild(text);

  const ul = document.createElement('ul');
  ul.style.listStyleType = 'none';
  ul.style.paddingLeft = '1.2rem';
  ul.appendChild(li);

  range.deleteContents();
  if (paragraph) {
    // A list cannot be inside a paragraph, so it goes between the text before and after the caret
    range.setEndAfter(paragraph);
    const rest = range.extractContents();
    paragraph.after(ul, rest);
    [paragraph, ul.nextElementSibling].forEach(p => {
      if (p?.tagName === 'P' && !p.textContent?.trim() && !p.querySelector('img, input')) p.remove();
    });
  } else {
    range.insertNode(ul);
  }

  // What is typed next replaces the sample text, but not the checkbox
  const newRange = document.createRange();
  newRange.setStart(text, selectedText ? text.length : 1);
  newRange.setEnd(text, text.length);
  selection.removeAllRanges();
  selection.addRange(newRange);
}

export function isSelectionInChecklist(): boolean {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return false;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  const li = parent?.closest?.('li');
  return !!(li && li.querySelector('input[type="checkbox"]'));
}

export function removeChecklistItemRichText(): void {
  const selection = window.getSelection();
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
    
    const newRange = document.createRange();
    newRange.selectNodeContents(p);
    newRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(newRange);
    p.focus();
  }
}
