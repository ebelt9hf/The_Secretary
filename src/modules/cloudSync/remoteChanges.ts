import { getAllNoteSessions, runInNoteSession } from '../../services/noteSessions';
import { _getGlobalScope, _emitFirebaseSyncEvent } from './scope';
import { definePart } from './service';
import type { FirebaseNoteRecord, FirebaseDocRecord, FirebaseBridgeApi } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const currentNote: { id?: string; path?: string } | null | undefined;
declare const noteContentCache: Record<string, unknown> | undefined;

/** Changes that arrive from the cloud. */
export const remoteChangesPart = definePart({
  _vaultRetryCount: 0,
  _vaultRetryTimer: null as ReturnType<typeof setTimeout> | null,

  _isPermissionDeniedError(err: unknown): boolean {
    if (!err) return false;
    const errObj = err as { code?: unknown; message?: unknown };
    const code = String(errObj.code || '').toUpperCase();
    const msg = String(errObj.message || err || '');
    return code === 'PERMISSION_DENIED' || /permission_denied|permission denied/i.test(msg);
  },

  _scheduleRemoteVaultRetry(): void {
    if (this._vaultRetryTimer) return;
    this._vaultRetryCount = (this._vaultRetryCount || 0) + 1;
    const delays = [1000, 2000, 4000, 8000, 16000, 32000];
    const delayMs = delays[Math.min(this._vaultRetryCount - 1, delays.length - 1)];
    this._vaultRetryTimer = setTimeout(() => {
      this._vaultRetryTimer = null;
      if (this.state.isUnlocked && this.state.userId && this.state.userId !== 'default_user') {
        this.listenRemoteVault();
      }
    }, delayMs);
  },

  listenRemoteVault(): () => void {
    const bridge = this._getBridge();
    if (!bridge || !this.state.userId || this.state.userId === 'default_user' || !this.state.isUnlocked) {
      return () => {};
    }
    if (this._remoteUnsubscribe) {
      try { this._remoteUnsubscribe(); } catch (e) {}
      this._remoteUnsubscribe = null;
    }
    if (this._vaultRetryTimer) {
      clearTimeout(this._vaultRetryTimer);
      this._vaultRetryTimer = null;
    }
    this._startAwaitingDownload(bridge);
    if (typeof bridge.listenVaultIndex === 'function') {
      let legacyFallbackChecked = false;
      this._remoteUnsubscribe = bridge.listenVaultIndex(
        this.state.userId,
        this._noticeDownload('notes', async (remoteIndexMap) => {
          this._vaultRetryCount = 0;
          if (this._vaultRetryTimer) {
            clearTimeout(this._vaultRetryTimer);
            this._vaultRetryTimer = null;
          }
          const entries = remoteIndexMap && typeof remoteIndexMap === 'object' ? Object.entries(remoteIndexMap) : [];
          if (entries.length === 0 && !legacyFallbackChecked) {
            legacyFallbackChecked = true;
            // One-time migration for existing vaults that haven't populated vault_index yet
            if (typeof bridge.getAllNotes === 'function') {
              try {
                const legacyNotes = await bridge.getAllNotes(this.state.userId);
                if (Array.isArray(legacyNotes) && legacyNotes.length > 0) {
                  for (const n of legacyNotes) {
                    const nid = this._normalizeId(n?.id || '');
                    if (!nid) continue;
                    if (n.meta && typeof bridge.saveNoteIndex === 'function') {
                      bridge.saveNoteIndex(this.state.userId, nid, {
                        id: nid,
                        meta: n.meta,
                        updatedAt: n.meta.updatedAt || n.updatedAt || Date.now(),
                        deleted: !!n.meta.deleted,
                        schemaVersion: n.meta.schemaVersion || 2
                      }).catch(() => {});
                    }
                  }
                  await this._processRemoteNotesMap(
                    Object.fromEntries(legacyNotes.filter(n => n?.id).map(n => [n.id, n]))
                  );
                  return;
                }
              } catch (e) {}
            }
          }
          if (entries.length === 0) return;

          const changedIds: string[] = [];
          for (const [id, indexEntry] of entries) {
            if (!indexEntry) continue;
            const cleanId = this._normalizeId(id);
            const metaNode = indexEntry.meta && typeof indexEntry.meta === 'object' ? indexEntry.meta : indexEntry;
            if (!this.validateSchemaCompatibility(metaNode)) continue;

            const remoteMetaUpdated = metaNode.updatedAt || indexEntry.updatedAt || 0;
            const existingManifest = this.state.manifestCache.get(cleanId);
            const localDoc = this.state.localCache.get(cleanId);
            const localMetaUpdated = localDoc
              ? (localDoc.meta ? (localDoc.meta.updatedAt || localDoc.updatedAt || 0) : (localDoc.updatedAt || 0))
              : (existingManifest?.updatedAt || 0);

            const outcome = await this._reconcilePendingNote(bridge, cleanId, metaNode);
            if (outcome !== 'accept') {
              if (outcome === 'merged') changedIds.push(cleanId);
              continue;
            }

            if ((localDoc || existingManifest) && localMetaUpdated >= remoteMetaUpdated) {
              if (localMetaUpdated === remoteMetaUpdated) this._cloudVersions.set(cleanId, [remoteMetaUpdated]);
              else if (!metaNode.deleted) this._checkVersion('note-meta', cleanId, Number(remoteMetaUpdated));
              continue;
            }

            if (metaNode.deleted || indexEntry.deleted) {
              if (localDoc?.deleted) continue;
              const delRecord: FirebaseNoteRecord = { id: cleanId, deleted: true, updatedAt: remoteMetaUpdated };
              this._setLocalCache(cleanId, delRecord);
              if (this.state.manifestCache) this.state.manifestCache.delete(cleanId);
              try { await VaultIDBStorage.putNote(delRecord); } catch (e) {}
              this._cloudVersions.set(cleanId, [remoteMetaUpdated]);
              changedIds.push(cleanId);
              continue;
            }

            if (metaNode.ciphertext && metaNode.iv && this.state.masterKey) {
              try {
                const decMeta = await this._open<FirebaseNoteRecord>('note-meta', cleanId, metaNode);
                if (!decMeta) continue;
                const finalMeta: FirebaseNoteRecord = decMeta;

                // Only download body if the note is recent (last few weeks) or already active in localCache
                const isRecent = this._isRecentNoteTimestamp(
                  (finalMeta.updatedAt || finalMeta.modified || finalMeta.date || remoteMetaUpdated) as number | { updatedAt?: unknown; modified?: unknown; date?: unknown },
                );
                const isActiveInRam = Boolean(localDoc && !localDoc.deleted);
                let hasStoredCopy = false; // which would be shown instead of the new text
                if (!isRecent && !isActiveInRam) {
                  try { hasStoredCopy = Boolean(await VaultIDBStorage.getNote(cleanId)); } catch (e) {}
                }
                if (isRecent || isActiveInRam || hasStoredCopy) {
                  let remoteContentHtml = '';
                  let hasRemoteBody = false;
                  let isBodyUnreadable = false;
                  if (typeof bridge.getNoteBody === 'function') {
                    try {
                      const remoteBody = await bridge.getNoteBody(this.state.userId, cleanId);
                      if (remoteBody && remoteBody.ciphertext) {
                        const decBody = await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, remoteBody);
                        if (decBody) {
                          remoteContentHtml = decBody.contentHtml !== undefined ? decBody.contentHtml : (decBody.html || '');
                          hasRemoteBody = true;
                        }
                      }
                    } catch (be) {
                      isBodyUnreadable = true;
                    }
                  }
                  if (isBodyUnreadable) {
                    // Not an empty note. Keep an older copy as it is, to try again at the next change.
                    if (!localDoc && !existingManifest) this._updateManifestCache(cleanId, finalMeta);
                    continue;
                  }
                  let existingBody = localDoc ? (localDoc.contentHtml || localDoc.html || '') : '';
                  if (!existingBody && !hasRemoteBody) {
                    try {
                      const idbDoc = await VaultIDBStorage.getNote(cleanId);
                      if (idbDoc) existingBody = idbDoc.contentHtml || idbDoc.html || '';
                    } catch (idbErr) {}
                  }
                  const finalBody = hasRemoteBody ? remoteContentHtml : existingBody;
                  const combined: FirebaseNoteRecord = {
                    ...finalMeta,
                    id: cleanId,
                    path: finalMeta.path || `notes/${cleanId}.html`,
                    contentHtml: finalBody,
                    html: finalBody,
                    updatedAt: finalMeta.updatedAt || remoteMetaUpdated,
                    deleted: false,
                    schemaVersion: this.SCHEMA_VERSION,
                    appVersion: this.getCurrentVersion(),
                    origin: 'remote_cloud'
                  };
                  this._setLocalCache(cleanId, combined);
                  try { await VaultIDBStorage.putNote(combined); } catch (e) {}
                }
                this._updateManifestCache(cleanId, finalMeta);
                this._cloudVersions.set(cleanId, [remoteMetaUpdated]);
                changedIds.push(cleanId);
              } catch (err) {
                this._unreadableRecords.set(`note:${cleanId}`, indexEntry);
                console.warn(`Failed to decrypt remote note index ${cleanId}:`, err);
              }
            }
          }

          await this._saveCloudVersions();
          if (changedIds.length > 0) {
            try {
              await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
            } catch (e) {}
            await this._showRemoteNotes(changedIds);
          }
        }),
        (err) => {
          this._handleVaultListenerError(err);
        }
      );
      this._listenRemoteDocs(bridge);
      return this._remoteUnsubscribe;
    }

    this._remoteUnsubscribe = bridge.listenVault(
      this.state.userId,
      this._noticeDownload('notes', async (remoteNotesMap) => {
        this._vaultRetryCount = 0;
        if (this._vaultRetryTimer) {
          clearTimeout(this._vaultRetryTimer);
          this._vaultRetryTimer = null;
        }
        await this._processRemoteNotesMap(remoteNotesMap);
      }),
      (err) => {
        this._handleVaultListenerError(err);
      }
    );
    this._listenRemoteDocs(bridge);
    return this._remoteUnsubscribe;
  },

  /** Lets the app show what other devices changed, as if another window had saved it. */
  async _showRemoteNotes(noteIds: string[]): Promise<void> {
    const scope = _getGlobalScope();
    for (const noteId of noteIds) {
      const record = this.state.localCache.get(noteId);
      const openNote = getAllNoteSessions()
        .map((session) => runInNoteSession(session, () => (typeof currentNote !== 'undefined' ? currentNote : null)))
        .find((note) => note && this._normalizeId(note.path || note.id) === noteId) ?? null;
      const isOpen = Boolean(openNote) && this._normalizeId(openNote!.path || openNote!.id) === noteId;
      const path = (isOpen && openNote!.path) || this.state.manifestCache.get(noteId)?.path || `notes/${noteId}.html`;
      scope.StorageAPI?.invalidateNoteCache?.(path);
      if (typeof noteContentCache !== 'undefined' && noteContentCache) delete noteContentCache[path];
      if (!isOpen) continue;
      const isDeleted = Boolean(record?.deleted);
      // The open editor can still save its older text over it
      const html = record?.contentHtml;
      if (!isDeleted && html) await scope.StorageAPI?.saveSnapshot?.(path, html, 'conflict-declined-remote')?.catch?.(() => {});
      await scope.handleSyncMessage?.({ data: { type: isDeleted ? 'NOTE_DELETED' : 'NOTE_SAVED', noteId: openNote!.id, path } });
    }
    this._notifyStatus('Remote changes applied');
    _emitFirebaseSyncEvent('notes:changed', { reason: 'remote-changes-applied', source: 'firebase-sync' });
    if (!this._downloadListener) scope.scheduleVaultListsReload?.();
  },

  _handleVaultListenerError(err: unknown): void {
    if (this._remoteUnsubscribe) {
      try { this._remoteUnsubscribe(); } catch (e) {}
      this._remoteUnsubscribe = null;
    }
    if (this._remoteDocsUnsubscribe) {
      try { this._remoteDocsUnsubscribe(); } catch (e) {}
      this._remoteDocsUnsubscribe = null;
    }
    if (this._isPermissionDeniedError(err)) {
      this._vaultRetryCount = 0;
      return;
    }
    console.warn('Realtime Database listener error:', err);
    this._scheduleRemoteVaultRetry();
  },

  // ── First download of the vault ──
  _hasStartedDownload: false,
  _awaitedDownloads: new Set<string>(), // 'notes' and 'docs' until they have arrived
  _downloadListener: null as (() => void) | null,
  _arrivedDownloads: new Set<string>(),
  _exportedVault: null as string | null, // the user whose vault is completely in the folder, until new data arrives

  /** True after unlocking until the vault's notes, planner, todos and colleagues have arrived. */
  isAwaitingDownload(): boolean {
    return this._awaitedDownloads.size > 0;
  },

  _startAwaitingDownload(bridge: FirebaseBridgeApi): void {
    if (this._hasStartedDownload || typeof bridge.listenDocs !== 'function') return;
    this._hasStartedDownload = true;
    this._awaitedDownloads = new Set(this._isOnline() ? ['notes', 'docs'] : []);
  },

  /** Wraps a listener of the vault to notice when the data has arrived for the first time. */
  _noticeDownload<T>(name: string, listener: (data: T) => Promise<void>): (data: T) => Promise<void> {
    return async (data: T) => {
      this._exportedVault = null;
      const task = listener(data);
      this._openTasks.add(task);
      try {
        await task;
        this._arrivedDownloads.add(name);
        if (this._unreadableRecords.size > 0) this._checkForChangedPassphrase().catch(() => {});
      } finally {
        this._openTasks.delete(task);
        const wasAwaited = this._awaitedDownloads.delete(name);
        if (wasAwaited && !this.isAwaitingDownload()) {
          if (this._downloadListener) this._downloadListener();
          else _getGlobalScope().scheduleVaultListsReload?.(); // nobody waits any more, but edits may have
        }
      }
    };
  },

  /** Wait shortly for the vault's data, so that the lists are not loaded from an older copy. */
  async waitForDownload(timeoutMs = 4000): Promise<void> {
    if (!this.isAwaitingDownload()) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    await new Promise<void>((resolve) => {
      this._downloadListener = resolve;
      timer = setTimeout(resolve, timeoutMs);
    });
    if (timer) clearTimeout(timer);
    this._downloadListener = null;
  },

  _listenRemoteDocs(bridge: FirebaseBridgeApi): void {
    if (!bridge || typeof bridge.listenDocs !== 'function') return;
    if (this._remoteDocsUnsubscribe) {
      try { this._remoteDocsUnsubscribe(); } catch (e) {}
      this._remoteDocsUnsubscribe = null;
    }
    this._remoteDocsUnsubscribe = bridge.listenDocs(
      this.state.userId,
      this._noticeDownload('docs', async (remoteDocsMap) => {
        this._vaultRetryCount = 0;
        if (this._vaultRetryTimer) {
          clearTimeout(this._vaultRetryTimer);
          this._vaultRetryTimer = null;
        }
        await this._processRemoteDocsMap(remoteDocsMap);
      }),
      (err) => {
        this._handleVaultListenerError(err);
      }
    );
  },

  async _processRemoteNotesMap(remoteNotesMap: Record<string, FirebaseNoteRecord> | null | undefined): Promise<void> {
        if (!remoteNotesMap || typeof remoteNotesMap !== 'object') return;
        let hasChanges = false;
        for (const [id, remoteDoc] of Object.entries(remoteNotesMap)) {
          if (!remoteDoc) continue;
          const cleanId = this._normalizeId(id);

          // 1. Schema v2: 2-Tier note (has meta)
          if (remoteDoc.meta && typeof remoteDoc.meta === 'object') {
            if (!this.validateSchemaCompatibility(remoteDoc.meta)) {
              console.warn(`[FirebaseSyncService] Skipping remote note ${cleanId}: requires newer schema v${remoteDoc.meta.schemaVersion}`);
              continue;
            }
            const localDoc = this.state.localCache.get(cleanId);
            const localMetaUpdated = localDoc && localDoc.meta ? (localDoc.meta.updatedAt || localDoc.updatedAt || 0) : (localDoc?.updatedAt || 0);
            const remoteMetaUpdated = remoteDoc.meta.updatedAt || remoteDoc.updatedAt || 0;

            const isPendingLocal = this.state.pendingQueue && this.state.pendingQueue.has(cleanId);

            if (localDoc && localMetaUpdated >= remoteMetaUpdated && !isPendingLocal) {
              continue;
            }

            if (remoteDoc.meta.deleted || remoteDoc.deleted) {
              const delRecord: FirebaseNoteRecord = { id: cleanId, deleted: true, updatedAt: remoteMetaUpdated };
              this.state.localCache.set(cleanId, delRecord);
              if (this.state.manifestCache) this.state.manifestCache.delete(cleanId);
              try { await VaultIDBStorage.putNote(delRecord); } catch (e) {}
              hasChanges = true;
            } else if (remoteDoc.meta.ciphertext && remoteDoc.meta.iv && this.state.masterKey) {
              try {
                const decMeta = await this._open<FirebaseNoteRecord>('note-meta', cleanId, remoteDoc.meta);
                if (decMeta) {
                  let finalMeta: FirebaseNoteRecord = decMeta;
                  if (isPendingLocal && localDoc) {
                    try {
                      const localMetaDec = localDoc.contentHtml !== undefined
                        ? localDoc
                        : (localDoc.meta?.ciphertext && localDoc.meta.iv
                          ? await this._open<FirebaseNoteRecord>('note-meta', cleanId, localDoc.meta)
                          : null);
                      if (localMetaDec) {
                        finalMeta = this._mergeMeta(localMetaDec, decMeta) || decMeta;
                      }
                    } catch (e) {}
                  }

                  let remoteContentHtml = '';
                  let hasRemoteBody = false;
                  let isBodyUnreadable = false;
                  if (remoteDoc.body && remoteDoc.body.ciphertext) {
                    try {
                      const decBody = await this._open<{ contentHtml?: string; html?: string }>('note-body', cleanId, remoteDoc.body);
                      if (decBody) {
                        remoteContentHtml = decBody.contentHtml !== undefined ? decBody.contentHtml : (decBody.html || '');
                        hasRemoteBody = true;
                      }
                    } catch (be) {
                      isBodyUnreadable = true;
                    }
                  }
                  if (isBodyUnreadable) {
                    if (!localDoc) this._updateManifestCache(cleanId, finalMeta);
                    continue;
                  }

                  // Resolve existing local body defensively to prevent cold-cache body erasure on metadata updates
                  let existingBody = localDoc ? (localDoc.contentHtml || localDoc.html || '') : '';
                  if (!existingBody && !hasRemoteBody) {
                    try {
                      const idbDoc = await VaultIDBStorage.getNote(cleanId);
                      if (idbDoc) {
                        existingBody = idbDoc.contentHtml || idbDoc.html || '';
                      }
                    } catch (idbErr) {}
                  }

                  const finalBody = hasRemoteBody ? remoteContentHtml : existingBody;

                  const combined: FirebaseNoteRecord = {
                    ...finalMeta,
                    id: cleanId,
                    path: finalMeta.path || `notes/${cleanId}.html`,
                    contentHtml: finalBody,
                    html: finalBody,
                    updatedAt: finalMeta.updatedAt || remoteMetaUpdated,
                    deleted: false,
                    schemaVersion: this.SCHEMA_VERSION,
                    appVersion: this.getCurrentVersion(),
                    origin: 'remote_cloud'
                  };
                  this.state.localCache.set(cleanId, combined);
                  this._updateManifestCache(cleanId, finalMeta);
                  try { await VaultIDBStorage.putNote(combined); } catch (e) {}
                  hasChanges = true;
                }
              } catch (err) {
                this._unreadableRecords.set(`note:${cleanId}`, remoteDoc);
                console.warn(`Failed to decrypt remote note meta ${cleanId}:`, err);
              }
            }
            continue;
          }

          // 2. Schema v1: Legacy single-record note
          if (!remoteDoc.updatedAt) continue;
          if (!this.validateSchemaCompatibility(remoteDoc)) {
            console.warn(`[FirebaseSyncService] Skipping remote note ${cleanId}: requires newer schema v${remoteDoc.schemaVersion}`);
            continue;
          }
          const localDoc = this.state.localCache.get(cleanId);
          if (localDoc && (localDoc.updatedAt || 0) >= (remoteDoc.updatedAt || 0)) {
            continue;
          }
          if (remoteDoc.deleted) {
            const delRecord: FirebaseNoteRecord = { id: cleanId, deleted: true, updatedAt: remoteDoc.updatedAt };
            this.state.localCache.set(cleanId, delRecord);
            if (this.state.manifestCache) this.state.manifestCache.delete(cleanId);
            try { await VaultIDBStorage.putNote(delRecord); } catch (e) {}
            hasChanges = true;
          } else if (remoteDoc.ciphertext && remoteDoc.iv && this.state.masterKey) {
            try {
              const decrypted = await this._open<FirebaseNoteRecord>('note-meta', cleanId, remoteDoc);
              if (decrypted) {
                const fullPlain: FirebaseNoteRecord = {
                  ...decrypted,
                  id: cleanId,
                  contentHtml: decrypted.contentHtml !== undefined ? decrypted.contentHtml : (decrypted.html || ''),
                  html: decrypted.contentHtml !== undefined ? decrypted.contentHtml : (decrypted.html || ''),
                  updatedAt: remoteDoc.updatedAt,
                  deleted: false,
                  origin: 'remote_cloud'
                };
                this.state.localCache.set(cleanId, fullPlain);
                this._updateManifestCache(cleanId, fullPlain);
                try { await VaultIDBStorage.putNote(fullPlain); } catch (e) {}
                hasChanges = true;
              }
            } catch (err) {
              this._unreadableRecords.set(`note:${cleanId}`, remoteDoc);
              console.warn(`Failed to decrypt remote note ${cleanId}:`, err);
            }
          }
        }
        if (hasChanges) {
          this._notifyStatus('Remote changes applied');
          _emitFirebaseSyncEvent('notes:changed', {
            reason: 'remote-changes-applied',
            source: 'firebase-sync'
          });
        }
  },

  SHOWN_LISTS: new Set(['planner__events', 'todos__manifest', 'colleagues__database']),
  _docVersionsHere: new Map<string, number>(), // the versions this window has in memory

  /**
   * Another window, which listens to the cloud too, can have stored a document first. Without taking it over, this
   * window would save its older list over it. Resolves to true if a list must be shown again.
   */
  _takeStoredDoc(docKey: string, stored: FirebaseDocRecord): boolean {
    if (this._docVersionsHere.get(docKey) === stored.updatedAt) return false;
    this._docVersionsHere.set(docKey, stored.updatedAt || 0);
    const isShown = this.SHOWN_LISTS.has(docKey);
    const isCached = this.state.docsCache.has(docKey);
    if (!isShown && !isCached) return false; // read from the store when needed
    if (stored.deleted || stored.data === undefined) {
      this.state.docsCache.delete(docKey);
      return isShown && isCached;
    }
    if (isCached && JSON.stringify(this.state.docsCache.get(docKey)) === JSON.stringify(stored.data)) return false;
    this.state.docsCache.set(docKey, stored.data);
    return isShown;
  },

  async _processRemoteDocsMap(remoteDocsMap: Record<string, unknown> | null | undefined): Promise<void> {
          if (!remoteDocsMap || typeof remoteDocsMap !== 'object') return;
          let hasNewLists = false;
          const processDocEntry = async (docKey: string, remoteDoc: FirebaseDocRecord): Promise<void> => {
            if (!remoteDoc || !remoteDoc.updatedAt) return;
            const outcome = await this._reconcilePendingDoc(docKey, remoteDoc);
            if (outcome !== 'accept') {
              if (outcome === 'merged') hasNewLists = true;
              return;
            }
            const localDoc = await VaultIDBStorage.getRecord<FirebaseDocRecord>('docs', docKey);
            if (localDoc && (localDoc.updatedAt || 0) >= (remoteDoc.updatedAt || 0)) {
              if (localDoc.updatedAt === remoteDoc.updatedAt) this._cloudVersions.set(`doc:${docKey}`, [remoteDoc.updatedAt]);
              else if (!remoteDoc.deleted) this._checkVersion('doc', docKey, Number(remoteDoc.updatedAt));
              if (this._takeStoredDoc(docKey, localDoc)) hasNewLists = true;
              return;
            }
            this._cloudVersions.set(`doc:${docKey}`, [remoteDoc.updatedAt]);
            this._docVersionsHere.set(docKey, remoteDoc.updatedAt);
            if (remoteDoc.deleted) {
              if (this.state.docsCache) this.state.docsCache.delete(docKey);
              const delDoc: FirebaseDocRecord = { id: docKey, kind: remoteDoc.kind, docId: remoteDoc.docId, deleted: true, updatedAt: remoteDoc.updatedAt };
              try { await VaultIDBStorage.putRecord('docs', delDoc as unknown as Record<string, unknown>); } catch (e) {}
            } else if (remoteDoc.ciphertext && remoteDoc.iv && this.state.masterKey) {
              try {
                const decrypted = await this._open<{ data?: unknown }>('doc', docKey, remoteDoc);
                if (decrypted) {
                  const val = decrypted.data !== undefined ? decrypted.data : decrypted;
                  if (!this.state.docsCache) this.state.docsCache = new Map();
                  this.state.docsCache.set(docKey, val);
                  if (this.SHOWN_LISTS.has(docKey)) hasNewLists = true;
                  const plainDoc: FirebaseDocRecord = {
                    id: docKey,
                    kind: remoteDoc.kind || (docKey.includes('__') ? docKey.split('__')[0] : 'generic'),
                    docId: remoteDoc.docId || (docKey.includes('__') ? docKey.split('__').slice(1).join('__') : docKey),
                    data: val,
                    updatedAt: remoteDoc.updatedAt,
                    deleted: false,
                    schemaVersion: this.SCHEMA_VERSION,
                    appVersion: this.getCurrentVersion(),
                    origin: 'remote_cloud'
                  };
                  try { await VaultIDBStorage.putRecord('docs', plainDoc as unknown as Record<string, unknown>); } catch (e) {}
                }
              } catch (e) {
                this._unreadableRecords.set(`doc:${docKey}`, remoteDoc as unknown as Record<string, unknown>);
                console.warn(`Failed to decrypt remote doc ${docKey}`, e);
              }
            }
          };

          for (const [keyOrKind, valOrDoc] of Object.entries(remoteDocsMap)) {
            if (!valOrDoc || typeof valOrDoc !== 'object') continue;
            const docCandidate = valOrDoc as FirebaseDocRecord;
            if (docCandidate.updatedAt !== undefined || docCandidate.ciphertext !== undefined) {
              await processDocEntry(keyOrKind, docCandidate);
            } else {
              // Nested child items (e.g. planner -> { evt1: doc, evt2: doc })
              for (const [itemId, childDoc] of Object.entries(valOrDoc as Record<string, unknown>)) {
                if (childDoc && typeof childDoc === 'object') {
                  const childCandidate = childDoc as FirebaseDocRecord;
                  if (childCandidate.updatedAt || childCandidate.ciphertext) {
                    await processDocEntry(`${keyOrKind}__${itemId}`, childCandidate);
                  }
                }
              }
            }
          }
          await this._saveCloudVersions();
          // Whoever unlocks the vault loads the lists. Later changes must reach them before they are saved again.
          if (hasNewLists && !this._downloadListener) _getGlobalScope().scheduleVaultListsReload?.();
  },
});
