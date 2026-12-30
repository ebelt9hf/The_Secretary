import { _getGlobalScope } from './scope';
import { definePart } from './service';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;

/** Sending the edits to the cloud. */
export const uploadPart = definePart({
  async flushQueue(): Promise<void> {
    if (this._activeFlushPromise) {
      this._flushAgainRequested = true;
      return this._activeFlushPromise;
    }

    this._flushAgainRequested = false;
    this._activeFlushPromise = (async () => {
      try {
        do {
          this._flushAgainRequested = false;
          await this._doFlushQueue();
        } while (
          this._flushAgainRequested &&
          (this.state.pendingQueue.size > 0 ||
            (this.state.pendingDocsQueue && this.state.pendingDocsQueue.size > 0) ||
            (this.state.pendingAssetsQueue && this.state.pendingAssetsQueue.size > 0))
        );
      } finally {
        this._activeFlushPromise = null;
        this._flushAgainRequested = false;
      }
    })();

    return this._activeFlushPromise;
  },

  async _doFlushQueue(): Promise<void> {
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    if (this.state.status === this.STATUS.DECLINED) {
      this._flushAgainRequested = false;
      return;
    }
    if (this.state.pendingQueue.size === 0 && (!this.state.pendingDocsQueue || this.state.pendingDocsQueue.size === 0) && (!this.state.pendingAssetsQueue || this.state.pendingAssetsQueue.size === 0)) {
      this.state.status = this.STATUS.SYNCED;
      this._notifyStatus();
      return;
    }

    const isOnline = typeof navigator !== 'undefined' && navigator.onLine !== undefined ? navigator.onLine : true;
    if (!isOnline) {
      this._flushAgainRequested = false;
      this.state.status = this.STATUS.OFFLINE;
      this._notifyStatus('Saved to local Firebase cache (offline)');
      return;
    }

    // Atomic snapshot of in-flight batch to prevent wiping concurrently queued edits
    const inFlightBatch = new Map(this.state.pendingQueue);
    const inFlightDocs = new Map(this.state.pendingDocsQueue || []);
    const inFlightAssets = new Map(this.state.pendingAssetsQueue || []);

    let hasFailures = false;
    let lastCloudError: unknown = null;
    const mergedIds: string[] = [];
    let hasMergedLists = false;
    const sentVersions = new Map<string, number>(); // 'kind:id' -> the version that was sent

    try {
      // Persist latest manifest cache to IndexedDB
      try {
        await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
      } catch (e) {}

      // Push flushed records to Firebase Realtime Database (Encrypt on the wire!)
      const bridge = this._getBridge();

      // Vault is locked; retain pending queue and wait for unlock before cloud sync
      if (!this.state.isUnlocked || !this.state.masterKey) return;

      const hasCloudBackend = this._isCloudVault();
      if (!hasCloudBackend && VaultIDBStorage.getAccount?.()) return; // signed out: sent once the account is back
      if (hasCloudBackend && bridge) {
        if (await this._checkForChangedPassphrase()) return;
        for (const id of inFlightBatch.keys()) {
          try {
            let noteTimer: ReturnType<typeof setTimeout> | null = null;
            let flushedRecord = inFlightBatch.get(id)!;
            let isWaiting = false;
            await Promise.race([
              (async () => {
                if (typeof bridge.getNoteMeta === 'function') {
                  const outcome = await this._reconcilePendingNote(bridge, id, await bridge.getNoteMeta(this.state.userId, id));
                  isWaiting = outcome === 'wait' || outcome === 'accept';
                  if (outcome === 'merged') mergedIds.push(id);
                }
                if (isWaiting) return;
                flushedRecord = this.state.pendingQueue.get(id) || flushedRecord;
                const version = Number(flushedRecord.metaPayload?.updatedAt || flushedRecord.updatedAt);
                if (!flushedRecord.deleted && version) {
                  this._cloudVersions.set(id, [...(this._cloudVersions.get(id) || []).slice(-9), version]);
                }
                await this._keepUnreadableRecord(bridge, 'note', id);
                if (flushedRecord.deleted || (flushedRecord.meta && flushedRecord.meta.deleted)) {
                  await bridge.deleteNote(this.state.userId, id);
                } else {
                  // 1. Prepare and encrypt meta on the fly for the wire
                  const metaPayload = flushedRecord.metaPayload || {
                    id: flushedRecord.id,
                    path: flushedRecord.path || `notes/${flushedRecord.id}.html`,
                    title: flushedRecord.title || 'Untitled',
                    date: flushedRecord.date || '',
                    tags: flushedRecord.tags || [],
                    workstream: flushedRecord.workstream || '',
                    pinned: !!flushedRecord.pinned,
                    archived: !!flushedRecord.archived,
                    favorite: !!flushedRecord.favorite,
                    bodyHash: flushedRecord.bodyHash || this._hashContent(flushedRecord.contentHtml || flushedRecord.html || ''),
                    updatedAt: flushedRecord.updatedAt || Date.now(),
                    deleted: false,
                    schemaVersion: this.SCHEMA_VERSION,
                    appVersion: this.getCurrentVersion()
                  };

                  let encMeta = flushedRecord.meta;
                  if (!encMeta || !encMeta.ciphertext) {
                    const enc = await this._seal('note-meta', id, metaPayload, metaPayload.updatedAt);
                    encMeta = {
                      id,
                      iv: enc.iv,
                      ciphertext: enc.ciphertext,
                      updatedAt: metaPayload.updatedAt as number,
                      deleted: false,
                      schemaVersion: enc.schemaVersion,
                      ...(enc.keyId ? { keyId: enc.keyId } : {}),
                      appVersion: this.getCurrentVersion()
                    };
                  }

                  // 2. Prepare and encrypt body on the fly for the wire if body changed or present
                  let encBody = flushedRecord.body;
                  const contentHtml = flushedRecord.contentHtml !== undefined ? flushedRecord.contentHtml : (flushedRecord.html !== undefined ? flushedRecord.html : null);
                  if (flushedRecord.bodyChanged !== false && contentHtml !== null && (!encBody || !encBody.ciphertext)) {
                    const bodyPayload = {
                      id,
                      contentHtml,
                      updatedAt: metaPayload.updatedAt,
                      schemaVersion: this.SCHEMA_VERSION,
                      appVersion: this.getCurrentVersion()
                    };
                    const encB = await this._seal('note-body', id, bodyPayload, metaPayload.updatedAt);
                    encBody = {
                      id,
                      iv: encB.iv,
                      ciphertext: encB.ciphertext,
                      updatedAt: metaPayload.updatedAt as number,
                      schemaVersion: encB.schemaVersion,
                      ...(encB.keyId ? { keyId: encB.keyId } : {}),
                      appVersion: this.getCurrentVersion()
                    };
                  }

                  if (typeof bridge.saveNoteMeta === 'function' && (encMeta || encBody)) {
                    // Other devices load the text once the details arrive, so it must be there before
                    if (encBody && typeof bridge.saveNoteBody === 'function') {
                      await bridge.saveNoteBody(this.state.userId, id, encBody);
                      this._cloudVersions.set(`body:${id}`, [Number(encBody.updatedAt)]);
                    }
                    if (encMeta) {
                      await bridge.saveNoteMeta(this.state.userId, id, encMeta);
                    }
                  } else {
                    const combinedWireRecord = {
                      id,
                      path: metaPayload.path,
                      iv: encMeta.iv,
                      ciphertext: encMeta.ciphertext,
                      meta: encMeta,
                      body: encBody || null,
                      updatedAt: metaPayload.updatedAt,
                      deleted: false,
                      schemaVersion: encMeta.schemaVersion,
                      ...(encMeta.keyId ? { keyId: encMeta.keyId } : {}),
                      appVersion: this.getCurrentVersion()
                    };
                    await bridge.saveNote(this.state.userId, id, combinedWireRecord);
                  }
                }
              })(),
              new Promise((_, reject) => {
                noteTimer = setTimeout(() => reject(new Error(`Timeout pushing note ${id} to cloud`)), 15000);
              })
            ]).finally(() => {
              if (noteTimer) clearTimeout(noteTimer);
            });

            if (isWaiting) continue;

            // Two-Phase Commit: Only delete from pending queue once bridge acknowledges success!
            sentVersions.set(`note:${id}`, Number(flushedRecord.updatedAt));
            if (flushedRecord.deleted) {
              this._cloudVersions.delete(id);
              this._cloudVersions.delete(`body:${id}`);
            } else {
              // Another device's version can have been added while this one was sent, so the last one is not enough
              const known = this._cloudVersions.get(id) || [];
              const sentAt = known.lastIndexOf(Number(flushedRecord.metaPayload?.updatedAt || flushedRecord.updatedAt));
              this._cloudVersions.set(id, known.slice(sentAt));
            }
            const current = this.state.pendingQueue.get(id);
            if (current && current.updatedAt === flushedRecord.updatedAt) {
              this.state.pendingQueue.delete(id);
            }
          } catch (cloudErr) {
            hasFailures = true;
            lastCloudError = cloudErr;
            console.warn(`[FirebaseSyncService] Cloud push error for note ${id}:`, cloudErr);
          }
        }

        for (const id of inFlightDocs.keys()) {
          try {
            let docTimer: ReturnType<typeof setTimeout> | null = null;
            let flushedRecord = inFlightDocs.get(id)!;
            const versionKey = `doc:${id}`;
            const send = async (attempt = 1): Promise<void> => {
                flushedRecord = this.state.pendingDocsQueue.get(id) || flushedRecord;
                await this._keepUnreadableRecord(bridge, 'doc', id);
                const known = this._cloudVersions.get(versionKey) || [];
                this._cloudVersions.set(versionKey, [...known.slice(-9), flushedRecord.updatedAt!]);
                if (flushedRecord.deleted) {
                  if (typeof bridge.deleteDoc === 'function') await bridge.deleteDoc(this.state.userId, id);
                } else {
                  let encDoc = flushedRecord;
                  if (!encDoc.ciphertext) {
                    const payload = {
                      kind: flushedRecord.kind,
                      id: flushedRecord.docId,
                      docKey: flushedRecord.id,
                      data: flushedRecord.data,
                      updatedAt: flushedRecord.updatedAt || Date.now()
                    };
                    const enc = await this._seal('doc', id, payload, payload.updatedAt);
                    encDoc = {
                      id: flushedRecord.id,
                      kind: flushedRecord.kind,
                      docId: flushedRecord.docId,
                      iv: enc.iv,
                      ciphertext: enc.ciphertext,
                      updatedAt: payload.updatedAt,
                      deleted: false,
                      schemaVersion: enc.schemaVersion,
                      ...(enc.keyId ? { keyId: enc.keyId } : {}),
                      appVersion: this.getCurrentVersion()
                    };
                  }
                  if (this.MERGED_DOCS.has(id) && typeof bridge.saveDocIfKnown === 'function') {
                    const { isSaved, current } = await bridge.saveDocIfKnown(this.state.userId, id, encDoc, [...known, encDoc.updatedAt!]);
                    if (!isSaved) {
                      if (!current || attempt >= 5) throw new Error(`Document ${id} keeps changing in the cloud`);
                      if (await this._reconcilePendingDoc(id, current) === 'merged') hasMergedLists = true;
                      await send(attempt + 1);
                    }
                  } else if (typeof bridge.saveDoc === 'function') await bridge.saveDoc(this.state.userId, id, encDoc);
                }
            };
            await Promise.race([
              send(),
              new Promise((_, reject) => {
                docTimer = setTimeout(() => reject(new Error(`Timeout pushing doc ${id} to cloud`)), 15000);
              })
            ]).finally(() => {
              if (docTimer) clearTimeout(docTimer);
            });

            // Two-Phase Commit: Only delete from pendingDocsQueue on ACK
            sentVersions.set(`doc:${id}`, Number(flushedRecord.updatedAt));
            if (flushedRecord.deleted) this._cloudVersions.delete(versionKey);
            else this._cloudVersions.set(versionKey, [flushedRecord.updatedAt!]);
            if (this.state.pendingDocsQueue) {
              const current = this.state.pendingDocsQueue.get(id);
              if (current && current.updatedAt === flushedRecord.updatedAt) {
                this.state.pendingDocsQueue.delete(id);
              } else if (current && this.MERGED_DOCS.has(id) && !flushedRecord.deleted) {
                current.base = JSON.stringify(flushedRecord.data);
              }
            }
          } catch (cloudErr) {
            hasFailures = true;
            lastCloudError = cloudErr;
            console.warn(`[FirebaseSyncService] Cloud push error for doc ${id}:`, cloudErr);
          }
        }

        for (const [id, flushedRecord] of inFlightAssets.entries()) {
          try {
            let assetTimer: ReturnType<typeof setTimeout> | null = null;
            await Promise.race([
              (async () => {
                if (flushedRecord.deleted) {
                  if (typeof bridge.deleteAsset === 'function') await bridge.deleteAsset(this.state.userId, id);
                } else {
                  let encAsset = flushedRecord;
                  if (!encAsset.ciphertext) {
                    const updatedAt = flushedRecord.updatedAt || Date.now();
                    const enc = await this._seal('asset', id, String(flushedRecord.data), updatedAt);
                    encAsset = {
                      id: flushedRecord.id,
                      iv: enc.iv,
                      ciphertext: enc.ciphertext,
                      mimeType: flushedRecord.mimeType || 'image/webp',
                      updatedAt,
                      deleted: false,
                      schemaVersion: enc.schemaVersion,
                      ...(enc.keyId ? { keyId: enc.keyId } : {}),
                      appVersion: this.getCurrentVersion()
                    };
                  }
                  if (typeof bridge.saveAsset === 'function') await bridge.saveAsset(this.state.userId, id, encAsset);
                }
              })(),
              new Promise((_, reject) => {
                assetTimer = setTimeout(() => reject(new Error(`Timeout pushing asset ${id} to cloud`)), 15000);
              })
            ]).finally(() => {
              if (assetTimer) clearTimeout(assetTimer);
            });

            // Two-Phase Commit: Only delete from pendingAssetsQueue on ACK
            if (this.state.pendingAssetsQueue) {
              const current = this.state.pendingAssetsQueue.get(id);
              if (current && current.updatedAt === flushedRecord.updatedAt) {
                this.state.pendingAssetsQueue.delete(id);
                if (!flushedRecord.deleted) await this._markAssetSent(flushedRecord);
              }
            }
          } catch (cloudErr) {
            hasFailures = true;
            lastCloudError = cloudErr;
            console.warn(`[FirebaseSyncService] Cloud push error for asset ${id}:`, cloudErr);
          }
        }
      } else {
        // Pure local or unauthenticated mode without cloud connector:
        // Tier 1 IndexedDB persistence already succeeded above; commit queue removal
        for (const [id, flushedRecord] of inFlightBatch.entries()) {
          const current = this.state.pendingQueue.get(id);
          if (current && current.updatedAt === flushedRecord.updatedAt) {
            this.state.pendingQueue.delete(id);
          }
        }
        if (this.state.pendingDocsQueue) {
          for (const [id, flushedRecord] of inFlightDocs.entries()) {
            const current = this.state.pendingDocsQueue.get(id);
            if (current && current.updatedAt === flushedRecord.updatedAt) {
              this.state.pendingDocsQueue.delete(id);
            }
          }
        }
        if (this.state.pendingAssetsQueue) {
          for (const [id, flushedRecord] of inFlightAssets.entries()) {
            const current = this.state.pendingAssetsQueue.get(id);
            if (current && current.updatedAt === flushedRecord.updatedAt) {
              this.state.pendingAssetsQueue.delete(id);
            }
          }
        }
      }

      if (inFlightBatch.size > 0 || inFlightDocs.size > 0) await this._saveCloudVersions();
      if (hasMergedLists) _getGlobalScope().scheduleVaultListsReload?.();
      if (mergedIds.length > 0) await this._showRemoteNotes(mergedIds);

      // Clear only what was sent: edits made in the meantime, also in other windows, are in the WAL too
      try {
        const sent: Record<'note' | 'doc' | 'asset', [Map<string, unknown>, Map<string, unknown>]> = {
          note: [inFlightBatch, this.state.pendingQueue],
          doc: [inFlightDocs, this.state.pendingDocsQueue],
          asset: [inFlightAssets, this.state.pendingAssetsQueue]
        };
        const entries = (await VaultIDBStorage.getPendingWAL()).filter(({ type, targetId, timestamp }) => {
          const kind = this._walKind(type);
          const [inFlight, pending] = sent[kind];
          if (!targetId || !inFlight.has(targetId) || pending?.has(targetId)) return false;
          const version = sentVersions.get(`${kind}:${targetId}`) ?? Number((inFlight.get(targetId) as { updatedAt?: number }).updatedAt);
          return !(Number(timestamp) > version);
        });
        await VaultIDBStorage.clearWAL(entries.map((entry) => entry.id));
      } catch (e) {}

      if (hasFailures) {
        throw (lastCloudError || new Error('One or more items failed to push to cloud'));
      }

      this.state.lastSyncTimestamp = Date.now();
      this.state.status = this.STATUS.SYNCED;
      this.state.lastError = null;
      this.state.cloudRetryCount = 0;
      if (this.state.cloudRetryTimer) {
        clearTimeout(this.state.cloudRetryTimer);
        this.state.cloudRetryTimer = null;
      }
      this._notifyStatus('Synced with cloud');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.state.status = this.STATUS.ERROR;
      this.state.lastError = errMsg;
      this._notifyStatus(errMsg);

      // Background exponential retry for cloud sync (1s, 2s, 4s, 8s, 16s, 30s)
      if (this.state.isUnlocked) {
        this.state.cloudRetryCount = (this.state.cloudRetryCount || 0) + 1;
        const delays = [1000, 2000, 4000, 8000, 16000, 30000];
        const delayMs = delays[Math.min(this.state.cloudRetryCount - 1, delays.length - 1)];

        if (this.state.cloudRetryTimer) clearTimeout(this.state.cloudRetryTimer);
        this.state.cloudRetryTimer = setTimeout(() => {
          this.state.cloudRetryTimer = null;
          if (this.state.isUnlocked) {
            this.flushQueue();
          }
        }, delayMs);
      }
    }
  },
});
