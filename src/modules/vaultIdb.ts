/**
 * IndexedDB Persistent Storage Adapter.
 * Replaces legacy `js/app-idb.js`.
 */

interface MemoryStores {
  meta: Map<string, unknown>;
  notes: Map<string, Record<string, unknown>>;
  docs: Map<string, Record<string, unknown>>;
  assets: Map<string, Record<string, unknown>>;
  wal: Map<string, Record<string, unknown>>;
  [key: string]: Map<string, unknown>;
}

const createMemoryStores = (): MemoryStores => ({
  meta: new Map(),
  notes: new Map(),
  docs: new Map(),
  assets: new Map(),
  wal: new Map(),
});

function getIndexedDBFactory(): IDBFactory | null {
  if (typeof window !== 'undefined') {
    const w = window as unknown as {
      indexedDB?: IDBFactory;
      mozIndexedDB?: IDBFactory;
      webkitIndexedDB?: IDBFactory;
    };
    return w.indexedDB || w.mozIndexedDB || w.webkitIndexedDB || null;
  }
  if (typeof self !== 'undefined' && (self as unknown as { indexedDB?: IDBFactory }).indexedDB) {
    return (self as unknown as { indexedDB: IDBFactory }).indexedDB;
  }
  if (typeof globalThis !== 'undefined' && (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB) {
    return (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB;
  }
  return null;
}

export const VaultIDBStorage = {
  BASE_DB_NAME: 'SecretaryFirebaseVaultDB',
  DB_NAME: 'SecretaryFirebaseVaultDB',
  DB_VERSION: 4,
  _db: null as IDBDatabase | null,
  _openPromise: null as Promise<IDBDatabase | null> | null,
  _memFallback: createMemoryStores(),
  _closedMemFallbacks: new Map<string, MemoryStores>(),
  _lockQueues: new Map<string, Promise<unknown>>(),
  _accountsKey: 'secretary_vault_databases',

  async getDB(): Promise<IDBDatabase | null> {
    if (this._db) return this._db;
    if (this._openPromise) return this._openPromise;

    const idb = getIndexedDBFactory();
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
          const db = (e.target as IDBOpenDBRequest).result;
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
          const db = (e.target as IDBOpenDBRequest).result;
          if (name !== this.DB_NAME) {
            db.close();
            resolve(null);
            return;
          }
          this._db = db;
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
      } catch {
        clearTimeout(openTimer);
        this._openPromise = null;
        resolve(null);
      }
    });
    return this._openPromise;
  },

  async _runTx<T>(
    storeName: string,
    mode: IDBTransactionMode,
    opFn: (tx: IDBTransaction, store: IDBObjectStore, done: (val: T) => void) => void,
    fallbackVal: T,
    timeoutMs = 3000,
  ): Promise<T> {
    const db = await this.getDB();
    if (!db) return fallbackVal;
    return new Promise((resolve) => {
      let isSettled = false;
      const safeResolve = (val: T) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => safeResolve(fallbackVal), timeoutMs);
      try {
        const tx = db.transaction(storeName, mode);
        tx.oncomplete = () => safeResolve(fallbackVal === false ? (true as unknown as T) : fallbackVal);
        tx.onerror = () => safeResolve(fallbackVal);
        tx.onabort = () => safeResolve(fallbackVal);
        opFn(tx, tx.objectStore(storeName), safeResolve);
      } catch {
        safeResolve(fallbackVal);
      }
    });
  },

  async saveMeta(key: string, value: unknown): Promise<boolean> {
    const db = await this.getDB();
    if (!db) {
      this._memFallback.meta.set(key, value);
      return true;
    }
    return this._runTx(
      'meta',
      'readwrite',
      (tx, store, done) => {
        store.put({ key, value });
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  async getMeta<T = unknown>(key: string): Promise<T | null> {
    const db = await this.getDB();
    if (!db) return (this._memFallback.meta.get(key) as T) || null;
    return this._runTx<T | null>(
      'meta',
      'readonly',
      (_tx, store, done) => {
        const req = store.get(key);
        req.onsuccess = () => done(req.result ? (req.result.value as T) : null);
      },
      null,
      3000,
    );
  },

  async deleteMeta(key: string): Promise<boolean> {
    const db = await this.getDB();
    if (!db) {
      this._memFallback.meta.delete(key);
      return true;
    }
    return this._runTx(
      'meta',
      'readwrite',
      (tx, store, done) => {
        store.delete(key);
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  async putRecord(storeName: string, rec: Record<string, unknown> | null | undefined): Promise<boolean> {
    if (!rec || !rec.id) return false;
    const db = await this.getDB();
    if (!db) {
      if (!this._memFallback[storeName]) this._memFallback[storeName] = new Map();
      this._memFallback[storeName].set(String(rec.id), rec);
      return true;
    }
    return this._runTx(
      storeName,
      'readwrite',
      (tx, store, done) => {
        store.put(rec);
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getRecord<T = any>(storeName: string, id: string): Promise<T | null> {
    if (!id) return null;
    const db = await this.getDB();
    if (!db) return (this._memFallback[storeName]?.get(id) as T) || null;
    return this._runTx<T | null>(
      storeName,
      'readonly',
      (_tx, store, done) => {
        const req = store.get(id);
        req.onsuccess = () => done((req.result as T) || null);
      },
      null,
      3000,
    );
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getAllRecords<T = any>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    if (!db) return Array.from(this._memFallback[storeName]?.values() || []) as T[];
    return this._runTx<T[]>(
      storeName,
      'readonly',
      (_tx, store, done) => {
        const req = store.getAll();
        req.onsuccess = () => done((req.result as T[]) || []);
      },
      [],
      5000,
    );
  },

  async deleteRecord(storeName: string, id: string): Promise<boolean> {
    if (!id) return false;
    const db = await this.getDB();
    if (!db) {
      if (this._memFallback[storeName]) this._memFallback[storeName].delete(id);
      return true;
    }
    return this._runTx(
      storeName,
      'readwrite',
      (tx, store, done) => {
        store.delete(id);
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  async putNote(docRecord: string | Record<string, unknown>, maybeData?: Record<string, unknown>): Promise<boolean> {
    if (typeof docRecord === 'string') {
      const rec = maybeData && typeof maybeData === 'object' ? { ...maybeData, id: docRecord } : { id: docRecord };
      return this.putRecord('notes', rec);
    }
    return this.putRecord('notes', docRecord);
  },

  async saveNote(cleanId: string | Record<string, unknown>, docRecord?: Record<string, unknown>): Promise<boolean> {
    if (typeof cleanId === 'string' && docRecord && typeof docRecord === 'object') {
      return this.putNote({ ...docRecord, id: cleanId });
    }
    return this.putNote(cleanId);
  },

  async putNotesBatch(docRecords: Array<Record<string, unknown>> = []): Promise<boolean> {
    if (!Array.isArray(docRecords) || docRecords.length === 0) return false;
    const db = await this.getDB();
    if (!db) {
      for (const rec of docRecords) {
        if (rec && rec.id) this._memFallback.notes.set(String(rec.id), rec);
      }
      return true;
    }
    return this._runTx(
      'notes',
      'readwrite',
      (tx, store, done) => {
        for (const rec of docRecords) {
          if (rec && rec.id) store.put(rec);
        }
        tx.oncomplete = () => done(true);
      },
      false,
      5000,
    );
  },

  /** Many notes with one read, in the order of the ids. Those that are not there are null. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getNotes(ids: string[]): Promise<any[]> {
    const db = await this.getDB();
    if (!db) return ids.map((id) => this._memFallback.notes.get(id) || null);
    const notes = ids.map(() => null);
    return this._runTx<any[]>(
      'notes',
      'readonly',
      (tx, store, done) => {
        ids.forEach((id, i) => {
          const req = store.get(id);
          req.onsuccess = () => { notes[i] = req.result || null; };
        });
        tx.oncomplete = () => done(notes);
      },
      notes,
      15000,
    );
  },

  /** Stores downloaded notes, but never over a text that came to the device in the meantime, such as an edit. */
  async addNotes(records: Array<Record<string, unknown>>): Promise<boolean> {
    const hasText = (rec: Record<string, unknown> | undefined): boolean => Boolean(rec && (rec.deleted || rec.content || rec.contentHtml));
    const db = await this.getDB();
    if (!db) {
      for (const rec of records) if (!hasText(this._memFallback.notes.get(String(rec.id)))) this._memFallback.notes.set(String(rec.id), rec);
      return true;
    }
    return this._runTx(
      'notes',
      'readwrite',
      (tx, store, done) => {
        for (const rec of records) {
          const req = store.get(String(rec.id));
          req.onsuccess = () => { if (!hasText(req.result)) store.put(rec); };
        }
        tx.oncomplete = () => done(true);
      },
      false,
      15000,
    );
  },

  async getNote(cleanId: string) {
    return this.getRecord('notes', cleanId);
  },

  async getAllNotes() {
    return this.getAllRecords('notes');
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getRecentNotes(sinceMs = 0, maxCount = 250): Promise<any[]> {
    const cutoff = Number(sinceMs) || 0;
    const limit = Math.max(1, Number(maxCount) || 250);
    const db = await this.getDB();
    if (!db) {
      const list = Array.from(this._memFallback.notes.values())
        .filter((r) => r && !r.deleted && (Number(r.updatedAt) || 0) >= cutoff)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      return list.slice(0, limit);
    }
    return this._runTx<any[]>(
      'notes',
      'readonly',
      (_tx, store, done) => {
        try {
          const index = store.index('updatedAt');
          const range = cutoff > 0 && typeof IDBKeyRange !== 'undefined' ? IDBKeyRange.lowerBound(cutoff) : null;
          const req = index.openCursor(range, 'prev');
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const results: any[] = [];
          req.onsuccess = (e) => {
            const cursor = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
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
        } catch {
          const req = store.getAll();
          req.onsuccess = () => {
            const all = Array.isArray(req.result) ? req.result : [];
            const filtered = all
              .filter((r) => r && !r.deleted && (Number(r.updatedAt) || 0) >= cutoff)
              .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
              .slice(0, limit);
            done(filtered);
          };
          req.onerror = () => done([]);
        }
      },
      [],
      4000,
    );
  },

  async deleteNote(cleanId: string): Promise<boolean> {
    return this.deleteRecord('notes', cleanId);
  },

  async clearNotes(): Promise<boolean> {
    return this.clearStore('notes');
  },

  async saveDoc(
    kindOrKey: string | Record<string, unknown>,
    docKeyOrRecord?: string | Record<string, unknown>,
    maybeRecord?: Record<string, unknown>,
  ): Promise<boolean> {
    if (maybeRecord !== undefined) {
      const docKey = `${String(kindOrKey)}:${String(docKeyOrRecord)}`;
      return this.putRecord('docs', { ...maybeRecord, id: docKey, kind: kindOrKey });
    }
    if (typeof kindOrKey === 'string' && docKeyOrRecord && typeof docKeyOrRecord === 'object') {
      return this.putRecord('docs', { ...docKeyOrRecord, id: kindOrKey });
    }
    return this.putRecord('docs', kindOrKey as Record<string, unknown>);
  },

  async getDoc(kindOrKey: string, maybeKey?: string) {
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

  async deleteDoc(kindOrKey: string, maybeKey?: string): Promise<boolean> {
    if (maybeKey !== undefined) {
      await this.deleteRecord('docs', `${kindOrKey}:${maybeKey}`);
      return this.deleteRecord('docs', maybeKey);
    }
    return this.deleteRecord('docs', kindOrKey);
  },

  async saveAsset(assetId: string | Record<string, unknown>, assetRecord?: Record<string, unknown>): Promise<boolean> {
    if (typeof assetId === 'string' && assetRecord && typeof assetRecord === 'object') {
      return this.putRecord('assets', { ...assetRecord, id: assetId });
    }
    return this.putRecord('assets', assetId as Record<string, unknown>);
  },

  async getAsset(assetId: string) {
    return this.getRecord('assets', assetId);
  },

  async getAllAssets() {
    return this.getAllRecords('assets');
  },

  async deleteAsset(assetId: string): Promise<boolean> {
    return this.deleteRecord('assets', assetId);
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async getRecordsByIndex(storeName: string, indexName: string, keyRangeOrValue: any): Promise<any[]> {
    const db = await this.getDB();
    if (!db) {
      if (!this._memFallback[storeName]) return [];
      const list = Array.from(this._memFallback[storeName].values()) as Array<Record<string, unknown>>;
      return list.filter((item) => item && item[indexName] === keyRangeOrValue);
    }
    return this._runTx<any[]>(
      storeName,
      'readonly',
      (_tx, store, done) => {
        if (!store.indexNames.contains(indexName)) {
          const req = store.getAll();
          req.onsuccess = () => {
            done(req.result ? req.result.filter((item) => item && item[indexName] === keyRangeOrValue) : []);
          };
          return;
        }
        const req = store.index(indexName).getAll(keyRangeOrValue);
        req.onsuccess = () => done(req.result || []);
      },
      [],
      5000,
    );
  },

  async clearStore(storeName: string): Promise<boolean> {
    const db = await this.getDB();
    if (!db) {
      if (this._memFallback[storeName]) this._memFallback[storeName].clear();
      return true;
    }
    return this._runTx(
      storeName,
      'readwrite',
      (tx, store, done) => {
        store.clear();
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  async appendWAL(entry: { id: string; type?: string; targetId?: string; payload?: unknown; timestamp?: number }): Promise<boolean> {
    if (!entry || !entry.id) return false;
    const rec = {
      id: entry.id,
      type: entry.type || 'note',
      targetId: entry.targetId || entry.id,
      payload: entry.payload || null,
      timestamp: entry.timestamp || Date.now(),
    };
    const db = await this.getDB();
    if (!db) {
      this._memFallback.wal.set(entry.id, rec);
      return true;
    }
    return this._runTx(
      'wal',
      'readwrite',
      (tx, store, done) => {
        store.put(rec);
        tx.oncomplete = () => done(true);
      },
      false,
      3000,
    );
  },

  async getPendingWAL() {
    const db = await this.getDB();
    if (!db) {
      const list = Array.from(this._memFallback.wal.values());
      list.sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
      return list;
    }
    return this._runTx<any[]>(
      'wal',
      'readonly',
      (_tx, store, done) => {
        const req = store.getAll();
        req.onsuccess = () => {
          const list = req.result || [];
          list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
          done(list);
        };
      },
      [],
      5000,
    );
  },

  async clearWAL(ids: string | string[] | null = null): Promise<boolean> {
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
    return this._runTx(
      'wal',
      'readwrite',
      (tx, store, done) => {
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
      },
      false,
      3000,
    );
  },

  async withLock<T>(resourceId: string, asyncFn: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      try {
        return await navigator.locks.request(`secretary_lock_${resourceId}`, asyncFn);
      } catch {
        // Fall back to in-process mutex
      }
    }

    if (!this._lockQueues) this._lockQueues = new Map();
    const prevPromise = this._lockQueues.get(resourceId) || Promise.resolve();

    let releaseLock!: () => void;
    const currentLockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    this._lockQueues.set(
      resourceId,
      prevPromise.then(
        () => currentLockPromise,
        () => currentLockPromise,
      ),
    );

    try {
      await prevPromise;
      return await asyncFn();
    } finally {
      releaseLock();
    }
  },

  _readAccounts(): { active: string; accounts: Record<string, { name: string; isGuest: boolean }> } {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(this._accountsKey) : null;
      const { active, accounts } = (raw ? JSON.parse(raw) : {}) || {};
      return { active: active || this.BASE_DB_NAME, accounts: accounts || {} };
    } catch {
      return { active: this.BASE_DB_NAME, accounts: {} };
    }
  },

  _writeAccounts(index: { active: string; accounts: Record<string, { name: string; isGuest: boolean }> }): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this._accountsKey, JSON.stringify(index));
    }
  },

  getAccount(): { userId: string; isGuest: boolean } | null {
    const entry = Object.entries(this._readAccounts().accounts).find(([, { name }]) => name === this.DB_NAME);
    return entry ? { userId: entry[0], isGuest: entry[1].isGuest } : null;
  },

  hasAccount(userId: string): boolean {
    return Object.prototype.hasOwnProperty.call(this._readAccounts().accounts, userId);
  },

  useAccount(userId: string, { isGuest = false, isOwnData = false }: { isGuest?: boolean; isOwnData?: boolean } = {}): void {
    const { accounts } = this._readAccounts();
    if (isOwnData) {
      for (const [id, { name }] of Object.entries(accounts)) if (name === this.DB_NAME) delete accounts[id];
    }
    const name = isOwnData ? this.DB_NAME : accounts[userId]?.name || `${this.BASE_DB_NAME}-${userId}`;
    accounts[userId] = { name, isGuest };
    this._writeAccounts({ active: name, accounts });
    this._openDatabase(name);
  },

  _openDatabase(name: string): void {
    if (name === this.DB_NAME) return;
    this._closeDatabase();
    this._closedMemFallbacks.set(this.DB_NAME, this._memFallback);
    this._memFallback = this._closedMemFallbacks.get(name) || createMemoryStores();
    this.DB_NAME = name;
  },

  _closeDatabase(): void {
    try {
      this._db?.close();
    } catch {}
    this._db = null;
    this._openPromise = null;
  },

  async hasUnsentEditsOfOtherAccounts(): Promise<boolean> {
    const names = new Set(Object.values(this._readAccounts().accounts).map(({ name }) => name));
    names.delete(this.DB_NAME);
    for (const name of names) {
      const other = Object.assign(Object.create(this), {
        DB_NAME: name,
        _db: null,
        _openPromise: null,
        _memFallback: this._closedMemFallbacks.get(name) || createMemoryStores(),
      });
      const hasEdits =
        (await other.getPendingWAL()).length > 0 ||
        (await other.getAllDocs()).some((record: { kind?: string }) => record?.kind === 'locked-edit');
      other._closeDatabase();
      if (hasEdits) return true;
    }
    return false;
  },

  async deleteDatabase(): Promise<boolean> {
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

    const idb = getIndexedDBFactory();
    if (idb && typeof idb.deleteDatabase === 'function') {
      return new Promise((resolve) => {
        const req = idb.deleteDatabase(name);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(true);
      });
    }
    return true;
  },
};

VaultIDBStorage.DB_NAME = VaultIDBStorage._readAccounts().active;

export function installVaultIdb(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).VaultIDBStorage = VaultIDBStorage;
  }
  if (typeof self !== 'undefined') {
    (self as unknown as Record<string, unknown>).VaultIDBStorage = VaultIDBStorage;
  }
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).VaultIDBStorage = VaultIDBStorage;
  }
}
