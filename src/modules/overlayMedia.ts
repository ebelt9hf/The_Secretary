import { getClipboard } from '../services/dialogWindows';
import { isElement } from '../services/nodes';
import { editorDocument, editorWindow, listenInNoteDocuments, perNote } from '../services/noteSessions';
import { bindLiveGlobals } from './liveGlobals';
import { noteEditorOverlaysStoreBridge } from '../store/noteEditorOverlaysStore';
import { sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import { keepRemoteImages } from '../services/remoteImages';
import {
  addImages, dropImages, isImageInline, isRichEditor, placeCaretAfterImage, rangeInEditor, setImageInline,
} from './noteEditor/insertImages';
import {
  handleTableContext, hideTableToolbar, onlyTableIn, pasteTable, rowsFromText, showTableContextToolbar, tableAddColumn,
  tableAddRow, tableDeleteColumn, tableDeleteRow, tableDeleteTable, tableFromRows,
} from './noteEditor/tables';
import { closestMarker } from './noteEditor/noteMarkers';
import { insertTextInCode } from './noteEditor/textBlocks';
import { pasteHtml, pasteText } from './noteEditor/pasteContent';
import { renewCopiedTasks } from './noteEditor/pastedHtml';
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
declare function sanitizePastedHTML(html: string): string;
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
  if (ct && ct !== window && ct !== document && isElement(ct)) {
    if (ct.isContentEditable || ct.getAttribute?.('contenteditable') === 'true' || ct.id === 'edit-textarea' || ct.id === 'edit-summary' || ct.id === 'nn-content' || ct.tagName === 'TEXTAREA') {
      return ct;
    }
  }
  const active = editorDocument().activeElement;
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
  if (summaryEl && editorDocument().activeElement === summaryEl) return summaryEl;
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
  const isRich = isRichEditor(rootEditor);

  // Priority 1: pictures. A picture copied from a web page comes with its HTML and is only one.
  // Excel and other programs add a picture of the copied cells or text, which is not meant.
  const imageItems = items.filter(i => i.type.startsWith('image/'));
  const pastedText = imageItems.length ? new DOMParser().parseFromString(sanitizeUntrustedHtml(e.clipboardData?.getData?.('text/html')), 'text/html').body : null;
  if (imageItems.length && !(isRich && (pastedText?.textContent || '').trim())) {
    e.preventDefault();
    const files = imageItems.map(i => i.getAsFile()).filter((file): file is File => !!file);
    const onlyOne = items.some(i => i.type === 'text/html');
    void addImages(onlyOne ? files.slice(0, 1) : files, rootEditor, rangeInEditor(rootEditor));
    return;
  }

  // Priority 2: Text / HTML paste sanitation for rich editor
  if (isRich && rootEditor) {
    e.preventDefault();
    const htmlItem = items.find(i => i.type === 'text/html');
    const textItem = items.find(i => i.type === 'text/plain');

    const selLive = editorWindow().getSelection();
    const codeBlock = selLive?.anchorNode ? (selLive.anchorNode.nodeType === Node.TEXT_NODE ? selLive.anchorNode.parentElement : selLive.anchorNode as Element)?.closest<HTMLElement>('pre') : null;
    if (codeBlock && rootEditor.contains(codeBlock) && textItem) {
      textItem.getAsString((text: string) => {
        insertTextInCode(codeBlock, text.replace(/\r\n?/g, '\n'));
        rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
      });
      return;
    }
    // The summary has no tables, so the cells are kept apart by lines
    const pasteRows = (table: HTMLTableElement): void => {
      if (rootEditor.id !== 'edit-summary') {
        pasteTable(rootEditor, table);
        return;
      }
      const lines = Array.from(table.rows).map(row => Array.from(row.cells).map(cell => (cell.textContent || '').trim()).join(' | '));
      editorDocument().execCommand('insertHTML', false, lines.map(escH).join('<br>'));
      rootEditor.dispatchEvent(new Event('input', { bubbles: true }));
    };

    if (htmlItem) {
      htmlItem.getAsString((html: string) => {
        const cleanHTML = renewCopiedTasks(sanitizePastedHTML(html), rootEditor);
        const table = onlyTableIn(cleanHTML);
        if (table && !closestMarker(selLive?.anchorNode || null)) {
          pasteRows(table);
          return;
        }
        pasteHtml(rootEditor, cleanHTML);
        // The browser leaves the parts of the line around pasted paragraphs, also if they are empty
        rootEditor.querySelectorAll('p:empty').forEach(p => p.remove());
        normalizeListStructure(rootEditor);
        if (/note-math/.test(cleanHTML) && typeof window.renderLatexInElement === 'function') window.renderLatexInElement(rootEditor);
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
        const rows = rowsFromText(text);
        if (rows && !closestMarker(selLive?.anchorNode || null)) {
          pasteRows(tableFromRows(rows));
          return;
        }
        const trimmed = text.trim();
        const mdLink = trimmed.match(/^\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+|www\.[^\s)]+)\)$/i);
        const isUrl = !/\s/.test(trimmed) && (/^(?:https?:\/\/|mailto:)[^\s/$.?#].[^\s]*$/i.test(trimmed) || /^www\.[a-z0-9-]+\.[a-z0-9-.]+[^\s]*$/i.test(trimmed));

        if (mdLink) {
          let url = mdLink[2];
          if (/^www\./i.test(url)) url = 'https://' + url;
          const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(mdLink[1])}</a>`;
          editorDocument().execCommand('insertHTML', false, anchorHtml);
        } else if (isUrl) {
          let url = trimmed;
          if (/^www\./i.test(url)) url = 'https://' + url;
          const selection = editorWindow().getSelection();
          const hasSelection = selection && selection.rangeCount > 0 && !selection.isCollapsed && rootEditor.contains(selection.anchorNode);
          if (hasSelection) {
            const selectedText = selection.toString();
            const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(selectedText || url)}</a>`;
            editorDocument().execCommand('insertHTML', false, anchorHtml);
          } else {
            const anchorHtml = `<a href="${escA(url)}" target="_blank" rel="noopener noreferrer">${escH(url)}</a>`;
            editorDocument().execCommand('insertHTML', false, anchorHtml);
          }
        } else {
          pasteText(rootEditor, text);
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
      const targetTa = (e.target as Element | null)?.tagName === 'TEXTAREA' ? (e.target as HTMLTextAreaElement) : null;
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
  if (e.dataTransfer) dropImages(e, _resolveActiveNoteEditor(e));
}

/** The selected picture of each open note. */
const selectedImages = perNote(() => ({
  image: null as HTMLImageElement | null,
  reposition: null as (() => void) | null,
  resizeObserver: null as ResizeObserver | null,
}));

function hideImageActiveOverlay(): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  overlaysBridge?.hideImageOverlay?.();
  const selected = selectedImages.get();
  if (selected.reposition) {
    editorWindow().removeEventListener('resize', selected.reposition);
    editorDocument().removeEventListener('scroll', selected.reposition, true);
    selected.reposition = null;
  }
  selected.resizeObserver?.disconnect();
  selected.resizeObserver = null;
  // Notes saved by earlier versions can still hold the class
  editorDocument().querySelectorAll('.editor-img-selected').forEach(img => img.classList.remove('editor-img-selected'));
  selectedImages.get().image = null;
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
  selectedImages.get().image = imgEl;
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
      const scrollX = editorWindow().scrollX || editorDocument().documentElement.scrollLeft || 0;
      const scrollY = editorWindow().scrollY || editorDocument().documentElement.scrollTop || 0;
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
        isInline: isImageInline(imgEl),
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

    let widthOnOwnLine = 600;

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
      isInline: isImageInline(imgEl),
      onApplyWidth: applyWidthReact,
      onPresetPercent: (pct: number) => {
        const parentW = targetEditor ? targetEditor.getBoundingClientRect().width : 700;
        const targetW = Math.round((parentW - 20) * (pct / 100));
        applyWidthReact(targetW);
      },
      onToggleInline: () => {
        const inline = !isImageInline(imgEl);
        setImageInline(imgEl, inline);
        // At its full width the picture would leave no room for text beside it
        if (inline) widthOnOwnLine = imgEl.getBoundingClientRect().width || 600;
        applyWidthReact(inline ? Math.min(widthOnOwnLine, 160) : widthOnOwnLine);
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
          editorWindow().removeEventListener('mousemove', onMouseMove);
          editorWindow().removeEventListener('mouseup', onMouseUp);
          if (targetEditor) {
            targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (typeof syncImageStrip === 'function') syncImageStrip();
        };
        editorWindow().addEventListener('mousemove', onMouseMove);
        editorWindow().addEventListener('mouseup', onMouseUp);
      },
    });

    if (!imgEl.complete || imgEl.naturalWidth === 0) {
      imgEl.addEventListener('load', () => updateReactOverlayPosition(), { once: true });
      imgEl.addEventListener('error', () => hideImageActiveOverlay(), { once: true });
    }
    if (typeof ResizeObserver !== 'undefined') {
      selectedImages.get().resizeObserver?.disconnect();
      const observer = new ResizeObserver(() => {
        updateReactOverlayPosition();
      });
      selectedImages.get().resizeObserver = observer;
      observer.observe(imgEl);
      if (imgEl.parentElement) {
        observer.observe(imgEl.parentElement);
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => updateReactOverlayPosition());
    }
    setTimeout(() => updateReactOverlayPosition(), 50);
    setTimeout(() => updateReactOverlayPosition(), 200);
    const reposition = (): void => updateReactOverlayPosition();
    selectedImages.get().reposition = reposition;
    editorWindow().addEventListener('resize', reposition);
    editorDocument().addEventListener('scroll', reposition, true);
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
      const li = figure.closest('li');
      const p = document.createElement(li ? 'li' : 'p');
      p.innerHTML = '<br>';
      if (li) {
        // In a list the next line is the next item. Sub-items stay below the caret.
        p.append(...Array.from(li.children).filter(child => /^(UL|OL)$/.test(child.tagName)));
        li.after(p);
      } else if (figure.parentNode) {
        if (figure.nextSibling) {
          figure.parentNode.insertBefore(p, figure.nextSibling);
        } else {
          figure.parentNode.appendChild(p);
        }
      }
      if (typeof window.getSelection === 'function' && editorDocument().createRange) {
        const sel = editorWindow().getSelection();
        const range = editorDocument().createRange();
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
    setImageInline(imgEl, false);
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

  if (typeof window.getSelection === 'function' && editorDocument().createRange) {
    const sel = editorWindow().getSelection();
    const range = editorDocument().createRange();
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

  placeCaretAfterImage(img, editorEl);
}
omWin().handleImageClickForResize = handleImageClickForResize;

// Global dismiss listeners
listenInNoteDocuments('click', (e: MouseEvent) => {
  if (!selectedImages.get().image) return;
  const target = e.target as Element | null;
  if (target?.closest('.editor-img-active-overlay, .img-resize-toolbar, .edit-img-thumb') || target === selectedImages.get().image) {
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
    if (getClipboard()?.write) {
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
      await getClipboard().write([new ClipboardItem(items)]);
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
    editorDocument().addEventListener('copy', listener, { once: true });
    editorDocument().execCommand('copy');
    if (typeof toast === 'function') {
      toast((typeof t === 'function' ? t('share.copiedSuccess') : null) || 'Copied to clipboard!');
    }
  } catch {}
}

listenInNoteDocuments('copy', (e: ClipboardEvent) => {
  if (selectedImages.get().image) {
    _handleCopyEditorImage(e, selectedImages.get().image);
  }
});

listenInNoteDocuments('cut', (e: ClipboardEvent) => {
  const img = selectedImages.get().image;
  if (img) {
    _handleCopyEditorImage(e, img);
    const parentEditor = img.closest('#edit-textarea, #edit-summary, [contenteditable="true"]');
    hideImageActiveOverlay();
    img.remove();
    if (parentEditor) {
      parentEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof syncImageStrip === 'function') syncImageStrip();
  }
});

listenInNoteDocuments('keydown', (e: KeyboardEvent) => {
  const img = selectedImages.get().image;
  if (!img) return;
  const target = e.target as Element | null;
  if (target && target.closest && target.closest('.img-resize-toolbar, .editor-img-active-overlay')) return;
  if (e.key === 'Escape') {
    hideImageActiveOverlay();
    return;
  }
  const activeEl = editorDocument().activeElement as HTMLElement | null;
  if ((e.key === 'Delete' || e.key === 'Backspace') && !activeEl?.isContentEditable && activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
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
    void _copyEditorImageToClipboard(img);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'x' || e.key === 'X') && !activeEl?.isContentEditable && activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
    void _copyEditorImageToClipboard(img);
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

listenInNoteDocuments('beforeinput', (e: Event) => {
  if (!selectedImages.get().image) return;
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
listenInNoteDocuments('dblclick', (e: MouseEvent) => {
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
  selectedImages.get().image = null;
  selectedImages.get().reposition = null;
  selectedImages.get().resizeObserver = null;
  bindLiveGlobals([
    ['_activeEditorImage', () => selectedImages.get().image, (v) => { selectedImages.get().image = v as HTMLImageElement | null; }],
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
