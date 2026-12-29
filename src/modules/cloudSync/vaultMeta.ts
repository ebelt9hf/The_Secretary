import { _getGlobalScope } from './scope';
import { definePart } from './service';
import type { FirebaseVaultMeta, FirebaseDocRecord, FirebaseAssetRecord, VaultError } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare function t(key: string, params?: Record<string, unknown>): string;

/** The description of the vault in the cloud, and a vault that was deleted on another device. */
export const vaultMetaPart = definePart({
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
    let isCodeFree: boolean | undefined = true;
    try {
      const bridge = this._getBridge();
      if (!bridge) throw new Error('Firebase is not connected');
      const inviteCode = this.isEtienneFirebase() ? this.getInviteCode() : null;
      if (inviteCode) isCodeFree = await bridge.joinWithInvite?.(userId, inviteCode);
      isCreated = await bridge.createVaultMeta(userId, vaultMeta);
    } catch (e) {
      if (isCodeFree === false) {
        this.clearInviteCode(); // the setup asks for another one
        throw this._vaultError('invite-used', 'sync.inviteCodeUsed', e);
      }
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
});
