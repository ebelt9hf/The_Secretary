const copy = (value) => JSON.parse(JSON.stringify(value));

/** Stands in for Firebase: every account has its own vault, and only the signed-in user can use it. */
export function createFakeCloud() {
  const vaults = new Map(); // uid -> { meta, notes, docs, assets }
  const cloud = {
    vaults,
    user: null, // who is signed in on this device
    guests: 0,
    accounts: new Set(),
    isSignInRecent: true,
    logins: new Map(), // email -> { uid, password }, for logins with a vault code
    inviteCodes: new Set(),
    inviteUses: new Map(), // code -> uid
    members: new Map(), // uid -> code
    failing: new Set(), // names of bridge functions that do not work
    vault(uid) {
      if (!vaults.has(uid)) vaults.set(uid, { meta: null, notes: {}, docs: {}, assets: {} });
      return vaults.get(uid);
    },
  };
  const own = (uid, action) => {
    if (cloud.failing.has(action)) throw new Error(`network: ${action}`);
    if (cloud.user?.uid !== uid) throw Object.assign(new Error('permission_denied'), { code: 'PERMISSION_DENIED' });
    return cloud.vault(uid);
  };
  const signIn = (uid) => { cloud.accounts.add(uid); cloud.user = { uid, email: `${uid}@example.com`, isAnonymous: false }; return cloud.user; };
  const refuse = (code) => { throw Object.assign(new Error(code), { code }); };
  const isVaultLogin = (email) => email.startsWith('vault-');
  const openLogin = (email, password) => {
    if (cloud.failing.has('signIn')) refuse('auth/network-request-failed');
    const login = cloud.logins.get(email);
    if (login?.password !== password) refuse('auth/invalid-credential');
    cloud.user = { uid: login.uid, email, isAnonymous: false };
    return cloud.user;
  };
  const addLogin = (uid, email, password) => {
    if (cloud.logins.has(email)) refuse('auth/email-already-in-use');
    cloud.logins.set(email, { uid, password });
    return openLogin(email, password);
  };
  const listen = (uid, onData, onError, read) => {
    try { onData(copy(read(own(uid, 'listen')))); } catch (e) { onError?.(e); }
    return () => {};
  };
  cloud.bridge = {
    init: () => true,
    getUser: () => cloud.user,
    ensureAuth: async () => {
      if (!cloud.user) cloud.user = { uid: `guest-${++cloud.guests}`, isAnonymous: true };
      return cloud.user;
    },
    signInWithEmail: async (email, password) => (isVaultLogin(email) ? openLogin(email, password) : signIn(email.split('@')[0])),
    signUpWithEmail: async (email, password) => (isVaultLogin(email) ? addLogin(`user-${cloud.logins.size + 1}`, email, password) : signIn(email.split('@')[0])),
    signOut: async () => { cloud.user = null; },
    setLoginPassword: async (password) => { cloud.logins.get(cloud.user.email).password = password; },
    changeLoginPassword: async (email, oldPassword, newPassword) => {
      if (cloud.failing.has('changeLoginPassword')) refuse('auth/network-request-failed');
      openLogin(email, oldPassword);
      cloud.logins.get(email).password = newPassword;
      if (cloud.failing.has('answer of changeLoginPassword')) refuse('auth/network-request-failed');
    },
    checkInviteCode: async (rawCode) => {
      const code = rawCode.trim().toUpperCase().replace(/[\s_]+/g, '-');
      return cloud.inviteCodes.has(code) ? { valid: true, owner: cloud.inviteUses.get(code) ?? null } : { valid: false, reason: 'not_found' };
    },
    getMemberCode: async (uid) => cloud.members.get(uid) ?? null,
    joinWithInvite: async (uid, code) => {
      if (!cloud.inviteUses.has(code)) cloud.inviteUses.set(code, uid);
      if (cloud.inviteUses.get(code) !== uid) return false;
      cloud.members.set(uid, code);
      return true;
    },
    linkEmail: async (email, password) => { if (isVaultLogin(email)) return addLogin(cloud.user.uid, email, password); cloud.user = { ...cloud.user, isAnonymous: false }; return cloud.user; },
    getVaultMeta: async (uid) => copy(own(uid, 'getVaultMeta').meta),
    saveVaultMeta: async (uid, meta, knownSalt) => {
      const target = own(uid, 'saveVaultMeta');
      if (knownSalt && target.meta?.salt !== knownSalt) return false;
      target.meta = copy(meta);
      return true;
    },
    removePreviousKey: async (uid, salt) => {
      const { meta } = own(uid, 'removePreviousKey');
      if (meta?.salt !== salt) return false;
      delete meta.previousKey;
      return true;
    },
    getPage: async (uid, part, afterKey, count) => Object.entries(own(uid, 'getPage')[part === 'vault' ? 'notes' : part])
      .sort(([a], [b]) => (a < b ? -1 : 1)).filter(([key]) => afterKey === null || key > afterKey).slice(0, count)
      .map(([key, value]) => ({ key, id: key, value: copy(value) })),
    replaceRecord: async (uid, part, key, seen, record) => {
      const [name, item] = key.split('/'); // with an item in a group of documents
      let store = own(uid, 'replaceRecord')[part === 'vault' ? 'notes' : part];
      if (item) store = store[name];
      if (JSON.stringify(store[item || name]) !== JSON.stringify(seen)) return false;
      store[item || name] = copy(record);
      return true;
    },
    getDoc: async (uid, key) => copy(own(uid, 'getDoc').docs[key] || null),
    createVaultMeta: async (uid, meta) => {
      if (own(uid, 'saveVaultMeta').meta) return false;
      cloud.vault(uid).meta = copy(meta);
      return true;
    },
    getAllNotes: async (uid) => Object.entries(own(uid, 'getAllNotes').notes).map(([id, note]) => ({ id, ...copy(note) })),
    getNote: async (uid, id) => copy(own(uid, 'getNote').notes[id] || null),
    getNoteMeta: async (uid, id) => copy(own(uid, 'getNote').notes[id]?.meta || null),
    getNoteBody: async (uid, id) => copy(own(uid, 'getNoteBody').notes[id]?.body || null),
    saveNoteMeta: async (uid, id, meta) => { const { notes } = own(uid, 'saveNoteMeta'); notes[id] = { ...notes[id], meta: copy(meta) }; return true; },
    saveNoteBody: async (uid, id, body) => { const { notes } = own(uid, 'saveNoteBody'); notes[id] = { ...notes[id], body: copy(body) }; return true; },
    saveNote: async (uid, id, note) => { own(uid, 'saveNote').notes[id] = copy(note); return true; },
    deleteNote: async (uid, id) => { own(uid, 'deleteNote').notes[id] = { meta: { id, deleted: true, updatedAt: Date.now() } }; return true; },
    saveDoc: async (uid, key, doc) => { own(uid, 'saveDoc').docs[key] = copy(doc); return true; },
    saveDocIfKnown: async (uid, key, doc, knownVersions) => {
      const { docs } = own(uid, 'saveDoc');
      if (docs[key] && !knownVersions.includes(docs[key].updatedAt)) return { isSaved: false, current: copy(docs[key]) };
      docs[key] = copy(doc);
      return { isSaved: true, current: copy(doc) };
    },
    deleteDoc: async (uid, key) => { own(uid, 'deleteDoc').docs[key] = { id: key, deleted: true, updatedAt: Date.now() }; return true; },
    saveAsset: async (uid, id, asset) => { own(uid, 'saveAsset').assets[id] = copy(asset); return true; },
    getAsset: async (uid, id) => copy(own(uid, 'getAsset').assets[id] || null),
    deleteUserData: async (uid) => { own(uid, 'deleteUserData'); vaults.delete(uid); return true; },
    hasRecentSignIn: async () => cloud.isSignInRecent,
    deleteCurrentUser: async () => {
      if (cloud.failing.has('deleteCurrentUser')) throw new Error('network: deleteCurrentUser');
      if (!cloud.isSignInRecent) throw Object.assign(new Error('sign in again'), { code: 'auth/requires-recent-login' });
      cloud.accounts.delete(cloud.user.uid);
      cloud.user = null;
      return true;
    },
    listenVaultIndex: (uid, onData, onError) => listen(uid, onData, onError, ({ notes }) => Object.fromEntries(
      Object.entries(notes).filter(([, { meta }]) => meta).map(([id, { meta }]) => [id, { id, meta, updatedAt: meta.updatedAt, deleted: !!meta.deleted }])
    )),
    listenDocs: (uid, onData, onError) => listen(uid, onData, onError, ({ docs }) => docs),
  };
  return cloud;
}
