import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map());

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(), getApps: () => [] }));
vi.mock('firebase/auth', () => ({ GoogleAuthProvider: class {}, EmailAuthProvider: class {} }));
vi.mock('firebase/database', () => {
  const snapshot = (path) => {
    const children = [...store].filter(([key]) => key.startsWith(`${path}/`)).map(([key, value]) => [key.slice(path.length + 1), value]);
    const value = store.get(path) ?? (children.length > 0 ? Object.fromEntries(children) : null);
    return { exists: () => value !== null, val: () => value };
  };
  return {
    // Like Firebase, which does not accept these characters
    ref: (_db, path) => { if (/[.#$[\]]/.test(path)) throw new Error(`invalid path = "${path}"`); return path; },
    set: async (path, value) => { store.set(path, value); },
    get: async (path) => snapshot(path),
    onValue: (path, listener) => { listener(snapshot(path)); return () => {}; },
  };
});

const { FirebaseBridge } = await import('../../development/firebase-entry.js');

describe('Names that Firebase does not accept as a key', () => {
  beforeEach(() => { store.clear(); FirebaseBridge.db = {}; });

  it('do not keep the text of a trashed note from other devices', async () => {
    await FirebaseBridge.saveDoc('anna', 'trash__note-1.html', { id: 'trash__note-1.html', ciphertext: 'x' });
    await FirebaseBridge.saveDoc('anna', 'todos__manifest', { id: 'todos__manifest' });
    const received = vi.fn();
    FirebaseBridge.listenDocs('anna', received);
    expect(Object.keys(received.mock.calls[0][0])).toEqual(['trash__note-1.html', 'todos__manifest']);
    expect([...store.keys()]).toContain('users/anna/docs/todos__manifest'); // as before
  });

  it('do not keep images from other devices', async () => {
    await FirebaseBridge.saveAsset('anna', 'image.webp', { id: 'image.webp', iv: 'iv', ciphertext: 'abc' });
    expect(await FirebaseBridge.getAsset('anna', 'image.webp')).toMatchObject({ id: 'image.webp', ciphertext: 'abc' });
  });

  it('do not keep notes from other devices', async () => {
    await FirebaseBridge.saveNoteMeta('anna', 'v1.2 plan', { updatedAt: 1, ciphertext: 'x' });
    const received = vi.fn();
    FirebaseBridge.listenVaultIndex('anna', received);
    expect(Object.keys(received.mock.calls[0][0])).toEqual(['v1.2 plan']);
  });
});
