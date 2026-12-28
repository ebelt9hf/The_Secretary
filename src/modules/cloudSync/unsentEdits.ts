import { SyncBroadcastBus } from './broadcast';
import { definePart } from './service';
import type {
  FirebaseNoteRecord,
  FirebasePendingNoteItem,
  FirebaseDocRecord,
  FirebaseAssetRecord,
  LeftEdit,
} from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;

/** Edits that were not sent yet: kept in a journal, sent before the window closes and taken over after a crash. */
export const unsentEditsPart = definePart({
  // ── Adaptive Lifecycle Flush ──
  _lifecycleAttached: false,
  setupLifecycleFlush(): void {
    if (this._lifecycleAttached) return;
    this._lifecycleAttached = true;
    let blurFlushTimer: ReturnType<typeof setTimeout> | null = null;
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state.isUnlocked && this.hasPendingCloudWrites()) {
          this.flushQueue();
        }
        if (!document.hidden) this._checkForChangedPassphrase().catch(() => {}); // offline: checked before writing
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('beforeunload', () => {
        if (this.state.isUnlocked && this.hasPendingCloudWrites()) {
          this.flushQueue();
        }
      });
      window.addEventListener('blur', () => {
        if (blurFlushTimer) clearTimeout(blurFlushTimer);
        blurFlushTimer = setTimeout(() => {
          blurFlushTimer = null;
          if (this.state.isUnlocked && this.hasPendingCloudWrites()) {
            this.flushQueue();
          }
        }, 200);
      });
      window.addEventListener('online', () => {
        if (this.state.isUnlocked && this.hasPendingCloudWrites()) {
          if (this.state.cloudRetryTimer) {
            clearTimeout(this.state.cloudRetryTimer);
            this.state.cloudRetryTimer = null;
          }
          this.state.cloudRetryCount = 0;
          this.flushQueue();
        }
      });
    }
  },

  // ── Edits of a window that closes ──
  /** Call before a window closes. Its unsent edits are in the journal, and the main window sends them from there. */
  leaveEditsToMainWindow(): void {
    const edits: LeftEdit[] = [];
    for (const id of this.state.pendingQueue.keys()) edits.push({ kind: 'note', id, versions: this._cloudVersions.get(id) });
    for (const id of this.state.pendingDocsQueue?.keys() || []) {
      edits.push({ kind: 'doc', id, versions: this._cloudVersions.get(`doc:${id}`) });
    }
    for (const id of this.state.pendingAssetsQueue?.keys() || []) edits.push({ kind: 'asset', id });
    if (edits.length > 0) SyncBroadcastBus.broadcast('EDITS_LEFT', { edits });
  },

  async _takeOverEdits(edits: LeftEdit[]): Promise<void> {
    await this._activeFlushPromise?.catch(() => {});
    for (const { kind, id, versions } of edits) {
      const pending = kind === 'note' ? this.state.pendingQueue : this.state.pendingDocsQueue;
      if (kind === 'asset' || pending?.has(id)) continue;
      // What the edit is based on. This window can know a newer version, which would be replaced without a question.
      const key = kind === 'doc' ? `doc:${id}` : id;
      if (versions) this._cloudVersions.set(key, versions);
      else this._cloudVersions.delete(key);
    }
    await this._recoverFromWAL(new Set(edits.map(({ kind, id }) => `${kind}:${id}`)));
  },

  _walKind(type: string | undefined): 'note' | 'doc' | 'asset' {
    return (/doc|asset/.exec(type || '')?.[0] || 'note') as 'note' | 'doc' | 'asset';
  },

  // ── Write-Ahead Log Recovery ──
  /** Queues the journal's edits, or only those of the given 'kind:id'. */
  async _recoverFromWAL(only: Set<string> | null = null): Promise<number> {
    try {
      const pendingWal = (await VaultIDBStorage.getPendingWAL()).filter(({ type, targetId, timestamp }) => {
        const kind = this._walKind(type);
        if (only && !only.has(`${kind}:${targetId}`)) return false;
        const queue = { note: this.state.pendingQueue, doc: this.state.pendingDocsQueue, asset: this.state.pendingAssetsQueue }[kind];
        return !((queue?.get(targetId || '')?.updatedAt || 0) > (Number(timestamp) || 0)); // edited again meanwhile
      });
      if (!Array.isArray(pendingWal) || pendingWal.length === 0) return 0;
      let recoveredCount = 0;
      for (const entry of pendingWal) {
        if (!entry || !entry.payload) continue;
        const walPayload = entry.payload as Record<string, unknown>;
        if (entry.type === 'note') {
          const cleanId = walPayload.cleanId as string | undefined;
          const docRecord = walPayload.docRecord as FirebaseNoteRecord | undefined;
          const pendingItem = walPayload.pendingItem as FirebasePendingNoteItem | undefined;
          const metaPayload = walPayload.metaPayload as Partial<FirebaseNoteRecord> | undefined;
          if (cleanId && pendingItem) {
            if (docRecord) this.state.localCache.set(cleanId, docRecord);
            if (metaPayload) this._updateManifestCache(cleanId, metaPayload);
            this.state.pendingQueue.set(cleanId, pendingItem);
            recoveredCount++;
          }
        } else if (entry.type === 'meta') {
          const cleanId = walPayload.cleanId as string | undefined;
          const updatedDocRecord = walPayload.updatedDocRecord as FirebaseNoteRecord | undefined;
          const pendingItem = walPayload.pendingItem as FirebasePendingNoteItem | undefined;
          const updatedMetaPayload = walPayload.updatedMetaPayload as Partial<FirebaseNoteRecord> | undefined;
          if (cleanId && pendingItem) {
            if (updatedDocRecord) this.state.localCache.set(cleanId, updatedDocRecord);
            if (updatedMetaPayload) this._updateManifestCache(cleanId, updatedMetaPayload);
            this.state.pendingQueue.set(cleanId, pendingItem);
            recoveredCount++;
          }
        } else if (entry.type === 'delete_note') {
          const cleanId = walPayload.cleanId as string | undefined;
          const docRecord = walPayload.docRecord as (FirebaseNoteRecord & FirebasePendingNoteItem) | undefined;
          if (cleanId) {
            if (docRecord) {
              this.state.localCache.set(cleanId, docRecord);
              this.state.pendingQueue.set(cleanId, docRecord);
            }
            if (this.state.manifestCache) this.state.manifestCache.delete(cleanId);
            recoveredCount++;
          }
        } else if (entry.type === 'doc_item' || entry.type === 'delete_doc_item') {
          const docKey = walPayload.docKey as string | undefined;
          const docRecord = walPayload.docRecord as FirebaseDocRecord | undefined;
          if (docKey && docRecord) {
            if (!this.state.pendingDocsQueue) this.state.pendingDocsQueue = new Map();
            const base = this.state.pendingDocsQueue.get(docKey)?.base ?? docRecord.base;
            this.state.pendingDocsQueue.set(docKey, base === undefined ? docRecord : { ...docRecord, base });
            if (docRecord.deleted) this.state.docsCache?.delete(docKey);
            else if (docRecord.data !== undefined) this.state.docsCache?.set(docKey, docRecord.data);
            recoveredCount++;
          }
        } else if (entry.type === 'asset' || entry.type === 'delete_asset') {
          const normalizedId = walPayload.normalizedId as string | undefined;
          const assetRecord = walPayload.assetRecord as FirebaseAssetRecord | undefined;
          if (normalizedId && assetRecord) {
            if (!this.state.pendingAssetsQueue) this.state.pendingAssetsQueue = new Map();
            this.state.pendingAssetsQueue.set(normalizedId, assetRecord);
            recoveredCount++;
          }
        }
      }
      if (recoveredCount > 0) {
        this.state.status = this.STATUS.SYNCING;
        this._notifyStatus(`Recovered ${recoveredCount} pending writes from journal`);
        setTimeout(() => this.flushQueue(), 50);
      }
      return recoveredCount;
    } catch (err) {
      console.warn('[FirebaseSyncService] WAL recovery error:', err);
      return 0;
    }
  },
});
