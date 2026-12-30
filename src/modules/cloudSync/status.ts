import { ImageCache } from '../../services/imageCache';
import { definePart } from './service';
import type {
  FirebaseVersionStatus,
  FirebaseNoteRecord,
  FirebaseManifestEntry,
  FirebaseSyncStatus,
  FirebaseSyncState,
  FirebaseBridgeApi,
} from './types';

/** Constants, the shared state and the status shown to the user. */
export const statusPart = definePart({
  STATUS: {
    DISCONNECTED: 'disconnected',
    CONNECTING: 'connecting',
    SYNCED: 'synced',
    SYNCING: 'syncing',
    OFFLINE: 'offline',
    LOCKED: 'locked',
    DECLINED: 'declined',
    ERROR: 'error'
  },

  SCHEMA_VERSION: 3,
  UNBOUND_SCHEMA_VERSION: 2, // records of vaults whose key was not replaced yet; older app versions read them, too
  // Whole lists in one document: edits of several devices are merged instead of the last one winning
  MERGED_DOCS: new Set(['todos__manifest', 'planner__events', 'planner__proposals', 'colleagues__database', 'chat__history', 'trash__manifest']),
  DEFAULT_CLOUD_SYNC_DEBOUNCE_MS: 5000,
  KEY_DATA_TIMEOUT_MS: 15000,

  bridge: null as FirebaseBridgeApi | null,
  idb: null as unknown,
  _authUid: null as string | null,
  _syncCode: null as string | null,
  _activePassphrase: null as string | null,
  _activeFlushPromise: null as Promise<void> | null,
  _flushAgainRequested: false,
  _isDeletionNoticed: false,

  _hashContent(str: string | null | undefined): string {
    if (!str) return '0';
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) + str.charCodeAt(i);
      hash = hash & hash;
    }
    return (hash >>> 0).toString(16);
  },

  RECENT_NOTES_WINDOW_MS: 28 * 24 * 60 * 60 * 1000, // 4 weeks
  LOCAL_CACHE_LIMIT: 250,

  _isRecentNoteTimestamp(
    tsOrEntry: number | { updatedAt?: unknown; modified?: unknown; date?: unknown } | null | undefined,
    windowMs: number | null = null,
  ): boolean {
    const win = windowMs || this.RECENT_NOTES_WINDOW_MS;
    const cutoff = Date.now() - win;
    if (typeof tsOrEntry === 'number') {
      return tsOrEntry >= cutoff;
    }
    if (tsOrEntry && typeof tsOrEntry === 'object') {
      const candidates = [tsOrEntry.updatedAt, tsOrEntry.modified, tsOrEntry.date];
      for (const val of candidates) {
        if (!val) continue;
        const ms = typeof val === 'number' ? val : Date.parse(String(val));
        if (!Number.isNaN(ms) && ms >= cutoff) return true;
      }
      return false;
    }
    return false;
  },

  _setLocalCache(cleanId: string, record: FirebaseNoteRecord): void {
    if (!cleanId || !this.state?.localCache) return;
    if (this.state.localCache.has(cleanId)) {
      this.state.localCache.delete(cleanId);
    }
    this.state.localCache.set(cleanId, record);
    const limit = this.LOCAL_CACHE_LIMIT || 250;
    if (this.state.localCache.size > limit) {
      for (const oldestKey of this.state.localCache.keys()) {
        if (this.state.localCache.size <= limit) break;
        if (oldestKey === cleanId) continue;
        if (this.state.pendingQueue && this.state.pendingQueue.has(oldestKey)) continue;
        this.state.localCache.delete(oldestKey);
      }
    }
  },

  validateSchemaCompatibility(recordOrMeta: { schemaVersion?: unknown } | null | undefined): boolean {
    if (!recordOrMeta || typeof recordOrMeta !== 'object') return true;
    const ver = recordOrMeta.schemaVersion;
    if (ver !== undefined && ver !== null && !isNaN(Number(ver))) {
      return Number(ver) <= this.SCHEMA_VERSION;
    }
    return true; // legacy/v0 data defaults to valid
  },

  state: {
    engine: 'filesystem', // 'filesystem' or 'firebase'
    status: 'disconnected',
    config: null,
    vaultMeta: null,
    userId: 'default_user',
    userEmail: null,
    isAnonymous: false,
    isUnlocked: false,
    masterKey: null,
    pendingQueue: new Map(), // noteId -> noteData
    pendingDocsQueue: new Map(), // docKey -> { id, kind, docId, record }
    pendingAssetsQueue: new Map(), // assetId -> { id, record }
    syncTimer: undefined,
    cloudRetryTimer: null,
    cloudRetryCount: 0,
    lastSyncTimestamp: null,
    lastError: null,
    localCache: new Map(), // noteId -> { id, iv, ciphertext, updatedAt, deleted }
    manifestCache: new Map(), // cleanId -> { id, path, title, date, updatedAt, tags, workstream, pinned, archived, favorite }
    encryptedDocs: new Map(), // docKey -> { id, kind, docId, iv, ciphertext, updatedAt, deleted }
    docsCache: new Map(), // docKey -> decrypted data
    encryptedAssets: new Map(), // assetId -> { id, iv, ciphertext, mimeType, updatedAt, deleted }
    assetsCache: new ImageCache(), // assetId -> decrypted dataUrl/string
    conflicts: new Map(), // cleanId -> { id, path, localNote, remoteNote, detectedAt }
    versionStatus: null,
    isPassphraseChanged: false // on another device, since this one was unlocked
  } as FirebaseSyncState,

  _listeners: new Set<(status: FirebaseSyncStatus) => void>(),
  _versionListeners: new Set<(status: FirebaseVersionStatus) => void>(),
  _remoteUnsubscribe: null as (() => void) | null,
  _remoteDocsUnsubscribe: null as (() => void) | null,
  _versionUnsubscribe: null as (() => void) | null,

  // ── Event & State Dispatching ──
  onStatusChange(listener: (status: FirebaseSyncStatus) => void): () => void {
    if (typeof listener === 'function') {
      this._listeners.add(listener);
      listener(this.getStatus());
    }
    return () => this._listeners.delete(listener);
  },

  _notifyStatus(customMsg: string | null = null): void {
    const statusObj = this.getStatus();
    if (customMsg) statusObj.message = customMsg;
    for (const listener of this._listeners) {
      try { listener(statusObj); } catch (e) { console.warn('Sync listener error', e); }
    }
  },

  getStatus(): FirebaseSyncStatus {
    const isOnline = typeof navigator !== 'undefined' && navigator.onLine !== undefined ? navigator.onLine : true;
    let effectiveStatus = this.state.status;

    if (this.state.engine === 'firebase' && !isOnline && effectiveStatus !== this.STATUS.LOCKED && effectiveStatus !== this.STATUS.DECLINED) {
      effectiveStatus = this.STATUS.OFFLINE;
    }

    const pendingTotal = this.state.pendingQueue.size + (this.state.pendingDocsQueue ? this.state.pendingDocsQueue.size : 0) + (this.state.pendingAssetsQueue ? this.state.pendingAssetsQueue.size : 0);

    return {
      engine: this.state.engine,
      status: effectiveStatus,
      isUnlocked: this.state.isUnlocked,
      userId: this.state.userId,
      userEmail: this.state.userEmail,
      isAnonymous: this.state.isAnonymous,
      pendingCount: pendingTotal,
      lastSyncTimestamp: this.state.lastSyncTimestamp,
      lastError: this.state.lastError,
      notesCount: this.state.localCache.size,
      conflictsCount: this.state.conflicts ? this.state.conflicts.size : 0,
      versionStatus: this.state.versionStatus
    };
  },

  hasPendingCloudWrites(): boolean {
    const pendingTotal = this.state.pendingQueue.size + (this.state.pendingDocsQueue ? this.state.pendingDocsQueue.size : 0) + (this.state.pendingAssetsQueue ? this.state.pendingAssetsQueue.size : 0);
    return pendingTotal > 0;
  },

  // ── 3-Way Structural Field Merging ──
  _mergeMeta(localMeta: FirebaseNoteRecord | null, remoteMeta: FirebaseNoteRecord | null): FirebaseNoteRecord | null {
    if (!localMeta) return remoteMeta;
    if (!remoteMeta) return localMeta;

    // Set union of tags
    const localTags = Array.isArray(localMeta.tags) ? localMeta.tags : [];
    const remoteTags = Array.isArray(remoteMeta.tags) ? remoteMeta.tags : [];
    const mergedTags = Array.from(new Set([...localTags, ...remoteTags]));

    const localIsNewer = (localMeta.updatedAt || 0) >= (remoteMeta.updatedAt || 0);

    return {
      ...remoteMeta,
      ...localMeta,
      tags: mergedTags,
      pinned: localIsNewer ? (localMeta.pinned !== undefined ? localMeta.pinned : remoteMeta.pinned) : (remoteMeta.pinned !== undefined ? remoteMeta.pinned : localMeta.pinned),
      favorite: localIsNewer ? (localMeta.favorite !== undefined ? localMeta.favorite : remoteMeta.favorite) : (remoteMeta.favorite !== undefined ? remoteMeta.favorite : localMeta.favorite),
      archived: localIsNewer ? (localMeta.archived !== undefined ? localMeta.archived : remoteMeta.archived) : (remoteMeta.archived !== undefined ? remoteMeta.archived : localMeta.archived),
      workstream: (localIsNewer && localMeta.workstream) ? localMeta.workstream : (remoteMeta.workstream || localMeta.workstream || ''),
      updatedAt: Math.max(localMeta.updatedAt || 0, remoteMeta.updatedAt || 0)
    };
  },

  // ── Manifest Cache Helpers ──
  _updateManifestCache(cleanId: string, noteData: Partial<FirebaseNoteRecord> | Record<string, unknown> | null | undefined): void {
    if (!cleanId || !noteData) return;
    if (!this.state.manifestCache) {
      this.state.manifestCache = new Map();
    }
    const data = noteData as Partial<FirebaseNoteRecord>;
    this.state.manifestCache.set(cleanId, {
      id: cleanId,
      path: data.path || `notes/${cleanId}.html`,
      title: data.title || 'Untitled',
      date: data.date || '',
      updatedAt: data.updatedAt || Date.now(),
      tags: Array.isArray(data.tags) ? data.tags : [],
      workstream: data.workstream || '',
      pinned: !!data.pinned,
      archived: !!data.archived,
      favorite: !!data.favorite
    });
  },

  getManifest(): FirebaseManifestEntry[] {
    if (!this.state.isUnlocked) return [];
    if (!this.state.manifestCache) {
      this.state.manifestCache = new Map();
    }
    return Array.from(this.state.manifestCache.values());
  },
});
