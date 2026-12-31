import { definePart } from './service';
import type { FirebaseAuthUser } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const CryptoEngine: typeof import('../cryptoEngine').CryptoEngine;
declare function t(key: string, params?: Record<string, unknown>): string;

const CODES_KEY = 'secretary_vault_codes'; // { <uid>: code }, only to show it. Not secret.
const PENDING_KEY = 'vault_login_pending';
const LOGIN_EMAIL = /^vault-[0-9a-f]{40}@/;
const REJECTED = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'];

const codeOf = (e: unknown): string => (e as { code?: string })?.code || '';
/** In an own Firebase project, this way to sign in must be turned on first. */
const isSignInOff = (e: unknown): boolean => ['auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(codeOf(e));
export const isVaultLoginEmail = (email: string | null | undefined): boolean => LOGIN_EMAIL.test(email || '');

/**
 * Accounts without an email address. People sign in with a vault code (their invite code, or a generated one in
 * their own Firebase project) and the passphrase. Firebase gets an address and a password that are derived from
 * these. The passphrase cannot be read from them, and they do not open the vault.
 */
export const vaultLoginPart = definePart({
  normalizeVaultCode(code: string | null | undefined): string {
    return String(code || '').trim().toUpperCase().replace(/[\s_]+/g, '-');
  },

  async _deriveVaultLogin(code: string, passphrase: string): Promise<{ email: string; password: string }> {
    const { subtle } = CryptoEngine._getCrypto();
    const encode = (text: string) => new TextEncoder().encode(text);
    const name = this.normalizeVaultCode(code);
    const hash = new Uint8Array(await subtle.digest('SHA-256', encode(`secretary:vault-code:${name}`)));
    const id = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 40);
    // Its own salt: the result has nothing in common with the key of the vault, whose salt is random
    const base = await subtle.importKey('raw', encode(CryptoEngine.cleanPassphrase(passphrase)), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encode(`secretary:vault-login:${name}`), iterations: CryptoEngine.KDF_ITERATIONS },
      base, 256,
    );
    // The domain is this app's own and receives no mail. The start of the password satisfies any password policy.
    return { email: `vault-${id}@secretary-98cdd.firebaseapp.com`, password: `Aa1!${CryptoEngine.arrayBufferToBase64(bits)}` };
  },

  _readVaultCodes(): Record<string, string> {
    try {
      return JSON.parse(localStorage.getItem(CODES_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  },

  _rememberVaultCode(userId: string, code: string): void {
    try {
      localStorage.setItem(CODES_KEY, JSON.stringify({ ...this._readVaultCodes(), [userId]: this.normalizeVaultCode(code) }));
    } catch (e) {}
  },

  /** What the user signs in with, together with the passphrase. Null for other accounts. */
  getVaultCode(): string | null {
    const userId = VaultIDBStorage.getAccount?.()?.userId || this._getBridge()?.getUser?.()?.uid || '';
    return this._readVaultCodes()[userId] || null;
  },

  async signInWithVaultCode(code: string, passphrase: string): Promise<FirebaseAuthUser | null> {
    await this.ensureBridgeInitialized();
    const bridge = this._getBridge();
    if (!bridge?.signInWithEmail) throw new Error('Firebase Authentication is not available');
    const { email, password } = await this._deriveVaultLogin(code, passphrase);
    let user: FirebaseAuthUser | null;
    try {
      user = await bridge.signInWithEmail(email, password);
    } catch (e) {
      if (isSignInOff(e)) throw this._vaultError('sign-in-off', 'sync.emailSignInOff', e);
      throw REJECTED.includes(codeOf(e)) ? this._vaultError('login-rejected', 'sync.vaultLoginRejected', e) : e;
    }
    if (user?.uid) {
      this._rememberVaultCode(user.uid, code);
      await this._enterAccount(user, null);
    }
    return user;
  },

  /** Creates the account, not the vault. An earlier attempt that stopped before the vault existed is continued. */
  async signUpWithVaultCode(code: string, passphrase: string): Promise<FirebaseAuthUser | null> {
    await this.ensureBridgeInitialized();
    const bridge = this._getBridge();
    if (!bridge?.signUpWithEmail) throw new Error('Firebase Authentication is not available');
    const { email, password } = await this._deriveVaultLogin(code, passphrase);
    const current = bridge.getUser?.();
    let user: FirebaseAuthUser | null;
    if (current?.email === email && !(await this._readCloudVaultMeta(current.uid))) {
      await bridge.setLoginPassword?.(password); // the user may have chosen another passphrase since then
      user = current;
    } else {
      try {
        user = await bridge.signUpWithEmail(email, password);
      } catch (e) {
        if (isSignInOff(e)) throw this._vaultError('sign-in-off', 'sync.emailSignInOff', e);
        if (codeOf(e) !== 'auth/email-already-in-use') throw e;
        user = await bridge.signInWithEmail!(email, password).catch((error: unknown) => {
          throw REJECTED.includes(codeOf(error)) ? this._vaultError('code-used', 'sync.vaultCodeUsed', error) : error;
        });
      }
    }
    if (user?.uid) {
      this._rememberVaultCode(user.uid, code);
      await this._enterAccount(user, null);
    }
    return user;
  },

  // ── Vaults from before there was this login: only the device that created them can open them ──

  needsVaultLogin(): boolean {
    const user = this._getBridge()?.getUser?.();
    const owner = VaultIDBStorage.getAccount?.();
    return this.state.engine === 'firebase' && Boolean(user?.isAnonymous && owner?.isGuest) && user?.uid === owner?.userId;
  },

  /** Gives such a vault a login. The account and its data stay the same. Resolves to the code to sign in with. */
  async addVaultLogin(passphrase: string): Promise<string> {
    const { vaultMeta, userId } = this.state;
    const bridge = this._getBridge();
    if (!this.needsVaultLogin() || !vaultMeta || !bridge?.linkEmail) throw new Error('This vault needs no login');
    if (!(await CryptoEngine.verifyPassphrase(passphrase, vaultMeta)).valid) {
      throw this._vaultError('wrong-passphrase', 'sync.incorrectPassphrase');
    }
    const inviteCode = await bridge.getMemberCode?.(userId);
    const link = async (code: string): Promise<string> => {
      const { email, password } = await this._deriveVaultLogin(code, passphrase);
      const user = await bridge.linkEmail!(email, password);
      if (!user?.uid) throw new Error('Firebase Authentication is not available');
      this._rememberVaultCode(user.uid, code);
      return code;
    };
    let code: string;
    try {
      code = await link(inviteCode || this.generateSyncCode());
    } catch (e) {
      if (isSignInOff(e)) throw this._vaultError('sign-in-off', 'sync.emailSignInOff', e);
      if (codeOf(e) !== 'auth/email-already-in-use') throw e;
      code = await link(this.generateSyncCode());
    }
    this.state.isAnonymous = false;
    this.state.userEmail = null;
    VaultIDBStorage.useAccount(userId, { isOwnData: true });
    this._notifyStatus();
    return code;
  },

  // ── Staying signed in when the passphrase changes ──

  /**
   * Firebase signs the other devices out when the passphrase changes. Signs in again with the passphrase that the
   * user enters to unlock. Resolves to false if the cloud refuses it, true if it was accepted or cannot be asked.
   */
  async _signInAgain(passphrase: string): Promise<boolean> {
    const owner = VaultIDBStorage.getAccount?.();
    const code = owner && !owner.isGuest ? this._readVaultCodes()[owner.userId] : null;
    if (!code || !this._isOnline()) return true;
    try {
      await this.signInWithVaultCode(code, passphrase);
    } catch (e) {
      if (codeOf(e) === 'login-rejected') return false;
      console.warn('Signing in again failed', e);
    }
    return true;
  },

  /** Kept until the login has the new passphrase, so that an interrupted change is completed at the next unlock. */
  async _keepOldLogin(oldPass: string): Promise<void> {
    const code = this.getVaultCode();
    if (!code || !this.getAuthUser().isVaultLogin) return;
    if (await VaultIDBStorage.getMeta(PENDING_KEY)) return; // an even older one, which still applies
    const key = await this._getDeviceCryptoKey();
    if (!key) return;
    const { password } = await this._deriveVaultLogin(code, oldPass);
    await VaultIDBStorage.saveMeta(PENDING_KEY, await CryptoEngine.encryptData(key, password));
  },

  /** `passphrase` must be the one that opens the vault. Resolves to false if the login still has the old one. */
  async _finishLoginChange(passphrase: string): Promise<boolean> {
    const pending = await VaultIDBStorage.getMeta<{ iv: string; ciphertext: string }>(PENDING_KEY).catch(() => null);
    if (!pending) return true;
    const code = this.getVaultCode();
    const bridge = this._getBridge();
    const key = await this._getDeviceCryptoKey();
    if (!code || !key || !bridge?.changeLoginPassword) return false;
    try {
      const oldPassword = await CryptoEngine.decryptData<string>(key, pending);
      const { email, password } = await this._deriveVaultLogin(code, passphrase);
      if (oldPassword !== password) {
        try {
          await bridge.changeLoginPassword(email, oldPassword, password);
        } catch (e) {
          if (!REJECTED.includes(codeOf(e))) throw e;
          await bridge.signInWithEmail!(email, password); // it was changed, and only the answer was lost
        }
      }
      await VaultIDBStorage.deleteMeta(PENDING_KEY);
      return true;
    } catch (e) {
      console.warn('The login still has the previous passphrase', e);
      return false;
    }
  },

  // ── Invite codes ──

  /** True if this account needs an invite code to create its vault. Throws if the cloud cannot be asked. */
  async needsInviteToCreate(): Promise<boolean> {
    if (!this.isEtienneFirebase()) return false;
    const bridge = this._getBridge();
    const userId = this._authUid;
    if (!bridge || !userId) return false;
    if (await bridge.getMemberCode?.(userId)) return false;
    const code = this.getInviteCode();
    if (!code) return true;
    return (await this.checkInviteCode(code)) !== 'free';
  },

  /** 'used' if the code belongs to another account. Throws if the cloud cannot be asked. */
  async checkInviteCode(rawCode: string): Promise<'free' | 'used' | 'invalid'> {
    if (!rawCode.trim()) return 'invalid';
    await this.ensureBridgeInitialized();
    const result = await this._getBridge()?.checkInviteCode?.(rawCode);
    if (result?.reason === 'not_found') return 'invalid';
    if (!result?.valid) throw new Error(t('sync.vaultCheckFailed'));
    if (!result.owner) return 'free';
    // This account may have taken it before its vault was created
    return result.owner === this._authUid && !(await this._readCloudVaultMeta(this._authUid)) ? 'free' : 'used';
  },
});
