// The small pictures above the text.
import {
  getMainEditorElement, getNoteEditContainerElement, getSummaryEditorElement, noteEditorStoreBridge,
} from '../../store/noteEditorHostStore';
import type { NoteImageStripItem } from '../../types/secretary';
import { editorState } from './state';

declare const _imgTokenMap: Record<string, string>;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escA(s: string | null | undefined): string;
declare function hideImageActiveOverlay(): void;
declare function selectEditorImage(img: HTMLImageElement, editorEl?: HTMLElement): void;

export function _findNoteImageInElement(container: Element | null, item: NoteImageStripItem | null): HTMLImageElement | null {
  if (!container || !item) return null;
  if (item.id) {
    const byId = container.querySelector<HTMLImageElement>(`img[data-id="${item.id}"]`);
    if (byId) return byId;
  }
  if (item.assetPath) {
    const byAsset = container.querySelector<HTMLImageElement>(`img[data-asset-path="${item.assetPath}"]`);
    if (byAsset) return byAsset;
  }
  return Array.from(container.querySelectorAll<HTMLImageElement>('img')).find(
    img => img.src === item.src || img.getAttribute('src') === item.src
  ) || null;
}

export function focusNoteImageFromStrip(item: NoteImageStripItem | null): void {
  if (!item || !item.src) return;
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  let targetImg: HTMLImageElement | null = null;
  let targetEditor: HTMLElement | null = null;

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

export function removeNoteImageFromStrip(item: NoteImageStripItem | null): void {
  if (!item || !item.src) return;
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  let targetImg: HTMLImageElement | null = null;
  let targetEditor: HTMLElement | null = null;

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
    const taArea = ta as unknown as HTMLTextAreaElement | null;
    if (ta && taArea && typeof taArea.value === 'string') {
      const escapedSrc = item.src.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`<img[^>]*(${item.id ? `data-id="${item.id}"|` : ''}src="${escapedSrc}")[^>]*>`, 'g');
      taArea.value = taArea.value.replace(regex, '');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  editorState._lastImageStripSignature = null;
  syncImageStrip();
}

if (typeof window !== 'undefined') {
  window.focusNoteImageFromStrip = focusNoteImageFromStrip;
  window.removeNoteImageFromStrip = removeNoteImageFromStrip;
}

export function syncImageStrip(): void {
  const noteEdit = getNoteEditContainerElement();
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  if (!noteEdit && !ta && !sum) return;

  // Clean up any legacy strip outside info section if present
  noteEdit?.querySelector(':scope > .edit-img-strip')?.remove();

  // Collect images from rich editor, summary, as well as token map
  const domImgsTa = ta ? Array.from(ta.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const domImgsSum = sum ? Array.from(sum.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const tokenImgs = typeof _imgTokenMap !== 'undefined' ? Object.values(_imgTokenMap || {}) : [];
  const imgs = [...new Set([...domImgsTa, ...domImgsSum, ...tokenImgs])];
  const signature = imgs.join('\u0001');
  if (signature === editorState._lastImageStripSignature) return;
  editorState._lastImageStripSignature = signature;

  const items: NoteImageStripItem[] = imgs.map((tagHtml): NoteImageStripItem | null => {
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
  }).filter((x): x is NoteImageStripItem => Boolean(x));

  const editorBridge = noteEditorStoreBridge;
  if (editorBridge && typeof editorBridge.syncImageStrip === 'function') {
    editorBridge.syncImageStrip(items);
  }
}
