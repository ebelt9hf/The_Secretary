import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ value: null }));

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(), getApps: () => [] }));
vi.mock('firebase/auth', () => ({ GoogleAuthProvider: class {}, EmailAuthProvider: class {} }));
vi.mock('firebase/database', () => ({
  ref: (_db, path) => path,
  // Like Firebase: first runs with what this device has cached, then with the value of the server
  runTransaction: async (_ref, update) => {
    if (update(null) === undefined) return { committed: false, snapshot: { val: () => null } };
    const next = update(store.value);
    if (next === undefined) return { committed: false, snapshot: { val: () => store.value } };
    store.value = next;
    return { committed: true, snapshot: { val: () => next } };
  },
}));

const { FirebaseBridge } = await import('../../development/firebase-entry.js');

describe('Saving a document only over a known version', () => {
  const mine = { updatedAt: 3 };
  const save = (known) => FirebaseBridge.saveDocIfKnown('anna', 'todos__manifest', mine, known);

  beforeEach(() => { FirebaseBridge.db = {}; });

  it('saves a new document, and one that has not changed', async () => {
    store.value = null;
    expect(await save([])).toEqual({ isSaved: true, current: mine });
    store.value = { updatedAt: 1 };
    expect((await save([1])).isSaved).toBe(true);
    expect(store.value).toEqual(mine);
  });

  it('returns the one of another device instead of replacing it', async () => {
    store.value = { updatedAt: 2 };
    expect(await save([1])).toEqual({ isSaved: false, current: { updatedAt: 2 } });
    expect(store.value).toEqual({ updatedAt: 2 });
  });
});
