import { definePart } from './service';
import type { FirebaseSettingsShape } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const settings: FirebaseSettingsShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function saveFolderSettingsDebounced(): void;

/** Deleting the data on this device, in the cloud, and the account. */
export const removalPart = definePart({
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
});
