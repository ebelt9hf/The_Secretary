// Links in the text, and the menu that opens over them.
import { getClipboard } from '../../services/dialogWindows';
import { editorDocument, editorWindow, listenInNoteDocuments, listenInNoteWindows } from '../../services/noteSessions';
import { openNestedNote } from './nestedNote';
import { openNoteOverlay } from './open';
import { appBridge, overlayGlobal } from './shared';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showPromptDialog(msg: string, def?: string, opts?: Record<string, unknown>): Promise<string | null>;

let _editorLinkHoverMenu: HTMLElement | null = null;
let _linkHoverHideTimer: ReturnType<typeof setTimeout> | null = null;
let _linkHoverShowTimer: ReturnType<typeof setTimeout> | null = null;
let _activeHoverLink: HTMLElement | null = null;

/** "example.com" alone would be an address within the app. */
export function completeUrl(url: string): string {
  return /^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(url) ? `https://${url}` : url;
}

export function openExternalLink(url: string): void {
  if (!url) return;
  try {
    const bridge = appBridge();
    if (bridge?.isElectron && bridge.shell?.openExternal) {
      bridge.shell.openExternal(url);
      return;
    }
  } catch (err) {}
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openNoteFromLink(linkEl: Element | null): void {
  if (!linkEl) return;
  const path = linkEl.getAttribute('data-note-path') || '';
  const id = linkEl.getAttribute('data-note-id') || '';
  let note: OverlayNoteRecord | null = null;
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
    note = (path ? manifest.find(n => n.path === path) : null) || (id ? manifest.find(n => n.id === id) : null) || null;
  }
  const targetPath = note?.path || path;
  if (!targetPath) return;

  const currentPath = typeof currentNote !== 'undefined' && currentNote?.path ? currentNote.path : '';
  if (currentPath && targetPath === currentPath) return;

  const globalOpenNested = overlayGlobal().openNestedNote as ((p: string) => unknown) | undefined;
  const openNestedFn = (typeof globalThis !== 'undefined' && typeof globalOpenNested === 'function')
    ? globalOpenNested
    : openNestedNote;
  if (typeof openNestedFn === 'function') {
    openNestedFn(targetPath);
  } else if (typeof openNoteOverlay === 'function') {
    openNoteOverlay(targetPath);
  }
}

export function unwrapLinkElement(linkEl: Element | null, editorEl: HTMLElement | null): void {
  if (!linkEl || !linkEl.parentNode) return;
  const parent = linkEl.parentNode;
  while (linkEl.firstChild) {
    parent.insertBefore(linkEl.firstChild, linkEl);
  }
  linkEl.remove();
  hideEditorLinkHoverMenu();
  if (editorEl) {
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

export async function editLinkElement(linkEl: Element | null, editorEl: HTMLElement | null): Promise<void> {
  if (!linkEl) return;
  const currentUrl = linkEl.getAttribute('href') || '';
  hideEditorLinkHoverMenu();
  const newUrl = await showPromptDialog(typeof t === 'function' ? t('editor.editLink') || 'Edit Link:' : 'Edit Link:', currentUrl);
  if (newUrl && newUrl.trim()) {
    const finalUrl = completeUrl(newUrl.trim());
    linkEl.setAttribute('href', finalUrl);
    if (linkEl.textContent === currentUrl) {
      linkEl.textContent = finalUrl;
    }
    if (editorEl) {
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}

export function copyLinkElementUrl(linkEl: Element | null): void {
  if (!linkEl) return;
  const url = linkEl.getAttribute('href') || linkEl.getAttribute('data-note-path') || linkEl.textContent || '';
  if (url && getClipboard()?.writeText) {
    getClipboard().writeText(url).then(() => {
      if (typeof toast === 'function') {
        toast(typeof t === 'function' ? t('editor.linkCopied') || 'Link copied to clipboard' : 'Link copied to clipboard');
      }
    }).catch(() => {});
  }
}

export function hideEditorLinkHoverMenu(): void {
  if (_linkHoverShowTimer) { clearTimeout(_linkHoverShowTimer); _linkHoverShowTimer = null; }
  if (_editorLinkHoverMenu) {
    _editorLinkHoverMenu.classList.remove('active');
    _editorLinkHoverMenu.style.pointerEvents = 'none';
  }
  _activeHoverLink = null;
}

export function showEditorLinkHoverMenu(linkEl: HTMLElement | null, editorEl: HTMLElement | null): void {
  if (!linkEl || !linkEl.isConnected) return;
  _activeHoverLink = linkEl;
  if (!_editorLinkHoverMenu) {
    _editorLinkHoverMenu = document.createElement('div');
    _editorLinkHoverMenu.className = 'editor-link-hover-menu';
    _editorLinkHoverMenu.setAttribute('contenteditable', 'false');
    _editorLinkHoverMenu.addEventListener('mouseenter', () => {
      if (_linkHoverHideTimer) { clearTimeout(_linkHoverHideTimer); _linkHoverHideTimer = null; }
    });
    _editorLinkHoverMenu.addEventListener('mouseleave', () => {
      _linkHoverHideTimer = setTimeout(hideEditorLinkHoverMenu, 250);
    });
  }
  if (_editorLinkHoverMenu.parentNode !== editorDocument().body) editorDocument().body.appendChild(_editorLinkHoverMenu);

  const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
  const href = linkEl.getAttribute('href') || '';
  const text = (linkEl.textContent || '').trim();

  _editorLinkHoverMenu.innerHTML = '';

  if (isNoteLink) {
    const preview = document.createElement('span');
    preview.className = 'editor-link-preview-text';
    preview.textContent = text || 'Note';
    preview.title = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') : 'Open note');
    preview.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openNoteFromLink(linkEl);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(preview);

    const divider = document.createElement('div');
    divider.className = 'editor-link-hover-divider';
    _editorLinkHoverMenu.appendChild(divider);

    const openBtn = document.createElement('button');
    openBtn.className = 'editor-link-hover-btn';
    openBtn.title = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') : 'Open note');
    openBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span>${escH(typeof t === 'function' ? t('editor.openLink') || 'Open' : 'Open')}</span>`;
    openBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openNoteFromLink(linkEl);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(openBtn);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'editor-link-hover-btn btn-remove';
    removeBtn.title = (typeof t === 'function' ? t('editor.removeLinkTooltip') : 'Remove link');
    removeBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg><span>${escH(typeof t === 'function' ? t('editor.removeLink') || 'Remove' : 'Remove')}</span>`;
    removeBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      unwrapLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(removeBtn);
  } else {
    const preview = document.createElement('span');
    preview.className = 'editor-link-preview-text';
    preview.textContent = href || text || 'Link';
    preview.title = href || text;
    preview.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openExternalLink(href);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(preview);

    const divider = document.createElement('div');
    divider.className = 'editor-link-hover-divider';
    _editorLinkHoverMenu.appendChild(divider);

    const openBtn = document.createElement('button');
    openBtn.className = 'editor-link-hover-btn';
    openBtn.title = (typeof t === 'function' ? t('editor.openLinkTooltip') : 'Open link in browser');
    openBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span>${escH(typeof t === 'function' ? t('editor.openLink') || 'Open' : 'Open')}</span>`;
    openBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openExternalLink(href);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(openBtn);

    const editBtn = document.createElement('button');
    editBtn.className = 'editor-link-hover-btn';
    editBtn.title = (typeof t === 'function' ? t('editor.editLinkTooltip') : 'Edit link');
    editBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg><span>${escH(typeof t === 'function' ? t('editor.editLink') || 'Edit' : 'Edit')}</span>`;
    editBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      editLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(editBtn);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'editor-link-hover-btn';
    copyBtn.title = (typeof t === 'function' ? t('editor.copyLinkTooltip') : 'Copy link');
    copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>${escH(typeof t === 'function' ? t('editor.copyLink') || 'Copy' : 'Copy')}</span>`;
    copyBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      copyLinkElementUrl(linkEl);
    });
    _editorLinkHoverMenu.appendChild(copyBtn);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'editor-link-hover-btn btn-remove';
    removeBtn.title = (typeof t === 'function' ? t('editor.removeLinkTooltip') : 'Remove link');
    removeBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg><span>${escH(typeof t === 'function' ? t('editor.removeLink') || 'Remove' : 'Remove')}</span>`;
    removeBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      unwrapLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(removeBtn);
  }

  // Positioning
  _editorLinkHoverMenu.style.visibility = 'hidden';
  _editorLinkHoverMenu.style.display = 'flex';
  const rect = linkEl.getBoundingClientRect();
  const menuRect = _editorLinkHoverMenu.getBoundingClientRect();

  let top = rect.bottom + editorWindow().scrollY + 6;
  if (rect.bottom + menuRect.height + 12 > editorWindow().innerHeight && rect.top > menuRect.height + 12) {
    top = rect.top + editorWindow().scrollY - menuRect.height - 6;
  }
  const left = Math.max(10, Math.min(editorWindow().innerWidth - menuRect.width - 10, rect.left + editorWindow().scrollX));

  _editorLinkHoverMenu.style.top = `${top}px`;
  _editorLinkHoverMenu.style.left = `${left}px`;
  _editorLinkHoverMenu.style.visibility = '';
  _editorLinkHoverMenu.classList.add('active');
  _editorLinkHoverMenu.style.pointerEvents = 'auto';
}

if (typeof document !== 'undefined') {
  listenInNoteDocuments('mouseover', (e: MouseEvent) => {
    const target = e.target as Element | null;
    const linkEl = target?.closest?.<HTMLElement>('#edit-textarea a, #edit-summary a, #nn-content a, .wiki-link, .note-link');
    if (!linkEl) return;
    const editorEl = linkEl.closest<HTMLElement>('#edit-textarea, #edit-summary, #nn-content');
    if (!editorEl) return;
    if (_linkHoverHideTimer) { clearTimeout(_linkHoverHideTimer); _linkHoverHideTimer = null; }
    if (_activeHoverLink === linkEl && _editorLinkHoverMenu?.classList.contains('active')) return;
    _activeHoverLink = linkEl;
    if (_linkHoverShowTimer) clearTimeout(_linkHoverShowTimer);
    _linkHoverShowTimer = setTimeout(() => {
      showEditorLinkHoverMenu(linkEl, editorEl);
    }, 120);
  });

  listenInNoteDocuments('mouseout', (e: MouseEvent) => {
    const target = e.target as Element | null;
    const linkEl = target?.closest?.('#edit-textarea a, #edit-summary a, #nn-content a, .wiki-link, .note-link');
    if (!linkEl) return;
    if (_linkHoverShowTimer) { clearTimeout(_linkHoverShowTimer); _linkHoverShowTimer = null; }
    if (_linkHoverHideTimer) clearTimeout(_linkHoverHideTimer);
    _linkHoverHideTimer = setTimeout(() => {
      hideEditorLinkHoverMenu();
    }, 280);
  });

  listenInNoteWindows('scroll', () => {
    if (_editorLinkHoverMenu?.classList.contains('active')) {
      hideEditorLinkHoverMenu();
    }
  }, true);
}

window.openExternalLink = openExternalLink;
window.openNoteFromLink = openNoteFromLink;
window.unwrapLinkElement = unwrapLinkElement;
window.editLinkElement = editLinkElement;
window.copyLinkElementUrl = copyLinkElementUrl;
window.showEditorLinkHoverMenu = showEditorLinkHoverMenu;
window.hideEditorLinkHoverMenu = hideEditorLinkHoverMenu;
