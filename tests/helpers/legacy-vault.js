/**
 * Creates vaults as Secretary 5.0 and earlier did: the passphrase gives the data key itself, and records are not
 * bound to their id. Such vaults exist and must stay usable.
 */
export async function setupLegacyVault(passphrase) {
  const salt = CryptoEngine.generateSalt();
  const key = await CryptoEngine.deriveKey(passphrase, salt, 100000);
  const canary = await CryptoEngine.encryptData(key, { tag: CryptoEngine.CANARY_PAYLOAD, version: 4 });
  const vaultMeta = {
    salt,
    canaryIv: canary.iv,
    canaryCiphertext: canary.ciphertext,
    kdfIterations: 100000,
    algorithm: 'AES-GCM-256',
    createdAt: new Date().toISOString(),
  };
  return { vaultMeta, key };
}
