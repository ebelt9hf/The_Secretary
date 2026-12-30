import { SyncBroadcastBus } from './broadcast';
import { definePart } from './service';
import type { FirebaseNoteRecord, FirebasePendingNoteItem } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;

const NOTES_PER_PAGE = 100;
const PARTS_AT_ONCE = 4;

/** Reading and writing notes. */
export const notesPart = definePart({
  // ── High Performance CRUD on Local Firestore Cache ──
  _normalizeId(noteId: string | null | undefined): string {
    if (!noteId) return '';
    let cleaned = String(noteId)
      .trim()
      .replace(/\\/g, '/')
      .replace(/^notes\//i, '')
      .replace(/\.html$/i, '')
      .replace(/\.\./g, '') // remove directory traversal tokens
      .replace(/[^a-zA-Z0-9_\-\.]/g, '_'); // sanitize to safe characters

    // Prevent __proto__, prototype, constructor, double-dot or Firestore reserved __.*__ prefixes
    if (/^__.*__$/.test(cleaned) || cleaned === '__proto__' || cleaned === 'prototype' || cleaned === 'constructor' || cleaned === '.' || cleaned === '..' || !cleaned) {
      cleaned = 'sanitized_note_' + Math.random().toString(36).slice(2, 8);
    }
    return cleaned;
  },

  async saveNote(id: string, contentHtml: string, noteData: Partial<FirebaseNoteRecord> = {}): Promise<void> {
    return await this.queueSyncNote({
      ...noteData,
      id,
      contentHtml
    }, 0);
  },

  /** Other devices ignore a note that seems older than the one they have, such as if this clock is slow. */
  _nextVersion(cleanId: string, updatedAt = Date.now()): number {
    return Math.max(updatedAt, ...(this._cloudVersions.get(cleanId) || []).map((version) => version + 1));
  },

  async queueSyncNote(noteData: Partial<FirebaseNoteRecord> | null | undefined, debounceMs = 5000): Promise<void> {
    if (this.state.status === this.STATUS.DECLINED) {
      console.warn('FirebaseSyncService: cannot sync note, app version is declined');
      return;
    }
    if (!noteData || !noteData.id) return;
    if (!this.state.isUnlocked || !this.state.masterKey) {
      console.warn('FirebaseSyncService: cannot sync note while vault is locked');
      return;
    }

    const cleanId = this._normalizeId(noteData.id);
    const contentHtml = noteData.contentHtml !== undefined ? noteData.contentHtml : (noteData.html || '');
    const bodyHash = this._hashContent(contentHtml);
    const now = this._nextVersion(cleanId, noteData.updatedAt);
    const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
    let resolvedTitle = noteData.title || 'Untitled';
    if (isDummy(resolvedTitle, cleanId) && contentHtml) {
      const titleMatch = contentHtml.match(/<title[^>]*>([^<]+)<\/title>/i) || contentHtml.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([^<]+)<\/h1>/i) || contentHtml.match(/<h1[^>]*>([^<]+)<\/h1>/i);
      if (titleMatch && titleMatch[1]?.trim() && !isDummy(titleMatch[1].trim(), cleanId)) {
        resolvedTitle = titleMatch[1].trim();
      }
    }

    const metaPayload = {
      id: cleanId,
      path: noteData.path || `notes/${cleanId}.html`,
      title: resolvedTitle,
      date: noteData.date || '',
      tags: Array.isArray(noteData.tags) ? noteData.tags : [],
      workstream: noteData.workstream || '',
      pinned: !!noteData.pinned,
      archived: !!noteData.archived,
      favorite: !!noteData.favorite,
      bodyHash,
      updatedAt: now,
      deleted: false,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };

    let existingRecord: FirebaseNoteRecord | null | undefined = this.state.localCache.get(cleanId);
    if (!existingRecord) {
      try { existingRecord = await VaultIDBStorage.getNote(cleanId); } catch (e) {}
    }

    let bodyChanged = true;
    if (existingRecord) {
      if (existingRecord.bodyHash === bodyHash || existingRecord.contentHtml === contentHtml) {
        bodyChanged = false;
      }
    }
    const unsent = this.state.pendingQueue.get(cleanId);
    if (unsent && (unsent.deleted || unsent.bodyChanged !== false)) bodyChanged = true; // the cloud has an older text

    // 1. Plaintext Local Working Document (0ms local latency, sub-ms indexing)
    const docRecord: FirebaseNoteRecord = {
      ...metaPayload,
      contentHtml,
      html: contentHtml
    };

    // 2. Write to in-memory L1 Cache & persistent IndexedDB L2 Cache in plaintext
    this.state.localCache.set(cleanId, docRecord);
    this._updateManifestCache(cleanId, metaPayload);

    // Queue for wire encryption & cloud sync
    const pendingItem: FirebasePendingNoteItem = {
      id: cleanId,
      metaPayload,
      contentHtml,
      bodyChanged,
      updatedAt: now,
      deleted: false
    };
    this.state.pendingQueue.set(cleanId, pendingItem);
    this.state.status = this.STATUS.SYNCING;
    this._notifyStatus();

    // Append to Write-Ahead Log (WAL)
    const walId = `wal_note_${cleanId}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'note',
        targetId: cleanId,
        payload: {
          cleanId,
          metaPayload,
          docRecord,
          pendingItem
        },
        timestamp: now
      });
    } catch (e) {}

    // Broadcast update across open windows/tabs via local bus
    SyncBroadcastBus.broadcast('NOTE_UPDATED', {
      cleanId,
      docRecord,
      metaPayload
    });

    try {
      await VaultIDBStorage.putNote(docRecord);
    } catch (e) {
      console.warn('Failed to persist note in IndexedDB', e);
    }

    // 3. Debounce Cloud Upload
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
  },

  async updateNoteMetadata(noteId: string, metaUpdates: Partial<FirebaseNoteRecord> = {}, debounceMs = 5000): Promise<void> {
    const cleanId = this._normalizeId(noteId);
    if (!cleanId || !this.state.isUnlocked || !this.state.masterKey) return;

    let existingRecord: FirebaseNoteRecord | null | undefined = this.state.localCache.get(cleanId);
    if (!existingRecord) {
      try { existingRecord = await VaultIDBStorage.getNote(cleanId); } catch (e) {}
    }
    if (!existingRecord) return;

    let existingMeta: FirebaseNoteRecord = existingRecord;
    const encIv = existingRecord.meta?.iv || existingRecord.iv;
    const encCiphertext = existingRecord.meta?.ciphertext || existingRecord.ciphertext;
    if (encIv && encCiphertext) {
      try {
        const dec = await this._open<FirebaseNoteRecord>('note-meta', cleanId, existingRecord.meta?.ciphertext ? existingRecord.meta : existingRecord);
        if (dec) existingMeta = dec;
      } catch (e) {}
    }

    const now = this._nextVersion(cleanId);
    const unsent = this.state.pendingQueue.get(cleanId);
    const updatedMetaPayload: FirebaseNoteRecord = {
      ...existingMeta,
      ...metaUpdates,
      id: cleanId,
      path: existingMeta.path || `notes/${cleanId}.html`,
      updatedAt: now,
      deleted: false,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };

    const updatedDocRecord: FirebaseNoteRecord = {
      ...existingRecord,
      ...updatedMetaPayload
    };

    this.state.localCache.set(cleanId, updatedDocRecord);
    this._updateManifestCache(cleanId, updatedMetaPayload);

    const pendingItem: FirebasePendingNoteItem = {
      id: cleanId,
      metaPayload: updatedMetaPayload,
      contentHtml: updatedDocRecord.contentHtml || updatedDocRecord.html || '',
      bodyChanged: Boolean(unsent && !unsent.deleted && unsent.bodyChanged !== false),
      updatedAt: now,
      deleted: false
    };
    this.state.pendingQueue.set(cleanId, pendingItem);
    this.state.status = this.STATUS.SYNCING;
    this._notifyStatus();

    // Append to WAL
    const walId = `wal_meta_${cleanId}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'meta',
        targetId: cleanId,
        payload: {
          cleanId,
          updatedMetaPayload,
          updatedDocRecord,
          pendingItem
        },
        timestamp: now
      });
    } catch (e) {}

    // Broadcast update across open windows/tabs
    SyncBroadcastBus.broadcast('NOTE_UPDATED', {
      cleanId,
      docRecord: updatedDocRecord,
      metaPayload: updatedMetaPayload
    });

    try {
      await VaultIDBStorage.putNote(updatedDocRecord);
    } catch (e) {
      console.warn('Failed to persist note metadata in IndexedDB', e);
    }

    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
  },

  async deleteNote(noteId: string, debounceMs = 5000): Promise<void> {
    const cleanId = this._normalizeId(noteId);
    if (!cleanId) return;
    if (!this.state.isUnlocked || !this.state.masterKey) return;

    const now = Date.now();
    const docRecord: FirebaseNoteRecord & FirebasePendingNoteItem = {
      id: cleanId,
      deleted: true,
      updatedAt: now,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };

    this.state.localCache.set(cleanId, docRecord);
    if (this.state.manifestCache) {
      this.state.manifestCache.delete(cleanId);
    }
    this.state.pendingQueue.set(cleanId, docRecord);
    this.state.status = this.STATUS.SYNCING;
    this._notifyStatus();

    // Append deletion to WAL
    const walId = `wal_del_${cleanId}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'delete_note',
        targetId: cleanId,
        payload: {
          cleanId,
          docRecord
        },
        timestamp: now
      });
    } catch (e) {}

    // Broadcast deletion
    SyncBroadcastBus.broadcast('NOTE_DELETED', { cleanId });

    try {
      await VaultIDBStorage.putNote(docRecord);
    } catch (e) {
      console.warn('Failed to update note deletion in IndexedDB', e);
    }

    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
  },

  async hasNote(noteId: string): Promise<boolean> {
    if (!this.state.isUnlocked) return false;
    const cleanId = this._normalizeId(noteId);
    if (this.state.localCache.has(cleanId)) {
      const doc = this.state.localCache.get(cleanId);
      return !!(doc && !doc.deleted && (!doc.meta || !doc.meta.deleted));
    }
    if (this.state.manifestCache && this.state.manifestCache.has(cleanId)) {
      return true;
    }
    try {
      const doc = await VaultIDBStorage.getNote(cleanId);
      return !!(doc && !doc.deleted && (!doc.meta || !doc.meta.deleted));
    } catch (e) {
      return false;
    }
  },

  /** StorageAPI keeps its own copies in the same store, which can be of a folder's note. */
  _isVaultNoteRecord(record: { content?: unknown; contentHtml?: unknown } | null | undefined): boolean {
    return Boolean(record) && (record!.content === undefined || record!.contentHtml !== undefined);
  },

  /**
   * Downloads many notes in pages, which takes far fewer requests than one by one. `onNotes` gets each page.
   * Notes it does not give are missing, unreadable or could not be downloaded: getNote() decides about those.
   */
  async downloadNotes(ids: string[], onNotes: (notes: FirebaseNoteRecord[]) => Promise<void> | void, isStopped?: () => boolean): Promise<void> {
    const bridge = this._getBridge();
    const { userId } = this.state;
    if (!this.state.isUnlocked || !this.state.masterKey || !bridge?.getPage || !userId || userId === 'default_user') return;
    const wanted = new Set(ids);
    const isCurrent = (): boolean => this.state.isUnlocked && this.state.userId === userId && !isStopped?.();
    const loadPage = (afterKey: string | null) => bridge.getPage!(userId, 'vault', afterKey, NOTES_PER_PAGE).catch(() => []);

    // Several parts of the vault at once, because on a phone most of the time is spent waiting for the network.
    // The cloud sorts whole numbers before all other keys, so none of them can be a border.
    const isNumber = (key: string): boolean => /^-?\d+$/.test(key);
    const borders: string[] = [];
    if (wanted.size > PARTS_AT_ONCE * NOTES_PER_PAGE) {
      const sorted = [...wanted].filter((id) => /^[\w-]+$/.test(id) && !isNumber(id)).sort();
      for (let i = 1; i < PARTS_AT_ONCE && sorted.length; i++) borders.push(sorted[Math.floor((sorted.length * i) / PARTS_AT_ONCE)]);
    }
    const isPast = (key: string, end: string | undefined): boolean => end !== undefined && !isNumber(key) && key >= end;

    const downloadPart = async (afterKey: string | null, end: string | undefined): Promise<void> => {
      let page = await loadPage(afterKey);
      while (page.length && wanted.size && isCurrent()) {
        // The next page is on its way while this one is decrypted
        const last = page[page.length - 1].key;
        const next = page.length < NOTES_PER_PAGE || isPast(last, end) ? Promise.resolve([]) : loadPage(last);
        const opened = await Promise.all(page.map(async ({ id, value }) => {
          const cleanId = this._normalizeId(id);
          const record = value as unknown as FirebaseNoteRecord | null;
          if (!wanted.delete(cleanId) || !record || record.deleted || record.meta?.deleted || !record.meta?.ciphertext || !record.body?.ciphertext) return null;
          try {
            const meta = await this._open<FirebaseNoteRecord>('note-meta', cleanId, record.meta);
            const body = meta && await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, record.body);
            if (!meta || !body) return null;
            const contentHtml = body.contentHtml ?? body.html ?? '';
            return { ...meta, id: cleanId, path: meta.path || `notes/${cleanId}.html`, contentHtml, html: contentHtml } as FirebaseNoteRecord;
          } catch (e) {
            return null;
          }
        }));
        if (!isCurrent()) return;
        await onNotes(opened.filter((note): note is FirebaseNoteRecord => Boolean(note)));
        page = await next;
      }
    };
    await Promise.all([null, ...borders].map((afterKey, i) => downloadPart(afterKey, borders[i])));
  },

  async getNote(noteId: string): Promise<FirebaseNoteRecord | null> {
    if (!this.state.isUnlocked || !this.state.masterKey) return null;
    const cleanId = this._normalizeId(noteId);
    let docRecord: FirebaseNoteRecord | null | undefined = this.state.localCache.get(cleanId) || this.state.localCache.get(noteId);

    if (!docRecord) {
      try {
        docRecord = await VaultIDBStorage.getNote(cleanId);
        if (!this._isVaultNoteRecord(docRecord)) docRecord = null;
        if (docRecord) {
          this._setLocalCache(cleanId, docRecord);
        }
      } catch (e) {}
    }

    if (!docRecord) {
      const bridge = this._getBridge();
      if (bridge && this.state.userId && this.state.userId !== 'default_user' && typeof bridge.getNote === 'function') {
        try {
          const remoteDoc = await bridge.getNote(this.state.userId, cleanId);
          if (remoteDoc) {
            docRecord = { ...remoteDoc, id: cleanId };
            this._unreadableRecords.delete(`note:${cleanId}`); // decided again below
          }
        } catch (e) {
          const entry = this.state.manifestCache.get(cleanId);
          if (entry) this._unreadableRecords.set(`note:${cleanId}`, entry as unknown as Record<string, unknown>); // it exists, so it is not empty
        }
      }
    }

    if (!docRecord) return null;
    if (docRecord.deleted || (docRecord.meta && docRecord.meta.deleted)) return null;

    // Plaintext local note: instant return with 0ms crypto overhead
    if (docRecord.contentHtml !== undefined && !docRecord.meta?.ciphertext && !docRecord.ciphertext) {
      this._updateManifestCache(cleanId, docRecord);
      return docRecord;
    }

    // Schema v2: 2-Tier note (legacy or remote encrypted)
    if (docRecord.meta && docRecord.meta.ciphertext && docRecord.meta.iv) {
      try {
        const decryptedMeta = await this._open<FirebaseNoteRecord>('note-meta', cleanId, docRecord.meta);
        if (!decryptedMeta) return null;

        let contentHtml = '';
        if (docRecord.body && docRecord.body.ciphertext && docRecord.body.iv) {
          try {
            const decryptedBody = await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, docRecord.body);
            if (decryptedBody) {
              contentHtml = decryptedBody.contentHtml !== undefined ? decryptedBody.contentHtml : (decryptedBody.html || '');
            }
          } catch (be) {
            console.warn(`Failed to decrypt note body ${cleanId}`, be);
            this._unreadableRecords.set(`note:${cleanId}`, docRecord);
            return null;
          }
        } else {
          // Lazy fetch remote body if not yet cached
          const bridge = this._getBridge();
          if (bridge && this.state.userId && this.state.userId !== 'default_user' && typeof bridge.getNoteBody === 'function') {
            try {
              const remoteBody = await bridge.getNoteBody(this.state.userId, cleanId);
              if (remoteBody && remoteBody.ciphertext) {
                const decBody = await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, remoteBody);
                if (decBody) {
                  contentHtml = decBody.contentHtml !== undefined ? decBody.contentHtml : (decBody.html || '');
                }
              }
            } catch (rbe) {
              this._unreadableRecords.set(`note:${cleanId}`, docRecord);
              return null;
            }
          }
        }

        this._unreadableRecords.delete(`note:${cleanId}`);
        const fullNote: FirebaseNoteRecord = {
          ...decryptedMeta,
          id: cleanId,
          path: decryptedMeta.path || `notes/${cleanId}.html`,
          contentHtml,
          html: contentHtml
        };
        this._setLocalCache(cleanId, fullNote);
        try { await VaultIDBStorage.putNote(fullNote); } catch (e) {}
        this._updateManifestCache(cleanId, fullNote);
        return fullNote;
      } catch (e) {
        this._unreadableRecords.set(`note:${cleanId}`, docRecord);
        console.warn(`Failed to decrypt note meta ${cleanId}`, e);
        return null;
      }
    }

    // Schema v1 legacy note
    if (docRecord.ciphertext && docRecord.iv) {
      try {
        const decrypted = await this._open<FirebaseNoteRecord>('note-meta', cleanId, docRecord);
        if (decrypted) {
          const fullNote: FirebaseNoteRecord = {
            ...decrypted,
            id: cleanId,
            contentHtml: decrypted.contentHtml !== undefined ? decrypted.contentHtml : (decrypted.html || ''),
            html: decrypted.contentHtml !== undefined ? decrypted.contentHtml : (decrypted.html || '')
          };
          this.state.localCache.set(cleanId, fullNote);
          try { await VaultIDBStorage.putNote(fullNote); } catch (e) {}
          this._updateManifestCache(cleanId, fullNote);
          return fullNote;
        }
      } catch (e) {
        this._unreadableRecords.set(`note:${cleanId}`, docRecord);
        console.warn(`Failed to decrypt legacy note ${cleanId}`, e);
        return null;
      }
    }

    return null;
  },

  async getAllNotes(): Promise<FirebaseNoteRecord[]> {
    if (!this.state.isUnlocked || !this.state.masterKey) return [];
    if (this.state.localCache.size === 0) {
      try {
        const idbNotes = await VaultIDBStorage.getAllNotes();
        for (const n of idbNotes) {
          if (n && n.id) this.state.localCache.set(n.id, n);
        }
      } catch (e) {}
    }

    const notes: FirebaseNoteRecord[] = [];
    for (const [id, docRecord] of this.state.localCache.entries()) {
      if (!docRecord) continue;
      if (docRecord.deleted || (docRecord.meta && docRecord.meta.deleted)) continue;

      if (docRecord.contentHtml !== undefined && !docRecord.meta?.ciphertext && !docRecord.ciphertext) {
        notes.push(docRecord);
        this._updateManifestCache(id, docRecord);
        continue;
      }

      const fullNote = await this.getNote(id);
      if (fullNote) {
        notes.push(fullNote);
      }
    }
    return notes;
  },
});
