import { SyncBroadcastBus } from './broadcast';
import { definePart } from './service';
import type { FirebaseDocRecord } from './types';
import { setNotes } from '../../store/domain/notesStore';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const manifest: Array<Record<string, unknown>> | undefined;

/** Reading and writing lists and other documents: todos, planner, colleagues, chat, trash, settings. */
export const docsPart = definePart({
  // ── Generic & Itemized Documents (todos, planner, colleagues, chat, trash, snapshots, stash, settings) ──
  _normalizeDocKey(kind: string, id: string): string {
    const k = String(kind || 'generic').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const i = String(id || 'default').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    return `${k}__${i}`;
  },

  async putDocItem(kind: string, itemId: string, itemData: unknown, debounceMs = 5000): Promise<boolean> {
    return await this.putDoc(kind, itemId, itemData, debounceMs);
  },

  async deleteDocItem(kind: string, itemId: string, debounceMs = 5000): Promise<boolean> {
    return await this.deleteDoc(kind, itemId, debounceMs);
  },

  async getDocItem(kind: string, itemId: string): Promise<unknown> {
    return await this.getDoc(kind, itemId);
  },

  async getDocCollection(kind: string): Promise<unknown[]> {
    if (!this.state.isUnlocked || !this.state.masterKey) return [];
    const prefix = `${String(kind).trim().toLowerCase()}__`;
    const results: unknown[] = [];
    if (!this.state.docsCache) this.state.docsCache = new Map();

    for (const [key, val] of this.state.docsCache.entries()) {
      if (key.startsWith(prefix) && val !== null && val !== undefined) {
        results.push(val);
      }
    }

    try {
      const idbDocs = await VaultIDBStorage.getAllRecords<FirebaseDocRecord>('docs');
      for (const d of idbDocs) {
        if (d && d.id && d.id.startsWith(prefix) && !d.deleted) {
          if (!this.state.docsCache.has(d.id)) {
            if (d.data !== undefined) {
              this.state.docsCache.set(d.id, d.data);
              results.push(d.data);
            } else if (d.ciphertext && d.iv) {
              try {
                const dec = await this._open<{ data?: unknown }>('doc', d.id, d);
                if (dec) {
                  const val = dec.data !== undefined ? dec.data : dec;
                  this.state.docsCache.set(d.id, val);
                  results.push(val);
                }
              } catch (e) {}
            }
          }
        }
      }
    } catch (e) {}
    return results;
  },

  async putDoc(kind: string, id: string, docData: unknown, debounceMs = 5000): Promise<boolean> {
    if (this.state.status === this.STATUS.DECLINED) return false;
    if (!this.state.isUnlocked || !this.state.masterKey) return false;
    const docKey = this._normalizeDocKey(kind, id);
    if (!this.state.pendingDocsQueue) this.state.pendingDocsQueue = new Map();
    let base: string | undefined;
    if (this.MERGED_DOCS.has(docKey) && !this.state.pendingDocsQueue.has(docKey)) {
      try {
        const synced = await VaultIDBStorage.getRecord<FirebaseDocRecord>('docs', docKey);
        if (synced?.data !== undefined && !synced.deleted) base = JSON.stringify(synced.data);
      } catch (e) {}
    }
    const now = this._nextVersion(`doc:${docKey}`);
    this._docVersionsHere.set(docKey, now);

    // 1. Plaintext Local Document Record
    const docRecord: FirebaseDocRecord = {
      id: docKey,
      kind,
      docId: id,
      data: docData,
      updatedAt: now,
      deleted: false,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };

    // 2. Cache in memory & IndexedDB
    if (!this.state.docsCache) this.state.docsCache = new Map();
    this.state.docsCache.set(docKey, docData);
    base = this.state.pendingDocsQueue.get(docKey)?.base ?? base;
    const pendingRecord: FirebaseDocRecord = base === undefined ? docRecord : { ...docRecord, base };
    this.state.pendingDocsQueue.set(docKey, pendingRecord);

    const walId = `wal_doc_${kind}_${id}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'doc_item',
        targetId: docKey,
        payload: {
          docKey,
          docRecord: pendingRecord,
          data: docData
        },
        timestamp: now
      });
    } catch (e) {}

    SyncBroadcastBus.broadcast('DOC_UPDATED', {
      docKey,
      docRecord,
      data: docData
    });

    try {
      await VaultIDBStorage.putRecord('docs', docRecord as unknown as Record<string, unknown>);
    } catch (e) {
      console.warn(`Failed to persist doc ${docKey} in IndexedDB`, e);
    }

    // 3. Debounce Cloud Upload
    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
    return true;
  },

  async getDoc(kind: string, id: string): Promise<unknown> {
    if (!this.state.isUnlocked || !this.state.masterKey) return null;
    const docKey = this._normalizeDocKey(kind, id);
    if (!this.state.docsCache) this.state.docsCache = new Map();
    if (this.state.docsCache.has(docKey)) {
      return this.state.docsCache.get(docKey);
    }

    let docRecord: FirebaseDocRecord | null = null;
    try {
      docRecord = await VaultIDBStorage.getRecord<FirebaseDocRecord>('docs', docKey);
    } catch (e) {}

    if (!docRecord || docRecord.deleted) {
      return null;
    }

    if (docRecord.data !== undefined) {
      this.state.docsCache.set(docKey, docRecord.data);
      return docRecord.data;
    }

    if (docRecord.ciphertext && docRecord.iv) {
      try {
        const decrypted = await this._open<{ data?: unknown }>('doc', docKey, docRecord);
        if (decrypted) {
          const val = decrypted.data !== undefined ? decrypted.data : decrypted;
          this.state.docsCache.set(docKey, val);
          docRecord.data = val;
          delete docRecord.ciphertext;
          delete docRecord.iv;
          try { await VaultIDBStorage.putRecord('docs', docRecord as unknown as Record<string, unknown>); } catch (e) {}
          return val;
        }
      } catch (e) {
        this._unreadableRecords.set(`doc:${docKey}`, docRecord as unknown as Record<string, unknown>);
        console.warn(`Failed to decrypt doc ${docKey}`, e);
      }
    }
    return null;
  },

  async deleteDoc(kind: string, id: string, debounceMs = 5000): Promise<boolean> {
    if (!this.state.isUnlocked || !this.state.masterKey) return false;
    const docKey = this._normalizeDocKey(kind, id);

    if (!this.state.docsCache) this.state.docsCache = new Map();
    if (!this.state.pendingDocsQueue) this.state.pendingDocsQueue = new Map();
    this.state.docsCache.delete(docKey);
    const now = this._nextVersion(`doc:${docKey}`);
    const docRecord: FirebaseDocRecord = {
      id: docKey,
      kind,
      docId: id,
      deleted: true,
      updatedAt: now,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };
    this.state.pendingDocsQueue.set(docKey, docRecord);

    const walId = `wal_deldoc_${kind}_${id}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'delete_doc_item',
        targetId: docKey,
        payload: {
          docKey,
          docRecord
        },
        timestamp: now
      });
    } catch (e) {}

    SyncBroadcastBus.broadcast('DOC_DELETED', { docKey });

    try {
      await VaultIDBStorage.putRecord('docs', docRecord as unknown as Record<string, unknown>);
    } catch (e) {
      console.warn(`Failed to update doc deletion ${docKey} in IndexedDB`, e);
    }

    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
    return true;
  },

  async getAllDocs(kind: string): Promise<Array<{ id: string; data: unknown }>> {
    if (!this.state.isUnlocked || !this.state.masterKey) return [];
    if (!this.state.docsCache) this.state.docsCache = new Map();
    const prefix = `${kind}__`;

    const docsMap = new Map<string, FirebaseDocRecord>();
    try {
      const records: FirebaseDocRecord[] = typeof VaultIDBStorage.getRecordsByIndex === 'function'
        ? await VaultIDBStorage.getRecordsByIndex('docs', 'kind', kind)
        : await VaultIDBStorage.getAllRecords<FirebaseDocRecord>('docs');
      for (const r of records) {
        if (r && r.id && (r.kind === kind || r.id.startsWith(prefix))) {
          docsMap.set(r.id, r);
        }
      }
    } catch (e) {}

    const results: Array<{ id: string; data: unknown }> = [];
    for (const [docKey, r] of docsMap.entries()) {
      if (!r || r.deleted) continue;
      if (this.state.docsCache.has(docKey)) {
        results.push({ id: r.docId || docKey.slice(prefix.length), data: this.state.docsCache.get(docKey) });
        continue;
      }
      if (r.data !== undefined) {
        this.state.docsCache.set(docKey, r.data);
        results.push({ id: r.docId || docKey.slice(prefix.length), data: r.data });
        continue;
      }
      if (r.ciphertext && r.iv) {
        try {
          const decrypted = await this._open<{ data?: unknown }>('doc', docKey, r);
          if (decrypted) {
            const val = decrypted.data !== undefined ? decrypted.data : decrypted;
            this.state.docsCache.set(docKey, val);
            results.push({ id: r.docId || docKey.slice(prefix.length), data: val });
          }
        } catch (e) {
          this._unreadableRecords.set(`doc:${docKey}`, r as unknown as Record<string, unknown>);
          console.warn(`Failed to decrypt doc ${docKey}`, e);
        }
      }
    }
    return results;
  },

  async listDocs(kind: string): Promise<Array<{ id: string; data: unknown }>> {
    return await this.getAllDocs(kind);
  },

  async repairManifestTitles(): Promise<void> {
    if (!this.state.isUnlocked || !this.state.masterKey) return;
    const isDummy = (titleStr: unknown, id: unknown) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(String(titleStr)) || /^note[-_]/.test(String(titleStr));
    const repairedTitles = new Map<string, string>();
    for (const [id, meta] of this.state.manifestCache.entries()) {
      if (isDummy(meta.title, id)) {
        try {
          const note = await this.getNote(id);
          const html = note ? (note.contentHtml || note.html || '') : '';
          if (html) {
            const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i) || html.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([^<]+)<\/h1>/i) || html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
            if (titleMatch && titleMatch[1]?.trim() && !isDummy(titleMatch[1].trim(), id)) {
              meta.title = titleMatch[1].trim();
              meta.updatedAt = Date.now();
              this.state.manifestCache.set(id, meta);
              repairedTitles.set(id, meta.title);
              try {
                const docRecord = this.state.localCache.get(id);
                if (docRecord) {
                  docRecord.title = meta.title;
                  docRecord.updatedAt = meta.updatedAt;
                  await VaultIDBStorage.putRecord('notes', docRecord);
                }
              } catch (e) {}
            }
          }
        } catch (e) {}
      }
    }
    if (repairedTitles.size > 0) {
      try {
        await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
      } catch (e) {}
      // Copy only the titles: cached entries have no tag groups or decisions, and may miss local notes.
      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        setNotes(manifest.map(entry => {
          const title = entry ? repairedTitles.get(this._normalizeId((entry.id || entry.path) as string | undefined)) : null;
          return title && isDummy(entry.title, entry.id) ? { ...entry, title } : entry;
        }));
      }
    }
  },
});
