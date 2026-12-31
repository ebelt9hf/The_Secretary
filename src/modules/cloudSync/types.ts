import type { VaultMeta } from '../cryptoEngine';

export interface FirebaseConfigShape {
  apiKey?: string;
  projectId?: string;
  authDomain?: string;
  databaseURL?: string;
  storageBucket?: string;
  appId?: string;
  syncCode?: string;
  vaultId?: string;
  replaceOpenVault?: boolean;
  [key: string]: unknown;
}

export interface FirebaseVaultMeta extends VaultMeta {
  schemaVersion?: number;
  appVersion?: string;
}

export interface SecurePassphraseApi {
  isAvailable: () => Promise<boolean>;
  save: (passphrase: string) => Promise<boolean>;
  get: () => Promise<string | null>;
  clear: () => Promise<boolean>;
}

export interface NodeBufferLike {
  from: (data: unknown, encoding?: string) => {
    toString: (encoding?: string) => string;
    buffer: ArrayBuffer;
  };
}

export interface FirebaseSettingsShape {
  customFirebaseConfig?: FirebaseConfigShape;
  etienneInviteCode?: string;
  vaultId?: string;
  vaultMeta?: FirebaseVaultMeta;
  vaultOwner?: string;
  storageEngine?: string;
  lastSyncEmail?: string;
  rememberPassphrase?: boolean;
  [key: string]: unknown;
}

export interface FirebaseAuthUser {
  uid: string;
  email?: string | null;
  isAnonymous?: boolean;
  [key: string]: unknown;
}

export interface FirebaseAppInfo {
  minVersion?: string;
  deprecatedVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

export interface FirebaseVersionStatus {
  status: 'unknown' | 'declined' | 'deprecated' | 'update_available' | 'up_to_date';
  currentVersion: string;
  minVersion?: string;
  deprecatedVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
}

export interface FirebaseEncryptedBlock {
  id?: string;
  iv: string;
  ciphertext: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
}

export interface FirebaseNoteRecord {
  id: string;
  path?: string;
  title?: string;
  date?: string;
  tags?: string[];
  workstream?: string;
  pinned?: boolean;
  archived?: boolean;
  favorite?: boolean;
  bodyHash?: string;
  contentHtml?: string;
  html?: string;
  content?: string;
  updatedAt?: number;
  modified?: number | string;
  deleted?: boolean;
  schemaVersion?: number;
  keyId?: string;
  appVersion?: string;
  origin?: string;
  iv?: string;
  ciphertext?: string;
  meta?: FirebaseEncryptedBlock & {
    title?: string;
    date?: string;
    tags?: string[];
    workstream?: string;
    pinned?: boolean;
    archived?: boolean;
    favorite?: boolean;
    path?: string;
    deleted?: boolean;
    updatedAt?: number;
  };
  body?: FirebaseEncryptedBlock | null;
  [key: string]: unknown;
}

export interface FirebaseManifestEntry {
  id: string;
  path: string;
  title: string;
  date: string;
  updatedAt: number;
  tags: string[];
  workstream: string;
  pinned: boolean;
  archived: boolean;
  favorite: boolean;
}

export interface FirebasePendingNoteItem {
  id: string;
  metaPayload?: Record<string, unknown>;
  contentHtml?: string;
  html?: string;
  bodyChanged?: boolean;
  updatedAt: number;
  deleted: boolean;
  path?: string;
  title?: string;
  date?: string;
  tags?: string[];
  workstream?: string;
  pinned?: boolean;
  archived?: boolean;
  favorite?: boolean;
  bodyHash?: string;
  meta?: FirebaseEncryptedBlock;
  body?: FirebaseEncryptedBlock | null;
}

export interface FirebaseDocRecord {
  id: string;
  base?: string; // of an unsent list: the cloud's, as JSON, before this device changed it
  kind?: string;
  docId?: string;
  data?: unknown;
  iv?: string;
  ciphertext?: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
  origin?: string;
}

export interface FirebaseAssetRecord {
  id: string;
  /** Only on the device: the vault that has this picture */
  vault?: string;
  data?: string;
  mimeType?: string;
  iv?: string;
  ciphertext?: string;
  updatedAt?: number;
  deleted?: boolean;
  keyId?: string;
  schemaVersion?: number;
  appVersion?: string;
}

export interface FirebaseConflict {
  id: string;
  path: string;
  localNote: FirebaseNoteRecord;
  remoteNote: FirebaseNoteRecord;
  remoteVersion?: number;
  detectedAt: number;
}

export interface FirebaseSyncStatus {
  engine: string;
  status: string;
  isUnlocked: boolean;
  userId: string;
  userEmail: string | null;
  isAnonymous: boolean;
  pendingCount: number;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  notesCount: number;
  conflictsCount: number;
  versionStatus: FirebaseVersionStatus | null;
  message?: string;
}

export interface FirebaseSyncState {
  engine: string;
  status: string;
  config: FirebaseConfigShape | null;
  vaultMeta: FirebaseVaultMeta | null;
  userId: string;
  userEmail: string | null;
  isAnonymous: boolean;
  isUnlocked: boolean;
  masterKey: CryptoKey | null;
  pendingQueue: Map<string, FirebasePendingNoteItem>;
  pendingDocsQueue: Map<string, FirebaseDocRecord>;
  pendingAssetsQueue: Map<string, FirebaseAssetRecord>;
  syncTimer: ReturnType<typeof setTimeout> | undefined;
  cloudRetryTimer?: ReturnType<typeof setTimeout> | null;
  cloudRetryCount?: number;
  inviteCode?: string;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  localCache: Map<string, FirebaseNoteRecord>;
  manifestCache: Map<string, FirebaseManifestEntry>;
  encryptedDocs: Map<string, FirebaseDocRecord>;
  docsCache: Map<string, unknown>;
  encryptedAssets: Map<string, FirebaseAssetRecord>;
  assetsCache: Map<string, string>;
  conflicts: Map<string, FirebaseConflict>;
  versionStatus: FirebaseVersionStatus | null;
  isPassphraseChanged: boolean;
}

export interface FirebaseBridgeApi {
  app?: unknown;
  db?: unknown;
  init?: (config: FirebaseConfigShape) => void;
  ensureAuth?: () => Promise<FirebaseAuthUser | null>;
  getUser?: () => FirebaseAuthUser | null;
  getLinkedProviders?: () => string[];
  linkGoogle?: () => Promise<FirebaseAuthUser | null>;
  linkEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  unlinkProvider?: (providerId: string) => Promise<FirebaseAuthUser | null>;
  unlinkEmail?: () => Promise<FirebaseAuthUser | null>;
  signInWithEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  signUpWithEmail?: (email: string, password: string) => Promise<FirebaseAuthUser | null>;
  signInWithGoogle?: () => Promise<FirebaseAuthUser | null>;
  sendSignInLink?: (email: string, url: string) => Promise<void>;
  isSignInWithEmailLink?: (url: string) => boolean;
  signInWithEmailLink?: (email: string, url: string) => Promise<FirebaseAuthUser | null>;
  signOut: () => Promise<void>;
  sendPasswordReset?: (email: string) => Promise<void>;
  checkInviteCode?: (code: string) => Promise<{ valid?: boolean; reason?: string; owner?: string | null } | null>;
  getMemberCode?: (userId: string) => Promise<string | null>;
  setLoginPassword?: (password: string) => Promise<void>;
  changeLoginPassword?: (email: string, oldPassword: string, newPassword: string) => Promise<void>;
  joinWithInvite?: (userId: string, code: string) => Promise<boolean>;
  listenVaultIndex?: (
    userId: string,
    onData: (data: Record<string, FirebaseNoteRecord> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenVault: (
    userId: string,
    onData: (data: Record<string, FirebaseNoteRecord> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenDocs?: (
    userId: string,
    onData: (data: Record<string, unknown> | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  listenAppInfo?: (
    onData: (info: FirebaseAppInfo | null) => void,
    onError: (err: unknown) => void,
  ) => () => void;
  getAllNotes: (userId: string) => Promise<FirebaseNoteRecord[]>;
  getNote?: (userId: string, noteId: string) => Promise<FirebaseNoteRecord | null>;
  saveNote: (userId: string, noteId: string, record: unknown) => Promise<void>;
  saveNoteIndex?: (userId: string, noteId: string, entry: unknown) => Promise<void>;
  saveNoteMeta?: (userId: string, noteId: string, meta: unknown) => Promise<void>;
  saveNoteBody?: (userId: string, noteId: string, body: unknown) => Promise<void>;
  getNoteMeta?: (userId: string, noteId: string) => Promise<FirebaseNoteRecord | null>;
  getNoteBody?: (userId: string, noteId: string) => Promise<FirebaseEncryptedBlock | null>;
  deleteNote: (userId: string, noteId: string) => Promise<void>;
  saveDoc: (userId: string, docId: string, record: unknown) => Promise<void>;
  saveDocIfKnown?: (
    userId: string, docId: string, record: unknown, knownVersions: number[],
  ) => Promise<{ isSaved: boolean; current: FirebaseDocRecord | null }>;
  deleteDoc?: (userId: string, docId: string) => Promise<void>;
  getAsset: (userId: string, assetId: string) => Promise<FirebaseAssetRecord | null>;
  saveAsset?: (userId: string, assetId: string, record: unknown) => Promise<void>;
  deleteAsset?: (userId: string, assetId: string) => Promise<void>;
  getVaultMeta: (userId: string) => Promise<FirebaseVaultMeta | null>;
  createVaultMeta: (userId: string, vaultMeta: FirebaseVaultMeta) => Promise<boolean>;
  saveVaultMeta: (userId: string, vaultMeta: FirebaseVaultMeta, knownSalt?: string) => Promise<boolean>;
  removePreviousKey?: (userId: string, salt: string) => Promise<boolean>;
  getPage?: (userId: string, part: 'vault' | 'docs' | 'assets', afterKey: string | null, count: number) => Promise<StoredEntry[]>;
  replaceRecord?: (userId: string, part: 'vault' | 'docs', key: string, seen: unknown, record: unknown) => Promise<boolean>;
  getDoc?: (userId: string, docId: string) => Promise<FirebaseDocRecord | null>;
  deleteUserData: (userId: string) => Promise<boolean>;
  deleteCurrentUser: () => Promise<boolean>;
  hasRecentSignIn: () => Promise<boolean>;
}

export type RecordKind = 'note-meta' | 'note-body' | 'doc' | 'asset';

export type EncryptedRecord = { iv?: string; ciphertext?: string; updatedAt?: number; schemaVersion?: number; keyId?: string };

/** As stored in the cloud: `key` is the name there, `id` the one in the app. */
export interface StoredEntry { key: string; id: string; value: FirebaseNoteRecord }

export interface FirebaseGlobalScope {
  noticeOlderCloudVersion?: () => void;
  noticeKeyReplaced?: () => void;
  __secretaryEventBus?: { emit?: (eventName: string, payload?: unknown) => void };
  __SECRETARY_APP_VERSION__?: string;
  DEFAULT_FIREBASE_CONFIG?: FirebaseConfigShape | null;
  FirebaseBridge?: FirebaseBridgeApi | null;
  BroadcastChannel?: typeof BroadcastChannel;
  scheduleVaultListsReload?: () => void;
  isFocusedNoteWindow?: () => boolean;
  handleSyncMessage?: (event: { data: Record<string, unknown> }) => Promise<void>;
  noticeDeletedCloudData?: (msg: string) => void;
  askForChangedPassphrase?: () => void;
  noticeLoginNotChanged?: () => void;
  noticeLoginRefused?: () => void;
  StorageAPI?: {
    flushPendingSaves?: () => Promise<void>;
    leaveVault?: () => Promise<void>;
    setStorageEngine?: (engine: string) => void;
    saveSnapshot?: (path: string, html: string, reason: string) => Promise<void>;
    writeNoteContent?: (path: string, html: string, meta?: unknown) => Promise<unknown>;
    invalidateNoteCache?: (path: string) => void;
  };
}

/** An unsent edit in the journal, with the cloud versions that the window it was made in knew. */
export interface LeftEdit { kind: 'note' | 'doc' | 'asset'; id: string; versions?: number[] }

export interface BroadcastMessagePayload {
  edits?: LeftEdit[];
  type?: string;
  sourceTabId?: string;
  database?: string;
  cleanId?: string;
  docRecord?: FirebaseNoteRecord & FirebaseDocRecord;
  metaPayload?: Record<string, unknown>;
  docKey?: string;
  data?: unknown;
  vaultMeta?: FirebaseVaultMeta;
  [key: string]: unknown;
}

export interface VaultError extends Error {
  code?: string;
}
