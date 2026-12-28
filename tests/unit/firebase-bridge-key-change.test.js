import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ tree: {}, isLocalCopyEmpty: true, writes: [] }));
const at = (path) => path.split('/').reduce((node, name) => node?.[name], db.tree) ?? null;
const put = (path, value) => {
  const names = path.split('/');
  const last = names.pop();
  let node = db.tree;
  for (const name of names) node = node[name] ??= {};
  if (value === null) delete node[last];
  else node[last] = structuredClone(value);
  db.writes.push(path);
};
const snapshot = (value) => ({
  val: () => (value === null ? null : structuredClone(value)),
  exists: () => value !== null,
  forEach: (visit) => Object.keys(value || {}).sort().forEach((key) => { visit({ key, val: () => structuredClone(value[key]) }); }),
});

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(), getApps: () => [] }));
vi.mock('firebase/auth', () => ({ GoogleAuthProvider: class {}, EmailAuthProvider: class {} }));
vi.mock('firebase/database', () => ({
  ref: (_db, path) => path,
  orderByKey: () => ({}),
  startAfter: (key) => ({ key }),
  limitToFirst: (count) => ({ count }),
  query: (path, ...rules) => ({ path, after: rules.find((rule) => rule.key)?.key, count: rules.find((rule) => rule.count).count }),
  get: async (target) => {
    if (typeof target === 'string') return snapshot(at(target));
    const entries = Object.entries(at(target.path) || {}).sort(([a], [b]) => (a < b ? -1 : 1));
    return snapshot(Object.fromEntries(entries.filter(([key]) => !target.after || key > target.after).slice(0, target.count)));
  },
  set: async (path, value) => put(path, value),
  remove: async (path) => put(path, null),
  // Like Firebase: first runs with what this device has cached (nothing), then with the value of the server
  runTransaction: async (path, update) => {
    if (update(null) === undefined) return { committed: false, snapshot: snapshot(null) };
    const next = update(structuredClone(at(path)));
    if (next === undefined) return { committed: false, snapshot: snapshot(at(path)) };
    if (next !== null) put(path, next);
    return { committed: true, snapshot: snapshot(next) };
  },
}));

const { FirebaseBridge } = await import('../../development/firebase-entry.js');

describe('Encrypting again in the real cloud connection', () => {
  const user = () => db.tree.users.anna;
  beforeEach(() => {
    FirebaseBridge.db = {};
    FirebaseBridge.ASSET_CHUNK_SIZE = 4;
    db.tree = { users: { anna: { vault_meta: { salt: 's1', previousKey: { iv: 'x' } } } } };
  });

  it('replaces the key data only if it is still the known one', async () => {
    expect(await FirebaseBridge.saveVaultMeta('anna', { salt: 's3' }, 's2')).toBe(false);
    expect(user().vault_meta.salt).toBe('s1');
    expect(await FirebaseBridge.saveVaultMeta('anna', { salt: 's2' }, 's1')).toBe(true);
    expect(user().vault_meta.salt).toBe('s2');
    db.tree = {};
    expect(await FirebaseBridge.saveVaultMeta('anna', { salt: 's2' }, 's1')).toBe(false);
  });

  it('removes only the previous key, and only from the same key data', async () => {
    expect(await FirebaseBridge.removePreviousKey('anna', 'other')).toBe(false);
    expect(user().vault_meta.previousKey).toBeTruthy();
    expect(await FirebaseBridge.removePreviousKey('anna', 's1')).toBe(true);
    expect(user().vault_meta).toEqual({ salt: 's1' });
  });

  it('goes through all entries in pages', async () => {
    user().vault = Object.fromEntries(['a%2E1', 'b', 'c', 'd', 'e'].map((key) => [key, { updatedAt: 1 }]));
    const seen = [];
    for (let after = null; ;) {
      const page = await FirebaseBridge.getPage('anna', 'vault', after, 2);
      seen.push(...page.map(({ id }) => id));
      if (page.length < 2) break;
      after = page[1].key;
    }
    expect(seen).toEqual(['a.1', 'b', 'c', 'd', 'e']);
  });

  it('replaces a note with its index entry, but not a newer one', async () => {
    const seen = { meta: { iv: 'm1', updatedAt: 1 }, body: { iv: 'b1', updatedAt: 1 } };
    const renewed = { meta: { iv: 'm2', updatedAt: 1 }, body: { iv: 'b2', updatedAt: 1 } };
    user().vault = { a: seen };
    user().vault_index = { a: { id: 'a', meta: seen.meta } };
    expect(await FirebaseBridge.replaceRecord('anna', 'vault', 'a', seen, renewed)).toBe(true);
    expect(user().vault.a).toEqual(renewed);
    expect(user().vault_index.a.meta.iv).toBe('m2');
    expect(await FirebaseBridge.replaceRecord('anna', 'vault', 'a', seen, seen)).toBe(false);
    expect(user().vault.a).toEqual(renewed);
    expect(await FirebaseBridge.replaceRecord('anna', 'vault', 'gone', seen, renewed)).toBe(false);
    expect(user().vault.gone).toBeUndefined();
  });

  it('replaces an image so that it can be read at every moment', async () => {
    await FirebaseBridge.saveAsset('anna', 'a.webp', { iv: 'i1', ciphertext: 'old-old-old', schemaVersion: 2 });
    expect(Object.keys(user().assets['a%2Ewebp'])).toContain('chunks'); // where earlier versions look
    db.writes = [];
    const saving = FirebaseBridge.saveAsset('anna', 'a.webp', { iv: 'i/2', ciphertext: 'new-new', schemaVersion: 3 });
    const readings = [];
    for (let i = 0; i < 6; i += 1) readings.push((await FirebaseBridge.getAsset('anna', 'a.webp'))?.ciphertext);
    await saving;
    expect(readings.every((text) => text === 'old-old-old' || text === 'new-new')).toBe(true);
    expect((await FirebaseBridge.getAsset('anna', 'a.webp')).ciphertext).toBe('new-new');
    expect(Object.keys(user().assets['a%2Ewebp']).sort()).toEqual(['chunks-i%2F2', 'meta']);
  });
});
