/** Adds pictures to a note: the toolbar button, paste and drag and drop all end up here. */
import { isElement, isImage, isTextNode } from '../../services/nodes';
import { editorDocument, editorWindow } from '../../services/noteSessions';
import { getMainEditorElement } from '../../store/noteEditorHostStore';

type EditorElement = HTMLElement & { value?: string };

declare const _assetDataUrlCache: Map<string, string>;
declare const _savedAssetPaths: Set<string>;
declare const _savedAssetDataUrls: Map<string, string>;
declare const currentNote: { id?: string } | null;
declare const StorageAPI: {
  writeAsset?: (assetPath: string, dataUrl: string) => Promise<void>;
  getStorageEngine?: () => string;
};

declare function writeFile(path: string, content: string): Promise<void>;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function syncImageStrip(): void;
declare function insertAtCursor(textarea: HTMLTextAreaElement, text: string): void;
declare function selectEditorImage(img: HTMLImageElement | null, editor?: HTMLElement | null): void;
declare function hideImageActiveOverlay(): void;
declare function _findExistingAssetForDataUrl(editor: EditorElement | null, dataUrl: string): string | null;

interface ImagesWindow {
  ImageOptimizer?: { compressImage?: (input: string, quality: string) => Promise<string> };
  FirebaseSyncService?: { saveAsset?: (assetPath: string, dataUrl: string) => Promise<void> };
}
const imagesWin = (): ImagesWindow => window as unknown as ImagesWindow;

interface StoredImage {
  id: string;
  assetPath: string;
  dataUrl: string;
}

/** What the file dialog offers. Other formats, such as HEIC, cannot be shown by the app. */
const PICKER_TYPES = 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml,image/bmp';

export function isRichEditor(editor: HTMLElement | null): boolean {
  return !!editor && editor.tagName !== 'TEXTAREA'
    && (editor.isContentEditable || editor.getAttribute('contenteditable') === 'true' || editor.id === 'edit-textarea' || editor.id === 'edit-summary');
}

/** A copy of the caret or selection in the editor. It stays correct while the text around it changes. */
export function rangeInEditor(editor: HTMLElement | null): Range | null {
  const selection = editorWindow().getSelection();
  if (!editor || !selection?.rangeCount || !editor.contains(selection.anchorNode)) return null;
  return selection.getRangeAt(0).cloneRange();
}

function caretMovedSince(saved: Range | null, editor: HTMLElement): boolean {
  const now = rangeInEditor(editor);
  return !!saved && !!now && (now.startContainer !== saved.startContainer || now.startOffset !== saved.startOffset);
}

function setCaret(range: Range): void {
  const selection = editorWindow().getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Enter and typing then go on behind the picture, and not where the caret was before. */
export function placeCaretAfterImage(img: HTMLImageElement, editor: HTMLElement | null): void {
  if (!editor?.isContentEditable || !editor.contains(img)) return;
  const range = editorDocument().createRange();
  range.setStartAfter(img.closest('.note-image-figure') || img);
  range.collapse(true);
  setCaret(range);
}

/** Captions and fixed parts, such as mentions, stay whole: the picture goes behind them. */
function leaveFixedParts(range: Range, editor: HTMLElement): Range {
  const node = range.startContainer;
  const element = isElement(node) ? node : node.parentElement;
  const fixed = element?.closest('.note-image-figure, [contenteditable="false"]');
  if (fixed && fixed !== editor && editor.contains(fixed)) {
    range.setStartAfter(fixed);
    range.collapse(true);
  }
  return range;
}

function rangeAtPoint(x: number, y: number, editor: HTMLElement): Range | null {
  const doc = editorDocument() as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  let range: Range | null = null;
  if (doc.caretRangeFromPoint) {
    range = doc.caretRangeFromPoint(x, y);
  } else {
    const position = doc.caretPositionFromPoint?.(x, y);
    if (position) {
      range = editorDocument().createRange();
      range.setStart(position.offsetNode, position.offset);
    }
  }
  if (!range || !editor.contains(range.startContainer)) return null;
  range.collapse(true);
  // Right of the text of an item with sub-items, Chrome answers with the start of that text
  const node = range.startContainer;
  if (isTextNode(node)) {
    const text = editorDocument().createRange();
    text.selectNodeContents(node);
    const lastLine = [...text.getClientRects()].pop();
    if (lastLine && x >= lastLine.right && y >= lastLine.top && y <= lastLine.bottom) {
      range.setStart(node, node.length);
      range.collapse(true);
    }
  }
  return leaveFixedParts(range, editor);
}

function readAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function canBeShown(dataUrl: string): Promise<boolean> {
  const probe = new Image();
  if (typeof probe.decode !== 'function') return true;
  probe.src = dataUrl;
  return probe.decode().then(() => true, () => false);
}

async function storeImage(file: File, editor: EditorElement | null): Promise<StoredImage | null> {
  const original = await readAsDataUrl(file);
  if (!original || !(await canBeShown(original))) return null;

  let dataUrl = original;
  let ext = (file.type.split('/')[1] || 'png').replace('+xml', '');
  const compressImage = imagesWin().ImageOptimizer?.compressImage;
  if (compressImage) {
    try {
      const optimized = await compressImage.call(imagesWin().ImageOptimizer, dataUrl, 'standard');
      if (typeof optimized === 'string' && optimized.startsWith('data:image/') && optimized.length > 15) {
        dataUrl = optimized;
        ext = (dataUrl.match(/^data:image\/([a-zA-Z0-9+]+)/)?.[1] || ext).replace('+xml', '');
      }
    } catch (err) {
      console.warn('Picture kept uncompressed:', err);
    }
  }
  if (ext === 'jpeg') ext = 'jpg';

  const id = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  // The same picture is stored only once
  const existingPath = _findExistingAssetForDataUrl(editor, dataUrl);
  const assetPath = existingPath || `notes/_assets/${id}.${ext}`;

  if (typeof _assetDataUrlCache !== 'undefined') {
    _assetDataUrlCache.set(assetPath, dataUrl);
    _assetDataUrlCache.set(`${id}.${ext}`, dataUrl);
    _assetDataUrlCache.set(assetPath.replace(/^notes\//, ''), dataUrl);
  }
  if (existingPath) return { id, assetPath, dataUrl };

  try {
    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeAsset === 'function') {
      await StorageAPI.writeAsset(assetPath, dataUrl);
    } else {
      if (typeof StorageAPI !== 'undefined' && StorageAPI.getStorageEngine?.() === 'firebase') {
        await imagesWin().FirebaseSyncService?.saveAsset?.(assetPath, dataUrl);
      }
      if (typeof writeFile === 'function') await writeFile(assetPath, dataUrl);
    }
    if (typeof _savedAssetPaths !== 'undefined') _savedAssetPaths.add(assetPath);
    if (typeof _savedAssetDataUrls !== 'undefined') _savedAssetDataUrls.set(assetPath, dataUrl);
  } catch (err) {
    console.warn('Failed to write image asset:', err);
  }
  return { id, assetPath, dataUrl };
}

function createImage({ id, assetPath, dataUrl }: StoredImage): HTMLImageElement {
  const img = document.createElement('img');
  img.dataset.id = id;
  img.dataset.assetPath = assetPath;
  img.src = dataUrl;
  img.title = t('editor.imageDblClickFullscreen');
  img.style.maxWidth = '100%';
  img.style.width = '600px';
  setImageInline(img, false);
  return img;
}

export function isImageInline(img: HTMLImageElement): boolean {
  return img.style.display === 'inline-block';
}

/** In the text the picture is a part of the line; otherwise it has a line of its own. */
export function setImageInline(img: HTMLImageElement, inline: boolean): void {
  img.style.display = inline ? 'inline-block' : 'block';
  img.style.margin = inline ? '0 0.25rem' : '0.6rem 0';
  img.style.verticalAlign = inline ? 'middle' : '';
}

/** Puts the picture and a space behind it at the range, which then stands behind both. */
function insertAtRange(node: HTMLElement, range: Range): void {
  range.deleteContents();
  const space = document.createTextNode(' ');
  range.insertNode(space);
  range.insertNode(node);
  // Before the sub-items of a list, a normal space takes no room: typed text would land in the first sub-item
  let next = space.nextSibling;
  while (isTextNode(next) && !next.data.trim()) next = next.nextSibling;
  if (next && /^(UL|OL)$/.test(next.nodeName)) space.data = '\u00a0';
  range.setStartAfter(space);
  range.collapse(true);
}

// Pictures are added one after the other, so that quickly pasted ones keep their order.
let queue: Promise<void> = Promise.resolve();
const waitingRanges = new Set<Range>();
/** Where the last picture left the caret; the next one may move it on from there. */
let placedCaret: Range | null = null;

/** Ranges at the same place as a new picture move behind it: that is where the next one belongs. */
function insertAndMoveWaiting(node: HTMLElement, range: Range): void {
  const samePlace = [...waitingRanges].filter(
    (other) => other !== range && other.startContainer === range.startContainer && other.startOffset === range.startOffset,
  );
  insertAtRange(node, range);
  samePlace.forEach((other) => {
    other.setStart(range.startContainer, range.startOffset);
    other.collapse(true);
  });
}

/**
 * Stores the pictures and puts them at the range, or at the end without one. Storing takes a moment:
 * whoever types on meanwhile keeps the caret and the view.
 */
export function addImages(files: File[], editor: EditorElement | null, at: Range | null): Promise<void> {
  if (!editor || !files.length) return Promise.resolve();
  const noteId = typeof currentNote !== 'undefined' ? currentNote?.id : undefined;
  const caret = rangeInEditor(editor);
  const target = at?.cloneRange() || null;
  const ranges = [caret, target].filter((range): range is Range => !!range);
  ranges.forEach((range) => waitingRanges.add(range));
  queue = queue
    .then(() => storeAndInsert(files, editor, target, caret, noteId))
    .catch((err) => console.warn('Failed to add pictures:', err))
    .finally(() => ranges.forEach((range) => waitingRanges.delete(range)));
  return queue;
}

async function storeAndInsert(
  files: File[], editor: EditorElement, target: Range | null, caret: Range | null, noteId: string | undefined,
): Promise<void> {
  let last: HTMLImageElement | null = null;
  let caretMoved = false;
  let added = 0;

  for (const file of files) {
    const stored = await storeImage(file, editor);
    // Another note is open by now: the picture does not belong there
    if (!editor.isConnected || (typeof currentNote !== 'undefined' && currentNote?.id !== noteId)) return;
    if (!stored) {
      toast(t('editor.imageUnsupported', { name: file.name }), true);
      continue;
    }
    added++;
    if (!isRichEditor(editor)) {
      const tag = `<img data-id="${stored.id}" data-asset-path="${stored.assetPath}" src="${stored.dataUrl}" style="max-width:100%;width:600px">`;
      insertAtCursor(editor as HTMLTextAreaElement, `\n${tag}\n`);
      continue;
    }
    if (!last) caretMoved = caretMovedSince(caret, editor) && (!placedCaret || caretMovedSince(placedCaret, editor));
    last = createImage(stored);
    if (target && editor.contains(target.commonAncestorContainer)) {
      insertAndMoveWaiting(last, target);
    } else {
      editor.append(last, ' ');
    }
  }
  if (!added) return;

  if (last && !caretMoved) {
    const range = editorDocument().createRange();
    range.setStartAfter(last.nextSibling || last);
    range.collapse(true);
    if (editor.isContentEditable) editor.focus({ preventScroll: true });
    setCaret(range);
    last.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    selectEditorImage(last, editor);
    placedCaret = rangeInEditor(editor);
  }
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof syncImageStrip === 'function') syncImageStrip();
  toast(t('common.imagePastedResizeHint'));
}

/** The toolbar button: choose pictures, they appear at the caret. */
export function pickImages(): void {
  const editor = getMainEditorElement() as EditorElement | null;
  if (!editor) return;
  const at = rangeInEditor(editor);
  if (at) leaveFixedParts(at, editor);
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = PICKER_TYPES;
  input.multiple = true;
  input.addEventListener('change', () => void addImages([...(input.files || [])], editor, at));
  input.click();
}

// ── Drag and drop ──

let draggedImage: HTMLImageElement | null = null;
let dropMarker: HTMLElement | null = null;

function hideDropMarker(): void {
  dropMarker?.remove();
  dropMarker = null;
}

/** A line where the picture will go. The browser shows none while the window is in the background. */
function showDropMarker(range: Range | null): void {
  if (!range) {
    hideDropMarker();
    return;
  }
  let rect = range.getBoundingClientRect();
  if (!rect.height) {
    const node = range.startContainer;
    const child = node.childNodes[range.startOffset];
    const element = isElement(child) ? child : isElement(node) ? node : node.parentElement;
    if (!element) return;
    rect = element.getBoundingClientRect();
  }
  if (!dropMarker) {
    dropMarker = document.createElement('div');
    dropMarker.className = 'editor-drop-marker';
    editorDocument().body.appendChild(dropMarker);
  }
  dropMarker.style.left = `${rect.left}px`;
  dropMarker.style.top = `${rect.top}px`;
  dropMarker.style.height = `${Math.max(rect.height, 16)}px`;
}

function handleDragStart(e: DragEvent): void {
  const target = e.target;
  draggedImage = isImage(target) ? target : null;
  if (!draggedImage) return;
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'all'; // by default a picture may only be copied
  hideImageActiveOverlay();
}

function handleDragOver(e: DragEvent, editor: HTMLElement): void {
  const hasFiles = !!e.dataTransfer?.types?.includes('Files');
  const moves = !!draggedImage && editor.contains(draggedImage);
  if (!hasFiles && !moves) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = moves ? 'move' : 'copy';
  if (isRichEditor(editor)) showDropMarker(rangeAtPoint(e.clientX, e.clientY, editor));
}

/** Moves a picture of the note, with its caption, to the place it was dropped at. */
function moveImage(img: HTMLImageElement, editor: HTMLElement, range: Range | null): void {
  const node = img.closest<HTMLElement>('.note-image-figure') || img;
  if (!range || node.contains(range.startContainer)) return;
  const oldBlock = node.parentElement;
  insertAtRange(node, range);
  // The line the picture had for itself goes with it
  if (oldBlock && oldBlock !== editor && /^(P|DIV)$/.test(oldBlock.tagName) && !oldBlock.contains(node)
    && !oldBlock.textContent?.trim() && !oldBlock.querySelector('img, table, input, hr')) {
    oldBlock.remove();
  }
  editor.focus({ preventScroll: true });
  setCaret(range);
  selectEditorImage(img, editor);
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof syncImageStrip === 'function') syncImageStrip();
}

export function dropImages(e: DragEvent, editor: EditorElement | null): void {
  hideDropMarker();
  const moved = draggedImage;
  draggedImage = null;
  const files = [...(e.dataTransfer?.files || [])].filter((file) => file.type.startsWith('image/'));
  const movesOwn = !!moved && !!editor?.contains(moved);
  if (!editor || (!files.length && !movesOwn)) return;
  e.preventDefault();
  e.stopPropagation();
  const range = isRichEditor(editor) ? rangeAtPoint(e.clientX, e.clientY, editor) : null;
  if (movesOwn && moved) moveImage(moved, editor, range);
  else void addImages(files, editor, range);
}

export function bindImageDragging(editor: HTMLElement): void {
  // The empty space below the text belongs to the note, too
  const surroundings = editor.id === 'edit-textarea' ? editor.closest<HTMLElement>('#note-edit') : null;
  surroundings?.addEventListener('dragover', (e) => {
    if (e.target === surroundings) handleDragOver(e, editor);
  });
  surroundings?.addEventListener('drop', (e) => {
    if (e.target === surroundings) dropImages(e, editor);
  });
  editor.addEventListener('dragstart', handleDragStart);
  editor.addEventListener('dragover', (e) => handleDragOver(e, editor));
  editor.addEventListener('dragleave', hideDropMarker);
  editor.addEventListener('dragend', () => {
    draggedImage = null;
    hideDropMarker();
  });
}
