import { _getGlobalScope, _emitFirebaseSyncEvent } from './scope';
import { definePart } from './service';
import type {
  FirebaseEncryptedBlock,
  FirebaseNoteRecord,
  FirebasePendingNoteItem,
  FirebaseDocRecord,
  FirebaseConflict,
  FirebaseBridgeApi,
} from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare function mergeEdits(base: unknown, mine: unknown, current: unknown): unknown;
declare function mergeProposals(current: unknown, changes: unknown): unknown;

/** Edits of the same note or list on several devices. */
export const conflictsPart = definePart({
  // ── Edits of the same note on several devices ──
  // Per note: the version (updatedAt) in the cloud this device knows, followed by those it was sending since.
  _cloudVersions: new Map<string, number[]>(),

  async _saveCloudVersions(): Promise<void> {
    try { await VaultIDBStorage.saveMeta('cloud_versions', Array.from(this._cloudVersions.entries())); } catch (e) {}
  },

  async _loadCloudVersions(): Promise<void> {
    this._cloudVersions.clear();
    this._docVersionsHere.clear();
    try {
      const saved = await VaultIDBStorage.getMeta<Array<[string, number[]]>>('cloud_versions');
      if (Array.isArray(saved)) this._cloudVersions = new Map(saved);
    } catch (e) {}
  },

  /**
   * Compares an unsent edit with the note in the cloud, which another device can have changed.
   * 'accept': there is no edit to keep. 'send': the edit can be sent. 'merged': the same, but it now has
   * the other device's text or details. 'wait': the user must choose between two texts.
   */
  async _reconcilePendingNote(
    bridge: FirebaseBridgeApi, cleanId: string, remoteMeta: FirebaseNoteRecord | FirebaseEncryptedBlock | null | undefined,
  ): Promise<'accept' | 'send' | 'merged' | 'wait'> {
    const pending = this.state.pendingQueue.get(cleanId);
    if (!pending) return 'accept';
    const version = Number(remoteMeta?.updatedAt) || 0;
    if (!remoteMeta || !version) return 'send';
    const conflict = this.state.conflicts.get(cleanId);
    if (conflict?.remoteVersion === version) return 'wait';
    if (remoteMeta.deleted && !pending.deleted && version >= pending.updatedAt) {
      await this._makeNewerThan(cleanId, pending, version); // other devices ignore what is older than the deletion
      return 'send';
    }
    const known = this._cloudVersions.get(cleanId);
    if (version === pending.updatedAt || known?.includes(version)) return 'send';
    if (!known && version <= pending.updatedAt) return 'send';
    if (remoteMeta.deleted) { // an edit is worth more than a deletion
      this.state.conflicts.delete(cleanId);
      return 'send';
    }
    if (pending.deleted) {
      if (version <= pending.updatedAt) return 'send';
      this.state.pendingQueue.delete(cleanId);
      return 'accept';
    }
    if (!remoteMeta.ciphertext || !remoteMeta.iv || !this.state.masterKey) return 'send';

    let details: FirebaseNoteRecord;
    let remoteHtml: string | null = null;
    const body = typeof bridge.getNoteBody === 'function' ? await bridge.getNoteBody(this.state.userId, cleanId) : null;
    try {
      details = await this._open<FirebaseNoteRecord>('note-meta', cleanId, remoteMeta);
      if (body?.ciphertext) {
        const text = await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, body);
        remoteHtml = text.contentHtml ?? text.html ?? '';
      }
    } catch (e) {
      this._unreadableRecords.set(`note:${cleanId}`, remoteMeta as Record<string, unknown>); // a copy is kept when sending
      return 'send';
    }
    if (this.state.pendingQueue.get(cleanId) !== pending) return this._reconcilePendingNote(bridge, cleanId, remoteMeta);

    const isTextChanged = pending.bodyChanged !== false;
    if (isTextChanged && remoteHtml !== null && remoteHtml.trim() !== String(pending.contentHtml || '').trim()) {
      const remoteNote = { ...details, id: cleanId, contentHtml: remoteHtml, html: remoteHtml, updatedAt: version };
      const found = await this.detectConflict(cleanId, remoteNote);
      if (found) {
        found.remoteVersion = version;
        return 'wait';
      }
      return 'send';
    }

    // The text was changed there at most, so only the details are both
    const mine = (pending.metaPayload || {}) as FirebaseNoteRecord;
    const isRemoteNewer = version > pending.updatedAt;
    const contentHtml = remoteHtml ?? pending.contentHtml ?? '';
    const metaPayload = {
      ...this._mergeMeta(mine, { ...details, updatedAt: version }),
      ...(isRemoteNewer ? { title: details.title || mine.title, date: details.date || mine.date } : {}),
      id: cleanId,
      bodyHash: this._hashContent(contentHtml),
      updatedAt: Math.max(pending.updatedAt, version) + 1, // another version, as another window can have the same edit
    } as FirebaseNoteRecord;
    const merged: FirebasePendingNoteItem = {
      ...pending, metaPayload: metaPayload as unknown as Record<string, unknown>, contentHtml, bodyChanged: false, updatedAt: metaPayload.updatedAt as number,
    };
    const docRecord: FirebaseNoteRecord = { ...metaPayload, contentHtml, html: contentHtml, deleted: false };
    this.state.pendingQueue.set(cleanId, merged);
    this.state.conflicts.delete(cleanId);
    this._cloudVersions.set(cleanId, [version]);
    this._setLocalCache(cleanId, docRecord);
    this._updateManifestCache(cleanId, metaPayload);
    try {
      await VaultIDBStorage.appendWAL({
        id: `wal_note_${cleanId}_${merged.updatedAt}`, type: 'note', targetId: cleanId,
        payload: { cleanId, metaPayload, docRecord, pendingItem: merged }, timestamp: merged.updatedAt,
      });
      await VaultIDBStorage.putNote(docRecord);
    } catch (e) {}
    return 'merged';
  },

  async _makeNewerThan(cleanId: string, pending: FirebasePendingNoteItem, version: number): Promise<void> {
    const updatedAt = version + 1;
    const metaPayload = { ...pending.metaPayload, updatedAt } as FirebaseNoteRecord;
    const contentHtml = pending.contentHtml || '';
    const newer = { ...pending, metaPayload: metaPayload as unknown as Record<string, unknown>, updatedAt } as FirebasePendingNoteItem;
    const docRecord: FirebaseNoteRecord = { ...metaPayload, contentHtml, html: contentHtml, deleted: false };
    this.state.pendingQueue.set(cleanId, newer);
    this.state.conflicts.delete(cleanId);
    this._setLocalCache(cleanId, docRecord);
    this._updateManifestCache(cleanId, metaPayload);
    try {
      await VaultIDBStorage.appendWAL({
        id: `wal_note_${cleanId}_${updatedAt}`, type: 'note', targetId: cleanId,
        payload: { cleanId, metaPayload, docRecord, pendingItem: newer }, timestamp: updatedAt,
      });
      await VaultIDBStorage.putNote(docRecord);
    } catch (e) {}
  },

  /** The same for a document. Lists are merged by entry; of others, this device's unsent edit is kept. */
  async _reconcilePendingDoc(docKey: string, remoteDoc: FirebaseDocRecord): Promise<'accept' | 'send' | 'merged'> {
    const pending = this.state.pendingDocsQueue?.get(docKey);
    if (!pending) return 'accept';
    const versionKey = `doc:${docKey}`;
    const version = Number(remoteDoc.updatedAt) || 0;
    if (!version || version === pending.updatedAt || this._cloudVersions.get(versionKey)?.includes(version)) return 'send';

    let merged = pending.data;
    let base = pending.base;
    if (this.MERGED_DOCS.has(docKey) && !pending.deleted && !remoteDoc.deleted && remoteDoc.ciphertext && remoteDoc.iv && this.state.masterKey) {
      try {
        const decrypted = await this._open<{ data?: unknown }>('doc', docKey, remoteDoc);
        const remote = decrypted.data !== undefined ? decrypted.data : decrypted;
        if (this.state.pendingDocsQueue.get(docKey) !== pending) return await this._reconcilePendingDoc(docKey, remoteDoc);
        merged = docKey === 'planner__proposals'
          ? mergeProposals(remote, pending.data)
          : mergeEdits(base === undefined ? undefined : JSON.parse(base), pending.data, remote);
        base = JSON.stringify(remote);
      } catch (e) {
        this._unreadableRecords.set(versionKey, remoteDoc as unknown as Record<string, unknown>); // a copy is kept when sending
        return 'send';
      }
    }
    const isChanged = JSON.stringify(merged) !== JSON.stringify(pending.data);
    // Other data needs another version, or another window with the same edit would replace it
    const ownVersion = (pending.updatedAt || 0) + (isChanged ? 1 : 0);
    const record: FirebaseDocRecord = { ...pending, data: merged, updatedAt: Math.max(ownVersion, version + 1) };
    this._docVersionsHere.set(docKey, record.updatedAt!);
    this._cloudVersions.set(versionKey, [version]);
    this.state.pendingDocsQueue.set(docKey, { ...record, ...(base === undefined ? {} : { base }) });
    if (!record.deleted) this.state.docsCache.set(docKey, merged);
    await this._storePendingDoc(docKey, record, base);
    return isChanged ? 'merged' : 'send';
  },

  async _storePendingDoc(docKey: string, record: FirebaseDocRecord, base?: string): Promise<void> {
    const { base: _base, ...docRecord } = record;
    try {
      await VaultIDBStorage.appendWAL({
        id: `wal_doc_${docKey}_${record.updatedAt}`,
        type: record.deleted ? 'delete_doc_item' : 'doc_item',
        targetId: docKey,
        payload: { docKey, docRecord: base === undefined ? docRecord : { ...docRecord, base } },
        timestamp: record.updatedAt,
      });
      await VaultIDBStorage.putRecord('docs', docRecord as unknown as Record<string, unknown>);
    } catch (e) {}
  },

  // ── Sync Conflict Management & History Archival ──
  async detectConflict(cleanId: string, remoteNote: FirebaseNoteRecord | null | undefined): Promise<FirebaseConflict | null> {
    if (!cleanId || !remoteNote) return null;
    const normalizedId = this._normalizeId(cleanId);
    const localDoc = this.state.localCache.get(normalizedId);
    const hasPending = this.state.pendingQueue.has(normalizedId);

    if (!localDoc || localDoc.deleted) {
      return null;
    }

    const localNote = await this.getNote(normalizedId);
    if (!localNote) return null;

    const localContent = String(localNote.contentHtml || localNote.html || '').trim();
    const remoteContent = String(remoteNote.contentHtml || remoteNote.html || '').trim();

    // If contents are strictly identical, no conflict exists
    if (localContent === remoteContent) {
      return null;
    }

    // A conflict ONLY exists if this local device has pending uncommitted/unflushed edits
    // that clash with divergent remote edits.
    // If local has NO pending edits, this is a clean fast-forward remote update.
    if (hasPending) {
      const conflict: FirebaseConflict = {
        id: normalizedId,
        path: localNote.path || `notes/${normalizedId}.html`,
        localNote,
        remoteNote,
        detectedAt: Date.now()
      };
      this.state.conflicts.set(normalizedId, conflict);
      this._notifyStatus(`Conflict detected on note ${normalizedId}`);
      _emitFirebaseSyncEvent('sync:conflict', { conflict });
      return conflict;
    }

    return null;
  },

  /** The versions known before stay known: one that this device was still sending can arrive after the other one. */
  _addSeenVersion({ id, remoteVersion }: FirebaseConflict): void {
    if (remoteVersion) this._cloudVersions.set(id, [...(this._cloudVersions.get(id) || []).slice(-9), remoteVersion]);
  },

  hasConflict(noteId: string): boolean {
    if (!this.state.conflicts) return false;
    return this.state.conflicts.has(this._normalizeId(noteId));
  },

  getConflict(noteId: string): FirebaseConflict | null {
    if (!this.state.conflicts) return null;
    return this.state.conflicts.get(this._normalizeId(noteId)) || null;
  },

  listConflicts(): FirebaseConflict[] {
    if (!this.state.conflicts) return [];
    return Array.from(this.state.conflicts.values());
  },

  /** Sends this device's text, which can have been edited since the conflict was found. */
  async _sendOwnVersion(conflict: FirebaseConflict): Promise<void> {
    const note = (await this.getNote(conflict.id)) || conflict.localNote;
    this._addSeenVersion(conflict);
    this.state.conflicts.delete(conflict.id);
    await this.queueSyncNote({ ...note, updatedAt: Date.now() }, 0);
  },

  async resolveConflict(noteId: string, resolutionChoice: string): Promise<Record<string, unknown>> {
    const cleanId = this._normalizeId(noteId);
    if (resolutionChoice === 'keepA') resolutionChoice = 'keep_local';
    if (resolutionChoice === 'keepB') resolutionChoice = 'keep_remote';
    if (resolutionChoice === 'keepBoth') resolutionChoice = 'keep_both';
    const conflict = this.getConflict(cleanId);
    if (!conflict) {
      return { resolved: false, error: 'Conflict not found' };
    }

    const notePath = conflict.localNote.path || conflict.remoteNote.path || `notes/${cleanId}.html`;
    const storageApi = _getGlobalScope().StorageAPI;

    if (resolutionChoice === 'keep_local') {
      // 1. Archive the declined remote version in Note History (.history/)
      if (storageApi?.saveSnapshot) {
        try {
          await storageApi.saveSnapshot(
            notePath,
            conflict.remoteNote.contentHtml || conflict.remoteNote.html || '',
            'conflict-declined-remote'
          );
        } catch (e) {
          console.warn('Failed to archive declined remote snapshot', e);
        }
      }

      // 2. Commit local note to Firebase cache and queue sync
      await this._sendOwnVersion(conflict);
      this._notifyStatus(`Conflict resolved: kept local note ${cleanId}`);

      return {
        resolved: true,
        choice: 'keep_local',
        note: conflict.localNote,
        archivedVersion: 'remote'
      };
    }

    if (resolutionChoice === 'keep_remote') {
      // 1. Archive the declined local version in Note History (.history/)
      if (storageApi?.saveSnapshot) {
        try {
          await storageApi.saveSnapshot(
            notePath,
            conflict.localNote.contentHtml || conflict.localNote.html || '',
            'conflict-declined-local'
          );
        } catch (e) {
          console.warn('Failed to archive declined local snapshot', e);
        }
      }

      // 2. Remove pending local edit from queue so it won't overwrite remote
      this.state.pendingQueue.delete(cleanId);
      this.state.conflicts.delete(cleanId);
      this._addSeenVersion(conflict);

      // 3. Write remote note content to storage / local vault
      if (storageApi?.writeNoteContent) {
        await storageApi.writeNoteContent(
          notePath,
          conflict.remoteNote.contentHtml || conflict.remoteNote.html || '',
          conflict.remoteNote
        );
      } else {
        await this.queueSyncNote(conflict.remoteNote, 0);
      }

      this._notifyStatus(`Conflict resolved: accepted remote note ${cleanId}`);

      return {
        resolved: true,
        choice: 'keep_remote',
        note: conflict.remoteNote,
        archivedVersion: 'local'
      };
    }

    if (resolutionChoice === 'keep_both') {
      // 1. Local note remains the active note at notePath
      await this._sendOwnVersion(conflict);

      // 2. Create a separate duplicate note for the remote version
      const timestamp = Date.now();
      const copyId = `${cleanId}-conflict-${timestamp}`;
      const copyPath = `notes/${copyId}.html`;
      const copyTitle = `${conflict.remoteNote.title || 'Note'} (Conflict Copy)`;
      const copyNote: FirebaseNoteRecord = {
        ...conflict.remoteNote,
        id: copyId,
        path: copyPath,
        title: copyTitle,
        updatedAt: timestamp
      };

      if (storageApi?.writeNoteContent) {
        await storageApi.writeNoteContent(copyPath, copyNote.contentHtml || copyNote.html || '', copyNote);
      } else {
        await this.queueSyncNote(copyNote, 0);
      }

      this._notifyStatus(`Conflict resolved: kept both as separate notes`);

      return {
        resolved: true,
        choice: 'keep_both',
        note: conflict.localNote,
        copyNote
      };
    }

    return { resolved: false, error: `Invalid resolution choice: ${resolutionChoice}` };
  },
});
