import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  linkWithPopup,
  linkWithCredential,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  unlink,
  getIdTokenResult,
  deleteUser
} from 'firebase/auth';
import { getDatabase, ref, set, get, onValue, remove, runTransaction, forceWebSockets, query, orderByKey, startAfter, limitToFirst } from 'firebase/database';

// Firebase rejects these characters in a key, but file names such as 'image.webp' have them.
const toKey = (name) => String(name).replace(/[.#$[\]/]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const fromKey = (key) => key.replace(/%(2E|23|24|5B|5D|2F)/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
const withNames = (entries) => Object.fromEntries(Object.entries(entries).map(([key, value]) => [fromKey(key), value]));

/** Changes a value in the cloud. `change` returns undefined to leave it. Resolves to whether it was changed. */
async function changeExisting(target, change) {
  // It first runs with null if this device has no copy, before the server is asked
  const { committed, snapshot } = await runTransaction(target, (current) => (current === null ? null : change(current)), { applyLocally: false });
  return committed && snapshot.val() !== null;
}

const isSameRecord = (a, b) => ['meta', 'body'].every((part) => a[part]?.iv === b[part]?.iv && a[part]?.updatedAt === b[part]?.updatedAt)
  && a.iv === b.iv && a.updatedAt === b.updatedAt;

/** Where the parts of an image are. Those of a new version do not replace the old ones, which stay readable until it is complete. */
const chunkNodeOf = (meta) => meta?.chunkNode || 'chunks';

export const FirebaseBridge = {
  app: null,
  auth: null,
  db: null,
  currentUser: null,
  _activeListeners: new Map(),

  init(config) {
    if (!config || !config.apiKey) return false;
    try {
      const existing = getApps();
      this.app = existing.length > 0 ? existing[0] : initializeApp(config);
      this.auth = getAuth(this.app);
      if (typeof forceWebSockets === 'function') {
        try { forceWebSockets(); } catch (e) {}
      }
      this.db = getDatabase(this.app);
      return true;
    } catch (err) {
      console.warn('FirebaseBridge init failed:', err);
      return false;
    }
  },

  async ensureAuth() {
    if (!this.auth) return null;
    // Firebase signs a device out itself, for example after a password change on another one
    if (this.currentUser && this.auth.currentUser) return this.currentUser;

    return new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(this.auth, async (user) => {
        unsubscribe();
        if (user) {
          this.currentUser = user;
          resolve(user);
        } else {
          try {
            const cred = await signInAnonymously(this.auth);
            this.currentUser = cred.user;
            resolve(cred.user);
          } catch (e) {
            console.warn('Anonymous sign-in failed:', e);
            resolve(null);
          }
        }
      });
    });
  },

  async signInWithEmail(email, password) {
    if (!this.auth) return null;
    const cred = await signInWithEmailAndPassword(this.auth, email, password);
    this.currentUser = cred.user;
    return cred.user;
  },

  async signUpWithEmail(email, password) {
    if (!this.auth) return null;
    const cred = await createUserWithEmailAndPassword(this.auth, email, password);
    this.currentUser = cred.user;
    return cred.user;
  },

  async signInWithGoogle() {
    if (!this.auth) return null;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(this.auth, provider);
    this.currentUser = cred.user;
    return cred.user;
  },

  async sendSignInLink(email, returnUrl) {
    if (!this.auth) return false;
    const actionCodeSettings = {
      url: returnUrl || (typeof window !== 'undefined' ? window.location.href : 'http://localhost'),
      handleCodeInApp: true
    };
    await sendSignInLinkToEmail(this.auth, email, actionCodeSettings);
    return true;
  },

  isSignInWithEmailLink(url) {
    if (!this.auth) return false;
    return isSignInWithEmailLink(this.auth, url || (typeof window !== 'undefined' ? window.location.href : ''));
  },

  async signInWithEmailLink(email, url) {
    if (!this.auth) return null;
    const cred = await signInWithEmailLink(this.auth, email, url || (typeof window !== 'undefined' ? window.location.href : ''));
    this.currentUser = cred.user;
    return cred.user;
  },

  async signOut() {
    if (!this.auth) return;
    await signOut(this.auth);
    this.currentUser = null;
  },

  /** Firebase deletes an account only within five minutes after signing in. Both times are the server's. */
  async hasRecentSignIn() {
    const { claims } = await getIdTokenResult(this.getUser(), true);
    return claims.iat - claims.auth_time < 4 * 60;
  },

  /** Deletes the account with all its ways to sign in. */
  async deleteCurrentUser() {
    if (!this.auth) return false;
    const user = this.getUser();
    if (!user) return false;
    await deleteUser(user);
    this.currentUser = null;
    return true;
  },

  async unlinkEmail() {
    if (!this.auth) return false;
    const user = this.getUser();
    if (!user) throw new Error('No user is currently signed in');
    const emailProvider = (user.providerData || []).find(
      p => p.providerId === 'password' || p.providerId === 'emailLink'
    );
    if (!emailProvider) return false;
    const updatedUser = await unlink(user, emailProvider.providerId);
    this.currentUser = updatedUser;
    return updatedUser;
  },

  async deleteUserData(userId) {
    if (!this.db || !userId) return false;
    await remove(ref(this.db, `users/${userId}`));
    await remove(ref(this.db, `members/${userId}`)).catch(() => {});
    return true;
  },

  /** Only right after signing in. */
  async setLoginPassword(password) {
    await updatePassword(this.getUser(), password);
  },

  async changeLoginPassword(email, oldPassword, newPassword) {
    const { user } = await reauthenticateWithCredential(this.getUser(), EmailAuthProvider.credential(email, oldPassword));
    await updatePassword(user, newPassword);
    this.currentUser = user;
  },

  async sendPasswordReset(email) {
    if (!this.auth) return;
    await sendPasswordResetEmail(this.auth, email);
  },

  async linkGoogle() {
    if (!this.auth) return null;
    const user = this.getUser();
    if (!user) throw new Error('No user is currently signed in');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await linkWithPopup(user, provider);
    this.currentUser = cred.user;
    return cred.user;
  },

  async linkEmail(email, password) {
    if (!this.auth) return null;
    const user = this.getUser();
    if (!user) throw new Error('No user is currently signed in');
    const credential = EmailAuthProvider.credential(email, password);
    const cred = await linkWithCredential(user, credential);
    this.currentUser = cred.user;
    return cred.user;
  },

  async unlinkProvider(providerId) {
    if (!this.auth) return null;
    const user = this.getUser();
    if (!user) throw new Error('No user is currently signed in');
    const updatedUser = await unlink(user, providerId);
    this.currentUser = updatedUser;
    return updatedUser;
  },

  getLinkedProviders() {
    const user = this.getUser();
    if (!user || !user.providerData) return [];
    return user.providerData.map(p => ({
      providerId: p.providerId,
      email: p.email || null,
      displayName: p.displayName || null
    }));
  },

  getUser() {
    return this.currentUser || (this.auth ? this.auth.currentUser : null);
  },

  getUserId() {
    const u = this.getUser();
    return u ? u.uid : null;
  },

  async saveNoteMeta(userId, noteId, record) {
    if (!this.db || !userId || !noteId) return false;
    const metaRef = ref(this.db, `users/${userId}/vault/${toKey(noteId)}/meta`);
    const payload = {
      ...record,
      schemaVersion: record?.schemaVersion !== undefined ? record.schemaVersion : 2,
      appVersion: record?.appVersion || '4.0.0'
    };
    await set(metaRef, payload);
    try {
      const indexRef = ref(this.db, `users/${userId}/vault_index/${toKey(noteId)}`);
      await set(indexRef, {
        id: noteId,
        meta: payload,
        updatedAt: payload.updatedAt || Date.now(),
        deleted: !!payload.deleted,
        schemaVersion: payload.schemaVersion
      });
    } catch (e) {}
    return true;
  },

  async saveNoteBody(userId, noteId, record) {
    if (!this.db || !userId || !noteId) return false;
    const bodyRef = ref(this.db, `users/${userId}/vault/${toKey(noteId)}/body`);
    const payload = {
      ...record,
      schemaVersion: record?.schemaVersion !== undefined ? record.schemaVersion : 2,
      appVersion: record?.appVersion || '4.0.0'
    };
    await set(bodyRef, payload);
    return true;
  },

  async saveNote(userId, noteId, record) {
    if (!this.db || !userId || !noteId) return false;
    if (record && (record.meta || record.body)) {
      if (record.meta) await this.saveNoteMeta(userId, noteId, record.meta);
      if (record.body) await this.saveNoteBody(userId, noteId, record.body);
      return true;
    }
    const noteRef = ref(this.db, `users/${userId}/vault/${toKey(noteId)}`);
    const payload = {
      ...record,
      schemaVersion: record?.schemaVersion !== undefined ? record.schemaVersion : 1,
      appVersion: record?.appVersion || '4.0.0'
    };
    await set(noteRef, payload);
    return true;
  },

  async deleteNote(userId, noteId, appVersion = '4.0.0') {
    if (!this.db || !userId || !noteId) return false;
    // Mark deleted on meta node (and also base note for legacy listeners)
    const now = Date.now();
    const delPayload = {
      id: noteId,
      deleted: true,
      updatedAt: now,
      schemaVersion: 2,
      appVersion
    };
    const metaRef = ref(this.db, `users/${userId}/vault/${toKey(noteId)}/meta`);
    await set(metaRef, delPayload);
    try {
      const indexRef = ref(this.db, `users/${userId}/vault_index/${toKey(noteId)}`);
      await set(indexRef, {
        id: noteId,
        meta: delPayload,
        updatedAt: now,
        deleted: true,
        schemaVersion: 2
      });
    } catch (e) {}
    return true;
  },

  async saveNoteIndex(userId, noteId, record) {
    if (!this.db || !userId || !noteId || !record) return false;
    const indexRef = ref(this.db, `users/${userId}/vault_index/${toKey(noteId)}`);
    await set(indexRef, record);
    return true;
  },

  async getNoteMeta(userId, noteId) {
    if (!this.db || !userId || !noteId) return null;
    const snap = await get(ref(this.db, `users/${userId}/vault/${toKey(noteId)}/meta`));
    return snap.exists() ? snap.val() : null;
  },

  async getNoteBody(userId, noteId) {
    if (!this.db || !userId || !noteId) return null;
    const snap = await get(ref(this.db, `users/${userId}/vault/${toKey(noteId)}/body`));
    return snap.exists() ? snap.val() : null;
  },

  async getNote(userId, noteId) {
    if (!this.db || !userId || !noteId) return null;
    const noteRef = ref(this.db, `users/${userId}/vault/${toKey(noteId)}`);
    const snapshot = await get(noteRef);
    if (!snapshot.exists()) return null;
    const data = snapshot.val();
    return data;
  },

  /** With `knownSalt`, only if the cloud still has the key data with this salt. Otherwise another device's key would be lost. */
  async saveVaultMeta(userId, meta, knownSalt) {
    if (!this.db || !userId || !meta) return false;
    const metaRef = ref(this.db, `users/${userId}/vault_meta`);
    const payload = {
      ...meta,
      schemaVersion: meta?.schemaVersion !== undefined ? meta.schemaVersion : 1,
      appVersion: meta?.appVersion || '4.0.0'
    };
    if (knownSalt) {
      return changeExisting(metaRef, (current) => (current.salt === knownSalt ? payload : undefined));
    }
    await set(metaRef, payload);
    return true;
  },

  /** Everything is encrypted with the new key, so the previous one is no longer needed. */
  async removePreviousKey(userId, salt) {
    if (!this.db || !userId) return false;
    return changeExisting(ref(this.db, `users/${userId}/vault_meta`), ({ previousKey, ...current }) => (current.salt === salt ? current : undefined));
  },

  /** Up to `count` entries of 'vault', 'docs' or 'assets' after a key, as stored. */
  async getPage(userId, part, afterKey, count) {
    if (!this.db || !userId) throw new Error('Firebase is not connected');
    const start = afterKey === null ? [] : [startAfter(afterKey)];
    const snapshot = await get(query(ref(this.db, `users/${userId}/${part}`), orderByKey(), ...start, limitToFirst(count)));
    const entries = [];
    snapshot.forEach((entry) => { entries.push({ key: entry.key, id: fromKey(entry.key), value: entry.val() }); });
    return entries;
  },

  /** Replaces a note or document, unless it was changed since `seen` was read. */
  async replaceRecord(userId, part, key, seen, record) {
    if (!this.db || !userId) throw new Error('Firebase is not connected');
    const isSaved = await changeExisting(ref(this.db, `users/${userId}/${part}/${key}`), (current) => (isSameRecord(current, seen) ? record : undefined));
    if (isSaved && part === 'vault' && record.meta) {
      await runTransaction(
        ref(this.db, `users/${userId}/vault_index/${key}`),
        (current) => (current?.meta?.iv && current.meta.iv !== seen.meta.iv ? undefined : {
          id: fromKey(key), meta: record.meta, updatedAt: record.meta.updatedAt, deleted: !!record.meta.deleted, schemaVersion: record.meta.schemaVersion
        }),
        { applyLocally: false }
      );
    }
    return isSaved;
  },

  /** Saves the key data of a new vault. Resolves to false if the account has some, also if another device is just saving it. */
  async createVaultMeta(userId, meta) {
    if (!this.db || !userId || !meta) throw new Error('Firebase is not connected');
    const { committed } = await runTransaction(
      ref(this.db, `users/${userId}/vault_meta`),
      (current) => (current === null ? meta : undefined),
      { applyLocally: false }
    );
    return committed;
  },

  async deleteUserVault(userId) {
    if (!this.db || !userId) return false;
    try {
      await remove(ref(this.db, `users/${userId}`));
      return true;
    } catch (e) {
      console.warn('FirebaseBridge.deleteUserVault failed:', e);
      return false;
    }
  },

  async getVaultMeta(userId, timeoutMs = 15000) {
    if (!this.db || !userId) return null;
    const metaRef = ref(this.db, `users/${userId}/vault_meta`);
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Firebase network request timed out while fetching vault metadata. Please check your network connection.')), timeoutMs);
    });
    const snapshot = await Promise.race([get(metaRef), timeoutPromise]);
    return snapshot.exists() ? snapshot.val() : null;
  },

  async checkInviteCode(rawCode, timeoutMs = 15000) {
    if (!rawCode || typeof rawCode !== 'string') {
      return { valid: false, reason: 'empty' };
    }
    const normalized = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
    if (!normalized) {
      return { valid: false, reason: 'empty' };
    }
    if (/[.#$[\]/]/.test(normalized)) return { valid: false, reason: 'not_found' }; // no such key in Firebase
    if (!this.db) {
      return { valid: false, reason: 'no_db' };
    }
    try {
      if (typeof this.ensureAuth === 'function') {
        await this.ensureAuth();
      }
      const codeRef = ref(this.db, `invite_codes/${normalized}`);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Network timeout checking invite code')), timeoutMs);
      });
      const snapshot = await Promise.race([get(codeRef), timeoutPromise]);
      if (snapshot && snapshot.exists()) {
        const val = snapshot.val();
        const isActive = val === true || (typeof val === 'object' && val !== null && val.active !== false) || (typeof val === 'string' && val.toLowerCase() === 'active');
        if (isActive) {
          const owner = await Promise.race([get(ref(this.db, `invite_uses/${normalized}`)), timeoutPromise]);
          return { valid: true, code: normalized, data: val, owner: owner.val() };
        }
      }
      return { valid: false, reason: 'not_found' };
    } catch (err) {
      console.warn('FirebaseBridge.checkInviteCode failed:', err);
      return { valid: false, error: err };
    }
  },

  /**
   * Shows the server the invite code, which its rules ask for before a new vault. Refused if the account did so before.
   * Resolves to false if another account has used the code.
   */
  async joinWithInvite(userId, code) {
    if (!this.db || !userId || !code) return true;
    const use = ref(this.db, `invite_uses/${code}`);
    await set(use, userId).catch(() => {});
    await set(ref(this.db, `members/${userId}`), code).catch(() => {});
    const owner = await get(use).then((snapshot) => snapshot.val(), () => null);
    return owner === null || owner === userId;
  },

  /** The invite code that an account joined with, or null. */
  async getMemberCode(userId, timeoutMs = 15000) {
    if (!this.db || !userId) return null;
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Network timeout reading the invite code')), timeoutMs);
    });
    const snapshot = await Promise.race([get(ref(this.db, `members/${userId}`)), timeoutPromise]);
    return snapshot.val();
  },

  async getAllNotes(userId, timeoutMs = 25000) {
    if (!this.db || !userId) return [];
    const vaultRef = ref(this.db, `users/${userId}/vault`);
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Firebase network request timed out while fetching notes. Please check your network connection.')), timeoutMs);
    });
    const snapshot = await Promise.race([get(vaultRef), timeoutPromise]);
    if (!snapshot.exists()) return [];
    const data = snapshot.val();
    return Object.entries(withNames(data)).map(([id, val]) => {
      if (val && typeof val === 'object' && val.meta) {
        return { id, ...val };
      }
      return val;
    });
  },

  listenVault(userId, onUpdate, onError) {
    if (!this.db || !userId) return () => {};
    const vaultRef = ref(this.db, `users/${userId}/vault`);
    const unsubscribe = onValue(
      vaultRef,
      (snapshot) => {
        const val = snapshot.exists() ? withNames(snapshot.val()) : {};
        if (typeof onUpdate === 'function') {
          onUpdate(val);
        }
      },
      (err) => {
        if (typeof onError === 'function') onError(err);
      }
    );
    this._activeListeners.set(userId, unsubscribe);
    return () => {
      unsubscribe();
      this._activeListeners.delete(userId);
    };
  },

  async getVaultIndex(userId, timeoutMs = 25000) {
    if (!this.db || !userId) return {};
    const indexRef = ref(this.db, `users/${userId}/vault_index`);
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Firebase network request timed out while fetching vault index.')), timeoutMs);
    });
    const snapshot = await Promise.race([get(indexRef), timeoutPromise]);
    return snapshot.exists() ? withNames(snapshot.val()) : {};
  },

  listenVaultIndex(userId, onUpdate, onError) {
    if (!this.db || !userId) return () => {};
    const indexRef = ref(this.db, `users/${userId}/vault_index`);
    const unsubscribe = onValue(
      indexRef,
      (snapshot) => {
        const val = snapshot.exists() ? withNames(snapshot.val()) : {};
        if (typeof onUpdate === 'function') {
          onUpdate(val);
        }
      },
      (err) => {
        if (typeof onError === 'function') onError(err);
      }
    );
    this._activeListeners.set(`index:${userId}`, unsubscribe);
    return () => {
      unsubscribe();
      this._activeListeners.delete(`index:${userId}`);
    };
  },

  // ── Generic & Itemized encrypted documents (todos, planner, chat, colleagues, etc.) ──
  async saveDocItem(userId, kind, itemId, record) {
    if (!this.db || !userId || !kind || !itemId) return false;
    const docRef = ref(this.db, `users/${userId}/docs/${toKey(kind)}/${toKey(itemId)}`);
    await set(docRef, {
      ...record,
      schemaVersion: record?.schemaVersion !== undefined ? record.schemaVersion : 2,
      appVersion: record?.appVersion || '4.0.0'
    });
    return true;
  },

  async deleteDocItem(userId, kind, itemId, appVersion = '4.0.0') {
    if (!this.db || !userId || !kind || !itemId) return false;
    const docRef = ref(this.db, `users/${userId}/docs/${toKey(kind)}/${toKey(itemId)}`);
    await set(docRef, { id: itemId, deleted: true, updatedAt: Date.now(), schemaVersion: 2, appVersion });
    return true;
  },

  async getDocItem(userId, kind, itemId) {
    if (!this.db || !userId || !kind || !itemId) return null;
    const docRef = ref(this.db, `users/${userId}/docs/${toKey(kind)}/${toKey(itemId)}`);
    const snap = await get(docRef);
    return snap.exists() ? snap.val() : null;
  },

  async saveDoc(userId, docId, record) {
    if (!this.db || !userId || !docId) return false;
    const docRef = ref(this.db, `users/${userId}/docs/${toKey(docId)}`);
    await set(docRef, {
      ...record,
      schemaVersion: record?.schemaVersion !== undefined ? record.schemaVersion : 1,
      appVersion: record?.appVersion || '4.0.0'
    });
    return true;
  },

  /** Saves a document unless the cloud has a version (updatedAt) of it that this device does not know. */
  async saveDocIfKnown(userId, docId, record, knownVersions) {
    if (!this.db || !userId || !docId) throw new Error('Firebase is not connected');
    const { committed, snapshot } = await runTransaction(
      ref(this.db, `users/${userId}/docs/${toKey(docId)}`),
      (current) => (current === null || knownVersions.includes(current.updatedAt) ? record : undefined),
      { applyLocally: false }
    );
    return { isSaved: committed, current: snapshot.val() };
  },

  async getDoc(userId, docId) {
    if (!this.db || !userId || !docId) return null;
    return (await get(ref(this.db, `users/${userId}/docs/${toKey(docId)}`))).val();
  },

  async deleteDoc(userId, docId, appVersion = '4.0.0') {
    if (!this.db || !userId || !docId) return false;
    const docRef = ref(this.db, `users/${userId}/docs/${toKey(docId)}`);
    await set(docRef, { id: docId, deleted: true, updatedAt: Date.now(), schemaVersion: 1, appVersion });
    return true;
  },

  async getAllDocs(userId) {
    if (!this.db || !userId) return [];
    const snapshot = await get(ref(this.db, `users/${userId}/docs`));
    return snapshot.exists() ? Object.values(snapshot.val()) : [];
  },

  listenDocs(userId, onUpdate, onError) {
    if (!this.db || !userId) return () => {};
    const unsubscribe = onValue(
      ref(this.db, `users/${userId}/docs`),
      (snapshot) => {
        if (typeof onUpdate === 'function') onUpdate(snapshot.exists() ? withNames(snapshot.val()) : {});
      },
      (err) => {
        if (typeof onError === 'function') onError(err);
      }
    );
    return unsubscribe;
  },

  // ── Encrypted binary assets (images). Ciphertext is chunked into separate nodes. ──
  ASSET_CHUNK_SIZE: 2 * 1024 * 1024,

  async saveAsset(userId, assetId, record) {
    if (!this.db || !userId || !assetId || !record) return false;
    const { ciphertext = '', ...meta } = record;
    const base = `users/${userId}/assets/${toKey(assetId)}`;
    const earlier = (await get(ref(this.db, `${base}/meta`))).val();
    // Versions of the app that need the fixed place cannot read schema 3 anyway
    if (meta.schemaVersion >= 3) meta.chunkNode = `chunks-${toKey(meta.iv)}`;
    const chunkNode = chunkNodeOf(meta);
    const chunks = [];
    for (let i = 0; i < ciphertext.length; i += this.ASSET_CHUNK_SIZE) {
      chunks.push(ciphertext.slice(i, i + this.ASSET_CHUNK_SIZE));
    }
    // Chunks first, meta last: readers never observe a half-written asset.
    for (let i = 0; i < chunks.length; i++) {
      await set(ref(this.db, `${base}/${chunkNode}/${i}`), chunks[i]);
    }
    await set(ref(this.db, `${base}/meta`), {
      ...meta,
      chunkCount: chunks.length,
      schemaVersion: meta.schemaVersion !== undefined ? meta.schemaVersion : 1
    });
    if (earlier && chunkNodeOf(earlier) !== chunkNode) await remove(ref(this.db, `${base}/${chunkNodeOf(earlier)}`)).catch(() => {});
    return true;
  },

  async getAsset(userId, assetId) {
    if (!this.db || !userId || !assetId) return null;
    const metaSnap = await get(ref(this.db, `users/${userId}/assets/${toKey(assetId)}/meta`));
    if (!metaSnap.exists()) return null;
    const meta = metaSnap.val();
    if (meta.deleted) return null;
    let ciphertext = '';
    for (let i = 0; i < (meta.chunkCount || 0); i++) {
      const snap = await get(ref(this.db, `users/${userId}/assets/${toKey(assetId)}/${chunkNodeOf(meta)}/${i}`));
      if (!snap.exists()) return null;
      ciphertext += snap.val();
    }
    return { ...meta, ciphertext };
  },

  async deleteAsset(userId, assetId) {
    if (!this.db || !userId || !assetId) return false;
    await remove(ref(this.db, `users/${userId}/assets/${toKey(assetId)}`));
    return true;
  },

  async getAppInfo() {
    if (!this.db) return null;
    try {
      const infoRef = ref(this.db, 'app_info');
      const snapshot = await get(infoRef);
      return snapshot.exists() ? snapshot.val() : null;
    } catch (err) {
      console.warn('FirebaseBridge.getAppInfo failed:', err);
      return null;
    }
  },

  listenAppInfo(onUpdate, onError) {
    if (!this.db) return () => {};
    try {
      const infoRef = ref(this.db, 'app_info');
      const unsubscribe = onValue(
        infoRef,
        (snapshot) => {
          const val = snapshot.exists() ? snapshot.val() : null;
          if (typeof onUpdate === 'function') {
            onUpdate(val);
          }
        },
        (err) => {
          if (typeof onError === 'function') onError(err);
        }
      );
      this._activeListeners.set('app_info', unsubscribe);
      return () => {
        unsubscribe();
        this._activeListeners.delete('app_info');
      };
    } catch (err) {
      console.warn('FirebaseBridge.listenAppInfo failed:', err);
      return () => {};
    }
  }
};

if (typeof window !== 'undefined') {
  window.FirebaseBridge = FirebaseBridge;
}
if (typeof globalThis !== 'undefined') {
  globalThis.FirebaseBridge = FirebaseBridge;
}
