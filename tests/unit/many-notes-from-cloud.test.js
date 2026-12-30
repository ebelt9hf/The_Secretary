import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const LATER = 1e6;
const PICTURE = 'data:image/webp;base64,AAAA';
const PATH = 'notes/_assets/a.webp';
let sync;
let cloud;
let vault;

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js',
    'js/storage-migration.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js', 'js/app-crypto.js', 'js/app-firebase-sync.js',
  ]);
  sync = window.FirebaseSyncService;
});

const forgetDevice = () => {
  for (const value of Object.values(sync.state)) if (value instanceof Map) value.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  StorageAPI.clearNoteCache();
  _assetDataUrlCache.clear();
  _savedAssetPaths.clear();
};

beforeEach(async () => {
  sync.lockVault();
  forgetDevice();
  localStorage.clear();
  sync.state.vaultMeta = null;
  cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  await cloud.bridge.signInWithEmail('anna@example.com');
  vault = cloud.vault('anna');
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
  await sync.setupVault('a-long-passphrase');
});

afterEach(() => {
  vi.restoreAllMocks();
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
});

describe('Reading many notes from the cloud vault', () => {
  const fill = async (count) => {
    for (let i = 0; i < count; i++) {
      const id = `n${String(i).padStart(3, '0')}`;
      const updatedAt = 1000 + i;
      const seal = async (kind, data) => ({ id, updatedAt, ...await sync._seal(kind, id, data, updatedAt) });
      vault.notes[id] = { meta: { ...await seal('note-meta', { id, path: `notes/${id}.html`, title: id, updatedAt }), deleted: false }, body: await seal('note-body', { id, contentHtml: `text ${id}` }) };
    }
    return Object.keys(vault.notes).map((id) => `notes/${id}.html`);
  };
  const read = async (paths, options) => {
    const found = new Map();
    await StorageAPI.readManyNotes(paths, (path, text) => found.set(path, text), options);
    return found;
  };

  it('needs a request per page instead of one per note, and none the next time', async () => {
    const paths = await fill(230);
    const getPage = vi.spyOn(cloud.bridge, 'getPage');
    const getNote = vi.spyOn(cloud.bridge, 'getNote');
    const found = await read(paths);
    expect([...found.keys()].sort()).toEqual(paths);
    expect(found.get('notes/n117.html')).toBe('text n117');
    expect(getPage).toHaveBeenCalledTimes(3);
    expect(getNote).not.toHaveBeenCalled();

    expect((await read(paths)).size).toBe(230);
    expect(getPage).toHaveBeenCalledTimes(3);
  });

  it('downloads several parts at once and misses none, also with numbers as ids', async () => {
    const paths = await fill(450);
    for (const id of ['7', '99999', 'zz', 'A-1']) {
      vault.notes[id] = { meta: { id, updatedAt: 1, ...await sync._seal('note-meta', id, { id, path: `notes/${id}.html`, updatedAt: 1 }, 1), deleted: false }, body: { id, updatedAt: 1, ...await sync._seal('note-body', id, { id, contentHtml: `text ${id}` }, 1) } };
      paths.push(`notes/${id}.html`);
    }
    // Like Firebase: whole numbers first
    const isNumber = (key) => /^\d+$/.test(key);
    const compare = (a, b) => isNumber(b) - isNumber(a) || (isNumber(a) ? a - b : a < b ? -1 : Number(a > b));
    let atOnce = 0;
    let most = 0;
    vi.spyOn(cloud.bridge, 'getPage').mockImplementation(async (_uid, _part, after, count) => {
      most = Math.max(most, ++atOnce);
      await new Promise((resolve) => { setTimeout(resolve, 5); });
      atOnce--;
      return Object.keys(vault.notes).sort(compare).filter((key) => after === null || compare(key, after) > 0).slice(0, count)
        .map((key) => ({ key, id: key, value: structuredClone(vault.notes[key]) }));
    });
    const getNote = vi.spyOn(cloud.bridge, 'getNote');
    const seen = [];
    await StorageAPI.readManyNotes(paths, (path, text) => seen.push(`${path}|${text}`));
    expect(seen.sort()).toEqual(paths.map((path) => `${path}|text ${path.slice(6, -5)}`).sort());
    expect(most).toBeGreaterThanOrEqual(4);
    expect(getNote.mock.calls.length).toBeLessThanOrEqual(3); // only the notes at the borders, if at all
  });

  it('downloads a single missing note alone, and nothing when only those on the device are wanted', async () => {
    const paths = await fill(60);
    const getPage = vi.spyOn(cloud.bridge, 'getPage');
    const local = await read(paths, { onlyOnDevice: true });
    expect([...local.values()].every((text) => text === '')).toBe(true);
    expect((await read(paths.slice(0, 1))).get(paths[0])).toBe('text n000');
    expect(getPage).not.toHaveBeenCalled();
  });

  it('gives the text that was edited here, and does not overwrite it', async () => {
    const paths = await fill(80);
    await sync.queueSyncNote({ id: 'n005', title: 'n005', contentHtml: 'mine' }, LATER);
    const found = await read(paths);
    expect(found.get('notes/n005.html')).toBe('mine');
    expect((await VaultIDBStorage.getNote('n005')).contentHtml).toBe('mine');
  });

  it('falls back to single notes when pages cannot be loaded, and stops when asked', async () => {
    const paths = await fill(60);
    vi.spyOn(cloud.bridge, 'getPage').mockRejectedValue(new Error('offline'));
    expect((await read(paths)).size).toBe(60);
    forgetDevice();
    expect((await read(paths, { isStopped: () => true })).size).toBe(0);
  });
});

describe('Uploading the pictures of a note', () => {
  const html = `<p><img src="${PICTURE}" data-asset-path="${PATH}"></p>`;
  const save = async (text = html) => {
    const upload = vi.spyOn(cloud.bridge, 'saveAsset');
    const saved = await processAndExternalizeImages(text);
    await sync.flushQueue();
    expect(saved).toContain(`src="${PATH}"`);
    const { length } = upload.mock.calls;
    upload.mockRestore();
    return length;
  };

  it('happens once, also after a restart', async () => {
    expect(await save()).toBe(1);
    _savedAssetPaths.clear(); // as after a restart
    expect(await save()).toBe(0);
  });

  it('is not needed for a picture that came from the cloud', async () => {
    await save();
    forgetDevice();
    expect(await StorageAPI.readAsset(PATH)).toBe(PICTURE);
    expect(await save()).toBe(0);
  });

  it('happens again for a changed picture, and for one that was never confirmed', async () => {
    await save();
    _savedAssetPaths.clear();
    expect(await save(html.replace('AAAA', 'BBBB'))).toBe(1);
    expect((await VaultIDBStorage.getRecord('assets', 'a.webp')).data).toBe('data:image/webp;base64,BBBB');

    forgetDevice();
    await VaultIDBStorage.putRecord('assets', { id: 'a.webp', data: PICTURE }); // from the folder, or from an earlier version
    expect(await save()).toBe(1);
  });

  it('happens for a new vault, which does not have it', async () => {
    await save();
    _savedAssetPaths.clear();
    sync.state.vaultMeta = { ...sync.state.vaultMeta, salt: 'another' };
    expect(await sync.isAssetInVault(PATH, PICTURE)).toBe(false);
  });
});
