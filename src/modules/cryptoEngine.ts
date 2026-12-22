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
}

export const CryptoEngine = {
  KDF_ITERATIONS: 100000,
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
    const bytes = new Uint8Array(buffer);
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
    iterations = 100000,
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

  async encryptData(key: CryptoKey, data: unknown): Promise<EncryptedPayload> {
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
      },
      key,
      plainBuffer,
    );

    return {
      iv: this.arrayBufferToBase64(ivBytes.buffer),
      ciphertext: this.arrayBufferToBase64(cipherBuffer),
    };
  },

  async decryptData<T = unknown>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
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

  async setupVault(passphrase: string, iterations = 100000): Promise<{ vaultMeta: VaultMeta; key: CryptoKey }> {
    const cleanPass = this.cleanPassphrase(passphrase) || (typeof passphrase === 'string' ? passphrase.trim() : '');
    if (!cleanPass || cleanPass.length < 10) {
      throw new Error('Passphrase must be at least 10 characters long');
    }

    const salt = this.generateSalt(this.SALT_LENGTH);
    const key = await this.deriveKey(cleanPass, salt, iterations);

    const canaryPayload = {
      tag: this.CANARY_PAYLOAD,
      created: new Date().toISOString(),
      version: 4,
    };
    const canaryEncrypted = await this.encryptData(key, canaryPayload);

    const vaultMeta: VaultMeta = {
      salt,
      canaryIv: canaryEncrypted.iv,
      canaryCiphertext: canaryEncrypted.ciphertext,
      kdfIterations: iterations || this.KDF_ITERATIONS,
      algorithm: 'AES-GCM-256',
      createdAt: new Date().toISOString(),
    };

    return {
      vaultMeta,
      key,
    };
  },

  async _openDataKey(passphrase: string, vaultMeta: VaultMeta, isExtractable = false): Promise<CryptoKey> {
    const { salt, kdfIterations, wrappedKey } = vaultMeta;
    const passphraseKey = await this.deriveKey(
      passphrase,
      salt,
      kdfIterations || this.KDF_ITERATIONS,
      isExtractable && !wrappedKey,
    );
    if (!wrappedKey) return passphraseKey;
    const { key } = await this.decryptData<{ key: string }>(passphraseKey, wrappedKey);
    return await this._getCrypto().subtle.importKey(
      'raw',
      this.base64ToArrayBuffer(key),
      { name: this.CIPHER_ALGO },
      isExtractable,
      ['encrypt', 'decrypt'],
    );
  },

  async verifyPassphrase(
    passphrase: string,
    vaultMeta: VaultMeta,
  ): Promise<{ valid: boolean; key?: CryptoKey; matchedPassphrase?: string; error?: string }> {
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
        });

        if (canaryData && canaryData.tag === this.CANARY_PAYLOAD) {
          return { valid: true, key, matchedPassphrase: candidate };
        }
      } catch {
        // Continue to next candidate
      }
    }

    return { valid: false, error: 'Incorrect passphrase' };
  },

  async changePassphrase(oldPassphrase: string, newPassphrase: string, vaultMeta: VaultMeta): Promise<VaultMeta> {
    const check = await this.verifyPassphrase(oldPassphrase, vaultMeta);
    if (!check.valid || !check.matchedPassphrase) throw new Error('Current passphrase verification failed');
    const newPass = this.cleanPassphrase(newPassphrase);
    if (newPass.length < 10) throw new Error('Passphrase must be at least 10 characters long');

    const dataKey = await this._openDataKey(check.matchedPassphrase, vaultMeta, true);
    const rawKey = await this._getCrypto().subtle.exportKey('raw', dataKey);
    const salt = this.generateSalt(this.SALT_LENGTH);
    const passphraseKey = await this.deriveKey(newPass, salt, vaultMeta.kdfIterations || this.KDF_ITERATIONS);
    const wrappedKey = await this.encryptData(passphraseKey, { key: this.arrayBufferToBase64(rawKey) });
    new Uint8Array(rawKey).fill(0);

    const newVaultMeta: VaultMeta = { ...vaultMeta, salt, wrappedKey };
    if (!(await this.verifyPassphrase(newPass, newVaultMeta)).valid) {
      throw new Error('The new passphrase does not open the vault');
    }
    return newVaultMeta;
  },

  async rotateVaultPassphrase(
    oldPassphrase: string,
    newPassphrase: string,
    vaultMeta: VaultMeta,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    encryptedNotesList: any[] = [],
  ) {
    const verification = await this.verifyPassphrase(oldPassphrase, vaultMeta);
    if (!verification.valid || !verification.key) {
      throw new Error('Current passphrase verification failed');
    }
    const oldKey = verification.key;

    const { vaultMeta: newVaultMeta, key: newKey } = await this.setupVault(newPassphrase);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const reEncryptedNotes: any[] = [];
    for (let i = 0; i < encryptedNotesList.length; i++) {
      const note = encryptedNotesList[i];
      if (!note) continue;

      if (i > 0 && i % 20 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      try {
        if (note.meta && note.meta.ciphertext) {
          const decMeta = await this.decryptData(oldKey, { iv: note.meta.iv, ciphertext: note.meta.ciphertext });
          const encMeta = await this.encryptData(newKey, decMeta);
          let newBody = null;
          if (note.body && note.body.ciphertext) {
            const decBody = await this.decryptData(oldKey, { iv: note.body.iv, ciphertext: note.body.ciphertext });
            const encBody = await this.encryptData(newKey, decBody);
            newBody = {
              ...note.body,
              iv: encBody.iv,
              ciphertext: encBody.ciphertext,
              updatedAt: Date.now(),
            };
          }
          reEncryptedNotes.push({
            ...note,
            meta: {
              ...note.meta,
              iv: encMeta.iv,
              ciphertext: encMeta.ciphertext,
              updatedAt: Date.now(),
            },
            body: newBody,
            updatedAt: Date.now(),
          });
        } else if (note.ciphertext && note.iv) {
          const decryptedContent = await this.decryptData(oldKey, {
            iv: note.iv,
            ciphertext: note.ciphertext,
          });
          const newEncrypted = await this.encryptData(newKey, decryptedContent);
          reEncryptedNotes.push({
            ...note,
            iv: newEncrypted.iv,
            ciphertext: newEncrypted.ciphertext,
            updatedAt: Date.now(),
          });
        }
      } catch (err) {
        throw new Error(
          `Passphrase rotation aborted: failed to re-encrypt note "${note.id || note.path}": ${(err as Error).message}`,
        );
      }
    }

    return {
      newVaultMeta,
      newKey,
      reEncryptedNotes,
    };
  },
};

export function installCryptoEngine(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).CryptoEngine = CryptoEngine;
  }
}
