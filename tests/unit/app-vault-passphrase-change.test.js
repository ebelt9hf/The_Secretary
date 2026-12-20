import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const OLD = 'the-old-passphrase';
const NEW = 'the-new-passphrase';
const YEAR = 365 * 24 * 60 * 60 * 1000;
const KINDS = ['todos', 'planner', 'colleagues', 'chat', 'trash', 'stash', 'topic_memories', 'history', 'settings'];

let sync;
let cloud;
let vault; // what the cloud stores for the account

/** This device forgets everything, or is another device of the same account. */
const useNewDevice = () => {
  sync.lockVault();
  for (const name of ['localCache', 'manifestCache', 'encryptedDocs', 'docsCache', 'encryptedAssets', 'assetsCache',
    'pendingQueue', 'pendingDocsQueue', 'pendingAssetsQueue']) sync.state[name].clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  localStorage.clear();
  sync.state.vaultMeta = null;
  delete settings.vaultMeta;
  delete settings.vaultId;
};
/** Leaves and later restores this device, so that a test can act as a second one. */
const saveDevice = () => {
  const state = { ...sync.state };
  for (const [name, value] of Object.entries(state)) if (value instanceof Map) state[name] = new Map(value);
  const stores = Object.fromEntries(Object.entries(VaultIDBStorage._memFallback).map(([name, store]) => [name, new Map(store)]));
  const { vaultMeta, vaultId } = settings;
  return () => {
    Object.assign(sync.state, state);
    Object.assign(VaultIDBStorage._memFallback, stores);
    Object.assign(settings, { vaultMeta, vaultId });
  };
};
const fillVault = async () => {
  for (let i = 0; i < 300; i += 1) {
    await sync.queueSyncNote({ id: `old-${i}`, title: `Old ${i}`, contentHtml: `text ${i}`, updatedAt: Date.now() - YEAR + i }, 1e6);
  }
  await sync.queueSyncNote({ id: 'recent', title: 'Recent', contentHtml: 'recent text' }, 1e6);
  for (const kind of KINDS) await sync.putDoc(kind, 'entry', { kind }, 1e6);
  await sync.saveAsset('image.webp', 'data:image/webp;base64,AAAA', {}, 1e6);
  await sync.flushQueue();
  expect(sync.hasPendingCloudWrites()).toBe(false);
};
const expectAllReadable = async () => {
  for (const id of ['old-0', 'old-150', 'old-299']) {
    expect((await sync.getNote(id))?.contentHtml).toBe(`text ${id.slice(4)}`);
  }
  expect((await sync.getNote('recent'))?.contentHtml).toBe('recent text');
  expect(sync.getManifest()).toHaveLength(301);
  for (const kind of KINDS) expect(await sync.getDoc(kind, 'entry')).toEqual({ kind });
  expect(await sync.getAsset('image.webp')).toBe('data:image/webp;base64,AAAA');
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
  document.body.innerHTML = `<input id="sync-unlock-passphrase"><div id="sync-unlock-error"></div>
    <input id="sync-rotate-current-pass"><input id="sync-rotate-new-pass"><input id="sync-rotate-confirm-pass">
    <div id="sync-rotate-error"></div>`;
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

describe('Changing the passphrase', () => {
  it('keeps everything in the cloud readable, also old notes and every kind of document', async () => {
    await fillVault();
    await sync.rotatePassphrase(OLD, NEW);
    await expectAllReadable();
    useNewDevice();
    expect(await sync.unlockVault(OLD)).toBe(false);
    expect(await sync.unlockVault(NEW)).toBe(true);
    await expectAllReadable();
  }, 30000);

  it('works again and again, and the key data contains no key or passphrase in clear', async () => {
    await sync.queueSyncNote({ id: 'a', title: 'A', contentHtml: 'text' }, 0);
    await sync.rotatePassphrase(OLD, NEW);
    await sync.rotatePassphrase(NEW, 'a-third-passphrase');
    expect(Object.keys(vault.meta.wrappedKey).sort()).toEqual(['ciphertext', 'iv']);
    expect(JSON.stringify(vault.meta)).not.toContain('passphrase');
    useNewDevice();
    expect(await sync.unlockVault(NEW)).toBe(false);
    expect(await sync.unlockVault('a-third-passphrase')).toBe(true);
    expect((await sync.getNote('a')).contentHtml).toBe('text');
  });

  describe('changes nothing', () => {
    const expectRefusal = async (code, oldPass = OLD) => {
      const before = JSON.stringify(vault);
      await expect(sync.rotatePassphrase(oldPass, NEW)).rejects.toMatchObject({ code });
      expect(JSON.stringify(vault)).toBe(before);
      expect(sync.state.isUnlocked).toBe(true);
      cloud.failing.clear();
      vi.restoreAllMocks();
      expect(await sync.unlockVault(OLD)).toBe(true);
    };

    it('with a wrong old passphrase', () => expectRefusal('wrong-passphrase', 'a-wrong-passphrase'));

    it('when offline', async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      await expectRefusal('vault-unreadable');
    });

    it.each([
      ['the cloud cannot be read', 'getVaultMeta', 'vault-unreadable'],
      ['the cloud refuses the change', 'saveVaultMeta', 'vault-not-saved'],
    ])('when %s', async (_case, action, code) => {
      cloud.failing.add(action);
      await expectRefusal(code);
    });

    it('while edits cannot be sent', async () => {
      cloud.failing.add('saveNoteMeta');
      await sync.queueSyncNote({ id: 'unsent', title: 'U', contentHtml: 'text' }, 1e6);
      await expectRefusal('vault-unsent');
      await sync.flushQueue();
      expect(vault.notes.unsent).toBeTruthy();
    });
  });

  describe('when the answer of the cloud is lost', () => {
    const loseAnswer = (isApplied) => {
      sync.KEY_DATA_TIMEOUT_MS = 20;
      const save = cloud.bridge.saveVaultMeta;
      vi.spyOn(cloud.bridge, 'saveVaultMeta').mockImplementation((uid, meta) => {
        if (isApplied) save(uid, meta);
        loseAnswer.applyLater = () => save(uid, meta);
        return new Promise(() => {});
      });
    };
    afterEach(() => { sync.KEY_DATA_TIMEOUT_MS = 15000; });

    it('succeeds if the change has arrived', async () => {
      loseAnswer(true);
      await sync.rotatePassphrase(OLD, NEW);
      expect(sync.state.vaultMeta.salt).toBe(vault.meta.salt);
    });

    it('says that either passphrase can apply, and follows a change that arrives later', async () => {
      loseAnswer(false);
      await expect(sync.rotatePassphrase(OLD, NEW)).rejects.toMatchObject({ code: 'passphrase-unconfirmed' });
      expect(await sync.unlockVault(OLD)).toBe(true);
      await loseAnswer.applyLater();
      await sync.queueSyncNote({ id: 'later', title: 'Later', contentHtml: 'text' }, 0);
      expect(sync.state.isUnlocked).toBe(false);
      expect(await sync.unlockVault(NEW)).toBe(true);
      await sync.flushQueue();
      expect((await sync.getNote('later')).contentHtml).toBe('text');
      expect(vault.notes.later).toBeTruthy();
    });

    it('opens with the new passphrase if the app was closed before this device stored the change', async () => {
      const restore = saveDevice();
      await sync.rotatePassphrase(OLD, NEW);
      sync.lockVault();
      restore();
      sync.lockVault();
      sync.state.vaultMeta = null;
      expect(await sync.unlockVault(NEW)).toBe(true);
      expect((await VaultIDBStorage.getMeta('vault_meta')).salt).toBe(vault.meta.salt);
    });
  });
});

describe('Another device, unlocked with the old passphrase', () => {
  const changeElsewhere = async () => {
    const restore = saveDevice();
    useNewDevice();
    await sync.unlockVault(OLD);
    await sync.rotatePassphrase(OLD, NEW);
    await sync.queueSyncNote({ id: 'elsewhere', title: 'E', contentHtml: 'from the other device' }, 0);
    sync.lockVault();
    restore();
  };

  it('is locked before it writes, asks for the new passphrase and then sends its edit', async () => {
    await changeElsewhere();
    await sync.queueSyncNote({ id: 'mine', title: 'M', contentHtml: 'mine' }, 0);
    expect(vault.notes.mine).toBeUndefined();
    expect(sync.state.isUnlocked).toBe(false);
    expect(openModal).toHaveBeenCalledWith('modal-cloud-sync-unlock');
    const error = document.getElementById('sync-unlock-error');
    expect(error.textContent).toBe(t('sync.passphraseChangedElsewhere'));

    document.getElementById('sync-unlock-passphrase').value = OLD;
    await submitCloudSyncUnlock();
    expect(sync.state.isUnlocked).toBe(false);
    expect(error.textContent).toBe(t('sync.passphraseChangedElsewhere'));

    document.getElementById('sync-unlock-passphrase').value = NEW;
    await submitCloudSyncUnlock();
    expect(sync.state.isUnlocked).toBe(true);
    await sync.flushQueue();
    expect(vault.notes.mine).toBeTruthy();
    expect((await sync.getNote('elsewhere')).contentHtml).toBe('from the other device');
  });

  it('is also locked when the user only comes back to it', async () => {
    await changeElsewhere();
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(sync.state.isUnlocked).toBe(false));
  });

  it('still opens offline with the old passphrase, and is asked once it is online', async () => {
    await changeElsewhere();
    sync.lockVault();
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await sync.unlockVault(OLD)).toBe(true);
    await sync.queueSyncNote({ id: 'offline', title: 'O', contentHtml: 'offline' }, 0);
    onLine.mockReturnValue(true);
    await sync.flushQueue();
    expect(sync.state.isUnlocked).toBe(false);
    expect(sync.state.pendingQueue.has('offline')).toBe(true);
  });

  it.each([true, false])('closes the dialog for changing the passphrase only if it is open (%s)', async (isOpen) => {
    document.body.insertAdjacentHTML('beforeend', `<div id="modal-cloud-sync-password-rotate" class="${isOpen ? 'active' : ''}"></div>`);
    await changeElsewhere();
    await sync._checkForChangedPassphrase();
    expect(closeModal).toHaveBeenCalledTimes(isOpen ? 1 : 0);
  });

  it('cannot change the passphrase from the outdated one', async () => {
    await changeElsewhere();
    const { meta } = vault;
    await expect(sync.rotatePassphrase(OLD, 'yet-another-passphrase')).rejects.toMatchObject({ code: 'passphrase-changed' });
    expect(vault.meta).toBe(meta);
  });

  it('with an older app version, writes data that stays readable, and rejects the new key data', async () => {
    const oldKey = sync.state.masterKey;
    await sync.rotatePassphrase(OLD, NEW);
    const written = await CryptoEngine.encryptData(oldKey, { text: 'from an old version' });
    expect(await CryptoEngine.decryptData(sync.state.masterKey, written)).toEqual({ text: 'from an old version' });
    // Older versions derive the key from the passphrase and check it with the canary
    const derived = await CryptoEngine.deriveKey(NEW, vault.meta.salt, vault.meta.kdfIterations);
    await expect(CryptoEngine.decryptData(derived, { iv: vault.meta.canaryIv, ciphertext: vault.meta.canaryCiphertext })).rejects.toThrow();
  });
});

describe('A record that cannot be decrypted', () => {
  let foreign;
  beforeEach(async () => {
    const { key } = await CryptoEngine.setupVault('some-other-passphrase', 1000);
    foreign = { ...await CryptoEngine.encryptData(key, { data: 'secret' }), updatedAt: Date.now() + 1000 };
  });

  it('stays in the cloud when a document or note with its id is saved', async () => {
    vault.docs.planner__events = { id: 'planner__events', kind: 'planner', docId: 'events', ...foreign };
    vault.notes.daily = { meta: { id: 'daily', ...foreign }, body: { id: 'daily', ...foreign } };
    sync.lockVault();
    await sync.unlockVault(OLD);
    await sync.putDoc('planner', 'events', { events: [] }, 0);
    await sync.queueSyncNote({ id: 'daily', title: 'Daily', contentHtml: 'new' }, 0);
    const kept = [vault.docs[`planner__events-unreadable-${foreign.updatedAt}`], vault.notes[`daily-unreadable-${foreign.updatedAt}`].body];
    expect(kept.map((record) => record.ciphertext)).toEqual([foreign.ciphertext, foreign.ciphertext]);
    expect(sync.hasPendingCloudWrites()).toBe(false);
  });

  it.each([
    ['is damaged', () => { vault.notes.note.body = { id: 'note', ...foreign }; }],
    ['cannot be downloaded', () => { cloud.failing.add('getNoteBody'); cloud.failing.add('getNote'); }],
  ])('is not shown as an empty note if its text %s', async (_case, breakText) => {
    await sync.queueSyncNote({ id: 'note', title: 'Note', contentHtml: 'text' }, 0);
    useNewDevice();
    breakText();
    await sync.unlockVault(OLD);
    expect(sync.getManifest().map((entry) => entry.title)).toEqual(['Note']);
    await expect(StorageAPI.readNoteContent('notes/note.html')).rejects.toThrow('cannot be decrypted');
    expect(await VaultIDBStorage.getNote('note')).toBeNull();
  });
});

describe('The dialog', () => {
  const submit = async (oldPass) => {
    document.getElementById('sync-rotate-current-pass').value = oldPass;
    document.getElementById('sync-rotate-new-pass').value = NEW;
    document.getElementById('sync-rotate-confirm-pass').value = NEW;
    await submitCloudSyncPasswordRotate();
  };

  it('reports success only if the passphrase was changed', async () => {
    const error = document.getElementById('sync-rotate-error');
    cloud.failing.add('saveVaultMeta');
    await submit(OLD);
    expect(error.textContent).toBe(t('sync.vaultCheckFailed'));
    cloud.failing.clear();
    await submit('a-wrong-passphrase');
    expect(error.textContent).toBe(t('sync.incorrectPassphrase'));
    expect(closeModal).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
    await submit(OLD);
    expect(closeModal).toHaveBeenCalledWith('modal-cloud-sync-password-rotate');
    expect(showToast).toHaveBeenCalledWith(t('sync.passwordRotatedToast'));
  });
});
