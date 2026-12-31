// The pictures of a note: they are stored as files and loaded when the note is shown.
import { sanitizeUntrustedHtml } from '../../services/htmlSanitizer';
import { ImageCache } from '../../services/imageCache';
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { firebaseSyncService, overlayGlobal, overlayWin } from './shared';
import { isLoadedWhileScrolling, isWaitingForScroll, setImageReader, setPlaceholder } from './imagesWhileScrolling';
import type { OverlaySnapshotItem } from './types';

declare const _assetDataUrlCache: Map<string, string>;
declare const StorageAPI: {
  _deleteNoteTier1?: (id: string, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  writeAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  readAsset?: (relPath: string) => Promise<string | null>;
  on?: (event: string, cb: (e: any) => void) => void;
  saveSnapshot?: (path: string, html: string, reason?: string) => Promise<void>;
  listSnapshots: (path: string) => Promise<OverlaySnapshotItem[]>;
  restoreSnapshot: (path: string, snapshotId: string) => Promise<string>;
  getNoteFromCache: (path: string) => string | null | undefined;
};
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function writeFile(path: string, content: string): Promise<void>;
declare function readAssetAsDataUrl(path: string): Promise<string | null>;

export const _savedAssetPaths = new Set<string>();
export const _savedAssetDataUrls: Map<string, string> = new ImageCache();
export const _origSavedAssetPathsClear = _savedAssetPaths.clear.bind(_savedAssetPaths);
_savedAssetPaths.clear = function(): void {
  _savedAssetDataUrls.clear();
  return _origSavedAssetPathsClear();
};
if (typeof window !== 'undefined') {
  window._savedAssetPaths = _savedAssetPaths;
  window._savedAssetDataUrls = _savedAssetDataUrls;
}
if (typeof globalThis !== 'undefined') {
  overlayGlobal()._savedAssetPaths = _savedAssetPaths;
  overlayGlobal()._savedAssetDataUrls = _savedAssetDataUrls;
}

export async function _ensureAssetSaved(relPath: string, fullDataUrl: string): Promise<boolean> {
  if (!relPath || !fullDataUrl) return false;
  const decoded = (() => {
    try { return typeof fullDataUrl === 'string' ? decodeURIComponent(fullDataUrl) : ''; } catch (e) { return fullDataUrl; }
  })();
  if (typeof fullDataUrl === 'string' && fullDataUrl.includes('data:image/svg+xml') && (decoded.includes('Image not loaded') || decoded.includes('locked'))) {
    console.warn('Refusing to save placeholder SVG to asset file:', relPath);
    return false;
  }
  if (_savedAssetPaths.has(relPath) && _savedAssetDataUrls.get(relPath) === fullDataUrl) return true;
  try {
    // A picture that came from the vault or was sent to it before is not sent again
    if (overlayWin().StorageAPI?.getStorageEngine?.() === 'firebase' && await firebaseSyncService()?.isAssetInVault?.(relPath, fullDataUrl)) {
      _savedAssetPaths.add(relPath);
      _savedAssetDataUrls.set(relPath, fullDataUrl);
      return true;
    }
    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeAsset === 'function') {
      await StorageAPI.writeAsset(relPath, fullDataUrl);
    } else {
      const fbSync = firebaseSyncService();
      if (fbSync?.saveAsset && overlayWin().StorageAPI?.getStorageEngine?.() === 'firebase') {
        await fbSync.saveAsset(relPath, fullDataUrl);
      }
      if (typeof writeFile === 'function') {
        await writeFile(relPath, fullDataUrl);
      }
    }
    _savedAssetPaths.add(relPath);
    _savedAssetDataUrls.set(relPath, fullDataUrl);
    return true;
  } catch (err) {
    console.warn('Failed to save image asset:', relPath, err);
    return false;
  }
}

export async function processAndExternalizeImages(html: string): Promise<string> {
  if (!html || typeof html !== 'string') return html;
  if (!html.includes('data:image/')) return html;

  try {
    let updatedHtml = html;
    const imgRegex = /<img\b[^>]*\bsrc=["'](data:image\/[^"']+)["'][^>]*>/gi;
    let match: RegExpExecArray | null;
    const replacements: Array<{ fullTag: string; newTag: string }> = [];

    while ((match = imgRegex.exec(html)) !== null) {
      const fullTag = match[0];
      const dataUrl = match[1];
      const assetPathMatch = fullTag.match(/\bdata-asset-path=["']([^"']+)["']/i);
      let assetPath = assetPathMatch ? assetPathMatch[1] : null;

      // GUARD: Check if this is a pending or locked placeholder SVG (e.g. from resolveNoteImages)
      const decodedUrl = (() => {
        try { return typeof dataUrl === 'string' ? decodeURIComponent(dataUrl) : ''; } catch (e) { return dataUrl; }
      })();
      const isPlaceholder = fullTag.includes('data-pending-asset') ||
        (typeof dataUrl === 'string' && dataUrl.includes('data:image/svg+xml') && (decodedUrl.includes('Image not loaded') || decodedUrl.includes('locked')));

      if (isPlaceholder) {
        // MUST NEVER overwrite disk/cloud asset with placeholder SVG!
        // Instead, restore original relative asset path in the src attribute.
        const pendingPath = fullTag.match(/\bdata-pending-asset=["']([^"']+)["']/i)?.[1] || assetPath;
        if (pendingPath) {
          let restoredTag = fullTag
            .replace(dataUrl, pendingPath)
            .replace(/\s*data-pending-asset=["'][^"']*["']/gi, '');
          if (!restoredTag.match(/\bdata-asset-path=/i)) {
            restoredTag = restoredTag.replace(/<img\b/i, `<img data-asset-path="${pendingPath}"`);
          }
          replacements.push({ fullTag, newTag: restoredTag });
        }
        continue;
      }

      if (!assetPath) {
        const mimeSub = (dataUrl.match(/^data:image\/([a-zA-Z0-9+]+)/)?.[1] || 'png').replace('+xml', '');
        const ext = mimeSub === 'jpeg' ? 'jpg' : mimeSub;
        const commaIdx = dataUrl.indexOf(',');
        const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        let hash1 = 0xdeadbeef ^ 2166136261;
        let hash2 = 0x41c6ce57 ^ 2166136261;
        for (let i = 0; i < base64Data.length; i++) {
          const ch = base64Data.charCodeAt(i);
          hash1 = Math.imul(hash1 ^ ch, 2654435761);
          hash2 = Math.imul(hash2 ^ ch, 1597334677);
        }
        const combinedHash = ((hash1 >>> 0) + (hash2 >>> 0)).toString(16);
        const assetId = `img_${combinedHash}_${base64Data.length}.${ext}`;
        assetPath = `notes/_assets/${assetId}`;
      }

      const saved = await _ensureAssetSaved(assetPath, dataUrl);
      if (saved) {
        if (typeof _assetDataUrlCache !== 'undefined') {
          _assetDataUrlCache.set(assetPath, dataUrl);
          const fileName = assetPath.split('/').pop();
          if (fileName) _assetDataUrlCache.set(fileName, dataUrl);
          _assetDataUrlCache.set(assetPath.replace(/^notes\//, ''), dataUrl);
        }
        let newTag = fullTag.replace(dataUrl, assetPath);
        if (!assetPathMatch) {
          newTag = newTag.replace(/<img\b/i, `<img data-asset-path="${assetPath}"`);
        } else {
          newTag = newTag.replace(/data-asset-path=["'][^"']*["']/i, `data-asset-path="${assetPath}"`);
        }
        replacements.push({ fullTag, newTag });
      }
    }

    for (const item of replacements) {
      updatedHtml = updatedHtml.replaceAll(item.fullTag, () => item.newTag);
    }
    return updatedHtml;
  } catch (e) {
    console.error('processAndExternalizeImages failed:', e);
    return html;
  }
}

/**
 * The pictures of a note that are stored as files. They are changed as elements: a replacement in the text would also
 * hit a path that is written inside another attribute, and end that attribute too early.
 */
function findAssetImages(html: string): { content: HTMLTemplateElement; images: Array<{ element: Element; path: string }> } {
  const content = document.createElement('template');
  content.innerHTML = html;
  const images = [...content.content.querySelectorAll('[src*="_assets/" i]')].flatMap((element) => {
    const src = element.getAttribute('src') || '';
    if (!/^(?:\.{1,2}\/)?(?:notes\/)?_assets\/./i.test(src)) return [];
    const cleanPath = src.replace(/^(\.\/|\.\.\/)+/, '');
    return [{ element, path: cleanPath.startsWith('notes/') ? cleanPath : `notes/${cleanPath}` }];
  });
  return { content, images };
}

function assetCache(): Map<string, string> | null {
  return (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null)
    || (typeof window !== 'undefined' && window._assetDataUrlCache ? window._assetDataUrlCache : null)
    || (typeof globalThis !== 'undefined' && overlayGlobal()._assetDataUrlCache ? (overlayGlobal()._assetDataUrlCache as Map<string, string>) : null);
}

function cachedAsset(path: string): string | null {
  const cache = assetCache();
  return cache?.get(path) || cache?.get(path.slice('notes/'.length)) || cache?.get(path.split('/').pop() || '') || null;
}

const isLoadedAsset = (dataUrl: string | null): dataUrl is string =>
  Boolean(dataUrl) && !(dataUrl!.includes('data:image/svg+xml') && (dataUrl!.includes('Image not loaded') || dataUrl!.includes('locked')));

export function resolveNoteImagesSync(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;
  const html = sanitizeUntrustedHtml(rawHtml);
  if (!html.includes('_assets/') || !assetCache()?.size) return html;
  const { content, images } = findAssetImages(html);
  for (const { element, path } of images) {
    const dataUrl = cachedAsset(path);
    if (!isLoadedAsset(dataUrl)) continue;
    element.setAttribute('src', dataUrl);
    element.setAttribute('data-asset-path', path);
  }
  return content.innerHTML;
}

async function readNoteImage(path: string): Promise<string | null> {
  const dataUrl = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readAsset === 'function' ? await StorageAPI.readAsset(path) : null)
    || (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(path) : null)
    || cachedAsset(path);
  return isLoadedAsset(dataUrl) ? dataUrl : null;
}
setImageReader(readNoteImage);

/**
 * Every note passes here just before it is shown, so this also filters out anything that could run code.
 * With `whileScrolling`, for the editor, a note with many pictures loads most of them only when they are scrolled to.
 */
export async function resolveNoteImages(rawHtml: string, { whileScrolling = false }: { whileScrolling?: boolean } = {}): Promise<string> {
  if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;
  const html = sanitizeUntrustedHtml(rawHtml);
  if (!html.includes('_assets/')) return html;

  try {
    const { content, images } = findAssetImages(html);
    if (!images.length) return html;
    for (const [index, { element, path }] of images.entries()) {
      if (whileScrolling && isLoadedWhileScrolling(index, images.length)) {
        setPlaceholder(element, path);
        continue;
      }
      const dataUrl = await readNoteImage(path);
      element.setAttribute('data-asset-path', path);
      if (dataUrl) {
        element.setAttribute('src', dataUrl);
      } else {
        // Prevent web browsers and desktop environments from issuing 404 HTTP requests for missing or locked local assets
        const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150"><desc>Image not loaded</desc><rect width="300" height="150" fill="%231e1b4b" rx="8"/><text x="150" y="75" fill="%23a5b4fc" font-family="sans-serif" font-size="13" text-anchor="middle" dominant-baseline="middle">🖼️ [${escH(t('editor.imageNotLoaded'))}]</text></svg>`;
        element.setAttribute('src', `data:image/svg+xml;utf8,${encodeURIComponent(rawSvg)}`);
        element.setAttribute('data-pending-asset', path);
      }
    }
    return content.innerHTML;
  } catch (e) {
    console.error('resolveNoteImages failed:', e);
    return html;
  }
}

export async function reResolvePendingEditorImages(): Promise<void> {
  if (typeof document === 'undefined') return;
  const editor = getMainEditorElement();
  if (!editor) return;
  const pendingImgs = editor.querySelectorAll<HTMLImageElement>('img[data-pending-asset]');
  if (!pendingImgs.length) return;
  for (const img of pendingImgs) {
    const assetPath = img.getAttribute('data-pending-asset');
    if (!assetPath || isWaitingForScroll(img)) continue;
    const dataUrl = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readAsset === 'function' ? await StorageAPI.readAsset(assetPath) : null)
      || (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(assetPath) : null);
    if (dataUrl) {
      img.src = dataUrl;
      img.removeAttribute('data-pending-asset');
    }
  }
}

if (typeof window !== 'undefined') {
  window.resolveNoteImages = resolveNoteImages;
  window.resolveNoteImagesSync = resolveNoteImagesSync;
  window.reResolvePendingEditorImages = reResolvePendingEditorImages;
  if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.on === 'function') {
    StorageAPI.on('storage:change', (e: any) => {
      if (e?.entity === 'assets') {
        reResolvePendingEditorImages().catch(() => {});
      }
    });
  }
  const fbSync = firebaseSyncService();
  if (fbSync && typeof fbSync.onStatusChange === 'function') {
    fbSync.onStatusChange(() => {
      if (firebaseSyncService()?.state?.isUnlocked) {
        reResolvePendingEditorImages().catch(() => {});
      }
    });
  }
}
