// The dialog for a note that was changed in two places.
import { closeAppModal, openAppModal } from '../../store/modalStore';
import { getContainerElement } from '../../store/noteEditorHostStore';
import { reloadNoteFromDisk } from './history';
import { firebaseSyncService, setNoteEditorUI } from './shared';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function sanitizeHtmlContent(html: string): string;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function scheduleSyncRefresh(needs: { manifest?: boolean; filters?: boolean }): void;

export interface OverlaySyncConflictItem {
  id: string;
  localNote: { updatedAt?: string | number; contentHtml?: string; html?: string };
  remoteNote: { updatedAt?: string | number; contentHtml?: string; html?: string };
}

function openConflictResolverModal(controller: typeof ConflictResolverController, conflict: OverlaySyncConflictItem): void {
  if (!conflict) return;
  controller.activeConflict = conflict;

  // Local info
  const localMetaEl = getContainerElement('conflict-local-meta');
  const localPreviewEl = getContainerElement('conflict-local-preview');
  const remoteMetaEl = getContainerElement('conflict-remote-meta');
  const remotePreviewEl = getContainerElement('conflict-remote-preview');
  if (!localMetaEl && !localPreviewEl && !remoteMetaEl && !remotePreviewEl) return;

  if (localMetaEl) {
    const localDate = conflict.localNote.updatedAt ? new Date(conflict.localNote.updatedAt).toLocaleString() : '';
    localMetaEl.textContent = localDate;
  }
  const safeSanitize = (raw: string): string => {
    if (typeof sanitizeHtmlContent === 'function') {
      return sanitizeHtmlContent(raw);
    }
    if (typeof escH === 'function') {
      return `<pre style="white-space:pre-wrap;margin:0;font-family:inherit;">${escH(raw)}</pre>`;
    }
    const div = document.createElement('div');
    div.textContent = String(raw || '');
    return `<pre style="white-space:pre-wrap;margin:0;font-family:inherit;">${div.innerHTML}</pre>`;
  };

  const rawLocal = conflict.localNote.contentHtml || conflict.localNote.html || `<p><em>${escH(t('todo.empty'))}</em></p>`;
  if (localPreviewEl) {
    localPreviewEl.innerHTML = safeSanitize(rawLocal);
  }

  // Remote info
  if (remoteMetaEl) {
    const remoteDate = conflict.remoteNote.updatedAt ? new Date(conflict.remoteNote.updatedAt).toLocaleString() : '';
    remoteMetaEl.textContent = remoteDate;
  }
  const rawRemote = conflict.remoteNote.contentHtml || conflict.remoteNote.html || `<p><em>${escH(t('todo.empty'))}</em></p>`;
  if (remotePreviewEl) {
    remotePreviewEl.innerHTML = safeSanitize(rawRemote);
  }

  openAppModal('modal-sync-conflict');
}

export const ConflictResolverController = {
  activeConflict: null as OverlaySyncConflictItem | null,

  onConflictDetected(conflict: unknown): void {
    const typedConflict = conflict as OverlaySyncConflictItem | null | undefined;
    if (!typedConflict) return;
    if (typeof currentNote !== 'undefined' && currentNote) {
      const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
      if (currentId === typedConflict.id) {
        this.showBanner();
        return;
      }
    }
    // Opening the note shows the banner; until then the edit is not sent
    const { title } = typedConflict.localNote as { title?: string };
    if (typeof toast === 'function') toast([title, t('sync.conflictDetectedBanner')].filter(Boolean).join(': '), true);
  },

  checkActiveNoteConflict(): void {
    if (typeof currentNote === 'undefined' || !currentNote) {
      this.hideBanner();
      return;
    }
    const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
    if (firebaseSyncService()?.hasConflict?.(currentId)) {
      this.showBanner();
    } else {
      this.hideBanner();
    }
  },

  showBanner(): void {
    setNoteEditorUI('isConflictBannerVisible', true);
  },

  hideBanner(): void {
    setNoteEditorUI('isConflictBannerVisible', false);
  },

  dismissBanner(): void {
    this.hideBanner();
  },

  openModalForCurrentNote(): void {
    if (typeof currentNote === 'undefined' || !currentNote) return;
    const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
    const conflict = firebaseSyncService()?.getConflict?.(currentId);
    if (conflict) {
      openConflictResolverModal(this, conflict);
    }
  },

  openModal: function(conflict: OverlaySyncConflictItem): void {
    openConflictResolverModal(this, conflict);
  },

  async resolve(choice: string): Promise<void> {
    if (!this.activeConflict) return;
    const noteId = this.activeConflict.id;
    try {
      const res = await firebaseSyncService()?.resolveConflict?.(noteId, choice);
      if (!res?.resolved) {
        if (typeof toast === 'function') toast(res?.error || t('sync.conflictResolveFailed'), true);
        return;
      }

      this.hideBanner();
      closeAppModal('modal-sync-conflict');

      if (choice === 'keep_remote') {
        if (typeof reloadNoteFromDisk === 'function') {
          await reloadNoteFromDisk();
        }
      }

      if (choice === 'keep_both') {
        const { id, path } = (res.copyNote || {}) as { id?: string; path?: string };
        scheduleSyncRefresh({ manifest: true, filters: true });
        broadcastSync({ type: 'NOTE_SAVED', noteId: id, path }); // the board is in the main window
      }

      const toastMsg = (typeof t === 'function' ? t('sync.conflictResolvedToast') : null) || 'Conflict resolved! The unselected version has been saved to Note History.';
      if (typeof toast === 'function') toast(toastMsg);
    } catch (err: unknown) {
      console.error(t('sync.conflictResolveFailed'), err);
      if (typeof toast === 'function') toast((err as { message?: string })?.message || String(err), true);
    }
  }
};
window.ConflictResolverController = ConflictResolverController;
