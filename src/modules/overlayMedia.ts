import { bindLiveGlobals } from './liveGlobals';
import { noteEditorOverlaysStoreBridge } from '../store/noteEditorOverlaysStore';
import { keepRemoteImages } from '../services/remoteImages';
import { newNoteDraftRepository } from '../store/ui/newNoteDraftRepository';
import {
  getContainerElement,
  getMainEditorElement,
  getSummaryEditorElement,
} from '../store/noteEditorHostStore';

type NoteEditorElement = HTMLElement & { value?: string };

interface OverlayMediaWindow {
  ImageOptimizer?: {
    compressImage?: (input: string | HTMLImageElement, quality: string) => Promise<string>;
  };
  FirebaseSyncService?: {
    saveAsset?: (assetPath: string, dataUrl: string) => Promise<void>;
  };
  StorageAPI?: {
    getStorageEngine?: () => string;
  };
  clipboardData?: DataTransfer | null;
  _findExistingAssetForDataUrl?: typeof _findExistingAssetForDataUrl;
  hideImageActiveOverlay?: typeof hideImageActiveOverlay;
  hideResizeToolbar?: typeof hideResizeToolbar;
  selectEditorImage?: typeof selectEditorImage;
  toggleOrFocusImageCaption?: typeof toggleOrFocusImageCaption;
  showImageResizeToolbar?: typeof showImageResizeToolbar;
  applyImageResize?: typeof applyImageResize;
  handleImageClickForResize?: typeof handleImageClickForResize;
  _handleCopyEditorImage?: typeof _handleCopyEditorImage;
  _copyEditorImageToClipboard?: typeof _copyEditorImageToClipboard;
  openNoteImageLightbox?: typeof openNoteImageLightbox;
  closeNoteImageLightbox?: typeof closeNoteImageLightbox;
}

const omWin = (): OverlayMediaWindow => window as unknown as OverlayMediaWindow;

declare const _assetDataUrlCache: Map<string, string>;
declare const _savedAssetPaths: Set<string>;
declare const _savedAssetDataUrls: Map<string, string>;
declare const _imgTokenMap: Record<string, string>;
declare const editMode: boolean;
declare const StorageAPI: {
  writeAsset?: (assetPath: string, dataUrl: string) => Promise<void>;
  getStorageEngine?: () => string;
};
declare const turndownService: {
  turndown: (html: string) => string;
};

declare function writeFile(path: string, content: string): Promise<void>;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escA(s: string): string;
declare function escH(s: string): string;
declare function syncImageStrip(): void;
declare function resolveLiFromBoundary(node: Node, offset: number): HTMLLIElement | null;
declare function sanitizePastedHTML(html: string): string;
declare function insertHTMLIntoListItem(li: HTMLLIElement, html: string, editor: HTMLElement): void;
declare function insertTextIntoListItem(li: HTMLLIElement, text: string, editor: HTMLElement): void;
declare function normalizeListStructure(editor: HTMLElement): void;
declare function showConfirmDialog(message: string, opts?: { isDanger?: boolean }): Promise<boolean>;

// Extracted companion module from js/app-overlay.js (lines 6250-7789)
// ═══ Image paste + resize ═══
function insertAtCursor(textarea: HTMLTextAreaElement, text: string): void {
  const s = textarea.selectionStart, e = textarea.selectionEnd;
  textarea.value = textarea.value.substring(0, s) + text + textarea.value.substring(e);
  textarea.selectionStart = textarea.selectionEnd = s + text.length;
  if (textarea.id === 'nn-content') newNoteDraftRepository.set('content', textarea.value);
}

function _resolveActiveNoteEditor(e?: Event | null): NoteEditorElement | null {
  const ct = e?.currentTarget as NoteEditorElement | Window | Document | null | undefined;
  if (ct && ct !== window && ct !== document && ct instanceof HTMLElement) {
    if (ct.isContentEditable || ct.getAttribute?.('contenteditable') === 'true' || ct.id === 'edit-textarea' || ct.id === 'edit-summary' || ct.id === 'nn-content' || ct.tagName === 'TEXTAREA') {
      return ct;
    }
  }
  const active = document.activeElement;
  if (active) {
    const direct = active.closest?.<NoteEditorElement>('#edit-summary, #nn-content, #edit-textarea, [contenteditable="true"], textarea');
    if (direct) return direct;
  }
  const target = e?.target as Element | null | undefined;
  if (target && target.closest) {
    const direct = target.closest<NoteEditorElement>('#edit-summary, #nn-content, #edit-textarea, [contenteditable="true"], textarea');
    if (direct) return direct;
  }
  const summaryEl = getSummaryEditorElement();
  if (summaryEl && document.activeElement === summaryEl) return summaryEl;
  return getMainEditorElement() || (getContainerElement('nn-content') as NoteEditorElement | null) || summaryEl;
}

function _findExistingAssetForDataUrl(editorEl: NoteEditorElement | null, dataUrl: string): string | null {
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
  omWin()._findExistingAssetForDataUrl = _findExistingAssetForDataUrl;
}

function _findDuplicateImageInEditor(editorEl: NoteEditorElement | null, dataUrl: string): HTMLImageElement | boolean | null {
  if (!editorEl || !dataUrl) return null;
  if (editorEl.tagName === 'TEXTAREA' || typeof editorEl.value === 'string') {
    const val = editorEl.value || '';
    if (val.includes(dataUrl)) return true;
    if (typeof _assetDataUrlCache !== 'undefined') {
      for (const [path, cachedUrl] of _assetDataUrlCache.entries()) {
        if (cachedUrl === dataUrl && val.includes(path)) return true;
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

function handleImagePaste(e: ClipboardEvent & { _secretaryPasteHandled?: boolean }): void {
  if (!e || e._secretaryPasteHandled) return;
  e._secretaryPasteHandled = true;

  const items = [...(e.clipboardData?.items || [])];

  const rootEditor = _resolveActiveNoteEditor(e);
  const isRich = rootEditor ? (
    (rootEditor.isContentEditable || rootEditor.getAttribute?.('contenteditable') === 'true' || rootEditor.id === 'edit-textarea' || rootEditor.id === 'edit-summary')
    && rootEditor.tagName !== 'TEXTAREA'
  ) : false;

  // Synchronously capture cursor range before async FileReader read
  let savedRange: Range | null = null;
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
      if (typeof reader.result !== 'string') return;
      let ext = (file.type.split('/')[1] || 'png').replace('+xml', '');
      const id  = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      let dataUrl = reader.result;
      const optimizer = omWin().ImageOptimizer;
      if (typeof window !== 'undefined' && optimizer?.compressImage) {
        try {
          const optimized = await optimizer.compressImage(dataUrl, 'standard');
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
            if (typeof window !== 'undefined' && omWin().FirebaseSyncService?.saveAsset && omWin().StorageAPI?.getStorageEngine?.() === 'firebase') {
              await omWin().FirebaseSyncService?.saveAsset?.(assetPath, dataUrl);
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
          } catch {}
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
            } catch {}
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
        } catch {}
      } else if (rootEditor && rootEditor instanceof HTMLTextAreaElement) {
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
  if (isRich && rootEditor) {
    e.preventDefault();
    const htmlItem = items.find(i => i.type === 'text/html');
    const textItem = items.find(i => i.type === 'text/plain');

    const selLive = window.getSelection();
    let currentLi: HTMLLIElement | null = null;
    if (selLive && selLive.rangeCount > 0) {
      const node = selLive.getRangeAt(0).startContainer;
      currentLi = resolveLiFromBoundary(node, selLive.getRangeAt(0).startOffset);
    }

    if (htmlItem) {
      htmlItem.getAsString((html: string) => {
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
        void keepRemoteImages(rootEditor).then((missing) => {
          if (missing) toast(t('editor.imageOnlyLinked'), true);
        });
      });
    } else if (textItem) {
      textItem.getAsString((text: string) => {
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
      const targetTa = e.target instanceof HTMLTextAreaElement ? e.target : null;
      htmlItem.getAsString((html: string) => {
        let md: string;
        try { md = turndownService.turndown(html); }
        catch (err) { console.warn('Paste HTML→MD failed', err); return; }
        if (targetTa) insertAtCursor(targetTa, md);
        if (rootEditor) {
          rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
  }
}

function handleImageDrop(e: DragEvent): void {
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
      if (typeof reader.result !== 'string') return;
      let ext = (imgFile.type.split('/')[1] || 'png').replace('+xml', '');
      const id  = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      let dataUrl = reader.result;
      const optimizer = omWin().ImageOptimizer;
      if (typeof window !== 'undefined' && optimizer?.compressImage) {
        try {
          const optimized = await optimizer.compressImage(dataUrl, 'standard');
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
            if (typeof window !== 'undefined' && omWin().FirebaseSyncService?.saveAsset && omWin().StorageAPI?.getStorageEngine?.() === 'firebase') {
              await omWin().FirebaseSyncService?.saveAsset?.(assetPath, dataUrl);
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
        const docAny = document as Document & {
          caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
        };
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
        } else if (docAny.caretPositionFromPoint) {
          const pos = docAny.caretPositionFromPoint(e.clientX, e.clientY);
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
        } catch {}
      } else if (rootEditor && rootEditor instanceof HTMLTextAreaElement) {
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


function hideTableToolbar(): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  overlaysBridge?.hideTableToolbar?.();
}

function showTableContextToolbar(cell: HTMLTableCellElement, table: HTMLTableElement): void {
  // If the toolbar is already present, recreate it to ensure fresh references
  hideTableToolbar();

  const overlaysBridge = noteEditorOverlaysStoreBridge;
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
  }
}

function tableAddRow(cell: HTMLTableCellElement, position: 'above' | 'below'): void {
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
    row.parentNode?.insertBefore(newRow, row);
  } else {
    if (isHeaderRow && table) {
      let tbody = table.querySelector('tbody');
      if (!tbody) {
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      row.parentNode?.insertBefore(newRow, row.nextSibling);
    }
  }

  // Focus the first new cell
  if (newRow.cells.length > 0) {
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(newRow.cells[0]);
    range.collapse(true);
    sel?.removeAllRanges();
    sel?.addRange(range);
    newRow.cells[0].focus();
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteRow(cell: HTMLTableCellElement): void {
  const row = cell.closest('tr');
  if (!row) return;
  const table = row.closest('table');

  hideTableToolbar();
  row.remove();

  if (table && table.rows.length === 0) {
    table.remove();
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableAddColumn(cell: HTMLTableCellElement, position: 'left' | 'right'): void {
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

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteColumn(cell: HTMLTableCellElement): void {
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

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function tableDeleteTable(table: HTMLTableElement): void {
  hideTableToolbar();
  table.remove();
  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function handleTableContext(e: Event): void {
  if (!editMode) return;
  const target = e.target as Element | null;
  if (!target || target.closest('.table-context-toolbar')) return;

  const cell = target.closest<HTMLTableCellElement>('td, th');
  if (!cell) {
    hideTableToolbar();
    return;
  }
  const table = cell.closest<HTMLTableElement>('table');
  if (!table) {
    hideTableToolbar();
    return;
  }
  showTableContextToolbar(cell, table);
}

let _activeEditorImage: HTMLImageElement | null = null;
let _imageOverlayRepositionFn: (() => void) | null = null;
let _activeImageResizeObserver: ResizeObserver | null = null;

function hideImageActiveOverlay(): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  overlaysBridge?.hideImageOverlay?.();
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
omWin().hideImageActiveOverlay = hideImageActiveOverlay;

function hideResizeToolbar(): void {
  hideImageActiveOverlay();
}
omWin().hideResizeToolbar = hideResizeToolbar;

function selectEditorImage(imgEl: HTMLImageElement | null, editorEl?: NoteEditorElement | null): void {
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

  const targetEditor = editorEl || imgEl.closest<HTMLElement>('#edit-textarea, #edit-summary, [contenteditable="true"]') || getMainEditorElement();

  const overlaysBridge = noteEditorOverlaysStoreBridge;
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

    const applyWidthReact = (w: number | string) => {
      const clamped = Math.max(60, Math.min(1400, parseInt(String(w), 10) || 600));
      imgEl.style.width = `${clamped}px`;
      imgEl.style.maxWidth = '100%';
      imgEl.style.height = 'auto';
      const figure = imgEl.closest<HTMLElement>('.note-image-figure');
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
      onPresetPercent: (pct: number) => {
        const parentW = targetEditor ? targetEditor.getBoundingClientRect().width : 700;
        const targetW = Math.round((parentW - 20) * (pct / 100));
        applyWidthReact(targetW);
      },
      onToggleCaption: () => {
        toggleOrFocusImageCaption(imgEl, targetEditor);
        updateReactOverlayPosition();
      },
      onChangeQuality: async (q: string) => {
        imgEl.dataset.quality = q;
        overlaysBridge.updateImageOverlay({ quality: q });
        const optimizer = omWin().ImageOptimizer;
        if (typeof window !== 'undefined' && optimizer?.compressImage) {
          try {
            const newSrc = await optimizer.compressImage(imgEl, q);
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
      onCornerMouseDown: (pos: 'nw' | 'ne' | 'sw' | 'se', startX: number, startY: number) => {
        const rect = imgEl.getBoundingClientRect();
        const startWidth = rect.width;
        const startHeight = rect.height;
        const onMouseMove = (moveEvent: MouseEvent) => {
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
          const figure = imgEl.closest<HTMLElement>('.note-image-figure');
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
  }
}
omWin().selectEditorImage = selectEditorImage;

function _attachCaptionKeydownHandler(
  caption: (HTMLElement & { _hasCaptionHandler?: boolean }) | null,
  editor: NoteEditorElement | null,
): void {
  if (!caption || caption._hasCaptionHandler) return;
  caption._hasCaptionHandler = true;
  caption.addEventListener('keydown', (e: KeyboardEvent) => {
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
        sel?.removeAllRanges();
        sel?.addRange(range);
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

function toggleOrFocusImageCaption(imgEl: HTMLImageElement | null, targetEditor?: NoteEditorElement | null): HTMLElement | null {
  if (!imgEl) return null;
  const editor = targetEditor || imgEl.closest<HTMLElement>('#edit-textarea, #edit-summary, [contenteditable="true"]') || getMainEditorElement();
  let figure = imgEl.closest<HTMLElement>('.note-image-figure');
  let caption = figure ? figure.querySelector<HTMLElement>('.note-image-caption') : null;

  if (!figure) {
    figure = document.createElement('figure');
    figure.className = 'note-image-figure';
    if (imgEl.style.width) {
      figure.style.width = imgEl.style.width;
      figure.style.maxWidth = '100%';
    }
    const parent = imgEl.parentNode as HTMLElement | null;
    if (parent && parent.tagName === 'P' && parent.childNodes.length === 1) {
      parent.parentNode?.insertBefore(figure, parent);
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
    sel?.removeAllRanges();
    sel?.addRange(range);
  }

  if (editor) {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return caption;
}
omWin().toggleOrFocusImageCaption = toggleOrFocusImageCaption;

function showImageResizeToolbar(imgEl: HTMLImageElement | null, textareaEl?: NoteEditorElement | null): void {
  selectEditorImage(imgEl, textareaEl);
}
omWin().showImageResizeToolbar = showImageResizeToolbar;

function applyImageResize(textarea: NoteEditorElement | null, imgId: string, width: number): void {
  if (!imgId) return;
  const isRich = textarea?.contentEditable === 'true';
  const newStyle = `style="max-width:100%;width:${width}px"`;

  if (isRich && textarea) {
    const imgEl = textarea.querySelector<HTMLImageElement>(`img[data-id="${imgId}"]`);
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
omWin().applyImageResize = applyImageResize;

function handleImageClickForResize(e: Event): void {
  if (!editMode) return;
  const target = e.target as Element | null;
  const img = target?.closest('img');
  if (!img) {
    // If clicking outside an active overlay/toolbar, dismiss
    if (!target?.closest('.editor-img-active-overlay, .img-resize-toolbar, .edit-img-thumb')) {
      hideImageActiveOverlay();
    }
    return;
  }
  // Ignore clicks on strip thumbnails (they have their own locator click handler)
  if (img.closest('#overlay-images-strip, .edit-img-strip')) return;

  e.preventDefault();
  const editorEl = img.closest<HTMLElement>('#edit-textarea, #edit-summary, [contenteditable="true"]') || getMainEditorElement();
  selectEditorImage(img, editorEl);
}
omWin().handleImageClickForResize = handleImageClickForResize;

// Global dismiss listeners
document.addEventListener('click', (e: MouseEvent) => {
  if (!_activeEditorImage) return;
  const target = e.target as Element | null;
  if (target?.closest('.editor-img-active-overlay, .img-resize-toolbar, .edit-img-thumb') || target === _activeEditorImage) {
    return;
  }
  hideImageActiveOverlay();
});

function _handleCopyEditorImage(e: ClipboardEvent | null, img: HTMLImageElement | null): void {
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

  const cd = e?.clipboardData || (typeof window !== 'undefined' ? omWin().clipboardData : null) || null;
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
  omWin()._handleCopyEditorImage = _handleCopyEditorImage;
  omWin()._copyEditorImageToClipboard = _copyEditorImageToClipboard;
}

async function _copyEditorImageToClipboard(img: HTMLImageElement | null): Promise<void> {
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
      const items: Record<string, Blob> = {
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
        } catch {}
      }
      await navigator.clipboard.write([new ClipboardItem(items)]);
      if (typeof toast === 'function') {
        toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
      }
      return;
    }
  } catch {}

  try {
    const listener = (evt: ClipboardEvent) => {
      evt.clipboardData?.setData('text/html', cleanTag);
      evt.clipboardData?.setData('text/plain', dataUrl);
      evt.preventDefault();
    };
    document.addEventListener('copy', listener, { once: true });
    document.execCommand('copy');
    if (typeof toast === 'function') {
      toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
    }
  } catch {}
}

document.addEventListener('copy', (e: ClipboardEvent) => {
  if (_activeEditorImage) {
    _handleCopyEditorImage(e, _activeEditorImage);
  }
});

document.addEventListener('cut', (e: ClipboardEvent) => {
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

document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (!_activeEditorImage) return;
  const target = e.target as Element | null;
  if (target && target.closest && target.closest('.img-resize-toolbar, .editor-img-active-overlay')) return;
  if (e.key === 'Escape') {
    hideImageActiveOverlay();
    return;
  }
  const activeEl = document.activeElement as HTMLElement | null;
  if ((e.key === 'Delete' || e.key === 'Backspace') && !activeEl?.isContentEditable && activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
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
    void _copyEditorImageToClipboard(_activeEditorImage);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'x' || e.key === 'X') && !activeEl?.isContentEditable && activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
    void _copyEditorImageToClipboard(_activeEditorImage);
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

document.addEventListener('beforeinput', (e: Event) => {
  if (!_activeEditorImage) return;
  const target = e.target as Element | null;
  if (target && target.closest && target.closest('.img-resize-toolbar, .editor-img-active-overlay')) return;
  hideImageActiveOverlay();
});

// Preview, textarea, and summary click/scroll bindings are registered via bindNoteEditorDomEvents() below.

// ═══ Note Image Fullscreen Lightbox ═══
function openNoteImageLightbox(src: string, maybeCaption = ''): void {
  if (!src) return;
  const dialog = getContainerElement('note-image-lightbox') as (HTMLDialogElement & { _lightboxInit?: boolean }) | null;
  const img = getContainerElement('note-image-lightbox-img') as HTMLImageElement | null;
  if (!dialog || !img) return;

  if (typeof hideImageActiveOverlay === 'function') {
    hideImageActiveOverlay();
  }

  img.src = src;

  let captionEl = dialog.querySelector<HTMLElement>('.note-image-lightbox-caption');
  if (!captionEl) {
    captionEl = document.createElement('div');
    captionEl.className = 'note-image-lightbox-caption';
    captionEl.style.cssText = 'color: #e2e8f0; font-size: var(--font-size-body); font-style: italic; text-align: center; margin-top: 10px; max-width: 90vw; padding: 0 10px;';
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
  } catch {
    dialog.setAttribute('open', '');
    dialog.style.display = 'flex';
  }
}
omWin().openNoteImageLightbox = openNoteImageLightbox;

function closeNoteImageLightbox(): void {
  const dialog = getContainerElement('note-image-lightbox') as HTMLDialogElement | null;
  const img = getContainerElement('note-image-lightbox-img') as HTMLImageElement | null;
  if (!dialog) return;

  try {
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      dialog.style.display = 'none';
    }
  } catch {
    dialog.removeAttribute('open');
    dialog.style.display = 'none';
  }
  if (img) img.src = '';
  const captionEl = dialog.querySelector<HTMLElement>('.note-image-lightbox-caption');
  if (captionEl) captionEl.style.display = 'none';
}
omWin().closeNoteImageLightbox = closeNoteImageLightbox;

function _initNoteImageLightbox(dialog: (HTMLDialogElement & { _lightboxInit?: boolean }) | null): void {
  if (!dialog || dialog._lightboxInit) return;
  dialog._lightboxInit = true;

  // Fallback light-dismiss for browsers without native closedby support
  dialog.addEventListener('click', (event: MouseEvent) => {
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
document.addEventListener('dblclick', (e: MouseEvent) => {
  const target = e.target as Element | null;
  const img = target?.closest('img');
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


export function installOverlayMediaModule(): void {
  _activeEditorImage = null;
  _imageOverlayRepositionFn = null;
  _activeImageResizeObserver = null;
  bindLiveGlobals([
    ['_activeEditorImage', () => _activeEditorImage, (v) => { _activeEditorImage = v as HTMLImageElement | null; }],
  ]);
  const g: Record<string, unknown> = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : (globalThis as unknown as Record<string, unknown>);
  const exportsObj: Record<string, unknown> = {
    insertAtCursor,
    _resolveActiveNoteEditor,
    _findExistingAssetForDataUrl,
    _findDuplicateImageInEditor,
    handleImagePaste,
    handleImageDrop,
    hideTableToolbar,
    showTableContextToolbar,
    tableAddRow,
    tableDeleteRow,
    tableAddColumn,
    tableDeleteColumn,
    tableDeleteTable,
    handleTableContext,
    hideImageActiveOverlay,
    hideResizeToolbar,
    selectEditorImage,
    _attachCaptionKeydownHandler,
    toggleOrFocusImageCaption,
    showImageResizeToolbar,
    applyImageResize,
    handleImageClickForResize,
    _handleCopyEditorImage,
    _copyEditorImageToClipboard,
    openNoteImageLightbox,
    closeNoteImageLightbox,
    _initNoteImageLightbox
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
