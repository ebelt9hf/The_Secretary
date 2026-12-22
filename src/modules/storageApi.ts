// @ts-nocheck
import { getElectronApi } from '../services/platformGateway';
/**
 * StorageAPI Backend Persistence & Sync Queue Engine.
 * Replaces legacy `js/app-storage.js`.
 */

/**
 * Secretary: Data Abstraction Layer (Storage API)
 *
 * Implements a clean, semantic abstraction layer between the application logic and 
 * the underlying storage engine (currently filesystem-based using app-fs.js).
 * 
 * To move the application to a database (e.g. IndexedDB, SQLite, or a remote server database),
 * only this file needs to be updated.
 */
/**
 * Applies the edits that turned `base` into `mine` to `current`, which may have changed as well.
 * Lists are merged by entry and entries by field. What changed on both sides is taken from `mine`.
 * What is missing in `base` has an unknown history, so there `current` wins. An entry that was
 * deleted in `mine` stays when it has changed in `current`.
 */
export function mergeEdits(base, mine, current) {
  const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (isSame(mine, base)) return current;
  if (mine === undefined) return isSame(current, base) ? undefined : current;
  if (current === undefined || current === null) return mine;

  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const keyOf = (entry) => (isObject(entry) ? entry.id || entry.path : null);
  const isEntryList = (value) => Array.isArray(value) && value.every(keyOf);
  if (isEntryList(mine) && isEntryList(current)) {
    const byKey = (list) => new Map((isEntryList(list) ? list : []).map((entry) => [keyOf(entry), entry]));
    const baseByKey = byKey(base);
    const mineByKey = byKey(mine);
    const currentByKey = byKey(current);
    const kept = current.map((entry) => mergeEdits(baseByKey.get(keyOf(entry)), mineByKey.get(keyOf(entry)), entry));
    const added = mine.filter((entry) => !currentByKey.has(keyOf(entry)) && !isSame(entry, baseByKey.get(keyOf(entry))));
    return [...kept.filter((entry) => entry !== undefined), ...added];
  }
  if (isObject(mine) && isObject(current)) {
    const merged = {};
    for (const key of new Set([...Object.keys(current), ...Object.keys(mine)])) {
      const value = mergeEdits(isObject(base) ? base[key] : undefined, mine[key], current[key]);
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  }
  return base === undefined ? current : mine;
}

export function isProposalsData(data) {
  return data !== null && typeof data === 'object';
}

/**
 * Adds the proposals of `changes` that `current` does not have, and marks those that were processed.
 * Other fields are only taken over for drafts, because those are edited in the app.
 */
export function mergeProposals(current, changes) {
  if (!isProposalsData(current)) return changes;
  const listOf = (data) => [data, data?.proposals, data?.events].find(Array.isArray) || [];
  const idOf = (entry) => (isProposalsData(entry) ? String(entry.id ?? entry.proposalId ?? '').trim() : '');
  // The same id that normalizePlannerProposals() gives
  const withId = (entry, index) => (
    isProposalsData(entry) && !idOf(entry) ? { ...entry, id: `prop-${entry.date || 'date'}-${index}` } : entry
  );
  const isProcessed = (entry) => /^(accepted|dismissed)$/i.test(String(entry.status).trim());
  const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const entries = listOf(current).map(withId);
  const changed = listOf(changes).map(withId);
  const changedById = new Map(changed.map((entry) => [idOf(entry), entry]));
  const ids = new Set(entries.map(idOf));
  const merged = entries.map((entry) => {
    const change = idOf(entry) && changedById.get(idOf(entry));
    if (!change || isSame(entry, change)) return entry;
    const status = !isProcessed(entry) && isProcessed(change) ? change.status : entry.status;
    if (!change.isDraft) return status === entry.status ? entry : { ...entry, status };
    // Times of the original would otherwise replace those of the draft when it is read
    const { startDateTime, endDateTime, start, end, timezone, timeZone, allDay, isAllDay, ...rest } = entry;
    return { ...rest, ...change, status };
  });
  const added = changed.filter((entry) => (idOf(entry) ? !ids.has(idOf(entry)) : !entries.some((other) => isSame(other, entry))));
  const { events, ...details } = { ...(Array.isArray(changes) ? {} : changes), ...(Array.isArray(current) ? {} : current) };
  return { ...details, proposals: [...merged, ...added] };
}

/** True if `merged` has a proposal, or marks one as processed, that `copy` does not. */
export function hasProposalNews(merged, copy) {
  const isProcessed = (entry) => /^(accepted|dismissed)$/i.test(String(entry?.status).trim());
  const known = new Map(mergeProposals({ proposals: [] }, copy).proposals.map((entry) => [entry?.id, entry]));
  return merged.proposals.some((entry) => (
    entry?.id && (!known.has(entry.id) || (isProcessed(entry) && !isProcessed(known.get(entry.id))))
  ));
}

/** False for a list, or data made of lists, without any entry. */
export function hasEntries(data) {
  if (!data) return false;
  const lists = Array.isArray(data) ? [data] : Object.values(data).filter(Array.isArray);
  return lists.length === 0 || lists.some((list) => list.length > 0);
}

export const StorageAPI = {
  _storageEngine: 'filesystem',

  getStorageEngine() {
    if (typeof window !== 'undefined' && window.FirebaseSyncService?.state?.engine) {
      return window.FirebaseSyncService.state.engine;
    }
    return this._storageEngine;
  },

  setStorageEngine(engine) {
    this._storageEngine = engine === 'firebase' ? 'firebase' : 'filesystem';
    if (typeof window !== 'undefined' && window.FirebaseSyncService) {
      if (!window.FirebaseSyncService.state) window.FirebaseSyncService.state = {};
      window.FirebaseSyncService.state.engine = this._storageEngine;
    }
  },

  // ── Connector Status & Error Classification ──
  _connectorStatus: {
    status: 'synced', // 'synced' | 'syncing' | 'error' | 'offline'
    error: null,      // null | { type: 'permission'|'auth'|'quota'|'network'|'disk', message: string, engine: string, raw: Error }
    lastSyncTime: Date.now()
  },

  getConnectorStatus() {
    const engine = this.getStorageEngine();
    if (engine === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.getStatus) {
      const fbStatus = window.FirebaseSyncService.getStatus();
      if (this._connectorStatus.status === 'error' && this._connectorStatus.error?.engine === 'firebase') {
        return { ...fbStatus, status: 'error', error: this._connectorStatus.error };
      }
      return fbStatus;
    }
    return {
      engine: 'filesystem',
      status: this._connectorStatus.status,
      error: this._connectorStatus.error,
      lastSyncTime: this._connectorStatus.lastSyncTime
    };
  },

  _emitEvent(eventName, payload) {
    const bus =
      (typeof window !== 'undefined' && window.__secretaryEventBus) ||
      (typeof globalThis !== 'undefined' && globalThis.__secretaryEventBus);
    if (bus && typeof bus.emit === 'function') {
      bus.emit(eventName, payload);
      return true;
    }
    return false;
  },

  setConnectorStatus(status, error = null) {
    this._connectorStatus.status = status;
    this._connectorStatus.error = error;
    if (status === 'synced') {
      this._connectorStatus.lastSyncTime = Date.now();
    }
    this._emitEvent('sync:status', {
      status: this.getConnectorStatus(),
      source: 'storage'
    });
  },

  classifyConnectorError(err) {
    if (!err) return { type: 'disk', message: 'Unknown error', engine: this.getStorageEngine() };
    const name = String(err.name || '').toLowerCase();
    const msg = String(err.message || err || '');
    const lower = msg.toLowerCase();
    const engine = this.getStorageEngine();

    // 1. Disk Permission Issues (File System Access API permission denied/revoked/expired)
    if (name === 'notallowederror' || name === 'securityerror' || lower.includes('permission') || lower.includes('not allowed') || lower.includes('denied') || lower.includes('user activation') || lower.includes('re-select')) {
      return { type: 'permission', message: msg || 'Folder access permission denied or expired', engine, raw: err };
    }

    // 2. Authentication / Vault Issues (Firebase auth, token expired, vault locked)
    if (name === 'autherror' || lower.includes('auth') || lower.includes('unauthorized') || lower.includes('token') || lower.includes('passphrase') || lower.includes('vault is locked') || lower.includes('permission-denied')) {
      return { type: 'auth', message: msg || 'Authentication expired or vault locked', engine, raw: err };
    }

    // 3. Quota / Storage Full Issues
    if (name === 'quotaexceedederror' || lower.includes('quota') || lower.includes('enospc') || lower.includes('full') || lower.includes('disk full') || lower.includes('out of space')) {
      return { type: 'quota', message: msg || 'Storage quota exceeded or disk is full', engine, raw: err };
    }

    // 4. Network Issues
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline || name === 'networkerror' || lower.includes('network') || lower.includes('offline') || lower.includes('failed to fetch') || lower.includes('econnrefused') || lower.includes('enotfound')) {
      return { type: 'network', message: msg || 'Network connection unavailable', engine, raw: err };
    }

    // 5. General disk/filesystem write error
    return { type: 'disk', message: msg || 'Storage write failed', engine, raw: err };
  },

  notifyCriticalLocalFailure(err, entity, id) {
    console.error(`[StorageAPI] CRITICAL: Tier 1 Local Storage (RAM/IndexedDB) failed for ${entity}:${id}!`, err);
    if (typeof window !== 'undefined') {
      const msg = typeof t === 'function'
        ? t('sync.criticalLocalStorageError')
        : 'CRITICAL STORAGE ERROR: Browser local storage (IndexedDB) failed. Your changes cannot be preserved locally and will be lost!';
      const emitted = this._emitEvent('app:toast', {
        message: msg,
        type: 'error',
        duration: 12000
      });
      if (!emitted && typeof alert === 'function') {
        alert(msg);
      }
    }
  },

  notifyConnectorError(errorInfo) {
    if (!errorInfo) return;
    const type = errorInfo.type || 'disk';
    let userMsg = '';
    if (type === 'permission') {
      userMsg = typeof t === 'function' ? t('sync.errorPermissionDenied') : 'Disk Permission Issue: Folder access was denied or expired. Click the sync icon to re-grant permission.';
    } else if (type === 'auth') {
      userMsg = typeof t === 'function' ? t('sync.errorAuthExpired') : 'Authentication Issue: Cloud session expired or vault is locked. Click the sync icon to authenticate.';
    } else if (type === 'quota') {
      userMsg = typeof t === 'function' ? t('sync.errorQuotaExceeded') : 'Storage Quota Exceeded: Your disk or cloud storage is full.';
    } else if (type === 'network') {
      userMsg = typeof t === 'function' ? t('sync.errorNetworkOffline') : 'Network Offline: Changes are safely stored locally in IndexedDB and will sync when online.';
    } else {
      userMsg = typeof t === 'function' ? t('sync.errorConnectorGeneric') : 'Storage Connector Error: Failed to write changes to storage connector. Changes remain safe in local IndexedDB.';
    }

    this._emitEvent('app:toast', {
      message: userMsg,
      type: type === 'network' ? 'info' : 'error',
      duration: 8000
    });
  },

  // ── Tier 1 (RAM & IndexedDB) Persistence ──
  async _persistNoteTier1(cleanId, path, content, meta = {}) {
    // 1. RAM Cache (0ms)
    this._noteCache.set(path, content);
    if (cleanId) this._noteCache.set(`notes/${cleanId}.html`, content);

    // 2. IndexedDB Persistent Store
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.putNote === 'function') {
      try {
        await idb.putNote(cleanId, {
          id: cleanId,
          path,
          content,
          title: meta.title || '',
          date: meta.date || '',
          tags: meta.tags || [],
          workstream: meta.workstream || '',
          pinned: !!meta.pinned,
          archived: !!meta.archived,
          favorite: !!meta.favorite,
          workspace: this._copyOwner('note'),
          updatedAt: Date.now()
        });
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, 'note', cleanId);
        throw idbErr;
      }
    }
  },

  // ── Tier 1 (RAM & IndexedDB) Note Deletion ──
  async _deleteNoteTier1(cleanId, path) {
    // 1. RAM Cache (0ms)
    if (path) {
      this._noteCache.delete(path);
      this._noteCache.delete(path.replace(/\\/g, '/'));
    }
    if (cleanId) {
      this._noteCache.delete(`notes/${cleanId}.html`);
      this._noteCache.delete(cleanId);
    }

    if (typeof noteContentCache !== 'undefined' && noteContentCache) {
      if (path) {
        delete noteContentCache[path];
        delete noteContentCache[path.replace(/\\/g, '/')];
      }
      if (cleanId) {
        delete noteContentCache[`notes/${cleanId}.html`];
        delete noteContentCache[cleanId];
      }
    }

    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache) {
      if (path) {
        delete collaborativeDataCache[path];
        delete collaborativeDataCache[path.replace(/\\/g, '/')];
      }
      if (cleanId) {
        delete collaborativeDataCache[`notes/${cleanId}.html`];
        delete collaborativeDataCache[cleanId];
      }
    }

    // 2. IndexedDB Persistent Store
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb) {
      try {
        if (typeof idb.deleteNote === 'function') {
          await idb.deleteNote(cleanId);
        } else if (typeof idb.deleteRecord === 'function') {
          await idb.deleteRecord('notes', cleanId);
        }
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, 'note:delete', cleanId);
        throw idbErr;
      }
    }
  },

  async _persistAssetTier1(relPath, fullDataUrl) {
    if (typeof fullDataUrl === 'string' && fullDataUrl.includes('data:image/svg+xml') && (fullDataUrl.includes('Image not loaded') || fullDataUrl.includes('locked'))) {
      return;
    }
    const clean = String(relPath).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;

    // 1. RAM Cache
    const ramCache = (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null) || (typeof window !== 'undefined' ? window._assetDataUrlCache : null);
    if (ramCache && typeof ramCache.set === 'function') {
      ramCache.set(relPath, fullDataUrl);
      ramCache.set(fileName, fullDataUrl);
      ramCache.set(`notes/_assets/${fileName}`, fullDataUrl);
      ramCache.set(`_assets/${fileName}`, fullDataUrl);
    }

    // 2. IndexedDB Persistent Store
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.putRecord === 'function') {
      try {
        await idb.putRecord('assets', {
          id: fileName,
          data: String(fullDataUrl),
          updatedAt: Date.now()
        });
        await idb.putRecord('assets', {
          id: `notes/_assets/${fileName}`,
          data: String(fullDataUrl),
          updatedAt: Date.now()
        });
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, 'asset', fileName);
        throw idbErr;
      }
    }
  },

  /** Marks whose copy a document in IndexedDB is: all workspaces share that database. */
  _workspaceKey() {
    const root = typeof rootHandle !== 'undefined' ? rootHandle : null;
    return root?.path || root?.name || '';
  },

  /** Marks the copies in IndexedDB. Settings are always in the folder, other data can be in the vault. */
  _copyOwner(kind) {
    const folder = this._workspaceKey();
    return kind !== 'settings' && this.getStorageEngine() === 'firebase' ? `cloud:${folder}` : folder;
  },

  /**
   * Names the store that chats and workstream memory belong to. Their copies in localStorage are
   * shared by all workspaces, so they are marked with it.
   */
  dataOwner() {
    if (this.getStorageEngine() === 'firebase') return `cloud:${this._currentVault().salt}`;
    return `folder:${this._workspaceKey()}`;
  },

  async _persistDocTier1(kind, id, payload) {
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.putRecord === 'function') {
      try {
        await idb.putRecord('docs', {
          id: `${kind}:${id}`,
          kind,
          docId: id,
          data: payload,
          workspace: this._copyOwner(kind),
          updatedAt: Date.now()
        });
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, kind, id);
        throw idbErr;
      }
    }
  },

  async _deleteDocTier1(kind, id) {
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb) {
      try {
        if (typeof idb.deleteRecord === 'function') {
          await idb.deleteRecord('docs', `${kind}:${id}`);
          await idb.deleteRecord('docs', id);
        } else if (typeof idb.deleteDoc === 'function') {
          await idb.deleteDoc(kind, id);
        }
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, `${kind}:delete`, id);
        throw idbErr;
      }
    }
  },

  // ── Generic JSON Storage Helpers ──
  /** Returns { data }, { missing }, { raw } for content that is not valid JSON, or { error }. */
  async _tryReadJSON(filePath) {
    let raw;
    try {
      raw = await readFile(filePath);
    } catch (error) {
      return error?.name === 'FileUnreadableError' ? { error } : { missing: true };
    }
    if (typeof raw !== 'string') return { missing: true };
    try {
      return { data: JSON.parse(raw) };
    } catch (e) {
      return { raw };
    }
  },

  async _readJSON(filePath, fallback = null) {
    const load = this.startLoad();
    const result = await this._tryReadJSON(filePath);
    if (this.isWorkspaceLeft(load)) return 'data' in result ? result.data : fallback;
    if ('data' in result || result.missing) {
      this._unreadableFiles.delete(filePath);
      return 'data' in result ? result.data : fallback;
    }
    if (result.error || result.raw.trim()) {
      console.warn(`StorageAPI._readJSON(${filePath}) failed, returning fallback`, result.error || 'Invalid JSON');
    }
    if (this._isDataFile(filePath) && !this._unreadableFiles.has(filePath)) this._unreadableFiles.set(filePath, {});
    return fallback;
  },

  async _writeJSON(filePath, payload) {
    await this._writeDataFile(filePath, payload);
  },

  // ── Data files that exist but cannot be read ──
  // path -> { base }: what the app uses instead of the file, as JSON. Without `base` it has nothing.
  _unreadableFiles: new Map(),
  _announcedUnreadableFiles: new Set(),
  _unreadableNoticeTimer: null,

  // The names the user knows them by.
  _dataFiles: {
    'planner.json': 'topbar.planner',
    'todos/manifest.json': 'topbar.todos',
    'notes/manifest.json': 'topbar.notes',
    'notes/metadata-buffer.json': 'topbar.notes',
    'notes/metadata-shards/index.json': 'topbar.notes',
    'colleagues.json': 'topbar.team',
    'secretary-settings.json': 'topbar.prefsTitle'
  },

  _isDataFile(filePath) {
    return filePath in this._dataFiles || filePath.startsWith('notes/metadata-shards/');
  },

  /** True when the file exists, but neither it nor a copy could be read. */
  isDataLost(filePath) {
    const unreadable = this._unreadableFiles.get(filePath);
    return Boolean(unreadable) && unreadable.base === undefined;
  },

  /** Call after looking for a copy of an unreadable file. Remembers what is used instead and tells the user once. */
  _useInsteadOfUnreadable(filePath, data) {
    const unreadable = this._unreadableFiles.get(filePath);
    if (!unreadable) return;
    // Keep the first one: later copies contain edits that are not in the file yet.
    if (unreadable.base === undefined && hasEntries(data)) unreadable.base = JSON.stringify(data);
    if (this._announcedUnreadableFiles.has(filePath)) return;
    this._announcedUnreadableFiles.add(filePath);
    unreadable.isNew = true;
    if (this._unreadableNoticeTimer) return;
    // Often several files are affected, so wait a moment to show one message for all.
    this._unreadableNoticeTimer = setTimeout(() => this._announceUnreadableFiles(), 1500);
  },

  _announceUnreadableFiles() {
    this._unreadableNoticeTimer = null;
    const files = { 'sync.unreadableUsingCopy': [], 'sync.unreadableNoCopy': [] };
    for (const [filePath, unreadable] of this._unreadableFiles) {
      if (!unreadable.isNew) continue;
      unreadable.isNew = false;
      files[unreadable.base === undefined ? 'sync.unreadableNoCopy' : 'sync.unreadableUsingCopy']
        .push(`${t(this._dataFiles[filePath] || 'topbar.notes')} (${filePath})`);
    }
    for (const [key, names] of Object.entries(files)) {
      if (names.length === 0) continue;
      this._emitEvent('app:toast', { message: t(key, { files: names.join(', ') }), type: 'error', duration: 15000 });
    }
  },

  async _keepCopyOfUnreadable(filePath, raw) {
    if (!raw.trim()) return;
    const time = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    await writeFile(filePath.replace(/\.json$/, `.unreadable-${time}.json`), raw);
  },

  /** Writes a data file. If it could not be read before, nothing that is in it gets lost. */
  async _writeDataFile(filePath, payload, content = JSON.stringify(payload, null, 2)) {
    const unreadable = this._unreadableFiles.get(filePath);
    if (!unreadable) {
      await writeFile(filePath, content);
      return;
    }
    const now = await this._tryReadJSON(filePath);
    if ('data' in now) {
      // It was only unreadable for a while, for example while a cloud folder was syncing.
      const base = unreadable.base === undefined ? undefined : JSON.parse(unreadable.base);
      await writeFile(filePath, JSON.stringify(mergeEdits(base, payload, now.data), null, 2));
      unreadable.base = JSON.stringify(payload); // until the app has loaded the merged file
      if (typeof scheduleSyncRefresh === 'function') scheduleSyncRefresh({ manifest: true, todos: true, planner: true });
      return;
    }
    if (!now.missing) {
      if (unreadable.base === undefined && !hasEntries(payload)) return;
      if (now.error) throw now.error;
      await this._keepCopyOfUnreadable(filePath, now.raw);
    }
    await writeFile(filePath, content);
    this._unreadableFiles.delete(filePath);
  },

  // ── Notes Manifest ──
  _getManifestItemTags(item) {
    if (!item || typeof item !== 'object') return [];
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      return [...new Set(item.tags.filter(Boolean))];
    }
    return [...new Set([
      ...(Array.isArray(item.group_tags) ? item.group_tags : []),
      ...(Array.isArray(item.major_topic_tags) ? item.major_topic_tags : []),
      ...(Array.isArray(item.topic_tags) ? item.topic_tags : []),
      ...(Array.isArray(item.extra_tags) ? item.extra_tags : [])
    ].filter(Boolean))];
  },

  _getManifestMetaHash(item) {
    const tags = this._getManifestItemTags(item);
    return `${item?.title || ''}|${tags.join(',')}|${item?.workstream || ''}|${!!item?.pinned}|${!!item?.archived}|${!!item?.favorite}|${item?.date || ''}`;
  },

  _seedLastManifestMap(list) {
    if (!this._lastManifestMap) this._lastManifestMap = new Map();
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item) continue;
      const noteId = item.id || (item.path ? item.path.replace(/^notes\//, '').replace(/\.html$/, '') : null);
      if (!noteId) continue;
      this._lastManifestMap.set(noteId, this._getManifestMetaHash(item));
    }
  },

  // The lists that are empty in memory only because their workspace has not been loaded yet.
  // Saving them would replace the stored data, so those saves are dropped.
  _unloadedLists: new Set(),
  _listLoads: new Map(), // list -> the startLoad() result it was loaded with
  _workspaceNumber: 0,

  /** Call when a workspace is opened or closed. Loads that are still running become outdated. */
  blockListSavesUntilLoaded() {
    this._workspaceNumber += 1;
    this._unreadableFiles.clear();
    this._announcedUnreadableFiles.clear();
    this._unloadedLists = new Set(['notes', 'todos', 'planner', 'colleagues']);
    this._listLoads.clear();
    this._lockedCopies.clear();
  },

  /** Call before reading data, and check isLoadOutdated() before using what was read. */
  startLoad() {
    return { workspace: this._workspaceNumber, vaultLocked: this._isVaultLocked() };
  },

  /**
   * True when the data belongs to a workspace that is no longer open, or is this device's older
   * copy of a vault that has been unlocked since.
   */
  isLoadOutdated(load) {
    return Boolean(load) && (this.isWorkspaceLeft(load) || (load.vaultLocked && !this._isVaultLocked()));
  },

  isWorkspaceLeft(load) {
    return Boolean(load) && load.workspace !== this._workspaceNumber;
  },

  /** Call with the data as it is in memory once a list is loaded. */
  allowListSaves(list, load = null, data = undefined) {
    if (this.isLoadOutdated(load)) return;
    this._unloadedLists.delete(list);
    this._listLoads.set(list, load);
    if (load?.vaultLocked && data !== undefined) this._lockedCopies.set(this._listDocs[list], JSON.stringify(data));
  },

  /** Between unlocking and loading the vault's data, edits are still to the older copy, so they are kept. */
  async _keepBlockedSave(list, data) {
    if (!this.isListUnloaded(list)) await this._keepLockedEdit(...this._listDocs[list].split(':'), data);
  },

  isListUnloaded(list) {
    return this._unloadedLists.has(list);
  },

  isListSaveBlocked(list) {
    return this._unloadedLists.has(list) || this.isLoadOutdated(this._listLoads.get(list));
  },

  /**
   * Call before this window leaves its workspace or changes where it is stored: the desktop app's
   * other windows save and close, so that they cannot write into the next workspace. Throws if one
   * of them has changes that it cannot save.
   */
  async closeOtherWindows() {
    const isClosed = await getElectronApi()?.closeOtherWindows?.();
    if (isClosed === false) throw new Error(t('common.otherWindowNotSaved'));
  },

  /**
   * Saves what is pending and stops list saves, to change where the workspace is stored. Open the
   * workspace again afterwards, or call the returned function to go on as before.
   */
  async pauseListSaves() {
    await this.closeOtherWindows();
    await this.flushPendingSaves();
    const engine = this.getStorageEngine();
    const { vaultLocked } = this.startLoad();
    const loaded = Object.keys(this._listDocs).filter((list) => !this.isListSaveBlocked(list));
    this.blockListSavesUntilLoaded();
    return () => {
      this.setStorageEngine(engine);
      if (typeof settings !== 'undefined' && settings) settings.storageEngine = engine;
      loaded.forEach((list) => this.allowListSaves(list, { ...this.startLoad(), vaultLocked }));
    };
  },

  // ── Edits made while the vault is locked ──
  // They cannot be sent, and a whole list from this device's copy must never replace the vault's.
  // So each edited document is kept in IndexedDB together with what it was before. After unlocking,
  // only the differences are sent.
  _listDocs: { notes: 'notes:manifest', todos: 'todos:manifest', planner: 'planner:events', colleagues: 'colleagues:database' },
  _lockedCopies: new Map(), // 'kind:id' -> the document as loaded from this device's copy, as JSON
  _lockedEditsQueue: Promise.resolve(),

  /** Also true shortly after unlocking, until the vault's current documents have arrived. */
  _isVaultLocked() {
    if (this.getStorageEngine() !== 'firebase') return false;
    const sync = typeof window !== 'undefined' ? window.FirebaseSyncService : null;
    return !sync?.state?.isUnlocked || Boolean(sync.isAwaitingDownload?.());
  },

  /** Several vaults can be used on one device. The salt changes with the passphrase, the user does not. */
  _currentVault() {
    const state = (typeof window !== 'undefined' && window.FirebaseSyncService?.state) || {};
    // Someone else can be signed in while this device's data is still the previous account's
    const owner = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage.getAccount?.()?.userId : null;
    const userId = owner || state.userId;
    return { salt: state.vaultMeta?.salt || '', userId: userId && userId !== 'default_user' ? userId : '' };
  },

  _isOfCurrentVault(edit) {
    const { salt, userId } = this._currentVault();
    return (!edit.salt && !edit.userId) || (edit.salt && edit.salt === salt) || (edit.userId && edit.userId === userId);
  },

  _lockedEditId(kind, id) {
    return `locked-edit:${this._currentVault().salt}:${kind}:${id}`;
  },

  _inLockedEditsOrder(task) {
    const run = this._lockedEditsQueue.then(task);
    this._lockedEditsQueue = run.catch(() => {});
    return run;
  },

  async _getLockedEdit(kind, id) {
    const idb = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
    return (await idb?.getRecord?.('docs', this._lockedEditId(kind, id))) || null;
  },

  async _keepLockedEdit(kind, id, data) {
    const idb = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
    if (!idb?.putRecord) return;
    const json = JSON.stringify(data);
    await this._inLockedEditsOrder(async () => {
      const kept = await this._getLockedEdit(kind, id);
      const base = kept ? kept.base : this._lockedCopies.get(`${kind}:${id}`);
      if (!kept && base === json) return;
      await idb.putRecord('docs', {
        id: this._lockedEditId(kind, id), kind: 'locked-edit', ...this._currentVault(),
        docKind: kind, docId: id, base, data: JSON.parse(json), updatedAt: Date.now()
      });
    });
  },

  /** The todos that the list in memory is based on, if it was loaded before the vault was unlocked. */
  async readTodosFromBeforeUnlock() {
    if (this.isListUnloaded('todos')) return null;
    const kept = await this._getLockedEdit('todos', 'manifest');
    return kept ? kept.data : JSON.parse(this._lockedCopies.get('todos:manifest') || '[]');
  },

  async hasLockedEdits() {
    const idb = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
    return ((await idb?.getAllRecords?.('docs')) || []).some((record) => record?.kind === 'locked-edit');
  },

  /** True if this device holds changes that are not in the vault yet, also those of earlier sessions. */
  async hasUnsentEdits() {
    const sync = typeof window !== 'undefined' ? window.FirebaseSyncService : null;
    if (sync?.hasPendingCloudWrites?.() || await this.hasLockedEdits()) return true;
    const idb = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
    if (((await idb?.getPendingWAL?.()) || []).length > 0) return true;
    return Boolean(await idb?.hasUnsentEditsOfOtherAccounts?.());
  },

  /**
   * Call after unlocking, before the lists are loaded again. Resolves to true if edits were sent.
   */
  async sendLockedEdits() {
    const sync = typeof window !== 'undefined' ? window.FirebaseSyncService : null;
    const idb = typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
    if (!idb?.getAllRecords || this.getStorageEngine() !== 'firebase' || this._isVaultLocked()) return false;
    if (this._syncQueue.size > 0) await this._processSyncQueue();

    return await this._inLockedEditsOrder(async () => {
      const edits = (await idb.getAllRecords('docs') || [])
        .filter((record) => record?.kind === 'locked-edit' && this._isOfCurrentVault(record));
      const list = edits.find((edit) => edit.docKind === 'notes');
      const listById = new Map((list?.data || []).map((entry) => [entry.id, entry]));
      const noteEdits = edits.filter((edit) => edit.docKind === 'note');
      const otherEdits = edits.filter((edit) => edit !== list && edit.docKind !== 'note');
      let hasSent = false;
      const send = async (edit, action) => {
        try {
          if (await action() === false) return; // the vault does not take changes now
        } catch (e) {
          console.warn(`StorageAPI: an edit of ${edit.docKind} is sent to the vault later`, e);
          return;
        }
        this._lockedCopies.set(`${edit.docKind}:${edit.docId}`, JSON.stringify(edit.data));
        await idb.deleteRecord('docs', edit.id);
        hasSent = true;
      };

      for (const edit of noteEdits) {
        await send(edit, () => this._sendLockedNote(sync, edit, listById.get(edit.docId)));
      }
      if (list) await send(list, () => this._sendLockedNoteDetails(sync, list));
      for (const edit of otherEdits) {
        await send(edit, async () => {
          const stored = await sync.getDoc(edit.docKind, edit.docId);
          const base = edit.base === undefined ? undefined : JSON.parse(edit.base);
          const merged = edit.docId === 'proposals' ? mergeProposals(stored, edit.data) : mergeEdits(base, edit.data, stored);
          if (JSON.stringify(merged) === JSON.stringify(stored)) return true;
          return await sync.putDoc(edit.docKind, edit.docId, merged);
        });
      }
      return hasSent;
    });
  },

  async _sendLockedNote(sync, { docId, data }, listEntry) {
    if (data.action === 'delete') return await sync.deleteNote(docId);
    // The vault's text may come from another device, so it stays in the note's history.
    const stored = await sync.getNote(docId);
    const storedHtml = String(stored?.contentHtml || stored?.html || '').trim();
    if (storedHtml && storedHtml !== String(data.content || '').trim()) {
      await this.saveSnapshot(data.path || `notes/${docId}.html`, storedHtml, 'conflict-declined-remote');
    }
    const inVault = (sync.getManifest() || []).find((entry) => entry.id === docId);
    const details = inVault || (listEntry && this._noteDetails(listEntry)) || {};
    return await sync.queueSyncNote({
      ...details, ...data.meta, id: docId, path: data.path, contentHtml: data.content,
      title: data.meta?.title || listEntry?.title || details.title, updatedAt: Date.now()
    });
  },

  _noteDetails(entry) {
    const { title, workstream, date } = entry;
    return {
      title, tags: this._getManifestItemTags(entry), workstream: workstream || '', date: date || '',
      pinned: !!entry.pinned, archived: !!entry.archived, favorite: !!entry.favorite
    };
  },

  async _sendLockedNoteDetails(sync, { base, data }) {
    const before = new Map((base ? JSON.parse(base) : []).map((entry) => [entry.id, this._noteDetails(entry)]));
    for (const entry of data) {
      const old = before.get(entry.id);
      if (!old) continue; // a new note is sent with its text
      const changed = Object.entries(this._noteDetails(entry))
        .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key]));
      if (changed.length > 0) await sync.updateNoteMetadata(entry.id, Object.fromEntries(changed), 5000);
    }
    return true;
  },

  async readNotesManifest() {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const manifestList = window.FirebaseSyncService.getManifest();
      if (manifestList && (manifestList.length > 0 || (window.FirebaseSyncService.state.localCache && window.FirebaseSyncService.state.localCache.size === 0))) {
        this._seedLastManifestMap(manifestList);
        return manifestList;
      }
      const firebaseNotes = await window.FirebaseSyncService.getAllNotes();
      const mapped = (firebaseNotes || []).map(n => ({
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
      this._seedLastManifestMap(mapped);
      return mapped;
    }
    if (this._isVaultLocked()) {
      const kept = await this._getLockedEdit('notes', 'manifest');
      if (kept) return kept.data;
    }
    const diskManifest = await this._readJSON('notes/manifest.json', null);
    let resolvedManifest = Array.isArray(diskManifest) ? diskManifest : null;

    // Reconcile Tier-1 IndexedDB manifest snapshot if disk write was interrupted before reload
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.getMeta === 'function') {
      try {
        const tier1Manifest = await idb.getMeta('notes_manifest_cache');
        if (Array.isArray(tier1Manifest) && tier1Manifest.length > 0) {
          if (!resolvedManifest && this.getStorageEngine() === 'firebase') {
            resolvedManifest = tier1Manifest;
          } else {
            // The snapshot can be another folder's, so only take notes that exist in this one.
            resolvedManifest = resolvedManifest || [];
            const byKey = new Map();
            for (const entry of resolvedManifest) {
              const key = entry?.path || entry?.id;
              if (key) byKey.set(key, entry);
            }
            for (const cachedEntry of tier1Manifest) {
              const key = cachedEntry?.path || cachedEntry?.id;
              if (key && !byKey.has(key) && cachedEntry?.path) {
                const contentExists = this._noteCache.has(cachedEntry.path) || await fileExists(cachedEntry.path);
                if (contentExists) {
                  resolvedManifest.push(cachedEntry);
                  byKey.set(key, cachedEntry);
                }
              }
            }
          }
        }
      } catch (e) {}
    }

    // Fallback to emergency recovery snapshots in .history/notes_manifest.json/ if missing or corrupt
    if (!resolvedManifest || resolvedManifest.length === 0) {
      try {
        const snaps = await this.listSnapshots('notes/manifest.json');
        if (Array.isArray(snaps) && snaps.length > 0) {
          const snapRaw = await this.getSnapshotContent('notes/manifest.json', snaps[0].id);
          if (snapRaw && typeof snapRaw === 'string') {
            const parsed = JSON.parse(snapRaw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              resolvedManifest = parsed;
              if (idb && typeof idb.saveMeta === 'function') {
                idb.saveMeta('notes_manifest_cache', resolvedManifest).catch(() => {});
              }
            }
          }
        }
      } catch (snapErr) {}
    }

    resolvedManifest = resolvedManifest || [];
    if (!Array.isArray(diskManifest)) {
      const index = typeof metadataBuffer !== 'undefined' && Array.isArray(metadataBuffer) ? metadataBuffer : [];
      for (const filePath of this._unreadableFiles.keys()) {
        if (filePath.startsWith('notes/')) {
          this._useInsteadOfUnreadable(filePath, resolvedManifest.length > 0 ? resolvedManifest : index);
        }
      }
    }
    this._seedLastManifestMap(resolvedManifest);
    return resolvedManifest;
  },

  async writeNotesManifest(manifest) {
    if (this.isListSaveBlocked('notes')) return await this._keepBlockedSave('notes', manifest);
    if (this._isVaultLocked()) await this._keepLockedEdit('notes', 'manifest', manifest);
    // 1. Persist Tier-1 manifest snapshot to VaultIDBStorage immediately
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.saveMeta === 'function' && Array.isArray(manifest)) {
      try {
        await idb.saveMeta('notes_manifest_cache', manifest);
      } catch (e) {}
    }

    if (this.getStorageEngine() !== 'firebase') {
      await this.writeDocEntity('notes', 'manifest', 'notes/manifest.json', manifest);
    }

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked && Array.isArray(manifest)) {
      if (!this._lastManifestMap) this._lastManifestMap = new Map();
      const changedTasks = [];
      for (const item of manifest) {
        if (!item) continue;
        const noteId = item.id || (item.path ? item.path.replace(/^notes\//, '').replace(/\.html$/, '') : null);
        if (!noteId) continue;

        const resolvedTags = this._getManifestItemTags(item);
        // Delta check: skip notes whose metadata has not changed to avoid O(N) crypto freeze
        const metaHash = this._getManifestMetaHash(item);
        if (this._lastManifestMap.get(noteId) === metaHash) {
          continue;
        }
        this._lastManifestMap.set(noteId, metaHash);

        if (typeof window.FirebaseSyncService._updateManifestCache === 'function') {
          window.FirebaseSyncService._updateManifestCache(noteId, {
            ...item,
            tags: resolvedTags
          });
        }

        if (typeof window.FirebaseSyncService.updateNoteMetadata === 'function') {
          changedTasks.push({ noteId, item, resolvedTags });
        }
      }

      const BATCH_SIZE = 8;
      for (let i = 0; i < changedTasks.length; i += BATCH_SIZE) {
        const batch = changedTasks.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(({ noteId, item, resolvedTags }) =>
          window.FirebaseSyncService.updateNoteMetadata(noteId, {
            title: item.title,
            tags: resolvedTags,
            workstream: item.workstream,
            pinned: item.pinned,
            archived: item.archived,
            favorite: item.favorite,
            date: item.date
          }, 5000)
        ));
      }
    }
  },

  async writeNotesManifestJS(jsContent) {
    if (this.getStorageEngine() !== 'firebase' && !this.isListSaveBlocked('notes') && !this.isDataLost('notes/manifest.json')) {
      try {
        await writeFile('notes/manifest.js', jsContent);
      } catch (e) {
        console.warn('Failed to write notes/manifest.js', e);
      }
    }
  },

  // ── Generic Document Entity Helpers ──
  async readDocEntity(docKind, docId, localFile, fallback = null) {
    const queueKey = `doc:${docKind}:${docId}`;

    // 0. Check in-flight sync queue (Staged Source Model)
    const inFlight = this._syncQueue.get(queueKey);
    if (inFlight && !this._wasQueuedBeforeUnlock(inFlight)) {
      if (inFlight.action === 'save' && inFlight.payload !== undefined) {
        return inFlight.payload;
      }
      if (inFlight.action === 'delete') {
        return fallback;
      }
    }
    if (this._isVaultLocked()) {
      const result = (await this._getLockedEdit(docKind, docId))?.data ?? await this._readStoredDoc(docKind, docId, localFile, fallback);
      if (this._isVaultLocked() && result !== undefined) this._lockedCopies.set(`${docKind}:${docId}`, JSON.stringify(result));
      return result;
    }
    return await this._readStoredDoc(docKind, docId, localFile, fallback);
  },

  async _readStoredDoc(docKind, docId, localFile, fallback) {
    const workspace = this._copyOwner(docKind);

    // 1. Check IndexedDB Persistent Layer (fast local)
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    let idbResult = null;
    if (idb && typeof idb.getRecord === 'function') {
      try {
        const found = await idb.getRecord('docs', `${docKind}:${docId}`) || await idb.getRecord('docs', docId);
        const isOtherFolder = this.getStorageEngine() !== 'firebase' && found?.workspace && found.workspace !== workspace;
        if (found && found.data !== undefined && !isOtherFolder) {
          idbResult = found.data;
        }
      } catch (e) {}
    }

    // 2. Check active connector
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      try {
        const doc = await window.FirebaseSyncService.getDoc(docKind, docId);
        if (doc !== null && doc !== undefined) {
          if (idb && typeof idb.putRecord === 'function') {
            idb.putRecord('docs', { id: `${docKind}:${docId}`, kind: docKind, docId, data: doc, workspace, updatedAt: Date.now() }).catch(() => {});
          }
          return doc;
        }
      } catch (fbErr) {
        console.warn(`[StorageAPI] readDocEntity Firebase getDoc(${docKind}, ${docId}) warning:`, fbErr);
      }
      if (idbResult !== null) return idbResult;
    } else {
      // Local filesystem connector
      try {
        const localRes = await this._readJSON(localFile, null);
        if (localRes !== null && localRes !== undefined) {
          if (idb && typeof idb.putRecord === 'function') {
            idb.putRecord('docs', { id: `${docKind}:${docId}`, kind: docKind, docId, data: localRes, workspace, updatedAt: Date.now() }).catch(() => {});
          }
          return localRes;
        }
      } catch (e) {
        if (e?.name === 'NotAllowedError') {
          const errInfo = this.classifyConnectorError(e);
          this.setConnectorStatus('error', errInfo);
          this.notifyConnectorError(errInfo);
        }
      }
    }

    if (idbResult !== null && (hasEntries(idbResult) || !this._unreadableFiles.has(localFile))) {
      this._useInsteadOfUnreadable(localFile, idbResult);
      return idbResult;
    }

    // 3. Emergency snapshot recovery from .history/<key>/
    if (localFile) {
      try {
        const snaps = await this.listSnapshots(localFile);
        if (Array.isArray(snaps) && snaps.length > 0) {
          const snapRaw = await this.getSnapshotContent(localFile, snaps[0].id);
          if (snapRaw && typeof snapRaw === 'string') {
            try {
              const recovered = JSON.parse(snapRaw);
              if (recovered !== null && recovered !== undefined) {
                if (idb && typeof idb.putRecord === 'function') {
                  idb.putRecord('docs', { id: `${docKind}:${docId}`, kind: docKind, docId, data: recovered, workspace, updatedAt: Date.now() }).catch(() => {});
                }
                this._useInsteadOfUnreadable(localFile, recovered);
                return recovered;
              }
            } catch (parseErr) {}
          }
        }
      } catch (snapErr) {}
    }

    this._useInsteadOfUnreadable(localFile, null);
    return idbResult !== null ? idbResult : fallback;
  },

  async writeDocEntity(docKind, docId, localFile, payload) {
    // 1. Stage in sync queue immediately (0ms synchronous in-memory staging)
    const queueId = `doc:${docKind}:${docId}`;
    const content = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
    const syncItem = {
      id: queueId,
      path: localFile,
      action: 'save',
      isDoc: true,
      docKind,
      docId,
      payload,
      content,
      createdAt: Date.now()
    };
    this._enqueueSync(syncItem);

    // 2. Persist to Tier 1 (IndexedDB) immediately (< 5ms)
    await this._persistDocTier1(docKind, docId, payload);

    // 3. Dispatch to Connector Sync Queue
    const shouldEmit = await this._awaitSyncItem(syncItem, { operation: 'writeDocEntity', ignoreMissingRoot: true });
    if (!shouldEmit) return;

    this.emit('storage:change', { entity: 'docs', kind: docKind, id: docId, action: 'save' });
  },

  async deleteDocEntity(docKind, docId, localFile) {
    // 1. Stage deletion in sync queue immediately (0ms synchronous in-memory staging)
    const queueId = `doc:${docKind}:${docId}`;
    const syncItem = {
      id: queueId,
      path: localFile,
      action: 'delete',
      isDoc: true,
      docKind,
      docId,
      createdAt: Date.now()
    };
    this._enqueueSync(syncItem);

    // 2. Delete from Tier 1 (IndexedDB) immediately
    await this._deleteDocTier1(docKind, docId);

    // 3. Process sync queue
    const shouldEmit = await this._awaitSyncItem(syncItem, { operation: 'deleteDocEntity', ignoreMissingRoot: true });
    if (!shouldEmit) return;

    this.emit('storage:change', { entity: 'docs', kind: docKind, id: docId, action: 'delete' });
  },

  async hasDocEntity(docKind, docId, localFile) {
    const queueKey = `doc:${docKind}:${docId}`;
    const inFlight = this._syncQueue.get(queueKey);
    if (inFlight && !this._wasQueuedBeforeUnlock(inFlight)) {
      if (inFlight.action === 'save') return true;
      if (inFlight.action === 'delete') return false;
    }
    if (this._isVaultLocked() && await this._getLockedEdit(docKind, docId)) return true;
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const doc = await window.FirebaseSyncService.getDoc(docKind, docId);
      return doc !== null && doc !== undefined;
    }
    return await fileExists(localFile);
  },

  // ── Todos Manifest ──
  async readTodosManifest() {
    const todos = await this.readDocEntity('todos', 'manifest', 'todos/manifest.json', []);
    return Array.isArray(todos) ? todos : [];
  },

  async writeTodosManifest(todosManifest) {
    if (this.isListSaveBlocked('todos')) return await this._keepBlockedSave('todos', todosManifest);
    await this.writeDocEntity('todos', 'manifest', 'todos/manifest.json', todosManifest);
  },

  async hasTodosManifest() {
    return await this.hasDocEntity('todos', 'manifest', 'todos/manifest.json');
  },

  // ── Planner Events ──
  async readPlanner() {
    return await this.readDocEntity('planner', 'events', 'planner.json', null);
  },

  async writePlanner(plannerData) {
    if (this.isListSaveBlocked('planner')) return await this._keepBlockedSave('planner', plannerData);
    await this.writeDocEntity('planner', 'events', 'planner.json', plannerData);
  },

  async hasPlanner() {
    return await this.hasDocEntity('planner', 'events', 'planner.json');
  },

  // ── Planner Proposals (External Agent Proposed Events & Subscribed Feeds) ──
  // External agents add to the file at any time, also while the vault is in use. So entries are only
  // ever added or marked as processed, and each write starts from what the file has at that moment.
  _proposalsQueue: Promise.resolve(),

  async readPlannerProposals() {
    await this._proposalsQueue;
    const { proposals, isNewForVault } = await this._readPlannerProposals();
    if (isNewForVault) {
      // An agent added them to the folder: send them to the other devices now.
      this.writePlannerProposals(proposals).catch((e) => console.warn('Could not send new proposals to the vault:', e));
    }
    return proposals;
  },

  /** Changes that could not be written to an unreadable file. They also survive a restart. */
  _unsentProposalsId(workspace = this._workspaceKey()) {
    return `unsent-proposals:${workspace}`;
  },

  _idb() {
    return typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null;
  },

  async _readPlannerProposals() {
    const load = this.startLoad();
    const { data: file } = await this._tryReadJSON('planner-proposals.json');
    const hasFile = isProposalsData(file);
    if (hasFile && !this.isWorkspaceLeft(load)) {
      await this._persistDocTier1('planner', 'proposals', file).catch(() => {});
    }
    const isUnsaved = this._syncQueue.has('doc:planner:proposals');
    const isInCloud = this.getStorageEngine() === 'firebase';
    let copy = null;
    if (isInCloud && !isUnsaved && !this._isVaultLocked()) {
      copy = await window.FirebaseSyncService.getDoc('planner', 'proposals');
    } else if (!isInCloud && !isUnsaved && hasFile) {
      copy = (await this._idb()?.getRecord('docs', this._unsentProposalsId()).catch(() => null))?.data;
    } else if (isInCloud || isUnsaved || !hasFile) {
      copy = await this.readDocEntity('planner', 'proposals', 'planner-proposals.json', null);
    }
    const proposals = mergeProposals(hasFile ? file : null, copy);
    // Without a cloud copy it may just not have arrived yet, so nothing is sent then.
    const isNewForVault = isInCloud && !isUnsaved && !this._isVaultLocked() && hasFile && isProposalsData(copy)
      && hasProposalNews(proposals, copy);
    return { proposals, isNewForVault };
  },

  /** Adds new proposals and drafts, and marks processed ones. Everything else that is stored stays as it is. */
  async writePlannerProposals(changes) {
    const load = this.startLoad();
    const run = this._proposalsQueue.then(async () => {
      const merged = mergeProposals((await this._readPlannerProposals()).proposals, changes);
      if (this.isWorkspaceLeft(load)) return;
      await this.writeDocEntity('planner', 'proposals', 'planner-proposals.json', merged);
    });
    this._proposalsQueue = run.catch(() => {});
    return await run;
  },

  /** Throws if the file cannot be read now, for example because an agent is writing it. */
  async writeProposalsFile(proposals) {
    const now = await this._tryReadJSON('planner-proposals.json');
    if (!now.missing && !isProposalsData(now.data)) {
      throw now.error || new Error('planner-proposals.json is not valid JSON');
    }
    const content = JSON.stringify(mergeProposals(now.data, proposals), null, 2);
    if (now.missing || content !== JSON.stringify(now.data, null, 2)) await writeFile('planner-proposals.json', content);
  },

  async hasPlannerProposals() {
    // The file counts in the cloud too: the app creates an empty one if there are no proposals.
    try {
      if (await fileExists('planner-proposals.json')) return true;
    } catch {}
    return await this.hasDocEntity('planner', 'proposals', 'planner-proposals.json');
  },

  // ── Colleagues ──
  async readColleagues() {
    return await this.readDocEntity('colleagues', 'database', 'colleagues.json', null);
  },

  async writeColleagues(colleaguesDb) {
    if (this.isListSaveBlocked('colleagues')) return await this._keepBlockedSave('colleagues', colleaguesDb);
    await this.writeDocEntity('colleagues', 'database', 'colleagues.json', colleaguesDb);
  },

  async hasColleagues() {
    return await this.hasDocEntity('colleagues', 'database', 'colleagues.json');
  },

  async readColleaguesMigration() {
    return await this.readDocEntity('colleagues', 'migration_v1_done', '.secretary/colleagues-migration-v1.done', null);
  },

  async writeColleaguesMigration(data) {
    await this.writeDocEntity('colleagues', 'migration_v1_done', '.secretary/colleagues-migration-v1.done', data);
  },

  async hasColleaguesMigration() {
    return await this.hasDocEntity('colleagues', 'migration_v1_done', '.secretary/colleagues-migration-v1.done');
  },

  // ── Settings ──
  // They describe this device or its connection to the vault, so other devices must not take them over.
  _DEVICE_SETTINGS: ['folder', 'folderInitialized', 'storageEngine', 'vaultId', 'vaultMeta', 'vaultOwner'],

  _sanitizeSettingsForCloud(settings) {
    if (!settings || typeof settings !== 'object') return {};
    const cloned = JSON.parse(JSON.stringify(settings));
    this._DEVICE_SETTINGS.forEach((key) => delete cloned[key]);
    delete cloned.apiKey;
    delete cloned.llmApiKey;
    delete cloned.rememberPassphrase;
    delete cloned.windowState;
    if (cloned.ai && typeof cloned.ai === 'object') {
      delete cloned.ai.apiKey;
    }
    return cloned;
  },

  async _hydrateSecureSecrets(settings) {
    if (!settings || typeof settings !== 'object') return;
    if (typeof window !== 'undefined' && getElectronApi()?.secureSecrets?.isAvailable) {
      try {
        const isAvail = await getElectronApi().secureSecrets.isAvailable();
        if (isAvail) {
          const storedKey = await getElectronApi().secureSecrets.get('ai.apiKey');
          if (storedKey) {
            settings.ai = settings.ai || {};
            settings.ai.apiKey = storedKey;
          }
        }
      } catch (e) {
        console.warn('Could not hydrate secrets from OS keychain:', e);
      }
    }
  },

  async readSettings(path) {
    const filePath = path || 'secretary-settings.json';
    let local = await this._readJSON(filePath, null);
    if (!local) {
      const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
      if (idb && typeof idb.getRecord === 'function') {
        try {
          const rec = await idb.getRecord('docs', 'settings:config');
          const isOtherFolder = this.getStorageEngine() !== 'firebase' && rec?.workspace && rec.workspace !== this._workspaceKey();
          if (rec && rec.data && !isOtherFolder) local = rec.data;
        } catch (_e) {}
      }
      this._useInsteadOfUnreadable(filePath, local);
    }
    local = local || {};

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      try {
        const cloudSettings = await window.FirebaseSyncService.getDoc('settings', 'config');
        if (cloudSettings && typeof cloudSettings === 'object') {
          const localAi = (local && local.ai) || {};
          const cloudAi = (cloudSettings && cloudSettings.ai) || {};
          const merged = {
            ...local,
            ...cloudSettings,
            ui: { ...(local.ui || {}), ...(cloudSettings.ui || {}) },
            ai: {
              ...cloudAi,
              ...localAi // Preserves local API keys and endpoints
            }
          };
          // Vaults written by earlier versions still contain them
          this._DEVICE_SETTINGS.forEach((key) => {
            if (key in local) merged[key] = local[key];
            else delete merged[key];
          });
          await this._hydrateSecureSecrets(merged);
          return merged;
        }
      } catch (e) {
        console.warn('Failed reading cloud settings:', e);
      }
    }
    if (local && Object.keys(local).length > 0) {
      await this._hydrateSecureSecrets(local);
      return local;
    }
    return null;
  },

  async writeSettings(settings) {
    let settingsToWrite = settings;
    if (typeof window !== 'undefined' && getElectronApi()?.secureSecrets?.isAvailable) {
      try {
        const isAvail = await getElectronApi().secureSecrets.isAvailable();
        if (isAvail) {
          const aiKey = settings.ai?.apiKey;
          if (aiKey && aiKey !== '[SECURED_IN_OS_KEYCHAIN]') {
            await getElectronApi().secureSecrets.save('ai.apiKey', aiKey);
          } else if (aiKey === '') {
            await getElectronApi().secureSecrets.clear('ai.apiKey');
          }
          const cloned = JSON.parse(JSON.stringify(settings));
          if (cloned.ai) {
            cloned.ai.apiKey = aiKey ? '[SECURED_IN_OS_KEYCHAIN]' : '';
          }
          settingsToWrite = cloned;
        }
      } catch (e) {
        console.warn('Could not securely store secret key via OS keychain:', e);
      }
    }

    await this.writeDocEntity('settings', 'config', 'secretary-settings.json', settingsToWrite);
  },

  async hasSettings(path) {
    return await this.hasDocEntity('settings', 'config', path || 'secretary-settings.json');
  },

  // ── Note / Todo Content (HTML or MD) & Cache ──
  _noteCache: new Map(),

  // ── Unique Connector Sync Queue ──
  _syncQueue: new Map(), // cleanId -> { id, path, action: 'save'|'delete', content?, meta?, createdAt, revId?, abortController?, superseded? }
  _syncRevCounter: 0,
  _isProcessingSyncQueue: false,
  _activeSyncQueuePromise: null,
  _syncRetryTimer: null,
  _syncRetryCount: 0,

  _enqueueSync(item) {
    if (!item || !item.id) return;
    const existing = this._syncQueue.get(item.id);
    if (existing && existing !== item) {
      existing.superseded = true;
      if (existing.abortController) {
        try {
          existing.abortController.abort();
        } catch (e) {}
      }
    }
    item.vaultLocked = this._isVaultLocked();
    item.workspace = this._workspaceKey();
    this._syncRevCounter = (this._syncRevCounter || 0) + 1;
    item.revId = this._syncRevCounter;
    item.abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this._syncQueue.set(item.id, item);
  },

  _wasQueuedBeforeUnlock(item) {
    return Boolean(item.vaultLocked) && !this._isVaultLocked();
  },

  getSyncQueue() {
    return Array.from(this._syncQueue.values());
  },

  clearSyncQueue() {
    this._syncQueue.clear();
    this._syncRetryCount = 0;
    if (this._syncRetryTimer) {
      clearTimeout(this._syncRetryTimer);
      this._syncRetryTimer = null;
    }
  },

  _scheduleSyncRetry() {
    if (this._syncRetryTimer) return;
    this._syncRetryCount = (this._syncRetryCount || 0) + 1;
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s max
    const delays = [1000, 2000, 4000, 8000, 16000, 32000];
    const delayMs = delays[Math.min(this._syncRetryCount - 1, delays.length - 1)];
    this._syncRetryTimer = setTimeout(() => {
      this._syncRetryTimer = null;
      if (this._syncQueue.size > 0) {
        this._processSyncQueue().catch(() => {});
      }
    }, delayMs);
  },

  async _processSyncQueue() {
    if (this._isProcessingSyncQueue) {
      return this._activeSyncQueuePromise;
    }
    if (this._syncQueue.size === 0) {
      this.setConnectorStatus('synced');
      return;
    }

    this._isProcessingSyncQueue = true;
    this._activeSyncQueuePromise = (async () => {
      try {
        this.setConnectorStatus('syncing');

        const failedKeysInThisRun = new Set();
        while (this._syncQueue.size > 0) {
          const keys = Array.from(this._syncQueue.keys()).filter(k => !failedKeysInThisRun.has(k));
          if (keys.length === 0) break;
          let processedCount = 0;

          for (const key of keys) {
            const item = this._syncQueue.get(key);
            if (!item) continue;
            // Kept until its file is readable again, so it can outlast its workspace (see _unsentProposalsId)
            const isOfLeftWorkspace = item.path === 'planner-proposals.json' && item.workspace !== this._workspaceKey();
            if (item.superseded || isOfLeftWorkspace) {
              if (this._syncQueue.get(key) === item) {
                this._syncQueue.delete(key);
              }
              continue;
            }

            let itemTimer = null;
            try {
              await Promise.race([
                (async () => {
              if (item.action === 'save') {
                if (item.isDoc) {
                  const isProposals = item.path === 'planner-proposals.json';
                  const writeToFile = () => (isProposals
                    ? this.writeProposalsFile(item.payload)
                    : this._writeDataFile(item.path, item.payload, item.content));
                  if (this.getStorageEngine() !== 'firebase') {
                    await writeToFile();
                    if (isProposals) await this._idb()?.deleteRecord('docs', this._unsentProposalsId(item.workspace)).catch(() => {});
                  } else {
                    const isSettings = item.docKind === 'settings';
                    if (!isSettings && (item.vaultLocked || this._isVaultLocked())) {
                      const isEmptyDefault = isProposals && !hasEntries(item.payload);
                      if (!isEmptyDefault) await this._keepLockedEdit(item.docKind, item.docId, item.payload);
                    } else if (window.FirebaseSyncService?.state?.isUnlocked) {
                      const cloudPayload = (item.docKind === 'settings' && item.docId === 'config')
                        ? this._sanitizeSettingsForCloud(item.payload)
                        : item.payload;
                      await window.FirebaseSyncService.putDoc(item.docKind, item.docId, cloudPayload);
                    }
                    if (isSettings || isProposals) {
                      try {
                        await writeToFile();
                      } catch (_fsErr) {}
                    }
                  }
                } else {
                  if (this.getStorageEngine() !== 'firebase') {
                    await writeFile(item.path, item.content, { signal: item.abortController?.signal });
                  } else if (item.vaultLocked || this._isVaultLocked()) {
                    await this._keepLockedEdit('note', item.id, { action: 'save', path: item.path, content: item.content, meta: item.meta });
                  } else {
                    const isDummy = (t, id) => !t || t === id || t === 'Untitled' || t === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(t) || /^note[-_]/.test(t);
                    let resolvedTitle = item.meta?.title;
                    if (isDummy(resolvedTitle, item.id) && item.content && typeof parseNoteHTML === 'function') {
                      try {
                        const parsed = parseNoteHTML(item.content);
                        if (parsed.title && !isDummy(parsed.title, item.id)) {
                          resolvedTitle = parsed.title;
                        }
                      } catch (e) {}
                    }
                    await window.FirebaseSyncService.queueSyncNote({
                      id: item.id,
                      path: item.path,
                      contentHtml: item.content,
                      title: resolvedTitle || item.meta?.title || item.id,
                      date: item.meta?.date,
                      tags: item.meta?.tags,
                      workstream: item.meta?.workstream,
                      pinned: item.meta?.pinned,
                      archived: item.meta?.archived,
                      favorite: item.meta?.favorite,
                      updatedAt: Date.now()
                    });
                  }
                }
              } else if (item.action === 'delete') {
                if (item.isDoc) {
                  if (this.getStorageEngine() !== 'firebase') {
                    try {
                      await deleteFile(item.path);
                    } catch (delErr) {
                      if (delErr?.name !== 'NotFoundError' && !delErr?.message?.includes('File not found')) {
                        throw delErr;
                      }
                    }
                  }
                  if (this._isVaultLocked()) {
                    const kept = await this._getLockedEdit(item.docKind, item.docId);
                    if (kept) await VaultIDBStorage.deleteRecord('docs', kept.id);
                  }
                  if (typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
                    await window.FirebaseSyncService.deleteDoc(item.docKind, item.docId);
                  }
                } else {
                  if (this.getStorageEngine() !== 'firebase') {
                    try {
                      await deleteFile(item.path);
                    } catch (delErr) {
                      if (delErr?.name !== 'NotFoundError' && !delErr?.message?.includes('File not found')) {
                        throw delErr;
                      }
                    }
                  }
                  if (this.getStorageEngine() === 'firebase' && (item.vaultLocked || this._isVaultLocked())) {
                    await this._keepLockedEdit('note', item.id, { action: 'delete' });
                  } else if (typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
                    await window.FirebaseSyncService.deleteNote(item.id);
                  }
                }
              }
                })(),
                new Promise((_, reject) => {
                  itemTimer = setTimeout(() => reject(new Error(`Timeout syncing item ${key}`)), 25000);
                })
              ]);
              if (itemTimer) { clearTimeout(itemTimer); itemTimer = null; }

              // Only delete from queue if not superseded by a newer autosave/delete while in-flight
              if (this._syncQueue.get(key) === item) {
                this._syncQueue.delete(key);
              }
              processedCount++;
            } catch (err) {
              if (itemTimer) { clearTimeout(itemTimer); itemTimer = null; }
              if (item.superseded || err?.name === 'AbortError' || item.abortController?.signal?.aborted) {
                // Safely discard superseded item without treating as failure
                if (this._syncQueue.get(key) === item) {
                  this._syncQueue.delete(key);
                }
                processedCount++;
                continue;
              }

              // In pure web mode without a connected folder handle loaded, disk writes cannot occur
              if (err?.message?.includes('No root folder handle loaded') || err?.message?.includes('FileSystemDirectoryHandle not available')) {
                if (this._syncQueue.get(key) === item) {
                  this._syncQueue.delete(key);
                }
                continue;
              }

              failedKeysInThisRun.add(key);
              item.retries = (item.retries || 0) + 1;
              item.error = err;

              // Automatic emergency historic point preservation:
              // If write failed (e.g. disk locked, EBUSY, permission error), archive the user's
              // work into .history/<key>/rev-<timestamp>.html so no data is ever lost.
              if (item.action === 'save' && item.content && item.retries <= 3) {
                try {
                  await this.saveSnapshot(item.path, item.content, 'save-failed');
                } catch (snapErr) {
                  console.warn('[StorageAPI] Failed to record emergency history snapshot:', snapErr);
                }
              }

              const errorInfo = this.classifyConnectorError(err);
              this.setConnectorStatus('error', errorInfo);
              // An agent may leave planner-proposals.json unreadable for long: keep trying, with three notices at most.
              const isProposals = item.path === 'planner-proposals.json';
              if (item.retries <= 3) this.notifyConnectorError(errorInfo);
              if (isProposals && item.retries === 1 && this.getStorageEngine() !== 'firebase') {
                await this._idb()?.putRecord('docs', {
                  id: this._unsentProposalsId(item.workspace), kind: 'unsent-proposals', data: item.payload, updatedAt: Date.now()
                }).catch(() => {});
              }
              if (item.retries >= 3 && !isProposals) {
                console.error(`[StorageAPI] Permanent failure for sync queue item ${key} after 3 attempts:`, err);
                if (this._syncQueue.get(key) === item) {
                  this._syncQueue.delete(key);
                }
              } else {
                console.warn(`[StorageAPI] Sync queue write failed for ${key} (attempt ${item.retries}/3):`, err);
                this._scheduleSyncRetry();
              }
            }
          }

          if (processedCount === 0) break;
        }

        if (this._syncQueue.size === 0) {
          this.setConnectorStatus('synced');
          this._syncRetryCount = 0;
          if (this._syncRetryTimer) {
            clearTimeout(this._syncRetryTimer);
            this._syncRetryTimer = null;
          }
        }
      } finally {
        this._isProcessingSyncQueue = false;
        this._activeSyncQueuePromise = null;
      }
    })();

    return this._activeSyncQueuePromise;
  },

  async _awaitSyncItem(syncItem, { operation = 'sync', ignoreMissingRoot = false } = {}) {
    let timeoutId = null;
    try {
      await Promise.race([
        this._processSyncQueue(),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Timeout processing sync queue')), 45000);
        })
      ]);
      if (syncItem.superseded) {
        return false;
      }
      if (syncItem.error) {
        const msg = syncItem.error?.message || '';
        const isMissingRoot = msg.includes('No root folder handle loaded') || msg.includes('FileSystemDirectoryHandle not available');
        if (!ignoreMissingRoot || !isMissingRoot) {
          throw syncItem.error;
        }
      }
      return true;
    } catch (e) {
      if (syncItem.superseded) {
        return false;
      }
      const msg = e?.message || '';
      const isMissingRoot = msg.includes('No root folder handle loaded') || msg.includes('FileSystemDirectoryHandle not available');
      if (ignoreMissingRoot && isMissingRoot) {
        return true;
      }
      console.warn(`[StorageAPI] ${operation} sync error:`, e);
      throw e;
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    }
  },

  clearNoteCache() {
    this._noteCache.clear();
    this.clearSyncQueue();
  },

  invalidateNoteCache(path) {
    if (path) {
      this._noteCache.delete(path);
    } else {
      this._noteCache.clear();
    }
  },

  NOTE_CACHE_LIMIT: 250,

  _setNoteCache(path, content) {
    if (!path || !this._noteCache) return;
    if (this._noteCache.has(path)) {
      this._noteCache.delete(path);
    }
    this._noteCache.set(path, content);
    const limit = this.NOTE_CACHE_LIMIT || 250;
    while (this._noteCache.size > limit) {
      const oldestKey = this._noteCache.keys().next().value;
      if (oldestKey === undefined || oldestKey === path) break;
      this._noteCache.delete(oldestKey);
    }
  },

  isRecentNoteEntry(entry, weeks = 4) {
    if (!entry || typeof entry !== 'object') return false;
    const days = Math.max(1, Number(weeks) || 4) * 7;
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const candidates = [entry.updatedAt, entry.modified, entry.date, entry.created];
    for (const val of candidates) {
      if (!val) continue;
      const ms = typeof val === 'number' ? val : Date.parse(String(val));
      if (!Number.isNaN(ms) && ms >= cutoffMs) return true;
    }
    return false;
  },

  getNoteFromCache(path) {
    if (!path) return null;
    if (!this._noteCache.has(path)) return null;
    const val = this._noteCache.get(path);
    // Refresh LRU order on hit
    this._noteCache.delete(path);
    this._noteCache.set(path, val);
    return val;
  },

  async preloadRecentNotes({ weeks = 4, maxNotes = 200, onProgress = null } = {}) {
    const all = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
    const recent = all
      .filter(item => item && item.path && this.isRecentNoteEntry(item, weeks))
      .slice(0, Math.max(1, Number(maxNotes) || 200));
    const total = recent.length;
    if (total === 0) {
      if (typeof onProgress === 'function') onProgress(0, 0, '');
      return { loaded: 0, total: 0 };
    }

    const CONCURRENCY = 8;
    let completed = 0;
    let loaded = 0;

    for (let i = 0; i < total; i += CONCURRENCY) {
      const chunk = recent.slice(i, i + CONCURRENCY);
      await Promise.all(chunk.map(async (item) => {
        try {
          if (item && item.path && !this._noteCache.has(item.path)) {
            const html = await Promise.race([
              this.readNoteContent(item.path),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Note read timeout')), 5000))
            ]);
            this._setNoteCache(item.path, html);
            loaded++;
          }
        } catch (e) {
          // File might not exist or error
        } finally {
          completed++;
          if (typeof onProgress === 'function') {
            onProgress(completed, total, item?.title || item?.path || '');
          }
        }
      }));
    }
    return { loaded, total };
  },

  async preloadAllNotes(onProgress = null) {
    const list = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
    const total = list.length;
    if (total === 0) {
      if (typeof onProgress === 'function') onProgress(0, 0, '');
      return;
    }

    const CONCURRENCY = 12;
    let completed = 0;

    for (let i = 0; i < total; i += CONCURRENCY) {
      const chunk = list.slice(i, i + CONCURRENCY);
      await Promise.all(chunk.map(async (item) => {
        try {
          if (item && item.path && !this._noteCache.has(item.path)) {
            const html = await Promise.race([
              this.readNoteContent(item.path),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Note read timeout')), 5000))
            ]);
            this._setNoteCache(item.path, html);
          }
        } catch (e) {
          // File might not exist or error
        } finally {
          completed++;
          if (typeof onProgress === 'function') {
            onProgress(completed, total, item?.title || item?.path || '');
          }
        }
      }));
    }
  },

  async readNoteContent(path) {
    if (!path) return '';

    // 1. Check RAM Cache (0ms)
    if (this._noteCache.has(path)) {
      return this.getNoteFromCache(path);
    }

    const cleanId = path.replace(/^notes\//, '').replace(/\.html$/, '');
    const workspace = this._copyOwner('note');

    // 2. Check IndexedDB Persistent Layer (fast local)
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.getNote === 'function') {
      try {
        const rec = await idb.getNote(cleanId) || await idb.getNote(path);
        // Another workspace can have a note with the same id, such as a daily note.
        const isOwn = (rec?.workspace || '') === workspace || (!rec?.workspace && this.getStorageEngine() === 'firebase');
        if (rec && rec.content && isOwn) {
          this._setNoteCache(path, rec.content);
          return rec.content;
        }
      } catch (e) {}
    }

    // 3. Check in-flight sync queue (Staged Source Model)
    const inFlight = this._syncQueue.get(cleanId);
    if (inFlight && inFlight.content && inFlight.action === 'save') {
      this._setNoteCache(path, inFlight.content);
      return inFlight.content;
    }

    // 4. Check Connector
    if (this.getStorageEngine() === 'firebase') {
      if (typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
        const noteId = window.FirebaseSyncService._normalizeId
          ? window.FirebaseSyncService._normalizeId(path)
          : cleanId;
        const firebaseNote = await window.FirebaseSyncService.getNote(noteId);
        if (firebaseNote) {
          const content = firebaseNote.contentHtml || firebaseNote.html || '';
          this._setNoteCache(path, content);
          if (idb && typeof idb.putNote === 'function') {
            idb.putNote(cleanId, { id: cleanId, path, content, ...firebaseNote, workspace }).catch(() => {});
          }
          return content;
        }
        if (window.FirebaseSyncService.isNoteUnreadable?.(noteId)) throw new Error(`Note cannot be decrypted: ${path}`);
      }
      try {
        const content = await readFile(path);
        if (content && typeof content === 'string') {
          this._setNoteCache(path, content);
          if (idb && typeof idb.putNote === 'function') {
            idb.putNote(cleanId, { id: cleanId, path, content, workspace }).catch(() => {});
          }
          return content;
        }
      } catch (e) {}
      return '';
    }

    // Local filesystem connector
    try {
      const content = await readFile(path);
      if (content && typeof content === 'string') {
        this._setNoteCache(path, content);
        if (idb && typeof idb.putNote === 'function') {
          idb.putNote(cleanId, { id: cleanId, path, content, workspace }).catch(() => {});
        }
        return content;
      }
    } catch (e) {
      if (e?.name === 'NotAllowedError') {
        const errInfo = this.classifyConnectorError(e);
        this.setConnectorStatus('error', errInfo);
        this.notifyConnectorError(errInfo);
      }
      // Check emergency snapshots in .history/ if canonical file read failed (e.g. file locked)
      try {
        const snaps = await this.listSnapshots(path);
        if (snaps && snaps.length > 0) {
          const snapContent = await this.getSnapshotContent(path, snaps[0].id);
          if (snapContent && typeof snapContent === 'string') {
            this._setNoteCache(path, snapContent);
            return snapContent;
          }
        }
      } catch (snapErr) {}
    }

    const err = new Error(`File not found: ${path}`);
    err.name = 'NotFoundError';
    throw err;
  },

  async writeNoteContent(path, content, meta = {}) {
    const cleanId = meta.id || path.replace(/^notes\//, '').replace(/\.html$/, '');

    // 1. First stage: Write to Tier 1 (RAM & IndexedDB) immediately
    await this._persistNoteTier1(cleanId, path, content, meta);

    // 2. Second stage: Dispatch to Unique Connector Sync Queue
    const syncItem = {
      id: cleanId,
      path,
      action: 'save',
      content,
      meta,
      createdAt: Date.now()
    };
    this._enqueueSync(syncItem);

    const shouldEmit = await this._awaitSyncItem(syncItem, { operation: 'writeNoteContent' });
    if (!shouldEmit) return;

    this.emit('storage:change', { entity: 'notes', id: cleanId, path, action: 'save' });
  },

  async deleteNoteContent(path, meta = {}) {
    const cleanId = meta.id || String(path || '').replace(/^notes\//, '').replace(/\.html$/, '');
    const targetPath = meta.path || (path && path.startsWith('notes/') ? path : (cleanId ? `notes/${cleanId}.html` : path));

    // 1. First stage: Delete from Tier 1 (RAM & IndexedDB) immediately
    await this._deleteNoteTier1(cleanId, targetPath);

    // 2. Second stage: Enqueue and sync deletion to disk or Firebase
    const syncItem = {
      id: cleanId,
      path: targetPath,
      action: 'delete',
      meta,
      createdAt: Date.now()
    };
    this._enqueueSync(syncItem);

    const shouldEmit = await this._awaitSyncItem(syncItem, { operation: 'deleteNoteContent' });
    if (!shouldEmit) return;

    this.emit('storage:change', { entity: 'notes', id: cleanId, path: targetPath, action: 'delete' });
  },

  // ── Trash Bin (.trash/) ──
  async listTrash() {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const list = await window.FirebaseSyncService.getDoc('trash', 'manifest');
      return Array.isArray(list) ? list : [];
    }
    return await this._readJSON('.trash/manifest.json', []);
  },

  async moveToTrash(path, meta = {}) {
    if (!path) return null;
    let content = meta.content || '';
    if (!content) {
      try {
        content = await this.readNoteContent(path);
      } catch (readErr) {
        console.warn('[StorageAPI] Note content read before trash failed, continuing with empty content:', path, readErr);
        content = '';
      }
    }
    const filename = String(path).replace(/\\/g, '/').split('/').pop() || 'note.html';
    
    let trashList = [];
    try {
      trashList = await this.listTrash();
      if (!Array.isArray(trashList)) trashList = [];
    } catch (e) {
      trashList = [];
    }
    let trashFilename = filename;
    let counter = 1;
    while (trashList.some(item => item && item.filename === trashFilename)) {
      counter++;
      const dotIdx = filename.lastIndexOf('.');
      if (dotIdx !== -1) {
        trashFilename = `${filename.slice(0, dotIdx)}_${counter}${filename.slice(dotIdx)}`;
      } else {
        trashFilename = `${filename}_${counter}`;
      }
    }

    const trashEntry = {
      filename: trashFilename,
      originalPath: path,
      title: meta.title || filename.replace(/\.html$/i, ''),
      deletedAt: new Date().toISOString()
    };
    trashList.unshift(trashEntry);

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      try {
        await window.FirebaseSyncService.putDoc('trash', 'manifest', trashList);
        await window.FirebaseSyncService.putDoc('trash', trashFilename, {
          ...trashEntry,
          content
        });
      } catch (fbErr) {
        console.warn('[StorageAPI] Firebase trash sync error:', fbErr);
      }
    } else {
      const trashPath = `.trash/${trashFilename}`;
      try {
        await writeFile(trashPath, content);
        await this._writeJSON('.trash/manifest.json', trashList);
      } catch (fsErr) {
        console.warn('[StorageAPI] Local filesystem trash write warning:', fsErr);
      }
    }

    try {
      await this.deleteNoteContent(path, meta);
    } catch (delErr) {
      console.warn('[StorageAPI] Note deletion from notes directory warning:', delErr);
    }
    return trashEntry;
  },

  async restoreFromTrash(trashFilename) {
    const trashList = await this.listTrash();
    const idx = trashList.findIndex(item => item.filename === trashFilename);
    if (idx === -1) {
      throw new Error(`Note not found in trash: ${trashFilename}`);
    }
    const entry = trashList[idx];
    let content = '';

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const trashDoc = await window.FirebaseSyncService.getDoc('trash', trashFilename);
      content = trashDoc?.content || '';
    } else {
      const trashPath = `.trash/${trashFilename}`;
      content = await readFile(trashPath);
    }

    let destinationPath = entry.originalPath || `notes/${trashFilename}`;
    if (await this.hasNoteContent(destinationPath)) {
      const parts = destinationPath.split('/');
      const destFilename = parts.pop();
      const destDir = parts.join('/');
      const dotIdx = destFilename.lastIndexOf('.');
      const base = dotIdx !== -1 ? destFilename.slice(0, dotIdx) : destFilename;
      const ext = dotIdx !== -1 ? destFilename.slice(dotIdx) : '';
      destinationPath = await uniqueFilePath(destDir, base, ext);
    }

    await this.writeNoteContent(destinationPath, content, { title: entry.title });

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      await window.FirebaseSyncService.deleteDoc('trash', trashFilename);
      trashList.splice(idx, 1);
      await window.FirebaseSyncService.putDoc('trash', 'manifest', trashList);
    } else {
      const trashPath = `.trash/${trashFilename}`;
      await deleteFile(trashPath);
      trashList.splice(idx, 1);
      await this._writeJSON('.trash/manifest.json', trashList);
    }

    return { path: destinationPath, content, title: entry.title };
  },

  async permanentDeleteFromTrash(trashFilename) {
    const trashList = await this.listTrash();
    const idx = trashList.findIndex(item => item.filename === trashFilename);
    if (idx !== -1) {
      trashList.splice(idx, 1);
    }

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      await window.FirebaseSyncService.deleteDoc('trash', trashFilename);
      await window.FirebaseSyncService.putDoc('trash', 'manifest', trashList);
    } else {
      if (idx !== -1) {
        await this._writeJSON('.trash/manifest.json', trashList);
      }
      await deleteFile(`.trash/${trashFilename}`);
    }
    return true;
  },

  async emptyTrash() {
    const trashList = await this.listTrash();
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      for (const item of trashList) {
        try {
          await window.FirebaseSyncService.deleteDoc('trash', item.filename);
        } catch (e) {}
      }
      await window.FirebaseSyncService.putDoc('trash', 'manifest', []);
    } else {
      for (const item of trashList) {
        try {
          await deleteFile(`.trash/${item.filename}`);
        } catch (e) {
          console.warn(`Failed to delete .trash/${item.filename}`, e);
        }
      }
      await this._writeJSON('.trash/manifest.json', []);
    }
    return true;
  },

  // ── Note Version History & Snapshots (.history/) ──
  _getHistoryKey(notePath) {
    const clean = String(notePath || '').trim().replace(/\\/g, '/');
    if (clean.startsWith('notes/') && clean.endsWith('.html')) {
      return clean.slice(6).replace(/[^a-zA-Z0-9._-]/g, '_');
    }
    return clean.replace(/[^a-zA-Z0-9._-]/g, '_');
  },

  async listSnapshots(notePath) {
    const key = this._getHistoryKey(notePath);
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const manifest = await window.FirebaseSyncService.getDoc('history', `${key}_manifest`);
      return Array.isArray(manifest) ? manifest : [];
    }
    const manifest = await this._readJSON(`.history/${key}/manifest.json`, []);
    return Array.isArray(manifest) ? manifest : [];
  },

  async saveSnapshot(notePath, content, reason = 'manual') {
    if (!notePath || content === undefined || content === null) return null;
    const key = this._getHistoryKey(notePath);
    const manifest = await this.listSnapshots(notePath);

    const snapshotId = 'rev-' + Date.now();
    const payloadStr = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
    const meta = {
      id: snapshotId,
      timestamp: Date.now(),
      dateStr: new Date().toISOString(),
      reason: reason || 'manual',
      size: payloadStr.length
    };

    manifest.unshift(meta);

    // Keep up to 20 revisions
    if (manifest.length > 20) {
      const removed = manifest.splice(20);
      if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
        for (const old of removed) {
          try { await window.FirebaseSyncService.deleteDoc('history', `${key}_${old.id}`); } catch (e) {}
        }
      } else {
        for (const old of removed) {
          try { await deleteFile(`.history/${key}/${old.id}.html`); } catch (e) {}
          try { await deleteFile(`.history/${key}/${old.id}.json`); } catch (e) {}
        }
      }
    }

    const isJson = String(notePath).endsWith('.json');
    const ext = isJson ? '.json' : '.html';

    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      await window.FirebaseSyncService.putDoc('history', `${key}_${snapshotId}`, { id: snapshotId, content: payloadStr, meta });
      await window.FirebaseSyncService.putDoc('history', `${key}_manifest`, manifest);
    } else {
      const filePath = `.history/${key}/${snapshotId}${ext}`;
      await writeFile(filePath, payloadStr);
      await this._writeJSON(`.history/${key}/manifest.json`, manifest);
    }

    return meta;
  },

  async getSnapshotContent(notePath, snapshotId) {
    const key = this._getHistoryKey(notePath);
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const doc = await window.FirebaseSyncService.getDoc('history', `${key}_${snapshotId}`);
      return doc?.content !== undefined ? doc.content : null;
    }
    const isJson = String(notePath).endsWith('.json');
    const primaryExt = isJson ? '.json' : '.html';
    const fallbackExt = isJson ? '.html' : '.json';
    try {
      return await readFile(`.history/${key}/${snapshotId}${primaryExt}`);
    } catch (err) {
      try {
        return await readFile(`.history/${key}/${snapshotId}${fallbackExt}`);
      } catch (err2) {
        return null;
      }
    }
  },

  async restoreSnapshot(notePath, snapshotId) {
    const content = await this.getSnapshotContent(notePath, snapshotId);
    if (content === null || content === undefined) {
      throw new Error('Snapshot not found');
    }

    const isJson = String(notePath).endsWith('.json');

    // Auto-save pre-rollback snapshot of current note or document
    try {
      let current = null;
      if (isJson) {
        current = await readFile(notePath);
      } else {
        current = await this.readNoteContent(notePath);
      }
      if (current) {
        await this.saveSnapshot(notePath, current, 'pre-rollback');
      }
    } catch (e) {}

    if (isJson) {
      let parsed = content;
      try {
        parsed = JSON.parse(content);
      } catch (e) {}
      const parts = String(notePath).replace(/\\/g, '/').split('/');
      const fileName = parts.pop();
      const docKind = parts[0] || fileName.replace(/\.json$/, '');
      const docId = fileName.replace(/\.json$/, '');
      await this.writeDocEntity(docKind, docId, notePath, parsed);
    } else {
      await this.writeNoteContent(notePath, content);
    }
    return content;
  },

  async hasNoteContent(path) {
    if (!path) return false;
    if (this._noteCache.has(path)) return true;
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const noteId = window.FirebaseSyncService._normalizeId
        ? window.FirebaseSyncService._normalizeId(path)
        : path.replace(/^notes\//, '').replace(/\.html$/, '');
      if (typeof window.FirebaseSyncService.hasNote === 'function') {
        return await window.FirebaseSyncService.hasNote(noteId);
      }
      const n = await window.FirebaseSyncService.getNote(noteId);
      return !!n;
    }
    return await fileExists(path);
  },

  // ── Todos Index ──
  async writeTodosIndex(html) {
    if (this.getStorageEngine() !== 'firebase') {
      await writeFile('todos/index.html', html);
    }
  },

  // ── Metadata Buffer & Sharding ──
  async readMetadataBuffer() {
    if (this.getStorageEngine() === 'firebase') return null;
    return await this._readJSON('notes/metadata-buffer.json', null);
  },

  async writeMetadataBuffer(payload) {
    if (this.getStorageEngine() !== 'firebase') {
      await this._writeJSON('notes/metadata-buffer.json', payload);
    }
  },

  async hasMetadataBuffer() {
    if (this.getStorageEngine() === 'firebase') return false;
    return await fileExists('notes/metadata-buffer.json');
  },

  async readMetadataShardsIndex() {
    if (this.getStorageEngine() === 'firebase') return null;
    return await this._readJSON('notes/metadata-shards/index.json', null);
  },

  async writeMetadataShardsIndex(payload) {
    if (this.getStorageEngine() !== 'firebase') {
      await this._writeJSON('notes/metadata-shards/index.json', payload);
    }
  },

  async hasMetadataShardsIndex() {
    if (this.getStorageEngine() === 'firebase') return false;
    return await fileExists('notes/metadata-shards/index.json');
  },

  async deleteMetadataShardsIndex() {
    if (this.getStorageEngine() !== 'firebase') {
      await deleteFile('notes/metadata-shards/index.json');
    }
  },

  async readMetadataShard(shardFile) {
    if (this.getStorageEngine() === 'firebase') return null;
    return await this._readJSON(`notes/metadata-shards/${shardFile}`, null);
  },

  async writeMetadataShard(shardFile, payload) {
    if (this.getStorageEngine() !== 'firebase') {
      const filePath = `notes/metadata-shards/${shardFile}`;
      if (this._unreadableFiles.has('notes/metadata-shards/index.json')) {
        // Without the index the old shards were not loaded.
        const old = await this._tryReadJSON(filePath);
        if ('data' in old) await this._keepCopyOfUnreadable(filePath, JSON.stringify(old.data));
      }
      await this._writeJSON(filePath, payload);
    }
  },

  async deleteMetadataShard(shardFile) {
    if (this.getStorageEngine() !== 'firebase') {
      const filePath = `notes/metadata-shards/${shardFile}`;
      if (this._unreadableFiles.has(filePath)) {
        const old = await this._tryReadJSON(filePath);
        if (old.error) throw old.error;
        if (old.raw) await this._keepCopyOfUnreadable(filePath, old.raw);
      }
      await deleteFile(filePath);
    }
  },

  // ── Stash ──
  async listStashFiles() {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const manifest = await window.FirebaseSyncService.getDoc('stash', 'manifest');
      if (Array.isArray(manifest)) return manifest;
      const allStashDocs = await window.FirebaseSyncService.getAllDocs('stash');
      return allStashDocs.filter(d => d.id !== 'manifest').map(d => d.id);
    }

    if (_getNativeFS()) {
      try {
        const files = await window.AppBridge.fs.listFiles('stash');
        if (files !== null) {
          return (files || [])
            .filter(f => (f.isFile || !f.isDirectory) && (f.name.endsWith('.txt') || f.name.endsWith('.md')))
            .map(f => f.name);
        }
      } catch (e) {
        return [];
      }
    }
    try {
      if (typeof rootHandle === 'undefined' || !rootHandle) return [];
      const dir = await getOrCreateDirHandle('stash');
      const files = [];
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'file' && (name.endsWith('.txt') || name.endsWith('.md'))) {
          files.push(name);
        }
      }
      return files;
    } catch (e) {
      console.warn('StorageAPI.listStashFiles failed', e);
      return [];
    }
  },

  async readStashContent(name) {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      const doc = await window.FirebaseSyncService.getDoc('stash', name);
      return doc?.content !== undefined ? doc.content : (typeof doc === 'string' ? doc : '');
    }
    return await readFile(`stash/${name}`);
  },

  async writeStashContent(name, content) {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      await window.FirebaseSyncService.putDoc('stash', name, { name, content, updatedAt: Date.now() });
      const currentList = await this.listStashFiles();
      if (!currentList.includes(name)) {
        currentList.push(name);
        await window.FirebaseSyncService.putDoc('stash', 'manifest', currentList);
      }
      return;
    }
    await writeFile(`stash/${name}`, content);
  },

  async deleteStashFile(name) {
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked) {
      await window.FirebaseSyncService.deleteDoc('stash', name);
      const currentList = (await this.listStashFiles()).filter(f => f !== name);
      await window.FirebaseSyncService.putDoc('stash', 'manifest', currentList);
      return;
    }
    await deleteFile(`stash/${name}`);
  },

  // ── Chat History ──
  async readChatHistory() {
    return await this.readDocEntity('chat', 'history', '.secretary/chat-history.json', null);
  },

  async writeChatHistory(chatHistory) {
    await this.writeDocEntity('chat', 'history', '.secretary/chat-history.json', chatHistory);
  },

  /**
   * Helper to robustly collect all topic memories / workstreams from disk, in-memory cache, and localStorage
   */
  async _collectTopicMemories(backupDir = null) {
    let topicMemoriesIndex = await this._readJSON('raw/topic-memories/index.json', null);
    if (!topicMemoriesIndex && backupDir) {
      topicMemoriesIndex = await this._readJSON(`${backupDir}/raw/topic-memories/index.json`, null);
    }
    if (!topicMemoriesIndex && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
      topicMemoriesIndex = _topicMemoriesIndexCache;
    }
    if (!topicMemoriesIndex && typeof localStorage !== 'undefined') {
      try {
        const cached = localStorage.getItem('secretary_topic_memories_index_v1') || localStorage.getItem('secretary_topic_memories_index');
        if (cached) topicMemoriesIndex = JSON.parse(cached);
      } catch (e) {}
    }
    if (!topicMemoriesIndex || !Array.isArray(topicMemoriesIndex.topics)) {
      topicMemoriesIndex = { topics: [] };
    }

    const topicMemoriesList = [];
    const seenKeys = new Set();

    for (const top of topicMemoriesIndex.topics) {
      if (!top) continue;
      const k = top.key || top.topicName;
      if (!k) continue;
      const sanitized = (typeof sanitizeTopicMemoryKey === 'function' ? sanitizeTopicMemoryKey(k) : k) || k;
      if (seenKeys.has(sanitized)) continue;
      seenKeys.add(sanitized);

      let mem = await this._readJSON(`raw/topic-memories/${sanitized}.json`, null)
        || (k !== sanitized ? await this._readJSON(`raw/topic-memories/${k}.json`, null) : null);

      if (!mem && backupDir) {
        mem = await this._readJSON(`${backupDir}/raw/topic-memories/${sanitized}.json`, null)
          || (k !== sanitized ? await this._readJSON(`${backupDir}/raw/topic-memories/${k}.json`, null) : null);
      }

      if (!mem && typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
        mem = _topicMemoryFileCache.get(sanitized) || _topicMemoryFileCache.get(k) || null;
      }

      if (!mem && typeof localStorage !== 'undefined') {
        try {
          const cached = localStorage.getItem(`secretary_topic_memory_${sanitized}`) || localStorage.getItem(`secretary_topic_memory_${k}`);
          if (cached) mem = JSON.parse(cached);
        } catch (e) {}
      }

      if (mem) {
        topicMemoriesList.push({ key: sanitized, data: mem });
      }
    }

    // Also include any topic dossiers in _topicMemoryFileCache not present in index
    if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
      for (const [ck, cMem] of _topicMemoryFileCache.entries()) {
        if (ck && cMem && !seenKeys.has(ck)) {
          seenKeys.add(ck);
          topicMemoriesList.push({ key: ck, data: cMem });
        }
      }
    }

    return {
      index: topicMemoriesIndex,
      memories: topicMemoriesList
    };
  },

  // ── Utilities & Directory Helpers ──
  async listNoteFiles(subDir = 'notes') {
    if (_getNativeFS()) {
      return await this._walkHtmlFilesElectron(subDir);
    }
    try {
      if (typeof rootHandle === 'undefined' || !rootHandle) return [];
      const notesDir = await getDirHandle(subDir);
      return await this._walkHtmlFiles(notesDir, subDir);
    } catch (e) {
      console.warn(`StorageAPI.listNoteFiles(${subDir}) failed`, e);
      return [];
    }
  },

  async _walkHtmlFilesElectron(subDir = 'notes') {
    const SKIP_DIRS = new Set(['topics', '_assets']);
    let files = [];
    try {
      const entries = await window.AppBridge.fs.listFiles(subDir);
      for (const ent of (entries || [])) {
        const itemSubPath = `${subDir}/${ent.name}`;
        if ((ent.isFile || !ent.isDirectory) && ent.name.endsWith('.html')) {
          files.push(itemSubPath);
        } else if (ent.isDirectory && !SKIP_DIRS.has(ent.name) && !ent.name.startsWith('_')) {
          const subFiles = await this._walkHtmlFilesElectron(itemSubPath);
          files = files.concat(subFiles);
        }
      }
    } catch (e) {}
    return files;
  },

  async _walkHtmlFiles(dirHandle, pathPrefix = 'notes') {
    const SKIP_DIRS = new Set(['topics', '_assets']);
    let files = [];
    for await (const [name, handle] of dirHandle.entries()) {
      const relPath = `${pathPrefix}/${name}`;
      if (handle.kind === 'file' && name.endsWith('.html')) {
        files.push(relPath);
      } else if (handle.kind === 'directory' && !SKIP_DIRS.has(name) && !name.startsWith('_')) {
        files = files.concat(await this._walkHtmlFiles(handle, relPath));
      }
    }
    return files;
  },

  async listAssetFiles(subDir = 'notes/_assets') {
    const exts = new Set(['.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg', '.avif', '.ico', '.bmp']);
    const results = [];
    if (_getNativeFS()) {
      try {
        const entries = await window.AppBridge.fs.listFiles(subDir);
        for (const ent of (entries || [])) {
          if (ent.isFile || !ent.isDirectory) {
            const lower = ent.name.toLowerCase();
            if ([...exts].some(ext => lower.endsWith(ext))) {
              results.push(`${subDir}/${ent.name}`);
            }
          }
        }
      } catch (e) {}
      return results;
    }
    try {
      if (typeof rootHandle === 'undefined' || !rootHandle) return [];
      const dirHandle = await getDirHandle(subDir);
      for await (const [name, handle] of dirHandle.entries()) {
        if (handle.kind === 'file') {
          const lower = name.toLowerCase();
          if ([...exts].some(ext => lower.endsWith(ext))) {
            results.push(`${subDir}/${name}`);
          }
        }
      }
    } catch (e) {}
    return results;
  },

  async listLegacyTodoMdFiles(priority) {
    return await listMdFiles(`todos/${priority}`);
  },

  async deleteLegacyTodoFile(priority, filename) {
    await deleteFile(`todos/${priority}/${filename}`);
  },

  async deleteLegacyTodoOrderFile() {
    await deleteFile('todos/_order.json');
  },

  async getUniqueNotePath(dirPath, baseName, ext) {
    return await uniqueFilePath(dirPath, baseName, ext);
  },

  // ── Storage Event Bus ──
  _listeners: new Map(),

  on(event, handler) {
    if (!this._listeners) this._listeners = new Map();
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    if (!this._listeners || !this._listeners.has(event)) return;
    this._listeners.get(event).delete(handler);
  },

  emit(event, data = {}) {
    if (!this._listeners || !this._listeners.has(event)) return;
    for (const handler of this._listeners.get(event)) {
      try { handler(data); } catch (err) { console.warn(`StorageAPI event listener error (${event}):`, err); }
    }
  },

  // ── Asset Management ──
  async writeAsset(relPath, fullDataUrl) {
    if (typeof fullDataUrl === 'string' && fullDataUrl.includes('data:image/svg+xml') && (fullDataUrl.includes('Image not loaded') || fullDataUrl.includes('locked'))) {
      console.warn('[StorageAPI] Refusing to persist placeholder SVG as real asset:', relPath);
      return;
    }
    // 1. Write to Tier 1 (RAM & IndexedDB) immediately
    await this._persistAssetTier1(relPath, fullDataUrl);

    // 2. Dispatch to Asynchronous Connector
    try {
      this.setConnectorStatus('syncing');

      if (this.getStorageEngine() === 'firebase') {
        if (typeof window !== 'undefined' && window.FirebaseSyncService?.saveAsset) {
          await window.FirebaseSyncService.saveAsset(relPath, fullDataUrl);
        }
        // Mirror to local disk/bridge if available; gracefully ignore when running in pure web mode
        try {
          await writeFile(relPath, fullDataUrl);
        } catch (fsErr) {
          if (!fsErr?.message?.includes('No root folder handle loaded') && !fsErr?.message?.includes('FileSystemDirectoryHandle not available')) {
            console.warn('[StorageAPI] Local asset mirror write error:', fsErr);
          }
        }
      } else {
        await writeFile(relPath, fullDataUrl);
      }

      this.setConnectorStatus('synced');
    } catch (e) {
      const errorInfo = this.classifyConnectorError(e);
      this.setConnectorStatus('error', errorInfo);
      this.notifyConnectorError(errorInfo);
      throw e;
    }

    this.emit('storage:change', { entity: 'assets', id: relPath, action: 'save' });
  },

  async _deleteAssetTier1(relPath) {
    const clean = String(relPath).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;

    // 1. RAM Cache (0ms)
    const ramCache = (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null) || (typeof window !== 'undefined' ? window._assetDataUrlCache : null);
    if (ramCache && typeof ramCache.delete === 'function') {
      ramCache.delete(relPath);
      ramCache.delete(fileName);
      ramCache.delete(`notes/_assets/${fileName}`);
      ramCache.delete(`_assets/${fileName}`);
    }

    if (typeof _savedAssetPaths !== 'undefined' && _savedAssetPaths && typeof _savedAssetPaths.delete === 'function') {
      _savedAssetPaths.delete(relPath);
      _savedAssetPaths.delete(fileName);
      _savedAssetPaths.delete(`notes/_assets/${fileName}`);
      _savedAssetPaths.delete(`_assets/${fileName}`);
    }
    if (typeof _savedAssetDataUrls !== 'undefined' && _savedAssetDataUrls && typeof _savedAssetDataUrls.delete === 'function') {
      _savedAssetDataUrls.delete(relPath);
      _savedAssetDataUrls.delete(fileName);
      _savedAssetDataUrls.delete(`notes/_assets/${fileName}`);
      _savedAssetDataUrls.delete(`_assets/${fileName}`);
    }

    // 2. IndexedDB Persistent Store
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb) {
      try {
        if (typeof idb.deleteAsset === 'function') {
          await idb.deleteAsset(fileName);
          await idb.deleteAsset(`notes/_assets/${fileName}`);
        } else if (typeof idb.deleteRecord === 'function') {
          await idb.deleteRecord('assets', fileName);
          await idb.deleteRecord('assets', `notes/_assets/${fileName}`);
          await idb.deleteRecord('assets', relPath);
        }
      } catch (idbErr) {
        this.notifyCriticalLocalFailure(idbErr, 'asset:delete', fileName);
        throw idbErr;
      }
    }
  },

  async deleteAsset(relPath) {
    if (!relPath) return false;
    const clean = String(relPath).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;

    // 1. Delete from Tier 1 (RAM & IndexedDB) immediately
    await this._deleteAssetTier1(relPath);

    // 2. Dispatch to Asynchronous Connector
    try {
      this.setConnectorStatus('syncing');

      if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.deleteAsset) {
        await window.FirebaseSyncService.deleteAsset(fileName);
      }
      if (typeof deleteFile === 'function') {
        try {
          await deleteFile(relPath);
        } catch (fsErr) {
          if (!fsErr?.message?.includes('No root folder handle loaded') && !fsErr?.message?.includes('FileSystemDirectoryHandle not available')) {
            console.warn('[StorageAPI] deleteAsset local filesystem deletion warning:', fsErr);
          }
        }
      }

      this.setConnectorStatus('synced');
    } catch (e) {
      const errorInfo = this.classifyConnectorError(e);
      this.setConnectorStatus('error', errorInfo);
      this.notifyConnectorError(errorInfo);
      throw e;
    }

    this.emit('storage:change', { entity: 'assets', id: relPath, action: 'delete' });
    return true;
  },

  async readAsset(relPath) {
    if (!relPath) return null;
    const clean = String(relPath).replace(/^[./\\]+/, '').replace(/^notes\//, '').replace(/^(_assets|assets)\//, '');
    const fileName = clean.split('/').pop() || clean;

    // 1. RAM Cache (0ms)
    const ramCache = (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null) || (typeof window !== 'undefined' ? window._assetDataUrlCache : null);
    if (ramCache && typeof ramCache.get === 'function') {
      const fromRam = ramCache.get(relPath) || ramCache.get(fileName) || ramCache.get(`notes/_assets/${fileName}`) || ramCache.get(`_assets/${fileName}`);
      if (fromRam && !(typeof fromRam === 'string' && fromRam.includes('data:image/svg+xml') && (fromRam.includes('Image not loaded') || fromRam.includes('locked')))) {
        return fromRam;
      }
    }

    // 2. IndexedDB (fast local persistence)
    const idb = (typeof VaultIDBStorage !== 'undefined' ? VaultIDBStorage : null) || (typeof window !== 'undefined' ? window.VaultIDBStorage : null);
    if (idb && typeof idb.getRecord === 'function') {
      try {
        const found = await idb.getRecord('assets', fileName) || await idb.getRecord('assets', `notes/_assets/${fileName}`) || await idb.getRecord('assets', relPath);
        if (found && (found.data || found.content)) {
          const val = found.data || found.content;
          if (val && !(typeof val === 'string' && val.includes('data:image/svg+xml') && (val.includes('Image not loaded') || val.includes('locked')))) {
            if (ramCache && typeof ramCache.set === 'function') {
              ramCache.set(relPath, val);
              ramCache.set(fileName, val);
            }
            return val;
          }
        }
      } catch (e) {}
    }

    // 3. Active Connector (Firebase or Filesystem)
    if (this.getStorageEngine() === 'firebase' && typeof window !== 'undefined' && window.FirebaseSyncService?.getAsset) {
      const asset = await window.FirebaseSyncService.getAsset(fileName) || await window.FirebaseSyncService.getAsset(relPath);
      if (asset) {
        if (idb && typeof idb.putRecord === 'function') {
          idb.putRecord('assets', { id: fileName, data: String(asset), updatedAt: Date.now() }).catch(() => {});
        }
        return asset;
      }
    }
    if (typeof readAssetAsDataUrl === 'function') {
      const fromFs = await readAssetAsDataUrl(relPath);
      if (fromFs) {
        if (idb && typeof idb.putRecord === 'function') {
          idb.putRecord('assets', { id: fileName, data: String(fromFs), updatedAt: Date.now() }).catch(() => {});
        }
        return fromFs;
      }
    }
    if (window.AppBridge?.fs?.readAsset) {
      const fromBridge = await window.AppBridge.fs.readAsset(relPath);
      if (fromBridge) {
        if (ramCache && typeof ramCache.set === 'function') {
          ramCache.set(relPath, fromBridge);
          ramCache.set(fileName, fromBridge);
        }
        if (idb && typeof idb.putRecord === 'function') {
          idb.putRecord('assets', { id: fileName, data: String(fromBridge), updatedAt: Date.now() }).catch(() => {});
        }
        return fromBridge;
      }
    }
    return null;
  },

  // ── Semantic Repository Namespaces (DAO Helpers) ──
  get notes() {
    return {
      get: (pathOrId) => this.readNoteContent(pathOrId),
      save: (pathOrId, content, meta = {}) => this.writeNoteContent(pathOrId, content, meta),
      delete: (pathOrId) => this.deleteNoteContent(pathOrId),
      list: (subDir) => this.listNoteFiles(subDir),
      has: (pathOrId) => this.hasNoteContent(pathOrId),
      getManifest: () => this.readNotesManifest(),
      saveManifest: (manifest) => this.writeNotesManifest(manifest)
    };
  },

  get docs() {
    return {
      get: (kind, docId, fallback = null) => {
        const defaultFile = `${kind}.json`;
        return this.readDocEntity(kind, docId, defaultFile, fallback);
      },
      save: (kind, docId, fileOrPayload, maybePayload) => {
        const hasFile = maybePayload !== undefined;
        const targetFile = hasFile ? fileOrPayload : `${kind}.json`;
        const payload = hasFile ? maybePayload : fileOrPayload;
        return this.writeDocEntity(kind, docId, targetFile, payload);
      },
      delete: (kind, docId, localFile = null) => {
        const defaultFile = localFile || `${kind}.json`;
        return this.deleteDocEntity(kind, docId, defaultFile);
      },
      has: (kind, docId) => {
        const defaultFile = `${kind}.json`;
        return this.hasDocEntity(kind, docId, defaultFile);
      },
      exists: (kind, docId) => {
        const defaultFile = `${kind}.json`;
        return this.hasDocEntity(kind, docId, defaultFile);
      }
    };
  },

  get assets() {
    return {
      get: (relPath) => this.readAsset(relPath),
      save: (relPath, content) => this.writeAsset(relPath, content),
      delete: (relPath) => this.deleteAsset(relPath),
      list: (subDir) => this.listAssetFiles(subDir)
    };
  },

  getPipeline() {
    if (typeof SyncPipeline !== 'undefined') return SyncPipeline;
    if (typeof window !== 'undefined' && window.SyncPipeline) return window.SyncPipeline;
    if (typeof globalThis !== 'undefined' && globalThis.SyncPipeline) return globalThis.SyncPipeline;
    return null;
  },

  get pipeline() {
    return this.getPipeline();
  },

  _getMigrator() {
    if (typeof StorageMigration !== 'undefined') return StorageMigration;
    if (typeof window !== 'undefined' && window.StorageMigration) return window.StorageMigration;
    if (typeof globalThis !== 'undefined' && globalThis.StorageMigration) return globalThis.StorageMigration;
    try {
      const _req = typeof require === 'function' ? require : (typeof process !== 'undefined' && typeof process.getBuiltinModule === 'function' ? process.getBuiltinModule : null);
      if (_req) {
        const _p = _req('path');
        const _fs = _req('fs');
        const _migPath = _p.resolve(process.cwd(), 'js/storage-migration.js');
        if (_fs && _fs.existsSync && _fs.existsSync(_migPath)) {
          const _vm = _req('vm');
          let _code = _fs.readFileSync(_migPath, 'utf-8');
          _code = _code.replace(/^(const|let)\s+([a-zA-Z0-9_$]+)/gm, 'var $2');
          _vm.runInThisContext(_code, { filename: _migPath });
          if (typeof StorageMigration !== 'undefined') return StorageMigration;
          if (typeof window !== 'undefined' && window.StorageMigration) return window.StorageMigration;
          if (typeof globalThis !== 'undefined' && globalThis.StorageMigration) return globalThis.StorageMigration;
        }
      }
    } catch (_e) {}
    throw new Error('StorageMigration subsystem module is not loaded');
  },

  mergeNoteContents(originalHtml, newHtml) {
    try {
      return this._getMigrator().mergeNoteContents(originalHtml, newHtml);
    } catch {
      return newHtml || originalHtml || '';
    }
  },

  // ── Decoupled Migration & Reconciliation Forwarders ──
  async hasFolderData() {
    return await this._getMigrator().hasFolderData();
  },

  async migrateToFirebase(passphrase, config = {}, onProgress = null) {
    return await this._getMigrator().migrateToFirebase(passphrase, config, onProgress);
  },

  async _collectLocalNoteEntries(options = {}) {
    return await this._getMigrator()._collectLocalNoteEntries(options);
  },

  async detectSyncConflict(options = {}) {
    return await this._getMigrator().detectSyncConflict(options);
  },

  async reconcileLocalAndCloudVault(passphrase, strategy = 'merge_local_priority', options = {}, onProgress = null) {
    return await this._getMigrator().reconcileLocalAndCloudVault(passphrase, strategy, options, onProgress);
  },

  async reconcileMigrationBackup(config = {}, onProgress = null) {
    return await this._getMigrator().reconcileMigrationBackup(config, onProgress);
  },

  async fillMigrationGaps(passphrase, config = {}, onProgress = null) {
    return await this._getMigrator().fillMigrationGaps(passphrase, config, onProgress);
  },

  async _archiveLocalFilesAfterMigration(backupDir = '_migrated_to_cloud_backup', data = {}) {
    return await this._getMigrator()._archiveLocalFilesAfterMigration(backupDir, data);
  },

  async revertToFilesystem(onProgress = null, options = {}) {
    return await this._getMigrator().revertToFilesystem(onProgress, options);
  },

  /** Finish saves that are waiting or running, while their data and workspace are still there. */
  async flushPendingSaves() {
    const flush = async () => {
      if (typeof autoSaveNote === 'function' && currentNote) await autoSaveNote({ silent: true });
      if (typeof _saveManifestTimer !== 'undefined' && (_saveManifestTimer || _manifestSaveInFlight)) {
        await saveManifest({ force: true });
      }
      if (typeof _saveTodosQueue !== 'undefined') await _saveTodosQueue;
      await this._proposalsQueue;
      if (this._syncQueue.size > 0) await this._processSyncQueue();
    };
    let timer = null;
    try {
      await Promise.race([
        flush(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), 10000); })
      ]);
    } catch (e) {
      console.warn('StorageAPI: pending saves could not be finished', e);
    } finally {
      clearTimeout(timer);
    }
  },

  /**
   * Leave the workspace without touching its files: empty the lists and refuse saves until
   * mountFolder opens a workspace again.
   */
  closeWorkspace() {
    // Block first: a later save would replace the stored data with the emptied lists.
    if (typeof blockWritesUntilWorkspaceOpens === 'function') blockWritesUntilWorkspaceOpens();
    this.blockListSavesUntilLoaded();
    if (typeof rootHandle !== 'undefined') rootHandle = null;
    globalThis.rootHandle = null;
    this._emptyLists();
    if (window.CalendarSyncService?.clearExternalAgentSession) {
      window.CalendarSyncService.clearExternalAgentSession();
    }
    window.CalendarSyncService?.stopAutoSync?.();
  },

  _emptyLists() {
    globalThis.manifest = [];
    globalThis.todosManifest = [];
    globalThis.plannerEvents = [];
    globalThis.colleaguesDb = null;
  },

  /** Call before another account's vault takes the place of the open one, so that nothing gets from one to the other. */
  async leaveVault() {
    if (this.getStorageEngine() !== 'firebase') return;
    await this.closeOtherWindows();
    await this.flushPendingSaves();
    this.blockListSavesUntilLoaded();
    if (typeof currentNote !== 'undefined' && currentNote) await closeNoteOverlay({ forceCloseAll: true, skipSave: true });
    this.clearNoteCache();
    this._emptyLists();
  },

  /** With `keepOtherAccounts`, the vault databases stay: the caller has deleted the one of the account. */
  async wipeAllLocalData(options = {}) {
    await this.flushPendingSaves();

    // 1. Delete operational IndexedDB store
    try {
      if (!options.keepOtherAccounts && typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.deleteDatabase === 'function') {
        await VaultIDBStorage.deleteDatabase();
      }
    } catch (e) {
      console.warn('StorageAPI.wipeAllLocalData: VaultIDBStorage.deleteDatabase failed', e);
    }

    // 2. Delete secretary-app handle IndexedDB database
    try {
      const idb = typeof window !== 'undefined' ? (window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB) : null;
      if (idb && typeof idb.deleteDatabase === 'function') {
        await new Promise(resolve => {
          const req = idb.deleteDatabase('secretary-app');
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
          req.onblocked = () => resolve(true);
        });
      }
    } catch (e) {
      console.warn('StorageAPI.wipeAllLocalData: delete secretary-app IDB failed', e);
    }

    // 3. Delete any other Secretary IndexedDB databases found if supported
    try {
      const idb = typeof window !== 'undefined' ? (window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB) : null;
      if (idb && typeof idb.databases === 'function') {
        const dbs = await idb.databases();
        if (Array.isArray(dbs)) {
          for (const dbInfo of dbs) {
            if (options.keepOtherAccounts && dbInfo?.name?.startsWith(VaultIDBStorage.BASE_DB_NAME)) continue;
            if (dbInfo && dbInfo.name && (dbInfo.name.includes('Secretary') || dbInfo.name.includes('secretary'))) {
              try {
                idb.deleteDatabase(dbInfo.name);
              } catch (_e) {}
            }
          }
        }
      }
    } catch (_e) {}

    // 4. Clear localStorage items (including email link tokens and pending auth state)
    if (typeof localStorage !== 'undefined') {
      try {
        const otherAccounts = options.keepOtherAccounts ? localStorage.getItem(VaultIDBStorage._accountsKey) : null;
        localStorage.removeItem('secretary_email_link_email');
        localStorage.removeItem('secretary_magic_link_pending_pass');
        localStorage.removeItem('secretary_pending_email_link');
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('secretary') || k.startsWith('Secretary') || k.includes('vault') || k.includes('topic_memories'))) {
            keysToRemove.push(k);
          }
        }
        for (const k of keysToRemove) {
          localStorage.removeItem(k);
        }
        if (options.clearEntireLocalStorage) {
          localStorage.clear();
        }
        if (otherAccounts) localStorage.setItem(VaultIDBStorage._accountsKey, otherAccounts);
      } catch (e) {
        console.warn('StorageAPI.wipeAllLocalData: localStorage cleanup failed', e);
      }
    }

    // 5. Clear sessionStorage & scrub any magic link tokens from browser address bar
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.clear();
      } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.history?.replaceState && window.location) {
      if (window.location.search?.includes('apiKey') || window.location.search?.includes('oobCode') || window.location.search?.includes('mode=signIn')) {
        try {
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (_e) {}
      }
    }

    // 6. Purge Firebase sync service local memory, email identity, and lock vault
    if (typeof window !== 'undefined' && window.FirebaseSyncService) {
      try {
        if (window.FirebaseSyncService.state) {
          window.FirebaseSyncService.state.userEmail = null;
          window.FirebaseSyncService.state.userId = 'default_user';
        }
        if (typeof window.FirebaseSyncService.lockVault === 'function') {
          window.FirebaseSyncService.lockVault();
        }
        if (typeof window.FirebaseSyncService.clearSavedPassphrase === 'function') {
          await window.FirebaseSyncService.clearSavedPassphrase();
        }
      } catch (e) {}
    }

    // Clear settings references to sync emails and vault metadata
    if (typeof settings !== 'undefined' && settings) {
      delete settings.vaultMeta;
      delete settings.vaultId;
      delete settings.lastSyncEmail;
    }

    // 7. Clear in-memory manifests and handle
    this.closeWorkspace();

    // 8. Notify UI/lifecycle subscribers to reset to welcome screen
    this._emitEvent('app:lifecycle', {
      action: 'workspace-wiped',
      source: 'storage'
    });
    this._emitEvent('sync:status', {
      status: null,
      source: 'wipe'
    });

    return true;
  }
};



export function installStorageApi(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  g.StorageAPI = StorageAPI;
  g.mergeEdits = mergeEdits;
  g.isProposalsData = isProposalsData;
  g.mergeProposals = mergeProposals;
  g.hasProposalNews = hasProposalNews;
  g.hasEntries = hasEntries;
  if (typeof globalThis !== "undefined") {
    const gt = globalThis as unknown as Record<string, unknown>;
    gt.StorageAPI = StorageAPI;
    gt.mergeEdits = mergeEdits;
    gt.isProposalsData = isProposalsData;
    gt.mergeProposals = mergeProposals;
    gt.hasProposalNews = hasProposalNews;
    gt.hasEntries = hasEntries;
  }
}
