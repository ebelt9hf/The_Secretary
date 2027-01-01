// In a note with many pictures, only those near the visible part are in memory. The others are a placeholder of
// the same size, with their path in `data-pending-asset`: saving writes that path, never the placeholder.
import { isElement } from '../../services/nodes';
import { editorDocument, editorWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { getMainEditorElement } from '../../store/noteEditorHostStore';

const MANY_IMAGES = 8;
const LOADED_AT_ONCE = 4;
const LOAD_DISTANCE = '1200px 0px';

type ReadImage = (path: string) => Promise<string | null>;
let readImage: ReadImage = async () => null;
/** Set by images.ts, which uses this file itself */
export function setImageReader(reader: ReadImage): void {
  readImage = reader;
}

const sizes = new Map<string, [number, number]>();
/** The pictures loaded here that are in an editor now */
const loaded = new Map<string, { img: HTMLImageElement; dataUrl: string }>();
const waiting = new WeakSet<HTMLImageElement>();
const visible = new WeakSet<HTMLImageElement>();
const watchers = new WeakMap<HTMLElement, { mutations: MutationObserver; getObserver: () => IntersectionObserver }>();

const isSupported = (): boolean => typeof IntersectionObserver === 'function' && typeof MutationObserver === 'function';

export function isLoadedWhileScrolling(index: number, count: number): boolean {
  return isSupported() && count > MANY_IMAGES && index >= LOADED_AT_ONCE;
}

export function setPlaceholder(img: Element, path: string): void {
  const [width, height] = sizes.get(path) || [600, 400];
  // The description keeps older versions from saving it as the picture
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><desc>Image not loaded</desc><rect width="100%" height="100%" fill="#808080" fill-opacity="0.12"/></svg>`;
  img.setAttribute('src', `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
  img.setAttribute('data-asset-path', path);
  img.setAttribute('data-pending-asset', path);
}

/** Pictures that load once they are scrolled to, so nothing is missing */
export const isWaitingForScroll = (img: HTMLImageElement): boolean => waiting.has(img);

async function load(img: HTMLImageElement, isStillNeeded: () => boolean = () => true): Promise<void> {
  const path = img.getAttribute('data-pending-asset');
  if (!path) return;
  const dataUrl = await readImage(path).catch(() => null);
  if (!img.isConnected || img.getAttribute('data-pending-asset') !== path || !isStillNeeded()) return;
  if (!dataUrl) {
    waiting.delete(img); // tried again when pictures or the vault change
    return;
  }
  img.addEventListener('load', () => {
    if (img.naturalWidth && img.getAttribute('src') === dataUrl) sizes.set(path, [img.naturalWidth, img.naturalHeight]);
  }, { once: true });
  img.setAttribute('src', dataUrl);
  img.removeAttribute('data-pending-asset');
  loaded.set(path, { img, dataUrl });
}

function unload(img: HTMLImageElement): void {
  const path = img.getAttribute('data-asset-path') || '';
  const own = loaded.get(path);
  // One that was changed or is selected stays
  if (own?.img !== img || img.getAttribute('src') !== own.dataUrl || img.classList.contains('editor-img-selected')) return;
  loaded.delete(path);
  setPlaceholder(img, path);
}

function scrollBox(element: HTMLElement): HTMLElement | null {
  for (let box: HTMLElement | null = element; box && box !== editorDocument().body; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box;
  }
  return null;
}

/** Also for pictures that are pasted or come back with undo */
export function watchNoteImages(editorEl: HTMLElement): void {
  if (!isSupported() || watchers.has(editorEl)) return;
  let observer: IntersectionObserver | null = null;
  const getObserver = (): IntersectionObserver => (observer ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const img = target as HTMLImageElement;
      if (isIntersecting) {
        visible.add(img);
        void load(img, () => visible.has(img));
      } else {
        visible.delete(img);
        unload(img);
      }
    }
  }, { root: scrollBox(editorEl), rootMargin: LOAD_DISTANCE }));

  const watch = (node: Node): void => {
    if (!(isElement(node))) return;
    const images = node.matches('img[data-pending-asset]') ? [node] : node.querySelectorAll('img[data-pending-asset]');
    for (const img of images as Iterable<HTMLImageElement>) {
      waiting.add(img);
      getObserver().observe(img);
    }
  };
  const mutations = new MutationObserver((records) => {
    for (const { removedNodes, addedNodes } of records) {
      for (const node of removedNodes) {
        if (!observer || node.isConnected || !(isElement(node))) continue;
        for (const img of node.matches('img') ? [node] : node.querySelectorAll('img')) observer.unobserve(img);
      }
      addedNodes.forEach(watch);
    }
    for (const [path, { img }] of loaded) if (!img.isConnected) loaded.delete(path);
  });
  mutations.observe(editorEl, { childList: true, subtree: true });
  watchers.set(editorEl, { mutations, getObserver });
  watch(editorEl);
}

/** For printing. The function it returns lets go of the pictures that are not visible. */
export async function loadAllNoteImages(editorEl: HTMLElement | null = getMainEditorElement()): Promise<() => void> {
  const images = [...(editorEl?.querySelectorAll<HTMLImageElement>('img[data-pending-asset]') || [])];
  for (const img of images) {
    await load(img);
    await img.decode?.().catch(() => {});
  }
  return () => {
    const observer = editorEl && watchers.get(editorEl)?.getObserver();
    if (!observer) return;
    for (const img of images) {
      observer.unobserve(img);
      observer.observe(img); // reports again whether it is visible
    }
  };
}

const IMAGE_TAG = /<img\b[^>]*\bdata-asset-path="([^"]+)"[^>]*>/g;

/** The steps of undo have the path instead: loading a picture is no change, and they stay small. */
export function withoutLoadedImages(html: string): string {
  if (!html.includes('data-asset-path=')) return html;
  return html.replace(IMAGE_TAG, (tag, path: string) => {
    if (tag.includes('data-pending-asset=')) {
      return tag.replace(/ data-pending-asset="[^"]*"/, '').replace(/ src="[^"]*"/, () => ` src="${path}"`);
    }
    const own = loaded.get(path);
    return own ? tag.replace(` src="${own.dataUrl}"`, () => ` src="${path}"`) : tag;
  });
}

export function restoreLoadedImages(content: DocumentFragment): void {
  for (const img of content.querySelectorAll('img[data-asset-path]')) {
    const path = img.getAttribute('data-asset-path') || '';
    if (img.getAttribute('src') !== path) continue;
    const own = loaded.get(path);
    if (own) img.setAttribute('src', own.dataUrl);
    else setPlaceholder(img, path);
  }
}

const thumbnails = new Map<string, Promise<string | null>>();

/** A small copy for the list of pictures, which would otherwise need all of them at once. */
export function thumbnailOf(path: string): Promise<string | null> {
  let thumbnail = thumbnails.get(path);
  if (!thumbnail) {
    thumbnail = (async () => {
      const dataUrl = await readImage(path).catch(() => null);
      if (!dataUrl) return null;
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const scale = Math.min(1, 160 / Math.max(image.naturalWidth, image.naturalHeight, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.8);
    })().catch(() => null);
    thumbnails.set(path, thumbnail);
    void thumbnail.then((result) => { if (!result) thumbnails.delete(path); });
  }
  return thumbnail;
}

if (typeof document !== 'undefined') {
  // What is selected can be copied to another program, which needs the pictures themselves
  let timer: ReturnType<typeof setTimeout> | undefined;
  listenInNoteDocuments('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const selection = editorWindow().getSelection();
      const editorEl = getMainEditorElement();
      if (!editorEl || !selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      if (!range.intersectsNode(editorEl)) return;
      for (const img of editorEl.querySelectorAll<HTMLImageElement>('img[data-pending-asset]')) {
        if (range.intersectsNode(img)) void load(img);
      }
    }, 200);
  });
  // The print command of the browser cannot wait for pictures
  listenInNoteDocuments('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'p') return;
    if (!getMainEditorElement()?.querySelector('img[data-pending-asset]')) return;
    e.preventDefault();
    void printWithAllImages();
  });
}

export async function printWithAllImages(): Promise<void> {
  const release = await loadAllNoteImages();
  try {
    editorWindow().print();
  } finally {
    release();
  }
}
