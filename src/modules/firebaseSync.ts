import { SyncBroadcastBus } from './cloudSync/broadcast';
import { _emitFirebaseSyncEvent } from './cloudSync/scope';
import type { CloudSync } from './cloudSync/service';
import { accountPart } from './cloudSync/account';
import { appVersionPart } from './cloudSync/appVersion';
import { assetsPart } from './cloudSync/assets';
import { conflictsPart } from './cloudSync/conflicts';
import { connectionPart } from './cloudSync/connection';
import { docsPart } from './cloudSync/docs';
import { encryptionPart } from './cloudSync/encryption';
import { migrationPart } from './cloudSync/migration';
import { notesPart } from './cloudSync/notes';
import { passphrasePart } from './cloudSync/passphrase';
import { remoteChangesPart } from './cloudSync/remoteChanges';
import { removalPart } from './cloudSync/removal';
import { statusPart } from './cloudSync/status';
import { unsentEditsPart } from './cloudSync/unsentEdits';
import { uploadPart } from './cloudSync/upload';
import { vaultLoginPart } from './cloudSync/vaultLogin';
import { vaultMetaPart } from './cloudSync/vaultMeta';
import { vaultPart } from './cloudSync/vault';

export { _emitFirebaseSyncEvent, SyncBroadcastBus };

/**
 * Cloud sync with end-to-end encryption. The cloud only ever gets encrypted records.
 *
 * The code is in `cloudSync/`, one file per subject. The parts form one object and call each other through `this`, so a
 * name may exist in one part only.
 */
export const FirebaseSyncService: CloudSync = {
  ...statusPart,
  ...unsentEditsPart,
  ...connectionPart,
  ...accountPart,
  ...remoteChangesPart,
  ...conflictsPart,
  ...appVersionPart,
  ...passphrasePart,
  ...vaultLoginPart,
  ...vaultMetaPart,
  ...vaultPart,
  ...encryptionPart,
  ...notesPart,
  ...docsPart,
  ...assetsPart,
  ...uploadPart,
  ...removalPart,
  ...migrationPart,
};

export function installFirebaseSync(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const vaultIdb = g.VaultIDBStorage || (typeof globalThis !== "undefined" ? (globalThis as unknown as Record<string, unknown>).VaultIDBStorage : null) || null;
  if (vaultIdb && !g.VaultIDBStorage) {
    g.VaultIDBStorage = vaultIdb;
  }
  FirebaseSyncService.idb = vaultIdb;
  g.FirebaseSyncService = FirebaseSyncService;
  g.SyncBroadcastBus = SyncBroadcastBus;
  g._emitFirebaseSyncEvent = _emitFirebaseSyncEvent;
  if (typeof globalThis !== "undefined") {
    const gt = globalThis as unknown as Record<string, unknown>;
    gt.FirebaseSyncService = FirebaseSyncService;
    gt.SyncBroadcastBus = SyncBroadcastBus;
    gt._emitFirebaseSyncEvent = _emitFirebaseSyncEvent;
  }
}
