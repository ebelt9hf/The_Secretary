// Lists in the text: creating, indenting and typing in them.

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

export function collectSelectedListItems(selection: Selection | null, editorEl: HTMLElement): HTMLLIElement[] {
  const items: HTMLLIElement[] = [];
  if (!selection || !selection.rangeCount) return items;

  if (selection.isCollapsed) {
    const singleLi = resolveLiFromBoundary(selection.anchorNode, selection.anchorOffset)
      || resolveLiFromBoundary(selection.focusNode, selection.focusOffset);
    if (singleLi && editorEl.contains(singleLi)) {
      items.push(singleLi);
    }
    return items;
  }

  const range = selection.getRangeAt(0);
  const allLis = Array.from(editorEl.querySelectorAll<HTMLLIElement>('li'));
  for (const li of allLis) {
    try {
      if (range.intersectsNode(li)) items.push(li);
    } catch (_) {}
  }

  if (!items.length) return items;
  const itemSet = new Set(items);
  return items.filter(li => {
    const parentLi = li.parentElement ? li.parentElement.closest('li') : null;
    return !(parentLi && itemSet.has(parentLi));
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
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  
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
  const sel = window.getSelection();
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
  const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, {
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
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  let current = 0;
  let set = false;
  
  const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, {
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

  // 1. Merge adjacent ULs/OLs of same type
  const lists = Array.from(container.querySelectorAll('ul, ol'));
  for (const list of lists) {
    if (!list.parentElement) continue;
    let next = list.nextElementSibling;
    while (next && next.tagName === list.tagName) {
      const siblingLis = Array.from(next.children);
      for (const child of siblingLis) {
        list.appendChild(child);
      }
      const toRemove = next;
      next = next.nextElementSibling;
      toRemove.remove();
    }
  }

  // 2. Unwrap <li> that contains only a sublist (ul/ol) and no direct text/inline content
  const lis = Array.from(container.querySelectorAll('li'));
  for (const li of lis) {
    if (!li.parentElement) continue;
    
    let hasOwnContent = false;
    for (const child of Array.from(li.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        if ((child.textContent || '').replace(/[\s\u200B\u00A0]/g, '') !== '') {
          hasOwnContent = true;
          break;
        }
      } else if (child.nodeType === Node.ELEMENT_NODE && !/^(UL|OL)$/.test((child as Element).tagName)) {
        if ((child as Element).tagName !== 'BR' || li.childNodes.length > 1) {
          hasOwnContent = true;
          break;
        }
      }
    }

    const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
    if (!hasOwnContent && sublists.length === 1 && li.children.length === 1) {
      const sublist = sublists[0];
      const parentList = li.parentElement;
      while (sublist.firstChild) {
        parentList.insertBefore(sublist.firstChild, li);
      }
      li.remove();
    }
  }

  // 3. Clean lead bullet markers inside <li> text
  const allLis = Array.from(container.querySelectorAll('li'));
  for (const li of allLis) {
    if (li.querySelector('ul, ol')) continue;
    const firstTextNode = getFirstTextNode(li);
    if (firstTextNode && firstTextNode.nodeValue) {
      const text = firstTextNode.nodeValue;
      const cleaned = text.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
      if (cleaned !== text) {
        firstTextNode.nodeValue = cleaned;
      }
    }
  }
}

export function insertTextIntoListItem(li: HTMLElement, text: string, editorEl: HTMLElement): void {
  const lines = text.split(/\r?\n/);
  const cleanLine0 = lines[0].replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
  
  if (lines.length === 1) {
    document.execCommand('insertText', false, cleanLine0);
    return;
  }

  if (cleanLine0) {
    document.execCommand('insertText', false, cleanLine0);
  }
  
  let currentLi: HTMLElement = li;
  const parentList = li.parentElement;
  
  for (let i = 1; i < lines.length; i++) {
    let lineStr = lines[i].trim();
    if (!lineStr && i === lines.length - 1) continue;
    lineStr = lineStr.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
    
    const newLi = document.createElement('li');
    if (lineStr) newLi.textContent = lineStr;
    else newLi.innerHTML = '<br>';
    
    if (parentList) parentList.insertBefore(newLi, currentLi.nextSibling);
    currentLi = newLi;
  }
  
  restoreCaretInLi(currentLi);
}

export function insertHTMLIntoListItem(li: HTMLElement, htmlString: string, _editorEl?: HTMLElement): void {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  const pastedLis = Array.from(doc.body.querySelectorAll('li'));
  
  if (pastedLis.length === 0) {
    document.execCommand('insertHTML', false, htmlString);
    return;
  }

  for (const pLi of pastedLis) {
    const firstTextNode = getFirstTextNode(pLi);
    if (firstTextNode && firstTextNode.nodeValue) {
      firstTextNode.nodeValue = firstTextNode.nodeValue.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
    }
  }

  const textOnly = li.cloneNode(true) as HTMLElement;
  const childLists = textOnly.querySelectorAll('ul, ol');
  childLists.forEach(cl => cl.remove());
  const isTargetLiEmpty = (textOnly.textContent || '').replace(/[\s\u200B\u00A0]/g, '') === '';
  const parentList = li.parentElement;

  if (isTargetLiEmpty && parentList) {
    let refNode: HTMLElement = li;
    let lastInserted: HTMLElement | null = null;
    for (const pLi of pastedLis) {
      const newLi = document.createElement('li');
      newLi.innerHTML = pLi.innerHTML;
      parentList.insertBefore(newLi, refNode.nextSibling);
      refNode = newLi;
      lastInserted = newLi;
    }
    li.remove();
    if (lastInserted) restoreCaretInLi(lastInserted);
  } else {
    if (pastedLis.length === 1 || !parentList) {
      document.execCommand('insertHTML', false, pastedLis[0].innerHTML);
    } else {
      let refNode: HTMLElement = li;
      let lastInserted: HTMLElement | null = null;
      for (let i = 0; i < pastedLis.length; i++) {
        const pLi = pastedLis[i];
        if (i === 0) {
          document.execCommand('insertHTML', false, pLi.innerHTML);
        } else {
          const newLi = document.createElement('li');
          newLi.innerHTML = pLi.innerHTML;
          parentList.insertBefore(newLi, refNode.nextSibling);
          refNode = newLi;
          lastInserted = newLi;
        }
      }
      if (lastInserted) restoreCaretInLi(lastInserted);
    }
  }
}

export function checkAndConvertBlockPrefix(container: Node, offset: number, editorEl: HTMLElement, selection: Selection | null): boolean {
  if (!container || container.nodeType !== Node.TEXT_NODE) return false;
  const text = container.textContent || '';
  const beforeCursor = text.substring(0, offset).trim();

  // Check if container is inside a list item already
  const parentLi = container.parentElement ? container.parentElement.closest('li') : null;
  if (parentLi) return false;

  let block = container.parentElement;
  while (block && block !== editorEl && !/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/i.test(block.tagName)) {
    block = block.parentElement;
  }

  const isBullet = beforeCursor === '*' || beforeCursor === '-' || beforeCursor === '+' || beforeCursor === '•';
  const isNumeric = /^(\d+)[.)]$/.test(beforeCursor);
  const isAlpha = /^([a-zA-Z]+)[.)]$/.test(beforeCursor);
  const isChecklist = beforeCursor === '[]' || beforeCursor === '[ ]' || beforeCursor === '[x]' || beforeCursor === '[X]';
  const isH1 = beforeCursor === '#';
  const isH2 = beforeCursor === '##';
  const isH3 = beforeCursor === '###';
  const isH4 = beforeCursor === '####';
  const isQuote = beforeCursor === '>';

  if (isBullet || isNumeric || isAlpha || isChecklist || isH1 || isH2 || isH3 || isH4 || isQuote) {
    const remainingText = text.substring(offset).replace(/^[\s\u00A0]+/, '');

    if (isChecklist) {
      const isChecked = beforeCursor.includes('x') || beforeCursor.includes('X');
      const ul = document.createElement('ul');
      ul.style.listStyleType = 'none';
      ul.style.paddingLeft = '1.2rem';

      const li = document.createElement('li');
      li.style.listStyleType = 'none';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.style.marginRight = '6px';
      checkbox.style.verticalAlign = 'middle';
      if (isChecked) checkbox.checked = true;

      li.appendChild(checkbox);
      if (remainingText) {
        li.appendChild(document.createTextNode(remainingText));
      } else {
        li.appendChild(document.createTextNode(' '));
      }
      ul.appendChild(li);

      if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
        block.parentNode.replaceChild(ul, block);
      } else {
        container.textContent = '';
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(ul);
        }
      }

      restoreCaretInLi(li, true);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } else if (isBullet || isNumeric || isAlpha) {
      const listTag = isBullet ? 'ul' : 'ol';
      const listEl = document.createElement(listTag);
      if (isAlpha) {
        const firstChar = beforeCursor[0];
        listEl.setAttribute('type', firstChar === firstChar.toUpperCase() ? 'A' : 'a');
      } else if (isNumeric) {
        listEl.setAttribute('type', '1');
      }
      const liEl = document.createElement('li');

      if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
        if (remainingText) liEl.textContent = remainingText;
        else liEl.innerHTML = '<br>';
        listEl.appendChild(liEl);
        block.parentNode.replaceChild(listEl, block);
      } else {
        container.textContent = remainingText;
        if (remainingText) liEl.textContent = remainingText;
        else liEl.innerHTML = '<br>';
        listEl.appendChild(liEl);
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(listEl);
        }
      }

      normalizeListStructure(editorEl);
      restoreCaretInLi(liEl, true);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } else if (isH1 || isH2 || isH3 || isH4 || isQuote) {
      const tag = isH1 ? 'h1' : (isH2 ? 'h2' : (isH3 ? 'h3' : (isH4 ? 'h4' : 'blockquote')));
      const newBlock = document.createElement(tag);

      if (block && block !== editorEl && block.parentNode) {
        if (!remainingText) newBlock.innerHTML = '<br>';
        else newBlock.textContent = remainingText;
        block.parentNode.replaceChild(newBlock, block);
      } else {
        container.textContent = remainingText;
        if (!remainingText) newBlock.innerHTML = '<br>';
        else newBlock.textContent = remainingText;
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(newBlock);
        }
      }

      const newRange = document.createRange();
      if (newBlock.firstChild && newBlock.firstChild.nodeType === Node.TEXT_NODE) {
        newRange.setStart(newBlock.firstChild, 0);
      } else {
        newRange.selectNodeContents(newBlock);
      }
      newRange.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(newRange);
      }
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
  }
  return false;
}

export function indentListItem(li: HTMLElement | null): boolean {
  if (!li || !li.parentElement) return false;
  const listEl = li.parentElement;
  if (!listEl || !/^(UL|OL)$/.test(listEl.tagName)) return false;

  const prevLi = li.previousElementSibling;
  if (prevLi && prevLi.tagName === 'LI') {
    let nestedList: HTMLElement | null = null;
    for (let i = 0; i < prevLi.children.length; i++) {
      const child = prevLi.children[i] as HTMLElement;
      if (child && child.tagName === listEl.tagName) {
        nestedList = child;
        break;
      }
    }

    if (!nestedList) {
      nestedList = document.createElement(listEl.tagName.toLowerCase());
      const typeAttr = listEl.getAttribute('type');
      if (typeAttr) nestedList.setAttribute('type', typeAttr);
      prevLi.appendChild(nestedList);
    }

    nestedList.appendChild(li);
    return true;
  } else {
    const wrapperLi = document.createElement('li');
    wrapperLi.style.listStyleType = 'none';
    const nestedList = document.createElement(listEl.tagName.toLowerCase());
    const typeAttr = listEl.getAttribute('type');
    if (typeAttr) nestedList.setAttribute('type', typeAttr);
    wrapperLi.appendChild(nestedList);
    listEl.insertBefore(wrapperLi, li);
    nestedList.appendChild(li);
    return true;
  }
}

export function outdentListItem(li: HTMLElement | null, _editorEl?: HTMLElement): boolean {
  if (!li || !li.parentElement) return false;
  const listEl = li.parentElement;
  if (!listEl || !/^(UL|OL)$/.test(listEl.tagName)) return false;

  const parentLi = listEl.parentElement && listEl.parentElement.tagName === 'LI'
    ? listEl.parentElement
    : null;

  if (parentLi && parentLi.parentElement) {
    const outerList = parentLi.parentElement;
    if (!/^(UL|OL)$/.test(outerList.tagName)) return false;

    // Collect trailing siblings in nested list to preserve outline hierarchy
    const trailingSiblings: Element[] = [];
    let nextSib = li.nextElementSibling;
    while (nextSib) {
      trailingSiblings.push(nextSib);
      nextSib = nextSib.nextElementSibling;
    }

    // Place li immediately after parentLi in outer list
    outerList.insertBefore(li, parentLi.nextSibling);

    // If there were trailing siblings, nest them under li so visual order is preserved
    if (trailingSiblings.length > 0) {
      let liSublist: HTMLElement | null = null;
      for (let i = 0; i < li.children.length; i++) {
        const child = li.children[i] as HTMLElement;
        if (child && child.tagName === listEl.tagName) {
          liSublist = child;
          break;
        }
      }
      if (!liSublist) {
        liSublist = document.createElement(listEl.tagName.toLowerCase());
        li.appendChild(liSublist);
      }
      for (const sib of trailingSiblings) {
        liSublist.appendChild(sib);
      }
    }

    // Remove empty parent sublist if needed
    let hasLi = false;
    for (let i = 0; i < listEl.children.length; i++) {
      if (listEl.children[i].tagName === 'LI') {
        hasLi = true;
        break;
      }
    }
    if (!hasLi) {
      listEl.remove();
    }

    restoreCaretInLi(li);
    return true;
  } else {
    // Root level outdent -> convert to paragraph <p>
    const p = document.createElement('p');

    // Extract any nested sublists inside li
    const sublists: Element[] = [];
    const childNodes = Array.from(li.childNodes);
    for (const child of childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) {
        sublists.push(child as Element);
        (child as Element).remove();
      } else {
        p.appendChild(child);
      }
    }

    if (!(p.textContent || '').trim() && p.children.length === 0) {
      p.innerHTML = '<br>';
    }

    // Collect following sibling LIs
    const nextLis: Element[] = [];
    let nextLi = li.nextElementSibling;
    while (nextLi) {
      nextLis.push(nextLi);
      nextLi = nextLi.nextElementSibling;
    }

    const listParent = listEl.parentNode;
    if (!listParent) return false;

    // Insert p after listEl
    listParent.insertBefore(p, listEl.nextSibling);
    let insertRef: Node = p;

    // Insert sublists that were inside li
    for (const sub of sublists) {
      listParent.insertBefore(sub, insertRef.nextSibling);
      insertRef = sub;
    }

    // Move following sibling LIs to a new list
    if (nextLis.length > 0) {
      const newList = document.createElement(listEl.tagName.toLowerCase());
      for (const sib of nextLis) {
        newList.appendChild(sib);
      }
      listParent.insertBefore(newList, insertRef.nextSibling);
    }

    // Remove li
    li.remove();

    // Remove empty listEl
    let hasLi = false;
    for (let i = 0; i < listEl.children.length; i++) {
      if (listEl.children[i].tagName === 'LI') {
        hasLi = true;
        break;
      }
    }
    if (!hasLi) {
      listEl.remove();
    }

    // Place caret in p
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      if (p.firstChild) {
        range.setStart(p.firstChild, 0);
      } else {
        range.selectNodeContents(p);
      }
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    return true;
  }
}
