/**
 * Zero-Knowledge End-to-End Encryption Engine (E2EE).
 * Replaces legacy `js/app-crypto.js`.
 */

export interface EncryptedPayload {
  iv: string;
  ciphertext: string;
}

export interface VaultMeta {
  salt: string;
  canaryIv: string;
  canaryCiphertext: string;
  kdfIterations: number;
  algorithm: string;
  createdAt?: string;
  wrappedKey?: EncryptedPayload;
  /** 2: the data key is random, and each record is bound to its id and version. */
  dataFormat?: number;
  /** Tells which records are encrypted with this data key. Not secret. */
  keyId?: string;
  /** While the data is being encrypted again: the key it had before, encrypted with the new one. */
  previousKey?: EncryptedPayload & { keyId?: string };
}

const VAULT_CONTEXT = 'secretary:vault';
const PREVIOUS_KEY_CONTEXT = 'secretary:previous-key';

export const CryptoEngine = {
  KDF_ITERATIONS: 600000,
  MIN_KDF_ITERATIONS: 100000, // that of the first vaults. Key data with less was tampered with.
  KDF_HASH: 'SHA-256',
  CIPHER_ALGO: 'AES-GCM',
  KEY_LENGTH: 256,
  IV_LENGTH: 12,
  SALT_LENGTH: 16,
  CANARY_PAYLOAD: 'secretary-vault-verified-v4',

  _getCrypto(): Crypto {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      return window.crypto;
    }
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    throw new Error('Web Crypto API (crypto.subtle) is not supported in this environment');
  },

  arrayBufferToBase64(buffer: ArrayBufferLike): string {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const NodeBuffer = (globalThis as unknown as Record<string, any>).Buffer;
    if (typeof NodeBuffer !== 'undefined') {
      return NodeBuffer.from(buffer).toString('base64');
    }
    const bytes = new Uint8Array(buffer) as Uint8Array & { toBase64?: () => string };
    if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
    const CHUNK_SIZE = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK_SIZE)));
    }
    if (typeof btoa === 'function') {
      return btoa(binary);
    }
    throw new Error('No Base64 encoder available');
  },

  base64ToArrayBuffer(base64: string): ArrayBuffer {
    // Built into newer browsers, and many times quicker
    const { fromBase64 } = Uint8Array as unknown as { fromBase64?: (text: string) => Uint8Array<ArrayBuffer> };
    if (typeof fromBase64 === 'function') return fromBase64.call(Uint8Array, base64).buffer;
    if (typeof atob === 'function') {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes.buffer;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const NodeBuffer = (globalThis as unknown as Record<string, any>).Buffer;
    if (typeof NodeBuffer !== 'undefined') {
      const buf = NodeBuffer.from(base64, 'base64');
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    throw new Error('No Base64 decoder available');
  },

  generateRandomBytes(length: number): Uint8Array {
    const cryptoObj = this._getCrypto();
    const bytes = new Uint8Array(length);
    cryptoObj.getRandomValues(bytes);
    return bytes;
  },

  generateSalt(length = 16): string {
    return this.arrayBufferToBase64(this.generateRandomBytes(length).buffer);
  },

  generateIv(length = 12): string {
    return this.arrayBufferToBase64(this.generateRandomBytes(length).buffer);
  },

  async deriveKey(
    passphrase: string,
    saltBase64: string,
    iterations = 0,
    isExtractable = false,
  ): Promise<CryptoKey> {
    if (!passphrase || typeof passphrase !== 'string') {
      throw new Error('Passphrase must be a non-empty string');
    }
    if (!saltBase64 || typeof saltBase64 !== 'string') {
      throw new Error('Salt must be a valid base64 string');
    }

    const cryptoObj = this._getCrypto();
    const enc = new TextEncoder();
    const passBuffer = enc.encode(passphrase);
    const saltBuffer = this.base64ToArrayBuffer(saltBase64);

    try {
      const baseKey = await cryptoObj.subtle.importKey('raw', passBuffer, { name: 'PBKDF2' }, false, ['deriveKey']);

      const derivedKey = await cryptoObj.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations: iterations || this.KDF_ITERATIONS,
          hash: this.KDF_HASH,
        },
        baseKey,
        {
          name: this.CIPHER_ALGO,
          length: this.KEY_LENGTH,
        },
        isExtractable,
        ['encrypt', 'decrypt'],
      );

      return derivedKey;
    } finally {
      passBuffer.fill(0);
    }
  },

  /** The context is not secret and not stored. Decrypting needs the same one, so a record cannot pass for another. */
  async encryptData(key: CryptoKey, data: unknown, context = ''): Promise<EncryptedPayload> {
    if (!key) throw new Error('CryptoKey is required for encryption');
    const cryptoObj = this._getCrypto();
    const ivBytes = this.generateRandomBytes(this.IV_LENGTH);

    const rawString = typeof data === 'string' ? data : JSON.stringify(data);
    const enc = new TextEncoder();
    const plainBuffer = enc.encode(rawString);

    const cipherBuffer = await cryptoObj.subtle.encrypt(
      {
        name: this.CIPHER_ALGO,
        iv: ivBytes as BufferSource,
        ...(context ? { additionalData: enc.encode(context) } : {}),
      },
      key,
      plainBuffer,
    );

    return {
      iv: this.arrayBufferToBase64(ivBytes.buffer),
      ciphertext: this.arrayBufferToBase64(cipherBuffer),
    };
  },

  async decryptData<T = unknown>(key: CryptoKey, payload: EncryptedPayload, context = ''): Promise<T> {
    if (!key) throw new Error('CryptoKey is required for decryption');
    if (!payload || !payload.iv || !payload.ciphertext) {
      throw new Error('Invalid encrypted payload: missing iv or ciphertext');
    }

    const cryptoObj = this._getCrypto();
    const ivBuffer = this.base64ToArrayBuffer(payload.iv);
    const cipherBuffer = this.base64ToArrayBuffer(payload.ciphertext);

    try {
      const decryptedBuffer = await cryptoObj.subtle.decrypt(
        {
          name: this.CIPHER_ALGO,
          iv: new Uint8Array(ivBuffer),
          ...(context ? { additionalData: new TextEncoder().encode(context) } : {}),
        },
        key,
        cipherBuffer,
      );

      const dec = new TextDecoder();
      const plainString = dec.decode(decryptedBuffer);

      try {
        const parsed = JSON.parse(plainString);
        if (parsed && typeof parsed === 'object') {
          delete parsed.__proto__;
          delete parsed.constructor;
          delete parsed.prototype;
        }
        return parsed as T;
      } catch {
        return plainString as unknown as T;
      }
    } catch {
      throw new Error('Decryption failed: incorrect password or corrupted ciphertext');
    }
  },

  cleanPassphrase(str: unknown): string {
    if (typeof str !== 'string') return '';
    return str
      .replace(/^[\s\uFEFF\u200B-\u200D\u00A0]+|[\s\uFEFF\u200B-\u200D\u00A0]+$/g, '')
      .normalize('NFC');
  },

  async setupVault(passphrase: string): Promise<{ vaultMeta: VaultMeta; key: CryptoKey }> {
    const { vaultMeta, key } = await this._createKey(this._requireNewPassphrase(passphrase));
    return { vaultMeta, key };
  },

  _requireNewPassphrase(passphrase: string): string {
    const cleanPass = this.cleanPassphrase(passphrase);
    if (cleanPass.length < 10) throw new Error('Passphrase must be at least 10 characters long');
    return cleanPass;
  },

  /** A random data key, and the key data that opens it with the passphrase. */
  async _createKey(passphrase: string, previous?: { rawKey: ArrayBuffer; keyId?: string }): Promise<{ vaultMeta: VaultMeta; key: CryptoKey }> {
    const rawKey = this.generateRandomBytes(this.KEY_LENGTH / 8);
    const key = await this._importDataKey(rawKey.buffer as ArrayBuffer);
    const createdAt = new Date().toISOString();
    // Versions of the app that do not know the format cannot read this, so they do not open the vault
    const canary = await this.encryptData(key, { tag: this.CANARY_PAYLOAD, created: createdAt }, VAULT_CONTEXT);
    const vaultMeta: VaultMeta = {
      ...(await this._wrapKey(passphrase, rawKey.buffer as ArrayBuffer)),
      canaryIv: canary.iv,
      canaryCiphertext: canary.ciphertext,
      algorithm: 'AES-GCM-256',
      dataFormat: 2,
      keyId: this.arrayBufferToBase64(this.generateRandomBytes(9).buffer),
      createdAt,
    };
    if (previous) {
      vaultMeta.previousKey = {
        ...(await this.encryptData(key, { key: this.arrayBufferToBase64(previous.rawKey) }, PREVIOUS_KEY_CONTEXT)),
        ...(previous.keyId ? { keyId: previous.keyId } : {}),
      };
    }
    rawKey.fill(0);
    return { vaultMeta, key };
  },

  async _wrapKey(passphrase: string, rawKey: ArrayBuffer): Promise<Pick<VaultMeta, 'salt' | 'kdfIterations' | 'wrappedKey'>> {
    const salt = this.generateSalt(this.SALT_LENGTH);
    const kdfIterations = this.KDF_ITERATIONS;
    const passphraseKey = await this.deriveKey(passphrase, salt, kdfIterations);
    return { salt, kdfIterations, wrappedKey: await this.encryptData(passphraseKey, { key: this.arrayBufferToBase64(rawKey) }) };
  },

  _importDataKey(rawKey: ArrayBuffer, isExtractable = false): Promise<CryptoKey> {
    return this._getCrypto().subtle.importKey('raw', rawKey, { name: this.CIPHER_ALGO }, isExtractable, ['encrypt', 'decrypt']);
  },

  async _openDataKey(passphrase: string, vaultMeta: VaultMeta, isExtractable = false): Promise<CryptoKey> {
    const { salt, kdfIterations, wrappedKey } = vaultMeta;
    const iterations = kdfIterations || this.MIN_KDF_ITERATIONS;
    if (iterations < this.MIN_KDF_ITERATIONS) throw new Error('The key data is too weak');
    const passphraseKey = await this.deriveKey(
      passphrase,
      salt,
      iterations,
      isExtractable && !wrappedKey,
    );
    if (!wrappedKey) return passphraseKey;
    const { key } = await this.decryptData<{ key: string }>(passphraseKey, wrappedKey);
    return this._importDataKey(this.base64ToArrayBuffer(key), isExtractable);
  },

  async verifyPassphrase(
    passphrase: string,
    vaultMeta: VaultMeta,
  ): Promise<{ valid: boolean; key?: CryptoKey; previousKey?: CryptoKey | null; matchedPassphrase?: string; error?: string }> {
    if (!passphrase) {
      return { valid: false, error: 'Passphrase cannot be empty' };
    }
    if (!vaultMeta || !vaultMeta.salt || !vaultMeta.canaryIv || !vaultMeta.canaryCiphertext) {
      return { valid: false, error: 'Invalid vault metadata' };
    }

    const raw = typeof passphrase === 'string' ? passphrase : String(passphrase);
    const cleanedNfc = this.cleanPassphrase(raw);
    const trimmed = raw.trim();
    const cleanedNfd = cleanedNfc ? cleanedNfc.normalize('NFD') : '';
    const rawNfd = raw ? raw.normalize('NFD') : '';

    const candidates: string[] = [];
    if (cleanedNfc) candidates.push(cleanedNfc);
    if (trimmed && !candidates.includes(trimmed)) candidates.push(trimmed);
    if (!candidates.includes(raw)) candidates.push(raw);
    if (cleanedNfd && !candidates.includes(cleanedNfd)) candidates.push(cleanedNfd);
    if (rawNfd && !candidates.includes(rawNfd)) candidates.push(rawNfd);

    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const key = await this._openDataKey(candidate, vaultMeta);
        const canaryData = await this.decryptData<{ tag?: string }>(key, {
          iv: vaultMeta.canaryIv,
          ciphertext: vaultMeta.canaryCiphertext,
        }, this._isBound(vaultMeta) ? VAULT_CONTEXT : '');

        if (canaryData && canaryData.tag === this.CANARY_PAYLOAD) {
          return { valid: true, key, previousKey: await this._openPreviousKey(key, vaultMeta), matchedPassphrase: candidate };
        }
      } catch {
        // Continue to next candidate
      }
    }

    return { valid: false, error: 'Incorrect passphrase' };
  },

  _isBound({ dataFormat }: VaultMeta): boolean {
    return Number(dataFormat) >= 2;
  },

  async _openPreviousKey(key: CryptoKey, { previousKey }: VaultMeta): Promise<CryptoKey | null> {
    if (!previousKey) return null;
    const opened = await this.decryptData<{ key: string }>(key, previousKey, PREVIOUS_KEY_CONTEXT);
    return this._importDataKey(this.base64ToArrayBuffer(opened.key));
  },

  async _exportDataKey(passphrase: string, vaultMeta: VaultMeta): Promise<ArrayBuffer> {
    const check = await this.verifyPassphrase(passphrase, vaultMeta);
    if (!check.valid || !check.matchedPassphrase) throw new Error('Current passphrase verification failed');
    const dataKey = await this._openDataKey(check.matchedPassphrase, vaultMeta, true);
    return this._getCrypto().subtle.exportKey('raw', dataKey);
  },

  /** The data keeps its key. */
  async changePassphrase(oldPassphrase: string, newPassphrase: string, vaultMeta: VaultMeta): Promise<VaultMeta> {
    const newPass = this._requireNewPassphrase(newPassphrase);
    const rawKey = await this._exportDataKey(oldPassphrase, vaultMeta);
    const newVaultMeta: VaultMeta = { ...vaultMeta, ...(await this._wrapKey(newPass, rawKey)) };
    new Uint8Array(rawKey).fill(0);
    if (!(await this.verifyPassphrase(newPass, newVaultMeta)).valid) {
      throw new Error('The new passphrase does not open the vault');
    }
    return newVaultMeta;
  },

  /**
   * Key data with a new data key. It also holds the previous key, encrypted, so that everything stays
   * readable until all data has been encrypted again.
   */
  async replaceDataKey(
    oldPassphrase: string,
    newPassphrase: string,
    vaultMeta: VaultMeta,
  ): Promise<{ vaultMeta: VaultMeta; key: CryptoKey; previousKey: CryptoKey }> {
    if (vaultMeta.previousKey) throw new Error('The previous key is still in use');
    const newPass = this._requireNewPassphrase(newPassphrase);
    const rawKey = await this._exportDataKey(oldPassphrase, vaultMeta);
    const { vaultMeta: created } = await this._createKey(newPass, { rawKey, keyId: vaultMeta.keyId });
    new Uint8Array(rawKey).fill(0);
    const { key, previousKey } = await this.verifyPassphrase(newPass, created);
    if (!key || !previousKey) throw new Error('The new passphrase does not open the vault');
    return { vaultMeta: created, key, previousKey };
  },
};

export function installCryptoEngine(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).CryptoEngine = CryptoEngine;
  }
}
