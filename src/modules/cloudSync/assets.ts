import { ImageCache } from '../../services/imageCache';
import { SyncBroadcastBus } from './broadcast';
import { definePart } from './service';
import type { FirebaseAssetRecord } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;

/** Reading and writing pictures. */
export const assetsPart = definePart({
  // ── Encrypted Assets (Images) ──
  async saveAsset(
    assetId: string,
    dataUrlOrBase64: string,
    meta: { mimeType?: string } = {},
    debounceMs = 5000,
  ): Promise<boolean> {
    if (!assetId || !dataUrlOrBase64) return false;
    if (!this.state.isUnlocked || !this.state.masterKey) return false;

    const clean = String(assetId).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const normalizedId = clean.split('/').pop() || clean;
    const now = Date.now();
    const assetRecord: FirebaseAssetRecord = {
      id: normalizedId,
      data: String(dataUrlOrBase64),
      mimeType: meta.mimeType || 'image/webp',
      updatedAt: now,
      deleted: false,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };

    if (!this.state.assetsCache) this.state.assetsCache = new ImageCache();
    if (!this.state.pendingAssetsQueue) this.state.pendingAssetsQueue = new Map();
    this.state.assetsCache.set(normalizedId, dataUrlOrBase64);
    this.state.assetsCache.set(`_assets/${normalizedId}`, dataUrlOrBase64);
    this.state.assetsCache.set(`notes/_assets/${normalizedId}`, dataUrlOrBase64);
    this.state.pendingAssetsQueue.set(normalizedId, assetRecord);

    const walId = `wal_asset_${normalizedId}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'asset',
        targetId: normalizedId,
        payload: {
          normalizedId,
          assetRecord
        },
        timestamp: now
      });
    } catch (e) {}

    SyncBroadcastBus.broadcast('ASSET_UPDATED', { assetId: normalizedId });

    try {
      await VaultIDBStorage.putRecord('assets', assetRecord as unknown as Record<string, unknown>);
    } catch (e) {
      console.warn(`Failed to save asset ${normalizedId} to IndexedDB`, e);
    }

    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
    return true;
  },

  async getAsset(assetId: string): Promise<string | null> {
    if (!assetId || !this.state.isUnlocked || !this.state.masterKey) return null;
    const clean = String(assetId).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;
    const candidateKeys = Array.from(new Set([fileName, clean, `_assets/${fileName}`, `notes/_assets/${fileName}`])).filter(Boolean);

    if (!this.state.assetsCache) this.state.assetsCache = new ImageCache();
    for (const key of candidateKeys) {
      if (this.state.assetsCache.has(key)) {
        return this.state.assetsCache.get(key) || null;
      }
    }

    let rec: FirebaseAssetRecord | null = null;
    let anyDeleted = false;
    for (const key of candidateKeys) {
      try {
        const found = await VaultIDBStorage.getRecord<FirebaseAssetRecord>('assets', key);
        if (found) {
          if (found.deleted) {
            anyDeleted = true;
            break;
          }
          if (found.data !== undefined || found.ciphertext) {
            rec = found;
            break;
          }
        }
      } catch (e) {}
    }
    if (anyDeleted || (rec && rec.deleted)) return null;

    if (!rec) {
      const bridge = this._getBridge();
      if (bridge && this.state.userId && this.state.userId !== 'default_user' && typeof bridge.getAsset === 'function') {
        for (const remoteKey of [fileName, clean, `_assets/${fileName}`]) {
          try {
            const remoteRec = await bridge.getAsset(this.state.userId, remoteKey);
            if (remoteRec) {
              if (remoteRec.deleted) {
                return null;
              }
              if (remoteRec.ciphertext && remoteRec.iv) {
                const decData = await this._open<string>('asset', fileName, remoteRec);
                if (decData) {
                  rec = {
                    id: fileName,
                    data: decData,
                    mimeType: remoteRec.mimeType || 'image/webp',
                    updatedAt: remoteRec.updatedAt || Date.now(),
                    deleted: false,
                    vault: this._vaultMark()
                  };
                  await VaultIDBStorage.putRecord('assets', rec as unknown as Record<string, unknown>);
                  break;
                }
              }
            }
          } catch (e) {}
        }
      }
    }

    if (!rec || rec.deleted) return null;

    if (rec.data !== undefined) {
      for (const k of candidateKeys) {
        this.state.assetsCache.set(k, rec.data);
      }
      return rec.data;
    }

    if (rec.ciphertext && rec.iv) {
      try {
        const decrypted = await this._open<string>('asset', fileName, rec);
        if (decrypted) {
          for (const k of candidateKeys) {
            this.state.assetsCache.set(k, decrypted);
          }
          rec.data = decrypted;
          delete rec.ciphertext;
          delete rec.iv;
          try { await VaultIDBStorage.putRecord('assets', rec as unknown as Record<string, unknown>); } catch (e) {}
          return decrypted;
        }
      } catch (e) {
        console.warn(`Failed to decrypt asset ${fileName}`, e);
      }
    }
    return null;
  },

  /** Names the vault. A new one for the same user has another salt. */
  _vaultMark(): string {
    return `${this.state.userId || ''}:${this.state.vaultMeta?.salt || ''}`;
  },

  /** The cloud has the picture now, so changing a note with it does not have to send it again. */
  async _markAssetSent(record: FirebaseAssetRecord): Promise<void> {
    if (record.data === undefined) return;
    await VaultIDBStorage.putRecord('assets', { ...record, vault: this._vaultMark() } as unknown as Record<string, unknown>);
  },

  /** Whether the vault has exactly this picture, or gets it with the next upload. */
  async isAssetInVault(assetId: string, dataUrl: string): Promise<boolean> {
    if (!this.state.isUnlocked || !this.state.masterKey) return false;
    const id = assetId.split('/').pop() || assetId;
    const pending = this.state.pendingAssetsQueue?.get(id);
    if (pending) return !pending.deleted && pending.data === dataUrl;
    const stored = await VaultIDBStorage.getRecord<FirebaseAssetRecord>('assets', id);
    return Boolean(stored) && !stored!.deleted && stored!.vault === this._vaultMark() && stored!.data === dataUrl;
  },

  /** For an image that getAsset() does not have: also true when the cloud cannot be asked. */
  async _isAssetInCloud(id: string): Promise<boolean> {
    try {
      const bridge = this._getBridge();
      if (!bridge) return true;
      const record = await bridge.getAsset(this.state.userId, id.split('/').pop() || id);
      return Boolean(record) && !record?.deleted;
    } catch (e) {
      return true;
    }
  },

  async deleteAsset(assetId: string, debounceMs = 5000): Promise<boolean> {
    if (!assetId || !this.state.isUnlocked || !this.state.masterKey) return false;
    const clean = String(assetId).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;
    const candidateKeys = Array.from(new Set([fileName, clean, `_assets/${fileName}`, `notes/_assets/${fileName}`, String(assetId)])).filter(Boolean);

    if (!this.state.assetsCache) this.state.assetsCache = new ImageCache();
    if (!this.state.pendingAssetsQueue) this.state.pendingAssetsQueue = new Map();
    for (const k of candidateKeys) {
      this.state.assetsCache.delete(k);
    }
    const now = Date.now();
    const assetRecord: FirebaseAssetRecord = {
      id: fileName,
      deleted: true,
      updatedAt: now,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };
    this.state.pendingAssetsQueue.set(fileName, assetRecord);

    const walId = `wal_delasset_${fileName}_${now}`;
    try {
      await VaultIDBStorage.appendWAL({
        id: walId,
        type: 'delete_asset',
        targetId: fileName,
        payload: {
          normalizedId: fileName,
          assetRecord
        },
        timestamp: now
      });
    } catch (e) {}

    SyncBroadcastBus.broadcast('ASSET_DELETED', { assetId: fileName });

    try {
      for (const k of candidateKeys) {
        await VaultIDBStorage.putRecord('assets', { ...assetRecord, id: k } as unknown as Record<string, unknown>);
      }
    } catch (e) {}

    if (debounceMs <= 0) {
      await this.flushQueue();
    } else {
      if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
      this.state.syncTimer = setTimeout(() => this.flushQueue(), debounceMs);
    }
    return true;
  },
});
