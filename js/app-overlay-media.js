// Extracted companion module from js/app-overlay.js (lines 6250-7789)
// ═══ Image paste + resize ═══
function insertAtCursor(textarea, text) {
  const s = textarea.selectionStart, e = textarea.selectionEnd;
  textarea.value = textarea.value.substring(0, s) + text + textarea.value.substring(e);
  textarea.selectionStart = textarea.selectionEnd = s + text.length;
}

function _resolveActiveNoteEditor(e) {
  if (e?.currentTarget && e.currentTarget !== window && e.currentTarget !== document) {
    if (e.currentTarget.isContentEditable || e.currentTarget.getAttribute?.('contenteditable') === 'true' || e.currentTarget.id === 'edit-textarea' || e.currentTarget.id === 'edit-summary' || e.currentTarget.id === 'nn-content' || e.currentTarget.tagName === 'TEXTAREA') {
      return e.currentTarget;
    }
  }
  const active = document.activeElement;
  if (active) {
    const direct = active.closest?.('#edit-summary, #nn-content, #edit-textarea, [contenteditable="true"], textarea');
    if (direct) return direct;
  }
  const target = e?.target;
  if (target && target.closest) {
    const direct = target.closest('#edit-summary, #nn-content, #edit-textarea, [contenteditable="true"], textarea');
    if (direct) return direct;
  }
  const summaryEl = document.getElementById('edit-summary');
  if (summaryEl && document.activeElement === summaryEl) return summaryEl;
  return document.getElementById('edit-textarea') || document.getElementById('nn-content') || summaryEl;
}

function _findExistingAssetForDataUrl(editorEl, dataUrl) {
  if (!dataUrl) return null;
  if (editorEl) {
    if (typeof editorEl.querySelectorAll === 'function') {
      const imgs = Array.from(editorEl.querySelectorAll('img'));
      for (const img of imgs) {
        const path = img.dataset?.assetPath || img.getAttribute?.('data-asset-path');
        if (path) {
          if (img.src === dataUrl) return path;
          if (typeof _assetDataUrlCache !== 'undefined' && _assetDataUrlCache.get(path) === dataUrl) {
            return path;
          }
        }
        const srcAttr = img.getAttribute?.('src');
        if (srcAttr && srcAttr.includes('_assets/')) {
          if (typeof _assetDataUrlCache !== 'undefined' && _assetDataUrlCache.get(srcAttr) === dataUrl) {
            return srcAttr;
          }
        }
      }
    } else if (typeof editorEl.value === 'string' && typeof _assetDataUrlCache !== 'undefined') {
      for (const [path, cachedUrl] of _assetDataUrlCache.entries()) {
        if (cachedUrl === dataUrl && editorEl.value.includes(path)) return path;
      }
    }
  }

  if (typeof _assetDataUrlCache !== 'undefined') {
    for (const [path, cachedUrl] of _assetDataUrlCache.entries()) {
      if (cachedUrl === dataUrl && path.startsWith('notes/_assets/')) {
        return path;
      }
    }
  }

  return null;
}
if (typeof window !== 'undefined') {
  window._findExistingAssetForDataUrl = _findExistingAssetForDataUrl;
}

function _findDuplicateImageInEditor(editorEl, dataUrl) {
  if (!editorEl || !dataUrl) return null;
  if (editorEl.tagName === 'TEXTAREA' || typeof editorEl.value === 'string') {
    if (editorEl.value.includes(dataUrl)) return true;
    if (typeof _assetDataUrlCache !== 'undefined') {
      for (const [path, cachedUrl] of _assetDataUrlCache.entries()) {
        if (cachedUrl === dataUrl && editorEl.value.includes(path)) return true;
      }
    }
    return null;
  }
  if (editorEl.isContentEditable || editorEl.getAttribute?.('contenteditable') === 'true' || editorEl.id === 'edit-textarea' || editorEl.id === 'edit-summary') {
    const imgs = Array.from(editorEl.querySelectorAll('img'));
    for (const img of imgs) {
      if (img.src === dataUrl) return img;
      if (img.dataset.assetPath && typeof _assetDataUrlCache !== 'undefined' && _assetDataUrlCache.get(img.dataset.assetPath) === dataUrl) return img;
      const srcAttr = img.getAttribute('src');
      if (srcAttr && typeof _assetDataUrlCache !== 'undefined' && _assetDataUrlCache.get(srcAttr) === dataUrl) return img;
    }
  }
  return null;
}

function handleImagePaste(e) {
  if (!e || e._secretaryPasteHandled) return;
  e._secretaryPasteHandled = true;

  const items = [...(e.clipboardData?.items || [])];

  const rootEditor = _resolveActiveNoteEditor(e);
  const isRich = rootEditor ? (
    (rootEditor.isContentEditable || rootEditor.getAttribute?.('contenteditable') === 'true' || rootEditor.id === 'edit-textarea' || rootEditor.id === 'edit-summary')
    && rootEditor.tagName !== 'TEXTAREA'
  ) : false;

  // Synchronously capture cursor range before async FileReader read
  let savedRange = null;
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && rootEditor && rootEditor.contains(sel.anchorNode)) {
    savedRange = sel.getRangeAt(0).cloneRange();
  }

  // Priority 1: image blob
  const imgItem = items.find(i => i.type.startsWith('image/'));
  if (imgItem) {
    e.preventDefault();
    const file = imgItem.getAsFile();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let ext = (file.type.split('/')[1] || 'png').replace('+xml', '');
      const id  = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      let dataUrl = reader.result;
      if (typeof window !== 'undefined' && window.ImageOptimizer?.compressImage) {
        try {
          const optimized = await window.ImageOptimizer.compressImage(dataUrl, 'standard');
          if (optimized && typeof optimized === 'string' && optimized.startsWith('data:image/') && !optimized.startsWith('data:,') && optimized.length > 15) {
            dataUrl = optimized;
            const mimeSub = (dataUrl.match(/^data:image\/([a-zA-Z0-9+]+)/)?.[1] || ext).replace('+xml', '');
            ext = mimeSub === 'jpeg' ? 'jpg' : mimeSub;
          }
        } catch (compErr) {
          console.warn('ImageOptimizer paste compression fallback:', compErr);
        }
      }
      let assetPath = `notes/_assets/${id}.${ext}`;

      // Check if identical image asset already exists to avoid duplicate upload
      const existingAssetPath = _findExistingAssetForDataUrl(rootEditor, dataUrl);
      const alreadyUploaded = !!existingAssetPath || (assetPath && typeof _savedAssetPaths !== 'undefined' && _savedAssetPaths.has(assetPath) && typeof _savedAssetDataUrls !== 'undefined' && _savedAssetDataUrls.get(assetPath) === dataUrl);
      if (existingAssetPath) {
        assetPath = existingAssetPath;
      }
      
      if (typeof _assetDataUrlCache !== 'undefined') {
        _assetDataUrlCache.set(assetPath, dataUrl);
        _assetDataUrlCache.set(`${id}.${ext}`, dataUrl);
        _assetDataUrlCache.set(assetPath.replace(/^notes\//, ''), dataUrl);
      }
      
      if (!alreadyUploaded) {
        try {
          if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeAsset === 'function') {
            await StorageAPI.writeAsset(assetPath, dataUrl);
          } else {
            if (typeof window !== 'undefined' && window.FirebaseSyncService?.saveAsset && window.StorageAPI?.getStorageEngine() === 'firebase') {
              await window.FirebaseSyncService.saveAsset(assetPath, dataUrl);
            }
            if (typeof writeFile === 'function') {
              await writeFile(assetPath, dataUrl);
            }
          }
          if (typeof _savedAssetPaths !== 'undefined') {
            _savedAssetPaths.add(assetPath);
          }
          if (typeof _savedAssetDataUrls !== 'undefined') {
            _savedAssetDataUrls.set(assetPath, dataUrl);
          }
        } catch (err) {
          console.warn('Failed to write pasted image asset:', err);
        }
      }
      
      if (isRich && rootEditor) {
        const img = document.createElement('img');
        img.dataset.id = id;
        img.dataset.assetPath = assetPath;
        img.src = dataUrl;
        img.title = (typeof t === 'function' ? t('editor.imageDblClickFullscreen') : null) || 'Double-click to view fullscreen';
        img.style.maxWidth = '100%';
        img.style.width = '600px';
        img.style.display = 'block';
        img.style.margin = '0.6rem 0';
        
        let inserted = false;
        if (savedRange && rootEditor.contains(savedRange.commonAncestorContainer)) {
          try {
            savedRange.deleteContents();
            savedRange.insertNode(img);
            savedRange.collapse(false);
            const space = document.createTextNode(' ');
            if (img.parentNode) {
              img.parentNode.insertBefore(space, img.nextSibling);
            }

            const newSel = window.getSelection();
            if (newSel) {
              const afterRange = document.createRange();
              afterRange.setStartAfter(space);
              afterRange.collapse(true);
              newSel.removeAllRanges();
              newSel.addRange(afterRange);
            }
            inserted = true;
          } catch (_) {}
        }

        if (!inserted) {
          const liveSel = window.getSelection();
          if (liveSel && liveSel.rangeCount > 0 && rootEditor.contains(liveSel.anchorNode)) {
            try {
              const r = liveSel.getRangeAt(0);
              r.deleteContents();
              r.insertNode(img);
              r.collapse(false);
              const space = document.createTextNode(' ');
              if (img.parentNode) {
                img.parentNode.insertBefore(space, img.nextSibling);
              }

              const afterRange = document.createRange();
              afterRange.setStartAfter(space);
              afterRange.collapse(true);
              liveSel.removeAllRanges();
              liveSel.addRange(afterRange);
              inserted = true;
            } catch (_) {}
          }
        }

        if (!inserted) {
          rootEditor.appendChild(img);
          const space = document.createTextNode(' ');
          rootEditor.appendChild(space);
        }
        
        try {
          img.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          if (typeof selectEditorImage === 'function') {
            selectEditorImage(img, rootEditor);
          }
        } catch (scrollErr) {}
      } else if (rootEditor && (rootEditor.tagName === 'TEXTAREA' || typeof rootEditor.value === 'string')) {
        const tag = `<img data-id="${id}" data-asset-path="${assetPath}" src="${dataUrl}" style="max-width:100%;width:600px">`;
        insertAtCursor(rootEditor, `\n${tag}\n`);
      }
      if (rootEditor) {
        rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof syncImageStrip === 'function') syncImageStrip();
      toast(t('common.imagePastedResizeHint'));
    };
    reader.readAsDataURL(file);
    return;
  }

  // Priority 2: Text / HTML paste sanitation for rich editor
  if (isRich) {
    e.preventDefault();
    const htmlItem = items.find(i => i.type === 'text/html');
    const textItem = items.find(i => i.type === 'text/plain');

    const selLive = window.getSelection();
    let currentLi = null;
    if (selLive && selLive.rangeCount > 0) {
      const node = selLive.getRangeAt(0).startContainer;
      currentLi = resolveLiFromBoundary(node, selLive.getRangeAt(0).startOffset);
    }

    if (htmlItem) {
      htmlItem.getAsString(html => {
        const cleanHTML = sanitizePastedHTML(html);
        if (currentLi && rootEditor.contains(currentLi)) {
          insertHTMLIntoListItem(currentLi, cleanHTML, rootEditor);
        } else {
          document.execCommand('insertHTML', false, cleanHTML);
        }
        normalizeListStructure(rootEditor);
        if (rootEditor) {
          rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    } else if (textItem) {
      textItem.getAsString(text => {
        if (!text) return;
        const trimmed = text.trim();
        const mdLink = trimmed.match(/^\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+|www\.[^\s)]+)\)$/i);
        const isUrl = !/\s/.test(trimmed) && (/^(?:https?:\/\/|mailto:)[^\s/$.?#].[^\s]*$/i.test(trimmed) || /^www\.[a-z0-9-]+\.[a-z0-9-.]+[^\s]*$/i.test(trimmed));

        if (mdLink) {
          let url = mdLink[2];
          if (/^www\./i.test(url)) url = 'https://' + url;
          const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(mdLink[1])}</a>`;
          if (currentLi && rootEditor.contains(currentLi)) {
            insertHTMLIntoListItem(currentLi, anchorHtml, rootEditor);
          } else {
            document.execCommand('insertHTML', false, anchorHtml);
          }
        } else if (isUrl) {
          let url = trimmed;
          if (/^www\./i.test(url)) url = 'https://' + url;
          const selection = window.getSelection();
          const hasSelection = selection && selection.rangeCount > 0 && !selection.isCollapsed && rootEditor.contains(selection.anchorNode);
          if (hasSelection) {
            const selectedText = selection.toString();
            const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(selectedText || url)}</a>`;
            document.execCommand('insertHTML', false, anchorHtml);
          } else {
            const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(url)}</a>`;
            if (currentLi && rootEditor.contains(currentLi)) {
              insertHTMLIntoListItem(currentLi, anchorHtml, rootEditor);
            } else {
              document.execCommand('insertHTML', false, anchorHtml);
            }
          }
        } else {
          if (currentLi && rootEditor.contains(currentLi)) {
            insertTextIntoListItem(currentLi, text, rootEditor);
          } else {
            document.execCommand('insertText', false, text);
          }
        }
        normalizeListStructure(rootEditor);
        if (rootEditor) {
          rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
  } else {
    // Standard textarea: fallback to default plain text paste
    const htmlItem = items.find(i => i.type === 'text/html');
    if (htmlItem && typeof turndownService !== 'undefined') {
      e.preventDefault();
      htmlItem.getAsString(html => {
        let md;
        try { md = turndownService.turndown(html); }
        catch (err) { console.warn('Paste HTML→MD failed', err); return; }
        insertAtCursor(e.target, md);
        if (rootEditor) {
          rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
  }
}

function handleImageDrop(e) {
  const dt = e.dataTransfer;
  if (!dt) return;
  const files = [...(dt.files || [])];
  const imgFile = files.find(f => f.type.startsWith('image/'));
  if (imgFile) {
    e.preventDefault();
    e.stopPropagation();
    
    const rootEditor = _resolveActiveNoteEditor(e);
    const isRich = rootEditor ? (
      (rootEditor.isContentEditable || rootEditor.getAttribute?.('contenteditable') === 'true' || rootEditor.id === 'edit-textarea' || rootEditor.id === 'edit-summary')
      && rootEditor.tagName !== 'TEXTAREA'
    ) : false;
    
    const reader = new FileReader();
    reader.onload = async () => {
      let ext = (imgFile.type.split('/')[1] || 'png').replace('+xml', '');
      const id  = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      let dataUrl = reader.result;
      if (typeof window !== 'undefined' && window.ImageOptimizer?.compressImage) {
        try {
          const optimized = await window.ImageOptimizer.compressImage(dataUrl, 'standard');
          if (optimized && typeof optimized === 'string' && optimized.startsWith('data:image/') && !optimized.startsWith('data:,') && optimized.length > 15) {
            dataUrl = optimized;
            const mimeSub = (dataUrl.match(/^data:image\/([a-zA-Z0-9+]+)/)?.[1] || ext).replace('+xml', '');
            ext = mimeSub === 'jpeg' ? 'jpg' : mimeSub;
          }
        } catch (compErr) {
          console.warn('ImageOptimizer drop compression fallback:', compErr);
        }
      }
      let assetPath = `notes/_assets/${id}.${ext}`;

      // Check if identical image asset already exists to avoid duplicate upload
      const existingAssetPath = _findExistingAssetForDataUrl(rootEditor, dataUrl);
      const alreadyUploaded = !!existingAssetPath || (assetPath && typeof _savedAssetPaths !== 'undefined' && _savedAssetPaths.has(assetPath) && typeof _savedAssetDataUrls !== 'undefined' && _savedAssetDataUrls.get(assetPath) === dataUrl);
      if (existingAssetPath) {
        assetPath = existingAssetPath;
      }
      
      if (typeof _assetDataUrlCache !== 'undefined') {
        _assetDataUrlCache.set(assetPath, dataUrl);
        _assetDataUrlCache.set(`${id}.${ext}`, dataUrl);
        _assetDataUrlCache.set(assetPath.replace(/^notes\//, ''), dataUrl);
      }
      
      if (!alreadyUploaded) {
        try {
          if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeAsset === 'function') {
            await StorageAPI.writeAsset(assetPath, dataUrl);
          } else {
            if (typeof window !== 'undefined' && window.FirebaseSyncService?.saveAsset && window.StorageAPI?.getStorageEngine() === 'firebase') {
              await window.FirebaseSyncService.saveAsset(assetPath, dataUrl);
            }
            if (typeof writeFile === 'function') {
              await writeFile(assetPath, dataUrl);
            }
          }
          if (typeof _savedAssetPaths !== 'undefined') {
            _savedAssetPaths.add(assetPath);
          }
          if (typeof _savedAssetDataUrls !== 'undefined') {
            _savedAssetDataUrls.set(assetPath, dataUrl);
          }
        } catch (err) {
          console.warn('Failed to write dropped image asset:', err);
        }
      }
      
      if (isRich && rootEditor) {
        const img = document.createElement('img');
        img.dataset.id = id;
        img.dataset.assetPath = assetPath;
        img.src = dataUrl;
        img.title = (typeof t === 'function' ? t('editor.imageDblClickFullscreen') : null) || 'Double-click to view fullscreen';
        img.style.maxWidth = '100%';
        img.style.width = '600px';
        img.style.display = 'block';
        img.style.margin = '0.6rem 0';
        
        let inserted = false;
        if (document.caretRangeFromPoint) {
          const range = document.caretRangeFromPoint(e.clientX, e.clientY);
          if (range && rootEditor.contains(range.startContainer)) {
            range.insertNode(img);
            const space = document.createTextNode(' ');
            if (img.parentNode) {
              img.parentNode.insertBefore(space, img.nextSibling);
            }
            inserted = true;
          }
        } else if (document.caretPositionFromPoint) {
          const pos = document.caretPositionFromPoint(e.clientX, e.clientY);
          if (pos && rootEditor.contains(pos.offsetNode)) {
            const range = document.createRange();
            range.setStart(pos.offsetNode, pos.offset);
            range.collapse(true);
            range.insertNode(img);
            const space = document.createTextNode(' ');
            if (img.parentNode) {
              img.parentNode.insertBefore(space, img.nextSibling);
            }
            inserted = true;
          }
        }
        if (!inserted) {
          rootEditor.appendChild(img);
          const space = document.createTextNode(' ');
          rootEditor.appendChild(space);
        }
        try {
          img.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          if (typeof selectEditorImage === 'function') {
            selectEditorImage(img, rootEditor);
          }
        } catch (scrollErr) {}
      } else if (rootEditor && (rootEditor.tagName === 'TEXTAREA' || typeof rootEditor.value === 'string')) {
        const tag = `<img data-id="${id}" data-asset-path="${assetPath}" src="${dataUrl}" style="max-width:100%;width:600px">`;
        insertAtCursor(rootEditor, `\n${tag}\n`);
      }
      if (rootEditor) {
        rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof syncImageStrip === 'function') syncImageStrip();
      toast(t('common.imagePastedResizeHint'));
    };
    reader.readAsDataURL(imgFile);
  }
}


let _tableToolbar = null;

function hideTableToolbar() {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.hideTableToolbar === 'function') {
    overlaysBridge.hideTableToolbar();
  }
  if (_tableToolbar) {
    _tableToolbar.remove();
    _tableToolbar = null;
  }
}

function showTableContextToolbar(cell, table) {
  // If the toolbar is already present, recreate it to ensure fresh references
  hideTableToolbar();

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.showTableToolbar === 'function') {
    const rect = table && typeof table.getBoundingClientRect === 'function'
      ? table.getBoundingClientRect()
      : { top: 80, left: 40 };
    overlaysBridge.showTableToolbar({
      top: Math.max(8, Math.round(rect.top - 42)),
      left: Math.max(8, Math.round(rect.left)),
      onAddRowAbove: () => tableAddRow(cell, 'above'),
      onAddRowBelow: () => tableAddRow(cell, 'below'),
      onDeleteRow: () => tableDeleteRow(cell),
      onAddColLeft: () => tableAddColumn(cell, 'left'),
      onAddColRight: () => tableAddColumn(cell, 'right'),
      onDeleteCol: () => tableDeleteColumn(cell),
      onDeleteTable: async () => {
        const promptText = (typeof t === 'function' ? t('editor.confirmDeleteTable') : '') || 'Are you sure you want to delete this table?';
        if (await showConfirmDialog(promptText, { isDanger: true })) {
          tableDeleteTable(table);
        }
      },
    });
    return;
  }
  
  const toolbar = document.createElement('div');
  toolbar.className = 'table-context-toolbar';
  toolbar.setAttribute('contenteditable', 'false'); // Keep the toolbar itself non-editable
  
  // Row buttons
  const btnAddRowAbove = document.createElement('button');
  btnAddRowAbove.title = (typeof t === 'function' ? t('editor.addRowAboveTooltip') : '') || 'Insert a new table row above the active row';
  btnAddRowAbove.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>${(typeof t === 'function' ? t('editor.addRowAbove') : '') || 'Add Row Above'}</span>`;
  btnAddRowAbove.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableAddRow(cell, 'above');
  });

  const btnAddRowBelow = document.createElement('button');
  btnAddRowBelow.title = (typeof t === 'function' ? t('editor.addRowBelowTooltip') : '') || 'Insert a new table row below the active row';
  btnAddRowBelow.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>${(typeof t === 'function' ? t('editor.addRowBelow') : '') || 'Add Row Below'}</span>`;
  btnAddRowBelow.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableAddRow(cell, 'below');
  });

  const btnDeleteRow = document.createElement('button');
  btnDeleteRow.title = (typeof t === 'function' ? t('editor.deleteRowTooltip') : '') || 'Delete the active table row';
  btnDeleteRow.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> <span>${(typeof t === 'function' ? t('editor.deleteRow') : '') || 'Delete Row'}</span>`;
  btnDeleteRow.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableDeleteRow(cell);
  });

  // Divider
  const sep1 = document.createElement('div');
  sep1.className = 'toolbar-sep';

  // Column buttons
  const btnAddColLeft = document.createElement('button');
  btnAddColLeft.title = (typeof t === 'function' ? t('editor.addColumnLeftTooltip') : '') || 'Insert a new table column to the left of the active cell';
  btnAddColLeft.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>${(typeof t === 'function' ? t('editor.addColumnLeft') : '') || 'Add Col Left'}</span>`;
  btnAddColLeft.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableAddColumn(cell, 'left');
  });

  const btnAddColRight = document.createElement('button');
  btnAddColRight.title = (typeof t === 'function' ? t('editor.addColumnRightTooltip') : '') || 'Insert a new table column to the right of the active cell';
  btnAddColRight.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>${(typeof t === 'function' ? t('editor.addColumnRight') : '') || 'Add Col Right'}</span>`;
  btnAddColRight.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableAddColumn(cell, 'right');
  });

  const btnDeleteCol = document.createElement('button');
  btnDeleteCol.title = (typeof t === 'function' ? t('editor.deleteColumnTooltip') : '') || 'Delete the active table column';
  btnDeleteCol.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> <span>${(typeof t === 'function' ? t('editor.deleteColumn') : '') || 'Delete Col'}</span>`;
  btnDeleteCol.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tableDeleteColumn(cell);
  });

  // Divider 2
  const sep2 = document.createElement('div');
  sep2.className = 'toolbar-sep';

  // Delete Table
  const btnDeleteTable = document.createElement('button');
  btnDeleteTable.className = 'btn-danger';
  btnDeleteTable.title = (typeof t === 'function' ? t('editor.deleteTableTooltip') : '') || 'Delete the entire table';
  btnDeleteTable.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg> <span>${(typeof t === 'function' ? t('editor.deleteTable') : '') || 'Delete Table'}</span>`;
  btnDeleteTable.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const promptText = (typeof t === 'function' ? t('editor.confirmDeleteTable') : '') || 'Are you sure you want to delete this table?';
    if (await showConfirmDialog(promptText, { isDanger: true })) {
      tableDeleteTable(table);
    }
  });

  toolbar.appendChild(btnAddRowAbove);
  toolbar.appendChild(btnAddRowBelow);
  toolbar.appendChild(btnDeleteRow);
  toolbar.appendChild(sep1);
  toolbar.appendChild(btnAddColLeft);
  toolbar.appendChild(btnAddColRight);
  toolbar.appendChild(btnDeleteCol);
  toolbar.appendChild(sep2);
  toolbar.appendChild(btnDeleteTable);

  table.insertAdjacentElement('beforebegin', toolbar);
  _tableToolbar = toolbar;
}

function tableAddRow(cell, position) {
  const row = cell.closest('tr');
  if (!row) return;
  const table = row.closest('table');
  const numCells = row.cells.length;
  const newRow = document.createElement('tr');
  
  const isHeaderRow = row.parentElement && row.parentElement.tagName.toLowerCase() === 'thead';
  for (let i = 0; i < numCells; i++) {
    const isHeaderCell = row.cells[i].tagName.toLowerCase() === 'th';
    const cellTagName = (position === 'above' && isHeaderCell) ? 'th' : 'td';
    const newCell = document.createElement(cellTagName);
    newCell.style.cssText = 'border: 1px solid var(--card-border); padding: 8px;';
    newCell.innerHTML = '<br>';
    newRow.appendChild(newCell);
  }

  if (position === 'above') {
    row.parentNode.insertBefore(newRow, row);
  } else {
    if (isHeaderRow && table) {
      let tbody = table.querySelector('tbody');
      if (!tbody) {
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      row.parentNode.insertBefore(newRow, row.nextSibling);
    }
  }

  // Focus the first new cell
  if (newRow.cells.length > 0) {
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(newRow.cells[0]);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    newRow.cells[0].focus();
  }

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteRow(cell) {
  const row = cell.closest('tr');
  if (!row) return;
  const table = row.closest('table');
  
  hideTableToolbar();
  row.remove();
  
  if (table && table.rows.length === 0) {
    table.remove();
  }
  
  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableAddColumn(cell, position) {
  const row = cell.closest('tr');
  if (!row) return;
  const colIndex = cell.cellIndex;
  const table = cell.closest('table');
  if (!table) return;

  Array.from(table.rows).forEach(r => {
    const sampleCell = r.cells[colIndex] || r.cells[r.cells.length - 1];
    const cellTagName = sampleCell ? sampleCell.tagName.toLowerCase() : 'td';
    
    const newCell = document.createElement(cellTagName);
    newCell.style.cssText = 'border: 1px solid var(--card-border); padding: 8px;';
    newCell.innerHTML = '<br>';
    
    const targetCell = r.cells[colIndex];
    if (targetCell) {
      if (position === 'left') {
        r.insertBefore(newCell, targetCell);
      } else {
        r.insertBefore(newCell, targetCell.nextSibling);
      }
    } else {
      r.appendChild(newCell);
    }
  });

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteColumn(cell) {
  const colIndex = cell.cellIndex;
  const table = cell.closest('table');
  if (!table) return;

  hideTableToolbar();

  Array.from(table.rows).forEach(r => {
    if (r.cells[colIndex]) {
      r.cells[colIndex].remove();
    }
  });

  let isEmpty = true;
  for (let i = 0; i < table.rows.length; i++) {
    if (table.rows[i].cells.length > 0) {
      isEmpty = false;
      break;
    }
  }
  if (isEmpty) {
    table.remove();
  }

  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteTable(table) {
  hideTableToolbar();
  table.remove();
  const ta = document.getElementById('edit-textarea');
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function handleTableContext(e) {
  if (!editMode) return;
  if (e.target.closest('.table-context-toolbar')) return;

  const cell = e.target.closest('td, th');
  if (!cell) {
    hideTableToolbar();
    return;
  }
  const table = cell.closest('table');
  if (!table) {
    hideTableToolbar();
    return;
  }
  showTableContextToolbar(cell, table);
}

let _activeEditorImage = null;
let _activeImageOverlay = null;
let _resizeToolbar = null;
let _imageOverlayRepositionFn = null;
let _activeImageResizeObserver = null;

function hideImageActiveOverlay() {
  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.hideImageOverlay === 'function') {
    overlaysBridge.hideImageOverlay();
  }
  if (_activeImageOverlay) {
    _activeImageOverlay.remove();
    _activeImageOverlay = null;
  }
  if (_resizeToolbar) {
    _resizeToolbar.remove();
    _resizeToolbar = null;
  }
  if (_imageOverlayRepositionFn) {
    if (typeof window !== 'undefined') window.removeEventListener('resize', _imageOverlayRepositionFn);
    if (typeof document !== 'undefined') document.removeEventListener('scroll', _imageOverlayRepositionFn, true);
    _imageOverlayRepositionFn = null;
  }
  if (_activeImageResizeObserver) {
    _activeImageResizeObserver.disconnect();
    _activeImageResizeObserver = null;
  }
  if (_activeEditorImage) {
    _activeEditorImage.classList.remove('editor-img-selected');
    _activeEditorImage = null;
  }
}
window.hideImageActiveOverlay = hideImageActiveOverlay;

function hideResizeToolbar() {
  hideImageActiveOverlay();
}
window.hideResizeToolbar = hideResizeToolbar;

function selectEditorImage(imgEl, editorEl) {
  if (!imgEl) {
    hideImageActiveOverlay();
    return;
  }
  
  hideImageActiveOverlay();
  _activeEditorImage = imgEl;
  imgEl.classList.add('editor-img-selected');
  
  if (!imgEl.dataset.id) {
    imgEl.dataset.id = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  }
  if (!imgEl.title) {
    imgEl.title = (typeof t === 'function' ? t('editor.imageDblClickFullscreen') : null) || 'Double-click to view fullscreen';
  }
  
  const targetEditor = editorEl || imgEl.closest('#edit-textarea, #edit-summary, [contenteditable="true"]') || document.getElementById('edit-textarea');

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryNoteEditorOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.showImageOverlay === 'function') {
    const getHasCaption = () => Boolean(
      imgEl.closest('.note-image-figure')?.querySelector('.note-image-caption')?.textContent?.trim() ||
      imgEl.nextElementSibling?.classList.contains('note-image-caption')
    );

    const computeCoords = () => {
      const rect = imgEl.getBoundingClientRect();
      const scrollX = window.scrollX || document.documentElement.scrollLeft || 0;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const captionEl = imgEl.closest('.note-image-figure')?.querySelector('.note-image-caption')
        || (imgEl.nextElementSibling?.classList.contains('note-image-caption') ? imgEl.nextElementSibling : null);
      let bottomY = rect.bottom;
      if (captionEl && captionEl.getBoundingClientRect) {
        const capRect = captionEl.getBoundingClientRect();
        if (capRect.bottom > bottomY) bottomY = capRect.bottom;
      }
      const widthPx = parseInt(imgEl.style.width, 10) || Math.round(rect.width) || 600;
      return {
        rect,
        widthPx,
        overlayTop: rect.top + scrollY,
        overlayLeft: rect.left + scrollX,
        overlayWidth: rect.width,
        overlayHeight: rect.height,
        toolbarTop: bottomY + scrollY + 8,
        toolbarLeft: rect.left + scrollX,
      };
    };

    const updateReactOverlayPosition = () => {
      if (!imgEl || !imgEl.isConnected) {
        hideImageActiveOverlay();
        return;
      }
      const coords = computeCoords();
      if (coords.rect.width === 0 || coords.rect.height === 0) {
        if (typeof window !== 'undefined' && window.getComputedStyle && window.getComputedStyle(imgEl).display === 'none') {
          hideImageActiveOverlay();
          return;
        }
        overlaysBridge.updateImageOverlay({ visible: false });
        return;
      }
      overlaysBridge.updateImageOverlay({
        visible: true,
        overlayTop: coords.overlayTop,
        overlayLeft: coords.overlayLeft,
        overlayWidth: coords.overlayWidth,
        overlayHeight: coords.overlayHeight,
        toolbarTop: coords.toolbarTop,
        toolbarLeft: coords.toolbarLeft,
        widthPx: coords.widthPx,
        quality: imgEl.dataset.quality || 'standard',
        hasCaption: getHasCaption(),
      });
    };

    const applyWidthReact = (w) => {
      const clamped = Math.max(60, Math.min(1400, parseInt(w, 10) || 600));
      imgEl.style.width = `${clamped}px`;
      imgEl.style.maxWidth = '100%';
      imgEl.style.height = 'auto';
      const figure = imgEl.closest('.note-image-figure');
      if (figure) {
        figure.style.width = `${clamped}px`;
        figure.style.maxWidth = '100%';
      }
      updateReactOverlayPosition();
      if (targetEditor) {
        targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    const handleDeleteImage = () => {
      hideImageActiveOverlay();
      const figure = imgEl.closest('.note-image-figure');
      if (figure) {
        figure.remove();
      } else {
        imgEl.remove();
      }
      if (targetEditor) {
        targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof syncImageStrip === 'function') syncImageStrip();
    };

    const initial = computeCoords();
    const initialHidden = initial.rect.width === 0 || initial.rect.height === 0;
    overlaysBridge.showImageOverlay({
      visible: !initialHidden,
      overlayTop: initial.overlayTop,
      overlayLeft: initial.overlayLeft,
      overlayWidth: initial.overlayWidth,
      overlayHeight: initial.overlayHeight,
      toolbarTop: initial.toolbarTop,
      toolbarLeft: initial.toolbarLeft,
      widthPx: initial.widthPx,
      quality: imgEl.dataset.quality || 'standard',
      hasCaption: getHasCaption(),
      onApplyWidth: applyWidthReact,
      onPresetPercent: (pct) => {
        const parentW = targetEditor ? targetEditor.getBoundingClientRect().width : 700;
        const targetW = Math.round((parentW - 20) * (pct / 100));
        applyWidthReact(targetW);
      },
      onToggleCaption: () => {
        toggleOrFocusImageCaption(imgEl, targetEditor);
        updateReactOverlayPosition();
      },
      onChangeQuality: async (q) => {
        imgEl.dataset.quality = q;
        overlaysBridge.updateImageOverlay({ quality: q });
        if (typeof window !== 'undefined' && window.ImageOptimizer?.compressImage) {
          try {
            const newSrc = await window.ImageOptimizer.compressImage(imgEl, q);
            if (newSrc && (newSrc.startsWith('data:') || newSrc.startsWith('http') || newSrc.startsWith('blob:'))) {
              imgEl.src = newSrc;
              const currentAssetPath = imgEl.dataset.assetPath;
              if (currentAssetPath) {
                if (typeof _savedAssetPaths !== 'undefined' && _savedAssetPaths) {
                  _savedAssetPaths.delete(currentAssetPath);
                }
                if (typeof _savedAssetDataUrls !== 'undefined' && _savedAssetDataUrls) {
                  _savedAssetDataUrls.delete(currentAssetPath);
                }
              }
              if (targetEditor) {
                targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
              }
              updateReactOverlayPosition();
              if (typeof toast === 'function') {
                toast((typeof t === 'function' ? t('editor.imageQualityApplied') : 'Image quality updated') + ': ' + q);
              }
            }
          } catch (err) {
            console.warn('Failed to change image quality:', err);
          }
        }
      },
      onDelete: handleDeleteImage,
      onCornerMouseDown: (pos, startX, startY) => {
        const rect = imgEl.getBoundingClientRect();
        const startWidth = rect.width;
        const startHeight = rect.height;
        const onMouseMove = (moveEvent) => {
          const dx = moveEvent.clientX - startX;
          const dy = moveEvent.clientY - startY;
          let newWidth = startWidth;
          if (pos === 'se') {
            const scale = Math.abs(dx) >= Math.abs(dy) ? (startWidth + dx) / startWidth : (startHeight + dy) / startHeight;
            newWidth = startWidth * scale;
          } else if (pos === 'sw') {
            const scale = Math.abs(dx) >= Math.abs(dy) ? (startWidth - dx) / startWidth : (startHeight + dy) / startHeight;
            newWidth = startWidth * scale;
          } else if (pos === 'ne') {
            const scale = Math.abs(dx) >= Math.abs(dy) ? (startWidth + dx) / startWidth : (startHeight - dy) / startHeight;
            newWidth = startWidth * scale;
          } else if (pos === 'nw') {
            const scale = Math.abs(dx) >= Math.abs(dy) ? (startWidth - dx) / startWidth : (startHeight - dy) / startHeight;
            newWidth = startWidth * scale;
          }
          const minW = 60;
          const maxW = Math.max(minW, (targetEditor ? targetEditor.getBoundingClientRect().width : 1200) - 10);
          newWidth = Math.max(minW, Math.min(maxW, Math.round(newWidth)));
          imgEl.style.width = `${newWidth}px`;
          imgEl.style.maxWidth = '100%';
          imgEl.style.height = 'auto';
          const figure = imgEl.closest('.note-image-figure');
          if (figure) {
            figure.style.width = `${newWidth}px`;
            figure.style.maxWidth = '100%';
          }
          updateReactOverlayPosition();
        };
        const onMouseUp = () => {
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mouseup', onMouseUp);
          if (targetEditor) {
            targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (typeof syncImageStrip === 'function') syncImageStrip();
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
      },
    });

    if (!imgEl.complete || imgEl.naturalWidth === 0) {
      imgEl.addEventListener('load', () => updateReactOverlayPosition(), { once: true });
      imgEl.addEventListener('error', () => hideImageActiveOverlay(), { once: true });
    }
    if (typeof ResizeObserver !== 'undefined') {
      if (_activeImageResizeObserver) {
        _activeImageResizeObserver.disconnect();
      }
      _activeImageResizeObserver = new ResizeObserver(() => {
        updateReactOverlayPosition();
      });
      _activeImageResizeObserver.observe(imgEl);
      if (imgEl.parentElement) {
        _activeImageResizeObserver.observe(imgEl.parentElement);
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => updateReactOverlayPosition());
    }
    setTimeout(() => updateReactOverlayPosition(), 50);
    setTimeout(() => updateReactOverlayPosition(), 200);
    _imageOverlayRepositionFn = () => updateReactOverlayPosition();
    window.addEventListener('resize', _imageOverlayRepositionFn);
    document.addEventListener('scroll', _imageOverlayRepositionFn, true);
    return;
  }

  // Create overlay for 4 corners and delete button
  const overlay = document.createElement('div');
  overlay.className = 'editor-img-active-overlay';
  overlay.style.display = 'none';
  
  // 1. Top-right 'x' delete button
  const delBtn = document.createElement('button');
  delBtn.className = 'editor-img-delete-btn';
  delBtn.type = 'button';
  delBtn.title = (typeof t === 'function' ? t('editor.removeImage') : null) || 'Remove image';
  delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  delBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    hideImageActiveOverlay();
    const figure = imgEl.closest('.note-image-figure');
    if (figure) {
      figure.remove();
    } else {
      imgEl.remove();
    }
    if (targetEditor) {
      targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
  });
  overlay.appendChild(delBtn);
  
  // 2. Four corner resize handles
  const corners = ['nw', 'ne', 'sw', 'se'];
  corners.forEach(pos => {
    const handle = document.createElement('div');
    handle.className = `editor-img-handle ${pos}`;
    handle.dataset.corner = pos;
    handle.title = (typeof t === 'function' ? t('editor.dragResizeTooltip') : null) || 'Drag corner to resize (maintains aspect ratio)';
    
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handle.classList.add('dragging');
      
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = imgEl.getBoundingClientRect();
      const startWidth = rect.width;
      const startHeight = rect.height;
      
      // Maintain aspect ratio constant
      const naturalW = imgEl.naturalWidth || startWidth;
      const naturalH = imgEl.naturalHeight || startHeight;
      const aspectRatio = (naturalW && naturalH) ? (naturalW / naturalH) : (startWidth / (startHeight || 1));
      
      const onMouseMove = (moveEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        
        let newWidth = startWidth;
        if (pos === 'se') {
          const scaleX = (startWidth + dx) / startWidth;
          const scaleY = (startHeight + dy) / startHeight;
          const scale = Math.abs(dx) >= Math.abs(dy) ? scaleX : scaleY;
          newWidth = startWidth * scale;
        } else if (pos === 'sw') {
          const scaleX = (startWidth - dx) / startWidth;
          const scaleY = (startHeight + dy) / startHeight;
          const scale = Math.abs(dx) >= Math.abs(dy) ? scaleX : scaleY;
          newWidth = startWidth * scale;
        } else if (pos === 'ne') {
          const scaleX = (startWidth + dx) / startWidth;
          const scaleY = (startHeight - dy) / startHeight;
          const scale = Math.abs(dx) >= Math.abs(dy) ? scaleX : scaleY;
          newWidth = startWidth * scale;
        } else if (pos === 'nw') {
          const scaleX = (startWidth - dx) / startWidth;
          const scaleY = (startHeight - dy) / startHeight;
          const scale = Math.abs(dx) >= Math.abs(dy) ? scaleX : scaleY;
          newWidth = startWidth * scale;
        }
        
        const minW = 60;
        const maxW = Math.max(minW, (targetEditor ? targetEditor.getBoundingClientRect().width : 1200) - 10);
        newWidth = Math.max(minW, Math.min(maxW, Math.round(newWidth)));
        
        imgEl.style.width = `${newWidth}px`;
        imgEl.style.maxWidth = '100%';
        imgEl.style.height = 'auto';
        const figure = imgEl.closest('.note-image-figure');
        if (figure) {
          figure.style.width = `${newWidth}px`;
          figure.style.maxWidth = '100%';
        }
        
        updateOverlayPosition();
        updateToolbarInputs(newWidth);
      };
      
      const onMouseUp = () => {
        handle.classList.remove('dragging');
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        
        if (targetEditor) {
          targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (typeof syncImageStrip === 'function') syncImageStrip();
      };
      
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
    
    overlay.appendChild(handle);
  });
  
  // 3. Controls toolbar positioned BELOW the image
  const currentW = parseInt(imgEl.style.width) || Math.round(imgEl.getBoundingClientRect().width) || 600;
  const currentQuality = imgEl.dataset.quality || 'standard';
  const hasCaption = Boolean(
    imgEl.closest('.note-image-figure')?.querySelector('.note-image-caption')?.textContent?.trim() ||
    imgEl.nextElementSibling?.classList.contains('note-image-caption')
  );
  const toolbar = document.createElement('div');
  toolbar.className = 'img-resize-toolbar';
  toolbar.style.display = 'none';
  toolbar.innerHTML = `
    <span style="font-weight:500;">${escH(typeof t === 'function' ? t('common.width') : 'Width')}</span>
    <input type="range" id="img-width-range" name="img-width-range" min="80" max="1200" step="10" value="${currentW}" title="${escA(typeof t === 'function' ? t('common.width') : 'Width')}">
    <input type="number" id="img-width-number" name="img-width-number" min="80" max="1200" value="${currentW}" title="${escA(typeof t === 'function' ? t('common.width') : 'Width')}"> px
    <button type="button" class="img-preset-btn" data-preset="25" title="25% width">25%</button>
    <button type="button" class="img-preset-btn" data-preset="50" title="50% width">50%</button>
    <button type="button" class="img-preset-btn" data-preset="75" title="75% width">75%</button>
    <button type="button" class="img-preset-btn" data-preset="100" title="100% width">100%</button>
    <button type="button" class="img-caption-btn ${hasCaption ? 'active' : ''}" title="${escA(typeof t === 'function' ? t('editor.imageCaptionTooltip') : 'Add or edit image caption')}">💬 ${escH(typeof t === 'function' ? t('editor.imageCaption') : 'Caption')}</button>
    <span style="font-weight:500;margin-left:6px;">${escH(typeof t === 'function' ? t('editor.imageQuality') : 'Quality')}:</span>
    <button type="button" class="img-quality-btn ${currentQuality === 'standard' ? 'active' : ''}" data-quality="standard" title="${escA(typeof t === 'function' ? t('editor.imageQualityStandardTooltip') : 'Compress to standard 1080p WebP (85% quality)')}">${escH(typeof t === 'function' ? t('editor.qualityStandard') : 'Standard')}</button>
    <button type="button" class="img-quality-btn ${currentQuality === 'high' ? 'active' : ''}" data-quality="high" title="${escA(typeof t === 'function' ? t('editor.imageQualityHighTooltip') : 'Compress to high quality 4K WebP (95% quality)')}">${escH(typeof t === 'function' ? t('editor.qualityHigh') : 'High (4K)')}</button>
    <button type="button" class="img-quality-btn ${currentQuality === 'original' ? 'active' : ''}" data-quality="original" title="${escA(typeof t === 'function' ? t('editor.imageQualityOriginalTooltip') : 'Keep uncompressed original image')}">${escH(typeof t === 'function' ? t('editor.qualityOriginal') : 'Original')}</button>
    <button type="button" class="img-delete-toolbar-btn" title="${escA(typeof t === 'function' ? t('editor.removeImage') : 'Remove image')}">✕ ${escH(typeof t === 'function' ? t('common.delete') : 'Delete')}</button>
  `;
  
  const rangeInput = toolbar.querySelector('input[type=range]');
  const numInput = toolbar.querySelector('input[type=number]');
  
  const applyWidth = (w) => {
    const clamped = Math.max(60, Math.min(1400, parseInt(w) || 600));
    imgEl.style.width = `${clamped}px`;
    imgEl.style.maxWidth = '100%';
    imgEl.style.height = 'auto';
    const figure = imgEl.closest('.note-image-figure');
    if (figure) {
      figure.style.width = `${clamped}px`;
      figure.style.maxWidth = '100%';
    }
    rangeInput.value = clamped;
    numInput.value = clamped;
    updateOverlayPosition();
    if (targetEditor) {
      targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  
  rangeInput.addEventListener('input', () => applyWidth(rangeInput.value));
  numInput.addEventListener('input', () => applyWidth(numInput.value));
  
  toolbar.querySelectorAll('.img-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const pct = parseInt(btn.dataset.preset) || 100;
      const parentW = targetEditor ? targetEditor.getBoundingClientRect().width : 700;
      const targetW = Math.round((parentW - 20) * (pct / 100));
      applyWidth(targetW);
    });
  });

  toolbar.querySelector('.img-caption-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleOrFocusImageCaption(imgEl, targetEditor);
  });

  toolbar.querySelectorAll('.img-quality-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const q = btn.dataset.quality;
      toolbar.querySelectorAll('.img-quality-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      imgEl.dataset.quality = q;
      if (typeof window !== 'undefined' && window.ImageOptimizer?.compressImage) {
        try {
          const newSrc = await window.ImageOptimizer.compressImage(imgEl, q);
          if (newSrc && (newSrc.startsWith('data:') || newSrc.startsWith('http') || newSrc.startsWith('blob:'))) {
            imgEl.src = newSrc;
            const currentAssetPath = imgEl.dataset.assetPath;
            if (currentAssetPath) {
              if (typeof _savedAssetPaths !== 'undefined' && _savedAssetPaths) {
                _savedAssetPaths.delete(currentAssetPath);
              }
              if (typeof _savedAssetDataUrls !== 'undefined' && _savedAssetDataUrls) {
                _savedAssetDataUrls.delete(currentAssetPath);
              }
            }
            if (targetEditor) {
              targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
            }
            updateOverlayPosition();
            if (typeof toast === 'function') {
              toast((typeof t === 'function' ? t('editor.imageQualityApplied') : 'Image quality updated') + ': ' + q);
            }
          }
        } catch (err) {
          console.warn('Failed to change image quality:', err);
        }
      }
    });
  });
  
  toolbar.querySelector('.img-delete-toolbar-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    hideImageActiveOverlay();
    const figure = imgEl.closest('.note-image-figure');
    if (figure) {
      figure.remove();
    } else {
      imgEl.remove();
    }
    if (targetEditor) {
      targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
  });
  
  function updateToolbarInputs(w) {
    if (rangeInput) rangeInput.value = w;
    if (numInput) numInput.value = w;
  }
  
  function updateOverlayPosition() {
    if (!imgEl || !imgEl.isConnected) {
      hideImageActiveOverlay();
      return;
    }
    const rect = imgEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      if (typeof window !== 'undefined' && window.getComputedStyle && window.getComputedStyle(imgEl).display === 'none') {
        hideImageActiveOverlay();
        return;
      }
      overlay.style.display = 'none';
      toolbar.style.display = 'none';
      return;
    }
    const scrollX = window.scrollX || document.documentElement.scrollLeft;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    
    overlay.style.top = `${rect.top + scrollY}px`;
    overlay.style.left = `${rect.left + scrollX}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;
    overlay.style.display = 'block';
    
    // Position toolbar directly below image and its caption (if present)
    const captionEl = imgEl.closest('.note-image-figure')?.querySelector('.note-image-caption')
      || (imgEl.nextElementSibling?.classList.contains('note-image-caption') ? imgEl.nextElementSibling : null);
    let bottomY = rect.bottom;
    if (captionEl && captionEl.getBoundingClientRect) {
      const capRect = captionEl.getBoundingClientRect();
      if (capRect.bottom > bottomY) {
        bottomY = capRect.bottom;
      }
    }
    toolbar.style.position = 'absolute';
    toolbar.style.top = `${bottomY + scrollY + 8}px`;
    toolbar.style.left = `${rect.left + scrollX}px`;
    toolbar.style.display = 'inline-flex';
  }
  
  document.body.appendChild(overlay);
  document.body.appendChild(toolbar);
  _activeImageOverlay = overlay;
  _resizeToolbar = toolbar;
  
  updateOverlayPosition();

  // If image is still loading or unmeasured, attach load/error listeners and schedule retries
  if (!imgEl.complete || imgEl.naturalWidth === 0) {
    imgEl.addEventListener('load', () => updateOverlayPosition(), { once: true });
    imgEl.addEventListener('error', () => hideImageActiveOverlay(), { once: true });
  }

  if (typeof ResizeObserver !== 'undefined') {
    if (_activeImageResizeObserver) {
      _activeImageResizeObserver.disconnect();
    }
    _activeImageResizeObserver = new ResizeObserver(() => {
      updateOverlayPosition();
    });
    _activeImageResizeObserver.observe(imgEl);
    if (imgEl.parentElement) {
      _activeImageResizeObserver.observe(imgEl.parentElement);
    }
  }

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => updateOverlayPosition());
  }
  setTimeout(() => updateOverlayPosition(), 50);
  setTimeout(() => updateOverlayPosition(), 200);
  
  _imageOverlayRepositionFn = () => updateOverlayPosition();
  window.addEventListener('resize', _imageOverlayRepositionFn);
  document.addEventListener('scroll', _imageOverlayRepositionFn, true);
}
window.selectEditorImage = selectEditorImage;

function _attachCaptionKeydownHandler(caption, editor) {
  if (!caption || caption._hasCaptionHandler) return;
  caption._hasCaptionHandler = true;
  caption.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const figure = caption.closest('.note-image-figure') || caption;
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      if (figure.parentNode) {
        if (figure.nextSibling) {
          figure.parentNode.insertBefore(p, figure.nextSibling);
        } else {
          figure.parentNode.appendChild(p);
        }
      }
      if (typeof window.getSelection === 'function' && document.createRange) {
        const sel = window.getSelection();
        const range = document.createRange();
        range.setStart(p, 0);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      p.focus();
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.key === 'Backspace' && (!caption.textContent || caption.textContent.trim() === '')) {
      e.preventDefault();
      caption.remove();
      if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof hideImageActiveOverlay === 'function') hideImageActiveOverlay();
    }
  });
  caption.addEventListener('input', () => {
    if (editor) editor.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function toggleOrFocusImageCaption(imgEl, targetEditor) {
  if (!imgEl) return null;
  const editor = targetEditor || imgEl.closest('#edit-textarea, #edit-summary, [contenteditable="true"]') || document.getElementById('edit-textarea');
  let figure = imgEl.closest('.note-image-figure');
  let caption = figure ? figure.querySelector('.note-image-caption') : null;

  if (!figure) {
    figure = document.createElement('figure');
    figure.className = 'note-image-figure';
    if (imgEl.style.width) {
      figure.style.width = imgEl.style.width;
      figure.style.maxWidth = '100%';
    }
    const parent = imgEl.parentNode;
    if (parent && parent.tagName === 'P' && parent.childNodes.length === 1) {
      parent.parentNode.insertBefore(figure, parent);
      figure.appendChild(imgEl);
      parent.remove();
    } else if (parent) {
      parent.insertBefore(figure, imgEl);
      figure.appendChild(imgEl);
    }
  }

  if (!caption) {
    caption = document.createElement('figcaption');
    caption.className = 'note-image-caption';
    caption.setAttribute('contenteditable', 'true');
    caption.setAttribute('data-placeholder', (typeof t === 'function' ? t('editor.imageCaptionPlaceholder') : null) || 'Add image caption...');
    figure.appendChild(caption);
  }

  _attachCaptionKeydownHandler(caption, editor);

  hideImageActiveOverlay();
  caption.focus();

  if (typeof window.getSelection === 'function' && document.createRange) {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(caption);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  if (editor) {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return caption;
}
window.toggleOrFocusImageCaption = toggleOrFocusImageCaption;

function showImageResizeToolbar(imgEl, textareaEl) {
  selectEditorImage(imgEl, textareaEl);
}
window.showImageResizeToolbar = showImageResizeToolbar;

function applyImageResize(textarea, imgId, width) {
  if (!imgId) return;
  const isRich = textarea?.contentEditable === 'true';
  const newStyle = `style="max-width:100%;width:${width}px"`;
  
  if (isRich && textarea) {
    const imgEl = textarea.querySelector(`img[data-id="${imgId}"]`);
    if (imgEl) {
      imgEl.style.width = width + 'px';
      imgEl.style.maxWidth = '100%';
      imgEl.style.height = 'auto';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  
  for (const token in _imgTokenMap) {
    if (!Object.prototype.hasOwnProperty.call(_imgTokenMap, token)) continue;
    if (!_imgTokenMap[token].includes(`data-id="${imgId}"`)) continue;
    let updated = _imgTokenMap[token].replace(/style="[^"]*"/, newStyle);
    if (updated === _imgTokenMap[token]) {
      updated = _imgTokenMap[token].replace(/(\/?>)/, ` ${newStyle}$1`);
    }
    _imgTokenMap[token] = updated;
    textarea?.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  
  if (textarea && typeof textarea.value === 'string') {
    let updated = textarea.value.replace(
      new RegExp(`(<img[^>]*data-id="${imgId}"[^>]*)style="[^"]*"([^>]*>)`, 'i'),
      `$1${newStyle}$2`
    );
    if (updated === textarea.value) {
      updated = textarea.value.replace(
        new RegExp(`(<img[^>]*data-id="${imgId}")([^>]*>)`, 'i'),
        `$1 ${newStyle}$2`
      );
    }
    textarea.value = updated;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
window.applyImageResize = applyImageResize;

function handleImageClickForResize(e) {
  if (!editMode) return;
  const img = e.target.closest('img');
  if (!img) {
    // If clicking outside an active overlay/toolbar, dismiss
    if (!e.target.closest('.editor-img-active-overlay, .img-resize-toolbar, .edit-img-thumb')) {
      hideImageActiveOverlay();
    }
    return;
  }
  // Ignore clicks on strip thumbnails (they have their own locator click handler)
  if (img.closest('#overlay-images-strip, .edit-img-strip')) return;
  
  e.preventDefault();
  const editorEl = img.closest('#edit-textarea, #edit-summary, [contenteditable="true"]') || document.getElementById('edit-textarea');
  selectEditorImage(img, editorEl);
}
window.handleImageClickForResize = handleImageClickForResize;

// Global dismiss listeners
document.addEventListener('click', (e) => {
  if (!_activeEditorImage) return;
  if (e.target.closest('.editor-img-active-overlay, .img-resize-toolbar, .edit-img-thumb') || e.target === _activeEditorImage) {
    return;
  }
  hideImageActiveOverlay();
});

function _handleCopyEditorImage(e, img) {
  if (!img) return;
  const src = img.src || '';
  const assetPath = img.dataset?.assetPath || img.getAttribute?.('data-asset-path') || '';
  const style = img.getAttribute?.('style') || 'max-width:100%;width:600px;display:block;margin:0.6rem 0;';
  const alt = img.getAttribute?.('alt') || '';

  let dataUrl = src;
  if (typeof _assetDataUrlCache !== 'undefined' && (!src.startsWith('data:') || src.includes('_assets/'))) {
    dataUrl = _assetDataUrlCache.get(assetPath) || _assetDataUrlCache.get(src) || _assetDataUrlCache.get(assetPath.replace(/^notes\//, '')) || src;
  }

  const cleanTag = `<img data-asset-path="${escA(assetPath)}" src="${escA(dataUrl)}" alt="${escA(alt)}" style="${escA(style)}">`;

  const cd = e?.clipboardData || (typeof window !== 'undefined' && window.clipboardData) || null;
  if (cd && typeof cd.setData === 'function') {
    cd.setData('text/html', cleanTag);
    cd.setData('text/plain', dataUrl);
    if (typeof e?.preventDefault === 'function') {
      e.preventDefault();
    }
  }

  if (typeof toast === 'function') {
    toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
  }
}
if (typeof window !== 'undefined') {
  window._handleCopyEditorImage = _handleCopyEditorImage;
  window._copyEditorImageToClipboard = _copyEditorImageToClipboard;
}

async function _copyEditorImageToClipboard(img) {
  if (!img) return;
  const src = img.src || '';
  const assetPath = img.dataset?.assetPath || img.getAttribute?.('data-asset-path') || '';
  const style = img.getAttribute?.('style') || 'max-width:100%;width:600px;display:block;margin:0.6rem 0;';
  const alt = img.getAttribute?.('alt') || '';

  let dataUrl = src;
  if (typeof _assetDataUrlCache !== 'undefined' && (!src.startsWith('data:') || src.includes('_assets/'))) {
    dataUrl = _assetDataUrlCache.get(assetPath) || _assetDataUrlCache.get(src) || _assetDataUrlCache.get(assetPath.replace(/^notes\//, '')) || src;
  }

  const cleanTag = `<img data-asset-path="${escA(assetPath)}" src="${escA(dataUrl)}" alt="${escA(alt)}" style="${escA(style)}">`;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.write) {
      const items = {
        'text/html': new Blob([cleanTag], { type: 'text/html' }),
        'text/plain': new Blob([dataUrl], { type: 'text/plain' })
      };
      if (dataUrl && dataUrl.startsWith('data:image/')) {
        try {
          const parts = dataUrl.split(',');
          const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
          const bstr = atob(parts[1]);
          let n = bstr.length;
          const u8arr = new Uint8Array(n);
          while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
          }
          const blob = new Blob([u8arr], { type: mime });
          if (mime === 'image/png') {
            items['image/png'] = blob;
          }
        } catch (_) {}
      }
      await navigator.clipboard.write([new ClipboardItem(items)]);
      if (typeof toast === 'function') {
        toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
      }
      return;
    }
  } catch (_) {}

  try {
    const listener = (evt) => {
      evt.clipboardData.setData('text/html', cleanTag);
      evt.clipboardData.setData('text/plain', dataUrl);
      evt.preventDefault();
    };
    document.addEventListener('copy', listener, { once: true });
    document.execCommand('copy');
    if (typeof toast === 'function') {
      toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
    }
  } catch (_) {}
}

document.addEventListener('copy', (e) => {
  if (_activeEditorImage) {
    _handleCopyEditorImage(e, _activeEditorImage);
  }
});

document.addEventListener('cut', (e) => {
  if (_activeEditorImage) {
    _handleCopyEditorImage(e, _activeEditorImage);
    const img = _activeEditorImage;
    const parentEditor = img.closest('#edit-textarea, #edit-summary, [contenteditable="true"]');
    hideImageActiveOverlay();
    img.remove();
    if (parentEditor) {
      parentEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
  }
});

document.addEventListener('keydown', (e) => {
  if (!_activeEditorImage) return;
  if (e.target && e.target.closest && e.target.closest('.img-resize-toolbar, .editor-img-active-overlay')) return;
  if (e.key === 'Escape') {
    hideImageActiveOverlay();
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && !document.activeElement?.isContentEditable && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
    const img = _activeEditorImage;
    const parentEditor = img.closest('#edit-textarea, #edit-summary, [contenteditable="true"]');
    hideImageActiveOverlay();
    img.remove();
    if (parentEditor) {
      parentEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'c' || e.key === 'C')) {
    _copyEditorImageToClipboard(_activeEditorImage);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'x' || e.key === 'X') && !document.activeElement?.isContentEditable && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
    _copyEditorImageToClipboard(_activeEditorImage);
    const img = _activeEditorImage;
    const parentEditor = img.closest('#edit-textarea, #edit-summary, [contenteditable="true"]');
    hideImageActiveOverlay();
    img.remove();
    if (parentEditor) {
      parentEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
    return;
  }
  const isModifierOnly = /^(Shift|Control|Alt|Meta|CapsLock|NumLock|ScrollLock)$/.test(e.key);
  if (!isModifierOnly) {
    hideImageActiveOverlay();
  }
});

document.addEventListener('beforeinput', (e) => {
  if (!_activeEditorImage) return;
  if (e.target && e.target.closest && e.target.closest('.img-resize-toolbar, .editor-img-active-overlay')) return;
  hideImageActiveOverlay();
});

// Preview, textarea, and summary click/scroll bindings are registered via bindNoteEditorDomEvents() below.

// ═══ Note Image Fullscreen Lightbox ═══
function openNoteImageLightbox(src, maybeCaption = '') {
  if (!src) return;
  const dialog = document.getElementById('note-image-lightbox');
  const img = document.getElementById('note-image-lightbox-img');
  if (!dialog || !img) return;

  if (typeof hideImageActiveOverlay === 'function') {
    hideImageActiveOverlay();
  }

  img.src = src;

  let captionEl = dialog.querySelector('.note-image-lightbox-caption');
  if (!captionEl) {
    captionEl = document.createElement('div');
    captionEl.className = 'note-image-lightbox-caption';
    captionEl.style.cssText = 'color: #e2e8f0; font-size: 0.95rem; font-style: italic; text-align: center; margin-top: 10px; max-width: 90vw; padding: 0 10px;';
    const container = dialog.querySelector('.note-image-lightbox-container');
    if (container) container.appendChild(captionEl);
  }
  captionEl.textContent = maybeCaption || '';
  captionEl.style.display = maybeCaption ? 'block' : 'none';

  _initNoteImageLightbox(dialog);

  try {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.style.display = 'flex';
    }
  } catch (_) {
    dialog.setAttribute('open', '');
    dialog.style.display = 'flex';
  }
}
window.openNoteImageLightbox = openNoteImageLightbox;

function closeNoteImageLightbox() {
  const dialog = document.getElementById('note-image-lightbox');
  const img = document.getElementById('note-image-lightbox-img');
  if (!dialog) return;

  try {
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      dialog.style.display = 'none';
    }
  } catch (_) {
    dialog.removeAttribute('open');
    dialog.style.display = 'none';
  }
  if (img) img.src = '';
  const captionEl = dialog.querySelector('.note-image-lightbox-caption');
  if (captionEl) captionEl.style.display = 'none';
}
window.closeNoteImageLightbox = closeNoteImageLightbox;

function _initNoteImageLightbox(dialog) {
  if (!dialog || dialog._lightboxInit) return;
  dialog._lightboxInit = true;

  // Fallback light-dismiss for browsers without native closedby support
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      closeNoteImageLightbox();
      return;
    }
    const container = dialog.querySelector('.note-image-lightbox-container');
    if (container) {
      const rect = container.getBoundingClientRect();
      const inContent = (
        rect.top <= event.clientY &&
        event.clientY <= rect.bottom &&
        rect.left <= event.clientX &&
        event.clientX <= rect.right
      );
      if (!inContent) closeNoteImageLightbox();
    }
  });
}

// Global double-click on any note image to open in fullscreen lightbox
document.addEventListener('dblclick', (e) => {
  const img = e.target.closest('img');
  if (!img) return;
  if (img.closest('#note-image-lightbox')) {
    closeNoteImageLightbox();
    return;
  }
  if (img.closest('#edit-textarea, #edit-summary, #nested-note-body, #overlay-images-strip, .edit-img-strip, .note-view-body, .fl-note-card-body, .note-editor-rich, #note-edit-overlay, .nested-note-overlay')) {
    e.preventDefault();
    e.stopPropagation();
    const caption = img.closest('.note-image-figure')?.querySelector('.note-image-caption')?.textContent?.trim() || img.alt || '';
    openNoteImageLightbox(img.src, caption);
  }
});
