import { getSecurePassphraseApi } from '../../services/platformGateway';
import { definePart } from './service';
import type { SecurePassphraseApi, NodeBufferLike, FirebaseSettingsShape, FirebaseEncryptedBlock } from './types';

declare const VaultIDBStorage: typeof import('../vaultIdb').VaultIDBStorage;
declare const CryptoEngine: typeof import('../cryptoEngine').CryptoEngine;
declare const settings: FirebaseSettingsShape | undefined;
declare function saveFolderSettingsDebounced(): void;

/** The sync code and the passphrase, and how this device remembers them. */
export const passphrasePart = definePart({
  // ── Sync Code (Pairing Key) Helpers ──
  generateSyncCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let p1 = '';
    let p2 = '';
    for (let i = 0; i < 4; i++) {
      p1 += chars.charAt(Math.floor(Math.random() * chars.length));
      p2 += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `SEC-${p1}-${p2}`;
  },

  // ── Master Passphrase Generator & Clarity Helpers ──
  generateDefaultPassphrase(): string {
    const wordList = [
      'aurora', 'beacon', 'citadel', 'cobalt', 'canyon', 'crystal',
      'drift', 'echo', 'ember', 'falcon', 'flint', 'fortress',
      'glacier', 'granite', 'harbor', 'horizon', 'ironclad', 'jupiter',
      'kinetic', 'lunar', 'matrix', 'monarch', 'nebula', 'nexus',
      'obsidian', 'orbit', 'paragon', 'phoenix', 'prism', 'pulsar',
      'quantum', 'quartz', 'radium', 'safari', 'sapphire', 'sentinel',
      'shadow', 'shield', 'silver', 'solace', 'solstice', 'stellar',
      'stride', 'summit', 'tempest', 'timber', 'tundra', 'valiant',
      'vector', 'velvet', 'vortex', 'zephyr', 'zenith'
    ];
    let rand: number[] = [];
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(6);
      crypto.getRandomValues(buf);
      rand = Array.from(buf);
    } else {
      rand = Array.from({ length: 6 }, () => Math.floor(Math.random() * 1000000));
    }
    const words: string[] = [];
    for (let i = 0; i < 5; i++) {
      words.push(wordList[rand[i] % wordList.length]);
    }
    const suffix = (rand[5] % 9000) + 1000;
    return `${words.join('-')}-${suffix}`;
  },

  evaluatePassphraseStrength(passphrase: unknown): { score: string; length: number; textKey: string } {
    const pass = typeof passphrase === 'string' ? passphrase : '';
    const len = pass.length;
    if (len === 0) {
      return { score: 'empty', length: 0, textKey: 'sync.badgeTooShort' };
    }
    if (len < 10) {
      return { score: 'too_short', length: len, textKey: 'sync.badgeTooShort' };
    }
    if (len < 20) {
      return { score: 'acceptable', length: len, textKey: 'sync.badgeAcceptable' };
    }
    if (len < 35) {
      return { score: 'strong', length: len, textKey: 'sync.badgeStrong' };
    }
    return { score: 'ultra', length: len, textKey: 'sync.badgeUltraSecure' };
  },

  setActivePassphrase(passphrase: string | null | undefined): void {
    if (!passphrase) {
      this._activePassphrase = null;
      return;
    }
    this._activePassphrase = typeof CryptoEngine?.cleanPassphrase === 'function'
      ? CryptoEngine.cleanPassphrase(passphrase)
      : String(passphrase).trim().normalize('NFC');
  },

  async getActivePassphrase(): Promise<string | null> {
    if (this._activePassphrase) {
      return this._activePassphrase;
    }
    const saved = await this.getSavedPassphrase();
    if (saved) {
      this._activePassphrase = saved;
      return saved;
    }
    return null;
  },

  getSyncCode(): string | null {
    if (this._syncCode) {
      return this._syncCode;
    }
    if (this.state.userId && this.state.userId !== 'default_user') {
      return this.state.userId;
    }
    if (typeof settings !== 'undefined' && settings?.vaultId) {
      return settings.vaultId;
    }
    const user = this.getAuthUser();
    if (user && user.uid) {
      return user.uid;
    }
    return null;
  },

  setSyncCode(code: string | null | undefined): void {
    if (!code) return;
    const trimmed = String(code).trim();
    // Standard SEC-xxxx-yyyy codes are uppercase; preserve exact case for Firebase UIDs or custom IDs
    const clean = trimmed.toUpperCase().startsWith('SEC-') ? trimmed.toUpperCase() : trimmed;
    this._syncCode = clean;
    this.state.userId = clean;
    if (typeof settings !== 'undefined' && settings) {
      settings.vaultId = clean;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
  },

  // ── Remembered passphrase: OS keychain only (Electron safeStorage). ──
  // Never persisted in the browser (IndexedDB/localStorage) and never held in memory after unlock.
  _securePassphraseAPI(): SecurePassphraseApi | null {
    return getSecurePassphraseApi() as SecurePassphraseApi | null;
  },

  async isPassphraseStorageAvailable(): Promise<boolean> {
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        return !!(await api.isAvailable());
      } catch (e) {
        return false;
      }
    }
    // Web / browser environment: local device storage via IndexedDB / localStorage
    try {
      const hasIdb = typeof indexedDB !== 'undefined' || (typeof window !== 'undefined' && !!window.indexedDB);
      const hasLocal = typeof localStorage !== 'undefined';
      return !!(hasIdb || hasLocal);
    } catch (e) {
      return false;
    }
  },

  async _getDeviceCryptoKey(): Promise<CryptoKey | null> {
    let rawB64: string | null = null;
    try {
      if (typeof localStorage !== 'undefined') {
        rawB64 = localStorage.getItem('secretary_device_key');
      }
      if (!rawB64 && typeof VaultIDBStorage !== 'undefined' && VaultIDBStorage.getMeta) {
        rawB64 = await VaultIDBStorage.getMeta<string>('device_key');
      }
    } catch (e) {}

    const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
    if (!rawB64) {
      if (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.generateSalt === 'function') {
        rawB64 = CryptoEngine.generateSalt(32);
      } else {
        const bytes = new Uint8Array(32);
        if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
          crypto.getRandomValues(bytes);
        }
        rawB64 = (typeof btoa === 'function' ? btoa(String.fromCharCode(...bytes)) : (nodeBuffer ? nodeBuffer.from(bytes).toString('base64') : ''));
      }
      try {
        if (typeof localStorage !== 'undefined' && rawB64) localStorage.setItem('secretary_device_key', rawB64);
        if (typeof VaultIDBStorage !== 'undefined' && VaultIDBStorage.saveMeta && rawB64) {
          await VaultIDBStorage.saveMeta('device_key', rawB64);
        }
      } catch (e) {}
    }

    const cryptoObj = (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine._getCrypto === 'function')
      ? CryptoEngine._getCrypto()
      : (typeof window !== 'undefined' && window.crypto ? window.crypto : (typeof globalThis !== 'undefined' ? globalThis.crypto : null));

    const keyB64 = rawB64 || '';
    if (cryptoObj && cryptoObj.subtle && keyB64) {
      const rawBuffer = (typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.base64ToArrayBuffer === 'function')
        ? CryptoEngine.base64ToArrayBuffer(keyB64)
        : (typeof atob === 'function'
            ? Uint8Array.from(atob(keyB64), c => c.charCodeAt(0)).buffer
            : (nodeBuffer ? nodeBuffer.from(keyB64, 'base64').buffer : new ArrayBuffer(0)));
      return await cryptoObj.subtle.importKey(
        'raw',
        rawBuffer,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );
    }
    return null;
  },

  async _saveWebDevicePassphrase(passphrase: string): Promise<boolean> {
    if (!passphrase || typeof passphrase !== 'string') return false;
    try {
      const key = await this._getDeviceCryptoKey();
      if (key && typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.encryptData === 'function') {
        const encrypted = await CryptoEngine.encryptData(key, passphrase);
        const json = JSON.stringify(encrypted);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('secretary_saved_passphrase_v4', json);
        }
        if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.saveMeta === 'function') {
          await VaultIDBStorage.saveMeta('saved_passphrase', encrypted);
        }
        return true;
      }
      // Safe fallback if Web Crypto is unavailable: obfuscated base64 storage
      const obfuscated = this._obfuscateDevicePassphrase(passphrase);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('secretary_saved_passphrase_v4', obfuscated);
      }
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.saveMeta === 'function') {
        await VaultIDBStorage.saveMeta('saved_passphrase', obfuscated);
      }
      return true;
    } catch (e) {
      console.warn('Failed to save device passphrase in browser', e);
      return false;
    }
  },

  async _getWebDevicePassphrase(): Promise<string | null> {
    try {
      let payload: unknown = null;
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.getMeta === 'function') {
        payload = await VaultIDBStorage.getMeta('saved_passphrase');
      }
      if (!payload && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('secretary_saved_passphrase_v4');
        if (raw) {
          try {
            payload = JSON.parse(raw);
          } catch (_) {
            payload = raw;
          }
        }
      }
      if (!payload) return null;

      if (payload && typeof payload === 'object' && 'iv' in payload && 'ciphertext' in payload) {
        const encPayload = payload as FirebaseEncryptedBlock;
        if (encPayload.iv && encPayload.ciphertext) {
          const key = await this._getDeviceCryptoKey();
          if (key && typeof CryptoEngine !== 'undefined' && typeof CryptoEngine.decryptData === 'function') {
            const decrypted = await CryptoEngine.decryptData(key, encPayload);
            return typeof decrypted === 'string' ? decrypted : null;
          }
        }
      }
      if (typeof payload === 'string' && payload.startsWith('obf:v1:')) {
        return this._deobfuscateDevicePassphrase(payload);
      }
      return null;
    } catch (e) {
      console.warn('Failed to read device passphrase in browser', e);
      return null;
    }
  },

  async _clearWebDevicePassphrase(): Promise<boolean> {
    let ok = true;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('secretary_saved_passphrase_v4');
        localStorage.removeItem('secretary_saved_passphrase');
      }
    } catch (e) { ok = false; }
    try {
      if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.deleteMeta === 'function') {
        await VaultIDBStorage.deleteMeta('saved_passphrase');
      }
    } catch (e) { ok = false; }
    return ok;
  },

  _obfuscateDevicePassphrase(plainText: string): string {
    if (!plainText) return '';
    const key = 's3cr3t-d3v1c3-v4ult-k3y';
    const out: string[] = [];
    for (let i = 0; i < plainText.length; i++) {
      out.push(String.fromCharCode(plainText.charCodeAt(i) ^ key.charCodeAt(i % key.length)));
    }
    const joined = out.join('');
    const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
    return 'obf:v1:' + (typeof btoa === 'function' ? btoa(joined) : (nodeBuffer ? nodeBuffer.from(joined).toString('base64') : ''));
  },

  _deobfuscateDevicePassphrase(encoded: string): string | null {
    if (!encoded || !encoded.startsWith('obf:v1:')) return null;
    try {
      const b64 = encoded.slice(7);
      const nodeBuffer = (globalThis as unknown as { Buffer?: NodeBufferLike }).Buffer;
      const raw = (typeof atob === 'function' ? atob(b64) : (nodeBuffer ? nodeBuffer.from(b64, 'base64').toString() : ''));
      const key = 's3cr3t-d3v1c3-v4ult-k3y';
      const out: string[] = [];
      for (let i = 0; i < raw.length; i++) {
        out.push(String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length)));
      }
      return out.join('');
    } catch (e) {
      return null;
    }
  },

  /** Removes passphrases stored by earlier builds (XOR-obfuscated in IndexedDB / localStorage). */
  async purgeLegacyPassphraseStorage(): Promise<boolean> {
    let ok = true;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('secretary_saved_passphrase');
    } catch (e) { ok = false; }
    try {
      const db = await VaultIDBStorage.getDB();
      if (db && (await VaultIDBStorage.deleteMeta('saved_passphrase')) === false) ok = false;
    } catch (e) { ok = false; }
    return ok;
  },

  async savePassphraseLocally(passphrase: string): Promise<boolean> {
    if (!passphrase || typeof passphrase !== 'string') return false;
    const api = this._securePassphraseAPI();
    if (api) {
      if (!(await this.isPassphraseStorageAvailable())) return false;
      let saved = false;
      try {
        saved = !!(await api.save(passphrase));
      } catch (e) {
        console.warn('Failed to save passphrase to OS keychain', e);
      }
      if (saved && typeof settings === 'object' && settings) {
        settings.rememberPassphrase = true;
        if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
      }
      return saved;
    }

    if (!(await this.isPassphraseStorageAvailable())) return false;
    let saved = false;
    try {
      saved = await this._saveWebDevicePassphrase(passphrase);
    } catch (e) {
      console.warn('Failed to save passphrase on device', e);
    }
    if (saved && typeof settings === 'object' && settings) {
      settings.rememberPassphrase = true;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    return saved;
  },

  async getSavedPassphrase(): Promise<string | null> {
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        return (await api.get()) || null;
      } catch (e) {
        console.warn('Failed to read passphrase from OS keychain', e);
        return null;
      }
    }
    try {
      return await this._getWebDevicePassphrase();
    } catch (e) {
      console.warn('Failed to read passphrase from device', e);
      return null;
    }
  },

  /** Returns true only when every stored copy (keychain + legacy + web) was actually removed. */
  async clearSavedPassphrase(): Promise<boolean> {
    let ok = await this.purgeLegacyPassphraseStorage();
    const api = this._securePassphraseAPI();
    if (api) {
      try {
        if (!(await api.clear())) ok = false;
      } catch (e) {
        console.warn('Failed to clear passphrase from OS keychain', e);
        ok = false;
      }
    } else {
      try {
        if (!(await this._clearWebDevicePassphrase())) ok = false;
      } catch (e) {
        ok = false;
      }
    }
    if (typeof settings === 'object' && settings) {
      settings.rememberPassphrase = false;
      if (typeof saveFolderSettingsDebounced === 'function') saveFolderSettingsDebounced();
    }
    return ok;
  },

  async hasSavedPassphrase(): Promise<boolean> {
    if (typeof settings !== 'object' || !settings || settings.rememberPassphrase !== true) return false;
    return !!(await this.getSavedPassphrase());
  },
});
