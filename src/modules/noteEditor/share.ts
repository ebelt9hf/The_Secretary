// The dialog that copies a note to share it.
import { getClipboard } from '../../services/dialogWindows';
import { sanitizeUntrustedHtml } from '../../services/htmlSanitizer';
import { openAppModal } from '../../store/modalStore';
import { getMainEditorElement, getTitleInputElement } from '../../store/noteEditorHostStore';
import { processAndExternalizeImages, resolveNoteImages } from './images';
import { _setUI, _uiRepo, getNoteEditorTitle, overlayWin } from './shared';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const NoteShareFormatter: {
  formatForSlack: (title: string, html: string) => string;
  formatForEmail: (title: string, html: string) => string;
  formatForMarkdown: (title: string, html: string) => string;
};
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;

let _activeShareTab = 'slack';

export async function openNoteShareModal(): Promise<void> {
  const defaultTitle = typeof t === 'function' ? (t('common.note') || 'Note') : 'Note';
  const noteTitle = getTitleInputElement()?.value || (currentNote && currentNote.title) || getNoteEditorTitle() || defaultTitle;
  const ta = getMainEditorElement();
  const taInput = ta as unknown as { value?: string } | null;
  const rawHTML = (ta && ta.contentEditable === 'true') ? ta.innerHTML : (currentNote?.mainHTML || taInput?.value || '');

  overlayWin()._currentShareNoteData = {
    title: noteTitle,
    // Pictures that were not scrolled to are only placeholders in the editor
    mainHTML: rawHTML.includes('data-pending-asset=') ? await resolveNoteImages(await processAndExternalizeImages(rawHTML)) : rawHTML
  };

  switchShareTab(_activeShareTab || 'slack');
  openAppModal('modal-note-share');
}
overlayWin().openNoteShareModal = openNoteShareModal;

// WorkspaceModals renders the active tab and shows the text or, on the email tab, the preview.
export function switchShareTab(tab: string): void {
  _activeShareTab = tab;
  const defaultTitle = typeof t === 'function' ? (t('common.note') || 'Note') : 'Note';
  const data = (overlayWin()._currentShareNoteData as { title: string; mainHTML: string } | undefined) || { title: defaultTitle, mainHTML: '' };

  if (tab === 'slack') {
    _setUI('shareExport', { text: NoteShareFormatter.formatForSlack(data.title, data.mainHTML), emailPreview: '' });
  } else if (tab === 'email') {
    const emailHTML = NoteShareFormatter.formatForEmail(data.title, data.mainHTML);
    _setUI('shareExport', { text: emailHTML, emailPreview: sanitizeUntrustedHtml(emailHTML) });
  } else if (tab === 'markdown') {
    _setUI('shareExport', { text: NoteShareFormatter.formatForMarkdown(data.title, data.mainHTML), emailPreview: '' });
  }
}
overlayWin().switchShareTab = switchShareTab;

let _shareCopiedTimer: ReturnType<typeof setTimeout> | null = null;

export async function copyFormattedShareText(): Promise<void> {
  const text = _uiRepo('shareExport')?.get('text') || '';
  const data = overlayWin()._currentShareNoteData as { title: string; mainHTML: string } | undefined;

  try {
    if (_activeShareTab === 'email' && getClipboard() && typeof ClipboardItem !== 'undefined') {
      const blobHTML = new Blob([text], { type: 'text/html' });
      const blobText = new Blob([NoteShareFormatter.formatForMarkdown(data?.title || '', data?.mainHTML || '')], { type: 'text/plain' });
      await getClipboard().write([
        new ClipboardItem({
          'text/html': blobHTML,
          'text/plain': blobText
        })
      ]);
    } else {
      await getClipboard().writeText(text);
    }

    _setUI('shareExport', { isCopied: true });
    if (_shareCopiedTimer) clearTimeout(_shareCopiedTimer);
    _shareCopiedTimer = setTimeout(() => _setUI('shareExport', { isCopied: false }), 2500);
    toast(t('share.copiedSuccess') || 'Copied to clipboard!');
  } catch (err: unknown) {
    toast(t('common.copyFailed', { message: (err as { message?: string })?.message || String(err) }), true);
  }
}
overlayWin().copyFormattedShareText = copyFormattedShareText;
