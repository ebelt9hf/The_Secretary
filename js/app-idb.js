'use strict';

/**
 * Secretary: IndexedDB Persistent Storage Adapter (js/app-idb.js)
 *
 * Implements the operational IndexedDB layer for local data storage,
 * providing structured object stores for notes, generic docs, assets,
 * and transaction write-ahead logging (WAL).
 *
 * Designed to execute cleanly in both Main Thread (window) and
 * Background Worker (self / WorkerGlobalScope) environments.
 */
const createMemoryStores = () => ({ meta: new Map(), notes: new Map(), docs: new Map(), assets: new Map(), wal: new Map() });

const VaultIDBStorage = {
  BASE_DB_NAME: 'SecretaryFirebaseVaultDB',
  DB_NAME: 'SecretaryFirebaseVaultDB', // the open one, see "One database per account"
  DB_VERSION: 4,
  _db: null,
  _openPromise: null,
  _memFallback: createMemoryStores(),
  _closedMemFallbacks: new Map(), // name of a database -> its stores, if there is no IndexedDB

  async getDB() {
    if (this._db) return this._db;
    if (this._openPromise) return this._openPromise;

    const idb = typeof window !== 'undefined'
      ? (window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB)
      : (typeof self !== 'undefined' && self.indexedDB ? self.indexedDB : (typeof globalThis !== 'undefined' ? globalThis.indexedDB : null));
    if (!idb) return null;

    const name = this.DB_NAME;
    this._openPromise = new Promise((resolve) => {
      const openTimer = setTimeout(() => {
        this._openPromise = null;
        resolve(null);
      }, 5000);
      try {
        const req = idb.open(name, this.DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          const tx = req.transaction;
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('notes')) {
            const notesStore = db.createObjectStore('notes', { keyPath: 'id' });
            notesStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          } else if (tx && tx.objectStore) {
            const notesStore = tx.objectStore('notes');
            if (!notesStore.indexNames.contains('updatedAt')) {
              notesStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
          }
          if (!db.objectStoreNames.contains('queue')) {
            db.createObjectStore('queue', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('docs')) {
            const docsStore = db.createObjectStore('docs', { keyPath: 'id' });
            docsStore.createIndex('kind', 'kind', { unique: false });
            docsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          } else if (tx && tx.objectStore) {
            const docsStore = tx.objectStore('docs');
            if (!docsStore.indexNames.contains('kind')) {
              docsStore.createIndex('kind', 'kind', { unique: false });
            }
            if (!docsStore.indexNames.contains('updatedAt')) {
              docsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
          }
          if (!db.objectStoreNames.contains('assets')) {
            const assetsStore = db.createObjectStore('assets', { keyPath: 'id' });
            assetsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          } else if (tx && tx.objectStore) {
            const assetsStore = tx.objectStore('assets');
            if (!assetsStore.indexNames.contains('updatedAt')) {
              assetsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
          }
          if (!db.objectStoreNames.contains('wal')) {
            const walStore = db.createObjectStore('wal', { keyPath: 'id' });
            walStore.createIndex('timestamp', 'timestamp', { unique: false });
          } else if (tx && tx.objectStore) {
            const walStore = tx.objectStore('wal');
            if (!walStore.indexNames.contains('timestamp')) {
              walStore.createIndex('timestamp', 'timestamp', { unique: false });
            }
          }
        };
        req.onsuccess = (e) => {
          clearTimeout(openTimer);
          if (name !== this.DB_NAME) { // another account's was opened in the meantime
            e.target.result.close();
            resolve(null);
            return;
          }
          this._db = e.target.result;
          this._openPromise = null;
          resolve(this._db);
        };
        req.onerror = () => {
          clearTimeout(openTimer);
          this._openPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          clearTimeout(openTimer);
          this._openPromise = null;
          resolve(null);
        };
      } catch (err) {
        clearTimeout(openTimer);
        this._openPromise = null;
        resolve(null);
      }
    });
    return this._openPromise;
  },

  async _runTx(storeName, mode, opFn, fallbackVal = false, timeoutMs = 3000) {
    const db = await this.getDB();
    if (!db) return fallbackVal;
    return new Promise((resolve) => {
      let isSettled = false;
      const safeResolve = (val) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => safeResolve(fallbackVal), timeoutMs);
      try {
        const tx = db.transaction(storeName, mode);
        tx.oncomplete = () => safeResolve(fallbackVal === false ? true : undefined);
        tx.onerror = () => safeResolve(fallbackVal);
        tx.onabort = () => safeResolve(fallbackVal);
        opFn(tx, tx.objectStore(storeName), safeResolve);
      } catch (err) {
        safeResolve(fallbackVal);
      }
    });
  },

  async saveMeta(key, value) {
    const db = await this.getDB();
    if (!db) {
      this._memFallback.meta.set(key, value);
      return true;
    }
    return this._runTx('meta', 'readwrite', (tx, store, done) => {
      store.put({ key, value });
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  async getMeta(key) {
    const db = await this.getDB();
    if (!db) return this._memFallback.meta.get(key) || null;
    return this._runTx('meta', 'readonly', (tx, store, done) => {
      const req = store.get(key);
      req.onsuccess = () => done(req.result ? req.result.value : null);
    }, null, 3000);
  },

  async deleteMeta(key) {
    const db = await this.getDB();
    if (!db) {
      this._memFallback.meta.delete(key);
      return true;
    }
    return this._runTx('meta', 'readwrite', (tx, store, done) => {
      store.delete(key);
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  // ── Generic record helpers for stores ──
  async putRecord(storeName, rec) {
    if (!rec || !rec.id) return false;
    const db = await this.getDB();
    if (!db) {
      if (!this._memFallback[storeName]) this._memFallback[storeName] = new Map();
      this._memFallback[storeName].set(rec.id, rec);
      return true;
    }
    return this._runTx(storeName, 'readwrite', (tx, store, done) => {
      store.put(rec);
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  async getRecord(storeName, id) {
    if (!id) return null;
    const db = await this.getDB();
    if (!db) return this._memFallback[storeName]?.get(id) || null;
    return this._runTx(storeName, 'readonly', (tx, store, done) => {
      const req = store.get(id);
      req.onsuccess = () => done(req.result || null);
    }, null, 3000);
  },

  async getAllRecords(storeName) {
    const db = await this.getDB();
    if (!db) return Array.from(this._memFallback[storeName]?.values() || []);
    return this._runTx(storeName, 'readonly', (tx, store, done) => {
      const req = store.getAll();
      req.onsuccess = () => done(req.result || []);
    }, [], 5000);
  },

  async deleteRecord(storeName, id) {
    if (!id) return false;
    const db = await this.getDB();
    if (!db) {
      if (this._memFallback[storeName]) this._memFallback[storeName].delete(id);
      return true;
    }
    return this._runTx(storeName, 'readwrite', (tx, store, done) => {
      store.delete(id);
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  // ── Note entity operations ──
  async putNote(docRecord, maybeData) {
    if (typeof docRecord === 'string') {
      const rec = maybeData && typeof maybeData === 'object' ? { ...maybeData, id: docRecord } : { id: docRecord };
      return this.putRecord('notes', rec);
    }
    return this.putRecord('notes', docRecord);
  },

  async saveNote(cleanId, docRecord) {
    if (typeof cleanId === 'string' && docRecord && typeof docRecord === 'object') {
      return this.putNote({ ...docRecord, id: cleanId });
    }
    return this.putNote(cleanId);
  },

  async putNotesBatch(docRecords = []) {
    if (!Array.isArray(docRecords) || docRecords.length === 0) return false;
    const db = await this.getDB();
    if (!db) {
      for (const rec of docRecords) {
        if (rec && rec.id) this._memFallback.notes.set(rec.id, rec);
      }
      return true;
    }
    return this._runTx('notes', 'readwrite', (tx, store, done) => {
      for (const rec of docRecords) {
        if (rec && rec.id) store.put(rec);
      }
      tx.oncomplete = () => done(true);
    }, false, 5000);
  },

  async getNote(cleanId) {
    return this.getRecord('notes', cleanId);
  },

  async getAllNotes() {
    return this.getAllRecords('notes');
  },

  async getRecentNotes(sinceMs = 0, maxCount = 250) {
    const cutoff = Number(sinceMs) || 0;
    const limit = Math.max(1, Number(maxCount) || 250);
    const db = await this.getDB();
    if (!db) {
      const list = Array.from(this._memFallback.notes.values())
        .filter(r => r && !r.deleted && (Number(r.updatedAt) || 0) >= cutoff)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      return list.slice(0, limit);
    }
    return this._runTx('notes', 'readonly', (tx, store, done) => {
      try {
        const index = store.index('updatedAt');
        const range = cutoff > 0 && typeof IDBKeyRange !== 'undefined' ? IDBKeyRange.lowerBound(cutoff) : null;
        const req = index.openCursor(range, 'prev');
        const results = [];
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (!cursor || results.length >= limit) {
            done(results);
            return;
          }
          const val = cursor.value;
          if (val && !val.deleted) {
            results.push(val);
          }
          cursor.continue();
        };
        req.onerror = () => done(results);
      } catch (err) {
        const req = store.getAll();
        req.onsuccess = () => {
          const all = Array.isArray(req.result) ? req.result : [];
          const filtered = all
            .filter(r => r && !r.deleted && (Number(r.updatedAt) || 0) >= cutoff)
            .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
            .slice(0, limit);
          done(filtered);
        };
        req.onerror = () => done([]);
      }
    }, [], 4000);
  },

  async deleteNote(cleanId) {
    return this.deleteRecord('notes', cleanId);
  },

  async clearNotes() {
    return this.clearStore('notes');
  },

  // ── Generic docs operations (worker & DAO compatibility) ──
  async saveDoc(kindOrKey, docKeyOrRecord, maybeRecord) {
    if (maybeRecord !== undefined) {
      const docKey = `${kindOrKey}:${docKeyOrRecord}`;
      return this.putRecord('docs', { ...maybeRecord, id: docKey, kind: kindOrKey });
    }
    const docKey = kindOrKey;
    const docRecord = docKeyOrRecord;
    if (typeof docKey === 'string' && docRecord && typeof docRecord === 'object') {
      return this.putRecord('docs', { ...docRecord, id: docKey });
    }
    return this.putRecord('docs', docKey);
  },

  async getDoc(kindOrKey, maybeKey) {
    if (maybeKey !== undefined) {
      const compound = await this.getRecord('docs', `${kindOrKey}:${maybeKey}`);
      if (compound) return compound;
      return this.getRecord('docs', maybeKey);
    }
    return this.getRecord('docs', kindOrKey);
  },

  async getAllDocs() {
    return this.getAllRecords('docs');
  },

  async deleteDoc(kindOrKey, maybeKey) {
    if (maybeKey !== undefined) {
      await this.deleteRecord('docs', `${kindOrKey}:${maybeKey}`);
      return this.deleteRecord('docs', maybeKey);
    }
    return this.deleteRecord('docs', kindOrKey);
  },

  // ── Asset operations (worker & DAO compatibility) ──
  async saveAsset(assetId, assetRecord) {
    if (typeof assetId === 'string' && assetRecord && typeof assetRecord === 'object') {
      return this.putRecord('assets', { ...assetRecord, id: assetId });
    }
    return this.putRecord('assets', assetId);
  },

  async getAsset(assetId) {
    return this.getRecord('assets', assetId);
  },

  async getAllAssets() {
    return this.getAllRecords('assets');
  },

  async deleteAsset(assetId) {
    return this.deleteRecord('assets', assetId);
  },

  async getRecordsByIndex(storeName, indexName, keyRangeOrValue) {
    const db = await this.getDB();
    if (!db) {
      if (!this._memFallback[storeName]) return [];
      const list = Array.from(this._memFallback[storeName].values());
      return list.filter(item => item && item[indexName] === keyRangeOrValue);
    }
    return this._runTx(storeName, 'readonly', (tx, store, done) => {
      if (!store.indexNames.contains(indexName)) {
        const req = store.getAll();
        req.onsuccess = () => {
          done(req.result ? req.result.filter(item => item && item[indexName] === keyRangeOrValue) : []);
        };
        return;
      }
      const req = store.index(indexName).getAll(keyRangeOrValue);
      req.onsuccess = () => done(req.result || []);
    }, [], 5000);
  },

  async clearStore(storeName) {
    const db = await this.getDB();
    if (!db) {
      if (this._memFallback[storeName]) this._memFallback[storeName].clear();
      return true;
    }
    return this._runTx(storeName, 'readwrite', (tx, store, done) => {
      store.clear();
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  // ── Write-Ahead Transaction Logging (WAL) ──
  async appendWAL(entry) {
    if (!entry || !entry.id) return false;
    const rec = {
      id: entry.id,
      type: entry.type || 'note',
      targetId: entry.targetId || entry.id,
      payload: entry.payload || null,
      timestamp: entry.timestamp || Date.now()
    };
    const db = await this.getDB();
    if (!db) {
      this._memFallback.wal.set(entry.id, rec);
      return true;
    }
    return this._runTx('wal', 'readwrite', (tx, store, done) => {
      store.put(rec);
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  async getPendingWAL() {
    const db = await this.getDB();
    if (!db) {
      const list = Array.from(this._memFallback.wal.values());
      list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      return list;
    }
    return this._runTx('wal', 'readonly', (tx, store, done) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        done(list);
      };
    }, [], 5000);
  },

  async clearWAL(ids = null) {
    const db = await this.getDB();
    if (!db) {
      if (ids === null || ids === undefined) {
        this._memFallback.wal.clear();
      } else if (Array.isArray(ids)) {
        for (const id of ids) if (id) this._memFallback.wal.delete(id);
      } else {
        this._memFallback.wal.delete(ids);
      }
      return true;
    }
    return this._runTx('wal', 'readwrite', (tx, store, done) => {
      if (ids === null || ids === undefined) {
        store.clear();
      } else if (Array.isArray(ids)) {
        for (const id of ids) {
          if (id) store.delete(id);
        }
      } else {
        store.delete(ids);
      }
      tx.oncomplete = () => done(true);
    }, false, 3000);
  },

  _lockQueues: new Map(),

  async withLock(resourceId, asyncFn) {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      try {
        return await navigator.locks.request(`secretary_lock_${resourceId}`, asyncFn);
      } catch (e) {
        // Fall back to in-process mutex
      }
    }

    if (!this._lockQueues) this._lockQueues = new Map();
    const prevPromise = this._lockQueues.get(resourceId) || Promise.resolve();

    let releaseLock;
    const currentLockPromise = new Promise(resolve => {
      releaseLock = resolve;
    });
    this._lockQueues.set(resourceId, prevPromise.then(() => currentLockPromise, () => currentLockPromise));

    try {
      await prevPromise;
      return await asyncFn();
    } finally {
      releaseLock();
    }
  },

  // ── One database per account ──
  // The database of earlier versions has no account at first. The first account that it belongs to
  // keeps it, every other account gets its own.
  _accountsKey: 'secretary_vault_databases', // in localStorage: { active, accounts: { userId: { name, isGuest } } }

  _readAccounts() {
    try {
      const { active, accounts } = JSON.parse(localStorage.getItem(this._accountsKey)) || {};
      return { active: active || this.BASE_DB_NAME, accounts: accounts || {} };
    } catch (e) {
      return { active: this.BASE_DB_NAME, accounts: {} };
    }
  },

  _writeAccounts(index) {
    localStorage.setItem(this._accountsKey, JSON.stringify(index));
  },

  /** Whose data the open database has: { userId, isGuest }, or null if that is not known. */
  getAccount() {
    const entry = Object.entries(this._readAccounts().accounts).find(([, { name }]) => name === this.DB_NAME);
    return entry ? { userId: entry[0], isGuest: entry[1].isGuest } : null;
  },

  hasAccount(userId) {
    return Object.hasOwn(this._readAccounts().accounts, userId);
  },

  /** Opens the account's database. With `isOwnData`, the open one becomes the account's. */
  useAccount(userId, { isGuest = false, isOwnData = false } = {}) {
    const { accounts } = this._readAccounts();
    if (isOwnData) {
      for (const [id, { name }] of Object.entries(accounts)) if (name === this.DB_NAME) delete accounts[id];
    }
    const name = isOwnData ? this.DB_NAME : (accounts[userId]?.name || `${this.BASE_DB_NAME}-${userId}`);
    accounts[userId] = { name, isGuest };
    this._writeAccounts({ active: name, accounts });
    this._openDatabase(name);
  },

  _openDatabase(name) {
    if (name === this.DB_NAME) return;
    this._closeDatabase();
    this._closedMemFallbacks.set(this.DB_NAME, this._memFallback);
    this._memFallback = this._closedMemFallbacks.get(name) || createMemoryStores();
    this.DB_NAME = name;
  },

  _closeDatabase() {
    try {
      this._db?.close();
    } catch (e) {}
    this._db = null;
    this._openPromise = null;
  },

  /** True if this device has changes of other accounts that were never sent. */
  async hasUnsentEditsOfOtherAccounts() {
    const names = new Set(Object.values(this._readAccounts().accounts).map(({ name }) => name));
    names.delete(this.DB_NAME);
    for (const name of names) {
      const other = Object.assign(Object.create(this), {
        DB_NAME: name, _db: null, _openPromise: null,
        _memFallback: this._closedMemFallbacks.get(name) || createMemoryStores()
      });
      const hasEdits = (await other.getPendingWAL()).length > 0
        || (await other.getAllDocs()).some((record) => record?.kind === 'locked-edit');
      other._closeDatabase();
      if (hasEdits) return true;
    }
    return false;
  },

  /** Deletes the open database. Those of other accounts stay. */
  async deleteDatabase() {
    const name = this.DB_NAME;
    this._closeDatabase();
    const { accounts } = this._readAccounts();
    const owner = this.getAccount();
    if (owner) {
      delete accounts[owner.userId];
      this._writeAccounts({ active: this.BASE_DB_NAME, accounts });
    }
    this._openDatabase(this.BASE_DB_NAME);
    this._closedMemFallbacks.delete(name);
    if (name === this.BASE_DB_NAME) this._memFallback = createMemoryStores();

    const idb = typeof window !== 'undefined'
      ? (window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB)
      : (typeof self !== 'undefined' && self.indexedDB ? self.indexedDB : (typeof globalThis !== 'undefined' ? globalThis.indexedDB : null));

    if (idb && typeof idb.deleteDatabase === 'function') {
      return new Promise((resolve) => {
        const req = idb.deleteDatabase(name);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(true);
      });
    }
    return true;
  }
};

VaultIDBStorage.DB_NAME = VaultIDBStorage._readAccounts().active;

// Global / Environment exports
if (typeof window !== 'undefined') {
  window.VaultIDBStorage = VaultIDBStorage;
}
if (typeof self !== 'undefined') {
  self.VaultIDBStorage = VaultIDBStorage;
}
if (typeof globalThis !== 'undefined') {
  globalThis.VaultIDBStorage = VaultIDBStorage;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VaultIDBStorage };
}
