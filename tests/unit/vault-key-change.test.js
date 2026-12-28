import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../../src/store/cloudSyncDialogsStore.ts';
import { createFakeCloud } from '../helpers/fake-cloud.js';
import { setupLegacyVault } from '../helpers/legacy-vault.js';

const OLD = 'the-old-passphrase';
const NEW = 'the-new-passphrase';
const PICTURE = 'data:image/webp;base64,AAAA';
let sync, cloud, vault;

const useNewDevice = () => {
  sync.lockVault();
  for (const value of Object.values(sync.state)) if (value instanceof Map) value.clear();
  sync._cloudVersions.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  localStorage.clear();
  sync.state.vaultMeta = null;
  delete settings.vaultMeta;
  delete settings.vaultId;
};
const saveDevice = () => {
  const state = { ...sync.state };
  for (const [name, value] of Object.entries(state)) if (value instanceof Map) state[name] = new Map(value);
  const versions = new Map(sync._cloudVersions);
  const previousKey = sync._previousKey;
  const stores = Object.fromEntries(Object.entries(VaultIDBStorage._memFallback).map(([name, store]) => [name, new Map(store)]));
  const { vaultMeta, vaultId } = settings;
  return () => {
    Object.assign(sync.state, state);
    sync._cloudVersions = versions;
    sync._previousKey = previousKey;
    Object.assign(VaultIDBStorage._memFallback, stores);
    Object.assign(settings, { vaultMeta, vaultId });
  };
};
const NOTES = Array.from({ length: 30 }, (_, i) => `note-${i}`);
const fillVault = async () => {
  for (const id of NOTES) await sync.queueSyncNote({ id, title: id, contentHtml: `text of ${id}`, updatedAt: Date.now() - 1e10 }, 1e6);
  await sync.putDoc('todos', 'manifest', { todos: [{ id: 't' }] }, 1e6);
  for (const name of ['a.webp', 'b.webp']) await sync.saveAsset(name, PICTURE, {}, 1e6);
  await sync.flushQueue();
  // Written by early versions: a note in one piece, and documents in groups
  if (!sync.state.vaultMeta.dataFormat) {
    const encrypt = (data) => CryptoEngine.encryptData(sync.state.masterKey, data);
    vault.notes.early = { id: 'early', updatedAt: 5, ...await encrypt({ id: 'early', title: 'Early', contentHtml: 'early text' }) };
    vault.docs.chat = { one: { id: 'one', updatedAt: 6, ...await encrypt({ data: { text: 'hi' } }) } };
  }
  expect(sync.hasPendingCloudWrites()).toBe(false);
};
const recordsOf = () => [
  ...Object.values(vault.notes).flatMap((note) => [note, note.meta, note.body]), ...Object.values(vault.docs), vault.docs.chat?.one,
  ...Object.values(vault.assets),
].filter((record) => record?.ciphertext);
const outdated = () => recordsOf().filter((record) => !(record.schemaVersion >= 3)).length;
const finished = () => vi.waitFor(() => { expect(vault.meta.previousKey).toBeUndefined(); expect(sync._isConverting).toBe(false); }, 8000);
const expectAllReadable = async ({ withEarly = true } = {}) => {
  for (const id of NOTES) expect((await sync.getNote(id))?.contentHtml).toBe(`text of ${id}`);
  expect(await sync.getDoc('todos', 'manifest')).toEqual({ todos: [{ id: 't' }] });
  for (const name of ['a.webp', 'b.webp']) expect(await sync.getAsset(name)).toBe(PICTURE);
  if (!withEarly) return;
  expect((await sync.getNote('early'))?.contentHtml).toBe('early text');
  expect(await sync.getDoc('chat', 'one')).toEqual({ text: 'hi' });
};
const useLegacyVault = async () => {
  useNewDevice();
  cloud.vaults.clear();
  vi.spyOn(CryptoEngine, 'setupVault').mockImplementationOnce(setupLegacyVault);
  await sync.setupVault(OLD);
  vault = cloud.vault('anna');
  vault.meta.schemaVersion = sync.state.vaultMeta.schemaVersion = 2;
};

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/storage-migration.js', 'js/app-notes.js', 'js/app-board.js',
    'js/app-overlay.js', 'js/app-planner.js', 'js/app-todos-board.js', 'js/app-collab.js', 'js/app-init.js',
    'js/app-crypto.js', 'js/app-firebase-sync.js',
  ]);
  sync = window.FirebaseSyncService;
  window.broadcastSync = vi.fn();
});

beforeEach(async () => {
  window.showToast = globalThis.showToast = vi.fn();
  window.openModal = globalThis.openModal = vi.fn();
  window.closeModal = globalThis.closeModal = vi.fn();
  window.noticeKeyReplaced = vi.fn();
  window.noticeOlderCloudVersion = vi.fn();
  sync.OLDER_VERSION_DELAY_MS = 10;
  sync.KEY_CHANGE_RETRY_MS = 1e7;
  cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  useNewDevice();
  await cloud.bridge.signInWithEmail('anna@example.com');
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
  await sync.setupVault(OLD);
  vault = cloud.vault('anna');
});

afterEach(() => {
  vi.restoreAllMocks();
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

describe('Records in the cloud', () => {
  const edit = (id, contentHtml) => sync.queueSyncNote({ id, title: id, contentHtml }, 0);

  it('cannot be passed off as another note', async () => {
    await edit('a', 'text of a');
    await edit('b', 'text of b');
    vault.notes.a.body = { ...vault.notes.b.body, id: 'a' };
    useNewDevice();
    await sync.unlockVault(OLD);
    VaultIDBStorage._memFallback.notes.clear();
    sync.state.localCache.clear();
    expect(await sync.getNote('a')).toBeNull();
    expect(sync.isNoteUnreadable('a')).toBe(true);
    expect((await sync.getNote('b')).contentHtml).toBe('text of b');
  });

  it('cannot get a new date, or the outdated format', async () => {
    await edit('a', 'old');
    const old = structuredClone(vault.notes.a);
    await edit('a', 'new');
    const later = Date.now() + 1e6;
    const open = (record) => sync._open('note-body', 'a', record);
    await expect(open({ ...old.body, updatedAt: later })).rejects.toThrow();
    await expect(open({ ...old.body, keyId: undefined })).rejects.toThrow('outdated');
    vault.notes.a = { meta: { ...old.meta, updatedAt: later }, body: { ...old.body, updatedAt: later } };
    sync.listenRemoteVault();
    await vi.waitFor(() => expect(sync.isNoteUnreadable('a')).toBe(true));
    expect((await sync.getNote('a')).contentHtml).toBe('new');
  });

  it('are reported if the cloud goes back to an old version, also after a restart', async () => {
    await edit('a', 'old');
    const old = structuredClone(vault.notes.a);
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    await edit('a', 'new');
    vault.notes.a = old;
    sync.lockVault();
    await sync.unlockVault(OLD);
    await vi.waitFor(() => expect(window.noticeOlderCloudVersion).toHaveBeenCalled());
    expect((await sync.getNote('a')).contentHtml).toBe('new');
  });

  it('are not reported for normal edits, or a message that arrives late', async () => {
    await edit('a', 'old');
    const late = structuredClone(vault.notes.a.meta);
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    await edit('a', 'new');
    await sync._open('note-meta', 'a', late);
    await sync.updateNoteMetadata('a', { pinned: true }, 0);
    await sync.deleteNote('a', 0);
    sync.lockVault();
    await sync.unlockVault(OLD);
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    expect(window.noticeOlderCloudVersion).not.toHaveBeenCalled();
  });
});

describe('A vault from before', () => {
  beforeEach(useLegacyVault);

  it('stays in the format that other devices with an older version can read', async () => {
    await fillVault();
    expect(recordsOf().every((record) => !(record.schemaVersion >= 3))).toBe(true);
    await sync.rotatePassphrase(OLD, NEW);
    expect(vault.meta.dataFormat).toBeUndefined();
    expect(vault.meta.kdfIterations).toBe(600000);
    useNewDevice();
    await sync.unlockVault(NEW);
    await expectAllReadable();
  }, 20000);

  it('gets a new key, and everything is encrypted again', async () => {
    await fillVault();
    const oldKey = sync.state.masterKey;
    const versions = Object.fromEntries(NOTES.map((id) => [id, vault.notes[id].meta.updatedAt]));
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    expect(outdated()).toBe(0);
    for (const record of recordsOf()) await expect(CryptoEngine.decryptData(oldKey, record)).rejects.toThrow();
    for (const id of NOTES) expect(vault.notes[id].meta.updatedAt).toBe(versions[id]);
    expect(window.noticeKeyReplaced).toHaveBeenCalledTimes(1);
    await expectAllReadable({ withEarly: false });
    useNewDevice();
    expect(await sync.unlockVault(OLD)).toBe(false);
    expect(await sync.unlockVault(NEW)).toBe(true);
    await expectAllReadable();
  }, 20000);

  it.each(['getPage', 'replaceRecord', 'saveAsset', 'removePreviousKey'])('stays readable if that is interrupted (%s), and another device finishes it', async (action) => {
    await fillVault();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    if (action === 'replaceRecord') {
      const replace = cloud.bridge.replaceRecord;
      let count = 0;
      vi.spyOn(cloud.bridge, 'replaceRecord').mockImplementation((...args) => {
        count += 1;
        if (count > 20) throw new Error('network');
        return replace(...args);
      });
    } else cloud.failing.add(action);
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await vi.waitFor(() => expect(sync._isConverting).toBe(false));
    expect(vault.meta.previousKey).toBeTruthy();
    if (action === 'replaceRecord') expect(outdated()).toBeGreaterThan(0);
    await expect(sync.rotatePassphrase(NEW, OLD, { isNewKey: true })).rejects.toMatchObject({ code: 'key-change-running' });
    useNewDevice();
    await sync.unlockVault(NEW);
    await expectAllReadable();
    cloud.failing.clear();
    vi.restoreAllMocks();
    await sync._convertToNewKey();
    await finished();
    expect(outdated()).toBe(0);
    useNewDevice();
    await sync.unlockVault(NEW);
    await expectAllReadable();
  }, 20000);

  it('keeps an edit that another device makes meanwhile', async () => {
    await fillVault();
    const replace = cloud.bridge.replaceRecord;
    vi.spyOn(cloud.bridge, 'replaceRecord').mockImplementation(async (uid, part, key, seen, record) => {
      if (key === 'note-3' && !vault.notes['note-3'].isEdited) {
        const updatedAt = Date.now();
        vault.notes['note-3'] = {
          isEdited: true,
          meta: { id: key, updatedAt, ...await sync._seal('note-meta', key, { id: key, title: 'Edited', updatedAt }, updatedAt) },
          body: { id: key, updatedAt, ...await sync._seal('note-body', key, { contentHtml: 'edited' }, updatedAt) },
        };
      }
      return replace(uid, part, key, seen, record);
    });
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    useNewDevice();
    await sync.unlockVault(NEW);
    expect((await sync.getNote('note-3')).contentHtml).toBe('edited');
  }, 20000);

  it('leaves what was unreadable before, and still finishes', async () => {
    await fillVault();
    const { key } = await CryptoEngine.setupVault('some-other-passphrase');
    const foreign = { id: 'foreign', updatedAt: 7, ...await CryptoEngine.encryptData(key, { x: 1 }) };
    vault.docs.foreign = foreign;
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    expect(vault.docs.foreign).toEqual(foreign);
  }, 20000);

  it('locks another device, which then opens with the new passphrase and sends its edit', async () => {
    await fillVault();
    const restore = saveDevice();
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    sync.lockVault();
    restore();
    await sync.queueSyncNote({ id: 'mine', title: 'M', contentHtml: 'mine' }, 0);
    expect(vault.notes.mine).toBeUndefined();
    expect(sync.state.isUnlocked).toBe(false);
    expect(await sync.unlockVault(NEW)).toBe(true);
    await sync.flushQueue();
    expect(vault.notes.mine.body.schemaVersion).toBe(3);
    await expectAllReadable();
  }, 20000);

  it('does not accept the previous key again once it is gone', async () => {
    await fillVault();
    const outdatedNote = structuredClone(vault.notes['note-1']);
    let metaWithKey;
    const remove = cloud.bridge.removePreviousKey;
    vi.spyOn(cloud.bridge, 'removePreviousKey').mockImplementation((...args) => { metaWithKey = structuredClone(vault.meta); return remove(...args); });
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    await vi.waitFor(() => expect(settings.vaultMeta.previousKey).toBeUndefined());
    vault.meta = metaWithKey;
    sync.lockVault();
    await sync.unlockVault(NEW);
    expect(sync._previousKey).toBeNull();
    await expect(sync._open('note-body', 'note-1', outdatedNote.body)).rejects.toThrow('outdated');
  }, 20000);

  it('does not open with an older version of the app, which would write unreadable data', async () => {
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    const { salt, kdfIterations, wrappedKey, canaryIv, canaryCiphertext } = vault.meta;
    const passphraseKey = await CryptoEngine.deriveKey(NEW, salt, kdfIterations);
    const { key } = await CryptoEngine.decryptData(passphraseKey, wrappedKey);
    const dataKey = await CryptoEngine._importDataKey(CryptoEngine.base64ToArrayBuffer(key));
    await expect(CryptoEngine.decryptData(dataKey, { iv: canaryIv, ciphertext: canaryCiphertext })).rejects.toThrow();
  });

  it('does not lose a key that another device sets at the same moment', async () => {
    const save = cloud.bridge.saveVaultMeta;
    vi.spyOn(cloud.bridge, 'saveVaultMeta').mockImplementationOnce(async (...args) => {
      vault.meta = { ...vault.meta, salt: 'of-another-device' };
      return save(...args);
    });
    await expect(sync.rotatePassphrase(OLD, NEW, { isNewKey: true })).rejects.toMatchObject({ code: 'vault-not-saved' });
    expect(vault.meta.salt).toBe('of-another-device');
  });
});

describe('A vault in the new format', () => {
  it('can get another new key', async () => {
    await fillVault();
    const oldKey = sync.state.masterKey;
    await sync.rotatePassphrase(OLD, NEW, { isNewKey: true });
    await finished();
    for (const [id, note] of Object.entries(vault.notes)) {
      await expect(CryptoEngine.decryptData(oldKey, note.body, sync._contextOf('note-body', id, note.body.updatedAt))).rejects.toThrow();
    }
    useNewDevice();
    await sync.unlockVault(NEW);
    await expectAllReadable({ withEarly: false });
  }, 20000);
});
