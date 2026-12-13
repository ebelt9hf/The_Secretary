// Extracted companion module from js/app-overlay.js (lines 11442-14906)
// ═══ Modals ═══
/** Hides "remember passphrase" controls when the OS keychain is unavailable (e.g. plain browser). */
async function applyPassphraseStorageAvailability(elementIds) {
  let available = false;
  try {
    available = !!(window.FirebaseSyncService && await window.FirebaseSyncService.isPassphraseStorageAvailable());
  } catch (e) {
    available = false;
  }
  elementIds.forEach((elId) => {
    const el = document.getElementById(elId);
    if (!el) return;
    const target = el.tagName === 'INPUT' ? (el.closest('label') || el) : el;
    target.style.display = available ? '' : 'none';
    if (!available && el.type === 'checkbox') el.checked = false;
  });
}

function openModal(id)  {
  const modal = document.getElementById(id);
  if (!modal) return;
  if (modal._closeTimer) {
    clearTimeout(modal._closeTimer);
    modal._closeTimer = null;
  }
  modal.style.display = 'flex';
  modal.classList.remove('closing');
  modal.classList.add('active');
  if (id === 'modal-cloud-sync-setup') {
    if (typeof switchSyncSetupTab === 'function') switchSyncSetupTab('signin');
    const syncInput = document.getElementById('sync-setup-sync-code');
    if (syncInput && (!syncInput.value || syncInput.getAttribute('data-linked') === 'true')) {
      syncInput.value = window.FirebaseSyncService?.getSyncCode() || window.FirebaseSyncService?.generateSyncCode() || '';
      syncInput.removeAttribute('data-linked');
    }
    const userInput = document.getElementById('sync-setup-username');
    if (userInput) {
      userInput.value = window.FirebaseSyncService?.getSyncCode() || 'Secretary Vault';
    }
    applyPassphraseStorageAvailability(['sync-setup-remember-pass']);
    if (typeof updateCustomFirebaseStatusUI === 'function') updateCustomFirebaseStatusUI();
  }
  if (id === 'modal-cloud-sync-unlock') {
    const userInput = document.getElementById('sync-unlock-username');
    if (userInput) {
      userInput.value = window.FirebaseSyncService?.getSyncCode() || 'Secretary Vault';
    }
    const remCb = document.getElementById('sync-unlock-remember-pass');
    if (remCb) {
      remCb.checked = typeof settings === 'object' && settings?.rememberPassphrase !== false;
    }
    applyPassphraseStorageAvailability(['sync-unlock-remember-pass', 'btn-sync-unlock-save']);
    const passInput = document.getElementById('sync-unlock-passphrase');
    if (passInput) {
      setTimeout(() => passInput.focus(), 60);
    }
  }
  if (id === 'modal-cloud-sync-password-rotate') {
    const userInput = document.getElementById('sync-rotate-username');
    if (userInput) {
      userInput.value = window.FirebaseSyncService?.getSyncCode() || 'Secretary Vault';
    }
    const curPass = document.getElementById('sync-rotate-current-pass');
    if (curPass) {
      setTimeout(() => curPass.focus(), 60);
    }
  }
  if (typeof rememberDialogFormState === 'function') rememberDialogFormState(modal);
}
window.openModal = openModal;

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  if (id === 'modal-cloud-exit-confirm' && typeof resolveCloudExitDialog === 'function' && typeof _cloudExitResolver === 'function') {
    resolveCloudExitDialog('cancel');
  }
  if (modal.classList.contains('closing')) return;
  if (modal._closeTimer) clearTimeout(modal._closeTimer);
  modal.classList.add('closing');
  modal._closeTimer = setTimeout(() => {
    modal.classList.remove('active', 'closing');
    modal.style.display = '';
    modal._closeTimer = null;
    if (typeof clearDialogFormState === 'function') clearDialogFormState(modal);
    if (window.AIChatController) {
      AIChatController.activeSuggestionRoute = null;
    }
  }, 160);
}
window.closeModal = closeModal;

function _closeModalOverlayElement(overlay) {
  if (!overlay) return;
  if (overlay.id === 'modal-cloud-exit-confirm' && typeof resolveCloudExitDialog === 'function' && typeof _cloudExitResolver === 'function') {
    resolveCloudExitDialog('cancel');
  }
  if (typeof removePlannerCreatePreview === 'function') removePlannerCreatePreview();
  if (overlay.classList.contains('closing')) return;
  if (overlay._closeTimer) clearTimeout(overlay._closeTimer);
  overlay.classList.add('closing');
  overlay._closeTimer = setTimeout(() => {
    overlay.classList.remove('active', 'closing');
    overlay.style.display = '';
    overlay._closeTimer = null;
    if (typeof clearDialogFormState === 'function') clearDialogFormState(overlay);
  }, 160);
}

function _findPrimarySaveButton(overlay) {
  if (!overlay) return null;
  return overlay.querySelector('.modal-actions .btn-save, .btn-save');
}

async function _requestCloseModalOverlay(overlay) {
  if (!overlay) return;
  const saveBtn = _findPrimarySaveButton(overlay);
  const requiresGuard = !!saveBtn;
  const dirty = requiresGuard && typeof hasDialogUnsavedChanges === 'function' && hasDialogUnsavedChanges(overlay);

  if (!dirty) {
    _closeModalOverlayElement(overlay);
    return;
  }

  const choice = await showUnsavedChangesDialog();
  if (choice === 'discard') {
    _closeModalOverlayElement(overlay);
    return;
  }
  if (choice === 'save' && saveBtn) {
    saveBtn.click();
  }
}

let _modalPanelMouseDown = false;
document.addEventListener('mousedown', e => {
  const activeOverlay = e.target.closest('.modal-overlay.active');
  if (!activeOverlay) {
    _modalPanelMouseDown = false;
    return;
  }
  _modalPanelMouseDown = !!e.target.closest('.modal');
}, true);

document.addEventListener('click', e => {
  const overlay = e.target.closest('.modal-overlay.active');
  if (!overlay || e.target !== overlay) return;
  if (_modalPanelMouseDown) {
    _modalPanelMouseDown = false;
    return;
  }
  if (e.button !== 0) return;
  _modalPanelMouseDown = false;
  _requestCloseModalOverlay(overlay);
});

// ── Image thumbnail strip in editor (inside info section below blocs) ─────────
function _findNoteImageInElement(container, item) {
  if (!container || !item) return null;
  if (item.id) {
    const byId = container.querySelector(`img[data-id="${item.id}"]`);
    if (byId) return byId;
  }
  if (item.assetPath) {
    const byAsset = container.querySelector(`img[data-asset-path="${item.assetPath}"]`);
    if (byAsset) return byAsset;
  }
  return Array.from(container.querySelectorAll('img')).find(
    img => img.src === item.src || img.getAttribute('src') === item.src
  ) || null;
}

function focusNoteImageFromStrip(item) {
  if (!item || !item.src) return;
  const ta = document.getElementById('edit-textarea');
  const sum = document.getElementById('edit-summary');
  let targetImg = null;
  let targetEditor = null;

  if (ta) {
    targetImg = _findNoteImageInElement(ta, item);
    if (targetImg) targetEditor = ta;
  }
  if (!targetImg && sum) {
    targetImg = _findNoteImageInElement(sum, item);
    if (targetImg) targetEditor = sum;
  }

  if (targetImg && targetEditor) {
    try {
      targetImg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      targetImg.scrollIntoView();
    }
    if (typeof selectEditorImage === 'function') {
      selectEditorImage(targetImg, targetEditor);
    }
  } else {
    const win = window.open();
    if (win) {
      win.document.write(`<img src="${escA(item.src)}" style="max-width:100%;display:block;margin:auto;background:#000;min-height:100vh">`);
      win.document.title = (typeof t === 'function' ? t('editor.imagePreview') : null) || 'Image preview';
    }
  }
}

function removeNoteImageFromStrip(item) {
  if (!item || !item.src) return;
  const ta = document.getElementById('edit-textarea');
  const sum = document.getElementById('edit-summary');
  let targetImg = null;
  let targetEditor = null;

  if (ta) {
    targetImg = _findNoteImageInElement(ta, item);
    if (targetImg) targetEditor = ta;
  }
  if (!targetImg && sum) {
    targetImg = _findNoteImageInElement(sum, item);
    if (targetImg) targetEditor = sum;
  }

  if (typeof hideImageActiveOverlay === 'function') {
    hideImageActiveOverlay();
  }

  if (targetImg) {
    const figure = targetImg.closest('.note-image-figure');
    if (figure) figure.remove();
    else targetImg.remove();
    if (targetEditor) {
      targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    if (typeof _imgTokenMap !== 'undefined') {
      for (const k in _imgTokenMap) {
        if (_imgTokenMap[k]?.includes(item.src) || (item.id && _imgTokenMap[k]?.includes(item.id))) {
          delete _imgTokenMap[k];
        }
      }
    }
    if (ta && typeof ta.value === 'string') {
      const escapedSrc = item.src.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`<img[^>]*(${item.id ? `data-id="${item.id}"|` : ''}src="${escapedSrc}")[^>]*>`, 'g');
      ta.value = ta.value.replace(regex, '');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  _lastImageStripSignature = null;
  syncImageStrip();
}

if (typeof window !== 'undefined') {
  window.focusNoteImageFromStrip = focusNoteImageFromStrip;
  window.removeNoteImageFromStrip = removeNoteImageFromStrip;
}

function syncImageStrip() {
  const noteEdit = document.getElementById('note-edit');
  if (!noteEdit) return;

  // Clean up any legacy strip outside info section if present
  noteEdit.querySelector(':scope > .edit-img-strip')?.remove();

  // Collect images from rich editor, summary, as well as token map
  const ta = document.getElementById('edit-textarea');
  const sum = document.getElementById('edit-summary');
  const domImgsTa = ta ? Array.from(ta.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const domImgsSum = sum ? Array.from(sum.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const tokenImgs = typeof _imgTokenMap !== 'undefined' ? Object.values(_imgTokenMap || {}) : [];
  const imgs = [...new Set([...domImgsTa, ...domImgsSum, ...tokenImgs])];
  const signature = imgs.join('\u0001');
  if (signature === _lastImageStripSignature) return;
  _lastImageStripSignature = signature;

  const items = imgs.map(tagHtml => {
    const srcMatch = tagHtml.match(/src="([^"]+)"/);
    if (!srcMatch) return null;
    const idMatch = tagHtml.match(/data-id="([^"]+)"/);
    const assetMatch = tagHtml.match(/data-asset-path="([^"]+)"/);
    return {
      src: srcMatch[1],
      id: idMatch ? idMatch[1] : null,
      assetPath: assetMatch ? assetMatch[1] : null,
      tagHtml,
    };
  }).filter(Boolean);

  const editorBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorBridge : null;
  if (editorBridge && typeof editorBridge.syncImageStrip === 'function') {
    editorBridge.syncImageStrip(items);
    return;
  }

  const fieldsContainer = document.getElementById('edit-fields-collapsible');
  let imagesRow = document.getElementById('overlay-images-row');
  let imagesStrip = document.getElementById('overlay-images-strip');

  if (!imagesRow && fieldsContainer) {
    imagesRow = document.createElement('div');
    imagesRow.className = 'field-row';
    imagesRow.id = 'overlay-images-row';
    imagesRow.style.cssText = 'align-items:flex-start; display:none; margin-top:0.6rem; padding-top:0.6rem; border-top:1px solid var(--card-border)';

    const label = document.createElement('span');
    label.className = 'field-label';
    label.style.marginTop = '4px';
    label.textContent = (typeof t === 'function' ? t('editor.imagesLabel') : null) || 'Images';
    imagesRow.appendChild(label);

    imagesStrip = document.createElement('div');
    imagesStrip.id = 'overlay-images-strip';
    imagesStrip.className = 'overlay-images-strip';
    imagesStrip.style.cssText = 'display:flex; flex-wrap:wrap; gap:0.4rem; align-items:center; flex:1';
    imagesRow.appendChild(imagesStrip);

    const blocksRow = document.getElementById('overlay-planner-blocks-row');
    if (blocksRow && blocksRow.nextSibling) {
      fieldsContainer.insertBefore(imagesRow, blocksRow.nextSibling);
    } else {
      fieldsContainer.appendChild(imagesRow);
    }
  }

  if (!imagesRow || !imagesStrip) return;

  if (!items.length) {
    imagesRow.style.display = 'none';
    imagesStrip.innerHTML = '';
    return;
  }

  imagesRow.style.display = 'flex';
  imagesStrip.innerHTML = '';

  items.forEach(item => {
    const wrap = document.createElement('div');
    wrap.className = 'edit-img-thumb-wrap';

    const thumb = document.createElement('img');
    thumb.className = 'edit-img-thumb';
    thumb.src = item.src;
    thumb.alt = 'Image';
    thumb.title = (typeof t === 'function' ? t('editor.locateImageTooltip') : null) || 'Scroll to and select image in note';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'edit-img-thumb-del';
    delBtn.title = (typeof t === 'function' ? t('editor.removeImageTooltip') : null) || 'Remove this image from note';
    delBtn.innerHTML = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

    delBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      removeNoteImageFromStrip(item);
    });

    thumb.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      focusNoteImageFromStrip(item);
    });

    wrap.appendChild(thumb);
    wrap.appendChild(delBtn);
    imagesStrip.appendChild(wrap);
  });
}

// ── Right Inspector Panel ──────────────────────────────────────────────────
function _getInspectorPaneBounds(containerWidth) {
  const safeWidth = Math.max(320, Math.floor(containerWidth || 0));
  const minW = 180;
  const maxByRatio = Math.max(minW, Math.floor(safeWidth * 0.5));
  const maxByContainer = Math.max(minW, safeWidth - 140);
  const maxW = Math.max(minW, Math.min(560, maxByRatio, maxByContainer));
  return { minW: Math.min(minW, maxW), maxW };
}

function _ensureInspectorResizeHandle(panel) {
  if (!panel || !panel.parentElement) return null;
  const parent = panel.parentElement;
  let handle = document.getElementById('overlay-inspector-resize-handle');
  if (!handle) {
    handle = document.createElement('div');
    handle.id = 'overlay-inspector-resize-handle';
    handle.className = 'edit-resize-handle inspector-resize-handle';
    handle.title = t('editor.resizeInspectorTooltip') || 'Resize inspector pane';
  }
  if (handle.parentElement !== parent) {
    parent.insertBefore(handle, panel);
  }
  return handle;
}

function _applyInspectorPaneWidth() {
  const panel = document.getElementById('overlay-right-panel');
  const main = document.querySelector('.overlay-main-layout');
  if (!panel || !main || panel.classList.contains('collapsed') || panel.style.display === 'none') return;

  const mainW = main.getBoundingClientRect().width;
  if (!mainW) return;
  const { minW, maxW } = _getInspectorPaneBounds(mainW);
  const desired = (typeof noteInspectorPaneWidth === 'number' && !isNaN(noteInspectorPaneWidth))
    ? noteInspectorPaneWidth
    : (panel.getBoundingClientRect().width || 320);
  const clamped = Math.max(minW, Math.min(maxW, desired));

  panel.style.width = `${Math.round(clamped)}px`;
  panel.style.minWidth = `${Math.round(minW)}px`;
  panel.style.maxWidth = `${Math.round(maxW)}px`;
  noteInspectorPaneWidth = Math.round(clamped);
}

function _initInspectorPaneResizeHandle() {
  const panel = document.getElementById('overlay-right-panel');
  const main = document.querySelector('.overlay-main-layout');
  const handle = document.getElementById('overlay-inspector-resize-handle');
  if (!panel || !main || !handle) return;

  const st = window._inspectorPaneResizeState || {
    dragging: false,
    mainRect: null,
    panel: null,
    handle: null,
    bound: false
  };

  st.panel = panel;
  st.handle = handle;
  window._inspectorPaneResizeState = st;

  handle.onmousedown = e => {
    if (st.panel.classList.contains('collapsed') || st.panel.style.display === 'none') return;
    st.dragging = true;
    st.mainRect = main.getBoundingClientRect();
    st.handle.classList.add('dragging');
    document.body.classList.add('note-inspector-resizing');
    e.preventDefault();
  };

  if (st.bound) return;
  st.bound = true;

  document.addEventListener('mousemove', e => {
    if (!st.dragging || !st.mainRect || !st.panel) return;
    const { minW, maxW } = _getInspectorPaneBounds(st.mainRect.width);
    const next = st.mainRect.right - e.clientX;
    const width = Math.max(minW, Math.min(maxW, next));
    noteInspectorPaneWidth = Math.round(width);
    st.panel.style.width = `${noteInspectorPaneWidth}px`;
    st.panel.style.minWidth = `${Math.round(minW)}px`;
    st.panel.style.maxWidth = `${Math.round(maxW)}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!st.dragging) return;
    st.dragging = false;
    if (st.handle) st.handle.classList.remove('dragging');
    document.body.classList.remove('note-inspector-resizing');
    if (typeof noteInspectorPaneWidth === 'number' && noteInspectorPaneWidth > 0) {
      try { localStorage.setItem('secretaryNoteInspectorPaneWidth', String(noteInspectorPaneWidth)); } catch (e) {}
    }
  });

  window.addEventListener('resize', () => {
    if (st.dragging) return;
    _applyInspectorPaneWidth();
  });
}

function toggleNoteInspectorCollapsed() {
  relatedNotesOpen = !relatedNotesOpen;
  try { localStorage.setItem('secretaryRelatedNotesOpen', relatedNotesOpen ? '1' : '0'); } catch(err) {}
  renderInspectorPanel();
}

function expandNoteInspectorFromDrag(e) {
  const panel = document.getElementById('overlay-right-panel');
  if (!panel || e.button !== 0) return;
  const downX = e.clientX;
  let isMouseDown = true;
  let didDrag = false;

  const onMouseMove = moveEvt => {
    if (!isMouseDown) return;
    const diff = downX - moveEvt.clientX;
    if (diff > 6) {
      didDrag = true;
      isMouseDown = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);

      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();

      const main = document.querySelector('.overlay-main-layout');
      if (main) {
        const mainRect = main.getBoundingClientRect();
        const { minW, maxW } = _getInspectorPaneBounds(mainRect.width);
        const next = mainRect.right - moveEvt.clientX;
        const width = Math.max(minW, Math.min(maxW, next));
        noteInspectorPaneWidth = Math.round(width);
        panel.style.width = `${noteInspectorPaneWidth}px`;
        panel.style.minWidth = `${Math.round(minW)}px`;
        panel.style.maxWidth = `${Math.round(maxW)}px`;

        const st = window._inspectorPaneResizeState;
        if (st) {
          st.dragging = true;
          st.mainRect = mainRect;
          if (st.handle) st.handle.classList.add('dragging');
          document.body.classList.add('note-inspector-resizing');
        }
      }
    }
  };

  const onMouseUp = () => {
    isMouseDown = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    if (!didDrag) {
      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();
    }
  };

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

function openInspectorLinkNotePicker(anchorEl) {
  openLinkNotePicker(anchorEl);
}

function openInspectorBlocAssocPicker(anchorEl, eventId) {
  if (!currentNote?.id || typeof plannerEvents === 'undefined') return;
  const ev = plannerEvents.find(item => item && item.id === eventId);
  if (!ev) return;
  const currentAssociated = (typeof getPlannerEventLinkedNoteIds === 'function')
    ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false })
    : [];
  openLinkNotePicker(anchorEl, {
    activeNoteId: currentNote.id,
    excludeNoteIds: [currentNote.id, ...currentAssociated],
    placeholder: t('editor.inspectorAssocPickerPlaceholder') || 'Search note to associate...',
    emptyText: t('editor.inspectorAssocPickerEmpty') || 'No note available to associate.',
    onSelect: async (noteMeta) => {
      if (typeof setPlannerEventAssociatedNote !== 'function') return;
      await setPlannerEventAssociatedNote(ev.id, noteMeta.id, true);
      if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
      await renderInspectorPanel();
    }
  });
}

async function removeInspectorBlocAssocNote(eventId, assocId) {
  if (typeof setPlannerEventAssociatedNote !== 'function' || !currentNote?.id) return;
  await setPlannerEventAssociatedNote(eventId, assocId, false);
  if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
  await renderInspectorPanel();
}

async function linkifyInspectorUnlinkedMention(notePath) {
  try {
    let noteText = (htmlLRUCache.get(notePath)?.text) || (noteContentCache[notePath]?.text);
    if (!noteText && StorageAPI && StorageAPI.readNoteContent) {
      const raw = await StorageAPI.readNoteContent(notePath);
      noteText = typeof raw === 'string' ? raw : (raw?.text || '');
    }
    if (noteText && currentNote?.title) {
      const escapeReg = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parser = new DOMParser();
      const doc = parser.parseFromString(noteText, 'text/html');
      const mainEl = doc.querySelector('main') || doc.body;

      let modified = false;
      const textNodes = [];
      const walk = node => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.parentNode && !['SCRIPT', 'STYLE', 'A', 'CODE', 'PRE'].includes(node.parentNode.tagName)) {
            textNodes.push(node);
          }
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          Array.from(node.childNodes).forEach(walk);
        }
      };
      walk(mainEl);

      const regex = new RegExp(`(^|[^[\\w])(${escapeReg(currentNote.title)})(?=[^\\]\\w]|$)`, 'i');
      for (const tNode of textNodes) {
        if (regex.test(tNode.nodeValue)) {
          tNode.nodeValue = tNode.nodeValue.replace(regex, `$1[[${currentNote.title}]]`);
          modified = true;
          break;
        }
      }

      if (modified) {
        const nextText = doc.documentElement.outerHTML;
        await StorageAPI.writeNoteContent(notePath, nextText);
        if (noteContentCache[notePath]) noteContentCache[notePath].text = nextText;
        toast(t('editor.mentionLinkified') || 'Mention linked successfully!');
        if (typeof rebuildNoteGraphIndex === 'function') await rebuildNoteGraphIndex();
        if (typeof renderInspectorPanel === 'function') await renderInspectorPanel();
      }
    }
  } catch (err) {
    console.warn('Could not linkify mention', err);
  }
}

async function completeInspectorLinkedTodo(todoId) {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  changeTodoPriority(todo.id, 'Done');
  await saveTodosManifest();

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    const isRich = ta.contentEditable === 'true';
    if (isRich) {
      const marker = ta.querySelector(`[data-todo-id="${todo.id}"]`);
      if (marker) {
        marker.setAttribute('data-todo-priority', 'Done');
        marker.removeAttribute('data-todo-status');
        marker.classList.add('note-todo-done');
        marker.classList.remove('note-todo-wip');
      }
    } else {
      ta.value = patchNoteSpanInText(ta.value, todo.id, {
        setAttr: {
          'data-todo-priority': 'Done',
          'data-todo-original-priority': todo.originalPriority || todo.priority || '',
          'data-todo-status': todo.status || ''
        },
        addClass: ['note-todo-done']
      });
    }
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  syncPreview();
  if (typeof renderBoard === 'function') renderBoard();
  await renderInspectorPanel();
  toast(t('common.todoMarkedDone'));
}

function updateInspectorAiSuggestionAssignee(idx, nextAssigneeId) {
  if (typeof window.setAiSuggestionAssignee !== 'function') return;
  const assigneeLabel = (typeof getColleagueLabelById === 'function')
    ? getColleagueLabelById(nextAssigneeId || '', nextAssigneeId || '')
    : (nextAssigneeId || '');
  window.setAiSuggestionAssignee(idx, assigneeLabel || '');
  toast(t('editor.delegationUpdatedOnProposal'));
}

async function updateInspectorLinkedTodoOwner(todoId, nextOwnerId) {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  const targetOwnerId = String(nextOwnerId || '').trim() || 'me';
  if ((todo.ownerId || todo.owner || 'me') === targetOwnerId) return;
  todo.ownerId = targetOwnerId;
  todo.owner = (typeof getColleagueLabelById === 'function')
    ? getColleagueLabelById(targetOwnerId, targetOwnerId)
    : targetOwnerId;
  todo.modified = new Date().toISOString().slice(0, 10);
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderBoard === 'function') renderBoard();
  toast(t('editor.todoDelegationSaved'));
}

if (typeof window !== 'undefined') {
  window._applyInspectorPaneWidth = _applyInspectorPaneWidth;
  window._initInspectorPaneResizeHandle = _initInspectorPaneResizeHandle;
  window.toggleNoteInspectorCollapsed = toggleNoteInspectorCollapsed;
  window.expandNoteInspectorFromDrag = expandNoteInspectorFromDrag;
  window.openInspectorLinkNotePicker = openInspectorLinkNotePicker;
  window.openInspectorBlocAssocPicker = openInspectorBlocAssocPicker;
  window.removeInspectorBlocAssocNote = removeInspectorBlocAssocNote;
  window.linkifyInspectorUnlinkedMention = linkifyInspectorUnlinkedMention;
  window.completeInspectorLinkedTodo = completeInspectorLinkedTodo;
  window.updateInspectorAiSuggestionAssignee = updateInspectorAiSuggestionAssignee;
  window.updateInspectorLinkedTodoOwner = updateInspectorLinkedTodoOwner;
}

async function _buildInspectorStatePayload(currentNoteId, aiEnabled, isCollapsed) {
  const activeTab = (activeInspectorTab === 'B' || activeInspectorTab === 'C') ? activeInspectorTab : 'A';
  const payload = {
    synced: true,
    visible: !!currentNote,
    collapsed: !!isCollapsed,
    currentNoteId: currentNoteId || '',
    activeTab,
    aiEnabled: !!aiEnabled,
    blocAssocStatus: 'empty',
    blocAssocEvents: [],
    backlinks: [],
    outgoingMentions: [],
    unlinkedMentions: [],
    pastSeriesNotes: [],
    similarNotes: [],
    showDecisionPicker: !!showDecisionPicker,
    decisionPickerQuery: decisionPickerQuery || '',
    decisionOptions: [],
    isDecisionMetadataLoading: false,
    activeDecisions: [],
    supersededDecisions: [],
    aiTodoSuggestions: [],
    linkedTodos: [],
    collaboratorGroups: [],
    knownCollaborators: [],
  };

  if (!currentNote || isCollapsed) {
    return payload;
  }

  const curManifest = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest
    : ((typeof window !== 'undefined' && Array.isArray(window.manifest)) ? window.manifest : []);

  if (activeTab === 'A') {
    if (currentNote.id) {
      if (!Array.isArray(plannerEvents) || (typeof plannerLoadState !== 'undefined' && (plannerLoadState === 'loading' || plannerLoadState === 'idle'))) {
        payload.blocAssocStatus = 'loading';
      } else {
        const primaryEvents = plannerEvents
          .filter(ev => ev && String(ev.noteId || '').trim() === String(currentNote.id || '').trim())
          .sort((a, b) => {
            const d = String(a.date || '').localeCompare(String(b.date || ''));
            return d !== 0 ? d : String(a.startTime || '').localeCompare(String(b.startTime || ''));
          });
        payload.blocAssocStatus = primaryEvents.length ? 'ready' : 'empty';
        payload.blocAssocEvents = primaryEvents.map(ev => {
          const typeLabel = t(`planner.${String(ev.type || '').toLowerCase()}`) || String(ev.type || 'bloc');
          const assocIds = (typeof getPlannerEventLinkedNoteIds === 'function')
            ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false }).filter(id => String(id || '').trim() !== String(currentNote.id || '').trim())
            : [];
          return {
            id: ev.id,
            headerText: `${ev.date || ''} ${ev.startTime || ''}-${ev.endTime || ''} · ${typeLabel}`,
            associatedNotes: assocIds.map(assocId => {
              const noteMeta = curManifest.find(n => String(n?.id || '').trim() === String(assocId || '').trim());
              return { id: assocId, title: noteMeta?.title || assocId, path: noteMeta?.path || '' };
            }),
          };
        });
      }
    }

    try {
      const backlinks = await getBacklinksForNote(currentNote);
      payload.backlinks = backlinks.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    const ta = document.getElementById('edit-textarea');
    const textVal = ta ? (ta.contentEditable === 'true' ? ta.textContent : ta.value) : (currentNote.mainHTML || '');
    const outgoingMatches = [];
    const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
    let match;
    while ((match = wikiLinkRegex.exec(textVal)) !== null) {
      outgoingMatches.push(match[1].trim());
    }
    if (ta && ta.querySelectorAll) {
      ta.querySelectorAll('.note-link, .wiki-link, a[data-note-path], a[data-note-id]').forEach(a => {
        const id = a.getAttribute('data-note-id');
        const path = a.getAttribute('data-note-path');
        const resolved = (id ? curManifest.find(n => n.id === id) : null) || (path ? curManifest.find(n => n.path === path) : null);
        const title = resolved?.title || a.textContent.replace(/^📝\s*/, '').trim();
        if (title) outgoingMatches.push(title);
      });
    }
    payload.outgoingMentions = Array.from(new Set(outgoingMatches)).map(title => {
      const found = curManifest.find(n => (n.title || '').toLowerCase() === title.toLowerCase());
      return { title, path: found?.path || null };
    });

    try {
      if (typeof getUnlinkedMentionsForNote === 'function') {
        const unlinked = await getUnlinkedMentionsForNote(currentNote);
        payload.unlinkedMentions = unlinked.map(({ note: mNote, snippet }) => ({
          title: mNote?.title || '',
          path: mNote?.path || '',
          snippet: snippet || '',
        }));
      }
    } catch (e) { console.warn('Could not compute unlinked mentions', e); }

    try {
      const pastSeries = getPastSeriesNotesForNote(currentNote);
      payload.pastSeriesNotes = pastSeries.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    try {
      const similar = getNotesSharingTags(currentNote);
      payload.similarNotes = similar.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }
  } else if (activeTab === 'B') {
    const activeMajor = (currentNote.major_topic_tags || [])[0];
    const decisionMetadataReady = (typeof isNoteDecisionMetadataReady === 'function')
      ? isNoteDecisionMetadataReady(currentNote)
      : false;
    const isDecisionMetadataLoading = !decisionMetadataReady && !!metadataHydrationProgress?.running;
    const noteDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')
      ? getMetadataDecisionEntriesForNote(currentNote)
      : [];
    const majorDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForMajor === 'function')
      ? getMetadataDecisionEntriesForMajor(activeMajor)
      : [];
    const decisionSource = (() => {
      if (!(decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')) {
        return isDecisionMetadataLoading ? [] : decisionsList;
      }
      const seen = new Set();
      const merged = [];
      for (const d of [...noteDecisionSource, ...majorDecisionSource]) {
        const key = `${d.status || 'active'}::${d.notePath || ''}::${d.text || ''}::${d.isLinked ? '1' : '0'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(d);
      }
      return merged;
    })();

    const query = (decisionPickerQuery || '').toLowerCase().trim();
    let optionsList = decisionSource;
    if (showDecisionPicker) {
      if (decisionMetadataReady && typeof searchMetadataDecisionEntries === 'function') {
        optionsList = query
          ? searchMetadataDecisionEntries(query, { major: activeMajor })
          : (activeMajor ? getMetadataDecisionEntriesForMajor(activeMajor) : getAllMetadataDecisionEntries());
      } else if (query) {
        optionsList = decisionSource.filter(d => d.text.toLowerCase().includes(query) || d.noteTitle.toLowerCase().includes(query));
      }
      payload.decisionOptions = optionsList.map(d => ({
        text: d.text || '',
        notePath: d.notePath || '',
        noteTitle: d.noteTitle || '',
        date: d.date || '',
        status: d.status || 'active',
      }));
    }

    const filterNoteOrMajor = (d, expectedStatus) => {
      if (d.status !== expectedStatus) return false;
      const isFromCurrentNote = (currentNote.id && d.noteId === currentNote.id) || (currentNote.path && d.notePath === currentNote.path);
      const hasSameMajor = (currentNote.major_topic_tags || []).some(major =>
        (d.major_topic_tags || []).map(x => x.toLowerCase()).includes(major.toLowerCase())
      );
      return isFromCurrentNote || hasSameMajor;
    };

    payload.isDecisionMetadataLoading = isDecisionMetadataLoading;
    payload.activeDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'active'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'active' }));
    payload.supersededDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'superseded'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'superseded' }));
  } else if (activeTab === 'C') {
    const aiSuggestions = Array.isArray(window._lastLLMSuggestions) ? window._lastLLMSuggestions : [];
    const aiStates = Array.isArray(window._lastLLMProposalStates) ? window._lastLLMProposalStates : [];
    payload.aiTodoSuggestions = aiSuggestions
      .map((item, idx) => ({ item, idx, state: aiStates[idx] || 'pending' }))
      .filter(entry => entry.item?.action === 'create_todo' && entry.state !== 'rejected')
      .map(({ item, idx, state }) => ({
        idx,
        title: String(item?.properties?.title || t('common.untitled') || 'Untitled').trim(),
        priority: item?.properties?.priority || 'Medium',
        state,
        assignee: item?.properties?.assignee || '',
      }));

    const linkedTodos = (todosManifest || [])
      .filter(todo => todo && todo.priority !== 'Done' && todo.noteId === currentNote?.id)
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    payload.linkedTodos = linkedTodos.map(todo => ({
      id: todo.id,
      title: String(todo.title || '').trim() || (t('common.untitled') || 'Untitled'),
      priority: todo.priority || 'Medium',
      owner: todo.ownerId || todo.owner || 'me',
    }));

    const knownCollaborators = typeof getAllKnownCollaboratorNames === 'function'
      ? getAllKnownCollaboratorNames()
      : (typeof collaboratorsMap !== 'undefined' ? Object.keys(collaboratorsMap) : []);
    const knownByKey = new Map(knownCollaborators.map(name => [String(name || '').trim().toLowerCase(), name]));
    const resolveCollaboratorName = (name) => {
      const clean = String(name || '').trim();
      if (!clean || isUserCollaborator(clean)) return '';
      const lower = clean.toLowerCase();
      if (knownByKey.has(lower)) return knownByKey.get(lower);
      if (typeof getCollaboratorDisplayName === 'function') return getCollaboratorDisplayName(clean);
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    };

    const noteCollaborators = new Set();
    (currentNote.topic_tags || []).forEach(tag => {
      const matched = resolveCollaboratorName(tag);
      if (matched) noteCollaborators.add(matched);
    });
    if (typeof plannerEvents !== 'undefined') {
      plannerEvents
        .filter(e => e.noteId === currentNote.id && ((e.type || '').toLowerCase() === 'call' || (e.type || '').toLowerCase() === 'sync'))
        .forEach(evt => {
          if (evt.collaborators && Array.isArray(evt.collaborators)) {
            evt.collaborators.forEach(collab => {
              const matched = resolveCollaboratorName(collab);
              if (matched) noteCollaborators.add(matched);
            });
          }
        });
    }

    payload.collaboratorGroups = Array.from(noteCollaborators).map(tag => ({
      name: tag,
      tasks: (todosManifest || [])
        .filter(item => item.priority !== 'Done' && item.owner && item.owner.trim().toLowerCase() === tag.toLowerCase())
        .map(task => ({ id: task.id, title: task.title || '', priority: task.priority || 'Medium' })),
    }));
    payload.knownCollaborators = knownCollaborators
      .filter(name => !isUserCollaborator(name))
      .sort()
      .map(name => {
        const color = colorForGroup(name);
        return { name, bg: color.bg, text: color.text };
      });
  }

  return payload;
}

async function renderInspectorPanel() {
  const inspectorBridge = typeof window !== 'undefined' ? window.__secretaryNoteInspectorBridge : null;
  const panel = document.getElementById('overlay-right-panel');
  if (!panel && !(inspectorBridge && typeof inspectorBridge.syncState === 'function')) return;

  const currentNoteId = currentNote ? currentNote.id : null;
  const aiEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();

  if (typeof unmountAiLane === 'function') {
    unmountAiLane();
  }

  if (inspectorBridge && typeof inspectorBridge.syncState === 'function') {
    const isCollapsed = !relatedNotesOpen;
    const payload = await _buildInspectorStatePayload(currentNoteId, aiEnabled, isCollapsed);
    inspectorBridge.syncState(payload);
    return;
  }

  const isCollapsed = panel.classList.contains('collapsed') || !relatedNotesOpen;

  panel.dataset.currentNoteId = currentNoteId || '';
  panel.dataset.activeTab = activeInspectorTab || '';
  panel.dataset.aiEnabled = String(aiEnabled);

  panel.innerHTML = '';
  if (!currentNote) {
    panel.style.display = 'none';
    const resizeHandle = document.getElementById('overlay-inspector-resize-handle');
    if (resizeHandle) resizeHandle.classList.add('hidden');
    return;
  }

  panel.classList.toggle('ai-enabled', aiEnabled);
  panel.style.display = '';
  const resizeHandle = _ensureInspectorResizeHandle(panel);

  const header = document.createElement('div');
  header.className = 'overlay-related-notes-header';

  const labelEl = document.createElement('span');
  labelEl.className = 'overlay-related-notes-label';
  labelEl.textContent = t('editor.inspector') || 'Inspector';

  const chevronEl = document.createElement('span');
  chevronEl.className = 'overlay-related-notes-chevron';
  chevronEl.textContent = '▾';

  header.appendChild(labelEl);
  header.appendChild(chevronEl);
  panel.appendChild(header);

  // Restore collapse state from persisted "open" flag.
  panel.classList.toggle('collapsed', !relatedNotesOpen);
  if (resizeHandle) resizeHandle.classList.toggle('hidden', panel.classList.contains('collapsed'));

  if (panel.classList.contains('collapsed')) {
    // Clear any previously injected inline width from drag-resize so collapsed CSS can apply.
    panel.style.width = '';
    panel.style.minWidth = '';
    panel.style.maxWidth = '';
    const expandTooltip = t('editor.expandInspectorTooltip') || 'Click or drag to expand inspector';
    panel.title = expandTooltip;
    header.title = expandTooltip;

    let downX = 0;
    let isMouseDown = false;
    let didDrag = false;

    panel.onmousedown = e => {
      if (e.button !== 0) return;
      downX = e.clientX;
      isMouseDown = true;
      didDrag = false;

      const onMouseMove = moveEvt => {
        if (!isMouseDown) return;
        const diff = downX - moveEvt.clientX;
        if (diff > 6) {
          didDrag = true;
          isMouseDown = false;
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mouseup', onMouseUp);

          relatedNotesOpen = true;
          try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
          renderInspectorPanel();

          const main = document.querySelector('.overlay-main-layout');
          if (main) {
            const mainRect = main.getBoundingClientRect();
            const { minW, maxW } = _getInspectorPaneBounds(mainRect.width);
            const next = mainRect.right - moveEvt.clientX;
            const width = Math.max(minW, Math.min(maxW, next));
            noteInspectorPaneWidth = Math.round(width);
            panel.style.width = `${noteInspectorPaneWidth}px`;
            panel.style.minWidth = `${Math.round(minW)}px`;
            panel.style.maxWidth = `${Math.round(maxW)}px`;

            const st = window._inspectorPaneResizeState;
            if (st) {
              st.dragging = true;
              st.mainRect = mainRect;
              if (st.handle) st.handle.classList.add('dragging');
              document.body.classList.add('note-inspector-resizing');
            }
          }
        }
      };

      const onMouseUp = () => {
        isMouseDown = false;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        if (!didDrag) {
          relatedNotesOpen = true;
          try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
          renderInspectorPanel();
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    };

    return;
  }

  panel.onmousedown = null;
  panel.title = '';
  header.title = t('editor.collapseInspectorTooltip') || 'Collapse inspector pane';

  header.onclick = e => {
    e.stopPropagation();
    panel.classList.toggle('collapsed');
    relatedNotesOpen = !panel.classList.contains('collapsed');
    try { localStorage.setItem('secretaryRelatedNotesOpen', relatedNotesOpen ? '1' : '0'); } catch(err) {}
    renderInspectorPanel();
  };

  // Reset collapsed inline constraints before re-applying persisted expanded width.
  panel.style.minWidth = '';
  panel.style.maxWidth = '';
  _applyInspectorPaneWidth();
  _initInspectorPaneResizeHandle();

  // Render Tabs
  const tabsRow = document.createElement('div');
  tabsRow.className = 'inspector-tabs';
  tabsRow.style.display = 'flex';
  tabsRow.style.borderBottom = '1px solid var(--card-border)';
  tabsRow.style.background = 'var(--card-bg)';

  const tabs = [
    { id: 'A', label: t('editor.inspectorTabA') || 'Notes Liées', tooltip: t('editor.inspectorTabATooltip') },
    { id: 'B', label: t('editor.inspectorTabB') || 'Décisions', tooltip: t('editor.inspectorTabBTooltip') },
    { id: 'C', label: t('editor.inspectorTabC') || 'Tâches', tooltip: t('editor.inspectorTabCTooltip') }
  ];

  tabs.forEach(tab => {
    const btn = document.createElement('button');
    btn.className = `inspector-tab-btn tab-${tab.id}${activeInspectorTab === tab.id ? ' active' : ''}`;
    btn.style.cssText = `
      flex: 1;
      border: none;
      background: none;
      padding: 8px 4px;
      font-size: 0.72rem;
      cursor: pointer;
      color: ${activeInspectorTab === tab.id ? 'var(--accent)' : 'var(--text-muted)'};
      font-weight: 600;
      text-align: center;
      border-bottom: 2px solid ${activeInspectorTab === tab.id ? 'var(--accent)' : 'transparent'};
      transition: all var(--transition);
    `;
    btn.innerHTML = tab.label;
    btn.title = tab.tooltip;
    btn.addEventListener('click', () => {
      window.switchInspectorTab(tab.id);
    });
    tabsRow.appendChild(btn);
  });
  panel.appendChild(tabsRow);

  const body = document.createElement('div');
  body.className = 'overlay-related-notes-body';
  panel.appendChild(body);

  if (activeInspectorTab === 'A') {
    // NOTES LIÉES
    const linkNoteWrap = document.createElement('div');
    linkNoteWrap.style.marginBottom = '1.2rem';
    linkNoteWrap.style.display = 'flex';
    linkNoteWrap.style.justifyContent = 'stretch';
    
    const linkNoteBtn = document.createElement('button');
    linkNoteBtn.className = 'btn link-note-btn';
    linkNoteBtn.style.padding = '0.4rem 0.8rem';
    linkNoteBtn.style.fontSize = '0.78rem';
    linkNoteBtn.style.width = '100%';
    linkNoteBtn.innerHTML = `🔗 Lier une note...`;
    linkNoteBtn.addEventListener('click', () => {
      openLinkNotePicker(linkNoteBtn);
    });
    linkNoteWrap.appendChild(linkNoteBtn);
    body.appendChild(linkNoteWrap);

    // 0b. Planner bloc associated notes management
    _renderInspectorBlocAssociatedNotesSection(body);

    // 1. Backlinks
    let backlinks = [];
    try {
      backlinks = await getBacklinksForNote(currentNote);
    } catch(e) {
      console.warn(e);
    }

    const backlinksLabel = document.createElement('div');
    backlinksLabel.className = 'overlay-backlinks-label';
    backlinksLabel.textContent = `Backlinks (${backlinks.length})`;
    body.appendChild(backlinksLabel);

    if (backlinks.length > 0) {
      const backlinksList = document.createElement('div');
      backlinksList.className = 'backlink-list';
      backlinksList.style.marginBottom = '1.2rem';
      backlinksList.style.display = 'flex';
      backlinksList.style.flexDirection = 'column';
      backlinksList.style.gap = '0.4rem';

      backlinks.forEach(note => {
        const chip = document.createElement('button');
        chip.className = 'backlink-chip';
        chip.title = t('editor.backlinkTooltip', { title: note.title || note.path });
        chip.innerHTML = `🔗 <strong>${escH(note.title)}</strong> <span style="font-size:0.7rem;color:var(--text-muted)">(${escH(note.date)})</span>`;
        chip.addEventListener('click', () => {
          openNestedNote(note.path);
        });
        backlinksList.appendChild(chip);
      });
      body.appendChild(backlinksList);
    } else {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0 0 1.2rem 0;';
      p.textContent = typeof t === 'function' ? (t('editor.noBacklinks') || 'No backlinks.') : 'No backlinks.';
      body.appendChild(p);
    }

    // 2. Mentions (outgoing links)
    const ta = document.getElementById('edit-textarea');
    const textVal = ta ? (ta.contentEditable === 'true' ? ta.textContent : ta.value) : (currentNote.mainHTML || '');
    const outgoingMatches = [];
    const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
    let match;
    while ((match = wikiLinkRegex.exec(textVal)) !== null) {
      outgoingMatches.push(match[1].trim());
    }
    const curManifest = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof window !== 'undefined' && Array.isArray(window.manifest)) ? window.manifest : []);
    if (ta && ta.querySelectorAll) {
      ta.querySelectorAll('.note-link, .wiki-link, a[data-note-path], a[data-note-id]').forEach(a => {
        const id = a.getAttribute('data-note-id');
        const path = a.getAttribute('data-note-path');
        const resolved = (id ? curManifest.find(n => n.id === id) : null) || (path ? curManifest.find(n => n.path === path) : null);
        const title = resolved?.title || a.textContent.replace(/^📝\s*/, '').trim();
        if (title) outgoingMatches.push(title);
      });
    }
    const uniqueOutgoing = Array.from(new Set(outgoingMatches));

    const mentionsLabel = document.createElement('div');
    mentionsLabel.className = 'overlay-backlinks-label';
    mentionsLabel.textContent = `Outgoing Mentions (${uniqueOutgoing.length})`;
    body.appendChild(mentionsLabel);

    if (uniqueOutgoing.length > 0) {
      const list = document.createElement('div');
      list.style.marginBottom = '1.2rem';
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '0.4rem';
      uniqueOutgoing.forEach(title => {
        const found = curManifest.find(n => (n.title || '').toLowerCase() === title.toLowerCase());
        const btn = document.createElement('button');
        btn.className = 'backlink-chip';
        if (found) {
          btn.innerHTML = `🔗 <strong>${escH(title)}</strong>`;
          btn.title = t('editor.outgoingMentionTooltip', { title });
          btn.addEventListener('click', () => {
            openNestedNote(found.path);
          });
        } else {
          btn.innerHTML = `⚠️ <strong style="color:var(--text-muted); text-decoration:dashed underline;">${escH(title)}</strong>`;
          btn.title = t('editor.createMentionTooltip', { title });
          btn.addEventListener('click', () => {
            if (typeof createNoteFromBacklink === 'function') {
              createNoteFromBacklink(title);
            }
          });
        }
        list.appendChild(btn);
      });
      body.appendChild(list);
    } else {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0 0 1.2rem 0;';
      p.textContent = typeof t === 'function' ? (t('editor.noOutgoingMentions') || 'No outgoing mentions.') : 'No outgoing mentions.';
      body.appendChild(p);
    }

    // 2b. Unlinked Mentions
    let unlinkedMentions = [];
    try {
      if (typeof getUnlinkedMentionsForNote === 'function') {
        unlinkedMentions = await getUnlinkedMentionsForNote(currentNote);
      }
    } catch (e) {
      console.warn('Could not compute unlinked mentions', e);
    }

    const unlinkedLabel = document.createElement('div');
    unlinkedLabel.className = 'overlay-backlinks-label';
    unlinkedLabel.textContent = `${t('editor.unlinkedMentions') || 'Unlinked Mentions'} (${unlinkedMentions.length})`;
    body.appendChild(unlinkedLabel);

    if (unlinkedMentions.length > 0) {
      const uList = document.createElement('div');
      uList.style.marginBottom = '1.2rem';
      uList.style.display = 'flex';
      uList.style.flexDirection = 'column';
      uList.style.gap = '0.4rem';

      unlinkedMentions.forEach(({ note: mNote, snippet }) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:6px; background:var(--card-bg-alt); padding:4px 8px; border-radius:6px; border:1px solid var(--card-border);';
        
        const info = document.createElement('div');
        info.style.cssText = 'display:flex; flex-direction:column; overflow:hidden; font-size:0.75rem;';
        info.innerHTML = `
          <strong style="color:var(--text); cursor:pointer;" title="${escA(t('editor.openNoteTitleTooltip', { title: mNote.title }))}">${escH(mNote.title)}</strong>
          <span style="color:var(--text-muted); font-size:0.7rem; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">${escH(snippet)}</span>
        `;
        info.querySelector('strong').addEventListener('click', () => openNestedNote(mNote.path));

        const linkifyBtn = document.createElement('button');
        linkifyBtn.className = 'btn btn-secondary btn-sm';
        linkifyBtn.style.cssText = 'padding:2px 6px; font-size:0.72rem; white-space:nowrap;';
        linkifyBtn.title = t('editor.linkifyTooltip') || 'Convert mention to a wikilink';
        linkifyBtn.innerHTML = `🔗 ${escH(t('editor.linkify') || 'Link')}`;
        linkifyBtn.addEventListener('click', async () => {
          try {
            let noteText = (htmlLRUCache.get(mNote.path)?.text) || (noteContentCache[mNote.path]?.text);
            if (!noteText && StorageAPI && StorageAPI.readNoteContent) {
              const raw = await StorageAPI.readNoteContent(mNote.path);
              noteText = typeof raw === 'string' ? raw : (raw?.text || '');
            }
            if (noteText && currentNote.title) {
              const escapeReg = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const parser = new DOMParser();
              const doc = parser.parseFromString(noteText, 'text/html');
              const mainEl = doc.querySelector('main') || doc.body;
              
              let modified = false;
              const textNodes = [];
              const walk = node => {
                if (node.nodeType === Node.TEXT_NODE) {
                  if (node.parentNode && !['SCRIPT', 'STYLE', 'A', 'CODE', 'PRE'].includes(node.parentNode.tagName)) {
                    textNodes.push(node);
                  }
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                  Array.from(node.childNodes).forEach(walk);
                }
              };
              walk(mainEl);

              const regex = new RegExp(`(^|[^[\\w])(${escapeReg(currentNote.title)})(?=[^\\]\\w]|$)`, 'i');
              for (const tNode of textNodes) {
                if (regex.test(tNode.nodeValue)) {
                  tNode.nodeValue = tNode.nodeValue.replace(regex, `$1[[${currentNote.title}]]`);
                  modified = true;
                  break;
                }
              }

              if (modified) {
                const nextText = doc.documentElement.outerHTML;
                await StorageAPI.writeNoteContent(mNote.path, nextText);
                if (noteContentCache[mNote.path]) noteContentCache[mNote.path].text = nextText;
                toast(t('editor.mentionLinkified') || 'Mention linked successfully!');
                if (typeof rebuildNoteGraphIndex === 'function') await rebuildNoteGraphIndex();
                if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
              }
            }
          } catch(err) {
            console.warn('Could not linkify mention', err);
          }
        });

        row.appendChild(info);
        row.appendChild(linkifyBtn);
        uList.appendChild(row);
      });
      body.appendChild(uList);
    }

    // 3. Connected meeting notes from the same recurring series
    let pastSeriesNotes = [];
    try {
      pastSeriesNotes = getPastSeriesNotesForNote(currentNote);
    } catch(e) {
      console.warn(e);
    }

    const seriesNotesLabel = document.createElement('div');
    seriesNotesLabel.className = 'overlay-backlinks-label';
    seriesNotesLabel.textContent = `Connected meeting notes (${pastSeriesNotes.length})`;
    body.appendChild(seriesNotesLabel);

    if (pastSeriesNotes.length > 0) {
      const seriesList = document.createElement('div');
      seriesList.className = 'backlink-list';
      seriesList.style.marginBottom = '1.2rem';
      seriesList.style.display = 'flex';
      seriesList.style.flexDirection = 'column';
      seriesList.style.gap = '0.4rem';

      pastSeriesNotes.forEach(note => {
        const chip = document.createElement('button');
        chip.className = 'backlink-chip';
        chip.title = typeof t === 'function' ? (t('editor.openSeriesNoteTooltip', { date: note.date }) || `Open meeting note from series for ${note.date}`) : `Open meeting note from series for ${note.date}`;
        chip.innerHTML = `📅 <strong>${escH(note.title)}</strong> <span style="font-size:0.7rem;color:var(--text-muted)">(${escH(note.date)})</span>`;
        chip.addEventListener('click', () => {
          openNestedNote(note.path);
        });
        seriesList.appendChild(chip);
      });
      body.appendChild(seriesList);
    } else {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0 0 1.2rem 0;';
      p.textContent = typeof t === 'function' ? (t('editor.noConnectedMeetingNotes') || 'No connected meeting notes.') : 'No connected meeting notes.';
      body.appendChild(p);
    }

    // 4. Notes similaires (mêmes tags)
    let similarNotes = [];
    try {
      similarNotes = getNotesSharingTags(currentNote);
    } catch(e) {
      console.warn(e);
    }

    const similarNotesLabel = document.createElement('div');
    similarNotesLabel.className = 'overlay-backlinks-label';
    similarNotesLabel.textContent = typeof t === 'function' ? (t('editor.similarNotesTitle', { count: similarNotes.length }) || `Notes similaires (${similarNotes.length})`) : `Notes similaires (${similarNotes.length})`;
    body.appendChild(similarNotesLabel);

    if (similarNotes.length > 0) {
      const similarList = document.createElement('div');
      similarList.className = 'backlink-list';
      similarList.style.marginBottom = '1.2rem';
      similarList.style.display = 'flex';
      similarList.style.flexDirection = 'column';
      similarList.style.gap = '0.4rem';

      similarNotes.forEach(note => {
        const chip = document.createElement('button');
        chip.className = 'backlink-chip';
        chip.title = typeof t === 'function' ? (t('editor.openNoteTitleTooltip', { title: note.title }) || `Open note ${note.title}`) : `Open note ${note.title}`;
        chip.innerHTML = `🏷️ <strong>${escH(note.title)}</strong> <span style="font-size:0.7rem;color:var(--text-muted)">(${escH(note.date)})</span>`;
        chip.addEventListener('click', () => {
          openNestedNote(note.path);
        });
        similarList.appendChild(chip);
      });
      body.appendChild(similarList);
    } else {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0;';
      p.textContent = typeof t === 'function' ? (t('editor.noSimilarNotes') || 'No similar notes.') : 'No similar notes.';
      body.appendChild(p);
    }

  } else if (activeInspectorTab === 'B') {
    // DÉCISIONS
    const activeMajor = (currentNote.major_topic_tags || [])[0];
    const decisionMetadataReady = (typeof isNoteDecisionMetadataReady === 'function')
      ? isNoteDecisionMetadataReady(currentNote)
      : false;
    const isDecisionMetadataLoading = !decisionMetadataReady && !!metadataHydrationProgress?.running;
    const noteDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')
      ? getMetadataDecisionEntriesForNote(currentNote)
      : [];
    const majorDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForMajor === 'function')
      ? getMetadataDecisionEntriesForMajor(activeMajor)
      : [];

    const decisionSource = (() => {
      if (!(decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')) {
        return isDecisionMetadataLoading ? [] : decisionsList;
      }
      const seen = new Set();
      const merged = [];
      for (const d of [...noteDecisionSource, ...majorDecisionSource]) {
        const key = `${d.status || 'active'}::${d.notePath || ''}::${d.text || ''}::${d.isLinked ? '1' : '0'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(d);
      }
      return merged;
    })();

    // Search and link decisions button
    const linkBtn = document.createElement('button');
    linkBtn.className = 'btn btn-primary';
    linkBtn.style.cssText = 'width:100%; font-size:0.8rem; margin-bottom:1rem; padding:6px 12px; font-weight:600; display:flex; align-items:center; justify-content:center; gap:0.25rem;';
    linkBtn.innerHTML = `<span>${t('editor.linkDecision') || '🔗 Lier Décision'}</span>`;
    linkBtn.title = t('editor.linkDecisionTooltip');
    linkBtn.addEventListener('click', () => {
      window.toggleDecisionPicker();
    });
    body.appendChild(linkBtn);

    // Decision picker dropdown
    if (showDecisionPicker) {
      const pickerWrap = document.createElement('div');
      pickerWrap.className = 'decision-picker-dropdown';
      pickerWrap.style.cssText = 'border:1px solid var(--card-border); border-radius:6px; background:var(--card-bg-alt); padding:0.5rem; margin-bottom:1rem; box-shadow:var(--shadow-lg);';

      const searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.placeholder = t('editor.searchDecisionPlaceholder') || 'Search decisions...';
      searchInput.value = decisionPickerQuery;
      searchInput.style.cssText = 'width:100%; box-sizing:border-box; margin-bottom:0.5rem; padding:4px 8px; border:1px solid var(--card-border); border-radius:4px; font-family:inherit; font-size:0.85rem; background:var(--card-bg); color:var(--text);';
      searchInput.addEventListener('input', (e) => {
        window.updateDecisionPickerQuery(e.target.value);
      });
      pickerWrap.appendChild(searchInput);

      const explainer = document.createElement('div');
      explainer.style.cssText = 'font-size:0.7rem; color:var(--text-muted); line-height:1.3; margin-bottom:0.6rem; border-bottom: 1px dashed var(--card-border); padding-bottom:0.4rem;';
      explainer.textContent = t('editor.decisionHelpText') || 'Sélectionnez une décision. Remplacer marquera l\'ancienne décision comme inactive et liera la nouvelle. Référencer liera la décision sans modifier son statut.';
      pickerWrap.appendChild(explainer);

      const listContainer = document.createElement('div');
      listContainer.style.cssText = 'max-height: 200px; overflow-y: auto; display:flex; flex-direction:column; gap:0.4rem;';

      const query = decisionPickerQuery.toLowerCase().trim();
      let optionsList = decisionSource;
      if (decisionMetadataReady && typeof searchMetadataDecisionEntries === 'function') {
        optionsList = query
          ? searchMetadataDecisionEntries(query, { major: activeMajor })
          : (activeMajor ? getMetadataDecisionEntriesForMajor(activeMajor) : getAllMetadataDecisionEntries());
      } else if (query) {
        optionsList = decisionSource.filter(d => d.text.toLowerCase().includes(query) || d.noteTitle.toLowerCase().includes(query));
      }

      if (optionsList.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:0.8rem; color:var(--text-muted); text-align:center; padding:0.5rem;';
        empty.textContent = t('editor.noDecisionsFilter') || 'No decisions match filter.';
        listContainer.appendChild(empty);
      } else {
        optionsList.forEach(d => {
          const item = document.createElement('div');
          item.style.cssText = 'border-bottom:1px solid var(--card-border); padding:0.4rem 0; font-size:0.8rem;';
          
          const title = document.createElement('div');
          title.style.cssText = 'font-weight:500; color:var(--text); margin-bottom:0.25rem;';
          title.innerHTML = `${escH(d.text)} <span style="font-size:0.7rem; color:var(--text-muted)">(${escH(d.noteTitle)})</span>`;
          item.appendChild(title);

          const btnRow = document.createElement('div');
          btnRow.style.cssText = 'display:flex; gap:0.5rem;';

          const replaceBtn = document.createElement('button');
          replaceBtn.className = 'btn';
          replaceBtn.style.cssText = 'font-size:0.7rem; padding:2px 6px; background:#fee2e2; color:#b91c1c; border-color:#fca5a5;';
          replaceBtn.textContent = t('editor.replaceDecision') || 'Remplacer (Supersede)';
          replaceBtn.title = t('editor.replaceTooltip') || 'Marquer l\'ancienne décision comme remplacée et lier la nouvelle ici';
          replaceBtn.addEventListener('click', () => {
            window.linkDecisionAction(d.notePath, d.text, 'replace');
          });

          const refBtn = document.createElement('button');
          refBtn.className = 'btn';
          refBtn.style.cssText = 'font-size:0.7rem; padding:2px 6px; background:#eff6ff; color:#1d4ed8; border-color:#93c5fd;';
          refBtn.textContent = t('editor.referenceDecision') || 'Référencer';
          refBtn.title = t('editor.referenceTooltip') || 'Lier cette décision comme référence dans le texte sans modifier son statut';
          refBtn.addEventListener('click', () => {
            window.linkDecisionAction(d.notePath, d.text, 'reference');
          });

          btnRow.appendChild(replaceBtn);
          btnRow.appendChild(refBtn);
          item.appendChild(btnRow);
          listContainer.appendChild(item);
        });
      }
      pickerWrap.appendChild(listContainer);
      body.appendChild(pickerWrap);
    }


    // List existing decisions on this project (Major Topic) and current note/meeting
    const activeDecs = decisionSource.filter(d => {
      if (d.status !== 'active') return false;
      const isFromCurrentNote = (currentNote.id && d.noteId === currentNote.id) || (currentNote.path && d.notePath === currentNote.path);
      const hasSameMajor = (currentNote.major_topic_tags || []).some(major => 
        (d.major_topic_tags || []).map(x=>x.toLowerCase()).includes(major.toLowerCase())
      );
      return isFromCurrentNote || hasSameMajor;
    });

    const supersededDecs = decisionSource.filter(d => {
      if (d.status !== 'superseded') return false;
      const isFromCurrentNote = (currentNote.id && d.noteId === currentNote.id) || (currentNote.path && d.notePath === currentNote.path);
      const hasSameMajor = (currentNote.major_topic_tags || []).some(major => 
        (d.major_topic_tags || []).map(x=>x.toLowerCase()).includes(major.toLowerCase())
      );
      return isFromCurrentNote || hasSameMajor;
    });

    if (isDecisionMetadataLoading) {
      const loading = document.createElement('div');
      loading.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0 0 0.8rem 0; font-style:italic;';
      loading.innerHTML = `${escH(t('editor.loadingDecisions'))}<span class="opb-loading-dots" aria-hidden="true"></span>`;
      body.appendChild(loading);
    }

    const activeLabel = document.createElement('div');
    activeLabel.className = 'overlay-backlinks-label';
    activeLabel.textContent = `${t('editor.activeDecisions') || 'Décisions actives'} (${activeDecs.length})`;
    body.appendChild(activeLabel);

    if (activeDecs.length > 0) {
      const list = document.createElement('div');
      list.style.cssText = 'display:flex; flex-direction:column; gap:0.5rem; margin-bottom:1.5rem;';
      activeDecs.forEach(d => {
        const item = document.createElement('div');
        item.className = 'collab-item-card';
        item.style.cssText = 'padding: 0.6rem; gap: 0.25rem; font-size:0.85rem; display:flex; flex-direction:column;';
        
        const badgeRow = document.createElement('div');
        badgeRow.style.cssText = 'display:flex; align-items:center; gap:0.4rem;';
        badgeRow.innerHTML = `<span class="pill-decision pill-decision-active" style="margin:0; font-size: 0.72rem; padding: 1px 5px;">!decision:active</span> <strong style="color:var(--text);">${escH(d.text)}</strong>`;
        item.appendChild(badgeRow);

        const metaRow = document.createElement('div');
        metaRow.style.cssText = 'font-size:0.72rem; color:var(--text-muted);';
        metaRow.innerHTML = `Note: <a style="cursor:pointer; text-decoration:underline;" onclick="openNestedNote('${escA(d.notePath)}')" title="${escA(t('editor.openNoteTooltip'))}">${escH(d.noteTitle)}</a> (${escH(d.date)})`;
        item.appendChild(metaRow);

        list.appendChild(item);
      });
      body.appendChild(list);
    } else if (!isDecisionMetadataLoading) {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0 0 1.5rem 0;';
      p.textContent = t('editor.noDecisions') || 'Aucune décision active.';
      body.appendChild(p);
    }

    const supersededLabel = document.createElement('div');
    supersededLabel.className = 'overlay-backlinks-label';
    supersededLabel.textContent = `${t('editor.supersededDecisions') || 'Décisions remplacées'} (${supersededDecs.length})`;
    body.appendChild(supersededLabel);

    if (supersededDecs.length > 0) {
      const list = document.createElement('div');
      list.style.cssText = 'display:flex; flex-direction:column; gap:0.5rem;';
      supersededDecs.forEach(d => {
        const item = document.createElement('div');
        item.className = 'collab-item-card';
        item.style.cssText = 'padding: 0.6rem; gap: 0.25rem; font-size:0.85rem; display:flex; flex-direction:column; opacity:0.7;';
        
        const badgeRow = document.createElement('div');
        badgeRow.style.cssText = 'display:flex; align-items:center; gap:0.4rem;';
        badgeRow.innerHTML = `<span class="pill-decision pill-decision-superseded" style="margin:0; font-size: 0.72rem; padding: 1px 5px; text-decoration:line-through;">!decision:superseded</span> <span style="color:var(--text-muted); text-decoration:line-through;">${escH(d.text)}</span>`;
        item.appendChild(badgeRow);

        const metaRow = document.createElement('div');
        metaRow.style.cssText = 'font-size:0.72rem; color:var(--text-muted);';
        metaRow.innerHTML = `Note: <a style="cursor:pointer; text-decoration:underline;" onclick="openNestedNote('${escA(d.notePath)}')" title="${escA(t('editor.openNoteTooltip'))}">${escH(d.noteTitle)}</a> (${escH(d.date)})`;
        item.appendChild(metaRow);

        list.appendChild(item);
      });
      body.appendChild(list);
    } else if (!isDecisionMetadataLoading) {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin:0;';
      p.textContent = t('editor.noSupersededDecisions') || 'Aucune décision remplacée.';
      body.appendChild(p);
    }

  } else if (activeInspectorTab === 'C') {
    // TÂCHES ET PERSONNES (Workload)
    const linkTodoWrap = document.createElement('div');
    linkTodoWrap.style.marginBottom = '1.2rem';
    linkTodoWrap.style.display = 'flex';
    linkTodoWrap.style.justifyContent = 'stretch';

    const linkTodoBtn = document.createElement('button');
    linkTodoBtn.id = 'link-todo-inspector-btn';
    linkTodoBtn.className = 'btn link-note-btn link-todo-inspector-btn';
    linkTodoBtn.style.padding = '0.4rem 0.8rem';
    linkTodoBtn.style.fontSize = '0.78rem';
    linkTodoBtn.style.width = '100%';
    linkTodoBtn.style.display = 'flex';
    linkTodoBtn.style.alignItems = 'center';
    linkTodoBtn.style.justifyContent = 'center';
    linkTodoBtn.style.gap = '0.4rem';
    linkTodoBtn.title = t('editor.linkTodoInspectorTooltip') || 'Link an existing task to this note';
    linkTodoBtn.innerHTML = `🔗 <span>${escH(t('editor.linkTodoInspector') || 'Aufgabe verknüpfen...')}</span>`;
    linkTodoBtn.addEventListener('click', (e) => {
      showLinkTodoPicker(e);
    });
    linkTodoWrap.appendChild(linkTodoBtn);
    body.appendChild(linkTodoWrap);

    const linkedTodos = (todosManifest || [])
      .filter(todo => todo && todo.priority !== 'Done' && todo.noteId === currentNote?.id)
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));

    const createDelegatePicker = (pickerId, currentOwner, onSelect) => {
      const picker = document.createElement('div');
      picker.id = pickerId;
      picker.className = 'todo-owner-picker inspector-delegate-picker';
      picker.style.width = '100%';
      let isHydrating = true;

      requestAnimationFrame(() => {
        if (typeof populateCollaboratorPicker === 'function') {
          populateCollaboratorPicker(pickerId, currentOwner || 'me', {
            allowEmpty: false,
            includeMe: true,
            createOnType: true,
            onChange: (nextOwnerId) => {
              if (isHydrating) return;
              onSelect(nextOwnerId || '');
            },
          });
        }
        isHydrating = false;
      });

      return picker;
    };

    const quickDelegationTitle = document.createElement('div');
    quickDelegationTitle.className = 'overlay-backlinks-label';
    quickDelegationTitle.textContent = t('editor.quickDelegation') || 'Quick Delegation';
    body.appendChild(quickDelegationTitle);

    const aiSuggestions = Array.isArray(window._lastLLMSuggestions) ? window._lastLLMSuggestions : [];
    const aiStates = Array.isArray(window._lastLLMProposalStates) ? window._lastLLMProposalStates : [];
    const aiTodoSuggestions = aiSuggestions
      .map((item, idx) => ({ item, idx, state: aiStates[idx] || 'pending' }))
      .filter(entry => entry.item?.action === 'create_todo' && entry.state !== 'rejected');

    const aiSectionLabel = document.createElement('div');
    aiSectionLabel.className = 'inspector-delegate-subtitle';
    aiSectionLabel.textContent = `AI proposals (${aiTodoSuggestions.length})`;
    body.appendChild(aiSectionLabel);

    if (aiTodoSuggestions.length === 0) {
      const emptyAi = document.createElement('div');
      emptyAi.className = 'inspector-delegate-empty';
      emptyAi.textContent = t('editor.noAiTodoProposals') || 'No AI todo proposal.';
      body.appendChild(emptyAi);
    } else {
      aiTodoSuggestions.forEach(({ item, idx, state }) => {
        const row = document.createElement('div');
        row.className = 'inspector-delegate-row';

        const left = document.createElement('div');
        left.className = 'inspector-delegate-main';
        const title = document.createElement('div');
        title.className = 'inspector-delegate-title';
        title.textContent = String(item?.properties?.title || t('common.untitled') || 'Untitled').trim();
        const meta = document.createElement('div');
        meta.className = 'inspector-delegate-meta';
        meta.textContent = `${item?.properties?.priority || 'Medium'} • ${state}`;
        left.appendChild(title);
        left.appendChild(meta);

        const pickerId = `inspector-ai-assignee-${idx}`;
        const picker = createDelegatePicker(pickerId, item?.properties?.assignee || '', (nextAssigneeId) => {
          if (typeof window.setAiSuggestionAssignee === 'function') {
            const assigneeLabel = (typeof getColleagueLabelById === 'function')
              ? getColleagueLabelById(nextAssigneeId || '', nextAssigneeId || '')
              : (nextAssigneeId || '');
            window.setAiSuggestionAssignee(idx, assigneeLabel || '');
            toast(t('editor.delegationUpdatedOnProposal'));
          }
        });

        row.appendChild(left);
        row.appendChild(picker);
        body.appendChild(row);
      });
    }

    const linkedSectionLabel = document.createElement('div');
    linkedSectionLabel.className = 'inspector-delegate-subtitle';
    linkedSectionLabel.textContent = `Linked todos (${linkedTodos.length})`;
    body.appendChild(linkedSectionLabel);

    if (linkedTodos.length === 0) {
      const emptyLinked = document.createElement('div');
      emptyLinked.className = 'inspector-delegate-empty';
      emptyLinked.textContent = t('editor.noLinkedTodos') || 'No active todo linked to this note.';
      body.appendChild(emptyLinked);
    } else {
      linkedTodos.forEach(todo => {
        const row = document.createElement('div');
        row.className = 'inspector-delegate-row';
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '0.5rem';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.style.cursor = 'pointer';
        chk.style.width = '16px';
        chk.style.height = '16px';
        chk.style.flexShrink = '0';
        chk.addEventListener('change', async () => {
          if (chk.checked) {
            changeTodoPriority(todo.id, 'Done');
            await saveTodosManifest();
            
            // Update editor visual span
            const ta = document.getElementById('edit-textarea');
            if (ta) {
              const isRich = ta.contentEditable === 'true';
              if (isRich) {
                const marker = ta.querySelector(`[data-todo-id="${todo.id}"]`);
                if (marker) {
                  marker.setAttribute('data-todo-priority', 'Done');
                  marker.removeAttribute('data-todo-status');
                  marker.classList.add('note-todo-done');
                  marker.classList.remove('note-todo-wip');
                }
              } else {
                ta.value = patchNoteSpanInText(ta.value, todo.id, {
                  setAttr: {
                    'data-todo-priority': 'Done',
                    'data-todo-original-priority': todo.originalPriority || todo.priority || '',
                    'data-todo-status': todo.status || ''
                  },
                  addClass: ['note-todo-done']
                });
              }
              ta.dispatchEvent(new Event('input', { bubbles: true }));
            }
            
            syncPreview();
            if (typeof renderBoard === 'function') renderBoard();
            await renderInspectorPanel();
            toast(t('common.todoMarkedDone'));
          }
        });
        row.appendChild(chk);

        const left = document.createElement('div');
        left.className = 'inspector-delegate-main';
        left.style.flexGrow = '1';
        const title = document.createElement('div');
        title.className = 'inspector-delegate-title';
        title.textContent = String(todo.title || '').trim() || (t('common.untitled') || 'Untitled');
        const meta = document.createElement('div');
        meta.className = 'inspector-delegate-meta';
        meta.textContent = `${todo.priority || 'Medium'} • #${todo.id}`;
        left.appendChild(title);
        left.appendChild(meta);

        const pickerId = `inspector-todo-assignee-${todo.id}`;
        const picker = createDelegatePicker(pickerId, todo.ownerId || todo.owner || 'me', async (nextOwnerId) => {
          const targetOwnerId = String(nextOwnerId || '').trim() || 'me';
          if ((todo.ownerId || todo.owner || 'me') === targetOwnerId) return;
          todo.ownerId = targetOwnerId;
          todo.owner = (typeof getColleagueLabelById === 'function')
            ? getColleagueLabelById(targetOwnerId, targetOwnerId)
            : targetOwnerId;
          todo.modified = new Date().toISOString().slice(0, 10);
          if (typeof saveTodosManifest === 'function') await saveTodosManifest();
          if (typeof renderBoard === 'function') renderBoard();
          toast(t('editor.todoDelegationSaved'));
        });

        row.appendChild(left);
        row.appendChild(picker);
        body.appendChild(row);
      });
    }

    const knownCollaborators = typeof getAllKnownCollaboratorNames === 'function'
      ? getAllKnownCollaboratorNames()
      : (typeof collaboratorsMap !== 'undefined' ? Object.keys(collaboratorsMap) : []);
    const knownByKey = new Map(
      knownCollaborators.map(name => [String(name || '').trim().toLowerCase(), name])
    );
    const resolveCollaboratorName = (name) => {
      const clean = String(name || '').trim();
      if (!clean || isUserCollaborator(clean)) return '';
      const lower = clean.toLowerCase();
      if (knownByKey.has(lower)) return knownByKey.get(lower);
      if (typeof getCollaboratorDisplayName === 'function') return getCollaboratorDisplayName(clean);
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    };

    const noteCollaborators = new Set();
    const topics = currentNote.topic_tags || [];
    topics.forEach(tag => {
      const matched = resolveCollaboratorName(tag);
      if (matched) noteCollaborators.add(matched);
    });

    if (typeof plannerEvents !== 'undefined') {
      const attachedCallEvents = plannerEvents.filter(e =>
        e.noteId === currentNote.id && ((e.type || '').toLowerCase() === 'call' || (e.type || '').toLowerCase() === 'sync')
      );
      attachedCallEvents.forEach(evt => {
        if (evt.collaborators && Array.isArray(evt.collaborators)) {
          evt.collaborators.forEach(collab => {
            const matched = resolveCollaboratorName(collab);
            if (matched) noteCollaborators.add(matched);
          });
        }
      });
    }

    let foundCollaborators = noteCollaborators.size > 0;

    noteCollaborators.forEach(tag => {
      const colTitle = document.createElement('h4');
      colTitle.style.cssText = 'margin: 0.8rem 0 0.4rem 0; font-size:0.92rem; color:var(--accent); text-transform:capitalize;';
      colTitle.textContent = tag;
      body.appendChild(colTitle);

      const activeTasks = todosManifest.filter(t => 
        t.priority !== 'Done' && 
        t.owner && 
        t.owner.trim().toLowerCase() === tag.toLowerCase()
      );

      if (activeTasks.length === 0) {
        const p = document.createElement('p');
        p.style.cssText = 'color:var(--text-muted); font-size:0.8rem; margin: 0 0 1rem 0;';
        p.textContent = t('editor.noTasks') || 'Aucune tâche active.';
        body.appendChild(p);
      } else {
        const list = document.createElement('ul');
        list.style.cssText = 'list-style:none; padding:0; margin:0 0 1rem 0; display:flex; flex-direction:column; gap:0.4rem;';

        activeTasks.forEach(task => {
          const priorityBadgeClass = `sl-badge sl-badge-${task.priority.toLowerCase()}`;
          const item = document.createElement('li');
          item.className = 'collab-item-card';
          item.style.cssText = 'padding:0.5rem 0.75rem; cursor:pointer; display:flex; justify-content:space-between; align-items:center;';
          item.title = t('todo.editTodoTooltip');
          item.addEventListener('click', () => {
            openTodoOverlay(task.id);
          });

          const titleSpan = document.createElement('span');
          titleSpan.style.cssText = 'font-size:0.85rem; font-weight:500;';
          titleSpan.textContent = task.title;

          const badgeSpan = document.createElement('span');
          badgeSpan.className = priorityBadgeClass;
          badgeSpan.style.cssText = 'font-size:0.7rem; padding:1px 5px; border-radius:3px;';
          badgeSpan.textContent = task.priority;

          item.appendChild(titleSpan);
          item.appendChild(badgeSpan);
          list.appendChild(item);
        });
        body.appendChild(list);
      }
    });

    if (!foundCollaborators) {
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--text-muted); font-size:0.85rem; padding: 0.5rem; text-align:center; margin-bottom: 0.5rem;';
      p.textContent = t('editor.notOneToOne') || 'Non identifié comme un 1-à-1.';
      body.appendChild(p);

      const known = knownCollaborators.filter(name => !isUserCollaborator(name)).sort();

      if (known.length > 0) {
        const convertDiv = document.createElement('div');
        convertDiv.style.cssText = 'margin-top: 1rem; border-top: 1px solid var(--card-border); padding-top: 0.8rem;';
        
        const label = document.createElement('span');
        label.style.cssText = 'font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); display: block; margin-bottom: 0.5rem;';
        label.textContent = t('editor.defineAsSyncWith') || 'Définir comme Sync Call avec :';
        convertDiv.appendChild(label);

        const btnGrid = document.createElement('div');
        btnGrid.style.cssText = 'display:flex; flex-wrap:wrap; gap:0.4rem;';

        known.forEach(name => {
          const btn = document.createElement('button');
          btn.className = 'btn';
          btn.style.cssText = 'font-size: 0.72rem; padding: 4px 8px; display: flex; align-items: center; gap: 4px; cursor: pointer;';
          const color = colorForGroup(name);
          btn.innerHTML = `<span style="background:${color.bg}; color:${color.text}; width:16px; height:16px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:0.55rem;">${name.slice(0, 2).toUpperCase()}</span> ${name}`;
          btn.title = t('editor.defineAsSyncWithTooltip', { name });
          btn.addEventListener('click', () => {
            window.convertToSyncCall(name);
          });
          btnGrid.appendChild(btn);
        });

        convertDiv.appendChild(btnGrid);
        body.appendChild(convertDiv);
      }
    }

  }

  // Lazy load card previews for the newly created cards
  if (typeof initCardPreviews === 'function') {
    initCardPreviews();
  }
}

function _dismissDecisionPicker(e) {
  const pickerEl = document.querySelector('.decision-picker-dropdown');
  if (!pickerEl) {
    document.removeEventListener('click', _dismissDecisionPicker);
    return;
  }
  const linkBtn = e.target.closest('button');
  const isLinkBtn = linkBtn && (linkBtn.title === t('editor.linkDecisionTooltip') || linkBtn.textContent.includes('Lier Décision'));
  if (!pickerEl.contains(e.target) && !isLinkBtn) {
    showDecisionPicker = false;
    decisionPickerQuery = '';
    document.removeEventListener('click', _dismissDecisionPicker);
    renderInspectorPanel();
  }
}

window.switchInspectorTab = function(tab) {
  activeInspectorTab = tab;
  showDecisionPicker = false;
  decisionPickerQuery = '';
  document.removeEventListener('click', _dismissDecisionPicker);
  closeLinkNotePicker();
  renderInspectorPanel();
};

window.toggleDecisionPicker = function() {
  showDecisionPicker = !showDecisionPicker;
  if (showDecisionPicker) {
    setTimeout(() => document.addEventListener('click', _dismissDecisionPicker), 0);
  } else {
    document.removeEventListener('click', _dismissDecisionPicker);
  }
  renderInspectorPanel();
};

window.updateDecisionPickerQuery = function(q) {
  decisionPickerQuery = q;
  renderInspectorPanel();
};
window.linkDecisionAction = async function(notePath, decisionText, actionType) {
  const ta = document.getElementById('edit-textarea');
  if (!ta) return;
  
  if (actionType === 'replace') {
    await updateDecisionStatusInFile(notePath, decisionText, 'superseded');
    const template = t('editor.supersedesText') || '(remplace: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  } else if (actionType === 'reference') {
    const template = t('editor.referencesText') || '(référence: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  }
  
  showDecisionPicker = false;
  decisionPickerQuery = '';
  
  syncPreview();
  scheduleAutoSave();
  await renderInspectorPanel();
};

window.convertToSyncCall = async function(collaboratorName) {
  if (!currentNote) return;

  // 1. Pre-populate group tags in editor UI with 'Sync'
  const currentGroups = readTagEditor('editor-group') || [];
  if (!currentGroups.includes('Sync')) {
    currentGroups.push('Sync');
  }
  populateTagEditor('editor-group', currentGroups, 'group');

  // 2. Pre-populate topic tags in editor UI with collaboratorName
  const currentTopics = readTagEditor('editor-topic') || [];
  const cleanName = collaboratorName.trim().charAt(0).toUpperCase() + collaboratorName.trim().slice(1);
  if (!currentTopics.includes(cleanName)) {
    currentTopics.push(cleanName);
  }
  populateTagEditor('editor-topic', currentTopics, 'topic');

  // 3. Save the note
  await saveCurrentNote();

  // Link newly created/converted sync note to the collaborator's next scheduled sync planner event
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    const key = cleanName.trim().toLowerCase();
    const unsyncedSyncEv = plannerEvents.find(ev => {
      if ((ev.type || '').toLowerCase() !== 'sync') return false;
      if (ev.noteId) return false;
      const names = typeof extractPlannerCollaborators === 'function' ? extractPlannerCollaborators(ev) : [ev.title];
      return names.some(n => n.trim().toLowerCase() === key);
    });

    if (unsyncedSyncEv) {
      unsyncedSyncEv.noteId = currentNote.id;
      if (typeof normalizePlannerLinkedNoteIds === 'function') {
        unsyncedSyncEv.linkedNoteIds = normalizePlannerLinkedNoteIds([currentNote.id, ...(unsyncedSyncEv.linkedNoteIds || [])], currentNote.id);
      }
      if (typeof savePlanner === 'function') {
        await savePlanner();
      }
      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }
    }
  }

  // 4. Update view metadata elements just in case we are in view mode
  const isViewMode = document.querySelector('.overlay-panel')?.classList.contains('overlay-view-mode');
  if (isViewMode) {
    setOverlayViewMode(true);
  }

  // 5. Re-render the inspector panel
  await renderInspectorPanel();
};


async function updateDecisionStatusInFile(notePath, decisionText, newStatus) {
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    // Update the decision status attribute directly in the DOM
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text === decisionText) {
        el.setAttribute('data-decision-status', newStatus);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${newStatus}`;
          badge.textContent = `!decision:${newStatus}`;
        }
        modified = true;
      }
    });
    if (modified) {
      const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
      const changes = {
        title: parsed.title,
        date: parsed.date || '',
        group_tags: parsed.group_tags || [],
        major_topic_tags: parsed.major_topic_tags || [],
        topic_tags: parsed.topic_tags || [],
        extra_tags: parsed.extra_tags || [],
        mainHTML: newMainHTML
      };
      const updatedHTML = applyNoteEdits(originalHTML, changes);
      await StorageAPI.writeNoteContent(notePath, updatedHTML);
      
      const meta = manifest.find(m => m.path === notePath);
      if (meta) {
        meta.modified = new Date().toISOString();
      }
      
      if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache[notePath]) {
        const entry = parseNoteContentForCollab(updatedHTML, notePath);
        collaborativeDataCache[notePath] = entry;
        rebuildCollaborativeAggregates();
      }
      if (typeof broadcastSync === 'function') {
        broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
        broadcastSync({ type: 'DECISIONS_UPDATED' });
      }
    }
  } catch (e) {
    console.error('Failed to update decision status in file:', notePath, e);
  }
}

// Persist edits to a note-backed decision (matched by its original text) into the note file:
// status, authority, impact, per-decision major topics (data-decision-major), rationale, and optionally a new text.
window.updateDecisionInFile = async function(notePath, matchText, fields = {}) {
  const target = String(matchText || '').trim();
  if (!notePath || !target) return false;
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text !== target) return;

      if (typeof fields.status === 'string') {
        el.setAttribute('data-decision-status', fields.status);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${fields.status}`;
          badge.textContent = `!decision:${fields.status}`;
        }
      }
      if (typeof fields.authority === 'string') {
        if (fields.authority) el.setAttribute('data-decision-authority', fields.authority);
        else el.removeAttribute('data-decision-authority');
      }
      if (typeof fields.impact === 'string') {
        if (fields.impact) el.setAttribute('data-decision-impact', fields.impact);
        else el.removeAttribute('data-decision-impact');
      }
      if (Array.isArray(fields.major)) {
        if (fields.major.length) el.setAttribute('data-decision-major', encodeTagListToStorage(fields.major));
        else el.removeAttribute('data-decision-major');
      }
      if (typeof fields.rationale === 'string') {
        if (fields.rationale) el.setAttribute('data-decision-context', fields.rationale);
        else el.removeAttribute('data-decision-context');
      }
      if (typeof fields.newText === 'string' && fields.newText.trim() && fields.newText.trim() !== target) {
        const nt = fields.newText.trim();
        el.setAttribute('data-decision-text', nt);
        if (textEl) textEl.textContent = nt;
      }
      modified = true;
    });
    if (!modified) return false;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    if (typeof broadcastSync === 'function') {
      broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
      broadcastSync({ type: 'DECISIONS_UPDATED' });
    }
    return true;
  } catch (e) {
    console.error('Failed to update decision in file:', notePath, e);
    return false;
  }
};

// Nested Note Overlay Slide-over (related notes)
let currentNestedNotePath = null;

async function openNestedNote(path) {
  const editorBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorBridge : null;
  const hasBridge = !!(editorBridge && typeof editorBridge.syncNestedNote === 'function');
  const overlay = document.getElementById('nested-note-overlay');
  const titleEl = document.getElementById('nested-note-title');
  const bodyEl  = document.getElementById('nested-note-body');
  if (!hasBridge && (!overlay || !titleEl || !bodyEl)) return;

  currentNestedNotePath = path;
  const loadingTitle = t('common.loading') || 'Loading…';

  if (hasBridge) {
    editorBridge.syncNestedNote({
      visible: true,
      loading: true,
      path,
      title: loadingTitle,
      date: '',
      tags: [],
      bodyHtml: '',
    });
  } else {
    titleEl.textContent = loadingTitle;
    bodyEl.innerHTML = '';
    overlay.style.display = 'flex';
    overlay.classList.add('active');
  }

  try {
    const html = await StorageAPI.readNoteContent(path);
    if (currentNestedNotePath !== path) return;
    const parsed = parseNoteHTML(html);

    // Resolve any pasted images/tokens
    let finalHTML = parsed.mainHTML || '';
    if (parsed.images) {
      Object.keys(parsed.images).forEach(tok => {
        finalHTML = finalHTML.replaceAll(tok, parsed.images[tok]);
      });
    }
    finalHTML = await resolveNoteImages(finalHTML);
    if (currentNestedNotePath !== path) return;

    const noteTitle = parsed.title || path.split('/').pop();
    const rawTags = [...(parsed.group_tags || []), ...(parsed.major_topic_tags || []), ...(parsed.topic_tags || [])];
    const tags = rawTags.map(tagLabel => {
      const tc = colorForGroup(tagLabel);
      return { label: tagLabel, bg: tc.bg, text: tc.text };
    });

    if (hasBridge) {
      editorBridge.syncNestedNote({
        visible: true,
        loading: false,
        path,
        title: noteTitle,
        date: parsed.date || '',
        tags,
        bodyHtml: finalHTML,
      });
    } else {
      titleEl.textContent = noteTitle;
      bodyEl.innerHTML = `
        <div class="nested-note-meta-row" style="margin-bottom: 1rem; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
          ${parsed.date ? `<span class="nested-meta-item" style="font-size: 0.8rem; color: var(--text-muted);">📅 ${escH(parsed.date)}</span>` : ''}
          ${tags.map(tc => `<span class="tag" style="background:${tc.bg};color:${tc.text};font-size: 0.75rem;padding: 2px 6px;border-radius: 4px;">${escH(tc.label)}</span>`).join(' ')}
        </div>
        <div class="md-preview edit-preview-content">
          ${finalHTML}
        </div>
      `;

      if (typeof renderLatexInElement === 'function') renderLatexInElement(bodyEl);
      bodyEl.scrollTop = 0;
    }
  } catch (e) {
    if (currentNestedNotePath !== path) return;
    const errTitle = t('common.couldNotLoadNote') || 'Error';
    if (hasBridge) {
      editorBridge.syncNestedNote({
        visible: true,
        loading: false,
        path,
        title: errTitle,
        date: '',
        tags: [],
        bodyHtml: '',
        error: e?.message || String(e),
      });
    } else {
      titleEl.textContent = errTitle;
      bodyEl.innerHTML = `<div style="color:red;padding:1rem;">${escH(e.message)}</div>`;
    }
  }
}

function closeNestedNoteOverlay() {
  const editorBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorBridge : null;
  if (editorBridge && typeof editorBridge.syncNestedNote === 'function') {
    editorBridge.syncNestedNote({
      visible: false,
      loading: false,
      path: null,
      title: '',
      tags: [],
      bodyHtml: '',
    });
  } else {
    const overlay = document.getElementById('nested-note-overlay');
    if (overlay) {
      overlay.style.display = 'none';
      overlay.classList.remove('active');
    }
  }
  currentNestedNotePath = null;
}
if (typeof window !== 'undefined') {
  window.openNestedNote = openNestedNote;
}

function popoutNestedNoteToWindow() {
  if (!currentNestedNotePath) return;
  if (editMode && typeof saveCurrentNote === 'function') {
    saveCurrentNote(true);
  }
  const path = currentNestedNotePath;
  const note = (manifest || []).find(n => n.path === path);
  const noteId = note ? note.id : null;
  if (window.AppBridge?.noteWindow) {
    window.AppBridge.noteWindow.open(noteId, path);
    closeNestedNoteOverlay();
  }
}
window.popoutNestedNoteToWindow = popoutNestedNoteToWindow;

// Helpers for normalized raw todo tags in textarea
function normalizeRawTodoTagsInText(text) {
  return text.replace(/\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi, (match, priority, contentText) => {
    let pr = priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    return `{todo:${pr}:${id}${status ? `:${status}` : ''}|${contentText}}`;
  });
}

function normalizeRawTodoTagsInTextAndAdjustCursor(ta) {
  if (!ta) return;
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  
  let newVal = '';
  let lastIdx = 0;
  let cursorShiftStart = 0;
  let cursorShiftEnd = 0;
  
  const regex = /\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi;
  let match;
  
  while ((match = regex.exec(val)) !== null) {
    const matchIdx = match.index;
    const matchLen = match[0].length;
    
    let pr = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    const replacement = `{todo:${pr}:${id}${status ? `:${status}` : ''}|${match[2]}}`;
    
    newVal += val.substring(lastIdx, matchIdx) + replacement;
    
    const diff = replacement.length - matchLen;
    if (matchIdx < start) {
      cursorShiftStart += diff;
    }
    if (matchIdx < end) {
      cursorShiftEnd += diff;
    }
    
    lastIdx = matchIdx + matchLen;
  }
  
  if (lastIdx === 0) return; // No matches found
  
  newVal += val.substring(lastIdx);
  ta.value = newVal;
  ta.selectionStart = start + cursorShiftStart;
  ta.selectionEnd = end + cursorShiftEnd;
}

async function processDoneCommandsInText(text, taElement = null) {
  if (!text) return;
  const regex = /!done\s*(?:@([a-zA-ZÀ-ÿ0-9_-]+)\s*)?"([^"]+)"/gi;
  let match;
  let modifiedManifest = false;
  
  while ((match = regex.exec(text)) !== null) {
    const employee = match[1];
    const taskTitle = match[2].trim().toLowerCase();
    
    // Find the todo in todosManifest
    const matchedTodo = todosManifest.find(todo => {
      if (todo.priority === 'Done') return false; // already done
      const titleMatch = (todo.title || '').trim().toLowerCase() === taskTitle;
      if (!titleMatch) return false;
      
      if (employee) {
        return isSameCollaborator(todo.owner, employee);
      }
      return isUserTask(todo);
    });
    
    if (matchedTodo) {
      const prevPriority = matchedTodo.priority;
      const prevStatus = matchedTodo.status || '';
      changeTodoPriority(matchedTodo.id, 'Done');
      const updatedTodo = getTodoById(matchedTodo.id) || matchedTodo;
      
      // Update linked note if applicable
      await updateTodoLinkedNote(updatedTodo, updatedTodo.title, 'Done', updatedTodo.originalPriority || prevPriority || '', prevStatus);
      
      // If we have a textarea, update its content directly
      if (taElement) {
        const cursorStart = taElement.selectionStart;
        const cursorEnd = taElement.selectionEnd;
        taElement.value = patchNoteSpanInText(taElement.value, matchedTodo.noteTodoMarkerId || matchedTodo.id, {
          setAttr: {
            'data-todo-priority': 'Done',
            'data-todo-original-priority': updatedTodo.originalPriority || prevPriority || '',
            'data-todo-status': prevStatus
          }
        });
        taElement.selectionStart = cursorStart;
        taElement.selectionEnd = cursorEnd;
      }
      modifiedManifest = true;
    }
  }
  
  if (modifiedManifest) {
    await saveTodosManifest();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
  }
}

// ─── Interactive Decisions Modal & Status Editing ───
let activeDecisionElement = null;

window.handleDecisionClick = function(element, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  if (!element) return;

  // Suppress opening global decision modal if clicked inside Perfect Note (Refactor) modal
  if (element.closest('#modal-refactor-proposals, .refactor-proposals-modal')) {
    return;
  }

  activeDecisionElement = element;

  const status = element.getAttribute('data-decision-status') || 'active';
  const textSpan = element.querySelector('.note-decision-text');
  let text = element.getAttribute('data-decision-text') || (textSpan ? textSpan.textContent.trim() : element.textContent.trim());
  text = String(text || '').replace(/^!decision:\w+\s*/i, '').trim();

  // Major topics: use the decision's own if set, else default to the note's major topics.
  let majors = decodeTagListFromStorage(element.getAttribute('data-decision-major') || '');
  if (!majors.length && typeof readTagEditor === 'function' && document.getElementById('editor-major')) {
    majors = readTagEditor('editor-major');
  }

  const normText = text.toLowerCase();
  const existsInRegistry = (typeof decisionsList !== 'undefined' && Array.isArray(decisionsList) && decisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof pendingDecisionsList !== 'undefined' && Array.isArray(pendingDecisionsList) && pendingDecisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof getAllMetadataDecisionEntries === 'function' && getAllMetadataDecisionEntries().some(d => (d.text || '').trim().toLowerCase() === normText));

  const dec = {
    id: text,
    text,
    status,
    authority: element.getAttribute('data-decision-authority') || 'team',
    impact: element.getAttribute('data-decision-impact') || 'high',
    major_topic_tags: majors,
    rationale: element.getAttribute('data-decision-context') || '',
    isNoteDecision: true,
    isNew: !existsInRegistry
  };

  if (typeof openEditDecisionModal === 'function') {
    openEditDecisionModal(dec, { element, mode: 'note' });
  }
};

// Write the good decision modal's values back onto an inline note-decision span, then persist through
// the editor's autosave (the cleanNode serializer preserves all data-decision-* attributes on save).
window.saveDecisionModalToNote = function(element, v) {
  if (!element) return;
  const status = v.status || 'active';

  element.setAttribute('data-decision-status', status);
  element.setAttribute('data-decision-text', v.text || '');
  if (v.authority) element.setAttribute('data-decision-authority', v.authority);
  else element.removeAttribute('data-decision-authority');
  if (v.impact) element.setAttribute('data-decision-impact', v.impact);
  else element.removeAttribute('data-decision-impact');
  if (Array.isArray(v.major_topic_tags) && v.major_topic_tags.length) {
    element.setAttribute('data-decision-major', encodeTagListToStorage(v.major_topic_tags));
  } else {
    element.removeAttribute('data-decision-major');
  }
  if (v.rationale) element.setAttribute('data-decision-context', v.rationale);
  else element.removeAttribute('data-decision-context');

  const textSpan = element.querySelector('.note-decision-text');
  if (textSpan) textSpan.textContent = v.text || '';

  const badge = element.querySelector('.pill-decision');
  if (badge) {
    badge.className = `pill-decision pill-decision-${status}`;
    badge.textContent = `!decision:${status}`;
  }

  const editTa = document.getElementById('edit-textarea');
  if (editTa) {
    editTa.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
  const cardEl = element?.closest('[data-note-path]');
  const targetPath = cardEl?.getAttribute('data-note-path') || (typeof currentNote !== 'undefined' ? currentNote?.path : null);
  if (targetPath && typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(targetPath, { decisionText: v.text });
  }
  toast(t('common.noteSaved') || 'Saved ✓');
};

// Remove a decision (matched by text) from a note. If the note is currently open in the editor, edit
// the live DOM and let autosave persist; otherwise rewrite the note file directly and refresh metadata.
window.removeDecisionFromNoteFile = async function(notePath, decisionText) {
  const target = String(decisionText || '').trim();
  if (!notePath || !target) return;
  if (typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(notePath, { decisionText });
  }

  const matchesText = (el) => {
    const textEl = el.querySelector('.note-decision-text');
    const text = (textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
    return text === target;
  };

  // Currently-open note: mutate live DOM + autosave to avoid racing a direct file write.
  if (typeof currentNote !== 'undefined' && currentNote && currentNote.path === notePath) {
    let removed = false;
    document.querySelectorAll('.note-decision-wrapper').forEach(el => {
      if (matchesText(el)) { el.remove(); removed = true; }
    });
    if (removed) {
      const editTa = document.getElementById('edit-textarea');
      if (editTa) {
        editTa.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
      }
      toast(t('common.noteSaved') || 'Saved ✓');
    }
    return;
  }

  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      if (matchesText(el)) { el.remove(); modified = true; }
    });
    if (!modified) return;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    // Refresh metadata decisions for this note so the registry reflects the removal.
    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    toast(t('common.noteSaved') || 'Saved ✓');
  } catch (e) {
    console.error('Failed to remove decision from note:', notePath, e);
  }
};

window.closeDecisionPopover = function() {
  const popover = document.getElementById('decision-action-popover');
  if (popover) {
    popover.style.display = 'none';
  }
  if (window.PopoverManager) {
    window.PopoverManager.unregister('decision-action-popover');
  }
  activeDecisionElement = null;
};

window.saveDecisionFromPopover = async function() {
  if (!activeDecisionElement) return;

  const newStatus = document.getElementById('decision-popover-status')?.value || 'active';
  const newText = document.getElementById('decision-popover-text')?.value.trim() || '';
  const newOwner = document.getElementById('decision-popover-owner')?.value.trim() || '';
  const newReporter = document.getElementById('decision-popover-reporter')?.value.trim() || '';
  const newTopic = document.getElementById('decision-popover-topic')?.value.trim() || '';
  const newContext = document.getElementById('decision-popover-context')?.value.trim() || '';

  if (!newText) {
    toast(t('editor.decisionTextEmpty') || 'Le texte de la décision ne peut pas être vide.', true);
    return;
  }

  activeDecisionElement.setAttribute('data-decision-status', newStatus);
  activeDecisionElement.setAttribute('data-decision-text', newText);
  if (newOwner) activeDecisionElement.setAttribute('data-decision-owner', newOwner);
  else activeDecisionElement.removeAttribute('data-decision-owner');
  if (newReporter) activeDecisionElement.setAttribute('data-decision-reporter', newReporter);
  else activeDecisionElement.removeAttribute('data-decision-reporter');
  if (newTopic) activeDecisionElement.setAttribute('data-decision-topic', newTopic);
  else activeDecisionElement.removeAttribute('data-decision-topic');
  if (newContext) activeDecisionElement.setAttribute('data-decision-context', newContext);
  else activeDecisionElement.removeAttribute('data-decision-context');

  const textSpan = activeDecisionElement.querySelector('.note-decision-text');
  if (textSpan) textSpan.textContent = newText;

  const badge = activeDecisionElement.querySelector('.pill-decision');
  if (badge) {
    badge.className = `pill-decision pill-decision-${newStatus}`;
    badge.textContent = `!decision:${newStatus}`;
  }

  const editTa = document.getElementById('edit-textarea');
  if (editTa) {
    editTa.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }

  const cardEl = activeDecisionElement?.closest('[data-note-path]');
  const targetPath = cardEl?.getAttribute('data-note-path') || (typeof currentNote !== 'undefined' ? currentNote?.path : null);
  if (targetPath && typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(targetPath, { decisionText: newText });
  }

  toast(t('common.noteSaved') || 'Saved ✓');
  closeDecisionPopover();
};

window.deleteDecisionFromNote = async function() {
  if (!activeDecisionElement) return;
  
  const oldText = activeDecisionElement.getAttribute('data-decision-text');
  
  const editTa = document.getElementById('edit-textarea');
  const nnTa = document.getElementById('nn-content');
  let ta = null;
  if (editTa && editTa.offsetParent !== null) {
    ta = editTa;
  } else if (nnTa && nnTa.offsetParent !== null) {
    ta = nnTa;
  } else {
    ta = editTa || nnTa;
  }
  
  if (!ta) {
    closeDecisionPopover();
    return;
  }
  
  const lines = ta.value.split('\n');
  const oldTextEsc = escapeRegex(oldText);
  const lineRegex = new RegExp('!decision(?::(?:active|superseded))?\\s*(?:"' + oldTextEsc + '"|' + oldTextEsc + ')', 'i');
  const index = lines.findIndex(line => lineRegex.test(line));
  
  if (index !== -1) {
    lines.splice(index, 1);
    ta.value = lines.join('\n');
    ta.dispatchEvent(new Event('input'));
    
    if (ta.id === 'nn-content') {
      const previewEl = document.getElementById('nn-preview');
      if (previewEl && previewEl.style.display !== 'none') {
        previewEl.innerHTML = ta.value ? mdToPreviewHTML(ta.value) : `<em style="color:#aaa">${escH(t('common.nothingToPreviewYet'))}</em>`;
      }
    } else {
      syncPreview();
      scheduleAutoSave();
      await renderInspectorPanel();
    }
    
    toast(t('common.noteSaved') || 'Saved ✓');
  } else {
    toast(t('editor.decisionNotFoundInEditor'), true);
  }
  
  closeDecisionPopover();
};

function getPastSeriesNotesForNote(note) {
  if (!note || !note.id || !plannerEvents) return [];
  const readLinkedIds = (event) => {
    if (typeof getPlannerEventLinkedNoteIds === 'function') {
      return getPlannerEventLinkedNoteIds(event, { includePrimary: false });
    }
    return Array.isArray(event?.linkedNoteIds)
      ? event.linkedNoteIds.map(v => String(v || '').trim()).filter(Boolean)
      : [];
  };

  const primaryLinkedEvents = (typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(note.id)
    : plannerEvents.filter(e => e.noteId === note.id || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(note.id)));
  const recurrenceIds = [...new Set(
    primaryLinkedEvents
      .filter(e => e && e.recurrenceId && e.type !== 'prep')
      .map(e => e.recurrenceId)
  )];
  const connectedNoteIds = new Set();

  primaryLinkedEvents.forEach(e => {
    if (!e || e.type === 'prep') return;
    if (e.noteId && e.noteId !== note.id) connectedNoteIds.add(e.noteId);
    const linked = readLinkedIds(e);
    linked.forEach(id => {
      if (id && id !== note.id) connectedNoteIds.add(id);
    });
  });

  plannerEvents
    .filter(e => e && e.recurrenceId && recurrenceIds.includes(e.recurrenceId) && e.type !== 'prep')
    .forEach(e => {
      if (e.noteId && e.noteId !== note.id) connectedNoteIds.add(e.noteId);
      const linked = readLinkedIds(e);
      linked.forEach(id => {
        if (id && id !== note.id) connectedNoteIds.add(id);
      });
    });

  if (connectedNoteIds.size === 0) return [];

  const pastNotes = [];
  connectedNoteIds.forEach(id => {
    const n = getNoteById(id);
    if (n) pastNotes.push(n);
  });
  return pastNotes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function getNotesSharingTags(note) {
  if (!note) return [];
  const noteGroup = new Set(note.group_tags || []);
  const noteMajor = new Set(note.major_topic_tags || []);
  const noteTopic = new Set(note.topic_tags || []);
  const curManifest = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof window !== 'undefined' && Array.isArray(window.manifest)) ? window.manifest : []);

  const results = [];
  for (const n of curManifest) {
    if (n.id === note.id) continue;
    const hasSharedGroup = (n.group_tags || []).some(t => noteGroup.has(t));
    const hasSharedMajor = (n.major_topic_tags || []).some(t => noteMajor.has(t));
    const hasSharedTopic = (n.topic_tags || []).some(t => noteTopic.has(t));
    if (hasSharedGroup || hasSharedMajor || hasSharedTopic) {
      results.push(n);
    }
  }
  return results.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

let _linkNotePicker = null;
let _linkNotePickerAnchor = null;

function closeLinkNotePicker() {
  if (typeof window !== 'undefined' && window.__secretaryLinkNotePickerBridge?.close) {
    window.__secretaryLinkNotePickerBridge.close();
  }
  if (_linkNotePicker) {
    _linkNotePicker.remove();
    _linkNotePicker = null;
  }
  if (_linkNotePickerAnchor) {
    _linkNotePickerAnchor.removeAttribute('data-link-note-anchor');
    _linkNotePickerAnchor = null;
  }
  if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
    document.removeEventListener('click', _dismissNoteLinkPicker);
    document.removeEventListener('keydown', _escNoteLinkPicker);
  }
}

function _dismissNoteLinkPicker(e) {
  const isAnchor = !!(_linkNotePickerAnchor && (_linkNotePickerAnchor === e.target || _linkNotePickerAnchor.contains(e.target)));
  if (_linkNotePicker && !_linkNotePicker.contains(e.target) && !isAnchor) {
    closeLinkNotePicker();
  }
}

function _escNoteLinkPicker(e) {
  if (e.key === 'Escape') closeLinkNotePicker();
}

function openLinkNotePicker(anchorBtn, options = {}) {
  if (typeof window !== 'undefined' && window.__secretaryLinkNotePickerBridge?.open) {
    const activeNoteId = String(
      options.activeNoteId || (typeof currentNote !== 'undefined' ? currentNote?.id : '') || '',
    ).trim();
    const notesList = Array.isArray(options.notes)
      ? options.notes
      : (typeof manifest !== 'undefined' && Array.isArray(manifest))
        ? manifest
        : (Array.isArray(window.manifest) ? window.manifest : undefined);
    window.__secretaryLinkNotePickerBridge.open(anchorBtn, {
      ...options,
      activeNoteId,
      notes: notesList,
    });
    return;
  }
  if (_linkNotePicker && _linkNotePickerAnchor === anchorBtn) {
    closeLinkNotePicker();
    return;
  }
  closeLinkNotePicker();
  _linkNotePickerAnchor = anchorBtn || null;
  if (_linkNotePickerAnchor) {
    _linkNotePickerAnchor.setAttribute('data-link-note-anchor', '1');
  }
  const activeNoteId = String(options.activeNoteId || currentNote?.id || '').trim();
  const onSelect = typeof options.onSelect === 'function' ? options.onSelect : null;
  const excluded = new Set((Array.isArray(options.excludeNoteIds) ? options.excludeNoteIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean));
  if (activeNoteId) excluded.add(activeNoteId);
  const rect = anchorBtn.getBoundingClientRect();
  
  const picker = document.createElement('div');
  picker.className = 'todo-link-picker';
  picker.style.position = 'fixed';
  
  const spaceBelow = window.innerHeight - rect.bottom;
  const pickerHeightEstimate = 280;
  let topPos = rect.bottom + 6;
  if (spaceBelow < pickerHeightEstimate && rect.top > pickerHeightEstimate) {
    topPos = rect.top - pickerHeightEstimate - 6;
  }
  picker.style.top = topPos + 'px';
  const pickerWidth = 360;
  const leftPos = Math.max(10, Math.min(window.innerWidth - pickerWidth - 10, rect.left - 100));
  picker.style.left = leftPos + 'px';
  picker.style.zIndex = '10050';

  const filterDiv = document.createElement('div');
  filterDiv.className = 'todo-link-picker-filter';
  
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'todo-link-picker-input';
  inp.placeholder = options.placeholder || t('planner.searchNotePlaceholder') || 'Search note...';
  filterDiv.appendChild(inp);
  picker.appendChild(filterDiv);

  const list = document.createElement('div');
  list.className = 'todo-link-picker-list';
  picker.appendChild(list);

  function render(filter) {
    list.innerHTML = '';
    const fl = (filter || '').toLowerCase();
    const curManifest = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof window !== 'undefined' && Array.isArray(window.manifest)) ? window.manifest : []);
    const notes = curManifest
      .filter(n => !excluded.has(String(n.id || '').trim()))
      .filter(n => !fl || (n.title || '').toLowerCase().includes(fl))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    if (!notes.length) {
      const em = document.createElement('div');
      em.className = 'todo-link-picker-empty';
      em.textContent = options.emptyText || t('editor.noMatchingNotes') || 'No matching note.';
      list.appendChild(em);
      return;
    }
    
    notes.forEach(note => {
      const item = document.createElement('div');
      item.className = 'todo-link-picker-item';
      item.title = t('overlay.linkNoteTitleTooltip', { title: note.title || t('common.untitledNote') });
      
      const badge = document.createElement('span');
      badge.className = 'note-todo-badge';
      badge.style.background = 'var(--card-bg-alt)';
      badge.style.color = 'var(--text-muted)';
      badge.style.border = '1px solid var(--card-border)';
      badge.textContent = 'NOTE';
      
      const text = document.createElement('span');
      text.className = 'todo-link-picker-item-text';
      text.textContent = `${note.title || 'Untitled'} (${note.date || ''})`.slice(0, 90);
      
      item.appendChild(badge);
      item.appendChild(text);
      
      item.addEventListener('mousedown', async e => {
        e.preventDefault();
        if (onSelect) {
          await onSelect(note);
        } else {
          insertLinkedNoteWikiLink(note);
        }
        closeLinkNotePicker();
      });
      list.appendChild(item);
    });
  }

  render('');
  inp.addEventListener('input', () => render(inp.value.trim()));

  document.body.appendChild(picker);
  _linkNotePicker = picker;
  requestAnimationFrame(() => inp.focus());
  setTimeout(() => document.addEventListener('click', _dismissNoteLinkPicker), 0);
  document.addEventListener('keydown', _escNoteLinkPicker);
}

function insertLinkedNoteWikiLink(note) {
  const ta = document.getElementById('edit-textarea');
  if (!ta) return;
  
  const isViewMode = document.querySelector('.overlay-panel')?.classList.contains('overlay-view-mode');
  if (isViewMode) {
    enterOverlayEditMode();
  }
  
  ta.focus();
  
  const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(note.id || '')}" data-note-path="${escA(note.path || '')}" title="${escA(typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open note' : 'Open note')}: ${escA(note.title || '')}">📝 ${escH(note.title || 'Untitled')}</a>&nbsp;`;
  const isRich = ta.contentEditable === 'true';
  if (isRich) {
    const selection = window.getSelection();
    let inserted = false;
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (ta.contains(range.commonAncestorContainer)) {
        document.execCommand('insertHTML', false, linkHtml);
        inserted = true;
      }
    }
    if (!inserted) {
      const p = document.createElement('p');
      p.innerHTML = linkHtml;
      ta.appendChild(p);
    }
  } else {
    const linkText = `[[${note.title}]] `;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value || '';
    let newVal;
    if (start !== undefined) {
      newVal = val.slice(0, start) + linkText + val.slice(end);
      ta.value = newVal;
      ta.selectionStart = ta.selectionEnd = start + linkText.length;
    } else {
      newVal = val + (val.endsWith('\n') ? '' : '\n') + '\n' + linkText;
      ta.value = newVal;
    }
  }
  
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
    syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: note.id })
      .then(() => {
        if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
      })
      .catch(err => console.warn('Could not sync planner note association from note link', err));
  }
  if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
}

window.insertLinkedNoteWikiLink = insertLinkedNoteWikiLink;
window.insertNoteLink = function(anchorBtn) {
  const btn = anchorBtn || document.getElementById('fmt-link-note-btn');
  if (btn) {
    openLinkNotePicker(btn, { activeNoteId: currentNote?.id });
  }
};

window.focusAndSelectElementContents = function(el) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
};

function handleRichEditorKeydown(e) {
  const target = e.target;
  const isTodoText = target.classList.contains('note-todo-text');
  const isDecisionText = target.classList.contains('note-decision-text');
  
  if (!isTodoText && !isDecisionText) return;
  
  if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();
    
    const wrapper = target.closest('.note-todo, .note-decision-wrapper');
    if (!wrapper) return;
    
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    wrapper.insertAdjacentElement('afterend', p);
    
    const range = document.createRange();
    const selection = window.getSelection();
    range.setStart(p, 0);
    range.setEnd(p, 0);
    selection.removeAllRanges();
    selection.addRange(range);
    p.focus();
    
    const ta = document.getElementById('edit-textarea');
    if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  
  if (e.key === 'Backspace') {
    if (target.textContent === '') {
      e.preventDefault();
      e.stopPropagation();
      const wrapper = target.closest('.note-todo, .note-decision-wrapper');
      if (wrapper) {
        const range = document.createRange();
        const selection = window.getSelection();
        range.setStartBefore(wrapper);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        
        wrapper.remove();
        
        const ta = document.getElementById('edit-textarea');
        if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
}



async function generateNoteSummaryWithAI() {
  if (typeof LLMService === 'undefined' || !LLMService.isEnabled()) {
    toast(typeof t === 'function' ? t('llm.disabledToast') || 'AI is not enabled' : 'AI is not enabled', true);
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }
  
  const ta = document.getElementById('edit-textarea');
  if (!ta) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }
  
  const summaryEl = document.getElementById('edit-summary');
  if (!summaryEl) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  // Strictly capture the target note context
  const targetNote = (typeof currentNote !== 'undefined' && currentNote) ? { ...currentNote } : null;
  const targetPath = targetNote?.path || (typeof currentNote !== 'undefined' ? currentNote?.path : '');
  const targetId = targetNote?.id || (typeof currentNote !== 'undefined' ? currentNote?.id : '');
  const targetTitle = targetNote?.title || '';
  if (!targetNote || !targetPath) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }
  
  if (typeof setAiActionState === 'function') {
    setAiActionState('summarizing');
  } else {
    const btn = document.getElementById('btn-generate-summary-ai');
    if (btn) {
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = `✨ ${typeof t === 'function' ? t('editor.aiSummaryGenerating') || 'Generating...' : 'Generating...'}`;
      btn.title = typeof t === 'function' ? t('editor.aiSummaryGeneratingTooltip') || 'Generating meeting summary with AI...' : 'Generating meeting summary with AI...';
    }
  }
  
  try {
    const mainHTML = ta.innerHTML;
    const summaryResult = await LLMService.generateNoteSummary(targetNote, mainHTML);
    if (summaryResult) {
      const isCurrent = typeof currentNote !== 'undefined' && currentNote && (currentNote.path === targetPath || (targetId && currentNote.id === targetId));
      
      if (isCurrent) {
        summaryEl.innerHTML = summaryResult;
        currentNote.summary = summaryResult;
        summaryEl.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof autoSaveNote === 'function') {
          autoSaveNote({ silent: false });
        } else if (typeof saveCurrentNote === 'function') {
          saveCurrentNote();
        }
        if (typeof syncPreview === 'function') {
          syncPreview();
        }
      } else {
        // User switched to a different note while AI was summarizing — persist directly to target note file & manifest
        try {
          const originalHTML = await StorageAPI.readNoteContent(targetPath);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
          const changes = {
            title: targetNote.title ?? parsed?.title ?? '',
            date: targetNote.date ?? parsed?.date ?? '',
            group_tags: targetNote.group_tags ?? parsed?.group_tags ?? [],
            major_topic_tags: targetNote.major_topic_tags ?? parsed?.major_topic_tags ?? [],
            topic_tags: targetNote.topic_tags ?? parsed?.topic_tags ?? [],
            extra_tags: targetNote.extra_tags ?? parsed?.extra_tags ?? [],
            mainHTML: targetNote.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
            summary: summaryResult,
            reviewed: targetNote.reviewed ?? parsed?.reviewed ?? false
          };
          const updatedHTML = applyNoteEdits(originalHTML, changes);
          await StorageAPI.writeNoteContent(targetPath, updatedHTML);
          upsertManifest({ ...targetNote, ...changes, summary: summaryResult, modified: new Date().toISOString() });
          await saveManifest({ force: true });
        } catch (saveErr) {
          console.warn('Failed to background-save summary for target note:', targetPath, saveErr);
        }
      }

      // Update Daily Review note list state if active
      if (typeof DailyReviewController !== 'undefined' && typeof DailyReviewController.updateNoteSummaryBadge === 'function') {
        DailyReviewController.updateNoteSummaryBadge(targetPath, summaryResult);
      }

      toast(typeof t === 'function' ? t('common.summaryGenerated') || 'Summary generated!' : 'Summary generated!');
    } else {
      toast('Could not generate summary (empty response)', true);
    }
  } catch (e) {
    console.error('AI Summary generation failed:', e);
    toast('Failed to generate summary: ' + e.message, true);
  } finally {
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    } else {
      const btn = document.getElementById('btn-generate-summary-ai');
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('loading');
        btn.innerHTML = `✨ ${typeof t === 'function' ? t('editor.aiSummaryShort') || 'AI' : 'AI'}`;
        btn.title = typeof t === 'function' ? t('editor.aiSummaryTooltip') || 'Generate summary with AI' : 'Generate summary with AI';
      }
    }
  }
}

function setupToolbarScrollButtons() {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const toolbar = document.getElementById('edit-toolbar');
  if (!toolbar || toolbar.dataset.scrollBound === '1') return;
  toolbar.dataset.scrollBound = '1';

  // Wrap in container if not already wrapped
  let wrapper = toolbar.parentElement;
  if (!wrapper.classList.contains('edit-toolbar-wrapper')) {
    wrapper = document.createElement('div');
    wrapper.className = 'edit-toolbar-wrapper';

    toolbar.parentNode.insertBefore(wrapper, toolbar);
    wrapper.appendChild(toolbar);
  }

  let btnLeft = wrapper.querySelector('#toolbar-scroll-left-btn');
  if (!btnLeft) {
    btnLeft = document.createElement('button');
    btnLeft.id = 'toolbar-scroll-left-btn';
    btnLeft.className = 'toolbar-scroll-btn scroll-left';
    btnLeft.type = 'button';
    btnLeft.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
    btnLeft.title = t('editor.scrollLeft') || 'Scroll left';
    btnLeft.addEventListener('click', () => {
      toolbar.scrollBy({ left: -150, behavior: 'smooth' });
    });
    wrapper.appendChild(btnLeft);
  }

  let btnRight = wrapper.querySelector('#toolbar-scroll-right-btn');
  if (!btnRight) {
    btnRight = document.createElement('button');
    btnRight.id = 'toolbar-scroll-right-btn';
    btnRight.className = 'toolbar-scroll-btn scroll-right';
    btnRight.type = 'button';
    btnRight.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
    btnRight.title = t('editor.scrollRight') || 'Scroll right';
    btnRight.addEventListener('click', () => {
      toolbar.scrollBy({ left: 150, behavior: 'smooth' });
    });
    wrapper.appendChild(btnRight);
  }

  // Map vertical mouse wheel down to scroll right, and up to scroll left
  toolbar.addEventListener('wheel', (e) => {
    if (e.deltaY !== 0) {
      e.preventDefault();
      toolbar.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  
  const updateButtons = () => {
    const scrollLeft = toolbar.scrollLeft;
    const scrollWidth = toolbar.scrollWidth;
    const clientWidth = toolbar.clientWidth;
    
    const canScrollLeft = scrollLeft > 2;
    const canScrollRight = scrollLeft < scrollWidth - clientWidth - 2;
    const hasOverflow = scrollWidth > clientWidth;
    
    if (hasOverflow && canScrollLeft) {
      btnLeft.classList.add('visible');
    } else {
      btnLeft.classList.remove('visible');
    }
    
    if (hasOverflow && canScrollRight) {
      btnRight.classList.add('visible');
    } else {
      btnRight.classList.remove('visible');
    }
  };
  
  toolbar.addEventListener('scroll', updateButtons);
  
  // Use ResizeObserver to detect layout size changes
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(updateButtons);
    observer.observe(toolbar);
  } else {
    window.addEventListener('resize', updateButtons);
  }
  
  // Run once initially
  setTimeout(updateButtons, 50);
}

// Initialize toolbar scroll buttons initially
setTimeout(setupToolbarScrollButtons, 100);

function cleanHtmlBeforeSave(html) {
  if (!html) return html;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
    const container = doc.body.firstElementChild;
    if (!container) return html;

    // Ensure interactive checkboxes sync checked state to HTML attributes
    container.querySelectorAll('input[type="checkbox"]').forEach(chk => {
      chk.toggleAttribute('checked', chk.checked);
    });

    // Clean corrections
    const corrections = container.querySelectorAll('.inline-correction-wrapper');
    corrections.forEach(wrapper => {
      const delSpan = wrapper.querySelector('.inline-correction-del-line');
      if (delSpan) {
        // Remove diff change tags inside delSpan before unwrapping
        delSpan.querySelectorAll('.diff-change-del').forEach(d => {
          const parentNode = d.parentNode;
          while (d.firstChild) parentNode.insertBefore(d.firstChild, d);
          d.remove();
        });
        delSpan.querySelectorAll('.inline-correction-hover-actions, .diff-change-ins').forEach(el => el.remove());
        const parent = wrapper.parentNode;
        while (delSpan.firstChild) {
          parent.insertBefore(delSpan.firstChild, wrapper);
        }
      }
      wrapper.remove();
    });

    // Clean proposals
    const proposals = container.querySelectorAll('.inline-proposal-wrapper');
    proposals.forEach(wrapper => {
      wrapper.remove();
    });

    // Clean KaTeX rendered elements so math stays clean
    container.querySelectorAll('.katex-rendered, [data-latex]').forEach(mathEl => {
      const rawFormula = mathEl.getAttribute('data-latex') || mathEl.getAttribute('data-formula') || '';
      if (rawFormula) {
        mathEl.innerHTML = '';
        mathEl.removeAttribute('data-katex-rendered');
      }
    });
    container.querySelectorAll('.katex, .katex-html').forEach(k => {
      const parentMath = k.closest('[data-latex], .katex-math-span');
      if (!parentMath) k.remove();
    });

    const cleanedHtml = container.innerHTML;
    if (typeof sanitizeHtmlContent === 'function') {
      return sanitizeHtmlContent(cleanedHtml);
    }
    return cleanedHtml;
  } catch(e) {
    console.error('cleanHtmlBeforeSave failed', e);
    return typeof sanitizeHtmlContent === 'function' ? sanitizeHtmlContent(html) : html;
  }
}
window.cleanHtmlBeforeSave = cleanHtmlBeforeSave;

function convertMentionsToPills(html) {
  return html || '';
}
window.convertMentionsToPills = convertMentionsToPills;

function computeWordDiffHtml(oldStr, newStr) {
  const oldText = String(oldStr || '').trim();
  const newText = String(newStr || '').trim();
  if (!oldText) {
    return {
      redHTML: '',
      greenHTML: `<span class="diff-change-ins">${convertMentionsToPills(escH(newText))}</span>`
    };
  }
  if (!newText) {
    return {
      redHTML: `<span class="diff-change-del">${escH(oldText)}</span>`,
      greenHTML: ''
    };
  }

  const tokenize = (str) => String(str || '').match(/\S+|\s+/g) || [];
  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);

  const n = oldTokens.length;
  const m = newTokens.length;

  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (oldTokens[i] === newTokens[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  let i = n, j = m;
  const delTokens = [];
  const insTokens = [];

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldTokens[i - 1] === newTokens[j - 1]) {
      delTokens.unshift({ type: 'same', text: oldTokens[i - 1] });
      insTokens.unshift({ type: 'same', text: newTokens[j - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      insTokens.unshift({ type: 'ins', text: newTokens[j - 1] });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      delTokens.unshift({ type: 'del', text: oldTokens[i - 1] });
      i--;
    }
  }

  let redHTML = '';
  let curDel = '';
  for (const tok of delTokens) {
    if (tok.type === 'del') {
      curDel += tok.text;
    } else {
      if (curDel) {
        redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
        curDel = '';
      }
      redHTML += escH(tok.text);
    }
  }
  if (curDel) {
    redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
  }

  let greenHTML = '';
  let curIns = '';
  for (const tok of insTokens) {
    if (tok.type === 'ins') {
      curIns += tok.text;
    } else {
      if (curIns) {
        greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
        curIns = '';
      }
      greenHTML += convertMentionsToPills(escH(tok.text));
    }
  }
  if (curIns) {
    greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
  }

  return { redHTML, greenHTML };
}
window.computeWordDiffHtml = computeWordDiffHtml;

function acceptInlineCorrection(wrapper) {
  if (!wrapper) return;
  const parent = wrapper.parentNode;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
    else if (wrapper.classList.contains('inline-note-proposal') || wrapper.classList.contains('inline-proposal-note')) proposalType = 'note';
  }

  if (proposalType === 'todo') {
    const todoId = wrapper.getAttribute('data-todo-id') || (typeof generateTodoId === 'function' ? generateTodoId() : ('todo-' + Date.now() + Math.random().toString(36).slice(2, 6)));
    let title = wrapper.getAttribute('data-todo-title');
    if (!title) {
      title = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(wrapper) : 'New Task';
    }
    title = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(title) : (title || 'New Task');
    const priority = wrapper.getAttribute('data-todo-priority') || wrapper.querySelector('.todo-urgency-value')?.textContent?.trim() || 'Medium';
    const ownerEl = wrapper.querySelector('.owner-tag, [data-owner]');
    const rawOwner = wrapper.getAttribute('data-todo-owner') || wrapper.getAttribute('data-owner') || (ownerEl ? ownerEl.getAttribute('data-owner') || ownerEl.textContent.replace(/^[👤@\s]+/, '').trim() : '') || 'me';
    const ownerId = (typeof resolveColleagueId === 'function') ? (resolveColleagueId(rawOwner, { allowCreate: false, allowMe: true }) || 'me') : rawOwner;
    const ownerDisplayName = (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(ownerId, ownerId === 'me' ? 'me' : rawOwner) : (ownerId === 'me' ? 'me' : rawOwner);
    const ownerBadgeLabel = ownerDisplayName ? (ownerDisplayName === 'me' ? '@me' : `@${ownerDisplayName.replace(/^@/, '')}`) : '';
    const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

    const todoChipHtml = `<span class="note-todo" data-todo-id="${escA(todoId)}" data-importance="${escA(priority)}" data-urgency="Medium" data-owner="${escA(ownerDisplayName)}" data-owner-id="${escA(ownerId)}" data-todo-priority="${escA(priority)}" contenteditable="false">` +
      `<span class="note-todo-badge imp-${escA(priority.toLowerCase())}" contenteditable="false" title="Importance: ${escA(priority)}">⚡ ${escH(priority)}</span> ` +
      (ownerBadgeLabel ? `<span class="note-todo-badge owner-tag inline-reassign-owner" contenteditable="false" title="${escA(reassignTooltip)}">👤 ${escH(ownerBadgeLabel)}</span> ` : '') +
      `<span class="note-todo-text" contenteditable="true">${escH(title)}</span>` +
      `</span>`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = convertMentionsToPills(todoChipHtml);

    parent.replaceChild(containerEl, wrapper);

    if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
      const noteWs = (typeof currentNote !== 'undefined' && currentNote)
        ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
        : '';
      AIChatController.executeSuggestion({
        action: 'create_todo',
        properties: { id: todoId, title, priority, context: title, workstream: noteWs }
      });
    }
  } else if (proposalType === 'decision') {
    let title = wrapper.getAttribute('data-decision-title');
    if (!title) {
      const textEl = wrapper.querySelector('.note-decision-text, strong, .inline-proposal-body');
      title = textEl ? textEl.textContent.trim() : 'New Decision';
    }
    const status = wrapper.getAttribute('data-decision-status') || 'active';
    const badgeText = `!decision:${status}`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const decisionContent = convertMentionsToPills(`<span class="note-decision-wrapper note-decision-draft" data-decision-status="${status}" data-decision-text="${escH(title)}" contenteditable="false"><strong class="pill-decision pill-decision-${status}" contenteditable="false">${escH(badgeText)}</strong> <span class="note-decision-text" contenteditable="true">${escH(title)}</span></span>`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(decisionContent) : decisionContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'colleague') {
    let name = wrapper.getAttribute('data-colleague-name');
    let task = wrapper.getAttribute('data-colleague-task') || '';
    if (!name) {
      const textEl = wrapper.querySelector('strong');
      name = textEl ? textEl.textContent.replace(/^@/, '').trim() : 'Colleague';
    }

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const colleagueContent = convertMentionsToPills(`<span class="pill-delegation" data-owner="${escH(name)}" contenteditable="false">@${escH(name)}</span> ${escH(task)}`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(colleagueContent) : colleagueContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'note') {
    let noteTitle = wrapper.getAttribute('data-note-title');
    let notePath = wrapper.getAttribute('data-note-path') || '';
    let noteId = wrapper.getAttribute('data-note-id') || '';
    let noteEntry = null;
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      noteEntry = (noteId ? manifest.find(n => n.id === noteId) : null) ||
                  (notePath ? manifest.find(n => n.path === notePath) : null) ||
                  (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === (noteTitle || '').toLowerCase()) : null);
    }
    const finalTitle = noteEntry?.title || noteTitle || 'Untitled';
    const finalPath = noteEntry?.path || notePath;
    const finalId = noteEntry?.id || noteId;
    const openTooltip = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open linked note' : 'Open linked note') + ': ' + finalTitle;

    const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(finalId)}" data-note-path="${escA(finalPath)}" title="${escA(openTooltip)}">📝 ${escH(finalTitle)}</a>&nbsp;`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(linkHtml) : linkHtml;

    parent.replaceChild(containerEl, wrapper);

    if (typeof currentNote !== 'undefined' && currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function' && finalId) {
      syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: finalId }).catch(err => console.warn(err));
    }
  } else {
    const insSpan = wrapper.querySelector('.inline-correction-ins-line');
    if (insSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = insSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-del').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-ins').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = (typeof DOMPurify !== 'undefined' && DOMPurify.sanitize) ? DOMPurify.sanitize(mentionsPilled) : sanitizeHTML(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'applied';
      }
    }
  }

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

function rejectInlineCorrection(wrapper) {
  if (!wrapper) return;
  const parent = wrapper.parentNode;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
  }

  if (proposalType === 'todo' || proposalType === 'decision' || proposalType === 'colleague') {
    wrapper.remove();
  } else {
    const delSpan = wrapper.querySelector('.inline-correction-del-line');
    if (delSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = delSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-ins').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-del').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = (typeof DOMPurify !== 'undefined' && DOMPurify.sanitize) ? DOMPurify.sanitize(mentionsPilled) : sanitizeHTML(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'dropped';
      }
    }
  }

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

function renderAiSuggestions(parsedData, note) {
  if (!parsedData || !Array.isArray(parsedData.suggested_actions)) return;

  const editor = document.getElementById('edit-textarea');
  if (!editor) return;

  let blocks = Array.from(editor.querySelectorAll('p, li, blockquote, h1, h2, h3, h4, h5, h6, div.note-block'));
  if (blocks.length === 0 && editor.children.length === 0 && editor.textContent.trim()) {
    const p = document.createElement('p');
    p.innerHTML = editor.innerHTML;
    editor.innerHTML = '';
    editor.appendChild(p);
    blocks = [p];
  }

  let cardIndex = Date.now() + Math.floor(Math.random() * 1000);

  const blockCorrectionsMap = new Map();
  const otherActions = [];

  parsedData.suggested_actions.forEach(act => {
    const actionType = String(act.action || act.kind || '').toLowerCase();
    const props = act.properties || act;
    const target = props.target_string || props.target || props.original || '';

    if (actionType === 'text_correction' || actionType === 'text_mutation' || actionType === 'correction') {
      if (!target) return;
      const block = blocks.find(b => b.isConnected && !b.closest('.inline-correction-wrapper, .inline-proposal-wrapper') && (b.innerText || b.textContent || '').includes(target));
      if (block) {
        if (!blockCorrectionsMap.has(block)) {
          blockCorrectionsMap.set(block, []);
        }
        const replacement = props.replacement_text || props.replacement || props.corrected || target;
        blockCorrectionsMap.get(block).push({ act, target, replacement });
      }
    } else {
      otherActions.push({ act, actionType, props, target });
    }
  });

  // Render merged text corrections per block
  blockCorrectionsMap.forEach((corrections, block) => {
    if (!block.parentNode) return;

    const originalTag = block.tagName ? block.tagName.toLowerCase() : 'p';
    const originalText = (block.innerText || block.textContent || '').trim();
    let updatedText = originalText;

    corrections.forEach(c => {
      if (c.target && c.replacement && c.target !== c.replacement) {
        const escaped = c.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        updatedText = updatedText.replace(new RegExp(escaped, 'g'), c.replacement);
      }
    });

    if (updatedText !== originalText) {
      const { redHTML, greenHTML } = computeWordDiffHtml(originalText, updatedText);

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-correction-wrapper';
      wrapper.setAttribute('data-card-index', cardIndex++);
      wrapper.setAttribute('data-original-tag', originalTag);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-correction-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.acceptInlineProposal(this);" title="Accept changes">✓ Accept</button>
          <button class="inline-hover-btn btn-reject" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.rejectInlineProposal(this);" title="Reject changes">✕ Reject</button>
        </div>
        <div class="inline-correction-del-line" contenteditable="false">${redHTML}</div>
        <div class="inline-correction-ins-line" contenteditable="true">${greenHTML}</div>
      `;

      block.parentNode.replaceChild(wrapper, block);
    }
  });

  // Render non-correction proposal cards (todos, decisions, colleagues)
  otherActions.forEach(({ act, actionType, props, target }) => {
    if (actionType === 'create_todo') {
      const title = props.title || target || 'New Task';
      const priority = props.priority || 'Medium';

      let targetBlock = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target));
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const ownerName = props.owner || props.colleague || props.person || 'me';
      const ownerLabel = ownerName === 'me' ? '@me' : `@${ownerName.replace(/^@/, '')}`;
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-todo-proposal';
      wrapper.setAttribute('data-card-index', cardIndex++);
      wrapper.setAttribute('data-proposal-type', 'todo');
      wrapper.setAttribute('data-todo-title', title);
      wrapper.setAttribute('data-todo-priority', priority);
      wrapper.setAttribute('data-todo-owner', ownerName);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.acceptInlineProposal(this);" title="Accept todo">✓ Accept</button>
          <button class="inline-hover-btn btn-reject" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.rejectInlineProposal(this);" title="Reject todo">✕ Reject</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: 0.85rem; background: var(--bg-hover, rgba(16,185,129,0.08)); border-left: 3px solid #10b981; border-radius: 4px; margin: 4px 0;">
          <span style="font-weight:600; color:#059669;">📋 Proposed Task:</span> <strong>${escH(title)}</strong> (${escH(priority)}) <span class="note-todo-badge owner-tag inline-reassign-owner" data-owner="${escA(ownerName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer; margin-left:6px;">👤 ${escH(ownerLabel)}</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'log_decision' || actionType === 'create_decision') {
      const title = props.title || props.text || target || 'New Decision';
      const status = props.status || 'active';

      let targetBlock = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target));
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-decision-proposal';
      wrapper.setAttribute('data-card-index', cardIndex++);
      wrapper.setAttribute('data-proposal-type', 'decision');
      wrapper.setAttribute('data-decision-title', title);
      wrapper.setAttribute('data-decision-status', status);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.acceptInlineProposal(this);" title="Accept decision">✓ Accept</button>
          <button class="inline-hover-btn btn-reject" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.rejectInlineProposal(this);" title="Reject decision">✕ Reject</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: 0.85rem; background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: 4px; margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">⚖️ Proposed Decision:</span> <strong>${escH(title)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'create_colleague_mention' || actionType === 'mention_colleague') {
      const colleagueName = props.name || props.colleague || 'Colleague';
      const taskText = props.context || props.title || '';
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      let targetBlock = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target));
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-colleague-proposal';
      wrapper.setAttribute('data-card-index', cardIndex++);
      wrapper.setAttribute('data-proposal-type', 'colleague');
      wrapper.setAttribute('data-colleague-name', colleagueName);
      wrapper.setAttribute('data-colleague-task', taskText);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.acceptInlineProposal(this);" title="Accept colleague mention">✓ Accept</button>
          <button class="inline-hover-btn btn-reject" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.rejectInlineProposal(this);" title="Reject colleague mention">✕ Reject</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: 0.85rem; background: var(--bg-hover, rgba(168,85,247,0.08)); border-left: 3px solid #a855f7; border-radius: 4px; margin: 4px 0;">
          <span style="font-weight:600; color:#9333ea;">👤 Proposed Colleague:</span> <span class="note-todo-badge owner-tag pill-delegation inline-reassign-owner" data-owner="${escA(colleagueName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer;">@${escH(colleagueName)}</span> <span style="font-size:0.75rem; opacity:0.8;">(${escH(taskText)})</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    } else if (actionType === 'link_note' || actionType === 'note_link' || actionType === 'propose_note_link') {
      const noteTitle = props.title || props.note_title || target || 'Linked Note';
      const notePath = props.path || props.note_path || '';
      const noteId = props.id || props.note_id || '';
      let noteEntry = null;
      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        noteEntry = (noteId ? manifest.find(n => n.id === noteId) : null) ||
                    (notePath ? manifest.find(n => n.path === notePath) : null) ||
                    (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === noteTitle.toLowerCase()) : null);
      }
      const finalTitle = noteEntry?.title || noteTitle;
      const finalPath = noteEntry?.path || notePath;
      const finalId = noteEntry?.id || noteId;

      let targetBlock = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target));
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const acceptTooltip = typeof t === 'function' ? (t('editor.acceptNoteLinkTooltip') || 'Accept note link') : 'Accept note link';
      const rejectTooltip = typeof t === 'function' ? (t('editor.rejectNoteLinkTooltip') || 'Reject note link') : 'Reject note link';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-note-proposal';
      wrapper.setAttribute('data-card-index', cardIndex++);
      wrapper.setAttribute('data-proposal-type', 'note');
      wrapper.setAttribute('data-note-title', finalTitle);
      wrapper.setAttribute('data-note-path', finalPath);
      wrapper.setAttribute('data-note-id', finalId);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.acceptInlineProposal(this);" title="${escA(acceptTooltip)}">✓ Accept</button>
          <button class="inline-hover-btn btn-reject" type="button" onclick="event.stopPropagation(); event.preventDefault(); window.rejectInlineProposal(this);" title="${escA(rejectTooltip)}">✕ Reject</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: 0.85rem; background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: 4px; margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">📝 Proposed Note Link:</span> <strong>${escH(finalTitle)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
  });

  editor.dispatchEvent(new Event('input', { bubbles: true }));
}

window.renderAiSuggestions = renderAiSuggestions;
window.acceptInlineCorrection = acceptInlineCorrection;
window.rejectInlineCorrection = rejectInlineCorrection;

window.acceptInlineProposal = function(target) {
  let wrapper = null;
  if (target && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = document.querySelector(`.inline-correction-wrapper[data-card-index="${target}"], .inline-proposal-wrapper[data-card-index="${target}"]`);
  }

  if (wrapper) {
    acceptInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    if (typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        const card = state.proposalCards[target];
        if (card) {
          if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
          state.proposalStates[target] = 'applied';
          if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
            AIChatController.executeSuggestion(card);
          }
        }
      }
    }
  }
};

window.rejectInlineProposal = function(target) {
  let wrapper = null;
  if (target && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = document.querySelector(`.inline-correction-wrapper[data-card-index="${target}"], .inline-proposal-wrapper[data-card-index="${target}"]`);
  }

  if (wrapper) {
    rejectInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    if (typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[target] = 'dropped';
      }
    }
  }
};

window.applyInlineProposal = window.acceptInlineProposal;

// Delegate Accept/Reject button clicks inside the editor (using capture phase for robust click handling)
const handleInlineProposalButtonClick = (e) => {
  const btn = e.target && e.target.closest ? e.target.closest('.inline-hover-btn, .btn-accept, .btn-reject') : null;
  if (!btn) return;

  const wrapper = btn.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  if (!wrapper) return;

  e.preventDefault();
  e.stopPropagation();

  if (btn.classList.contains('btn-accept')) {
    acceptInlineCorrection(wrapper);
  } else if (btn.classList.contains('btn-reject')) {
    rejectInlineCorrection(wrapper);
  }
};

document.addEventListener('click', handleInlineProposalButtonClick, true);
document.addEventListener('mousedown', handleInlineProposalButtonClick, true);

// Cmd+Enter / Ctrl+Enter shortcut to accept inline line-level correction or proposal
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    let wrapper = null;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const container = sel.getRangeAt(0).commonAncestorContainer;
      const node = container && container.nodeType === 1 ? container : (container ? container.parentNode : null);
      wrapper = node ? node.closest('.inline-correction-wrapper, .inline-proposal-wrapper') : null;
    }
    if (!wrapper && document.activeElement) {
      wrapper = document.activeElement.closest('.inline-correction-wrapper, .inline-proposal-wrapper');
    }
    if (wrapper) {
      e.preventDefault();
      e.stopPropagation();
      acceptInlineCorrection(wrapper);
    }
  }
}, true);

window.generateNoteSummaryWithAI = generateNoteSummaryWithAI;
window._realGenerateNoteSummaryWithAI = generateNoteSummaryWithAI;

if (typeof bindNoteEditorDomEvents === 'function') {
  bindNoteEditorDomEvents();
}
