// Extracted companion module from js/app-collab.js (lines 11882-13913)
// ─── Bidirectional Backlinks Resolver ────────────────────────────────────────

async function getBacklinksForNote(targetNote) {
  if (!targetNote) return [];
  if (typeof window.getBacklinksForNote === 'function' && window.getBacklinksForNote !== getBacklinksForNote) {
    return await window.getBacklinksForNote(targetNote);
  }
  if (typeof noteGraphIndex !== 'undefined' && noteGraphIndex?.backlinks) {
    if (!noteGraphIndex.isHydrated && typeof rebuildNoteGraphIndex === 'function') {
      await rebuildNoteGraphIndex();
    }
    const sourcePaths = noteGraphIndex.backlinks.get(targetNote.path);
    if (sourcePaths && sourcePaths.size > 0 && typeof manifest !== 'undefined') {
      return Array.from(sourcePaths).map(p => manifest.find(n => n.path === p)).filter(Boolean);
    }
  }

  const targetTitleLower = (targetNote.title || '').toLowerCase().trim();
  if (!targetTitleLower || !targetNote.path) return [];
  
  const candidates = (typeof manifest !== 'undefined' ? manifest : []).filter(n => n.id !== targetNote.id);
  const backlinks = [];

  const batchSize = 50;
  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    await Promise.all(batch.map(async (n) => {
      try {
        let content = '';
        const cached = typeof noteContentCache !== 'undefined' ? noteContentCache[n.path] : null;
        if (cached && (cached.notFound || cached.modified === n.modified)) {
          content = cached.rawContent || '';
        } else if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
          try {
            const html = await StorageAPI.readNoteContent(n.path);
            if (typeof noteContentCache !== 'undefined') {
              const parsed = typeof parseNoteHTML === 'function' ? parseNoteHTML(html) : { mainHTML: html };
              noteContentCache[n.path] = {
                modified: n.modified || '',
                text: new DOMParser().parseFromString('<div>'+(parsed.mainHTML||'')+'</div>','text/html').body.textContent||'',
                rawContent: html
              };
            }
            content = html;
          } catch (readErr) {
            if (readErr?.name === 'NotFoundError') {
              if (typeof noteContentCache !== 'undefined') {
                noteContentCache[n.path] = {
                  modified: n.modified || '',
                  text: '',
                  rawContent: '',
                  notFound: true
                };
              }
            } else {
              throw readErr;
            }
          }
        }
        
        if (content && (content.toLowerCase().includes('data-path="' + targetNote.path.toLowerCase() + '"') ||
            content.toLowerCase().includes('[[' + targetTitleLower + ']]'))) {
          backlinks.push(n);
        }
      } catch (e) {
        if (e?.name !== 'NotFoundError') {
          console.warn('Failed to parse backlink candidate', n.path, e);
        }
      }
    }));
  }
  return backlinks;
}

// Link helper called when clicking on a broken wiki-link
// Link helper called when clicking on a broken wiki-link
function createNoteFromBacklink(title) {
  const modal = document.getElementById('modal-new-note');
  if (!modal) return;
  modal.classList.add('active');
  
  const titleEl = document.getElementById('nn-title');
  if (titleEl) titleEl.value = title;
  
  const dateEl = document.getElementById('nn-date');
  if (dateEl) dateEl.value = new Date().toISOString().slice(0, 10);
}

// ─── Editor Autocomplete Component ──────────────────────────────────────────

let activeAutocompleteTextarea = null;
let autocompleteStartPos = 0;
let autocompleteType = '';
let autocompleteItems = [];
let autocompleteSelectedIndex = 0;
let autocompleteQuery = '';

function getCaretPositionInContentEditable(element) {
  const selection = window.getSelection();
  if (!selection.rangeCount) return 0;
  const range = selection.getRangeAt(0);
  const preCaretRange = range.cloneRange();
  preCaretRange.selectNodeContents(element);
  preCaretRange.setEnd(range.endContainer, range.endOffset);
  return preCaretRange.toString().length;
}

function setCaretPositionInContentEditable(element, offset) {
  const range = document.createRange();
  const selection = window.getSelection();
  
  let currentOffset = 0;
  let found = false;
  
  function traverse(node) {
    if (found) return;
    if (node.nodeType === Node.TEXT_NODE) {
      if (currentOffset + node.length >= offset) {
        range.setStart(node, offset - currentOffset);
        range.setEnd(node, offset - currentOffset);
        found = true;
      } else {
        currentOffset += node.length;
      }
    } else {
      for (let child of node.childNodes) {
        traverse(child);
      }
    }
  }
  
  traverse(element);
  if (found) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}

function handleEditorAutocomplete(event) {
  const target = event.target;
  if (!target) return;
  const rootEditor = target.closest('#edit-textarea, #nn-content');
  if (!rootEditor) return;
  
  const isRich = rootEditor.isContentEditable;
  let textBefore = '';
  let pos = 0;
  
  if (isRich) {
    const sel = window.getSelection();
    if (sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      
      let blockNode = range.endContainer;
      if (blockNode.nodeType === Node.TEXT_NODE) {
        blockNode = blockNode.parentNode;
      }
      
      const blockTags = ['p', 'li', 'h1', 'h2', 'h3', 'blockquote', 'div'];
      while (blockNode && blockNode !== rootEditor) {
        if (blockTags.includes(blockNode.tagName?.toLowerCase())) {
          break;
        }
        blockNode = blockNode.parentNode;
      }
      
      if (!blockNode || blockNode === rootEditor) {
        blockNode = range.endContainer.nodeType === Node.TEXT_NODE ? range.endContainer.parentNode : range.endContainer;
      }
      
      const preCaretRange = range.cloneRange();
      preCaretRange.selectNodeContents(blockNode);
      preCaretRange.setEnd(range.endContainer, range.endOffset);
      textBefore = preCaretRange.toString();
      pos = getCaretPositionInContentEditable(rootEditor);
    } else {
      const text = rootEditor.innerText || '';
      pos = getCaretPositionInContentEditable(rootEditor);
      textBefore = text.slice(0, pos);
    }
  } else {
    pos = rootEditor.selectionStart;
    textBefore = rootEditor.value.slice(0, pos);
  }
  
  // 1. !done @collaborator "task query
  const doneCollabTaskMatch = textBefore.match(/(?:\s|^)!done\s+@([a-zA-ZÀ-ÿ0-9_-]+)\s+"([^"]*)$/i);
  if (doneCollabTaskMatch) {
    const collaborator = doneCollabTaskMatch[1];
    const query = doneCollabTaskMatch[2].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'done-task-collab', query, pos - doneCollabTaskMatch[2].length, { collaborator });
    return;
  }
  
  // 2. !done "task query
  const doneTaskQuoteMatch = textBefore.match(/(?:\s|^)!done\s+"([^"]*)$/i);
  if (doneTaskQuoteMatch) {
    const query = doneTaskQuoteMatch[1].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'done-task-quote', query, pos - doneTaskQuoteMatch[1].length);
    return;
  }

  // 3. !done @query (collaborator search)
  const doneCollabMatch = textBefore.match(/(?:\s|^)!done\s+@([a-zA-ZÀ-ÿ0-9_-]*)$/i);
  if (doneCollabMatch) {
    const query = doneCollabMatch[1].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'done-user', query, pos - doneCollabMatch[1].length - 1);
    return;
  }

  // 4. !done task query (no @, no quote yet, just typing task text directly)
  const doneTaskDirectMatch = textBefore.match(/(?:\s|^)!done\s+([^@\s][^"]*)$/i);
  if (doneTaskDirectMatch) {
    const query = doneTaskDirectMatch[1].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'done-task-direct', query, pos - doneTaskDirectMatch[1].length);
    return;
  }

  // 5. !done (just typed !done or !done followed by space)
  const doneStartMatch = textBefore.match(/(?:\s|^)!done\s+$/i) || textBefore.match(/(?:\s|^)!done$/i);
  if (doneStartMatch) {
    showAutocompleteSuggestions(rootEditor, 'done-start', '', pos);
    return;
  }
  
  // Check for mention autocomplete e.g. @Alex or ->@Alex
  const quotedMentionMatch = textBefore.match(/(?:\s|^|->)@"([^"]*)$/);
  if (quotedMentionMatch) {
    const query = quotedMentionMatch[1].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'mention', query, pos - quotedMentionMatch[1].length - 2, { quoted: true });
    return;
  }

  const mentionMatch = textBefore.match(/(?:\s|^|->)@([a-zA-ZÀ-ÿ0-9_-]*)$/);
  if (mentionMatch) {
    const query = mentionMatch[1].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'mention', query, pos - mentionMatch[1].length - 1, { quoted: false });
    return;
  }
  
  // Match !decision:superseded "query
  const decisionQuoteMatch = textBefore.match(/(?:\s|^)!(decision|decsion):superseded\s+"([^"]*)$/i);
  if (decisionQuoteMatch) {
    const query = decisionQuoteMatch[2].toLowerCase();
    showAutocompleteSuggestions(rootEditor, 'decision-quote', query, pos - decisionQuoteMatch[2].length);
    return;
  }

  // Match !decision or !decsion (with or without status query) e.g. !decision:ac
  const decisionStatusMatch = textBefore.match(/(?:\s|^)!(decision|decsion)(?::([a-zA-Z]*))?$/i);
  if (decisionStatusMatch) {
    const query = (decisionStatusMatch[2] || '').toLowerCase();
    const matchLen = decisionStatusMatch[0].trimStart().length;
    showAutocompleteSuggestions(rootEditor, 'decision-status', query, pos - matchLen);
    return;
  }
  
  // Check for trigger autocomplete e.g. !decision or !todo or !done
  const exclMatch = textBefore.match(/(?:\s|^)!([a-zA-Z]*)$/);
  if (exclMatch) {
    const query = exclMatch[1].toLowerCase();
    if ('decision'.startsWith(query) || 'decsion'.startsWith(query) || 'todo'.startsWith(query) || 'done'.startsWith(query)) {
      showAutocompleteSuggestions(rootEditor, 'excl', query, pos - exclMatch[1].length - 1);
      return;
    }
  }

  // Check for todo autocomplete e.g. {todo
  const todoMatch = textBefore.match(/(?:\s|^)\{([a-zA-Z]*)$/);
  if (todoMatch) {
    const query = todoMatch[1].toLowerCase();
    if ('todo'.startsWith(query)) {
      showAutocompleteSuggestions(rootEditor, 'todo', query, pos - todoMatch[1].length - 1);
      return;
    }
  }

  // Fast command: /note [search string]
  const noteCmdMatch = textBefore.match(/(?:^|\s)\/note(?:\s+(.*))?$/i);
  if (noteCmdMatch) {
    const rawSearch = noteCmdMatch[1] || '';
    const query = rawSearch.toLowerCase();
    const matchLen = noteCmdMatch[0].replace(/^\s+/, '').length;
    showAutocompleteSuggestions(rootEditor, 'note-link', query, pos - matchLen);
    return;
  }
  
  closeAutocomplete();
}

function showAutocompleteSuggestions(textarea, type, query, startPos, extra = {}) {
  if (activeAutocompleteTextarea === textarea && 
      autocompleteType === type && 
      autocompleteStartPos === startPos && 
      autocompleteQuery === query) {
    return;
  }
  
  activeAutocompleteTextarea = textarea;
  autocompleteStartPos = startPos;
  autocompleteType = type;
  autocompleteQuery = query;

  if (type === 'decision-status' || type === 'decision-quote' || type === 'excl') {
    refreshDecisionListFromMetadataIfAvailable();
  }
  
  let items = [];
  if (type === 'mention') {
    const known = getVisibleCollaboratorNames();
    const filtered = known.filter(name => name.toLowerCase().includes(query));
    const asQuoted = !!extra.quoted;
    items = filtered.map(name => {
      const needsQuote = asQuoted || /\s/.test(name);
      const value = needsQuote ? `@"${name}" ` : `@${name} `;
      return { label: value.trim(), value };
    });
    if (query && !filtered.some(n => n.toLowerCase() === query)) {
      const value = asQuoted ? `@"${query}" ` : `@${query} `;
      items.push({ label: `➕ Add "${value.trim()}"`, value });
    }
  } else if (type === 'done-user') {
    const known = getVisibleCollaboratorNames();
    const filtered = known.filter(name => name.toLowerCase().includes(query));
    items = filtered.map(name => ({ label: `@${name}`, value: `@${name} "` }));
  } else if (type === 'done-task-collab') {
    const collaborator = extra.collaborator;
    let filteredTodos = todosManifest.filter(t => t.priority !== 'Done' && t.owner && t.owner.trim().toLowerCase() === collaborator.toLowerCase());
    if (query) {
      filteredTodos = filteredTodos.filter(t => (t.title || '').toLowerCase().includes(query));
    }
    const relatedNoteIds = new Set();
    if (currentNote) {
      relatedNoteIds.add(currentNote.id);
      const tags = (currentNote.group_tags || []).concat(currentNote.major_topic_tags || []).concat(currentNote.topic_tags || []);
      if (typeof getRelatedNotesForTags === 'function') {
        const relatedNotes = getRelatedNotesForTags(tags, currentNote.id, 9999);
        for (const rn of relatedNotes) {
          if (rn.id) relatedNoteIds.add(rn.id);
        }
      }
    }
    const relatedGroup = [];
    const otherGroup = [];
    filteredTodos.forEach(t => {
      if (t.noteId && relatedNoteIds.has(t.noteId)) relatedGroup.push(t);
      else otherGroup.push(t);
    });
    const sorted = relatedGroup.sort(compareTodoDates).concat(otherGroup.sort(compareTodoDates));
    items = sorted.map(t => ({ label: t.title, value: t.title + '" ' }));
  } else if (type === 'done-task-quote' || type === 'done-task-direct' || type === 'done-start') {
    let filteredTodos = todosManifest.filter(t => t.priority !== 'Done' && isUserTask(t));
    if (query) {
      filteredTodos = filteredTodos.filter(t => (t.title || '').toLowerCase().includes(query));
    }
    const relatedNoteIds = new Set();
    if (currentNote) {
      relatedNoteIds.add(currentNote.id);
      const tags = (currentNote.group_tags || []).concat(currentNote.major_topic_tags || []).concat(currentNote.topic_tags || []);
      if (typeof getRelatedNotesForTags === 'function') {
        const relatedNotes = getRelatedNotesForTags(tags, currentNote.id, 9999);
        for (const rn of relatedNotes) {
          if (rn.id) relatedNoteIds.add(rn.id);
        }
      }
    }
    const relatedGroup = [];
    const otherGroup = [];
    filteredTodos.forEach(t => {
      if (t.noteId && relatedNoteIds.has(t.noteId)) relatedGroup.push(t);
      else otherGroup.push(t);
    });
    const sorted = relatedGroup.sort(compareTodoDates).concat(otherGroup.sort(compareTodoDates));
    
    if (type === 'done-task-direct' || type === 'done-start') {
      items = sorted.map(t => ({ label: t.title, value: '"' + t.title + '" ' }));
    } else {
      items = sorted.map(t => ({ label: t.title, value: t.title + '" ' }));
    }
  } else if (type === 'decision-status') {
    const opts = [
      { label: '💡 !decision:active', value: '!decision:active ""', caretOffset: 18 },
      { label: '❌ !decision:superseded', value: '!decision:superseded ""', caretOffset: 22 }
    ];
    items = opts.filter(o => o.label.toLowerCase().includes(query.toLowerCase()));
  } else if (type === 'decision-quote') {
    const useMetadataSearch = typeof searchMetadataDecisionEntries === 'function' && refreshDecisionListFromMetadataIfAvailable();
    let filtered = useMetadataSearch
      ? searchMetadataDecisionEntries(query)
      : decisionsList;
    if (!useMetadataSearch && query) {
      filtered = decisionsList.filter(d => d.text.toLowerCase().includes(query));
    }
    const seen = new Set();
    const deduped = [];
    filtered.forEach(d => {
      const txt = d.text.trim();
      if (!seen.has(txt)) {
        seen.add(txt);
        deduped.push(d);
      }
    });
    deduped.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    items = deduped.map(d => ({
      label: d.text,
      value: d.text + '" '
    }));
  } else if (type === 'excl') {
    const decisionMatches = 'decision'.startsWith(query) || 'decsion'.startsWith(query);
    const todoMatches = 'todo'.startsWith(query);
    const doneMatches = 'done'.startsWith(query);
    if (decisionMatches) {
      if (query.length < 3) {
        items.push({ label: '💡 !decision', value: '!decision:' });
      } else {
        items.push(
          { label: '💡 !decision:active', value: '!decision:active ""', caretOffset: 18 },
          { label: '❌ !decision:superseded', value: '!decision:superseded ""', caretOffset: 22 }
        );
      }
    }
    if (doneMatches && query !== 'dec' && query !== 'decs' && query !== 'decsi' && query !== 'decsio' && query !== 'decision') {
      items.push({ label: '✅ !done', value: '!done ' });
    }
    if (todoMatches && query !== 'dec' && query !== 'decs' && query !== 'decsi' && query !== 'decsio' && query !== 'decision') {
      items.push(
        { label: '🔴 !todo High', value: '{todo:High|}', caretOffset: 11 },
        { label: '🟡 !todo Med', value: '{todo:Medium|}', caretOffset: 13 },
        { label: '🟢 !todo Low', value: '{todo:Low|}', caretOffset: 10 }
      );
    }
  } else if (type === 'todo') {
    items = [
      { label: `🔴 ${t('todo.priorityHigh') || 'High'} Priority Todo`, value: '{todo:High|}', caretOffset: 11 },
      { label: `🟡 ${t('todo.priorityMedium') || 'Medium'} Priority Todo`, value: '{todo:Medium|}', caretOffset: 13 },
      { label: `🟢 ${t('todo.priorityLow') || 'Low'} Priority Todo`, value: '{todo:Low|}', caretOffset: 10 }
    ];
  } else if (type === 'note-link') {
    const currentId = String(currentNote?.id || '').trim();
    const currentPath = String(currentNote?.path || '').trim();
    const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [])
      .filter(n => {
        if (!n) return false;
        if (currentId && String(n.id || '').trim() === currentId) return false;
        if (currentPath && String(n.path || '').trim() === currentPath) return false;
        return true;
      })
      .filter(n => !query || (n.title || '').toLowerCase().includes(query))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    items = notes.map(note => ({
      label: `📝 ${note.title || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled')} (${note.date || ''})`,
      value: note.title || 'Untitled',
      note: note,
      html: `<a href="#" class="note-link wiki-link" data-note-id="${escA(note.id || '')}" data-note-path="${escA(note.path || '')}" title="${escA(typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open note' : 'Open note')}: ${escA(note.title || '')}">📝 ${escH(note.title || 'Untitled')}</a>&nbsp;`
    }));
  }
  
  if (items.length === 0) {
    closeAutocomplete();
    return;
  }
  
  autocompleteItems = items;
  autocompleteSelectedIndex = 0;

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.showAutocomplete === 'function') {
    const staleDom = document.getElementById('editor-autocomplete-list');
    if (staleDom && !staleDom.dataset?.reactAutocomplete) staleDom.remove();
    const coords = getCaretCoordinates(textarea, startPos);
    overlaysBridge.showAutocomplete({
      items: autocompleteItems.map(i => ({ label: i.label })),
      selectedIndex: autocompleteSelectedIndex,
      anchorLeft: coords.left,
      anchorTop: coords.top,
    });
    return;
  }

  let dropdown = document.getElementById('editor-autocomplete-list');
  if (!dropdown) {
    dropdown = document.createElement('div');
    dropdown.id = 'editor-autocomplete-list';
    dropdown.className = 'editor-autocomplete-dropdown';
    document.body.appendChild(dropdown);
  }
  
  renderAutocompleteDropdown();
  
  const coords = getCaretCoordinates(textarea, startPos);
  const dropdownHeight = dropdown.offsetHeight || 150;
  const dropdownWidth = dropdown.offsetWidth || 220;
  const viewportWidth = window.innerWidth || 1024;
  const viewportHeight = window.innerHeight || 768;

  const clampedLeft = Math.max(10, Math.min(viewportWidth - dropdownWidth - 10, Math.round(coords.left)));
  dropdown.style.left = `${clampedLeft}px`;

  const viewportCaretTop = coords.top;
  const spaceBelow = viewportHeight - (viewportCaretTop + 20);

  if (spaceBelow < dropdownHeight && viewportCaretTop > dropdownHeight) {
    dropdown.style.top = `${Math.max(10, Math.round(coords.top - dropdownHeight - 4))}px`;
  } else {
    dropdown.style.top = `${Math.max(10, Math.min(viewportHeight - dropdownHeight - 10, Math.round(coords.top + 20)))}px`;
  }
}

function renderAutocompleteDropdown() {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.updateAutocompleteSelection === 'function') {
    overlaysBridge.updateAutocompleteSelection(autocompleteSelectedIndex);
    return;
  }

  const dropdown = document.getElementById('editor-autocomplete-list');
  if (!dropdown) return;
  
  dropdown.innerHTML = autocompleteItems.map((item, idx) => {
    const isSelected = idx === autocompleteSelectedIndex;
    return `
      <button class="editor-autocomplete-item${isSelected ? ' selected' : ''}" 
              onclick="selectAutocompleteItem(${idx}); event.preventDefault();">
        ${escH(item.label)}
      </button>
    `;
  }).join('');
}

function selectAutocompleteItem(idx) {
  if (!activeAutocompleteTextarea || idx < 0 || idx >= autocompleteItems.length) return;
  
  const item = autocompleteItems[idx];
  const ta = activeAutocompleteTextarea;
  const isRich = ta ? ta.isContentEditable : false;
  const pos = isRich ? getCaretPositionInContentEditable(ta) : (ta ? ta.selectionStart : 0);
  const val = isRich ? ta.innerText : (ta ? ta.value : '');
  
  let insertedValue = item.value;
  let todoId = null;
  let isDecision = false;
  
  if (isRich) {
    let htmlToInsert = null;
    let nodeToFocus = null;
    
    if (item.value.startsWith('{todo:')) {
      const priority = item.value.split(':')[1].split('|')[0] || 'Medium';
      todoId = typeof generateTodoId === 'function' ? generateTodoId() : 'todo-' + Math.random().toString(36).slice(2, 9);
      htmlToInsert = `<span class="note-todo note-todo-draft" data-todo-id="${todoId}" data-todo-priority="${priority}" contenteditable="false"><span class="todo-urgency-label" contenteditable="false">todo urgency: <span class="todo-urgency-value-wrapper"><span class="todo-urgency-value">${priority}</span><span class="todo-urgency-options"><span class="todo-urgency-opt" onclick="event.stopPropagation(); window.setTodoUrgencyInline(this, 'High')">High</span><span class="todo-urgency-opt" onclick="event.stopPropagation(); window.setTodoUrgencyInline(this, 'Medium')">Medium</span><span class="todo-urgency-opt" onclick="event.stopPropagation(); window.setTodoUrgencyInline(this, 'Low')">Low</span></span></span></span><span class="note-todo-text" contenteditable="true">Todo Title</span></span>`;
    } else if (item.value.startsWith('!decision')) {
      let status = 'active';
      if (item.value.includes(':')) {
        status = item.value.split(':')[1].split(' ')[0] || 'active';
      }
      status = status.replace(/[^a-zA-Z]/g, '');
      const badgeText = `!decision:${status}`;
      const badgeHTML = `<strong class="pill-decision pill-decision-${status}" contenteditable="false">${badgeText}</strong>`;
      htmlToInsert = `<span class="note-decision-wrapper note-decision-draft" data-decision-status="${status}" data-decision-text="" contenteditable="false">${badgeHTML} <span class="note-decision-text" contenteditable="true">Decision Title</span></span>`;
      isDecision = true;
    } else if (item.value.trim().startsWith('@') || item.value.trim().startsWith('@"')) {
      const cleanName = item.value.trim().replace(/^@"?|"?$/g, '');
      const id = typeof resolveColleagueId === 'function' ? resolveColleagueId(cleanName, { allowCreate: false, allowMe: false }) : '';
      const colIdAttr = id ? ` data-colleague-id="${id}"` : '';
      const displayName = typeof getCollaboratorDisplayName === 'function' ? getCollaboratorDisplayName(cleanName) : cleanName;
      htmlToInsert = `<span class="pill-mention" data-colleague-label="${displayName}"${colIdAttr} contenteditable="false">@${displayName}</span>&nbsp;`;
    } else if (item.html) {
      htmlToInsert = item.html;
    }

    const sel = window.getSelection();
    if (sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const textNode = range.endContainer;
      if (textNode.nodeType === Node.TEXT_NODE) {
        const queryLength = pos - autocompleteStartPos;
        const startOffset = Math.max(0, range.endOffset - queryLength);
        range.setStart(textNode, startOffset);
        range.setEnd(textNode, range.endOffset);
        range.deleteContents();
      }

      if (htmlToInsert) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = htmlToInsert;
        
        let lastInserted = null;
        while (tempDiv.firstChild) {
          const child = tempDiv.firstChild;
          range.insertNode(child);
          lastInserted = child;
          
          range.setStartAfter(child);
          range.collapse(true);
        }
        
        if (lastInserted) {
          if (item.value.trim().startsWith('@') || item.value.trim().startsWith('@"')) {
            let hasContentAfter = false;
            let next = lastInserted.nextSibling;
            while (next) {
              if (next.nodeType === Node.ELEMENT_NODE || (next.nodeType === Node.TEXT_NODE && next.textContent.trim().length > 0)) {
                hasContentAfter = true;
                break;
              }
              next = next.nextSibling;
            }
            if (!hasContentAfter) {
              const spaceNode = document.createTextNode(' ');
              lastInserted.parentNode.insertBefore(spaceNode, lastInserted.nextSibling);
              lastInserted = spaceNode;
            }
          }

          sel.removeAllRanges();
          const newRange = document.createRange();
          newRange.setStartAfter(lastInserted);
          newRange.collapse(true);
          sel.addRange(newRange);
        }
        
        nodeToFocus = lastInserted?.closest?.('.note-todo-text, .note-decision-text') || lastInserted?.querySelector?.('.note-todo-text, .note-decision-text');
        if (!nodeToFocus && lastInserted && (lastInserted.classList?.contains('note-todo-text') || lastInserted.classList?.contains('note-decision-text'))) {
          nodeToFocus = lastInserted;
        }

        if (nodeToFocus) {
          setTimeout(() => {
            if (typeof window.focusAndSelectElementContents === 'function') {
              window.focusAndSelectElementContents(nodeToFocus);
            } else {
              nodeToFocus.focus();
            }
          }, 50);
        }
      } else {
        const textNode = document.createTextNode(item.value);
        range.insertNode(textNode);
        
        sel.removeAllRanges();
        const newRange = document.createRange();
        newRange.setStartAfter(textNode);
        newRange.collapse(true);
        sel.addRange(newRange);
      }
      
      if (item.note) {
        if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
          syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: item.note.id })
            .then(() => {
              if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
            })
            .catch(err => console.warn('Could not sync planner note association from note link', err));
        }
        if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
      }

      ta.dispatchEvent(new Event('input', { bubbles: true }));
      closeAutocomplete();
      ta.focus();

      if (item.value === '!decision:') {
        handleEditorAutocomplete({ target: ta });
      }
      return;
    }
  } else {
    let finalInsertedValue = insertedValue;
    if (item.note) {
      finalInsertedValue = `[[${item.note.title || item.value}]] `;
      if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
        syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: item.note.id })
          .then(() => {
            if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
          })
          .catch(err => console.warn('Could not sync planner note association from note link', err));
      }
      if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
    }
    const newVal = val.slice(0, autocompleteStartPos) + finalInsertedValue + val.slice(pos);
    ta.value = newVal;
    let caretPos = autocompleteStartPos + finalInsertedValue.length;
    if (item.caretOffset !== undefined) {
      caretPos = autocompleteStartPos + item.caretOffset;
    }
    ta.selectionStart = ta.selectionEnd = caretPos;
    
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    closeAutocomplete();
    ta.focus();

    if (item.value === '!decision:') {
      handleEditorAutocomplete({ target: ta });
    }
  }
}

function closeAutocomplete() {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.closeAutocomplete === 'function') {
    overlaysBridge.closeAutocomplete();
  } else {
    const dropdown = document.getElementById('editor-autocomplete-list');
    if (dropdown) dropdown.remove();
  }
  
  activeAutocompleteTextarea = null;
  autocompleteStartPos = 0;
  autocompleteType = '';
  autocompleteQuery = '';
  autocompleteItems = [];
}

// Intercept key events for autocomplete selection
function handleAutocompleteKeydown(e) {
  const dropdown = document.getElementById('editor-autocomplete-list');
  if (!dropdown) return false;
  
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    autocompleteSelectedIndex = (autocompleteSelectedIndex + 1) % autocompleteItems.length;
    renderAutocompleteDropdown();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    autocompleteSelectedIndex = (autocompleteSelectedIndex - 1 + autocompleteItems.length) % autocompleteItems.length;
    renderAutocompleteDropdown();
    return true;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    selectAutocompleteItem(autocompleteSelectedIndex);
    return true;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeAutocomplete();
    return true;
  }
  return false;
}

// Caret position finder for absolute positioning of the autocomplete dropdown
function getCaretCoordinates(element, position) {
  if (element.isContentEditable) {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0).cloneRange();
      let rect = range.getBoundingClientRect();
      // If rect is empty, insert temporary character to get dimensions
      if (!rect || (rect.left === 0 && rect.top === 0)) {
        const span = document.createElement('span');
        span.appendChild(document.createTextNode('\u200b'));
        range.insertNode(span);
        rect = span.getBoundingClientRect();
        const parent = span.parentNode;
        parent.removeChild(span);
        parent.normalize();
      }
      return {
        left: rect.left,
        top: rect.top
      };
    }
    const elementRect = element.getBoundingClientRect();
    return { left: elementRect.left, top: elementRect.top };
  }

  const div = document.createElement('div');
  const style = window.getComputedStyle(element);
  
  // Copy all textarea font/layout properties to mirror div
  const properties = [
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant',
    'lineHeight', 'wordSpacing', 'letterSpacing', 'textTransform',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'borderStyle', 'boxSizing', 'width', 'height'
  ];
  
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.whiteSpace = 'pre-wrap';
  div.style.wordWrap = 'break-word';
  
  properties.forEach(prop => {
    div.style[prop] = style[prop];
  });
  
  // Add matching scroll offsets
  div.style.overflow = 'hidden';
  
  const text = element.value.substring(0, position);
  div.textContent = text;
  
  const span = document.createElement('span');
  span.textContent = element.value.substring(position) || '.';
  div.appendChild(span);
  
  document.body.appendChild(div);
  
  const rect = element.getBoundingClientRect();
  const spanLeft = span.offsetLeft;
  const spanTop = span.offsetTop;
  
  document.body.removeChild(div);
  
  return {
    left: rect.left + spanLeft - element.scrollLeft,
    top: rect.top + spanTop - element.scrollTop
  };
}

function _mountCollabDetailsTeamCombobox(mountEl, { name, targetId, currentTeamId, onAfterTeamSelect }) {
  if (!mountEl || typeof createTeamCombobox !== 'function') return;
  const teamCombo = createTeamCombobox({
    currentTeamId,
    allowCreate: true,
    onCreateTeam: async () => {
      const teamName = await showPromptDialog(t('team.newTeamNamePrompt') || "Nom de la nouvelle équipe / New team name:");
      if (!teamName || !teamName.trim()) return;

      const newTeam = {
        id: 'team-' + Date.now(),
        name: teamName.trim(),
        managerId: ''
      };
      colleaguesDb.teams.push(newTeam);

      if (targetId === 'me') {
        colleaguesDb.me.teamId = newTeam.id;
      } else {
        const colRecord = colleaguesDb.colleagues.find(c => c.id === targetId);
        if (colRecord) colRecord.teamId = newTeam.id;
      }

      await saveColleaguesDb();
      reindexColleaguesDb();
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
      showCollaboratorModal(name);
    },
    onSelect: async (newTeamId) => {
      if (targetId === 'me') {
        colleaguesDb.me.teamId = newTeamId;
      } else {
        const colRecord = colleaguesDb.colleagues.find(c => c.id === targetId);
        if (colRecord) colRecord.teamId = newTeamId;
      }
      if (newTeamId === 'team-other-bucket') {
        const team = colleaguesDb.teams.find(t => t.id === newTeamId);
        if (team && team.managerId === targetId) team.managerId = '';
      }
      if (typeof onAfterTeamSelect === 'function') onAfterTeamSelect(newTeamId);

      await saveColleaguesDb();
      reindexColleaguesDb();
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
      showCollaboratorModal(name);
    }
  });
  mountEl.innerHTML = '';
  mountEl.appendChild(teamCombo);
}

async function _handleCollabManagerCheckboxChange(targetId, activeTeamId, checked, name) {
  if (!activeTeamId || activeTeamId === 'team-other-bucket') return;
  const team = colleaguesDb.teams.find(t => t.id === activeTeamId);
  if (team) {
    if (checked) {
      colleaguesDb.teams.forEach(t => {
        if (t.id === activeTeamId) t.managerId = targetId;
      });
    } else if (team.managerId === targetId) {
      team.managerId = '';
    }
  }
  await saveColleaguesDb();
  reindexColleaguesDb();
  if (typeof renderTeamPanel === 'function') renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  showCollaboratorModal(name);
}

function _saveCollabTagsChange(dbLabel, rawTags, name) {
  const tags = String(rawTags || '').split(',').map(s => s.trim()).filter(Boolean);
  setCollaboratorLabels(dbLabel, tags);
  if (typeof renderTeamPanel === 'function') renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  showCollaboratorModal(name);
}

function showCollaboratorModal(name) {
  if (!name) return;
  const cleanName = name.trim().charAt(0).toUpperCase() + name.trim().slice(1);
  const color = colorForGroup(cleanName);
  const col = collaboratorsMap[cleanName] || { agenda: [], delegations: [] };

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  const useReactDetails = !!(overlaysBridge && typeof overlaysBridge.syncCollabDetails === 'function');
  const contentDiv = document.getElementById('collab-details-modal-content');
  if (!useReactDetails && !contentDiv) return;

  if (!colleaguesDb) {
    colleaguesDb = ensureColleaguesDbShape(null);
    reindexColleaguesDb();
  }

  const targetId = (cleanName.toLowerCase() === (colleaguesDb.me.label || '').toLowerCase() || name.toLowerCase() === 'me') ? 'me' : (colleaguesDb.colleagues.find(c => c.label.toLowerCase() === cleanName.toLowerCase())?.id || '');
  const rec = colleaguesById.get(targetId);
  const dbLabel = rec ? rec.label : cleanName;
  const currentTeamId = rec ? rec.teamId : 'team-other-bucket';

  const currentTeam = colleaguesDb.teams.find(t => t.id === currentTeamId);
  const isManagerOfCurrentTeam = currentTeam ? currentTeam.managerId === targetId : false;

  const collabTags = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(dbLabel) : [];

  const mgrId = getColleagueManagerId(targetId);
  let managerRef = null;
  if (mgrId && !mgrId.startsWith('virtual-manager-')) {
    const mgrLabel = mgrId === 'me' ? (colleaguesDb.me.label) : (colleaguesById.get(mgrId)?.label || mgrId);
    const mgrNameForModal = mgrId === 'me' ? 'me' : mgrLabel;
    const userManagerChain = getColleagueManagerChain('me');
    const mgrIndex = userManagerChain.indexOf(mgrId);
    const badge = mgrIndex === 0
      ? 'Manager'
      : (mgrIndex > 0 ? `Grand Manager (${mgrIndex + 1}x)` : undefined);
    managerRef = { id: mgrId, label: mgrLabel, modalName: mgrNameForModal, isMe: mgrId === 'me', badge };
  }

  const peers = getColleaguePeers(targetId);
  const peerRefs = peers.map(p => ({
    id: p.id,
    label: p.label,
    modalName: p.id === 'me' ? 'me' : p.label,
    isMe: p.id === 'me',
  }));

  const directs = getColleagueDirects(targetId);
  const directRefs = directs.map(d => ({
    id: d.id,
    label: d.label,
    modalName: d.id === 'me' ? 'me' : d.label,
    isMe: d.id === 'me',
  }));

  const upcomingSyncEvents = getUpcomingCollaboratorPlannerEvents(cleanName, { syncOnly: true });
  const upcomingMeetings = getUpcomingCollaboratorPlannerEvents(cleanName, { syncOnly: false }).slice(0, 10);
  const upcomingNonSyncMeetings = upcomingMeetings.filter(e => (e.type || '').toLowerCase() !== 'sync');
  const hasUpcomingSync = upcomingSyncEvents.length > 0;
  const todayStr = formatLocalDateValue(new Date());

  const syncEventsForDisplay = [];
  const addedSyncKeys = new Set();
  for (const e of upcomingSyncEvents) {
    const key = e.recurrenceId ? `series:${e.recurrenceId}` : `single:${e.id || e.date || ''}:${e.startTime || ''}`;
    const countForKey = addedSyncKeys.has(key) ? 1 : 0;
    if (e.recurrenceId) {
      const currentCount = syncEventsForDisplay.filter(x => x.recurrenceId === e.recurrenceId).length;
      if (currentCount >= 4) continue;
      syncEventsForDisplay.push(e);
      addedSyncKeys.add(key);
    } else {
      if (countForKey >= 1) continue;
      syncEventsForDisplay.push(e);
      addedSyncKeys.add(key);
    }
    if (syncEventsForDisplay.length >= 10) break;
  }

  const linkedShownPaths = new Set();
  syncEventsForDisplay.forEach(e => {
    const linked = getPlannerEventLinkedNote(e);
    if (linked?.path) linkedShownPaths.add(linked.path);
  });
  upcomingNonSyncMeetings.forEach(e => {
    const linked = getPlannerEventLinkedNote(e);
    if (linked?.path) linkedShownPaths.add(linked.path);
  });

  const taggedNotes = manifest.filter(n => {
    if (!n?.date || n.date > todayStr) return false;
    const hasTopic = (n.topic_tags || []).some(t => normalizeCollaboratorKey(t) === normalizeCollaboratorKey(cleanName));
    const cached = collaborativeDataCache[n.path];
    const hasMention = cached && (
      (cached.mentions || []).some(m => normalizeCollaboratorKey(m.collaborator) === normalizeCollaboratorKey(cleanName)) ||
      (cached.delegations || []).some(d => normalizeCollaboratorKey(d.collaborator) === normalizeCollaboratorKey(cleanName))
    );
    return hasTopic || hasMention;
  }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const relatedNotesMap = new Map();
  taggedNotes
    .filter(n => !linkedShownPaths.has(n.path))
    .forEach(n => relatedNotesMap.set(n.path, n));
  const relatedNotes = Array.from(relatedNotesMap.values()).slice(0, 12);

  const pendingDelegations = (col.delegations || []).filter(d => (d.status || '').toLowerCase() !== 'done');
  const syncTop10 = syncEventsForDisplay;

  const startOfWeek = (date) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return d;
  };
  const formatInstanceLabel = (event) => {
    if (!event?.date) return `${event.startTime || ''} - ${event.endTime || ''}`.trim();
    const target = new Date(`${event.date}T00:00:00`);
    const now = new Date();
    const thisWeek = startOfWeek(now);
    const nextWeek = new Date(thisWeek); nextWeek.setDate(thisWeek.getDate() + 7);
    const weekAfter = new Date(thisWeek); weekAfter.setDate(thisWeek.getDate() + 14);
    let prefix = '';
    if (target >= thisWeek && target < nextWeek) prefix = 'This week';
    else if (target >= nextWeek && target < weekAfter) prefix = 'Next week';
    else prefix = event.date;
    return `${prefix} ${event.date} · ${event.startTime || ''} - ${event.endTime || ''}`.trim();
  };

  let groupedSyncItems = [];
  if (syncTop10.length > 0) {
    const seriesGroups = new Map();
    syncTop10.forEach(e => {
      const key = e.recurrenceId || `single:${e.id || e.date || ''}:${e.startTime || ''}`;
      if (!seriesGroups.has(key)) seriesGroups.set(key, []);
      seriesGroups.get(key).push(e);
    });
    groupedSyncItems = Array.from(seriesGroups.entries())
      .map(([key, list]) => ({ key, list: list.sort(comparePlannerEventsByStart) }))
      .sort((a, b) => comparePlannerEventsByStart(a.list[0], b.list[0]));
  }

  if (useReactDetails) {
    const syncGroups = groupedSyncItems.map(({ key, list: events }) => {
      const first = events[0];
      const title = first?.title || t('team.syncDefaultTitle');
      const isSeries = !!first?.recurrenceId;
      const info = isSeries ? getPlannerSeriesInfo(first) : null;
      const cadence = info && info.cadence ? ` (${info.cadence})` : undefined;
      const toInstance = (evt) => {
        const linked = getPlannerEventLinkedNote(evt);
        return {
          label: formatInstanceLabel(evt),
          linkedPath: linked?.path || undefined,
        };
      };
      return {
        key,
        title,
        isSeries,
        cadence,
        nextInstance: events[0] ? toInstance(events[0]) : null,
        otherInstances: events.slice(1, 4).map(toInstance),
      };
    });

    const delegationItems = pendingDelegations.slice(0, 10).map((d, idx) => {
      const rawStatus = String(d.status || 'pending').toLowerCase();
      const statusClass = rawStatus === 'done'
        ? 'done'
        : rawStatus === 'wip'
          ? 'wip'
          : rawStatus === 'high'
            ? 'high'
            : rawStatus === 'medium'
              ? 'med'
              : rawStatus === 'low'
                ? 'low'
                : 'pending';
      return {
        key: d.todoId || `del-${idx}`,
        text: d.text || t('todo.newShort'),
        status: d.status || t('team.pendingStatus'),
        statusClass,
        todoId: d.todoId || undefined,
      };
    });

    const meetingItems = upcomingNonSyncMeetings.map((e, idx) => {
      const linked = getPlannerEventLinkedNote(e);
      return {
        key: e.id || `mtg-${idx}-${e.date || ''}`,
        title: e.title || t('team.meetingLabel'),
        when: `${e.date || ''} · ${e.startTime || ''} - ${e.endTime || ''}`,
        typeLabel: (e.type || 'meeting').toUpperCase(),
        linkedPath: linked?.path || undefined,
      };
    });

    const noteItems = relatedNotes.map(n => ({
      path: n.path,
      title: n.title || n.path || t('board.newNoteShort'),
      date: n.date || '',
    }));

    overlaysBridge.syncCollabDetails({
      cleanName,
      dbLabel,
      targetId,
      isMe: targetId === 'me',
      initials: cleanName.slice(0, 2).toUpperCase(),
      colorBg: color.bg,
      colorText: color.text,
      hasUpcomingSync,
      currentTeamId,
      isOtherBucket: currentTeamId === 'team-other-bucket',
      isManagerOfCurrentTeam,
      tagsValue: collabTags.join(', '),
      manager: managerRef,
      peers: peerRefs,
      directs: directRefs,
      delegations: delegationItems,
      pendingDelegationsCount: pendingDelegations.length,
      syncGroups,
      syncCount: syncTop10.length,
      meetings: meetingItems,
      relatedNotes: noteItems,
      onMountTeamCombobox: (el) => {
        _mountCollabDetailsTeamCombobox(el, { name, targetId, currentTeamId });
      },
      onToggleManager: (checked) =>
        _handleCollabManagerCheckboxChange(targetId, currentTeamId, checked, name),
      onSaveTags: (rawTags) => {
        _saveCollabTagsChange(dbLabel, rawTags, name);
      },
      onOpenColleague: (modalName) => {
        closeModal('modal-collab-details');
        showCollaboratorModal(modalName);
      },
      onCreateSyncNote: () => {
        closeModal('modal-collab-details');
        createSyncNoteForCollaborator(cleanName);
      },
      onOpenNote: (path) => {
        closeModal('modal-collab-details');
        openNoteFromCollaborator(path, dbLabel);
      },
      onOpenTodo: (todoId) => {
        closeModal('modal-collab-details');
        openTodoOverlay(todoId);
      },
      onAssignTask: () => {
        closeModal('modal-collab-details');
        assignTaskToCollaborator(dbLabel, { closeModalFirst: true });
      },
      onRename: () => renameCollaboratorGlobal(dbLabel),
      onMerge: () => mergeColleagueGlobal(dbLabel),
      onDeleteMentions: () => deleteCollaboratorGlobal(dbLabel),
      onDeleteEntirely: () => deleteColleagueEntirelyGlobal(dbLabel),
    });

    openModal('modal-collab-details');
    return;
  }

  let managerHtml = '';
  if (managerRef) {
    managerHtml = `👤 <a style="cursor:pointer; text-decoration:underline; color:var(--accent);" onclick="closeModal('modal-collab-details'); showCollaboratorModal('${escA(managerRef.modalName)}')">${escH(managerRef.label)}</a>`;
    if (managerRef.badge) {
      managerHtml += ` <span class="sl-badge sl-badge-high" style="font-size:0.6rem; padding:1px 3px; margin-left:4px;">${escH(managerRef.badge)}</span>`;
    }
  } else {
    managerHtml = `<span style="color:var(--text-muted); font-style:italic;">None (Ultimate) / Non défini</span>`;
  }

  let peersHtml = '';
  if (peerRefs.length > 0) {
    peersHtml = peerRefs.map(p => {
      const label = p.isMe ? `${p.label} (Me)` : p.label;
      return `<div style="display:flex; align-items:center; gap:4px; margin-bottom:4px;">👤 <a style="cursor:pointer; text-decoration:underline; color:var(--accent);" onclick="closeModal('modal-collab-details'); showCollaboratorModal('${escA(p.modalName)}')">${escH(label)}</a></div>`;
    }).join('');
  } else {
    peersHtml = `<span style="color:var(--text-muted); font-style:italic;">No peers</span>`;
  }

  let directsHtml = '';
  if (directRefs.length > 0) {
    directsHtml = directRefs.map(d => {
      const label = d.isMe ? `${d.label} (Me)` : d.label;
      return `<div style="display:flex; align-items:center; gap:4px; margin-bottom:4px;">👤 <a style="cursor:pointer; text-decoration:underline; color:var(--accent);" onclick="closeModal('modal-collab-details'); showCollaboratorModal('${escA(d.modalName)}')">${escH(label)}</a></div>`;
    }).join('');
  } else {
    directsHtml = `<span style="color:var(--text-muted); font-style:italic;">No directs</span>`;
  }

  const swatchHtml = `<span class="swatch" style="background:${color.bg}; color:${color.text}; width:36px; height:36px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:1rem; margin-right: 0.8rem;">${cleanName.slice(0, 2).toUpperCase()}</span>`;
  const syncButtonHtml = hasUpcomingSync
    ? ''
    : `<button class="btn btn-primary" style="font-size:0.8rem; padding:6px 12px;" onclick="closeModal('modal-collab-details'); createSyncNoteForCollaborator('${escA(cleanName)}');">📝 Sync</button>`;

  let syncListHtml = '';
  if (groupedSyncItems.length === 0) {
    syncListHtml = `<div style="font-size:0.85rem; color:var(--text-muted); font-style:italic; margin-bottom:1rem;">No upcoming sync block in planner.</div>`;
  } else {
    syncListHtml = `<div style="display:flex; flex-direction:column; gap:0.4rem; max-height:260px; overflow-y:auto; margin-bottom:1rem;">`;
    groupedSyncItems.forEach(({ list: events }) => {
      const first = events[0];
      const title = first?.title || t('team.syncDefaultTitle');
      const isSeries = !!first?.recurrenceId;
      const info = isSeries ? getPlannerSeriesInfo(first) : null;
      const cadence = info && info.cadence ? ` (${info.cadence})` : '';

      const nextInstance = events[0] || null;
      const otherInstances = events.slice(1, 4);

      const renderInstance = (event, prefix = '') => {
        const linked = getPlannerEventLinkedNote(event);
        const label = `${prefix}${formatInstanceLabel(event)}`;
        if (linked?.path) {
          return `<a title="${escA(t('team.openSeriesInstanceTooltip'))}" style="cursor:pointer; text-decoration:underline; color:var(--accent);" onclick="closeModal('modal-collab-details'); openNoteFromCollaborator('${escA(linked.path)}', '${escA(dbLabel)}')">${escH(label)}</a>`;
        }
        return `<span title="${escA(t('team.noLinkedSeriesInstanceTooltip'))}" style="color:var(--text-muted);">${escH(label)}</span>`;
      };

      let cardHtml = `<div style="font-size:0.83rem; padding:8px; background:var(--card-bg-alt); border-radius:6px; border:1px solid var(--card-border);">`;
      cardHtml += `<div style="font-weight:700; color:var(--text);">${escH(title)}</div>`;
      if (nextInstance) {
        cardHtml += `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;"><strong>${escH(t('team.nextInstance'))}:</strong> ${renderInstance(nextInstance)}</div>`;
      }
      if (isSeries) {
        cardHtml += `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:3px;">${escH(t('team.seriesLabel'))}${escH(cadence)}</div>`;
      }
      if (otherInstances.length > 0) {
        cardHtml += `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:5px;">${escH(t('team.otherInstances'))}:</div>`;
        otherInstances.forEach((evt, idx) => {
          cardHtml += `<div style="font-size:0.75rem; margin-top:2px;">${idx + 1}) ${renderInstance(evt)}</div>`;
        });
      }
      cardHtml += `</div>`;
      syncListHtml += cardHtml;
    });
    syncListHtml += `</div>`;
  }

  let meetingsHtml = '';
  if (upcomingNonSyncMeetings.length === 0) {
    meetingsHtml = `<div style="font-size:0.85rem; color:var(--text-muted); font-style:italic; margin-bottom:1rem;">${escH(t('team.noUpcomingMeetings'))}</div>`;
  } else {
    meetingsHtml = `<div style="display:flex; flex-direction:column; gap:0.4rem; max-height:260px; overflow-y:auto; margin-bottom:1rem;">`;
    upcomingNonSyncMeetings.forEach(e => {
      const linked = getPlannerEventLinkedNote(e);
      const when = `${e.date || ''} · ${e.startTime || ''} - ${e.endTime || ''}`;
      const typeLabel = (e.type || 'meeting').toUpperCase();
      const titleHtml = linked && linked.path
        ? `<a style="cursor:pointer; text-decoration:underline; font-weight:600; color:var(--accent);" onclick="closeModal('modal-collab-details'); openNoteFromCollaborator('${escA(linked.path)}', '${escA(dbLabel)}')">${escH(e.title || t('team.meetingLabel'))}</a>`
        : `<strong>${escH(e.title || t('team.meetingLabel'))}</strong>`;
      meetingsHtml += `<div style="font-size:0.83rem; padding:8px; background:var(--card-bg-alt); border-radius:6px; border:1px solid var(--card-border);">${titleHtml}<div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">${escH(when)} · ${escH(typeLabel)}</div></div>`;
    });
    meetingsHtml += `</div>`;
  }

  let delegationsHtml = '';
  if (pendingDelegations.length === 0) {
    delegationsHtml = '';
  } else {
    delegationsHtml = `<div style="display:flex; flex-direction:column; gap:0.4rem; max-height:180px; overflow-y:auto; margin-bottom:1rem;">`;
    pendingDelegations.slice(0, 10).forEach(d => {
      const rawStatus = String(d.status || 'pending').toLowerCase();
      const statusClass = rawStatus === 'done'
        ? 'done'
        : rawStatus === 'wip'
          ? 'wip'
          : rawStatus === 'high'
            ? 'high'
            : rawStatus === 'medium'
              ? 'med'
              : rawStatus === 'low'
                ? 'low'
                : 'pending';
      const status = d.status || t('team.pendingStatus');
      if (d.todoId) {
        delegationsHtml += `<div style="display:flex; justify-content:space-between; align-items:center; font-size:0.82rem; padding:6px; background:var(--card-bg-alt); border-radius:4px; border:1px solid var(--card-border); cursor:pointer;" onclick="closeModal('modal-collab-details'); openTodoOverlay('${escA(d.todoId)}');"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; margin-right:0.5rem;">${escH(d.text || t('todo.newShort'))}</span><span class="sl-badge sl-badge-${statusClass}" style="font-size:0.65rem; padding:1px 4px;">${escH(status)}</span></div>`;
      } else {
        delegationsHtml += `<div style="display:flex; justify-content:space-between; align-items:center; font-size:0.82rem; padding:6px; background:var(--card-bg-alt); border-radius:4px; border:1px solid var(--card-border);"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; margin-right:0.5rem;">${escH(d.text || t('todo.newShort'))}</span><span class="sl-badge sl-badge-${statusClass}" style="font-size:0.65rem; padding:1px 4px;">${escH(status)}</span></div>`;
      }
    });
    delegationsHtml += `</div>`;
  }

  let relatedNotesHtml = '';
  if (relatedNotes.length === 0) {
    relatedNotesHtml = `<div style="font-size:0.85rem; color:var(--text-muted); font-style:italic;">${escH(t('team.noRelatedNotesYet'))}</div>`;
  } else {
    relatedNotesHtml = `<div style="display:flex; flex-direction:column; gap:0.4rem; max-height:220px; overflow-y:auto;">`;
    relatedNotes.forEach(n => {
      relatedNotesHtml += `<div style="font-size:0.82rem; padding:6px; background:var(--card-bg-alt); border-radius:4px; border:1px solid var(--card-border);"><a style="cursor:pointer; text-decoration:underline; font-weight:600; color:var(--accent);" onclick="closeModal('modal-collab-details'); openNoteFromCollaborator('${escA(n.path)}', '${escA(dbLabel)}')">${escH(n.title || n.path || t('board.newNoteShort'))}</a><span style="font-size:0.72rem; color:var(--text-muted); margin-left:6px;">${escH(n.date || '')}</span></div>`;
    });
    relatedNotesHtml += `</div>`;
  }

  contentDiv.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--card-border); padding-bottom:1rem; margin-bottom:1rem;">
      <div style="display:flex; align-items:center;">
        ${swatchHtml}
        <h2 style="margin:0; font-size:1.5rem; color:var(--text); text-transform:capitalize;">${escH(cleanName)}</h2>
      </div>
      <div style="display:flex; align-items:center; gap:0.5rem">
        ${syncButtonHtml}
        <div style="position:relative" class="collab-action-menu-container">
          <button class="btn btn-secondary" style="font-size:1rem; padding:2px 8px;" title="${escA(t('team.moreActions'))}" aria-label="${escA(t('team.moreActions'))}" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">⋮</button>
          <div class="collab-action-menu" style="display:none; position:absolute; right:0; top:100%; margin-top:4px; background:var(--card-bg); border:1px solid var(--card-border); border-radius:var(--radius-sm); z-index:1000; box-shadow:var(--shadow-lg); min-width:120px; text-align:left;">
              <div style="padding:8px 12px; cursor:pointer; font-size:0.85rem;" onmouseover="this.style.background='var(--card-bg-alt)'" onmouseout="this.style.background='transparent'" onclick="renameCollaboratorGlobal('${escA(dbLabel)}'); this.parentElement.style.display='none'">${escH(t('team.renameCollaborator'))}</div>
              ${targetId !== 'me' ? `
              <div style="padding:8px 12px; cursor:pointer; font-size:0.85rem;" onmouseover="this.style.background='var(--card-bg-alt)'" onmouseout="this.style.background='transparent'" onclick="mergeColleagueGlobal('${escA(dbLabel)}'); this.parentElement.style.display='none'">${escH(t('team.mergeColleague') || 'Merge colleague...')}</div>
              <div style="padding:8px 12px; cursor:pointer; font-size:0.85rem; color:var(--danger, #ef4444);" onmouseover="this.style.background='var(--card-bg-alt)'" onmouseout="this.style.background='transparent'" onclick="deleteCollaboratorGlobal('${escA(dbLabel)}'); this.parentElement.style.display='none'">${escH(t('team.deleteCollaboratorMentions'))}</div>
              <div style="padding:8px 12px; cursor:pointer; font-size:0.85rem; color:var(--danger, #ef4444);" onmouseover="this.style.background='var(--card-bg-alt)'" onmouseout="this.style.background='transparent'" onclick="deleteColleagueEntirelyGlobal('${escA(dbLabel)}'); this.parentElement.style.display='none'">${escH(t('team.deleteColleagueEntirely') || 'Delete colleague entirely')}</div>
              ` : ''}
          </div>
        </div>
      </div>
    </div>

    <!-- Team & Role Settings -->
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1.2rem; margin-bottom:1rem; border-bottom:1px solid var(--card-border); padding-bottom:1rem;">
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Team / Équipe</div>
        <div id="collab-details-team-combobox-mount" style="position:relative;"></div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Role / Rôle</div>
        <label id="collab-details-is-manager-label" style="display:flex; align-items:center; gap:8px; cursor:${currentTeamId === 'team-other-bucket' ? 'default' : 'pointer'}; margin-top:8px; font-size:0.85rem; color:var(--text); opacity:${currentTeamId === 'team-other-bucket' ? 0.5 : 1}; pointer-events:${currentTeamId === 'team-other-bucket' ? 'none' : 'auto'};">
          <input type="checkbox" id="collab-details-is-manager" ${isManagerOfCurrentTeam ? 'checked' : ''} ${currentTeamId === 'team-other-bucket' ? 'disabled' : ''} style="width:16px; height:16px;">
          <span>${escH(t('team.managerLabel') || 'Manager')}</span>
        </label>
      </div>
    </div>

    <!-- Tags Editor -->
    <div style="margin-bottom:1rem; border-bottom:1px solid var(--card-border); padding-bottom:1rem;">
      <label for="collab-details-tags-input" style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Tags (VIP, Important, Vite...)</label>
      <input type="text" id="collab-details-tags-input" value="${escA(collabTags.join(', '))}" placeholder="Enter tags separated by commas..." style="width:100%; box-sizing:border-box; padding:6px; border:1px solid var(--card-border); border-radius:4px; background:var(--card-bg); color:var(--text); font-size:0.85rem;">
    </div>

    <!-- Reporting Hierarchy -->
    <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:1.2rem; margin-bottom:1rem; border-bottom:1px solid var(--card-border); padding-bottom:1rem;">
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Reports to / Manager</div>
        <div style="font-size:0.85rem; color:var(--text); margin-top:4px;">
          ${managerHtml}
        </div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Peers / Pairs</div>
        <div style="font-size:0.85rem; color:var(--text); margin-top:4px; max-height: 80px; overflow-y:auto; display:flex; flex-direction:column; gap:4px;">
          ${peersHtml}
        </div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:4px;">Direct Reports / Directs</div>
        <div style="font-size:0.85rem; color:var(--text); margin-top:4px; max-height: 80px; overflow-y:auto; display:flex; flex-direction:column; gap:4px;">
          ${directsHtml}
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.45rem; border-top:1px solid var(--card-border); padding-top:0.8rem;">
      <div style="font-size:0.86rem; font-weight:700; text-transform:uppercase; color:var(--text-muted);">${escH(t('team.delegatedTasks'))} (${pendingDelegations.length})</div>
    </div>
    ${delegationsHtml}
    <button class="btn btn-primary team-assign-task-btn" onclick="closeModal('modal-collab-details'); assignTaskToCollaborator('${escA(dbLabel)}', { closeModalFirst: true });">${escH(t('team.assignTask'))}</button>

    <div style="font-size:0.86rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.45rem; border-top:1px solid var(--card-border); padding-top:0.8rem;">${escH(t('team.nextSyncMeetings'))} (${syncTop10.length})</div>
    ${syncListHtml}

    <div style="font-size:0.86rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.45rem; border-top:1px solid var(--card-border); padding-top:0.8rem;">${escH(t('team.otherUpcomingMeetings'))} (${upcomingNonSyncMeetings.length})</div>
    ${meetingsHtml}

    <div style="font-size:0.86rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.45rem; border-top:1px solid var(--card-border); padding-top:0.8rem;">${escH(t('team.pastRelatedNotes'))} (${relatedNotes.length})</div>
    ${relatedNotesHtml}
  `;

  openModal('modal-collab-details');

  const managerCheckbox = document.getElementById('collab-details-is-manager');
  const tagsInput = document.getElementById('collab-details-tags-input');

  let activeTeamId = currentTeamId;

  const collabTeamMount = document.getElementById('collab-details-team-combobox-mount');
  if (collabTeamMount) {
    _mountCollabDetailsTeamCombobox(collabTeamMount, {
      name,
      targetId,
      currentTeamId,
      onAfterTeamSelect: (newTeamId) => {
        activeTeamId = newTeamId;
        if (managerCheckbox) {
          const labelEl = document.getElementById('collab-details-is-manager-label');
          if (newTeamId === 'team-other-bucket') {
            managerCheckbox.checked = false;
            managerCheckbox.disabled = true;
            if (labelEl) {
              labelEl.style.opacity = '0.5';
              labelEl.style.pointerEvents = 'none';
              labelEl.style.cursor = 'default';
            }
          } else {
            managerCheckbox.disabled = false;
            if (labelEl) {
              labelEl.style.opacity = '1';
              labelEl.style.pointerEvents = 'auto';
              labelEl.style.cursor = 'pointer';
            }
            const team = colleaguesDb.teams.find(t => t.id === newTeamId);
            managerCheckbox.checked = team ? team.managerId === targetId : false;
          }
        }
      },
    });
  }

  if (managerCheckbox) {
    managerCheckbox.addEventListener('change', async () => {
      await _handleCollabManagerCheckboxChange(targetId, activeTeamId, managerCheckbox.checked, name);
    });
  }

  if (tagsInput) {
    tagsInput.addEventListener('change', async () => {
      _saveCollabTagsChange(dbLabel, tagsInput.value, name);
    });
  }
}
window.showCollaboratorModal = showCollaboratorModal;

// --- Global Collaborator Rename & Delete ---

function escapeRegexLiteral(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function remapCollaboratorKeyAcrossSettings(oldName, newName) {
  const oldKey = normalizeCollaboratorKey(oldName);
  const newKey = normalizeCollaboratorKey(newName);
  if (!oldKey || !newKey || oldKey === newKey) return false;

  const settingsRef = getAppSettingsRef();
  let changed = false;

  const registry = getCollaboratorRegistryState();
  const registrySet = new Set(registry.keys);
  if (registrySet.has(oldKey)) {
    registrySet.delete(oldKey);
    changed = true;
  }
  if (!registrySet.has(newKey)) {
    registrySet.add(newKey);
    changed = true;
  }
  const nextRegistryKeys = Array.from(registrySet);
  if (nextRegistryKeys.length !== registry.keys.length || nextRegistryKeys.some((k, idx) => k !== registry.keys[idx])) {
    registry.keys = nextRegistryKeys;
    changed = true;
  }

  const aliases = getCollaboratorAliasMap();
  if (aliases[oldKey]) {
    if (!aliases[newKey]) aliases[newKey] = aliases[oldKey];
    delete aliases[oldKey];
    changed = true;
  }

  const labelsMap = getCollaboratorLabelsMap();
  if (Array.isArray(labelsMap[oldKey])) {
    const existing = Array.isArray(labelsMap[newKey]) ? labelsMap[newKey] : [];
    labelsMap[newKey] = Array.from(new Set([...existing, ...labelsMap[oldKey]]));
    delete labelsMap[oldKey];
    changed = true;
  }

  const hiddenSet = getCollaboratorHiddenSet();
  if (hiddenSet.has(oldKey)) {
    hiddenSet.delete(oldKey);
    hiddenSet.add(newKey);
    settingsRef.hiddenCollaborators = Array.from(hiddenSet).sort();
    changed = true;
  }

  const teamState = getTeamGroupsState();
  teamState.groups.forEach(group => {
    if (!Array.isArray(group.members) || group.members.length === 0) return;
    const before = group.members.join('|');
    group.members = Array.from(new Set(group.members.map(memberKey => memberKey === oldKey ? newKey : memberKey)));
    if (group.members.join('|') !== before) changed = true;
  });

  if (changed) {
    saveCollaboratorSettings();
  }
  return changed;
}

window.renameCollaboratorGlobal = async function(oldName) {
  const newName = await showPromptDialog(
    t('team.renameCollaboratorPrompt', { name: oldName }),
    oldName,
    { okLabel: t('team.renameCollaborator'), cancelLabel: t('editor.cancel') }
  );
  if (!newName || newName.trim() === '' || newName === oldName) return;
  const cleanNewName = newName.trim();

  const targetId = resolveColleagueId(oldName, { allowCreate: false, allowMe: false });
  if (!targetId) return;

  // 1. Rename in colleaguesDb
  const rec = colleaguesById.get(targetId);
  if (rec) {
    rec.label = cleanNewName;
  }

  // 2. Remap collaborator key across settings
  remapCollaboratorKeyAcrossSettings(oldName, cleanNewName);
  
  // 3. Update collaborator mentions in all notes (mentions etc)
  await updateCollaboratorInAllNotes(oldName, cleanNewName);

  // 4. Update tasks in todosManifest
  let todosChanged = false;
  if (Array.isArray(todosManifest)) {
    const oldKey = normalizeCollaboratorKey(oldName);
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const ownerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      if (ownerId === targetId || normalizeCollaboratorKey(todo.owner || '') === oldKey) {
        todo.owner = cleanNewName;
        todo.ownerId = targetId;
        todosChanged = true;
      }
      if (todo.askedBy && (normalizeCollaboratorKey(todo.askedBy) === oldKey || resolveColleagueId(todo.askedBy, { allowCreate: false, allowMe: false }) === targetId)) {
        todo.askedBy = cleanNewName;
        todosChanged = true;
      }
      if (Array.isArray(todo.collaborators)) {
        const idx = todo.collaborators.findIndex(c => normalizeCollaboratorKey(c) === oldKey || c === targetId);
        if (idx !== -1) {
          todo.collaborators[idx] = cleanNewName;
          todosChanged = true;
        }
      }
    });
  }

  // 5. Update calendar events in plannerEvents
  let plannerChanged = false;
  if (Array.isArray(plannerEvents)) {
    const oldKey = normalizeCollaboratorKey(oldName);
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      let changed = false;
      if (event.collaboratorName && normalizeCollaboratorKey(event.collaboratorName) === oldKey) {
        event.collaboratorName = cleanNewName;
        changed = true;
      }
      if (Array.isArray(event.collaborators)) {
        const idx = event.collaborators.findIndex(c => normalizeCollaboratorKey(c) === oldKey || c === targetId);
        if (idx !== -1) {
          event.collaborators[idx] = cleanNewName;
          changed = true;
        }
      }
      if (changed) plannerChanged = true;
    });
  }

  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 6. Save DB, re-index, and dedupe
  await saveColleaguesDb();
  reindexColleaguesDb();
  await dedupeColleaguesWorkspaceData({ persist: true });

  // 7. Refresh UI
  closeModal('modal-collab-details');
  renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  if (typeof renderPlanner === 'function') renderPlanner();
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'COLLEAGUES_UPDATED' });
  }
};

window.deleteCollaboratorGlobal = async function(oldName) {
  const confirmed = await showConfirmDialog(
    t('team.confirmDeleteCollaboratorMentions', { name: oldName }),
    { isDanger: true, confirmLabel: t('team.deleteCollaboratorMentions') }
  );
  if (!confirmed) return;
  
  const oldKey = normalizeCollaboratorKey(oldName);
  const targetId = resolveColleagueId(oldName, { allowCreate: false, allowMe: false });

  // 1. Update HTML notes (mentions etc)
  await updateCollaboratorInAllNotes(oldName, null);

  // 2. Prune tasks in todosManifest
  let todosChanged = false;
  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const ownerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      if ((targetId && ownerId === targetId) || normalizeCollaboratorKey(todo.owner || '') === oldKey) {
        todo.owner = 'me';
        todo.ownerId = 'me';
        todosChanged = true;
      }
      if (todo.askedBy && (normalizeCollaboratorKey(todo.askedBy) === oldKey || (targetId && resolveColleagueId(todo.askedBy, { allowCreate: false, allowMe: false }) === targetId))) {
        todo.askedBy = '';
        todosChanged = true;
      }
      if (Array.isArray(todo.collaborators)) {
        const beforeLen = todo.collaborators.length;
        todo.collaborators = todo.collaborators.filter(c => normalizeCollaboratorKey(c) !== oldKey && (!targetId || c !== targetId));
        if (todo.collaborators.length !== beforeLen) todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }

  // 3. Prune calendar events in plannerEvents
  let plannerChanged = false;
  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      let changed = false;
      if (event.collaboratorName && normalizeCollaboratorKey(event.collaboratorName) === oldKey) {
        event.collaboratorName = '';
        changed = true;
      }
      if (Array.isArray(event.collaborators)) {
        const beforeLen = event.collaborators.length;
        event.collaborators = event.collaborators.filter(c => normalizeCollaboratorKey(c) !== oldKey && (!targetId || c !== targetId));
        if (event.collaborators.length !== beforeLen) changed = true;
      }
      if (changed) plannerChanged = true;
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  closeModal('modal-collab-details');
  renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  if (typeof renderPlanner === 'function') renderPlanner();
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'COLLEAGUES_UPDATED' });
  }
};

window.deleteColleagueEntirelyGlobal = async function(oldName) {
  const confirmed = await showConfirmDialog(
    t('team.deleteColleagueEntirelyConfirm', { name: oldName }) || `Are you sure you want to delete ${oldName} entirely? This will remove them from the database, clear their team assignments, and remove their mentions from all notes.`,
    { isDanger: true, confirmLabel: t('team.deleteColleagueEntirely') || "Delete Entirely" }
  );
  if (!confirmed) return;

  const targetId = resolveColleagueId(oldName, { allowCreate: false, allowMe: false });
  if (!targetId) return;

  // 1. Remove colleague record
  colleaguesDb.colleagues = colleaguesDb.colleagues.filter(c => c.id !== targetId);

  // 2. Clear managers of teams
  colleaguesDb.teams.forEach(t => {
    if (t.managerId === targetId) {
      t.managerId = '';
    }
  });

  // 3. Update settings and groups
  const oldKey = normalizeCollaboratorKey(oldName);
  const settingsRef = getAppSettingsRef();
  if (settingsRef) {
    const registry = getCollaboratorRegistryState();
    if (registry && Array.isArray(registry.keys)) {
      registry.keys = registry.keys.filter(k => k !== oldKey);
    }
    const aliases = getCollaboratorAliasMap();
    if (aliases && aliases[oldKey]) {
      delete aliases[oldKey];
    }
    const labelsMap = getCollaboratorLabelsMap();
    if (labelsMap && labelsMap[oldKey]) {
      delete labelsMap[oldKey];
    }
    const hiddenSet = getCollaboratorHiddenSet();
    if (hiddenSet && hiddenSet.has(oldKey)) {
      hiddenSet.delete(oldKey);
      settingsRef.hiddenCollaborators = Array.from(hiddenSet).sort();
    }
    const teamState = getTeamGroupsState();
    if (teamState && Array.isArray(teamState.groups)) {
      teamState.groups.forEach(group => {
        if (Array.isArray(group.members)) {
          group.members = group.members.filter(m => m !== oldKey);
        }
      });
    }
    saveCollaboratorSettings();
  }

  // 4. Update HTML notes (mentions etc)
  await updateCollaboratorInAllNotes(oldName, null);

  // 5. Prune tasks in todosManifest
  let todosChanged = false;
  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const ownerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      if (ownerId === targetId || normalizeCollaboratorKey(todo.owner || '') === oldKey) {
        todo.owner = 'me';
        todo.ownerId = 'me';
        todosChanged = true;
      }
      if (todo.askedBy && (normalizeCollaboratorKey(todo.askedBy) === oldKey || resolveColleagueId(todo.askedBy, { allowCreate: false, allowMe: false }) === targetId)) {
        todo.askedBy = '';
        todosChanged = true;
      }
      if (Array.isArray(todo.collaborators)) {
        const beforeLen = todo.collaborators.length;
        todo.collaborators = todo.collaborators.filter(c => normalizeCollaboratorKey(c) !== oldKey && c !== targetId);
        if (todo.collaborators.length !== beforeLen) todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }

  // 6. Prune calendar events in plannerEvents
  let plannerChanged = false;
  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      let changed = false;
      if (event.collaboratorName && normalizeCollaboratorKey(event.collaboratorName) === oldKey) {
        event.collaboratorName = '';
        changed = true;
      }
      if (Array.isArray(event.collaborators)) {
        const beforeLen = event.collaborators.length;
        event.collaborators = event.collaborators.filter(c => normalizeCollaboratorKey(c) !== oldKey && c !== targetId);
        if (event.collaborators.length !== beforeLen) changed = true;
      }
      if (changed) plannerChanged = true;
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 7. Update and save databases
  await saveColleaguesDb();
  reindexColleaguesDb();
  await dedupeColleaguesWorkspaceData({ persist: true });

  // 8. Refresh UI
  closeModal('modal-collab-details');
  renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  if (typeof renderPlanner === 'function') renderPlanner();
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'COLLEAGUES_UPDATED' });
  }
  toast(t('team.deleteSuccessToast', { name: oldName }) || `Colleague ${oldName} deleted entirely.`);
};

async function _executeCollabMerge(primaryId, primaryName, selectedList, onDismiss) {
  if (!selectedList || selectedList.length === 0) {
    await showAlertDialog(t('team.pleaseSelectColleague') || "Please select at least one colleague to merge.");
    return false;
  }

  const selectedNames = selectedList.map(c => c.label).join(', ');
  const confirmed = await showConfirmDialog(
    t('team.confirmMergePrompt', { names: selectedNames, target: primaryName }) || `Are you sure you want to merge ${selectedNames} into ${primaryName}? This action is permanent.`,
    { isDanger: true, confirmLabel: t('team.mergeColleague') || "Merge" }
  );
  if (!confirmed) return false;

  toast(t('common.processing') || "Processing...");
  if (typeof onDismiss === 'function') onDismiss();

  let todosChanged = false;
  let plannerChanged = false;

  for (const item of selectedList) {
    const sourceId = item.id;
    const sourceName = item.label;

    if (sourceId === 'me') {
      await showAlertDialog("Cannot merge 'Me' (current user) into another colleague.");
      continue;
    }

    // 1. Rename collaborator key across settings
    remapCollaboratorKeyAcrossSettings(sourceName, primaryName);

    // 2. Update collaborator mentions in all notes
    await updateCollaboratorInAllNotes(sourceName, primaryName);

    // 3. Update database: remove source colleague record
    colleaguesDb.colleagues = colleaguesDb.colleagues.filter(c => c.id !== sourceId);

    // 4. Update team management: if source managed a team, transfer to primary
    colleaguesDb.teams.forEach(team => {
      if (team.managerId === sourceId) {
        if (primaryId && !colleaguesDb.teams.some(other => other.id !== team.id && other.managerId === primaryId)) {
          team.managerId = primaryId;
        } else {
          team.managerId = '';
        }
      }
    });

    // 5. Update tasks in todosManifest
    if (Array.isArray(todosManifest)) {
      todosManifest.forEach(todo => {
        if (!todo || typeof todo !== 'object') return;
        const ownerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
        if (ownerId === sourceId) {
          todo.ownerId = primaryId;
          todo.owner = primaryId === 'me' ? getDefaultMeLabel() : primaryName;
          todosChanged = true;
        }
      });
    }

    // 6. Update calendar events in plannerEvents
    if (Array.isArray(plannerEvents)) {
      plannerEvents.forEach(event => {
        if (!event || typeof event !== 'object') return;
        let changed = false;
        if (Array.isArray(event.collaboratorIds)) {
          const idx = event.collaboratorIds.indexOf(sourceId);
          if (idx !== -1) {
            event.collaboratorIds.splice(idx, 1);
            if (primaryId !== 'me' && !event.collaboratorIds.includes(primaryId)) {
              event.collaboratorIds.push(primaryId);
            }
            changed = true;
          }
        }
        if (Array.isArray(event.collaborators)) {
          const idx = event.collaborators.findIndex(c => normalizeCollaboratorKey(c) === normalizeCollaboratorKey(sourceName));
          if (idx !== -1) {
            event.collaborators.splice(idx, 1);
            if (primaryId !== 'me' && !event.collaborators.some(c => normalizeCollaboratorKey(c) === normalizeCollaboratorKey(primaryName))) {
              event.collaborators.push(primaryName);
            }
            changed = true;
          }
        }
        if (changed) plannerChanged = true;
      });
    }
  }

  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 7. Save DB, re-index, and dedupe
  await saveColleaguesDb();
  reindexColleaguesDb();
  await dedupeColleaguesWorkspaceData({ persist: true });

  // 8. Refresh UI
  closeModal('modal-collab-details');
  renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
  toast(t('team.mergeSuccessToast', { name: primaryName }) || `Successfully merged selected colleagues into ${primaryName}.`);
  return true;
}

window.mergeColleagueGlobal = async function(primaryName) {
  const primaryId = resolveColleagueId(primaryName, { allowCreate: false, allowMe: true });
  if (!primaryId) return;

  // Get all potential source colleagues (excluding the primary colleague)
  const allColleagues = getAllColleagueRecords({ includeMe: true, includeHidden: true });
  const candidates = allColleagues.filter(c => c.id !== primaryId);

  if (candidates.length === 0) {
    await showAlertDialog(t('team.noOtherColleagues') || "There are no other colleagues to merge.");
    return;
  }

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.openMergeModal === 'function') {
    overlaysBridge.openMergeModal({
      primaryName,
      candidates: candidates.map(c => ({ id: c.id, label: c.label, isMe: c.id === 'me' })),
      onConfirm: async (selected) => _executeCollabMerge(
        primaryId,
        primaryName,
        selected,
        () => overlaysBridge.closeMergeModal(),
      ),
    });
    return;
  }

  // Create standard overlay modal for checkbox selection
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.style.zIndex = 3000;

  const box = document.createElement('div');
  box.className = 'dialog-box';
  box.style.width = '400px';

  const title = document.createElement('div');
  title.className = 'dialog-message';
  title.style.fontWeight = 'bold';
  title.style.marginBottom = '10px';
  title.textContent = t('team.mergeIntoTitle', { name: primaryName }) || `Merge into ${primaryName}`;
  box.appendChild(title);

  // Warning text
  const warning = document.createElement('div');
  warning.style.cssText = 'font-size:0.8rem; background:var(--card-bg-alt); border-left:4px solid var(--accent); padding:8px; margin-bottom:12px; color:var(--text-muted); line-height:1.4;';
  warning.textContent = t('team.mergeIntoDescription', { name: primaryName }) || `Select colleagues to merge into "${primaryName}". All their tasks, planner events, team management, and note mentions will be remapped to "${primaryName}", and they will be deleted.`;
  box.appendChild(warning);

  // Search input
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'dialog-input';
  searchInput.placeholder = t('team.searchPlaceholderColleague') || 'Search colleague...';
  searchInput.style.cssText = 'width:100%; padding:8px; box-sizing:border-box; margin-bottom:8px; background:var(--card-bg); color:var(--text); border:1px solid var(--card-border); border-radius:4px;';
  box.appendChild(searchInput);

  // Selected names label
  const selectedSummary = document.createElement('div');
  selectedSummary.id = 'merge-selected-summary';
  selectedSummary.style.cssText = 'font-size:0.8rem; color:var(--accent); font-weight:600; margin-bottom:10px; display:none; max-height:40px; overflow-y:auto;';
  box.appendChild(selectedSummary);

  // Checkbox container
  const checkboxContainer = document.createElement('div');
  checkboxContainer.style.cssText = 'display:flex; flex-direction:column; gap:8px; max-height:200px; overflow-y:auto; border:1px solid var(--card-border); padding:8px; border-radius:4px; margin-bottom:20px; background:var(--card-bg);';

  candidates.forEach(c => {
    const row = document.createElement('label');
    row.className = 'merge-colleague-row';
    row.dataset.colleagueName = c.label.toLowerCase();
    row.style.cssText = 'display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.9rem; color:var(--text); padding:4px; border-radius:3px;';
    
    row.onmouseover = () => row.style.background = 'var(--card-bg-alt)';
    row.onmouseout = () => row.style.background = 'transparent';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = c.id;
    cb.dataset.name = c.label;
    cb.style.cssText = 'width:16px; height:16px; cursor:pointer;';
    
    const labelSpan = document.createElement('span');
    labelSpan.textContent = c.id === 'me' ? `${c.label} (Me)` : c.label;
    
    row.appendChild(cb);
    row.appendChild(labelSpan);
    checkboxContainer.appendChild(row);
  });
  box.appendChild(checkboxContainer);

  // Search logic: checked rows stay visible, unchecked rows are filtered
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.toLowerCase().trim();
    const rows = checkboxContainer.querySelectorAll('.merge-colleague-row');
    rows.forEach(r => {
      const cb = r.querySelector('input[type="checkbox"]');
      const name = r.dataset.colleagueName;
      if (cb.checked || name.includes(q)) {
        r.style.display = 'flex';
      } else {
        r.style.display = 'none';
      }
    });
  });

  // Selected summary logic
  const updateSelectedSummary = () => {
    const checkedBoxes = Array.from(checkboxContainer.querySelectorAll('input[type="checkbox"]:checked'));
    if (checkedBoxes.length > 0) {
      const names = checkedBoxes.map(cb => cb.dataset.name).join(', ');
      selectedSummary.textContent = `${t('team.selectedColleaguesLabel') || 'Selected:'} ${names}`;
      selectedSummary.style.display = 'block';
    } else {
      selectedSummary.textContent = '';
      selectedSummary.style.display = 'none';
    }
  };

  checkboxContainer.addEventListener('change', (e) => {
    if (e.target && e.target.type === 'checkbox') {
      updateSelectedSummary();
    }
  });

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn';
  cancelBtn.textContent = t('editor.cancel') || 'Cancel';
  cancelBtn.onclick = () => {
    overlay.remove();
  };
  actions.appendChild(cancelBtn);

  const mergeBtn = document.createElement('button');
  mergeBtn.className = 'btn btn-save';
  mergeBtn.textContent = t('team.mergeColleague') || 'Merge';
  mergeBtn.onclick = async () => {
    const checkedBoxes = Array.from(checkboxContainer.querySelectorAll('input[type="checkbox"]:checked'));
    const selected = checkedBoxes.map(cb => ({ id: cb.value, label: cb.dataset.name }));
    await _executeCollabMerge(primaryId, primaryName, selected, () => overlay.remove());
  };
  actions.appendChild(mergeBtn);
  box.appendChild(actions);

  overlay.appendChild(box);
  document.body.appendChild(overlay);
};

function showProgressModal(titleText, statusText) {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.showProgress === 'function') {
    overlaysBridge.showProgress({ title: titleText, status: statusText, percent: 0 });
    return document.getElementById('progress-modal-overlay');
  }

  let overlay = document.getElementById('progress-modal-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'progress-modal-overlay';
    overlay.className = 'dialog-overlay';
    overlay.style.zIndex = 4000;

    const box = document.createElement('div');
    box.className = 'dialog-box';
    box.style.width = '350px';

    const title = document.createElement('div');
    title.id = 'progress-modal-title';
    title.style.fontWeight = 'bold';
    title.style.fontSize = '1.1rem';
    box.appendChild(title);

    const status = document.createElement('div');
    status.id = 'progress-modal-status';
    status.style.fontSize = '0.85rem';
    status.style.color = 'var(--text-muted)';
    box.appendChild(status);

    const barOuter = document.createElement('div');
    barOuter.style.cssText = 'width:100%; height:8px; background:var(--card-border); border-radius:4px; overflow:hidden;';
    
    const barInner = document.createElement('div');
    barInner.id = 'progress-modal-bar';
    barInner.style.cssText = 'width:0%; height:100%; background:var(--accent); transition:width 0.1s ease-out;';
    barOuter.appendChild(barInner);
    box.appendChild(barOuter);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  const pTitle = document.getElementById('progress-modal-title');
  if (pTitle) pTitle.textContent = titleText;
  const pStatus = document.getElementById('progress-modal-status');
  if (pStatus) pStatus.textContent = statusText;
  const pBar = document.getElementById('progress-modal-bar');
  if (pBar) pBar.style.width = '0%';
  return overlay;
}

function updateProgressModal(statusText, percent) {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.updateProgress === 'function') {
    overlaysBridge.updateProgress(statusText, percent);
    return;
  }

  const status = document.getElementById('progress-modal-status');
  if (status) status.textContent = statusText;
  const bar = document.getElementById('progress-modal-bar');
  if (bar) bar.style.width = `${percent}%`;
}

function hideProgressModal() {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.hideProgress === 'function') {
    overlaysBridge.hideProgress();
    return;
  }

  const overlay = document.getElementById('progress-modal-overlay');
  if (overlay) overlay.remove();
}

async function updateCollaboratorInAllNotes(oldName, newName) {
  const affectedNotes = new Set();
  
  // Find affected notes using cache
  Object.keys(collaborativeDataCache).forEach(path => {
    const data = collaborativeDataCache[path];
    const hasDelegation = data.delegations?.some(d => d.collaborator.toLowerCase() === oldName.toLowerCase());
    const hasMention = data.mentions?.some(m => m.collaborator.toLowerCase() === oldName.toLowerCase());
    if (hasDelegation || hasMention) {
      affectedNotes.add(path);
    }
  });

  const total = affectedNotes.size;
  const operationName = newName === null 
    ? (t('team.deletingProgress') || 'Deleting') 
    : (t('team.mergingProgress') || 'Merging');
    
  showProgressModal(
    `${operationName} ${oldName}...`,
    total === 0 ? "Updating database..." : `Found ${total} affected notes. Starting...`
  );

  if (total === 0) {
    updateProgressModal("Done", 100);
    setTimeout(hideProgressModal, 300);
    return;
  }
  
  try {
    let idx = 0;
    for (const path of affectedNotes) {
      idx++;
      const percent = Math.round((idx / total) * 100);
      const filename = path.split('/').pop() || path;
      updateProgressModal(`Updating ${filename} (${idx}/${total})...`, percent);
      
      await updateNoteAtPath(path, (base) => {
        let updatedHtml = base.mainHTML || '';
        const oldNameRegexStr = escapeRegexLiteral(oldName);
        
        const parser = new DOMParser();
        const doc = parser.parseFromString(updatedHtml, 'text/html');

        // 1. Update elements with onclick attribute referencing showCollaboratorModal('oldName')
        const allElements = doc.querySelectorAll('*');
        allElements.forEach(el => {
          const onclick = el.getAttribute('onclick');
          if (onclick) {
            const pattern = new RegExp(`showCollaboratorModal\\s*\\(\\s*['"]${oldNameRegexStr}['"]\\s*\\)`, 'i');
            if (pattern.test(onclick)) {
              if (newName) {
                const escapedName = newName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const newOnclick = onclick.replace(pattern, `showCollaboratorModal('${escapedName}')`);
                el.setAttribute('onclick', newOnclick);
              } else {
                el.removeAttribute('onclick');
                if (el.classList.contains('pill-mention')) {
                  el.classList.remove('pill-mention');
                }
              }
            }
          }
        });

        // Helper text node walker
        const walkTextNodes = (node, fn) => {
          if (node.nodeType === Node.TEXT_NODE) {
            fn(node);
          } else {
            for (let i = 0; i < node.childNodes.length; i++) {
              walkTextNodes(node.childNodes[i], fn);
            }
          }
        };

        // 2. Walk all text nodes and replace references (case-insensitive) using boundary lookahead
        walkTextNodes(doc.body, (textNode) => {
          const originalText = textNode.nodeValue;
          let newText = originalText;
          
          if (newName) {
            const regex = new RegExp(`@${oldNameRegexStr}(?![a-zA-Z0-9_])`, 'gi');
            newText = newText.replace(regex, `@${newName}`);
          } else {
            const regex = new RegExp(`@${oldNameRegexStr}(?![a-zA-Z0-9_])`, 'gi');
            newText = newText.replace(regex, oldName);
          }
          
          if (newText !== originalText) {
            textNode.nodeValue = newText;
          }
        });

        updatedHtml = doc.body.innerHTML;
        
        let newTopics = base.topic_tags || [];
        const topicIdx = newTopics.findIndex(t => t.toLowerCase() === oldName.toLowerCase());
        if (topicIdx !== -1) {
            if (newName) {
                newTopics[topicIdx] = newName;
            } else {
                newTopics.splice(topicIdx, 1);
            }
        }
        
        return { mainHTML: updatedHtml, topic_tags: newTopics };
      });
      // Also update the index cache
      await updateNoteInCollabIndex(path);
    }
    
    // Refresh UI
    if (typeof renderBoard === 'function') renderBoard();
    if (typeof renderTeamPanel === 'function') renderTeamPanel();
    
    updateProgressModal("Done", 100);
    setTimeout(hideProgressModal, 300);
  } catch (err) {
    hideProgressModal();
    console.error("Error updating collaborators:", err);
    await showAlertDialog(t('team.updateCollaboratorsError', { message: err.message }));
  }
}

if (typeof window !== 'undefined') {
  window.selectAutocompleteItem = selectAutocompleteItem;
}

