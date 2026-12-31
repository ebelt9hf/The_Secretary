import { _getGlobalScope } from './scope';
import { definePart } from './service';
import { isVaultLoginEmail } from './vaultLogin';
import type { FirebaseConfigShape, FirebaseVaultMeta, FirebaseSettingsShape, FirebaseAuthUser } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const settings: FirebaseSettingsShape | undefined;
declare function saveFolderSettingsDebounced(): void;

/** Signing in and out, and the data of each account on this device. */
export const accountPart = definePart({
  // ── Email / Password & User Auth API ──
  getAuthUser(): { uid: string | null; email: string | null; isAnonymous: boolean; isVaultLogin: boolean; linkedProviders: string[] } {
    const bridge = this._getBridge();
    const bridgeUser = bridge?.getUser?.();
    const providers = (bridge?.getLinkedProviders?.()) || [];
    const isVaultLogin = providers.some((provider) => isVaultLoginEmail((provider as { email?: string })?.email))
      || isVaultLoginEmail(bridgeUser?.email);
    // The address of a vault login is made up, so nobody should see it or get mail there
    const email = (bridgeUser && bridgeUser.email) || this.state.userEmail || null;
    return {
      uid: (bridgeUser && bridgeUser.uid) || (this.state.userId !== 'default_user' ? this.state.userId : null),
      email: isVaultLoginEmail(email) ? null : email,
      isAnonymous: bridgeUser ? !!bridgeUser.isAnonymous : !!this.state.isAnonymous,
      isVaultLogin,
      linkedProviders: providers.filter((provider) => !isVaultLoginEmail((provider as { email?: string })?.email))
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
      this.state.userEmail = isVaultLoginEmail(user.email) ? null : user.email || this.state.userEmail;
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
    this.state.userEmail = isVaultLoginEmail(user.email) ? null : user.email || email;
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
   * undefined if that is not known.
   */
  async _openAccountData(
    cloudMeta?: FirebaseVaultMeta | null,
    { isNewVault = false }: { isNewVault?: boolean } = {},
  ): Promise<void> {
    const isGuest = this.state.isAnonymous || !this._authUid;
    const userId = this._authUid;
    const owner = VaultIDBStorage.getAccount();
    if (!userId || owner?.userId === userId) return;

    const ownMeta = await this._readOwnVaultMeta();
    const hasVaultData = Boolean(ownMeta) || (await VaultIDBStorage.getPendingWAL()).length > 0;
    const vaultId = (typeof settings !== 'undefined' && settings?.vaultId) || '';
    let isOwnData = false;
    if (isGuest && !isNewVault) {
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
        const isSameSession = !isNewVault && !this._hasSignedIn;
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
    this.state.userId = userId;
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
});
