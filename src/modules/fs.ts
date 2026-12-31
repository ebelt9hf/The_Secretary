/**
 * File System & Directory Handle Persistence.
 * Replaces legacy `js/app-fs.js`.
 */

import { ImageCache } from '../services/imageCache';

const host = (): Record<string, any> => (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, any>;

export function _getRootHandle() {
  const w = host();
  return w.rootHandle || null;
}

export function _getNativeFS() {
  const nativeFS = typeof window !== 'undefined' ? (window as unknown as Record<string, any>).AppBridge?.fs : null;
  return nativeFS?.hasNativeFS?.() && !_getRootHandle()?.isVirtual ? nativeFS : null;
}

let _workspaceWiped = false;

export function blockWritesUntilWorkspaceOpens(): void {
  _workspaceWiped = true;
}

function _assertWritable(): void {
  if (_workspaceWiped && !_getRootHandle()) throw new Error('No root folder handle loaded');
}

const _dirHandleCacheByRoot = typeof WeakMap !== 'undefined' ? new WeakMap<object, Map<string, any>>() : null;
const _missingBackupDirByRoot = typeof WeakSet !== 'undefined' ? new WeakSet<object>() : null;

function _getRootDirCache(root: unknown): Map<string, any> | null {
  if (!_dirHandleCacheByRoot || !root || typeof root !== 'object') return null;
  let map = _dirHandleCacheByRoot.get(root);
  if (!map) {
    map = new Map();
    _dirHandleCacheByRoot.set(root, map);
  }
  return map;
}

export async function getDirHandle(pathStr: string) {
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

export async function getOrCreateDirHandle(pathStr: string) {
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

export const UNREADABLE_FILE_ERROR = 'FileUnreadableError';

function _unreadableFileError(pathStr: string, cause: unknown): Error {
  const err = new Error(
    `File cannot be read: ${pathStr} (${(cause as Error)?.message || String(cause)})`,
    { cause },
  );
  err.name = UNREADABLE_FILE_ERROR;
  return err;
}

export async function readFile(pathStr: string): Promise<string> {
  if (!pathStr || !pathStr.trim()) throw new Error('Invalid file path');
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    let res: string | null | undefined;
    try {
      res = await nativeFS.readFile(pathStr);
    } catch (e) {
      throw (e as Error)?.name === 'NotFoundError' ? e : _unreadableFileError(pathStr, e);
    }
    if (res !== null && res !== undefined) return res;
    const err = new Error(`File not found: ${pathStr}`);
    err.name = 'NotFoundError';
    throw err;
  }
  const parts = pathStr.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) throw new Error(`Invalid file path: ${pathStr}`);
  const root = _getRootHandle();
  try {
    const dir = parts.length ? await getDirHandle(parts.join('/')) : root;
    if (dir && typeof dir.getFileHandle === 'function') {
      const fh = await dir.getFileHandle(name);
      return (await fh.getFile()).text();
    }
  } catch (e) {
    if (
      ['NotReadableError', 'NotAllowedError', 'SecurityError', 'InvalidStateError', 'AbortError'].includes(
        (e as Error)?.name,
      )
    ) {
      throw _unreadableFileError(pathStr, e);
    }
    if (
      !pathStr.startsWith('_migrated_to_cloud_backup/') &&
      !(root && _missingBackupDirByRoot && _missingBackupDirByRoot.has(root))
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
        } catch {}
      }
    }
  }

  const err = new Error(`File not found: ${pathStr}`);
  err.name = 'NotFoundError';
  throw err;
}

export const _assetDataUrlCache: Map<string, string> = new ImageCache();

export async function readAssetAsDataUrl(pathStr: string): Promise<string | null> {
  if (!pathStr || !pathStr.trim()) return null;
  const w = host();
  const normalized = pathStr.replace(/^[./\\]+/, '').replace(/^\/+/, '');
  if (_assetDataUrlCache.has(normalized)) {
    return _assetDataUrlCache.get(normalized)!;
  }
  const altKey = normalized.startsWith('notes/') ? normalized.slice(6) : `notes/${normalized}`;
  if (_assetDataUrlCache.has(altKey)) {
    return _assetDataUrlCache.get(altKey)!;
  }
  const fileName = normalized.split('/').pop();
  if (fileName && _assetDataUrlCache.has(fileName)) {
    return _assetDataUrlCache.get(fileName)!;
  }

  if (w.FirebaseSyncService?.state?.isUnlocked && w.StorageAPI?.getStorageEngine?.() === 'firebase') {
    try {
      const assetData =
        (await w.FirebaseSyncService.getAsset(fileName || normalized)) ||
        (fileName ? await w.FirebaseSyncService.getAsset(normalized) : null);
      if (assetData) {
        _assetDataUrlCache.set(normalized, assetData);
        _assetDataUrlCache.set(altKey, assetData);
        if (fileName) _assetDataUrlCache.set(fileName, assetData);
        return assetData;
      }
    } catch {}
  }

  let res: string | null = null;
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
    const tryReadHandleAsDataUrl = async (targetPath: string): Promise<string | null> => {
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
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            });
          }
        }
      } catch {}
      return null;
    };

    res = await tryReadHandleAsDataUrl(normalized);

    if (!res) {
      const candidates: string[] = [];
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

    if (w.StorageAPI?.getStorageEngine?.() === 'firebase' && w.FirebaseSyncService?.saveAsset && w.FirebaseSyncService?.state?.isUnlocked) {
      try {
        w.FirebaseSyncService.saveAsset(fileName || normalized, res, {}, 5000);
      } catch {}
    }
    return res;
  }
  return null;
}

interface WriteQueueState {
  running: boolean;
  hasPending: boolean;
  pendingContent: string | undefined;
  pendingOptions: { signal?: AbortSignal } | undefined;
  pendingPromise: Promise<unknown> | null;
  pendingResolve: ((v?: unknown) => void) | null;
  pendingReject: ((r?: unknown) => void) | null;
}

const g = host();
const _activeWrites: Set<Promise<unknown>> = g._activeWrites instanceof Set ? g._activeWrites : new Set();
const _writeQueues: Map<string, WriteQueueState> = g._writeQueues instanceof Map ? g._writeQueues : new Map();

export function isSaveInProgress(): boolean {
  return _activeWrites.size > 0;
}

export async function finalizeSaves(progress?: { update?: (msg: string, pct: number) => void }): Promise<void> {
  const total = _activeWrites.size;
  if (total === 0) return;
  const w = host();
  const t: (key: string, params?: Record<string, unknown>) => string = typeof w.t === 'function' ? w.t : (k) => k;

  let completed = 0;
  const promises = Array.from(_activeWrites).map((p) =>
    p
      .then(() => {
        completed++;
        if (progress && typeof progress.update === 'function') {
          progress.update(
            `${t('editor.closingSaveStep') || 'Saving note...'} (${completed}/${total})`,
            Math.round((completed / total) * 100),
          );
        }
      })
      .catch((err) => {
        completed++;
        if (progress && typeof progress.update === 'function') {
          progress.update(
            `${t('common.saveFailed', { message: err instanceof Error ? err.message : String(err) }) || 'Save failed'} (${completed}/${total})`,
            Math.round((completed / total) * 100),
          );
        }
        console.error('Save failed during finalization', err);
      }),
  );

  let finalizeTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      Promise.all(promises),
      new Promise<void>((resolve) => {
        finalizeTimer = setTimeout(resolve, 4000);
      }),
    ]);
  } finally {
    if (finalizeTimer) clearTimeout(finalizeTimer);
  }
}

export async function writeFile(
  pathStr: string,
  content: string,
  options: { signal?: AbortSignal } = {},
): Promise<unknown> {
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
        state!.pendingResolve = resolve;
        state!.pendingReject = reject;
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
    pendingReject: null,
  };
  _writeQueues.set(pathStr, state);

  let writeResolve!: () => void;
  const writeTrackingPromise = new Promise<void>((resolve) => {
    writeResolve = resolve;
  });
  _activeWrites.add(writeTrackingPromise);

  const runLoop = async (initialContent: string, initialOptions: { signal?: AbortSignal }) => {
    try {
      await _writeFileDirect(pathStr, initialContent, initialOptions);
    } finally {
      while (state!.hasPending) {
        const nextContent = state!.pendingContent as string;
        const nextOptions = state!.pendingOptions || {};
        const nextResolve = state!.pendingResolve;
        const nextReject = state!.pendingReject;
        state!.hasPending = false;
        state!.pendingContent = undefined;
        state!.pendingOptions = undefined;
        state!.pendingPromise = null;
        state!.pendingResolve = null;
        state!.pendingReject = null;
        try {
          await _writeFileDirect(pathStr, nextContent, nextOptions);
          if (nextResolve) nextResolve();
        } catch (err) {
          if (nextReject) nextReject(err);
        }
      }
      state!.running = false;
      if (_writeQueues.get(pathStr) === state) {
        _writeQueues.delete(pathStr);
      }
      _activeWrites.delete(writeTrackingPromise);
      writeResolve();
    }
  };

  return runLoop(content, options);
}

export function _dataUrlToBlob(dataUrl: string): Blob {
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
    }
    let decoded = body;
    try {
      decoded = decodeURIComponent(body);
    } catch {}
    return new Blob([decoded], { type: mime });
  } catch {
    return new Blob([dataUrl]);
  }
}

export async function _writeFileDirect(
  pathStr: string,
  content: string,
  options: { signal?: AbortSignal } = {},
): Promise<unknown> {
  const wHost = host();
  if (options?.signal?.aborted) {
    const abortErr = new Error('The write operation was aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }
  if (wHost.StorageAPI?.getStorageEngine?.() === 'firebase' && wHost.FirebaseSyncService?.saveAsset && pathStr.includes('_assets/')) {
    try {
      await wHost.FirebaseSyncService.saveAsset(pathStr, content);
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
  const name = parts.pop();
  if (!name) throw new Error(`Invalid target filename in path: ${pathStr}`);
  const root = _getRootHandle();
  let stream: FileSystemWritableFileStream | null = null;
  let streamTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      (async () => {
        const dir = parts.length
          ? await (typeof wHost.getOrCreateDirHandle === 'function' ? wHost.getOrCreateDirHandle : getOrCreateDirHandle)(
              parts.join('/'),
            )
          : root;
        if (!dir || typeof dir.getFileHandle !== 'function') {
          const err = new Error(`No root folder handle loaded or FileSystemDirectoryHandle not available for path: ${pathStr}`);
          err.name = 'NotFoundError';
          throw err;
        }
        const fh = await dir.getFileHandle(name, { create: true });
        stream = await fh.createWritable();
        if (options?.signal?.aborted) {
          const abortErr = new Error('The write operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (typeof content === 'string' && content.startsWith('data:image/')) {
          const blob = _dataUrlToBlob(content);
          await stream!.write(blob);
        } else {
          await stream!.write(content);
        }
        if (options?.signal?.aborted) {
          const abortErr = new Error('The write operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        await stream!.close();
      })(),
      new Promise<never>((_, reject) => {
        streamTimer = setTimeout(() => reject(new Error(`Timeout writing stream to ${pathStr}`)), 20000);
      }),
    ]);
  } catch (err) {
    if ((err as Error)?.name !== 'AbortError' && !(err as Error)?.message?.includes('No root folder handle loaded')) {
      console.error(`[app-fs] Failed to write ${pathStr}:`, err);
    }
    if (stream && typeof (stream as FileSystemWritableFileStream).abort === 'function') {
      await Promise.race([
        (stream as FileSystemWritableFileStream).abort().catch((abortErr) => {
          console.warn(`[app-fs] Failed to abort stream for ${pathStr}:`, abortErr);
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 2000)),
      ]);
    }
    throw err;
  } finally {
    if (streamTimer) clearTimeout(streamTimer);
  }
  return undefined;
}

export async function deleteFile(pathStr: string): Promise<unknown> {
  if (!pathStr || !pathStr.trim()) return;
  _assertWritable();
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    const res = await nativeFS.deleteFile(pathStr);
    if (res !== null) return res;
  }
  const parts = pathStr.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return;
  const root = _getRootHandle();
  const dir = parts.length ? await getDirHandle(parts.join('/')) : root;
  if (!dir || typeof dir.removeEntry !== 'function') return;
  await dir.removeEntry(name);
  return undefined;
}

export async function listMdFiles(pathStr: string): Promise<string[]> {
  const nativeFS = _getNativeFS();
  if (nativeFS) {
    try {
      const files = await nativeFS.listFiles(pathStr);
      if (files !== null) {
        return (files || [])
          .filter((f: { isFile?: boolean; isDirectory?: boolean; name: string }) => (f.isFile || !f.isDirectory) && f.name.endsWith('.md'))
          .map((f: { name: string }) => f.name)
          .sort((a: string, b: string) => a.localeCompare(b));
      }
    } catch {
      return [];
    }
  }
  try {
    const dir = await getDirHandle(pathStr);
    const names: string[] = [];
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind === 'file' && name.endsWith('.md')) names.push(name);
    }
    return names.sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export async function fileExists(pathStr: string): Promise<boolean> {
  const nativeFS = _getNativeFS();
  if (typeof nativeFS?.fileExists === 'function') {
    const res = await nativeFS.fileExists(pathStr);
    if (res !== null && res !== undefined) return res;
  }
  try {
    await readFile(pathStr);
    return true;
  } catch (e) {
    return (e as Error)?.name === UNREADABLE_FILE_ERROR;
  }
}

export async function uniqueFilePath(dirPath: string, baseName: string, ext: string): Promise<string> {
  let filename = baseName + ext;
  let n = 2;
  while (await fileExists(`${dirPath}/${filename}`)) {
    filename = `${baseName}-${n}${ext}`;
    n++;
  }
  return `${dirPath}/${filename}`;
}

const IDB_NAME = 'secretary-app';
const IDB_STORE = 'handles';
const IDB_KEY = 'last-folder';
const IDB_OPEN_TIMEOUT_MS = 4000;
const IDB_TX_TIMEOUT_MS = 4000;

function _runIdbTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  exec: (tx: IDBTransaction, finish: (fn: (v: T) => void, val: T) => void, resolve: (v: T) => void, reject: (r?: unknown) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: (v: T) => void, val: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        db.close();
      } catch {}
      fn(val);
    };
    const timer = setTimeout(() => {
      finish(reject as (v: T) => void, new Error('Timed out during IndexedDB transaction') as unknown as T);
    }, IDB_TX_TIMEOUT_MS);
    try {
      const tx = db.transaction(IDB_STORE, mode);
      exec(tx, finish, resolve, reject);
    } catch (e) {
      finish(reject as (v: T) => void, e as unknown as T);
    }
  });
}

export function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB is not supported in this environment'));
    }
    let settled = false;
    const finish = (fn: (v: any) => void, val: unknown) => {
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
      req.onupgradeneeded = (e) => (e.target as IDBOpenDBRequest).result.createObjectStore(IDB_STORE);
      req.onsuccess = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (settled) {
          try {
            db.close();
          } catch {}
          return;
        }
        finish(resolve, db);
      };
      req.onerror = (e) => finish(reject, (e.target as IDBOpenDBRequest).error || new Error('Failed to open IndexedDB'));
      req.onblocked = () => finish(reject, new Error('IndexedDB open blocked'));
    } catch (e) {
      finish(reject, e);
    }
  });
}

export async function saveHandleIDB(handle: unknown): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openIDB();
    return await _runIdbTransaction<void>(db, 'readwrite', (tx, finish, resolve, reject) => {
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => finish(resolve, undefined);
      tx.onerror = (e) => finish(reject as (v: void) => void, (e.target as IDBRequest).error as unknown as void);
      tx.onabort = (e) => finish(reject as (v: void) => void, (e.target as IDBRequest).error as unknown as void);
    });
  } catch (e) {
    console.warn('saveHandleIDB failed', e);
  }
}

export async function loadHandleIDB(): Promise<unknown> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openIDB();
    return await _runIdbTransaction<unknown>(db, 'readonly', (tx, finish, resolve, reject) => {
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = (e) => finish(resolve, (e.target as IDBRequest).result || null);
      req.onerror = (e) => finish(reject as (v: unknown) => void, (e.target as IDBRequest).error);
      tx.onabort = (e) => finish(reject as (v: unknown) => void, (e.target as IDBRequest).error);
    });
  } catch (e) {
    console.warn('loadHandleIDB failed', e);
    return null;
  }
}

export function deepMerge(target: Record<string, any> | undefined, source: Record<string, any> | undefined): Record<string, any> {
  const out: Record<string, any> = target && typeof target === 'object' ? target : {};
  for (const key of Object.keys(source || {})) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const val = source![key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!out[key] || typeof out[key] !== 'object') out[key] = {};
      deepMerge(out[key], val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

export function installFsModule(): void {
  const w = host();
  w._getRootHandle = _getRootHandle;
  w._getNativeFS = _getNativeFS;
  w.blockWritesUntilWorkspaceOpens = blockWritesUntilWorkspaceOpens;
  w.getDirHandle = getDirHandle;
  w.getOrCreateDirHandle = getOrCreateDirHandle;
  w.UNREADABLE_FILE_ERROR = UNREADABLE_FILE_ERROR;
  w.readFile = readFile;
  w._assetDataUrlCache = _assetDataUrlCache;
  w.readAssetAsDataUrl = readAssetAsDataUrl;
  w._activeWrites = _activeWrites;
  w._writeQueues = _writeQueues;
  w.isSaveInProgress = isSaveInProgress;
  w.finalizeSaves = finalizeSaves;
  w.writeFile = writeFile;
  w._writeFileDirect = _writeFileDirect;
  w._dataUrlToBlob = _dataUrlToBlob;
  w.deleteFile = deleteFile;
  w.listMdFiles = listMdFiles;
  w.fileExists = fileExists;
  w.uniqueFilePath = uniqueFilePath;
  w.openIDB = openIDB;
  w.saveHandleIDB = saveHandleIDB;
  w.loadHandleIDB = loadHandleIDB;
  w.deepMerge = deepMerge;
}
