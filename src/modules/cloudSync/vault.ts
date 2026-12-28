import { SyncBroadcastBus } from './broadcast';
import { _getGlobalScope, _isMainWindow } from './scope';
import { definePart } from './service';
import type {
  FirebaseConfigShape,
  FirebaseVaultMeta,
  FirebaseSettingsShape,
  FirebaseNoteRecord,
  FirebaseManifestEntry,
} from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const CryptoEngine: typeof import('../cryptoEngine').CryptoEngine;
declare const settings: FirebaseSettingsShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function saveFolderSettingsDebounced(): void;

/** Setting up, linking, unlocking and locking the vault, and changing its passphrase. */
export const vaultPart = definePart({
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
});
