import type { accountPart } from './account';
import type { appVersionPart } from './appVersion';
import type { assetsPart } from './assets';
import type { conflictsPart } from './conflicts';
import type { connectionPart } from './connection';
import type { docsPart } from './docs';
import type { encryptionPart } from './encryption';
import type { migrationPart } from './migration';
import type { notesPart } from './notes';
import type { passphrasePart } from './passphrase';
import type { remoteChangesPart } from './remoteChanges';
import type { removalPart } from './removal';
import type { statusPart } from './status';
import type { unsentEditsPart } from './unsentEdits';
import type { uploadPart } from './upload';
import type { vaultLoginPart } from './vaultLogin';
import type { vaultMetaPart } from './vaultMeta';
import type { vaultPart } from './vault';

/** The whole cloud sync, as its parts see it through `this`. */
export interface CloudSync extends
  Part<typeof statusPart>,
  Part<typeof unsentEditsPart>,
  Part<typeof connectionPart>,
  Part<typeof accountPart>,
  Part<typeof remoteChangesPart>,
  Part<typeof conflictsPart>,
  Part<typeof appVersionPart>,
  Part<typeof passphrasePart>,
  Part<typeof vaultLoginPart>,
  Part<typeof vaultMetaPart>,
  Part<typeof vaultPart>,
  Part<typeof encryptionPart>,
  Part<typeof notesPart>,
  Part<typeof docsPart>,
  Part<typeof assetsPart>,
  Part<typeof uploadPart>,
  Part<typeof removalPart>,
  Part<typeof migrationPart> {}

type Part<T> = { [K in keyof T]: T[K] };

/** Marks an object as a part of cloud sync: `this` in its functions is the whole service, not only the part. */
export function definePart<T extends object>(part: T & ThisType<CloudSync>): T {
  return part;
}
