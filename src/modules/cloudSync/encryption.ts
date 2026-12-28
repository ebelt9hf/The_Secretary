import { SyncBroadcastBus } from './broadcast';
import { _getGlobalScope } from './scope';
import { definePart } from './service';
import type {
  FirebaseVaultMeta,
  FirebaseNoteRecord,
  FirebaseBridgeApi,
  RecordKind,
  EncryptedRecord,
  StoredEntry,
} from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const CryptoEngine: typeof import('../cryptoEngine').CryptoEngine;

/** Encryption of the records, and the change to a new key. */
export const encryptionPart = definePart({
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
});
