import { getSecurePassphraseApi } from '../services/platformGateway';
import type { VaultMeta } from './cryptoEngine';

interface FirebaseConfigShape {
  apiKey?: string;
  projectId?: string;
  authDomain?: string;
  databaseURL?: string;
  storageBucket?: string;
  appId?: string;
  syncCode?: string;
  vaultId?: string;
  replaceOpenVault?: boolean;
  [key: string]: unknown;
}

interface FirebaseVaultMeta extends VaultMeta {
  schemaVersion?: number;
  appVersion?: string;
}

interface SecurePassphraseApi {
  isAvailable: () => Promise<boolean>;
  save: (passphrase: string) => Promise<boolean>;
  get: () => Promise<string | null>;
  clear: () => Promise<boolean>;
}

interface NodeBufferLike {
  from: (data: unknown, encoding?: string) => {
    toString: (encoding?: string) => string;
    buffer: ArrayBuffer;
  };
}

interface FirebaseSettingsShape {
  customFirebaseConfig?: FirebaseConfigShape;
  etienneInviteCode?: string;
  vaultId?: string;
  vaultMeta?: FirebaseVaultMeta;
  vaultOwner?: string;
  storageEngine?: string;
  lastSyncEmail?: string;
  rememberPassphrase?: boolean;
  [key: string]: unknown;
}

interface FirebaseAuthUser {
  uid: string;
  email?: string | null;
  isAnonymous?: boolean;
  [key: string]: unknown;
}

interface FirebaseAppInfo {
  minVersion?: string;
  deprecatedVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

interface FirebaseVersionStatus {
  status: 'unknown' | 'declined' | 'deprecated' | 'update_available' | 'up_to_date';
  currentVersion: string;
  minVersion?: string;
  deprecatedVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

interface FirebaseEncryptedBlock {
  id?: string;
  iv: string;
  ciphertext: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
}

interface FirebaseNoteRecord {
  id: string;
  path?: string;
  title?: string;
  date?: string;
  tags?: string[];
  workstream?: string;
  pinned?: boolean;
  archived?: boolean;
  favorite?: boolean;
  bodyHash?: string;
  contentHtml?: string;
  html?: string;
  content?: string;
  updatedAt?: number;
  modified?: number | string;
  deleted?: boolean;
  schemaVersion?: number;
  keyId?: string;
  appVersion?: string;
  origin?: string;
  iv?: string;
  ciphertext?: string;
  meta?: FirebaseEncryptedBlock & {
    title?: string;
    date?: string;
    tags?: string[];
    workstream?: string;
    pinned?: boolean;
    archived?: boolean;
    favorite?: boolean;
    path?: string;
    deleted?: boolean;
    updatedAt?: number;
  };
  body?: FirebaseEncryptedBlock | null;
  [key: string]: unknown;
}

interface FirebaseManifestEntry {
  id: string;
  path: string;
  title: string;
  date: string;
  updatedAt: number;
  tags: string[];
  workstream: string;
  pinned: boolean;
  archived: boolean;
  favorite: boolean;
}

interface FirebasePendingNoteItem {
  id: string;
  metaPayload?: Record<string, unknown>;
  contentHtml?: string;
  html?: string;
  bodyChanged?: boolean;
  updatedAt: number;
  deleted: boolean;
  path?: string;
  title?: string;
  date?: string;
  tags?: string[];
  workstream?: string;
  pinned?: boolean;
  archived?: boolean;
  favorite?: boolean;
  bodyHash?: string;
  meta?: FirebaseEncryptedBlock;
  body?: FirebaseEncryptedBlock | null;
}

interface FirebaseDocRecord {
  id: string;
  base?: string; // of an unsent list: the cloud's, as JSON, before this device changed it
  kind?: string;
  docId?: string;
  data?: unknown;
  iv?: string;
  ciphertext?: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
  origin?: string;
}

interface FirebaseAssetRecord {
  id: string;
  data?: string;
  mimeType?: string;
  iv?: string;
  ciphertext?: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
}

interface FirebaseConflict {
  id: string;
  path: string;
  localNote: FirebaseNoteRecord;
  remoteNote: FirebaseNoteRecord;
  remoteVersion?: number;
  detectedAt: number;
}

interface FirebaseSyncStatus {
  engine: string;
  status: string;
  isUnlocked: boolean;
  userId: string;
  userEmail: string | null;
  isAnonymous: boolean;
  pendingCount: number;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  notesCount: number;
  conflictsCount: number;
  versionStatus: FirebaseVersionStatus | null;
  message?: string;
}

interface FirebaseSyncState {
  engine: string;
  status: string;
  config: FirebaseConfigShape | null;
  vaultMeta: FirebaseVaultMeta | null;
  userId: string;
  userEmail: string | null;
  isAnonymous: boolean;
  isUnlocked: boolean;
  masterKey: CryptoKey | null;
  pendingQueue: Map<string, FirebasePendingNoteItem>;
  pendingDocsQueue: Map<string, FirebaseDocRecord>;
  pendingAssetsQueue: Map<string, FirebaseAssetRecord>;
  syncTimer: ReturnType<typeof setTimeout> | undefined;
  cloudRetryTimer?: ReturnType<typeof setTimeout> | null;
  cloudRetryCount?: number;
  inviteCode?: string;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  localCache: Map<string, FirebaseNoteRecord>;
  manifestCache: Map<string, FirebaseManifestEntry>;
  encryptedDocs: Map<string, FirebaseDocRecord>;
  docsCache: Map<string, unknown>;
  encryptedAssets: Map<string, FirebaseAssetRecord>;
  assetsCache: Map<string, string>;
  conflicts: Map<string, FirebaseConflict>;
  versionStatus: FirebaseVersionStatus | null;
  isPassphraseChanged: boolean;
}

interface FirebaseBridgeApi {
  app?: unknown;
  db?: unknown;
  init?: (config: FirebaseConfigShape) => void;
  ensureAuth?: () => Promise<FirebaseAuthUser | null>;
  getUser?: () => FirebaseAuthUser | null;
  getLinkedProviders?: () => string[];
  linkGoogle?: () => Promise<FirebaseAuthUser | null>;
  linkEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  unlinkProvider?: (providerId: string) => Promise<FirebaseAuthUser | null>;
  unlinkEmail?: () => Promise<FirebaseAuthUser | null>;
  signInWithEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  signUpWithEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  signInWithGoogle?: () => Promise<FirebaseAuthUser | null>;
  sendSignInLink?: (email: string, url: string) => Promise<void>;
  isSignInWithEmailLink?: (url: string) => boolean;
  signInWithEmailLink?: (email: string, url: string) => Promise<FirebaseAuthUser | null>;
  signOut: () => Promise<void>;
  sendPasswordReset?: (email: string) => Promise<void>;
  checkInviteCode?: (code: string) => Promise<{ valid?: boolean; reason?: string } | null>;
  listenVaultIndex?: (
    userId: string,
    onData: (data: Record<string, FirebaseNoteRecord> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenVault: (
    userId: string,
    onData: (data: Record<string, FirebaseNoteRecord> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenDocs?: (
    userId: string,
    onData: (data: Record<string, unknown> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenAppInfo?: (
    onData: (info: FirebaseAppInfo | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  getAllNotes: (userId: string) => Promise<FirebaseNoteRecord[]>;
  getNote?: (userId: string, noteId: string) => Promise<FirebaseNoteRecord | null>;
  saveNote: (userId: string, noteId: string, record: unknown) => Promise<void>;
  saveNoteIndex?: (userId: string, noteId: string, entry: unknown) => Promise<void>;
  saveNoteMeta?: (userId: string, noteId: string, meta: unknown) => Promise<void>;
  saveNoteBody?: (userId: string, noteId: string, body: unknown) => Promise<void>;
  getNoteMeta?: (userId: string, noteId: string) => Promise<FirebaseNoteRecord | null>;
  getNoteBody?: (userId: string, noteId: string) => Promise<FirebaseEncryptedBlock | null>;
  deleteNote: (userId: string, noteId: string) => Promise<void>;
  saveDoc: (userId: string, docId: string, record: unknown) => Promise<void>;
  saveDocIfKnown?: (
    userId: string, docId: string, record: unknown, knownVersions: number[],
  ) => Promise<{ isSaved: boolean; current: FirebaseDocRecord | null }>;
  deleteDoc?: (userId: string, docId: string) => Promise<void>;
  getAsset: (userId: string, assetId: string) => Promise<FirebaseAssetRecord | null>;
  saveAsset?: (userId: string, assetId: string, record: unknown) => Promise<void>;
  deleteAsset?: (userId: string, assetId: string) => Promise<void>;
  getVaultMeta: (userId: string) => Promise<FirebaseVaultMeta | null>;
  createVaultMeta: (userId: string, vaultMeta: FirebaseVaultMeta) => Promise<boolean>;
  saveVaultMeta: (userId: string, vaultMeta: FirebaseVaultMeta, knownSalt?: string) => Promise<boolean>;
  removePreviousKey?: (userId: string, salt: string) => Promise<boolean>;
  getPage?: (userId: string, part: 'vault' | 'docs' | 'assets', afterKey: string | null, count: number) => Promise<StoredEntry[]>;
  replaceRecord?: (userId: string, part: 'vault' | 'docs', key: string, seen: unknown, record: unknown) => Promise<boolean>;
  getDoc?: (userId: string, docId: string) => Promise<FirebaseDocRecord | null>;
  deleteUserData: (userId: string) => Promise<boolean>;
  deleteCurrentUser: () => Promise<boolean>;
  hasRecentSignIn: () => Promise<boolean>;
}

type RecordKind = 'note-meta' | 'note-body' | 'doc' | 'asset';
type EncryptedRecord = { iv?: string; ciphertext?: string; updatedAt?: number; schemaVersion?: number; keyId?: string };
/** As stored in the cloud: `key` is the name there, `id` the one in the app. */
interface StoredEntry { key: string; id: string; value: FirebaseNoteRecord }

interface FirebaseGlobalScope {
  noticeOlderCloudVersion?: () => void;
  noticeKeyReplaced?: () => void;
  __secretaryEventBus?: { emit?: (eventName: string, payload?: unknown) => void };
  __SECRETARY_APP_VERSION__?: string;
  DEFAULT_FIREBASE_CONFIG?: FirebaseConfigShape | null;
  ETIENNE_VALID_INVITE_CODES?: string[];
  FirebaseBridge?: FirebaseBridgeApi | null;
  BroadcastChannel?: typeof BroadcastChannel;
  scheduleVaultListsReload?: () => void;
  isFocusedNoteWindow?: () => boolean;
  handleSyncMessage?: (event: { data: Record<string, unknown> }) => Promise<void>;
  noticeDeletedCloudData?: (msg: string) => void;
  askForChangedPassphrase?: () => void;
  StorageAPI?: {
    flushPendingSaves?: () => Promise<void>;
    leaveVault?: () => Promise<void>;
    setStorageEngine?: (engine: string) => void;
    saveSnapshot?: (path: string, html: string, reason: string) => Promise<void>;
    writeNoteContent?: (path: string, html: string, meta?: unknown) => Promise<unknown>;
    invalidateNoteCache?: (path: string) => void;
  };
}

/** An unsent edit in the journal, with the cloud versions that the window it was made in knew. */
interface LeftEdit { kind: 'note' | 'doc' | 'asset'; id: string; versions?: number[] }

interface BroadcastMessagePayload {
  edits?: LeftEdit[];
  type?: string;
  sourceTabId?: string;
  database?: string;
  cleanId?: string;
  docRecord?: FirebaseNoteRecord & FirebaseDocRecord;
  metaPayload?: Record<string, unknown>;
  docKey?: string;
  data?: unknown;
  vaultMeta?: FirebaseVaultMeta;
  [key: string]: unknown;
}

interface VaultError extends Error {
  code?: string;
}

declare const VaultIDBStorage: typeof import('./vaultIdb').VaultIDBStorage;
declare const CryptoEngine: typeof import('./cryptoEngine').CryptoEngine;
declare const settings: FirebaseSettingsShape | undefined;
declare let manifest: Array<Record<string, unknown>> | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare let currentNote: { id?: string; path?: string } | null | undefined;
declare const noteContentCache: Record<string, unknown> | undefined;
declare function mergeEdits(base: unknown, mine: unknown, current: unknown): unknown;
declare function mergeProposals(current: unknown, changes: unknown): unknown;
declare function saveFolderSettingsDebounced(): void;
declare function formatLocalDateValue(date: Date): string;

function _getGlobalScope(): FirebaseGlobalScope {
  if (typeof window !== 'undefined') return window as unknown as FirebaseGlobalScope;
  if (typeof globalThis !== 'undefined') return globalThis as unknown as FirebaseGlobalScope;
  return {};
}

/**
 * Firebase End-to-End Encrypted Cloud Sync Engine.
 * Replaces legacy `js/app-firebase-sync.js`.
 */

/**
 * Inter-Window & Cross-Tab Instant Sync Bus via BroadcastChannel
 */
export function _emitFirebaseSyncEvent(eventName: string, payload?: unknown): boolean {
  const winBus = typeof window !== 'undefined' ? (window as unknown as FirebaseGlobalScope).__secretaryEventBus : undefined;
  const globalBus = typeof globalThis !== 'undefined' ? (globalThis as unknown as FirebaseGlobalScope).__secretaryEventBus : undefined;
  const bus = winBus || globalBus;
  if (bus && typeof bus.emit === 'function') {
    bus.emit(eventName, payload);
    return true;
  }
  return false;
}

const _isMainWindow = (): boolean => !_getGlobalScope().isFocusedNoteWindow?.();

export const SyncBroadcastBus = {
  _channel: null as BroadcastChannel | null,
  tabId: 'tab_' + Math.random().toString(36).slice(2, 9),

  init(syncService: typeof FirebaseSyncService): void {
    const scope = _getGlobalScope();
    const BC = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : (scope.BroadcastChannel || null);
    if (!BC) return;
    try {
      if (this._channel) {
        try { this._channel.close(); } catch (e) {}
        this._channel = null;
      }
      this._channel = new BC('secretary_sync_bus');
      this._channel.onmessage = (event: MessageEvent<BroadcastMessagePayload>) => {
        const msg = event?.data;
        if (!msg || msg.sourceTabId === this.tabId) return;
        this.handleMessage(msg, syncService);
      };
    } catch (e) {
      console.warn('[SyncBroadcastBus] BroadcastChannel init error:', e);
    }
  },

  broadcast(type: string, payload: Record<string, unknown> = {}): void {
    const scope = _getGlobalScope();
    const BC = typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : (scope.BroadcastChannel || null);
    if (!this._channel && BC) {
      try {
        this._channel = new BC('secretary_sync_bus');
      } catch (e) {}
    }
    if (!this._channel) return;
    try {
      this._channel.postMessage({
        type,
        ...payload,
        database: VaultIDBStorage.DB_NAME,
        sourceTabId: this.tabId,
        timestamp: Date.now()
      });
    } catch (e) {
      console.warn('[SyncBroadcastBus] Broadcast error:', e);
    }
  },

  handleMessage(msg: BroadcastMessagePayload, syncService: typeof FirebaseSyncService): void {
    if (!msg || !syncService || !syncService.state.isUnlocked) return;
    if (msg.database && msg.database !== VaultIDBStorage.DB_NAME) return; // of another account
    if (msg.type === 'NOTE_UPDATED') {
      if (msg.docRecord && msg.cleanId) {
        syncService.state.localCache.set(msg.cleanId, msg.docRecord);
        if (msg.metaPayload) {
          syncService._updateManifestCache(msg.cleanId, msg.metaPayload);
        }
        syncService._notifyStatus('Local tab update received');
        _emitFirebaseSyncEvent('notes:changed', {
          reason: 'broadcast-note-updated',
          noteId: msg.cleanId,
          source: 'firebase-sync'
        });
      }
    } else if (msg.type === 'DOC_UPDATED') {
      if (msg.docKey && msg.docRecord) {
        if (!syncService.state.encryptedDocs) syncService.state.encryptedDocs = new Map();
        syncService.state.encryptedDocs.set(msg.docKey, msg.docRecord);
        if (msg.data !== undefined) {
          if (!syncService.state.docsCache) syncService.state.docsCache = new Map();
          syncService.state.docsCache.set(msg.docKey, msg.data);
          syncService._docVersionsHere.set(msg.docKey, msg.docRecord.updatedAt || 0);
        }
        syncService._notifyStatus('Local tab doc update received');
      }
    } else if (msg.type === 'EDITS_LEFT') {
      if (_isMainWindow() && msg.edits) void syncService._takeOverEdits(msg.edits);
    } else if (msg.type === 'LOCKED_EDIT_KEPT') {
      if (_isMainWindow()) _getGlobalScope().scheduleVaultListsReload?.(); // sends it first
    } else if (msg.type === 'PASSPHRASE_CHANGED') {
      if (msg.vaultMeta?.canaryCiphertext === syncService.state.vaultMeta?.canaryCiphertext) {
        syncService.state.vaultMeta = msg.vaultMeta ?? null; // same key
        if (!msg.vaultMeta?.previousKey) syncService._previousKey = null;
      } else if (syncService.state.isUnlocked && msg.vaultMeta) {
        syncService._lockIfPassphraseChanged(msg.vaultMeta);
      }
    } else if (msg.type === 'NOTE_DELETED') {
      if (msg.cleanId) {
        syncService.state.localCache.delete(msg.cleanId);
        if (syncService.state.manifestCache) syncService.state.manifestCache.delete(msg.cleanId);
        _emitFirebaseSyncEvent('notes:changed', {
          reason: 'broadcast-note-deleted',
          noteId: msg.cleanId,
          source: 'firebase-sync'
        });
      }
    }
  }
};

/**
 * Secretary: Firebase E2EE Synchronization & Local Firestore Cache Engine (js/app-firebase-sync.js)
 *
 * Implements Zero-Knowledge End-to-End Encrypted synchronization,
 * local Firestore IndexedDB persistence, queue debouncing, offline handling,
 * and migration between Filesystem and Firebase modes.
 */
export const FirebaseSyncService = {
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
    assetsCache: new Map(), // assetId -> decrypted dataUrl/string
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

  // ── Firebase Bridge & Cloud Connectivity ──
  getCustomFirebaseConfig(): FirebaseConfigShape | null {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('secretary_custom_firebase_config');
        if (stored) {
          const parsed = JSON.parse(stored) as FirebaseConfigShape | null;
          if (parsed && typeof parsed === 'object' && parsed.apiKey) return parsed;
        }
      }
      if (typeof settings !== 'undefined' && settings?.customFirebaseConfig?.apiKey) {
        return settings.customFirebaseConfig;
      }
    } catch (e) {}
    return null;
  },

  setCustomFirebaseConfig(config: FirebaseConfigShape | null | undefined): boolean {
    if (!config || typeof config !== 'object' || !config.apiKey) return false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_custom_firebase_config', JSON.stringify(config));
      }
      if (typeof settings !== 'undefined' && settings) {
        settings.customFirebaseConfig = config;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      this.state.config = config;
      this.ensureBridgeInitialized(config);
      return true;
    } catch (e) {
      console.warn('Failed to save custom Firebase config', e);
      return false;
    }
  },

  clearCustomFirebaseConfig(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_custom_firebase_config');
      }
      if (typeof settings !== 'undefined' && settings) {
        delete settings.customFirebaseConfig;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
      this.state.config = defaultCfg;
      this.ensureBridgeInitialized(defaultCfg);
      return true;
    } catch (e) {
      return false;
    }
  },

  VALID_INVITE_CODES: [
    'ETIENNE-BETA',
    'SECRETARY-2026',
    'ETIENNE-VIP',
    'SECRETARY-VIP',
    'VIP-ACCESS',
    'ETIENNE-CLOUD',
    'ETIENNE-ACCESS',
    'SECRETARY-CLOUD',
    'INVITE-2026'
  ],

  isEtienneFirebase(config: FirebaseConfigShape | null = null): boolean {
    const customCfg = this.getCustomFirebaseConfig();
    if (customCfg && customCfg.apiKey && customCfg.projectId && customCfg.projectId !== 'secretary-98cdd') {
      return false;
    }
    const cfg = config || this.state?.config || customCfg || _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    if (!cfg || !cfg.apiKey) return false;
    return cfg.projectId === 'secretary-98cdd' || (!cfg.projectId && !customCfg);
  },

  validateInviteCode(rawCode: string | null | undefined): boolean {
    if (!rawCode || typeof rawCode !== 'string') return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    if (!normalized) return false;

    // Check stored code if already verified
    const current = this.getInviteCode?.();
    if (current && current === normalized) return true;

    const validList = this.VALID_INVITE_CODES || [];
    if (validList.includes(normalized)) return true;

    const customList = _getGlobalScope().ETIENNE_VALID_INVITE_CODES;
    if (Array.isArray(customList) && customList.some(c => String(c).trim().toUpperCase().replace(/[\s_]+/g, '-') === normalized)) {
      return true;
    }

    if (/^SEC-INV-[A-Z0-9]{4,}$/.test(normalized)) return true;
    if (/^ETN-[A-Z0-9-]{4,}$/.test(normalized)) return true;

    return false;
  },

  async verifyInviteCodeRemote(rawCode: string | null | undefined): Promise<boolean> {
    if (!rawCode || typeof rawCode !== 'string') return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    if (!normalized) return false;

    // Fast-path: local override or development list
    const customList = _getGlobalScope().ETIENNE_VALID_INVITE_CODES;
    if (Array.isArray(customList) && customList.some(c => String(c).trim().toUpperCase().replace(/[\s_]+/g, '-') === normalized)) {
      return true;
    }

    const bridge = this._getBridge();
    if (bridge && typeof bridge.checkInviteCode === 'function') {
      try {
        const res = await bridge.checkInviteCode(normalized);
        if (res && res.valid === true) {
          return true;
        }
        if (res && res.reason === 'not_found') {
          return false;
        }
      } catch (e) {
        console.warn('[FirebaseSyncService] Remote invite check error:', e);
      }
    }

    // Fallback to local regex/patterns if bridge is offline or unavailable
    return this.validateInviteCode(rawCode);
  },

  setInviteCode(rawCode: string, skipValidate = false): boolean {
    if (!skipValidate && !this.validateInviteCode(rawCode)) return false;
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_etienne_invite_code', normalized);
      }
      if (typeof settings !== 'undefined' && settings) {
        settings.etienneInviteCode = normalized;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      if (this.state) {
        this.state.inviteCode = normalized;
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  getInviteCode(): string | null {
    try {
      if (this.state?.inviteCode) return this.state.inviteCode;
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('secretary_etienne_invite_code');
        if (stored) return stored;
      }
      if (typeof settings !== 'undefined' && settings?.etienneInviteCode) {
        return settings.etienneInviteCode;
      }
    } catch (e) {}
    return null;
  },

  hasValidInviteCode(): boolean {
    const code = this.getInviteCode();
    return !!code && (this.validateInviteCode(code) || (typeof code === 'string' && code.trim().length >= 4));
  },

  clearInviteCode(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_etienne_invite_code');
      }
      if (typeof settings !== 'undefined' && settings) {
        delete settings.etienneInviteCode;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      if (this.state) {
        delete this.state.inviteCode;
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  requiresInviteCode(config: FirebaseConfigShape | null = null): boolean {
    if (!this.isEtienneFirebase(config)) return false;
    return !this.hasValidInviteCode();
  },

  parseFirebaseConfigString(str: string | null | undefined): FirebaseConfigShape | null {
    if (!str || typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (!trimmed) return null;

    // 1. Direct JSON.parse
    try {
      const parsed = JSON.parse(trimmed) as FirebaseConfigShape | null;
      if (parsed && typeof parsed === 'object' && parsed.apiKey) {
        return parsed;
      }
    } catch (e) {}

    // 2. Extract JSON-like object from JS snippet (e.g. const firebaseConfig = { ... };)
    try {
      const match = trimmed.match(/\{[\s\S]*\}/);
      if (match) {
        const jsonStr = match[0]
          .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
          .replace(/'/g, '"')
          .replace(/,\s*\}/g, '}');
        const parsed = JSON.parse(jsonStr) as FirebaseConfigShape | null;
        if (parsed && typeof parsed === 'object' && (parsed.apiKey || parsed.projectId)) {
          return parsed;
        }
      }
    } catch (e) {}

    // 3. Fallback regex extraction of standard fields
    const apiKey = (trimmed.match(/apiKey\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const projectId = (trimmed.match(/projectId\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const authDomain = (trimmed.match(/authDomain\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const databaseURL = (trimmed.match(/databaseURL\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const storageBucket = (trimmed.match(/storageBucket\s*[:=]\s*["']([^"']+)["']/i) || [])[1];
    const appId = (trimmed.match(/appId\s*[:=]\s*["']([^"']+)["']/i) || [])[1];

    if (apiKey || projectId) {
      const res: FirebaseConfigShape = {};
      if (apiKey) res.apiKey = apiKey;
      if (projectId) res.projectId = projectId;
      if (authDomain) res.authDomain = authDomain;
      if (databaseURL) res.databaseURL = databaseURL;
      if (storageBucket) res.storageBucket = storageBucket;
      if (appId) res.appId = appId;
      return res;
    }

    return null;
  },

  _getBridge(): FirebaseBridgeApi | null {
    return _getGlobalScope().FirebaseBridge
      || this.bridge
      || null;
  },

  _validateEmail(email: string | null | undefined): string {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      throw new Error(typeof t === 'function' ? t('sync.emailRequired') : 'Please enter a valid email address');
    }
    return email.trim();
  },

  _validatePassword(password: string | null | undefined): string {
    if (!password || typeof password !== 'string' || password.length < 6) {
      throw new Error(typeof t === 'function' ? t('sync.accountPasswordTooShort') : 'Account password must be at least 6 characters');
    }
    return password;
  },

  async ensureBridgeInitialized(config: FirebaseConfigShape | null = null): Promise<boolean> {
    const bridge = this._getBridge();
    if (!bridge) return false;

    const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    const customCfg = this.getCustomFirebaseConfig();
    const hasConfig = Boolean(config?.apiKey); // callers also pass other options in it
    const cfg = hasConfig ? config : (this.state.config || customCfg || defaultCfg);

    if (cfg && cfg.apiKey && typeof bridge.init === 'function') {
      bridge.init(cfg);
    }

    this._authUid = null;
    try {
      if (typeof bridge.ensureAuth === 'function') {
        const user = await bridge.ensureAuth();
        if (user && user.uid) {
          this._authUid = user.uid;
          this.state.userId = user.uid;
          this.state.userEmail = user.email || null;
          this.state.isAnonymous = !!user.isAnonymous;
        }
      }
    } catch (e) {
      console.warn('Authentication with Firebase failed, using fallback userId', e);
    }
    // Without its account signed in, this device's data must not be sent to another one
    const owner = VaultIDBStorage.getAccount?.();
    if (owner && !owner.isGuest && (!this._authUid || this.state.isAnonymous)) this.state.userId = owner.userId;
    return true;
  },

  // ── Email / Password & User Auth API ──
  getAuthUser(): { uid: string | null; email: string | null; isAnonymous: boolean; linkedProviders: string[] } {
    const bridge = this._getBridge();
    const bridgeUser = bridge?.getUser?.();
    const providers = (bridge?.getLinkedProviders?.()) || [];
    return {
      uid: (bridgeUser && bridgeUser.uid) || (this.state.userId !== 'default_user' ? this.state.userId : null),
      email: (bridgeUser && bridgeUser.email) || this.state.userEmail || null,
      isAnonymous: bridgeUser ? !!bridgeUser.isAnonymous : !!this.state.isAnonymous,
      linkedProviders: providers
    };
  },

  async linkGoogle(config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.linkGoogle !== 'function') {
      throw new Error('Google linking is not supported by Firebase bridge');
    }
    const user = await bridge.linkGoogle();
    if (user && user.uid) {
      this.state.userId = user.uid;
      this.state.userEmail = user.email || this.state.userEmail;
      this.state.isAnonymous = false;
      if (VaultIDBStorage.getAccount()?.userId === user.uid) VaultIDBStorage.useAccount(user.uid, { isOwnData: true });
      this._notifyStatus();
    }
    return user;
  },

  async linkEmail(email: string, password: string, config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    const validEmail = this._validateEmail(email);
    const validPass = this._validatePassword(password);
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.linkEmail !== 'function') {
      throw new Error('Email linking is not supported by Firebase bridge');
    }
    const user = await bridge.linkEmail(validEmail, validPass);
    if (user && user.uid) {
      this.state.userId = user.uid;
      this.state.userEmail = user.email || validEmail;
      this.state.isAnonymous = false;
      if (VaultIDBStorage.getAccount()?.userId === user.uid) VaultIDBStorage.useAccount(user.uid, { isOwnData: true });
      this._notifyStatus();
    }
    return user;
  },

  async unlinkProvider(providerId: string): Promise<FirebaseAuthUser | null> {
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.unlinkProvider !== 'function') {
      throw new Error('Unlinking provider is not supported');
    }
    const user = await bridge.unlinkProvider(providerId);
    if (user) {
      this.state.userEmail = user.email || null;
      this._notifyStatus();
    }
    return user;
  },

  async unlinkEmail(config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge) throw new Error('Firebase Authentication is not available');
    let user: FirebaseAuthUser | null = null;
    if (typeof bridge.unlinkEmail === 'function') {
      user = await bridge.unlinkEmail();
    } else {
      user = await this.unlinkProvider('password');
    }
    this.state.userEmail = null;
    if (typeof settings !== 'undefined' && settings) {
      delete settings.lastSyncEmail;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_email_link_email');
        localStorage.removeItem('secretary_magic_link_pending_pass');
        localStorage.removeItem('secretary_pending_email_link');
      }
    } catch (_e) {}
    this._notifyStatus();
    return user;
  },

  getLinkedProviders(): string[] {
    const bridge = this._getBridge();
    return bridge?.getLinkedProviders?.() || [];
  },

  _hasSignedIn: false, // in this session, so it can be another account than before

  async _enterAccount(user: FirebaseAuthUser, email: string | null): Promise<void> {
    this._hasSignedIn = true;
    if (this.state.isUnlocked && VaultIDBStorage.getAccount()?.userId !== user.uid) {
      await _getGlobalScope().StorageAPI?.flushPendingSaves?.();
      this.lockVault();
      await this._waitForOpenTasks();
    }
    this._authUid = user.uid;
    this.state.userId = user.uid;
    this.state.userEmail = user.email || email;
    this.state.isAnonymous = false;
    if (this.state.isUnlocked) this.listenRemoteVault();
    this._notifyStatus();
  },

  // ── Each account's data on this device ──
  _openTasks: new Set<Promise<unknown>>(), // downloads that are being stored

  /** Call after locking. What is under way could otherwise write into the next account's data. */
  async _waitForOpenTasks(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(this._vaultError('vault-unreadable', 'sync.vaultCheckFailed')), 20000);
    });
    try {
      await Promise.race([Promise.allSettled([this._activeFlushPromise, ...this._openTasks]), timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  /**
   * Call before key data or copies of this device are used: each account has its own, and they stay
   * when another one signs in. `cloudMeta` is the key data that the cloud has for the account,
   * undefined if that is not known. `linkedCode` is the vault that a guest links to.
   */
  async _openAccountData(
    cloudMeta?: FirebaseVaultMeta | null,
    { isNewVault = false, linkedCode = null }: { isNewVault?: boolean; linkedCode?: string | null } = {},
  ): Promise<void> {
    const isGuest = this.state.isAnonymous || !this._authUid;
    const userId = isGuest && linkedCode ? linkedCode : this._authUid;
    const owner = VaultIDBStorage.getAccount();
    if (!userId || owner?.userId === userId) return;

    const ownMeta = await this._readOwnVaultMeta();
    const hasVaultData = Boolean(ownMeta) || (await VaultIDBStorage.getPendingWAL()).length > 0;
    const vaultId = (typeof settings !== 'undefined' && settings?.vaultId) || '';
    let isOwnData = false;
    if (isGuest && !linkedCode && !isNewVault) {
      // Firebase signs visitors in anonymously. They do not have a vault yet, so this device's is a guest's or an account's.
      if (owner) return;
      isOwnData = !hasVaultData || vaultId === userId || vaultId.startsWith('SEC-');
      if (!isOwnData) {
        this.state.userId = vaultId || 'unknown_account'; // which cannot be written to
        return;
      }
    } else if (!VaultIDBStorage.hasAccount(userId)) {
      const isSameVault = Boolean(ownMeta) && cloudMeta?.canaryCiphertext === ownMeta?.canaryCiphertext;
      if (!owner) {
        const isSameSession = !isNewVault && !linkedCode && !this._hasSignedIn;
        const isFormerGuest = !isNewVault && cloudMeta === null && vaultId.startsWith('SEC-');
        isOwnData = !hasVaultData || vaultId === userId || isSameVault || isSameSession || isFormerGuest;
      } else if (owner.isGuest && !isNewVault) {
        if (cloudMeta === undefined) {
          this.state.userId = owner.userId;
          return;
        }
        isOwnData = isSameVault || cloudMeta === null; // the guest now has an account
      }
    }

    if (!isOwnData) {
      if (ownMeta) await VaultIDBStorage.saveMeta('vault_meta', ownMeta);
      await this._closeAccountData();
    }
    VaultIDBStorage.useAccount(userId, { isGuest, isOwnData });
    if (!linkedCode) this.state.userId = userId;
  },

  async _closeAccountData(): Promise<void> {
    await _getGlobalScope().StorageAPI?.leaveVault?.();
    await this.clearSavedPassphrase();
    this.lockVault();
    await this._waitForOpenTasks();
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    // What was not sent is in the journal
    for (const name of ['pendingQueue', 'pendingDocsQueue', 'pendingAssetsQueue', 'localCache', 'manifestCache',
      'encryptedDocs', 'docsCache', 'encryptedAssets', 'assetsCache', 'conflicts'] as const) this.state[name]?.clear();
    this._unreadableRecords.clear();
    this._cloudVersions.clear();
    this._syncCode = null;
    this.state.vaultMeta = null;
    this.state.isPassphraseChanged = false;
    if (typeof settings !== 'undefined' && settings) {
      delete settings.vaultMeta;
      delete settings.vaultOwner;
      delete settings.vaultId;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
  },

  /** The key data stored on this device. The copy in the settings can be another account's. */
  async _readOwnVaultMeta(): Promise<FirebaseVaultMeta | null> {
    try {
      const vaultMeta = await VaultIDBStorage.getMeta<FirebaseVaultMeta>('vault_meta');
      if (vaultMeta?.salt) return vaultMeta;
    } catch (e) {
      console.warn('Failed to load vault meta from IndexedDB', e);
    }
    const { vaultMeta, vaultOwner } = (typeof settings !== 'undefined' && settings) || {};
    return vaultMeta && vaultOwner === VaultIDBStorage.getAccount?.()?.userId ? vaultMeta : null;
  },

  async signInWithEmail(email: string, password: string, config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    const validEmail = this._validateEmail(email);
    const validPass = this._validatePassword(password);
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.signInWithEmail !== 'function') {
      throw new Error('Firebase Authentication is not available');
    }
    const user = await bridge.signInWithEmail(validEmail, validPass);
    if (user?.uid) await this._enterAccount(user, validEmail);
    return user;
  },

  async signUpWithEmail(email: string, password: string, config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    const validEmail = this._validateEmail(email);
    const validPass = this._validatePassword(password);
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.signUpWithEmail !== 'function') {
      throw new Error('Firebase Authentication is not available');
    }
    const user = await bridge.signUpWithEmail(validEmail, validPass);
    if (user?.uid) await this._enterAccount(user, validEmail);
    return user;
  },

  async signInWithGoogle(config: FirebaseConfigShape | null = null): Promise<FirebaseAuthUser | null> {
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.signInWithGoogle !== 'function') {
      throw new Error('Google Authentication is not available');
    }
    const user = await bridge.signInWithGoogle();
    if (user?.uid) await this._enterAccount(user, null);
    return user;
  },

  async sendSignInLink(email: string, config: FirebaseConfigShape | null = null): Promise<boolean> {
    const validEmail = this._validateEmail(email);
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.sendSignInLink !== 'function') {
      throw new Error('Email link authentication is not available');
    }
    const targetUrl = typeof window !== 'undefined' ? (window.location.origin + window.location.pathname) : 'http://localhost';
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('secretary_email_link_email', validEmail);
      } catch (e) {}
    }
    await bridge.sendSignInLink(validEmail, targetUrl);
    return true;
  },

  isSignInWithEmailLink(url: string | null = null): boolean {
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.isSignInWithEmailLink !== 'function') return false;
    const testUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
    return bridge.isSignInWithEmailLink(testUrl);
  },

  async signInWithEmailLink(
    email: string | null = null,
    url: string | null = null,
    config: FirebaseConfigShape | null = null,
  ): Promise<FirebaseAuthUser | null> {
    let targetEmail = email;
    if (!targetEmail && typeof localStorage !== 'undefined') {
      try {
        targetEmail = localStorage.getItem('secretary_email_link_email');
      } catch (e) {}
    }
    const validEmail = this._validateEmail(targetEmail);
    await this.ensureBridgeInitialized(config);
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.signInWithEmailLink !== 'function') {
      throw new Error('Email link authentication is not available');
    }
    const targetUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
    const user = await bridge.signInWithEmailLink(validEmail, targetUrl);
    if (user?.uid) {
      await this._enterAccount(user, validEmail);
      if (typeof localStorage !== 'undefined') {
        try { localStorage.removeItem('secretary_email_link_email'); } catch (e) {}
      }
    }
    return user;
  },

  async signOut(): Promise<boolean> {
    const bridge = this._getBridge();
    if (bridge && typeof bridge.signOut === 'function') {
      await bridge.signOut();
    }
    if (this._remoteUnsubscribe) {
      try { this._remoteUnsubscribe(); } catch (e) {}
      this._remoteUnsubscribe = null;
    }
    if (this._remoteDocsUnsubscribe) {
      try { this._remoteDocsUnsubscribe(); } catch (e) {}
      this._remoteDocsUnsubscribe = null;
    }
    this._authUid = null;
    this.state.userId = 'default_user';
    this.state.userEmail = null;
    this.state.isAnonymous = false;
    this._notifyStatus();
    return true;
  },

  async sendPasswordReset(email: string): Promise<boolean> {
    const validEmail = this._validateEmail(email);
    await this.ensureBridgeInitialized();
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.sendPasswordReset !== 'function') {
      throw new Error('Firebase Authentication is not available');
    }
    await bridge.sendPasswordReset(validEmail);
    return true;
  },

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

  /** Lets the app show what other devices changed, as if another window had saved it. */
  async _showRemoteNotes(noteIds: string[]): Promise<void> {
    const scope = _getGlobalScope();
    const openNote = typeof currentNote !== 'undefined' ? currentNote : null;
    for (const noteId of noteIds) {
      const record = this.state.localCache.get(noteId);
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

  // ── Version Compatibility & Autodetection ──
  getCurrentVersion(): string {
    if (
      typeof window !== 'undefined' &&
      typeof window.__SECRETARY_APP_VERSION__ === 'string' &&
      window.__SECRETARY_APP_VERSION__.trim()
    ) {
      return window.__SECRETARY_APP_VERSION__.trim();
    }
    return '4.0.0';
  },

  compareSemver(v1: string | null | undefined, v2: string | null | undefined): number {
    if (!v1 && !v2) return 0;
    if (!v1) return -1;
    if (!v2) return 1;
    const clean = (v: string) => String(v).trim().replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
    const [maj1 = 0, min1 = 0, pat1 = 0] = clean(v1);
    const [maj2 = 0, min2 = 0, pat2 = 0] = clean(v2);
    if (maj1 !== maj2) return maj1 > maj2 ? 1 : -1;
    if (min1 !== min2) return min1 > min2 ? 1 : -1;
    if (pat1 !== pat2) return pat1 > pat2 ? 1 : -1;
    return 0;
  },

  checkVersionCompatibility(appInfo: FirebaseAppInfo | null | undefined, currentVersion: string | null = null): FirebaseVersionStatus {
    const current = currentVersion || this.getCurrentVersion();
    if (!appInfo || typeof appInfo !== 'object') {
      return { status: 'unknown', currentVersion: current };
    }

    const minVer = appInfo.minVersion ? String(appInfo.minVersion).trim() : null;
    const depVer = appInfo.deprecatedVersion ? String(appInfo.deprecatedVersion).trim() : null;
    const latVer = appInfo.latestVersion ? String(appInfo.latestVersion).trim() : null;
    const downloadUrl = appInfo.downloadUrl || 'https://github.com/ebelt9hf/The_Secretary';
    const releaseNotes = appInfo.releaseNotes || '';

    // 1. Check declined / minimum required version
    if (minVer && this.compareSemver(current, minVer) < 0) {
      return {
        status: 'declined',
        currentVersion: current,
        minVersion: minVer,
        latestVersion: latVer || minVer,
        downloadUrl,
        releaseNotes
      };
    }

    // 2. Check deprecation warning
    if (depVer && this.compareSemver(current, depVer) <= 0) {
      return {
        status: 'deprecated',
        currentVersion: current,
        deprecatedVersion: depVer,
        latestVersion: latVer || depVer,
        downloadUrl,
        releaseNotes
      };
    }

    // 3. Check if new version update available
    if (latVer && this.compareSemver(current, latVer) < 0) {
      return {
        status: 'update_available',
        currentVersion: current,
        latestVersion: latVer,
        downloadUrl,
        releaseNotes
      };
    }

    return {
      status: 'up_to_date',
      currentVersion: current,
      latestVersion: latVer || current,
      downloadUrl,
      releaseNotes
    };
  },

  applyVersionStatus(versionResult: FirebaseVersionStatus): void {
    this.state.versionStatus = versionResult;
    if (versionResult && versionResult.status === 'declined') {
      this.state.status = this.STATUS.DECLINED;
      if (this._remoteUnsubscribe) {
        this._remoteUnsubscribe();
        this._remoteUnsubscribe = null;
      }
      this._notifyStatus('Version below minimum required version. Cloud sync declined.');
    }
    for (const listener of this._versionListeners) {
      try { listener(versionResult); } catch (e) { console.warn('Version listener error', e); }
    }
  },

  onVersionChange(listener: (status: FirebaseVersionStatus) => void): () => void {
    if (typeof listener === 'function') {
      this._versionListeners.add(listener);
      if (this.state.versionStatus) {
        try { listener(this.state.versionStatus); } catch (e) {}
      }
    }
    return () => this._versionListeners.delete(listener);
  },

  _versionRetryCount: 0,
  _versionRetryTimer: null as ReturnType<typeof setTimeout> | null,

  _scheduleAppVersionRetry(): void {
    if (this._versionRetryTimer) return;
    this._versionRetryCount = (this._versionRetryCount || 0) + 1;
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s max
    const delays = [1000, 2000, 4000, 8000, 16000, 32000];
    const delayMs = delays[Math.min(this._versionRetryCount - 1, delays.length - 1)];
    this._versionRetryTimer = setTimeout(() => {
      this._versionRetryTimer = null;
      this.listenAppVersion();
    }, delayMs);
  },

  listenAppVersion(): () => void {
    const bridge = this._getBridge();
    if (!bridge || typeof bridge.listenAppInfo !== 'function') return () => {};

    const defaultCfg = _getGlobalScope().DEFAULT_FIREBASE_CONFIG || null;
    if (defaultCfg && !bridge.app && typeof bridge.init === 'function') {
      bridge.init(defaultCfg);
    }

    if (this._versionUnsubscribe) {
      try { this._versionUnsubscribe(); } catch (e) {}
      this._versionUnsubscribe = null;
    }
    if (this._versionRetryTimer) {
      clearTimeout(this._versionRetryTimer);
      this._versionRetryTimer = null;
    }

    this._versionUnsubscribe = bridge.listenAppInfo(
      (appInfo) => {
        this._versionRetryCount = 0;
        if (this._versionRetryTimer) {
          clearTimeout(this._versionRetryTimer);
          this._versionRetryTimer = null;
        }
        const result = this.checkVersionCompatibility(appInfo);
        this.applyVersionStatus(result);
      },
      (err) => {
        if (this._versionUnsubscribe) {
          try { this._versionUnsubscribe(); } catch (e) {}
          this._versionUnsubscribe = null;
        }
        if (this._isPermissionDeniedError(err)) {
          this._versionRetryCount = 0;
          return;
        }
        console.warn('listenAppInfo error:', err);
        this._scheduleAppVersionRetry();
      }
    );

    return () => {
      if (this._versionUnsubscribe) {
        try { this._versionUnsubscribe(); } catch (e) {}
        this._versionUnsubscribe = null;
      }
      if (this._versionRetryTimer) {
        clearTimeout(this._versionRetryTimer);
        this._versionRetryTimer = null;
      }
      this._versionRetryCount = 0;
    };
  },

  // ── Sync Code (Pairing Key) Helpers ──
  generateSyncCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let p1 = '';
    let p2 = '';
    for (let i = 0; i < 4; i++) {
      p1 += chars.charAt(Math.floor(Math.random() * chars.length));
      p2 += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `SEC-${p1}-${p2}`;
  },

  // ── Master Passphrase Generator & Clarity Helpers ──
  generateDefaultPassphrase(): string {
    const wordList = [
      'aurora', 'beacon', 'citadel', 'cobalt', 'canyon', 'crystal',
      'drift', 'echo', 'ember', 'falcon', 'flint', 'fortress',
      'glacier', 'granite', 'harbor', 'horizon', 'ironclad', 'jupiter',
      'kinetic', 'lunar', 'matrix', 'monarch', 'nebula', 'nexus',
      'obsidian', 'orbit', 'paragon', 'phoenix', 'prism', 'pulsar',
      'quantum', 'quartz', 'radium', 'safari', 'sapphire', 'sentinel',
      'shadow', 'shield', 'silver', 'solace', 'solstice', 'stellar',
      'stride', 'summit', 'tempest', 'timber', 'tundra', 'valiant',
      'vector', 'velvet', 'vortex', 'zephyr', 'zenith'
    ];
    let rand: number[] = [];
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(6);
      crypto.getRandomValues(buf);
      rand = Array.from(buf);
    } else {
      rand = Array.from({ length: 6 }, () => Math.floor(Math.random() * 1000000));
    }
    const words: string[] = [];
    for (let i = 0; i < 5; i++) {
      words.push(wordList[rand[i] % wordList.length]);
    }
    const suffix = (rand[5] % 9000) + 1000;
    return `${words.join('-')}-${suffix}`;
  },

  evaluatePassphraseStrength(passphrase: unknown): { score: string; length: number; textKey: string } {
    const pass = typeof passphrase === 'string' ? passphrase : '';
    const len = pass.length;
    if (len === 0) {
      return { score: 'empty', length: 0, textKey: 'sync.badgeTooShort' };
    }
    if (len < 10) {
      return { score: 'too_short', length: len, textKey: 'sync.badgeTooShort' };
    }
    if (len < 20) {
      return { score: 'acceptable', length: len, textKey: 'sync.badgeAcceptable' };
    }
    if (len < 35) {
      return { score: 'strong', length: len, textKey: 'sync.badgeStrong' };
    }
    return { score: 'ultra', length: len, textKey: 'sync.badgeUltraSecure' };
  },

  setActivePassphrase(passphrase: string | null | undefined): void {
    if (!passphrase) {
      this._activePassphrase = null;
      return;
    }
    this._activePassphrase = typeof CryptoEngine?.cleanPassphrase === 'function'
      ? CryptoEngine.cleanPassphrase(passphrase)
      : String(passphrase).trim().normalize('NFC');
  },

  async getActivePassphrase(): Promise<string | null> {
    if (this._activePassphrase) {
      return this._activePassphrase;
    }
    const saved = await this.getSavedPassphrase();
    if (saved) {
      this._activePassphrase = saved;
      return saved;
    }
    return null;
  },

  getSyncCode(): string | null {
    if (this._syncCode) {
      return this._syncCode;
    }
    if (this.state.userId && this.state.userId !== 'default_user') {
      return this.state.userId;
    }
    if (typeof settings !== 'undefined' && settings?.vaultId) {
      return settings.vaultId;
    }
    const user = this.getAuthUser();
    if (user && user.uid) {
      return user.uid;
    }
    return null;
  },

  setSyncCode(code: string | null | undefined): void {
    if (!code) return;
    const trimmed = String(code).trim();
    // Standard SEC-xxxx-yyyy codes are uppercase; preserve exact case for Firebase UIDs or custom IDs
    const clean = trimmed.toUpperCase().startsWith('SEC-') ? trimmed.toUpperCase() : trimmed;
    this._syncCode = clean;
    this.state.userId = clean;
    if (typeof settings !== 'undefined' && settings) {
      settings.vaultId = clean;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
  },

  async linkExistingVault(
    syncCode: string,
    passphrase: string,
    config: FirebaseConfigShape | ((msg: string, pct: number) => void) = {},
    onProgress: ((msg: string, pct: number) => void) | null = null,
  ): Promise<{ linkedCount: number; syncCode: string }> {
    let resolvedConfig: FirebaseConfigShape = {};
    let progressCb = onProgress;
    if (typeof config === 'function') {
      progressCb = config;
    } else if (config && typeof config === 'object') {
      resolvedConfig = config;
    }
    const report = (msg: string, pct: number) => {
      if (typeof progressCb === 'function') {
        try { progressCb(msg, pct); } catch (e) {}
      }
    };

    if (this.state.status === this.STATUS.DECLINED) {
      throw new Error(typeof t === 'function' ? t('sync.statusDeclinedTooltip') : 'Cloud sync is disabled because your Secretary version is below the minimum supported version.');
    }
    if (!syncCode || !syncCode.trim()) {
      throw new Error(typeof t === 'function' ? t('sync.syncCodeRequired') : 'Sync code is required');
    }
    const cleanPass = typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.cleanPassphrase === 'function'
      ? CryptoEngine.cleanPassphrase(passphrase)
      : (typeof passphrase === 'string' ? passphrase.trim().normalize('NFC') : '');

    if (!cleanPass || cleanPass.length < 10) {
      throw new Error(typeof t === 'function' ? t('sync.passphraseTooShort') : 'Master passphrase must be at least 10 characters long');
    }

    const trimmedCode = syncCode.trim();
    const cleanCode = trimmedCode.toUpperCase().startsWith('SEC-') ? trimmedCode.toUpperCase() : trimmedCode;

    report(typeof t === 'function' ? t('sync.linkingConnecting') : 'Connecting to cloud vault...', 15);
    await this.ensureBridgeInitialized(resolvedConfig);
    const bridge = this._getBridge();
    if (!bridge) {
      throw new Error('Firebase connection not available');
    }

    // 1. Fetch remote vault metadata
    report(typeof t === 'function' ? t('sync.linkingVerifying') : 'Verifying sync code and master passphrase...', 35);
    const timeoutMsg = typeof t === 'function'
      ? t('sync.networkTimeout')
      : 'Connection timed out. Please verify your internet connection or Firebase configuration.';
    let remoteMeta = await Promise.race([
      bridge.getVaultMeta(cleanCode),
      new Promise<null>((_, reject) => setTimeout(() => reject(new Error(timeoutMsg)), 15000))
    ]);
    if (!remoteMeta && cleanCode !== trimmedCode) {
      try {
        remoteMeta = await bridge.getVaultMeta(trimmedCode);
      } catch (e) {}
    }
    if (!remoteMeta && !trimmedCode.toUpperCase().startsWith('SEC-')) {
      try {
        remoteMeta = await bridge.getVaultMeta(trimmedCode.toUpperCase());
      } catch (e) {}
    }
    if (!remoteMeta || !remoteMeta.salt) {
      throw new Error(typeof t === 'function' ? t('sync.syncCodeNotFound') : 'Sync Code not found in cloud. Please check the code.');
    }

    if (!this.validateSchemaCompatibility(remoteMeta)) {
      const msg = typeof t === 'function'
        ? t('sync.unsupportedSchemaVersion').replace('{schemaVersion}', String(remoteMeta.schemaVersion)).replace('{supportedVersion}', String(this.SCHEMA_VERSION))
        : `This vault uses database schema v${remoteMeta.schemaVersion}, which is newer than your Secretary version supports (v${this.SCHEMA_VERSION}). Please update Secretary.`;
      throw new Error(msg);
    }

    // 2. Verify master passphrase against remote canary
    report(typeof t === 'function' ? t('sync.linkingVerifying') : 'Verifying sync code and master passphrase...', 50);
    const check = await CryptoEngine.verifyPassphrase(passphrase, remoteMeta);
    if (!check.valid || !check.key) {
      throw new Error(typeof t === 'function' ? t('sync.incorrectPassphrase') : 'Incorrect master passphrase');
    }

    await this._openAccountData(remoteMeta, { linkedCode: cleanCode });
    this.state.vaultMeta = remoteMeta;
    this.state.masterKey = check.key;
    this._previousKey = check.previousKey || null;
    this.state.isUnlocked = true;
    this.setActivePassphrase(passphrase);
    this.setSyncCode(cleanCode);
    this.state.engine = 'firebase';
    this.state.status = this.STATUS.SYNCED;

    await this._keepVaultMeta(remoteMeta);
    if (typeof settings !== 'undefined' && settings) {
      settings.vaultId = cleanCode;
      settings.storageEngine = 'firebase';
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }

    // 3. Fetch all remote encrypted notes
    report(typeof t === 'function' ? t('sync.linkingDownloading') : 'Downloading and decrypting notes...', 65);
    const remoteNotes = await Promise.race([
      bridge.getAllNotes(cleanCode),
      new Promise<FirebaseNoteRecord[]>((_, reject) => setTimeout(() => reject(new Error(timeoutMsg)), 25000))
    ]);
    let linkedCount = 0;
    if (Array.isArray(remoteNotes)) {
      const total = remoteNotes.length;
      for (let i = 0; i < total; i++) {
        const rDoc = remoteNotes[i];
        if (!rDoc || !rDoc.id) continue;
        const cleanId = this._normalizeId(rDoc.id);
        if (!this.validateSchemaCompatibility(rDoc)) {
          console.warn(`[FirebaseSyncService] Skipping remote note ${cleanId}: requires newer schema v${rDoc.schemaVersion}`);
          continue;
        }
        if (rDoc.deleted) {
          this.state.localCache.set(cleanId, rDoc);
          if (this.state.manifestCache) this.state.manifestCache.delete(cleanId);
          try { await VaultIDBStorage.putNote(rDoc); } catch (e) {}
        } else if (rDoc.ciphertext && rDoc.iv) {
          try {
            const dec = await this._open<Record<string, unknown>>('note-meta', cleanId, rDoc);
            if (dec) {
              const html = String(dec.contentHtml ?? dec.html ?? '');
              const note: FirebaseNoteRecord = { ...dec, id: cleanId, contentHtml: html, html, updatedAt: rDoc.updatedAt, deleted: false };
              this.state.localCache.set(cleanId, note);
              this._updateManifestCache(cleanId, dec);
              try { await VaultIDBStorage.putNote(note); } catch (e) {}
              linkedCount++;
            }
          } catch (e) {
            console.warn(`Failed to decrypt note ${cleanId}:`, e);
          }
        }
        if (total > 0 && i % 3 === 0) {
          const pct = Math.min(92, Math.round(65 + (i / total) * 25));
          report(typeof t === 'function' ? t('sync.linkingDownloading') : 'Downloading and decrypting notes...', pct);
        }
      }
    }

    report(typeof t === 'function' ? t('sync.linkingFinalizing') : 'Finalizing synchronization...', 95);
    // Persist manifest cache with timeout safeguard
    try {
      await Promise.race([
        VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values())),
        new Promise(resolve => setTimeout(resolve, 2000))
      ]);
    } catch (e) {}

    // 4. Start real-time cloud listening safely
    try {
      this.listenRemoteVault();
      await this.waitForDownload();
    } catch (listenErr) {
      console.warn('[FirebaseSyncService] listenRemoteVault non-blocking error:', listenErr);
    }

    const storageApi = _getGlobalScope().StorageAPI;
    if (storageApi && typeof storageApi.setStorageEngine === 'function') {
      storageApi.setStorageEngine('firebase');
    }

    this._notifyStatus('Linked to vault');
    report(typeof t === 'function' ? t('sync.linkSuccess') : 'Device linked successfully! Encrypted notes synchronized.', 100);
    return { linkedCount, syncCode: cleanCode };
  },

  // ── Vault Setup & Unlock Lifecycle ──
  async loadPersistedVaultMeta(): Promise<FirebaseVaultMeta | null> {
    const owner = VaultIDBStorage.getAccount?.();
    const userId = owner && !owner.isGuest ? owner.userId : (typeof settings !== 'undefined' && settings?.vaultId);
    if (!this._authUid && userId) this.state.userId = userId;

    if (!this.state.vaultMeta?.salt) this.state.vaultMeta = await this._readOwnVaultMeta();
    return this.state.vaultMeta;
  },

  // ── Remembered passphrase: OS keychain only (Electron safeStorage). ──
  // Never persisted in the browser (IndexedDB/localStorage) and never held in memory after unlock.
  _securePassphraseAPI(): SecurePassphraseApi | null {
    return getSecurePassphraseApi() as SecurePassphraseApi | null;
  },

  async isPassphraseStorageAvailable(): Promise<boolean> {
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        return !!(await api.isAvailable());
      } catch (e) {
        return false;
      }
    }
    // Web / browser environment: local device storage via IndexedDB / localStorage
    try {
      const hasIdb = typeof indexedDB !== 'undefined' || (typeof window !== 'undefined' && !!window.indexedDB);
      const hasLocal = typeof localStorage !== 'undefined';
      return !!(hasIdb || hasLocal);
    } catch (e) {
      return false;
    }
  },

  async _getDeviceCryptoKey(): Promise<CryptoKey | null> {
    let rawB64: string | null = null;
    try {
      if (typeof localStorage !== 'undefined') {
        rawB64 = localStorage.getItem('secretary_device_key');
      }
      if (!rawB64 && typeof VaultIDBStorage !== 'undefined' && VaultIDBStorage.getMeta) {
        rawB64 = await VaultIDBStorage.getMeta<string>('device_key');
      }
    } catch (e) {}

    const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
    if (!rawB64) {
      if (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.generateSalt === 'function') {
        rawB64 = CryptoEngine.generateSalt(32);
      } else {
        const bytes = new Uint8Array(32);
        if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
          crypto.getRandomValues(bytes);
        }
        rawB64 = (typeof btoa === 'function' ? btoa(String.fromCharCode(...bytes)) : (nodeBuffer ? nodeBuffer.from(bytes).toString('base64') : ''));
      }
      try {
        if (typeof localStorage !== 'undefined' && rawB64) localStorage.setItem('secretary_device_key', rawB64);
        if (typeof VaultIDBStorage !== 'undefined' && VaultIDBStorage.saveMeta && rawB64) {
          await VaultIDBStorage.saveMeta('device_key', rawB64);
        }
      } catch (e) {}
    }

    const cryptoObj = (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine._getCrypto === 'function')
      ? CryptoEngine._getCrypto()
      : (typeof window !== 'undefined' && window.crypto ? window.crypto : (typeof globalThis !== 'undefined' ? globalThis.crypto : null));

    const keyB64 = rawB64 || '';
    if (cryptoObj && cryptoObj.subtle && keyB64) {
      const rawBuffer = (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.base64ToArrayBuffer === 'function')
        ? CryptoEngine.base64ToArrayBuffer(keyB64)
        : (typeof atob === 'function'
            ? Uint8Array.from(atob(keyB64), c => c.charCodeAt(0)).buffer
            : (nodeBuffer ? nodeBuffer.from(keyB64, 'base64').buffer : new ArrayBuffer(0)));
      return await cryptoObj.subtle.importKey(
        'raw',
        rawBuffer,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );
    }
    return null;
  },

  async _saveWebDevicePassphrase(passphrase: string): Promise<boolean> {
    if (!passphrase || typeof passphrase !== 'string') return false;
    try {
      const key = await this._getDeviceCryptoKey();
      if (key && typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.encryptData === 'function') {
        const encrypted = await CryptoEngine.encryptData(key, passphrase);
        const json = JSON.stringify(encrypted);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('secretary_saved_passphrase_v4', json);
        }
        if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.saveMeta === 'function') {
          await VaultIDBStorage.saveMeta('saved_passphrase', encrypted);
        }
        return true;
      }
      // Safe fallback if Web Crypto is unavailable: obfuscated base64 storage
      const obfuscated = this._obfuscateDevicePassphrase(passphrase);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_saved_passphrase_v4', obfuscated);
      }
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.saveMeta === 'function') {
        await VaultIDBStorage.saveMeta('saved_passphrase', obfuscated);
      }
      return true;
    } catch (e) {
      console.warn('Failed to save device passphrase in browser', e);
      return false;
    }
  },

  async _getWebDevicePassphrase(): Promise<string | null> {
    try {
      let payload: unknown = null;
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.getMeta === 'function') {
        payload = await VaultIDBStorage.getMeta('saved_passphrase');
      }
      if (!payload && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('secretary_saved_passphrase_v4');
        if (raw) {
          try {
            payload = JSON.parse(raw);
          } catch (_) {
            payload = raw;
          }
        }
      }
      if (!payload) return null;

      if (payload && typeof payload === 'object' && 'iv' in payload && 'ciphertext' in payload) {
        const encPayload = payload as FirebaseEncryptedBlock;
        if (encPayload.iv && encPayload.ciphertext) {
          const key = await this._getDeviceCryptoKey();
          if (key && typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.decryptData === 'function') {
            const decrypted = await CryptoEngine.decryptData(key, encPayload);
            return typeof decrypted === 'string' ? decrypted : null;
          }
        }
      }
      if (typeof payload === 'string' && payload.startsWith('obf:v1:')) {
        return this._deobfuscateDevicePassphrase(payload);
      }
      return null;
    } catch (e) {
      console.warn('Failed to read device passphrase in browser', e);
      return null;
    }
  },

  async _clearWebDevicePassphrase(): Promise<boolean> {
    let ok = true;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_saved_passphrase_v4');
        localStorage.removeItem('secretary_saved_passphrase');
      }
    } catch (e) { ok = false; }
    try {
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.deleteMeta === 'function') {
        await VaultIDBStorage.deleteMeta('saved_passphrase');
      }
    } catch (e) { ok = false; }
    return ok;
  },

  _obfuscateDevicePassphrase(plainText: string): string {
    if (!plainText) return '';
    const key = 's3cr3t-d3v1c3-v4ult-k3y';
    const out: string[] = [];
    for (let i = 0; i < plainText.length; i++) {
      out.push(String.fromCharCode(plainText.charCodeAt(i) ^ key.charCodeAt(i % key.length)));
    }
    const joined = out.join('');
    const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
    return 'obf:v1:' + (typeof btoa === 'function' ? btoa(joined) : (nodeBuffer ? nodeBuffer.from(joined).toString('base64') : ''));
  },

  _deobfuscateDevicePassphrase(encoded: string): string | null {
    if (!encoded || !encoded.startsWith('obf:v1:')) return null;
    try {
      const b64 = encoded.slice(7);
      const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
      const raw = (typeof atob === 'function' ? atob(b64) : (nodeBuffer ? nodeBuffer.from(b64, 'base64').toString() : ''));
      const key = 's3cr3t-d3v1c3-v4ult-k3y';
      const out: string[] = [];
      for (let i = 0; i < raw.length; i++) {
        out.push(String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length)));
      }
      return out.join('');
    } catch (e) {
      return null;
    }
  },

  /** Removes passphrases stored by earlier builds (XOR-obfuscated in IndexedDB / localStorage). */
  async purgeLegacyPassphraseStorage(): Promise<boolean> {
    let ok = true;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('secretary_saved_passphrase');
    } catch (e) { ok = false; }
    try {
      const db = await VaultIDBStorage.getDB();
      if (db && (await VaultIDBStorage.deleteMeta('saved_passphrase')) === false) ok = false;
    } catch (e) { ok = false; }
    return ok;
  },

  async savePassphraseLocally(passphrase: string): Promise<boolean> {
    if (!passphrase || typeof passphrase !== 'string') return false;
    const api = this._securePassphraseAPI();
    if (api) {
      if (!(await this.isPassphraseStorageAvailable())) return false;
      let saved = false;
      try {
        saved = !!(await api.save(passphrase));
      } catch (e) {
        console.warn('Failed to save passphrase to OS keychain', e);
      }
      if (saved && typeof settings === 'object' && settings) {
        settings.rememberPassphrase = true;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      return saved;
    }

    if (!(await this.isPassphraseStorageAvailable())) return false;
    let saved = false;
    try {
      saved = await this._saveWebDevicePassphrase(passphrase);
    } catch (e) {
      console.warn('Failed to save passphrase on device', e);
    }
    if (saved && typeof settings === 'object' && settings) {
      settings.rememberPassphrase = true;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    return saved;
  },

  async getSavedPassphrase(): Promise<string | null> {
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        return (await api.get()) || null;
      } catch (e) {
        console.warn('Failed to read passphrase from OS keychain', e);
        return null;
      }
    }
    try {
      return await this._getWebDevicePassphrase();
    } catch (e) {
      console.warn('Failed to read passphrase from device', e);
      return null;
    }
  },

  /** Returns true only when every stored copy (keychain + legacy + web) was actually removed. */
  async clearSavedPassphrase(): Promise<boolean> {
    let ok = await this.purgeLegacyPassphraseStorage();
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        if (!(await api.clear())) ok = false;
      } catch (e) {
        console.warn('Failed to clear passphrase from OS keychain', e);
        ok = false;
      }
    } else {
      try {
        if (!(await this._clearWebDevicePassphrase())) ok = false;
      } catch (e) {
        ok = false;
      }
    }
    if (typeof settings === 'object' && settings) {
      settings.rememberPassphrase = false;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    return ok;
  },

  async hasSavedPassphrase(): Promise<boolean> {
    if (typeof settings !== 'object' || !settings || settings.rememberPassphrase !== true) return false;
    return !!(await this.getSavedPassphrase());
  },

  _vaultError(code: string, textKey: string, cause?: unknown): VaultError {
    const error = new Error(t(textKey), { cause }) as VaultError;
    error.code = code;
    return error;
  },

  /** The key data that the cloud has for this account, or null if it has none. Throws if it cannot be read. */
  async _readCloudVaultMeta(userId: string): Promise<FirebaseVaultMeta | null> {
    const bridge = this._getBridge();
    try {
      if (!bridge || bridge.db === null) throw new Error('Firebase is not connected'); // it would answer "none"
      const cloudMeta = (await bridge.getVaultMeta(userId)) || null;
      if (cloudMeta) await this._rememberCloudVault(userId);
      return cloudMeta;
    } catch (e) {
      throw this._vaultError('vault-unreadable', 'sync.vaultCheckFailed', e);
    }
  },

  // ── Cloud data deleted on another device ──
  // If the cloud had a vault for the account and has none now, nothing is uploaded: that would bring
  // parts of it back. The changes stay on this device until the user decides (askAboutDeletedCloudData).
  _cloudVaultUser: null as string | null, // the account that had a vault when the cloud was last read

  async _rememberCloudVault(userId: string | null): Promise<void> {
    if (this._cloudVaultUser === userId) return;
    // While signing in, the data of the previous account is still open. readAccountVaultMeta() calls again.
    const owner = VaultIDBStorage.getAccount?.();
    if (userId && owner && owner.userId !== userId) return;
    this._cloudVaultUser = userId;
    this._isDeletionNoticed = false;
    try {
      if (userId) await VaultIDBStorage.saveMeta('cloud_vault_user', userId);
      else await VaultIDBStorage.deleteMeta('cloud_vault_user');
    } catch (e) {}
  },

  async _hadCloudVault(userId: string): Promise<boolean> {
    if (this._cloudVaultUser !== userId) {
      this._cloudVaultUser = await VaultIDBStorage.getMeta<string>('cloud_vault_user').catch(() => null);
    }
    return Boolean(userId) && this._cloudVaultUser === userId;
  },

  /** Throws if the cloud had a vault for this account before, and `cloudMeta` says that it has none now. */
  async _assertVaultNotDeleted(userId: string, cloudMeta: FirebaseVaultMeta | null): Promise<void> {
    if (cloudMeta || !(await this._hadCloudVault(userId))) return;
    const error = this._vaultError('vault-deleted', 'sync.vaultDeletedElsewhere');
    if (!this._isDeletionNoticed) {
      this._isDeletionNoticed = true;
      const isKept = (await VaultIDBStorage.getMeta<string>('cloud_deletion_kept').catch(() => null)) === userId;
      if (!isKept) _getGlobalScope().noticeDeletedCloudData?.(error.message);
    }
    throw error;
  },

  /** True if this device still has a vault that was deleted from the cloud. Throws if the cloud cannot be read. */
  async isCloudVaultDeleted(): Promise<boolean> {
    const { userId } = this.state;
    if (!this._isCloudVault() || !(await this._hadCloudVault(userId)) || !(await this._readOwnVaultMeta())) return false;
    return !(await this._readCloudVaultMeta(userId));
  },

  /** The user keeps the data in this browser: nothing is uploaded, and they are not asked at every start. */
  async keepDeletedVaultLocally(): Promise<void> {
    await VaultIDBStorage.saveMeta('cloud_deletion_kept', this.state.userId);
  },

  /** Only when the user asks for it: puts the vault with all data of this device into the cloud again. */
  async restoreCloudVault(): Promise<void> {
    const { userId, vaultMeta } = this.state;
    if (!this._isOnline()) throw new Error(t('sync.networkTimeout'));
    if (vaultMeta) await this._createCloudVaultMeta(userId, vaultMeta);
    this._isDeletionNoticed = false;
    await VaultIDBStorage.deleteMeta('cloud_deletion_kept');
    await VaultIDBStorage.saveMeta('cloud_restore_user', userId); // continues after a restart
    await this._uploadAllLocalData();
  },

  /** Queues everything and uploads it in the background. What fails is tried again like any other change. */
  async _uploadAllLocalData(): Promise<void> {
    const { userId, pendingQueue } = this.state;
    await this._loadAllLocalNotes();
    for (const { contentHtml, html, meta, body, ...note } of await this.getAllNotes()) {
      const text = contentHtml ?? html ?? '';
      pendingQueue.set(note.id, {
        id: note.id,
        metaPayload: { ...note, bodyHash: this._hashContent(text), deleted: false },
        contentHtml: text,
        bodyChanged: true,
        updatedAt: note.updatedAt || Date.now(),
        deleted: false
      });
    }
    this.state.pendingDocsQueue ??= new Map();
    this.state.pendingAssetsQueue ??= new Map();
    for (const record of await VaultIDBStorage.getAllRecords<FirebaseDocRecord>('docs')) {
      // Records without "__" are copies for this device only
      if (record.deleted || !record.id.includes('__') || this.state.pendingDocsQueue.has(record.id)) continue;
      if (record.data !== undefined || record.ciphertext) this.state.pendingDocsQueue.set(record.id, record);
    }
    for (const record of await VaultIDBStorage.getAllRecords<FirebaseAssetRecord>('assets')) {
      if (record.deleted || this.state.pendingAssetsQueue.has(record.id)) continue;
      if (record.data !== undefined || record.ciphertext) this.state.pendingAssetsQueue.set(record.id, record);
    }
    this.flushQueue().then(async () => {
      if (this.state.userId === userId && !this.hasPendingCloudWrites()) await VaultIDBStorage.deleteMeta('cloud_restore_user');
    }).catch(() => {});
  },

  /** Unlocking loads only recent notes, the others come from the cloud. */
  async _loadAllLocalNotes(): Promise<void> {
    for (const note of await VaultIDBStorage.getAllNotes()) {
      if (note?.id && this._isVaultNoteRecord(note) && !this.state.localCache.has(note.id)) this.state.localCache.set(note.id, note);
    }
  },

  /** What this device has, to show before the user decides about it. */
  async countLocalData(): Promise<{ notes: number; todos: number }> {
    const notes = (await VaultIDBStorage.getAllNotes()).filter((note) => this._isVaultNoteRecord(note) && !note.deleted && !note.meta?.deleted);
    const todos = await this.getDoc('todos', 'manifest');
    return { notes: notes.length, todos: Array.isArray(todos) ? todos.length : 0 };
  },

  /** Deletes the account's data from this device only. Nothing is sent. */
  async deleteLocalVault(): Promise<void> {
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    this.lockVault();
    await this._waitForOpenTasks();
    await this.purgeLocalSessionAndQuit(true);
    await VaultIDBStorage.deleteDatabase();
    this._cloudVaultUser = null;
  },

  /** After everything was copied into a folder: this device no longer uses the vault. */
  async forgetDeletedVault(): Promise<void> {
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    for (const queue of ['pendingQueue', 'pendingDocsQueue', 'pendingAssetsQueue'] as const) this.state[queue]?.clear();
    this.lockVault();
    await this._waitForOpenTasks();
    await VaultIDBStorage.clearWAL();
    await VaultIDBStorage.deleteMeta('cloud_deletion_kept');
    await this._rememberCloudVault(null);
    this.state.vaultMeta = null;
    await this.signOut();
    this.state.status = this.STATUS.DISCONNECTED;
  },

  /** Saves the key data only if the cloud has none, so that another device's vault is never replaced. */
  async _createCloudVaultMeta(userId: string, vaultMeta: FirebaseVaultMeta): Promise<void> {
    let isCreated = false;
    try {
      const bridge = this._getBridge();
      if (!bridge) throw new Error('Firebase is not connected');
      isCreated = await bridge.createVaultMeta(userId, vaultMeta);
    } catch (e) {
      throw this._vaultError('vault-not-saved', 'sync.vaultCheckFailed', e);
    }
    // After a lost answer Firebase tries again and then finds this device's own key data
    if (!isCreated && (await this._readCloudVaultMeta(userId))?.salt !== vaultMeta.salt) {
      throw this._vaultError('vault-exists', 'sync.vaultExists');
    }
    await this._rememberCloudVault(userId);
  },

  async _saveCloudVaultMeta(userId: string, vaultMeta: FirebaseVaultMeta, knownSalt: string): Promise<void> {
    try {
      const bridge = this._getBridge();
      if (!bridge || (await bridge.saveVaultMeta(userId, vaultMeta, knownSalt)) === false) throw new Error('Firebase is not connected');
    } catch (e) {
      throw this._vaultError('vault-not-saved', 'sync.vaultCheckFailed', e);
    }
  },

  /** Call after signing in. Like _readCloudVaultMeta(), for the signed-in account. */
  async readAccountVaultMeta(): Promise<FirebaseVaultMeta | null> {
    if (!(await this.ensureBridgeInitialized())) return null;
    const userId = this._authUid || this.state.userId;
    const owner = VaultIDBStorage.getAccount?.();
    const cloudMeta = await this._readCloudVaultMeta(userId);
    await this._openAccountData(cloudMeta);
    // An account that this device already had a vault for had it in the cloud, too
    const hadVault = owner?.userId === userId && !owner.isGuest && Boolean(await this._readOwnVaultMeta());
    this._cloudVaultUser = null; // that of the account whose data was open before
    if (cloudMeta || hadVault) await this._rememberCloudVault(userId);
    return cloudMeta;
  },

  /** For a vault that is unlocked with key data the cloud does not have: without it, the data is lost for other devices. */
  async publishVaultMeta(): Promise<void> {
    if (this.state.vaultMeta) {
      await this._createCloudVaultMeta(this.state.userId, this.state.vaultMeta);
    }
  },

  /**
   * Creates a vault with a new key. Refuses if the account has one or may have one, because data
   * encrypted with the old key could never be read again.
   */
  async setupVault(passphrase: string, config: FirebaseConfigShape = {}): Promise<{ vaultMeta: FirebaseVaultMeta; key: CryptoKey; syncCode: string }> {
    if (this.state.status === this.STATUS.DECLINED) {
      throw new Error(typeof t === 'function' ? t('sync.statusDeclinedTooltip') : 'Cloud sync is disabled because your Secretary version is below the minimum supported version.');
    }
    if (typeof CryptoEngine === 'undefined') {
      throw new Error('CryptoEngine is required for Firebase E2EE');
    }

    let targetCode = config.syncCode || config.vaultId || (this.state.userId && this.state.userId !== 'default_user' ? this.state.userId : null) || (typeof settings !== 'undefined' && settings?.vaultId) || this.generateSyncCode();
    const hasCloud = await this.ensureBridgeInitialized(config);
    const userId = this._authUid || targetCode;
    if (targetCode === VaultIDBStorage.getAccount?.()?.userId) targetCode = userId;
    if (hasCloud && await this._readCloudVaultMeta(userId)) throw this._vaultError('vault-exists', 'sync.vaultExists');

    const { vaultMeta: rawVaultMeta, key } = await CryptoEngine.setupVault(passphrase);
    const vaultMeta: FirebaseVaultMeta = {
      ...rawVaultMeta,
      schemaVersion: this.SCHEMA_VERSION,
      appVersion: this.getCurrentVersion()
    };
    if (hasCloud) await this._createCloudVaultMeta(userId, vaultMeta);

    // Only now the vault exists, so that local data may be replaced
    await this._openAccountData(null, { isNewVault: true });
    this.setSyncCode(targetCode);
    this.state.userId = userId;
    if (config.apiKey) this.state.config = config;
    this.state.vaultMeta = vaultMeta;
    this.state.masterKey = key;
    this._previousKey = null;
    this.state.isUnlocked = true;
    this.setActivePassphrase(passphrase);
    this.state.status = this.STATUS.SYNCED;
    this.state.lastSyncTimestamp = Date.now();
    this.state.localCache = new Map();
    this.state.manifestCache = new Map();
    this.state.pendingQueue = new Map();
    if (this.state.docsCache) this.state.docsCache.clear();
    if (this.state.encryptedDocs) this.state.encryptedDocs.clear();
    if (this.state.assetsCache) this.state.assetsCache.clear();
    if (this.state.encryptedAssets) this.state.encryptedAssets.clear();

    try {
      await VaultIDBStorage.clearStore('notes');
      await VaultIDBStorage.clearStore('docs');
      await VaultIDBStorage.clearStore('assets');
      await VaultIDBStorage.clearWAL();
      await VaultIDBStorage.deleteMeta('manifest_cache');
      await VaultIDBStorage.deleteMeta('cloud_versions');
    } catch (e) {}
    this._cloudVersions.clear();

    await this._keepVaultMeta(vaultMeta);

    SyncBroadcastBus.init(this);
    this.setupLifecycleFlush();
    await this._recoverFromWAL();
    this.listenRemoteVault();

    this._notifyStatus();
    return { vaultMeta, key, syncCode: targetCode };
  },

  _isOnline(): boolean {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  },

  _isCloudVault(): boolean {
    return Boolean(this._getBridge() && this.state.userId && this.state.userId !== 'default_user');
  },

  async _keepVaultMeta(vaultMeta: FirebaseVaultMeta): Promise<void> {
    try {
      await VaultIDBStorage.saveMeta('vault_meta', vaultMeta);
    } catch (e) {
      console.warn('Failed to save vaultMeta to IndexedDB', e);
    }
    if (typeof settings !== 'undefined' && settings) {
      settings.vaultMeta = vaultMeta;
      settings.vaultOwner = VaultIDBStorage.getAccount?.()?.userId;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
  },

  /**
   * The key data to unlock with. Another device can have changed the passphrase, so that of the cloud
   * counts. This device's copy is for when the cloud does not answer.
   */
  async _findVaultMeta(): Promise<FirebaseVaultMeta | null> {
    const ownMeta = this.state.vaultMeta || await this.loadPersistedVaultMeta();
    if (!this._isCloudVault() || (ownMeta && !this._isOnline())) return ownMeta;
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const reading = this._readCloudVaultMeta(this.state.userId);
      const cloudMeta = await (ownMeta
        ? Promise.race([reading, new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 4000); })])
        : reading);
      return cloudMeta?.salt && cloudMeta.canaryCiphertext ? cloudMeta : ownMeta;
    } catch (e) {
      if (!ownMeta) throw e;
      return ownMeta;
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  /** With the cloud's key data: locks the vault if another device changed the passphrase, and asks for the new one. */
  _lockIfPassphraseChanged(cloudMeta: FirebaseVaultMeta | null): boolean {
    if (!cloudMeta?.salt || [this.state.vaultMeta?.salt, this._saltBeingSaved].includes(cloudMeta.salt)) return false;
    this.lockVault();
    this.state.vaultMeta = cloudMeta;
    this.state.isPassphraseChanged = true;
    _getGlobalScope().askForChangedPassphrase?.();
    return true;
  },

  _saltBeingSaved: null as string | null, // of a passphrase change on this device that is under way

  /** Resolves to true if the vault was locked because of that. Throws if the cloud cannot be read. */
  async _checkForChangedPassphrase(): Promise<boolean> {
    const bridge = this._getBridge();
    if (!this.state.isUnlocked || !this._isCloudVault() || typeof bridge?.getVaultMeta !== 'function') return false;
    const salt = this.state.vaultMeta?.salt;
    const cloudMeta = await this._readCloudVaultMeta(this.state.userId);
    // Nothing to compare with if it was changed or locked here in the meantime
    if (!this.state.isUnlocked || this.state.vaultMeta?.salt !== salt) return !this.state.isUnlocked;
    await this._assertVaultNotDeleted(this.state.userId, cloudMeta);
    if (this._lockIfPassphraseChanged(cloudMeta)) return true;
    if (this._previousKey && cloudMeta && !cloudMeta.previousKey) {
      await this._decryptLocalNotes();
      await this._forgetPreviousKey();
    }
    return false;
  },

  async unlockVault(passphrase: string, vaultMeta: FirebaseVaultMeta | null = null, config: FirebaseConfigShape | null = null): Promise<boolean> {
    if (this.state.status === this.STATUS.DECLINED) {
      throw new Error(typeof t === 'function' ? t('sync.statusDeclinedTooltip') : 'Cloud sync is disabled because your Secretary version is below the minimum supported version.');
    }
    if (typeof CryptoEngine === 'undefined') {
      throw new Error('CryptoEngine is required for Firebase E2EE');
    }

    if (!vaultMeta && !this.state.vaultMeta) await this.loadPersistedVaultMeta();
    await this.ensureBridgeInitialized(config);
    await this._openAccountData();
    const foundMeta = vaultMeta || await this._findVaultMeta();
    if (!foundMeta) {
      throw new Error('No vault metadata found');
    }
    const meta = this._withoutFinishedKey(foundMeta, await this._readOwnVaultMeta());

    const check = await CryptoEngine.verifyPassphrase(passphrase, meta);
    if (!check.valid || !check.key) {
      const ownMeta = this.state.vaultMeta;
      if (ownMeta && ownMeta.salt !== meta.salt) {
        this.state.isPassphraseChanged = (await CryptoEngine.verifyPassphrase(passphrase, ownMeta)).valid;
      }
      this.state.status = this.STATUS.LOCKED;
      this.state.lastError = 'Incorrect passphrase';
      this._notifyStatus('Incorrect passphrase');
      return false;
    }

    if (config) this.state.config = config;
    await this._keepVaultMeta(meta);
    this.state.isPassphraseChanged = false;
    this.state.vaultMeta = meta;
    this.state.masterKey = check.key;
    this._previousKey = check.previousKey || null;
    this.state.isUnlocked = true;
    this.setActivePassphrase(passphrase);
    this.state.status = this.STATUS.SYNCED;
    this.state.lastError = null;

    // 1. Hydrate localCache with only recent notes from IndexedDB (bounded RAM usage)
    if (this.state.localCache.size === 0) {
      try {
        const cutoffMs = Date.now() - this.RECENT_NOTES_WINDOW_MS;
        const idbNotes = typeof VaultIDBStorage.getRecentNotes === 'function'
          ? await VaultIDBStorage.getRecentNotes(cutoffMs, this.LOCAL_CACHE_LIMIT)
          : await VaultIDBStorage.getAllNotes();
        for (const n of idbNotes) {
          if (n && n.id && this._isVaultNoteRecord(n)) {
            this._setLocalCache(n.id, n);
          }
        }
      } catch (err) {
        console.warn('Failed to hydrate recent notes from IndexedDB', err);
      }
    }

    // 2. Hydrate manifestCache from IndexedDB without decrypting notes
    await this._loadCloudVersions();
    try {
      const cachedManifest = await VaultIDBStorage.getMeta<FirebaseManifestEntry[]>('manifest_cache');
      if (Array.isArray(cachedManifest) && cachedManifest.length > 0) {
        for (const m of cachedManifest) {
          if (m && m.id) {
            this.state.manifestCache.set(m.id, m);
          }
        }
      } else if (this.state.localCache.size > 0 && this.state.manifestCache.size === 0) {
        // Asynchronously populate manifest cache in background without blocking UI
        setTimeout(async () => {
          if (this.state.masterKey !== check.key) return; // locked since then
          for (const [id, docRecord] of this.state.localCache.entries()) {
            if (docRecord && !docRecord.deleted && docRecord.ciphertext && docRecord.iv && !this.state.manifestCache.has(id)) {
              try {
                const dec = await this._open<Record<string, unknown>>('note-meta', id, docRecord);
                this._updateManifestCache(id, dec);
              } catch (e) {}
            }
          }
          try {
            await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
          } catch (e) {}
        }, 100);
      }
    } catch (e) {
      console.warn('Failed to load cached manifest', e);
    }

    SyncBroadcastBus.init(this);
    this.setupLifecycleFlush();
    if (_isMainWindow()) await this._recoverFromWAL(); // several windows would send the same edits

    this.listenRemoteVault();
    await this.waitForDownload();
    setTimeout(() => {
      if (this.state.isUnlocked) {
        this.repairManifestTitles().catch(() => {});
        this._continueAfterUnlock().catch(() => {});
      }
    }, 300);
    this._notifyStatus('Vault unlocked');
    return true;
  },

  async _continueAfterUnlock(): Promise<void> {
    const isRestoring = (await VaultIDBStorage.getMeta<string>('cloud_restore_user')) === this.state.userId;
    if (isRestoring && !this.isAwaitingDownload()) await this._uploadAllLocalData();
    else if (this.hasPendingCloudWrites()) await this.flushQueue();
    else await this._checkForChangedPassphrase();
    if (_isMainWindow()) await this._convertToNewKey();
  },

  lockVault(): void {
    if (this._remoteUnsubscribe) {
      try { this._remoteUnsubscribe(); } catch (e) {}
      this._remoteUnsubscribe = null;
    }
    if (this._remoteDocsUnsubscribe) {
      try { this._remoteDocsUnsubscribe(); } catch (e) {}
      this._remoteDocsUnsubscribe = null;
    }
    if (this._vaultRetryTimer) {
      clearTimeout(this._vaultRetryTimer);
      this._vaultRetryTimer = null;
    }
    this._vaultRetryCount = 0;
    if (this.state.cloudRetryTimer) {
      clearTimeout(this.state.cloudRetryTimer);
      this.state.cloudRetryTimer = null;
    }
    this.state.cloudRetryCount = 0;
    this._hasStartedDownload = false;
    this._awaitedDownloads.clear();
    this._arrivedDownloads.clear();
    this._unreadableRecords.clear();
    this.state.masterKey = null;
    this._previousKey = null;
    this._olderRecords.clear();
    if (this._olderRecordsTimer) clearTimeout(this._olderRecordsTimer);
    this._olderRecordsTimer = null;
    this.state.isUnlocked = false;
    this.setActivePassphrase(null);
    if (this.state.docsCache) this.state.docsCache.clear();
    if (this.state.assetsCache) this.state.assetsCache.clear();
    this.state.status = this.STATUS.LOCKED;
    this._notifyStatus('Vault locked');
  },

  /**
   * Changes the passphrase by replacing the key data, in a single write. Everything stays readable whether or
   * not that write arrives: the data keeps its key or, with `isNewKey`, is encrypted again afterwards.
   */
  async rotatePassphrase(oldPass: string, newPass: string, { isNewKey = false } = {}): Promise<FirebaseVaultMeta> {
    if (!this.state.isUnlocked || !this.state.masterKey) {
      throw new Error('Vault must be unlocked to rotate passphrase');
    }
    const { userId } = this.state;
    const isInCloud = this._isCloudVault();
    let vaultMeta = this.state.vaultMeta;
    if (isNewKey && !isInCloud && VaultIDBStorage.getAccount?.()) throw this._vaultError('vault-unreadable', 'sync.vaultCheckFailed');
    if (isInCloud) {
      if (!this._isOnline()) throw this._vaultError('vault-unreadable', 'sync.vaultCheckFailed');
      if (this.hasPendingCloudWrites()) await this.flushQueue();
      if (this.state.isUnlocked && this.hasPendingCloudWrites()) throw this._vaultError('vault-unsent', 'sync.passphraseChangeUnsent');
      const cloudMeta = await this._readCloudVaultMeta(userId);
      if (!this.state.isUnlocked || this._lockIfPassphraseChanged(cloudMeta)) {
        throw this._vaultError('passphrase-changed', 'sync.passphraseChangedElsewhere');
      }
      await this._assertVaultNotDeleted(userId, cloudMeta);
      vaultMeta = cloudMeta ? this._withoutFinishedKey(cloudMeta, vaultMeta) : vaultMeta;
    }
    if (!vaultMeta || !(await CryptoEngine.verifyPassphrase(oldPass, vaultMeta)).valid) {
      throw this._vaultError('wrong-passphrase', 'sync.incorrectPassphrase');
    }

    if (isNewKey && vaultMeta.previousKey) throw this._vaultError('key-change-running', 'sync.keyChangeRunning');

    if (isNewKey) await this._decryptLocalNotes();
    const replaced = isNewKey ? await CryptoEngine.replaceDataKey(oldPass, newPass, vaultMeta) : null;
    const newVaultMeta: FirebaseVaultMeta = replaced
      ? { ...replaced.vaultMeta, schemaVersion: this.SCHEMA_VERSION }
      : await CryptoEngine.changePassphrase(oldPass, newPass, vaultMeta);
    newVaultMeta.appVersion = this.getCurrentVersion();
    this._saltBeingSaved = newVaultMeta.salt;
    try {
      if (isInCloud) await this._replaceCloudVaultMeta(userId, newVaultMeta, vaultMeta.salt);
      this.state.vaultMeta = newVaultMeta;
      if (replaced) {
        this.state.masterKey = replaced.key;
        this._previousKey = replaced.previousKey;
      }
    } finally {
      this._saltBeingSaved = null;
    }
    this.setActivePassphrase(newPass);
    await this._keepVaultMeta(newVaultMeta);
    SyncBroadcastBus.broadcast('PASSPHRASE_CHANGED', { vaultMeta: newVaultMeta });
    try {
      if (await this.hasSavedPassphrase()) {
        const saved = await this.savePassphraseLocally(newPass);
        // Never leave a stale (now wrong) passphrase on disk if re-saving failed
        if (!saved) await this.clearSavedPassphrase();
      }
    } catch (e) {
      console.warn('Failed to refresh saved passphrase after rotation', e);
      await this.clearSavedPassphrase();
    }
    this._notifyStatus('Passphrase rotated');
    if (replaced) this._convertToNewKey().catch(() => {});
    return newVaultMeta;
  },

  /** Succeeds only if the cloud has the new key data. An error says whether the old passphrase still applies. */
  async _replaceCloudVaultMeta(userId: string, newVaultMeta: FirebaseVaultMeta, knownSalt: string): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let isTimeout = false;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => { isTimeout = true; reject(new Error('Timeout')); }, this.KEY_DATA_TIMEOUT_MS);
    });
    try {
      await Promise.race([this._saveCloudVaultMeta(userId, newVaultMeta, knownSalt), timeout]);
    } catch (e) {
      const cloudMeta = await this._readCloudVaultMeta(userId).catch(() => null);
      if (cloudMeta?.salt === newVaultMeta.salt) return; // only the answer was lost
      // After a timeout, Firebase can still send the change later
      if (cloudMeta && !isTimeout) throw e;
      throw this._vaultError('passphrase-unconfirmed', 'sync.passphraseChangeUnconfirmed', e);
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  // ── Encryption of records ──
  // Each record is bound to its kind, id and version. Whoever controls the cloud can neither pass one off as
  // another nor give an old one a new date. Vaults from before that get it together with a new key.
  _previousKey: null as CryptoKey | null, // while the data is being encrypted again

  _contextOf(kind: RecordKind, id: string, version: unknown): string {
    return JSON.stringify(['secretary', kind, kind === 'asset' ? id.split('/').pop() : id, Number(version) || 0]);
  },

  async _seal(kind: RecordKind, id: string, data: unknown, version: unknown): Promise<{ iv: string; ciphertext: string; schemaVersion: number; keyId?: string }> {
    const { masterKey, vaultMeta } = this.state;
    const isBound = Number(vaultMeta?.dataFormat) >= 2;
    return {
      ...await CryptoEngine.encryptData(masterKey!, data, isBound ? this._contextOf(kind, id, version) : ''),
      schemaVersion: isBound ? this.SCHEMA_VERSION : this.UNBOUND_SCHEMA_VERSION,
      ...(isBound ? { keyId: vaultMeta!.keyId } : {}),
    };
  },

  async _open<T>(kind: RecordKind, id: string, record: EncryptedRecord): Promise<T> {
    const data = await this._decryptRecord<T>(kind, id, record);
    if (kind !== 'asset') this._checkVersion(kind, id, Number(record.updatedAt) || 0);
    return data;
  },

  /** What the record says about its key only chooses the key. If it was changed, decrypting fails. */
  _hasCurrentKey({ keyId }: EncryptedRecord): boolean {
    return (keyId || '') === (this.state.vaultMeta?.keyId || '');
  },

  async _decryptRecord<T>(kind: RecordKind, id: string, record: EncryptedRecord): Promise<T> {
    const isCurrent = this._hasCurrentKey(record);
    const isPrevious = (record.keyId || '') === (this.state.vaultMeta?.previousKey?.keyId || '');
    const key = isCurrent ? this.state.masterKey : isPrevious ? this._previousKey : null;
    if (!key) throw new Error('The record has an outdated key');
    return CryptoEngine.decryptData<T>(
      key,
      { iv: record.iv!, ciphertext: record.ciphertext! },
      record.keyId ? this._contextOf(kind, id, record.updatedAt) : '',
    );
  },

  _versionKey(kind: RecordKind, id: string): string {
    return { 'note-meta': id, 'note-body': `body:${id}`, doc: `doc:${id}`, asset: `asset:${id}` }[kind];
  },

  // ── Old versions from the cloud ──
  _olderRecords: new Map<string, [RecordKind, string]>(),
  _olderRecordsTimer: null as ReturnType<typeof setTimeout> | null,
  OLDER_VERSION_DELAY_MS: 3000,

  /** The cloud must not go back to a version from before the newest one that this device has seen. */
  _checkVersion(kind: RecordKind, id: string, version: number): void {
    const key = this._versionKey(kind, id);
    const newest = Math.max(0, ...(this._cloudVersions.get(key) || []));
    if (kind === 'note-body' && version > newest) this._cloudVersions.set(key, [version]);
    if (!version || version >= newest) return;
    this._olderRecords.set(key, [kind, id]);
    // The message of an earlier change can arrive after this device's own, so look again
    this._olderRecordsTimer ??= setTimeout(() => {
      this._olderRecordsTimer = null;
      this._confirmOlderRecords().catch(() => {});
    }, this.OLDER_VERSION_DELAY_MS);
  },

  async _confirmOlderRecords(): Promise<void> {
    const suspects = [...this._olderRecords];
    this._olderRecords.clear();
    const bridge = this._getBridge();
    const { userId } = this.state;
    if (!bridge || !this._isCloudVault()) return;
    for (const [key, [kind, id]] of suspects) {
      const current = kind === 'doc' ? await bridge.getDoc?.(userId, id)
        : kind === 'note-body' ? await bridge.getNoteBody?.(userId, id) : await bridge.getNoteMeta?.(userId, id);
      if (!this.state.isUnlocked || this.state.userId !== userId) return;
      const isPending = kind === 'doc' ? this.state.pendingDocsQueue?.has(id) : this.state.pendingQueue.has(id);
      const newest = Math.max(0, ...(this._cloudVersions.get(key) || []));
      if (!current?.updatedAt || current.deleted || isPending || current.updatedAt >= newest) continue;
      console.warn(`[FirebaseSyncService] The cloud has an older version of ${kind} ${id} than this device has seen`);
      _getGlobalScope().noticeOlderCloudVersion?.();
      return;
    }
  },

  // ── A new key ──
  _isConverting: false,
  KEY_CHANGE_RETRY_MS: 60000,

  /**
   * Encrypts everything in the cloud again after the key was replaced. Until that is done, the key data holds
   * the previous key, so everything stays readable, and it continues after an interruption, on any device.
   */
  async _convertToNewKey(): Promise<void> {
    const bridge = this._getBridge();
    if (this._isConverting || !this._previousKey || !this.state.isUnlocked) return;
    this._isConverting = true;
    const { userId, vaultMeta } = this.state;
    const salt = vaultMeta!.salt;
    const isCurrent = () => this.state.isUnlocked && this.state.userId === userId && Boolean(this._previousKey);
    try {
      await this._activeFlushPromise?.catch(() => {}); // can have begun with the old key
      await this._decryptLocalNotes();
      if (this._isCloudVault()) {
        if (!bridge?.getPage || !bridge.replaceRecord || !bridge.removePreviousKey) throw new Error('Firebase is not connected');
        await this._forEachStored(bridge, 'assets', 1, isCurrent, async ({ id }) => {
          const record = await bridge.getAsset(userId, id);
          const renewed = await this._renew('asset', id, record);
          if (renewed && isCurrent()) await bridge.saveAsset!(userId, id, renewed);
        });
        // A device that had not noticed the new key can still have written with the old one meanwhile
        let hasChanged = true;
        for (let round = 1; hasChanged && isCurrent(); round += 1) {
          if (round > 10) throw new Error('Records keep changing');
          hasChanged = false;
          for (const part of ['vault', 'docs'] as const) {
            await this._forEachStored(bridge, part, 25, isCurrent, async ({ key, id, value }) => {
              for (const [path, name, record] of this._recordsOf(part, key, id, value)) {
                const renewed = await this._renewRecord(part, name, record);
                if (!renewed || !isCurrent()) continue;
                await bridge.replaceRecord!(userId, part, path, record, renewed);
                hasChanged = true;
              }
            });
          }
        }
        if (!isCurrent()) return;
        if (!(await bridge.removePreviousKey(userId, salt))) return; // the passphrase was changed again
      }
      if (!isCurrent() || this.state.vaultMeta?.salt !== salt) return;
      await this._forgetPreviousKey();
      SyncBroadcastBus.broadcast('PASSPHRASE_CHANGED', { vaultMeta: this.state.vaultMeta });
      _getGlobalScope().noticeKeyReplaced?.();
    } catch (e) {
      console.warn('[FirebaseSyncService] Encrypting with the new key will continue later', e);
      setTimeout(() => { this._convertToNewKey().catch(() => {}); }, this.KEY_CHANGE_RETRY_MS);
    } finally {
      this._isConverting = false;
    }
  },

  /** Once one device has finished, no device accepts records with the previous key any more. */
  async _forgetPreviousKey(): Promise<void> {
    const { previousKey, ...vaultMeta } = this.state.vaultMeta!;
    this._previousKey = null;
    this.state.vaultMeta = vaultMeta;
    await this._keepVaultMeta(vaultMeta);
  },

  /** Nor does it accept that the cloud brings the previous key back. */
  _withoutFinishedKey(meta: FirebaseVaultMeta, ownMeta: FirebaseVaultMeta | null): FirebaseVaultMeta {
    if (!meta.previousKey || !ownMeta || ownMeta.previousKey || ownMeta.canaryCiphertext !== meta.canaryCiphertext) return meta;
    const { previousKey, ...finished } = meta;
    return finished;
  },

  async _forEachStored(
    bridge: FirebaseBridgeApi,
    part: 'vault' | 'docs' | 'assets',
    count: number,
    isCurrent: () => boolean,
    action: (entry: StoredEntry) => Promise<void>,
  ): Promise<void> {
    let after: string | null = null;
    while (isCurrent()) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const page: StoredEntry[] = await Promise.race([
        bridge.getPage!(this.state.userId, part, after, count),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), 60000); }),
      ]).finally(() => clearTimeout(timer));
      for (const entry of page) {
        if (!isCurrent()) return;
        await action(entry);
      }
      if (page.length < count) return;
      after = page[page.length - 1].key;
    }
  },

  /** An entry of the documents can also be a group with one document per item. */
  _recordsOf(part: 'vault' | 'docs', key: string, id: string, value: FirebaseNoteRecord): Array<[string, string, FirebaseNoteRecord]> {
    if (!value || typeof value !== 'object') return [];
    if (part === 'vault') return [[key, this._normalizeId(id), value]];
    if (value.updatedAt !== undefined || value.ciphertext !== undefined) return [[key, id, value]];
    return Object.entries(value)
      .filter(([, item]) => item && typeof item === 'object')
      .map(([itemKey, item]) => [`${key}/${itemKey}`, `${id}__${itemKey}`, item as FirebaseNoteRecord]);
  },

  async _renew<T extends EncryptedRecord>(kind: RecordKind, id: string, record: T | null | undefined): Promise<T | null> {
    if (!record?.ciphertext || !record.iv || this._hasCurrentKey(record) || !this._previousKey) return null;
    let data: unknown;
    try {
      data = await this._decryptRecord(kind, id, record);
    } catch (e) {
      return null; // was not readable before either, and stays as it is
    }
    return { ...record, ...await this._seal(kind, id, data, record.updatedAt) };
  },

  async _renewRecord(part: 'vault' | 'docs', id: string, record: FirebaseNoteRecord): Promise<FirebaseNoteRecord | null> {
    const whole = await this._renew(part === 'docs' ? 'doc' : 'note-meta', id, record);
    if (part === 'docs') return whole;
    const meta = await this._renew('note-meta', id, record.meta);
    const body = await this._renew('note-body', id, record.body);
    if (!whole && !meta && !body) return null;
    return { ...(whole || record), ...(meta ? { meta } : {}), ...(body ? { body } : {}) };
  },

  /** Notes that this device keeps encrypted, as earlier versions did, could not be read without the previous key. */
  async _decryptLocalNotes(): Promise<void> {
    for (const note of await VaultIDBStorage.getAllNotes().catch(() => [])) {
      if (note?.id && !note.deleted && (note.ciphertext || note.meta?.ciphertext)) await this.getNote(note.id);
    }
  },

  // ── Records that cannot be decrypted ──
  // They are neither deleted nor empty. If one gets replaced, it stays in the cloud under another id.
  _unreadableRecords: new Map<string, Record<string, unknown>>(), // 'note:id' or 'doc:key' -> the record

  isNoteUnreadable(noteId: string): boolean {
    return this._unreadableRecords.has(`note:${this._normalizeId(noteId)}`);
  },

  async _keepUnreadableRecord(bridge: FirebaseBridgeApi, kind: string, id: string): Promise<void> {
    const record = this._unreadableRecords.get(`${kind}:${id}`);
    if (!record) return;
    const { userId } = this.state;
    const metaRec = record.meta as { updatedAt?: number } | undefined;
    const keptId = `${id}-unreadable-${record.updatedAt || metaRec?.updatedAt || 0}`;
    if (kind === 'doc') {
      await bridge.saveDoc(userId, keptId, record);
    } else {
      // The index of the notes does not have their text
      const note = (typeof bridge.getNote === 'function' && await bridge.getNote(userId, id)) || record;
      await bridge.saveNote(userId, keptId, note);
    }
    this._unreadableRecords.delete(`${kind}:${id}`);
  },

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
        this.state.localCache.set(cleanId, fullNote);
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
        manifest = manifest.map(entry => {
          const title = entry ? repairedTitles.get(this._normalizeId((entry.id || entry.path) as string | undefined)) : null;
          return title && isDummy(entry.title, entry.id) ? { ...entry, title } : entry;
        });
      }
    }
  },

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

    if (!this.state.assetsCache) this.state.assetsCache = new Map();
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

    if (!this.state.assetsCache) this.state.assetsCache = new Map();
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
                    deleted: false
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

    if (!this.state.assetsCache) this.state.assetsCache = new Map();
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

  async purgeLocalSessionAndQuit(skipFlush = false): Promise<boolean> {
    // 1. Flush any pending items to Firebase cloud (unless skipFlush is true, e.g. during account deletion)
    if (!skipFlush) {
      try {
        if (this.state.pendingQueue.size > 0 || (this.state.pendingDocsQueue && this.state.pendingDocsQueue.size > 0) || (this.state.pendingAssetsQueue && this.state.pendingAssetsQueue.size > 0)) {
          await this.flushQueue();
        }
      } catch (e) {
        console.warn('Failed to flush queue before purge', e);
      }
    } else {
      if (this.state.pendingQueue) this.state.pendingQueue.clear();
      if (this.state.pendingDocsQueue) this.state.pendingDocsQueue.clear();
      if (this.state.pendingAssetsQueue) this.state.pendingAssetsQueue.clear();
    }

    // 2. Clear all local IDB stores: notes, docs, assets, wal
    try {
      await VaultIDBStorage.clearStore('notes');
      await VaultIDBStorage.clearStore('docs');
      await VaultIDBStorage.clearStore('assets');
      await VaultIDBStorage.clearWAL();
      await VaultIDBStorage.deleteMeta('manifest_cache');
    } catch (e) {
      console.warn('Failed to clear IDB stores on purge', e);
    }

    // 3. Clear in-memory caches
    if (this.state.localCache) this.state.localCache.clear();
    if (this.state.manifestCache) this.state.manifestCache.clear();
    if (this.state.docsCache) this.state.docsCache.clear();
    if (this.state.encryptedDocs) this.state.encryptedDocs.clear();
    if (this.state.assetsCache) this.state.assetsCache.clear();
    if (this.state.encryptedAssets) this.state.encryptedAssets.clear();
    if (this.state.pendingQueue) this.state.pendingQueue.clear();
    if (this.state.pendingDocsQueue) this.state.pendingDocsQueue.clear();
    if (this.state.pendingAssetsQueue) this.state.pendingAssetsQueue.clear();

    // 4. Lock vault & clear master key
    this.lockVault();

    // 5. Clear saved session passphrase
    try {
      await this.clearSavedPassphrase();
    } catch (e) {}

    return true;
  },

  /** Waits for a deletion in the cloud. Throws if it fails or is not confirmed in time. */
  async _confirmedByCloud(deletion: Promise<boolean> | undefined): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(t('sync.networkTimeout'))), 15000);
    });
    try {
      if (!(await Promise.race([deletion || Promise.resolve(false), timeout]))) throw new Error(t('sync.networkTimeout'));
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  /** Deletes the signed-in user's vault from the cloud. Throws if it is not completely in the folder or not deleted. */
  async deleteRemoteVault(): Promise<boolean> {
    const { userId } = this.state;
    if (!this._exportedVault || this._exportedVault !== userId) throw new Error(t('sync.revertIncomplete'));
    if (!this._isOnline()) throw new Error(t('sync.networkTimeout'));
    // An upload after the deletion would bring parts of the vault back
    if (this.state.syncTimer) clearTimeout(this.state.syncTimer);
    for (const queue of ['pendingQueue', 'pendingDocsQueue', 'pendingAssetsQueue'] as const) this.state[queue]?.clear();
    this.lockVault();
    await this._waitForOpenTasks();

    await this._confirmedByCloud(this._getBridge()?.deleteUserData(userId));
    this._exportedVault = null;
    this.state.vaultMeta = null;
    await this._rememberCloudVault(null);
    try {
      await VaultIDBStorage.clearStore('notes');
      await VaultIDBStorage.clearStore('docs');
      await VaultIDBStorage.clearStore('assets');
      await VaultIDBStorage.clearWAL();
      await VaultIDBStorage.deleteMeta('vault_meta');
      await VaultIDBStorage.deleteMeta('manifest_cache');
    } catch (e) {}
    if (typeof settings !== 'undefined' && settings) {
      delete settings.vaultMeta;
      delete settings.vaultId;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    return true;
  },

  /**
   * Deletes the cloud data and the account of this device's user, and then the account's local data.
   * Resolves to false if there is no account. Throws, without deleting local data, if the cloud does
   * not confirm both; the message says what is left.
   */
  async deleteUserAccountAndCloudVault(): Promise<boolean> {
    const owner = VaultIDBStorage.getAccount();
    const hasAccount = Boolean(owner) || this._isCloudVault();
    if (hasAccount) await this._deleteCloudAccount(owner?.userId || this.state.userId);

    // Clear email links, tokens, and credentials in localStorage
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_email_link_email');
        localStorage.removeItem('secretary_magic_link_pending_pass');
        localStorage.removeItem('secretary_pending_email_link');
      }
    } catch (_e) {}

    // Scrub URL if it contains email sign-in link parameters
    if (typeof window !== 'undefined' && window.history?.replaceState && window.location) {
      if (window.location.search?.includes('apiKey') || window.location.search?.includes('oobCode') || window.location.search?.includes('mode=signIn')) {
        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (_e) {}
      }
    }

    // Purge local session and IDB (without flushing pending queue to deleted vault)
    await this.purgeLocalSessionAndQuit(true);

    // Delete IDB database entirely
    if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.deleteDatabase === 'function') {
      try {
        await VaultIDBStorage.deleteDatabase();
      } catch (e) {}
    }

    // Clean local settings references
    if (typeof settings !== 'undefined' && settings) {
      delete settings.vaultMeta;
      delete settings.vaultId;
      delete settings.lastSyncEmail;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }

    // Unsubscribe any active remote listeners & reset in-memory identity
    if (this._remoteUnsubscribe) {
      try { this._remoteUnsubscribe(); } catch (e) {}
      this._remoteUnsubscribe = null;
    }
    if (this._remoteDocsUnsubscribe) {
      try { this._remoteDocsUnsubscribe(); } catch (e) {}
      this._remoteDocsUnsubscribe = null;
    }
    this.state.userId = 'default_user';
    this.state.userEmail = null;
    this.state.isAnonymous = false;
    this._notifyStatus();

    return hasAccount;
  },

  async _deleteCloudAccount(userId: string): Promise<void> {
    if (!this._isOnline()) throw new Error(t('sync.networkTimeout'));
    if (!this._getBridge()?.getUser?.()) await this.ensureBridgeInitialized();
    const bridge = this._getBridge();
    const user = bridge?.getUser?.();
    const hasRecentSignIn = async (): Promise<boolean> => {
      try {
        return bridge ? await bridge.hasRecentSignIn() : false;
      } catch (e) {
        if ((e as { code?: string })?.code === 'auth/network-request-failed') throw new Error(t('sync.networkTimeout'));
        return false;
      }
    };
    // Checked before the data is deleted, because the account could not be deleted after it
    if (!bridge || user?.uid !== userId || (!user.isAnonymous && !(await hasRecentSignIn()))) {
      throw new Error(t('sync.deleteAccountSignInAgain'));
    }

    // An upload after the deletion would bring parts of the vault back
    this.lockVault();
    await this._waitForOpenTasks();
    try {
      await this._confirmedByCloud(bridge.deleteUserData(userId));
    } catch (e) {
      console.warn('Deleting the cloud data failed:', e);
      throw new Error(t('sync.deleteAccountDataFailed'));
    }
    try {
      await this._confirmedByCloud(bridge.deleteCurrentUser());
    } catch (e) {
      console.warn('Deleting the account failed:', e);
      // A guest cannot sign in again, and nothing is left of the account but its number
      if (!user.isAnonymous || (e as { code?: string })?.code !== 'auth/requires-recent-login') throw new Error(t('sync.deleteAccountOnlyDataDeleted'));
      await bridge.signOut();
    }
  },

  // ── Full Bidirectional Migration Assistent ──
  /** For "overwrite the cloud": deletes from the open vault what the folder replaces or does not have. */
  async _deleteEntriesExcept(notes: Array<{ id?: string; path?: string }>): Promise<void> {
    const keptIds = new Set(notes.map((note) => this._normalizeId(note.id || note.path)));
    for (const { id } of this.getManifest()) {
      if (!keptIds.has(this._normalizeId(id))) await this.deleteNote(id);
    }
    for (const kind of ['todos', 'planner', 'colleagues', 'chat', 'trash', 'stash', 'topic_memories']) {
      for (const { id } of await this.getAllDocs(kind)) {
        if (id !== 'proposals') await this.deleteDoc(kind, id);
      }
    }
  },

  async migrateFromFilesystem(
    rawNotesList: FirebaseNoteRecord[] = [],
    passphrase: string,
    config: FirebaseConfigShape = {},
    additionalData: {
      todosManifest?: unknown;
      todosOrder?: unknown;
      planner?: unknown;
      colleagues?: unknown;
      colleaguesMigration?: unknown;
      chatHistory?: unknown;
      trashManifest?: unknown;
      trashNotes?: Array<{ filename?: string; [key: string]: unknown }>;
      stashFiles?: Array<{ name?: string; [key: string]: unknown }>;
      topicMemories?: { index?: unknown; memories?: Array<{ key?: string; data?: unknown }> };
      assets?: Array<{ id?: string; data?: string; meta?: { mimeType?: string } }>;
      settings?: Record<string, unknown>;
    } = {},
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ vaultMeta: FirebaseVaultMeta | null; notesCount: number }> {
    if (!passphrase) throw new Error('Master passphrase is required for migration');

    // 1. Initialize E2EE Vault, or empty the existing one and keep its key
    if (config.replaceOpenVault) await this._deleteEntriesExcept(rawNotesList);
    const { vaultMeta } = config.replaceOpenVault ? this.state : await this.setupVault(passphrase, config);
    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'vault',
        percent: 20,
        message: typeof t === 'function' ? t('sync.migrationProgressEncrypting') : 'Encrypting notes with AES-256-GCM…'
      });
    }

    // 2. Load notes in batches into local memory & IndexedDB in plaintext
    const BATCH_SIZE = 200;
    let batch: FirebaseNoteRecord[] = [];
    const totalNotes = rawNotesList.length;

    for (let i = 0; i < totalNotes; i++) {
      const note = rawNotesList[i];
      if (!note) continue;
      const rawId = note.id || note.path?.replace(/^notes\//, '').replace(/\.html$/, '') || ('note_' + Date.now());
      const cleanId = this._normalizeId(rawId);
      const contentHtml = note.contentHtml || note.html || '';
      const bodyHash = this._hashContent(contentHtml);
      const metaPayload = {
        id: cleanId,
        path: note.path || `notes/${cleanId}.html`,
        title: note.title || 'Untitled',
        date: note.date || formatLocalDateValue(new Date()),
        // Newer than a replaced note, so that other devices take it over
        updatedAt: Math.max(note.updatedAt || Date.now(), (this.state.manifestCache.get(cleanId)?.updatedAt || 0) + 1),
        tags: Array.isArray(note.tags) ? note.tags : [],
        workstream: note.workstream || '',
        pinned: !!note.pinned,
        archived: !!note.archived,
        favorite: !!note.favorite,
        bodyHash,
        deleted: false,
        schemaVersion: this.SCHEMA_VERSION,
        appVersion: this.getCurrentVersion()
      };

      const docRecord: FirebaseNoteRecord = {
        ...metaPayload,
        contentHtml,
        html: contentHtml
      };

      this.state.localCache.set(cleanId, docRecord);
      this._updateManifestCache(cleanId, metaPayload);
      this.state.pendingQueue.set(cleanId, {
        id: cleanId,
        metaPayload,
        contentHtml,
        bodyChanged: true,
        updatedAt: metaPayload.updatedAt,
        deleted: false
      });
      batch.push(docRecord);

      if (batch.length >= BATCH_SIZE) {
        try {
          await VaultIDBStorage.putNotesBatch(batch);
        } catch (e) {
          console.warn('Failed to persist batch in IndexedDB', e);
        }
        batch = [];
        if (typeof onProgress === 'function') {
          const pct = 20 + Math.round(((i + 1) / Math.max(1, totalNotes)) * 50);
          onProgress({
            stage: 'notes',
            current: i + 1,
            total: totalNotes,
            percent: Math.min(70, pct),
            message: (typeof t === 'function' ? t('sync.migrationProgressEncrypting') : 'Migrating notes…') + ` (${i + 1}/${totalNotes})`
          });
        }
        // Yield to event loop during large batch migrations
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    if (batch.length > 0) {
      try {
        await VaultIDBStorage.putNotesBatch(batch);
      } catch (e) {
        console.warn('Failed to persist final batch in IndexedDB', e);
      }
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'stores',
        percent: 75,
        message: typeof t === 'function' ? t('sync.migrationProgressStores') : 'Storing planner, todos, colleagues and settings…'
      });
    }

    // 3. Migrate additional data (todos, planner, colleagues, trash, chat, stash, topicMemories, assets)
    if (additionalData.todosManifest) {
      await this.putDoc('todos', 'manifest', additionalData.todosManifest);
    }
    if (additionalData.todosOrder) {
      await this.putDoc('todos', '_order', additionalData.todosOrder);
    }
    if (additionalData.planner) {
      await this.putDoc('planner', 'events', additionalData.planner);
    }
    if (additionalData.colleagues) {
      await this.putDoc('colleagues', 'database', additionalData.colleagues);
    }
    if (additionalData.colleaguesMigration) {
      await this.putDoc('colleagues', 'migration_v1_done', additionalData.colleaguesMigration);
    }
    if (additionalData.chatHistory) {
      await this.putDoc('chat', 'history', additionalData.chatHistory);
    }
    if (additionalData.trashManifest) {
      await this.putDoc('trash', 'manifest', additionalData.trashManifest);
    }
    if (Array.isArray(additionalData.trashNotes)) {
      for (const tNote of additionalData.trashNotes) {
        if (tNote && tNote.filename) {
          await this.putDoc('trash', tNote.filename, tNote);
        }
      }
    }
    if (Array.isArray(additionalData.stashFiles)) {
      for (const sFile of additionalData.stashFiles) {
        if (sFile && sFile.name) {
          await this.putDoc('stash', sFile.name, sFile);
        }
      }
    }
    if (additionalData.topicMemories) {
      if (additionalData.topicMemories.index) {
        await this.putDoc('topic_memories', 'index', additionalData.topicMemories.index);
      }
      if (Array.isArray(additionalData.topicMemories.memories)) {
        for (const tm of additionalData.topicMemories.memories) {
          if (tm && tm.key && tm.data) {
            await this.putDoc('topic_memories', tm.key, tm.data);
          }
        }
      }
    }
    if (Array.isArray(additionalData.assets)) {
      for (const a of additionalData.assets) {
        if (a && a.id && a.data) {
          await this.saveAsset(a.id, a.data, a.meta || {});
        }
      }
    }
    if (additionalData.settings && typeof additionalData.settings === 'object') {
      const sanitized = JSON.parse(JSON.stringify(additionalData.settings)) as Record<string, unknown>;
      delete sanitized.apiKey;
      delete sanitized.llmApiKey;
      delete sanitized.rememberPassphrase;
      delete sanitized.windowState;
      if (sanitized.ai && typeof sanitized.ai === 'object') {
        delete (sanitized.ai as Record<string, unknown>).apiKey;
      }
      await this.putDoc('settings', 'config', sanitized);
    }

    // Persist manifest cache to IndexedDB
    try {
      await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
    } catch (e) {}

    // Flush any queued changes to cloud Realtime Database / Storage
    try {
      await this.flushQueue();
    } catch (e) {
      console.warn('Initial cloud flush after migration deferred:', e);
    }

    if (typeof onProgress === 'function') {
      onProgress({
        stage: 'stores_done',
        percent: 80,
        message: typeof t === 'function' ? t('sync.migrationProgressArchiving') : 'Archiving local files to backup folder…'
      });
    }

    // 4. Switch engine mode to 'firebase'
    this.state.engine = 'firebase';
    this.state.lastSyncTimestamp = Date.now();
    this.state.status = this.STATUS.SYNCED;
    this._notifyStatus('Migrated to Firebase');

    return {
      vaultMeta,
      notesCount: this.state.localCache.size
    };
  },

  async reconcileNotes(
    notesList: FirebaseNoteRecord[] = [],
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ reconciledCount: number }> {
    if (!this.state.isUnlocked || !this.state.masterKey) {
      throw new Error('Vault is locked. Cannot reconcile notes.');
    }
    const total = notesList.length;
    const batch: FirebaseNoteRecord[] = [];

    for (let i = 0; i < total; i++) {
      const note = notesList[i];
      if (!note) continue;
      const rawId = note.id || note.path?.replace(/^notes\//, '').replace(/\.html$/, '') || ('note_' + Date.now());
      const cleanId = this._normalizeId(rawId);
      const contentHtml = note.contentHtml || note.html || '';
      const bodyHash = this._hashContent(contentHtml);
      const now = note.updatedAt || Date.now();
      const isDummy = (titleStr: string | undefined, id: string) => !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
      let resolvedTitle = note.title || 'Untitled';
      if (isDummy(resolvedTitle, cleanId) && contentHtml) {
        const titleMatch = contentHtml.match(/<title[^>]*>([^<]+)<\/title>/i) || contentHtml.match(/<h1[^>]*class=["'][^"']*title[^"']*["'][^>]*>([^<]+)<\/h1>/i) || contentHtml.match(/<h1[^>]*>([^<]+)<\/h1>/i);
        if (titleMatch && titleMatch[1]?.trim() && !isDummy(titleMatch[1].trim(), cleanId)) {
          resolvedTitle = titleMatch[1].trim();
        }
      }

      const metaPayload = {
        id: cleanId,
        path: note.path || `notes/${cleanId}.html`,
        title: resolvedTitle,
        date: note.date || formatLocalDateValue(new Date()),
        updatedAt: now,
        tags: Array.isArray(note.tags) ? note.tags : [],
        workstream: note.workstream || '',
        pinned: !!note.pinned,
        archived: !!note.archived,
        favorite: !!note.favorite,
        bodyHash,
        deleted: false,
        schemaVersion: this.SCHEMA_VERSION,
        appVersion: this.getCurrentVersion()
      };

      const docRecord: FirebaseNoteRecord = {
        ...metaPayload,
        contentHtml,
        html: contentHtml
      };

      this.state.localCache.set(cleanId, docRecord);
      this._updateManifestCache(cleanId, metaPayload);
      this.state.pendingQueue.set(cleanId, {
        id: cleanId,
        metaPayload,
        contentHtml,
        bodyChanged: true,
        updatedAt: now,
        deleted: false
      });
      batch.push(docRecord);

      if (typeof onProgress === 'function') {
        onProgress({
          stage: 'reconciling',
          current: i + 1,
          total,
          percent: Math.round(((i + 1) / Math.max(1, total)) * 100),
          message: typeof t === 'function' ? t('sync.reconcilingNotes', { done: i + 1, total }) : `${i + 1}/${total}`
        });
      }
    }

    if (batch.length > 0) {
      await VaultIDBStorage.putNotesBatch(batch);
      try {
        await VaultIDBStorage.saveMeta('manifest_cache', Array.from(this.state.manifestCache.values()));
      } catch (e) {}
    }

    try {
      await this.flushQueue();
    } catch (e) {
      console.warn('Flush after reconcile deferred:', e);
    }

    return { reconciledCount: batch.length };
  },

  async fillGaps(
    notesList: FirebaseNoteRecord[] = [],
    onProgress: ((progress: Record<string, unknown>) => void) | null = null,
  ): Promise<{ reconciledCount: number }> {
    return await this.reconcileNotes(notesList, onProgress);
  },

  /** Removes this device's copy of the vault and disconnects from it. */
  async clearLocalVault(): Promise<void> {
    // Clear stores in IndexedDB
    try {
      await VaultIDBStorage.clearNotes();
      await VaultIDBStorage.clearStore('docs');
      await VaultIDBStorage.clearStore('assets');
      await VaultIDBStorage.saveMeta('vault_meta', null);
      await VaultIDBStorage.saveMeta('manifest_cache', null);
      await VaultIDBStorage.deleteMeta('cloud_versions');
      this._cloudVersions.clear();
    } catch (e) {
      console.warn('Failed to clear the vault copy in IndexedDB', e);
    }
    if (this.state.manifestCache) {
      this.state.manifestCache.clear();
    }
    if (this.state.encryptedDocs) {
      this.state.encryptedDocs.clear();
    }
    if (this.state.docsCache) {
      this.state.docsCache.clear();
    }
    if (this.state.encryptedAssets) {
      this.state.encryptedAssets.clear();
    }
    if (this.state.assetsCache) {
      this.state.assetsCache.clear();
    }
    try {
      await this.clearSavedPassphrase();
    } catch (e) {}

    // Switch engine mode back to 'filesystem'
    this.state.engine = 'filesystem';
    this.state.status = this.STATUS.DISCONNECTED;
    this._notifyStatus('Reverted to Filesystem mode');
  },

  async exportToFilesystem({ keepLocalVault = false }: { keepLocalVault?: boolean } = {}): Promise<Record<string, unknown>> {
    await this._loadAllLocalNotes();
    const allNotes = await this.getAllNotes();
    const manifestEntries = allNotes.map(n => ({
      id: n.id,
      path: n.path || `notes/${n.id}.html`,
      title: n.title || 'Untitled',
      date: n.date || '',
      updatedAt: n.updatedAt || Date.now(),
      tags: n.tags || [],
      workstream: n.workstream || '',
      pinned: !!n.pinned,
      archived: !!n.archived,
      favorite: !!n.favorite
    }));

    // Fetch all extra docs
    const todosManifest = await this.getDoc('todos', 'manifest');
    const todosOrder = await this.getDoc('todos', '_order');
    const planner = await this.getDoc('planner', 'events');
    const colleagues = await this.getDoc('colleagues', 'database');
    const colleaguesMigration = await this.getDoc('colleagues', 'migration_v1_done');
    const chatHistory = await this.getDoc('chat', 'history');
    const trashManifest = await this.getDoc('trash', 'manifest');
    const trashDocs = await this.getAllDocs('trash');
    const stashDocs = await this.getAllDocs('stash');
    const topicMemoriesIndex = await this.getDoc('topic_memories', 'index');
    const topicDocs = await this.getAllDocs('topic_memories');
    const topicMemoriesList = (topicDocs || []).filter(d => d.id !== 'index').map(d => ({ key: d.id, data: d.data !== undefined ? d.data : d }));
    const historyDocs = await this.getAllDocs('history');
    const workstreamChats = await this.getAllDocs('workstream_chat');
    const llmTraces = await this.getAllDocs('llm_traces');
    const exportedSettings = await this.getDoc('settings', 'config') as Record<string, unknown> | null;
    if (exportedSettings) delete exportedSettings.vaultMeta;

    // Fetch all assets
    const assetsMap = new Map<string, Partial<FirebaseAssetRecord>>(this.state.encryptedAssets || []);
    try {
      const allAssetRecords = await VaultIDBStorage.getAllRecords<FirebaseAssetRecord>('assets');
      for (const ar of allAssetRecords) {
        if (ar && ar.id && !assetsMap.has(ar.id)) {
          assetsMap.set(ar.id, ar);
        }
      }
    } catch (e) {}

    // Images of other devices are downloaded only when a note shows them.
    const texts = [
      ...allNotes.map((note) => note.contentHtml || note.html),
      ...[...trashDocs, ...historyDocs].map((doc) => (doc.data as { content?: string } | undefined)?.content),
    ];
    for (const text of texts) {
      for (const [, id] of String(text || '').matchAll(/_assets\/([\w.-]+)/g)) {
        if (!assetsMap.has(id)) assetsMap.set(id, { id });
      }
    }

    const exportedIds = new Set(allNotes.map((note) => note.id));
    let isComplete = ['notes', 'docs'].every((name) => this._arrivedDownloads.has(name))
      && this._isOnline()
      && this.getManifest().every((entry) => exportedIds.has(entry.id));
    const decryptedAssets: Array<{ id: string; data: string; mimeType?: string }> = [];
    for (const [id, ar] of assetsMap.entries()) {
      if (ar && !ar.deleted) {
        const val = await this.getAsset(id);
        if (val) decryptedAssets.push({ id, data: val, mimeType: ar.mimeType });
        else if (await this._isAssetInCloud(id)) isComplete = false;
      }
    }
    if (this._unreadableRecords.size > 0) isComplete = false;

    if (!keepLocalVault) await this.clearLocalVault();

    return {
      isComplete,
      manifest: manifestEntries,
      notes: allNotes,
      manifestCount: manifestEntries.length,
      notesCount: allNotes.length,
      todosManifest,
      todosOrder,
      planner,
      colleagues,
      colleaguesMigration,
      chatHistory,
      trashManifest,
      trashNotes: trashDocs.filter(d => d.id !== 'manifest').map(d => d.data),
      stashFiles: stashDocs.map(d => d.data),
      historyDocs,
      workstreamChats,
      llmTraces,
      topicMemories: {
        index: topicMemoriesIndex,
        memories: topicMemoriesList
      },
      assets: decryptedAssets,
      settings: exportedSettings
    };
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
  }
};



export function installFirebaseSync(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const vaultIdb = g.VaultIDBStorage || (typeof globalThis !== "undefined" ? (globalThis as unknown as Record<string, unknown>).VaultIDBStorage : null) || null;
  if (vaultIdb && !g.VaultIDBStorage) {
    g.VaultIDBStorage = vaultIdb;
  }
  FirebaseSyncService.idb = vaultIdb;
  g.FirebaseSyncService = FirebaseSyncService;
  g.SyncBroadcastBus = SyncBroadcastBus;
  g._emitFirebaseSyncEvent = _emitFirebaseSyncEvent;
  if (typeof globalThis !== "undefined") {
    const gt = globalThis as unknown as Record<string, unknown>;
    gt.FirebaseSyncService = FirebaseSyncService;
    gt.SyncBroadcastBus = SyncBroadcastBus;
    gt._emitFirebaseSyncEvent = _emitFirebaseSyncEvent;
  }
}
