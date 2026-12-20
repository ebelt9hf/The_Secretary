// ── Secretary: File System ──
// ═══ File System helpers ═══

function _getRootHandle() {
  if (typeof rootHandle !== 'undefined' && rootHandle) return rootHandle;
  if (typeof window !== 'undefined' && window.rootHandle) return window.rootHandle;
  if (typeof globalThis !== 'undefined' && globalThis.rootHandle) return globalThis.rootHandle;
  return null;
}

/** The desktop app's file access, or null in the browser and in the demo, which lives only in memory. */
function _getNativeFS() {
  const nativeFS = window.AppBridge?.fs;
  return nativeFS?.hasNativeFS() && !_getRootHandle()?.isVirtual ? nativeFS : null;
}

let _workspaceWiped = false;

/**
 * Called when the workspace is wiped from memory. The desktop app's main process still knows the
 * folder, so timers and queued saves could otherwise overwrite its files with the emptied data.
 * Opening any workspace sets `rootHandle`, which allows writes again.
 */
function blockWritesUntilWorkspaceOpens() {
  _workspaceWiped = true;
}

function _assertWritable() {
  // StorageAPI's sync queue drops writes that fail with this message, without retry or error toast.
  if (_workspaceWiped && !_getRootHandle()) throw new Error('No root folder handle loaded');
}

const _dirHandleCacheByRoot = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
const _missingBackupDirByRoot = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

function _getRootDirCache(root) {
  if (!_dirHandleCacheByRoot || !root || typeof root !== 'object') return null;
  let map = _dirHandleCacheByRoot.get(root);
  if (!map) {
    map = new Map();
    _dirHandleCacheByRoot.set(root, map);
  }
  return map;
}

/** Navigate to a nested directory (read-only nav). Throws if not found. */
async function getDirHandle(pathStr) {
  const root = _getRootHandle();
  if (!root) throw new Error('No root folder handle loaded');
  if (typeof root.getDirectoryHandle !== 'function') {
    const err = new Error(`FileSystemDirectoryHandle not available for directory navigation: ${pathStr}`);
    err.name = 'NotFoundError';
    throw err;
  }
  const cleanPath = String(pathStr || '').split('/').filter(Boolean).join('/');
  if (!cleanPath) return root;
  const cache = _getRootDirCache(root);
  if (cache && cache.has(cleanPath)) {
    return cache.get(cleanPath);
  }
  let handle = root;
  let prefix = '';
  for (const part of cleanPath.split('/')) {
    prefix = prefix ? `${prefix}/${part}` : part;
    if (cache && cache.has(prefix)) {
      handle = cache.get(prefix);
    } else {
      handle = await handle.getDirectoryHandle(part);
      if (cache) cache.set(prefix, handle);
    }
  }
  return handle;
}

/** Navigate to a nested directory, creating intermediate dirs as needed. */
async function getOrCreateDirHandle(pathStr) {
  const root = _getRootHandle();
  if (!root) throw new Error('No root folder handle loaded');
  if (typeof root.getDirectoryHandle !== 'function') {
    const err = new Error(`FileSystemDirectoryHandle not available for creating directory: ${pathStr}`);
    err.name = 'NotFoundError';
    throw err;
  }
  const cleanPath = String(pathStr || '').split('/').filter(Boolean).join('/');
  if (!cleanPath) return root;
  const cache = _getRootDirCache(root);
  if (cache && cache.has(cleanPath)) {
    return cache.get(cleanPath);
  }
  let handle = root;
  let prefix = '';
  for (const part of cleanPath.split('/')) {
    prefix = prefix ? `${prefix}/${part}` : part;
    handle = await handle.getDirectoryHandle(part, { create: true });
    if (cache) cache.set(prefix, handle);
  }
  return handle;
}

const UNREADABLE_FILE_ERROR = 'FileUnreadableError';

/** The file exists, but the system cannot read it now, so it must not count as missing. */
function _unreadableFileError(pathStr, cause) {
  const err = new Error(`File cannot be read: ${pathStr} (${cause?.message || cause})`, { cause });
  err.name = UNREADABLE_FILE_ERROR;
  return err;
}

/** Read a text file by path relative to root. */
async function readFile(pathStr) {
  if (!pathStr || !pathStr.trim()) throw new Error('Invalid file path');
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    let res;
    try {
      res = await nativeFS.readFile(pathStr);
    } catch (e) {
      throw e?.name === 'NotFoundError' ? e : _unreadableFileError(pathStr, e);
    }
    if (res !== null && res !== undefined) return res;
    const err = new Error(`File not found: ${pathStr}`);
    err.name = 'NotFoundError';
    throw err;
  }
  const parts = pathStr.split('/').filter(Boolean);
  const name  = parts.pop();
  if (!name) throw new Error(`Invalid file path: ${pathStr}`);
  const root = _getRootHandle();
  try {
    const dir = parts.length ? await getDirHandle(parts.join('/')) : root;
    if (dir && typeof dir.getFileHandle === 'function') {
      const fh = await dir.getFileHandle(name);
      return (await fh.getFile()).text();
    }
  } catch (e) {
    if (['NotReadableError', 'NotAllowedError', 'SecurityError', 'InvalidStateError', 'AbortError'].includes(e?.name)) {
      throw _unreadableFileError(pathStr, e);
    }
    // If not found at direct path, try fallback to _migrated_to_cloud_backup/ if file was archived
    if (
      !pathStr.startsWith('_migrated_to_cloud_backup/')
      && !(root && _missingBackupDirByRoot && _missingBackupDirByRoot.has(root))
    ) {
      try {
        await getDirHandle('_migrated_to_cloud_backup');
      } catch {
        if (root && _missingBackupDirByRoot) {
          _missingBackupDirByRoot.add(root);
        }
      }
      if (!(root && _missingBackupDirByRoot && _missingBackupDirByRoot.has(root))) {
        try {
          const backupPath = `_migrated_to_cloud_backup/${pathStr}`;
          const bParts = backupPath.split('/').filter(Boolean);
          const bName = bParts.pop();
          const bDir = bParts.length ? await getDirHandle(bParts.join('/')) : root;
          if (bDir && typeof bDir.getFileHandle === 'function') {
            const bFh = await bDir.getFileHandle(bName);
            return (await bFh.getFile()).text();
          }
        } catch (be) {}
      }
    }
  }

  const err = new Error(`File not found: ${pathStr}`);
  err.name = 'NotFoundError';
  throw err;
}

const _assetDataUrlCache = new Map();

/** Read a binary asset (image) and return as a base64 Data URL. */
async function readAssetAsDataUrl(pathStr) {
  if (!pathStr || !pathStr.trim()) return null;
  const normalized = pathStr.replace(/^[./\\]+/, '').replace(/^\/+/, '');
  if (_assetDataUrlCache.has(normalized)) {
    return _assetDataUrlCache.get(normalized);
  }
  const altKey = normalized.startsWith('notes/') ? normalized.slice(6) : `notes/${normalized}`;
  if (_assetDataUrlCache.has(altKey)) {
    return _assetDataUrlCache.get(altKey);
  }
  const fileName = normalized.split('/').pop();
  if (fileName && _assetDataUrlCache.has(fileName)) {
    return _assetDataUrlCache.get(fileName);
  }

  if (typeof window !== 'undefined' && window.FirebaseSyncService?.state?.isUnlocked && window.StorageAPI?.getStorageEngine() === 'firebase') {
    try {
      const assetData = await window.FirebaseSyncService.getAsset(fileName || normalized) || (fileName ? await window.FirebaseSyncService.getAsset(normalized) : null);
      if (assetData) {
        _assetDataUrlCache.set(normalized, assetData);
        _assetDataUrlCache.set(altKey, assetData);
        if (fileName) _assetDataUrlCache.set(fileName, assetData);
        return assetData;
      }
    } catch (e) {}
  }

  let res = null;
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    try {
      res = await nativeFS.readAsset(normalized);
      if (!res && fileName && fileName !== normalized) {
        res = await nativeFS.readAsset(fileName);
      }
    } catch (e) {
      console.warn('Native readAsset failed:', normalized, e);
    }
  }

  if (!res) {
    // Web FileSystemAccess API fallback
    const tryReadHandleAsDataUrl = async (targetPath) => {
      try {
        const root = _getRootHandle();
        if (root) {
          const parts = targetPath.split('/').filter(Boolean);
          const name = parts.pop();
          if (name) {
            const dir = parts.length ? await getDirHandle(parts.join('/')) : root;
            const fh = await dir.getFileHandle(name);
            const file = await fh.getFile();
            return await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            });
          }
        }
      } catch (e) {}
      return null;
    };

    // 1. Try normalized path
    res = await tryReadHandleAsDataUrl(normalized);

    // 2. Try candidate fallback paths (including _migrated_to_cloud_backup/)
    if (!res) {
      const candidates = [];
      if (fileName && fileName !== normalized) {
        candidates.push(`notes/_assets/${fileName}`);
        candidates.push(`_assets/${fileName}`);
      }
      if (!normalized.startsWith('_migrated_to_cloud_backup/')) {
        candidates.push(`_migrated_to_cloud_backup/${normalized}`);
        if (fileName) {
          candidates.push(`_migrated_to_cloud_backup/notes/_assets/${fileName}`);
          candidates.push(`_migrated_to_cloud_backup/_assets/${fileName}`);
        }
      }
      for (const cand of candidates) {
        res = await tryReadHandleAsDataUrl(cand);
        if (res) break;
      }
    }
  }

  if (res) {
    _assetDataUrlCache.set(normalized, res);
    _assetDataUrlCache.set(altKey, res);
    if (fileName) _assetDataUrlCache.set(fileName, res);

    if (typeof window !== 'undefined' && window.StorageAPI?.getStorageEngine() === 'firebase' && window.FirebaseSyncService?.saveAsset && window.FirebaseSyncService?.state?.isUnlocked) {
      try {
        window.FirebaseSyncService.saveAsset(fileName || normalized, res, {}, 5000);
      } catch (e) {}
    }
    return res;
  }
  return null;
}

if (typeof window !== 'undefined') {
  window._assetDataUrlCache = _assetDataUrlCache;
  window.readAssetAsDataUrl = readAssetAsDataUrl;
}
if (typeof globalThis !== 'undefined') {
  globalThis._assetDataUrlCache = _assetDataUrlCache;
  globalThis.readAssetAsDataUrl = readAssetAsDataUrl;
}

var _activeWrites = typeof window !== 'undefined' && window._activeWrites ? window._activeWrites : new Set();
var _writeQueues = typeof window !== 'undefined' && window._writeQueues ? window._writeQueues : new Map();
if (typeof window !== 'undefined') {
  window._activeWrites = _activeWrites;
  window._writeQueues = _writeQueues;
}

function isSaveInProgress() {
  return _activeWrites.size > 0;
}

async function finalizeSaves(progress) {
  const total = _activeWrites.size;
  if (total === 0) return;
  
  let completed = 0;
  const promises = Array.from(_activeWrites).map(p => {
    return p.then(() => {
      completed++;
      if (progress && typeof progress.update === 'function') {
        progress.update(
          (t('editor.closingSaveStep') || 'Saving note...') + ` (${completed}/${total})`,
          Math.round((completed / total) * 100)
        );
      }
    }).catch((err) => {
      completed++;
      if (progress && typeof progress.update === 'function') {
        progress.update(
          (t('common.saveFailed') || 'Save failed') + ` (${completed}/${total})`,
          Math.round((completed / total) * 100)
        );
      }
      console.error('Save failed during finalization', err);
    });
  });
  
  // Guard with bounded 4s timeout so app closure never permanently freezes
  let finalizeTimer = null;
  try {
    await Promise.race([
      Promise.all(promises),
      new Promise(resolve => {
        finalizeTimer = setTimeout(resolve, 4000);
      })
    ]);
  } finally {
    if (finalizeTimer) clearTimeout(finalizeTimer);
  }
}

/** Write a text file by path relative to root (creates dirs + file).
 *  Coalesces concurrent pending writes to the same path so a burst of writes
 *  executes at most 1 follow-up disk write with the latest content.
 *  Supports options.signal (AbortSignal) for cooperative supersession.
 */
async function writeFile(pathStr, content, options = {}) {
  if (!pathStr || !pathStr.trim()) throw new Error('Invalid file path');
  if (options?.signal?.aborted) {
    const abortErr = new Error('The write operation was aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  let state = _writeQueues.get(pathStr);
  if (state && state.running) {
    state.hasPending = true;
    state.pendingContent = content;
    state.pendingOptions = options;
    if (!state.pendingPromise) {
      state.pendingPromise = new Promise((resolve, reject) => {
        state.pendingResolve = resolve;
        state.pendingReject = reject;
      });
    }
    return state.pendingPromise;
  }

  state = {
    running: true,
    hasPending: false,
    pendingContent: undefined,
    pendingOptions: undefined,
    pendingPromise: null,
    pendingResolve: null,
    pendingReject: null
  };
  _writeQueues.set(pathStr, state);

  let writeResolve;
  const writeTrackingPromise = new Promise(resolve => {
    writeResolve = resolve;
  });
  _activeWrites.add(writeTrackingPromise);

  const runLoop = async (initialContent, initialOptions) => {
    try {
      await _writeFileDirect(pathStr, initialContent, initialOptions);
    } finally {
      while (state.hasPending) {
        const nextContent = state.pendingContent;
        const nextOptions = state.pendingOptions;
        const nextResolve = state.pendingResolve;
        const nextReject = state.pendingReject;
        state.hasPending = false;
        state.pendingContent = undefined;
        state.pendingOptions = undefined;
        state.pendingPromise = null;
        state.pendingResolve = null;
        state.pendingReject = null;
        try {
          await _writeFileDirect(pathStr, nextContent, nextOptions);
          if (nextResolve) nextResolve();
        } catch (err) {
          if (nextReject) nextReject(err);
        }
      }
      state.running = false;
      if (_writeQueues.get(pathStr) === state) {
        _writeQueues.delete(pathStr);
      }
      _activeWrites.delete(writeTrackingPromise);
      writeResolve();
    }
  };

  return runLoop(content, options);
}

function _dataUrlToBlob(dataUrl) {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return new Blob([dataUrl]);
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    if (header.includes(';base64')) {
      const base64Data = body.replace(/\s+/g, '');
      const binary = atob(base64Data);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    } else {
      let decoded = body;
      try {
        decoded = decodeURIComponent(body);
      } catch (e) {}
      return new Blob([decoded], { type: mime });
    }
  } catch (err) {
    return new Blob([dataUrl]);
  }
}
if (typeof window !== 'undefined') {
  window._dataUrlToBlob = _dataUrlToBlob;
}
if (typeof globalThis !== 'undefined') {
  globalThis._dataUrlToBlob = _dataUrlToBlob;
}

async function _writeFileDirect(pathStr, content, options = {}) {
  if (options?.signal?.aborted) {
    const abortErr = new Error('The write operation was aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }
  if (typeof window !== 'undefined' && window.StorageAPI?.getStorageEngine() === 'firebase' && window.FirebaseSyncService?.saveAsset && pathStr.includes('_assets/')) {
    try {
      await window.FirebaseSyncService.saveAsset(pathStr, content);
      return true;
    } catch (e) {
      console.warn('FirebaseSyncService saveAsset direct failed:', pathStr, e);
    }
  }
  _assertWritable();
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    const res = await nativeFS.writeFile(pathStr, content);
    if (res !== null) return res;
  }
  const parts = pathStr.split('/').filter(Boolean);
  const name  = parts.pop();
  if (!name) throw new Error(`Invalid target filename in path: ${pathStr}`);
  const root  = _getRootHandle();
  let w = null;
  let streamTimer = null;
  try {
    await Promise.race([
      (async () => {
        const dir = parts.length ? await getOrCreateDirHandle(parts.join('/')) : root;
        if (!dir || typeof dir.getFileHandle !== 'function') {
          const err = new Error(`No root folder handle loaded or FileSystemDirectoryHandle not available for path: ${pathStr}`);
          err.name = 'NotFoundError';
          throw err;
        }
        const fh = await dir.getFileHandle(name, { create: true });
        w = await fh.createWritable();
        if (options?.signal?.aborted) {
          const abortErr = new Error('The write operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (typeof content === 'string' && content.startsWith('data:image/')) {
          const blob = _dataUrlToBlob(content);
          await w.write(blob);
        } else {
          await w.write(content);
        }
        if (options?.signal?.aborted) {
          const abortErr = new Error('The write operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        await w.close();
      })(),
      new Promise((_, reject) => {
        streamTimer = setTimeout(() => reject(new Error(`Timeout writing stream to ${pathStr}`)), 20000);
      })
    ]);
  } catch (err) {
    if (err?.name !== 'AbortError' && !err?.message?.includes('No root folder handle loaded')) {
      console.error(`[app-fs] Failed to write ${pathStr}:`, err);
    }
    if (w && typeof w.abort === 'function') {
      await Promise.race([
        w.abort().catch((abortErr) => {
          console.warn(`[app-fs] Failed to abort stream for ${pathStr}:`, abortErr);
        }),
        new Promise(resolve => setTimeout(resolve, 2000))
      ]);
    }
    throw err;
  } finally {
    if (streamTimer) clearTimeout(streamTimer);
  }
}

/** Delete a file by path relative to root. */
async function deleteFile(pathStr) {
  if (!pathStr || !pathStr.trim()) return;
  _assertWritable();
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    const res = await nativeFS.deleteFile(pathStr);
    if (res !== null) return res;
  }
  const parts = pathStr.split('/').filter(Boolean);
  const name  = parts.pop();
  if (!name) return;
  const root  = _getRootHandle();
  const dir   = parts.length ? await getDirHandle(parts.join('/')) : root;
  if (!dir || typeof dir.removeEntry !== 'function') return;
  await dir.removeEntry(name);
}

/** List *.md filenames in a directory. Returns [] if dir missing. */
async function listMdFiles(pathStr) {
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    try {
      const files = await nativeFS.listFiles(pathStr);
      if (files !== null) {
        return (files || []).filter(f => (f.isFile || !f.isDirectory) && f.name.endsWith('.md')).map(f => f.name).sort((a, b) => a.localeCompare(b));
      }
    } catch { return []; }
  }
  try {
    const dir   = await getDirHandle(pathStr);
    const names = [];
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind === 'file' && name.endsWith('.md')) names.push(name);
    }
    return names.sort((a, b) => a.localeCompare(b));
  } catch { return []; }
}

/** Check if a file exists. */
async function fileExists(pathStr) {
  const nativeFS = _getNativeFS();
  if (typeof nativeFS?.fileExists === 'function') {
    const res = await nativeFS.fileExists(pathStr);
    if (res !== null && res !== undefined) return res;
  }
  try { await readFile(pathStr); return true; } catch (e) { return e?.name === UNREADABLE_FILE_ERROR; }
}

/** Generate a unique filename by appending -2, -3 etc if needed. */
async function uniqueFilePath(dirPath, baseName, ext) {
  let filename = baseName + ext;
  let n = 2;
  while (await fileExists(`${dirPath}/${filename}`)) {
    filename = `${baseName}-${n}${ext}`;
    n++;
  }
  return `${dirPath}/${filename}`;
}

// ═══ IndexedDB — persist directory handle across sessions ═══
const IDB_NAME  = 'secretary-app';
const IDB_STORE = 'handles';
const IDB_KEY   = 'last-folder';

// ═══ IDB ═══
const IDB_OPEN_TIMEOUT_MS = 4000;
const IDB_TX_TIMEOUT_MS = 4000;

function _runIdbTransaction(db, mode, exec) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { db.close(); } catch (_) {}
      fn(val);
    };
    const timer = setTimeout(() => {
      finish(reject, new Error('Timed out during IndexedDB transaction'));
    }, IDB_TX_TIMEOUT_MS);
    try {
      const tx = db.transaction(IDB_STORE, mode);
      exec(tx, finish, resolve, reject);
    } catch (e) {
      finish(reject, e);
    }
  });
}

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB is not supported in this environment'));
    }
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(val);
    };
    const timer = setTimeout(() => {
      finish(reject, new Error('Timed out opening IndexedDB'));
    }, IDB_OPEN_TIMEOUT_MS);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = e => e.target.result.createObjectStore(IDB_STORE);
      req.onsuccess = e => {
        const db = e.target.result;
        if (settled) {
          try { db.close(); } catch (_) {}
          return;
        }
        finish(resolve, db);
      };
      req.onerror   = e => finish(reject, e.target.error || new Error('Failed to open IndexedDB'));
      req.onblocked = () => finish(reject, new Error('IndexedDB open blocked'));
    } catch (e) {
      finish(reject, e);
    }
  });
}

async function saveHandleIDB(handle) {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openIDB();
    return await _runIdbTransaction(db, 'readwrite', (tx, finish, resolve, reject) => {
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => finish(resolve);
      tx.onerror    = e => finish(reject, e.target.error);
      tx.onabort    = e => finish(reject, e.target.error);
    });
  } catch (e) {
    console.warn('saveHandleIDB failed', e);
  }
}

async function loadHandleIDB() {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openIDB();
    return await _runIdbTransaction(db, 'readonly', (tx, finish, resolve, reject) => {
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = e => finish(resolve, e.target.result || null);
      req.onerror   = e => finish(reject, e.target.error);
      tx.onabort    = e => finish(reject, e.target.error);
    });
  } catch (e) {
    console.warn('loadHandleIDB failed', e);
    return null;
  }
}

function deepMerge(target, source) {
  if (!target || typeof target !== 'object') target = {};
  for (const key of Object.keys(source || {})) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      deepMerge(target[key], val);
    } else {
      target[key] = val;
    }
  }
  return target;
}

