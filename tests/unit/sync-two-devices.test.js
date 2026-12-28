import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../../src/store/cloudSyncDialogsStore.ts';
import { resetModalStore } from '../../src/store/modalStore.ts';
import { eventBus } from '../../src/services/eventBus.ts';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const LATER = 1e6;
let sync;
let cloud;
let vault; // what the cloud stores for the account
let listeners;
let events;

const settle = () => new Promise((resolve) => { setTimeout(resolve, 30); });

/** Like Firebase, tells the listeners about every write, also about this device's own. */
const makeCloudLive = () => {
  const { bridge } = cloud;
  const indexOf = () => Object.fromEntries(Object.entries(vault.notes).filter(([, note]) => note.meta)
    .map(([id, { meta }]) => [id, { id, meta: { ...meta }, updatedAt: meta.updatedAt, deleted: !!meta.deleted }]));
  bridge.listenVaultIndex = (_uid, onData) => {
    const listener = () => onData(indexOf());
    listeners.add(listener);
    listener();
    return () => listeners.delete(listener);
  };
  bridge.listenDocs = (_uid, onData) => {
    const listener = () => onData(JSON.parse(JSON.stringify(vault.docs)));
    listeners.add(listener);
    listener();
    return () => listeners.delete(listener);
  };
  for (const name of ['saveNoteMeta', 'deleteNote', 'saveDoc', 'saveDocIfKnown']) {
    const write = bridge[name];
    bridge[name] = async (...args) => {
      const result = await write(...args);
      listeners.forEach((listener) => listener());
      await settle(); // the network is slower than the listener
      return result;
    };
  }
};

/** Another device of the same account has saved the note. */
const saveElsewhere = async (id, contentHtml, { updatedAt = Date.now(), ...details } = {}) => {
  const encrypt = async (kind, data) => ({ id, updatedAt, ...await sync._seal(kind, id, data, updatedAt) });
  vault.notes[id] = {
    meta: { ...await encrypt('note-meta', { id, path: `notes/${id}.html`, title: 'Note', tags: [], updatedAt, ...details }), deleted: false },
    body: await encrypt('note-body', { id, contentHtml }),
  };
};
const saveListElsewhere = async (kind, id, data, updatedAt = Date.now()) => {
  const key = `${kind}__${id}`;
  vault.docs[key] = { id: key, kind, docId: id, updatedAt, deleted: false, ...await sync._seal('doc', key, { data }, updatedAt) };
};
const decrypt = (kind, id, record) => CryptoEngine.decryptData(sync.state.masterKey, record, sync._contextOf(kind, id, record.updatedAt));
const readCloudList = async (key) => (await decrypt('doc', key, vault.docs[key])).data;
const idsOf = (list) => list.map(({ id }) => id).sort();
const tellListeners = async () => { listeners.forEach((listener) => listener()); await settle(); };
const readCloudText = async (id) => (await decrypt('note-body', id, vault.notes[id].body)).contentHtml;
const readCloudDetails = async (id) => decrypt('note-meta', id, vault.notes[id].meta);
const edit = (id, contentHtml, delay = LATER) => sync.queueSyncNote({ id, title: 'Note', contentHtml }, delay);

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
  sync.lockVault();
  for (const value of Object.values(sync.state)) if (value instanceof Map) value.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  localStorage.clear();
  sync.state.vaultMeta = null;
  delete settings.vaultMeta;
  delete settings.vaultId;
  StorageAPI.clearNoteCache();
  listeners = new Set();
  events = [];
  window.__secretaryEventBus = globalThis.__secretaryEventBus = eventBus;
  vi.spyOn(eventBus, 'emit').mockImplementation((name, payload) => { events.push([name, payload]); });
  cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  await cloud.bridge.signInWithEmail('anna@example.com');
  vault = cloud.vault('anna');
  makeCloudLive();
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
  await sync.setupVault('a-long-passphrase');
  sync.listenRemoteVault();
  await settle();
});

afterEach(() => {
  resetModalStore();
  vi.restoreAllMocks();
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  clearTimeout(sync.state.cloudRetryTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

describe('Sending a note', () => {
  it('does not take the old text back while the new one is being sent', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'second', 0);
    await settle();
    expect(await readCloudText('a')).toBe('second');
    expect((await sync.getNote('a')).contentHtml).toBe('second');
    expect((await VaultIDBStorage.getNote('a')).contentHtml).toBe('second');
  });

  it('does not send it again after a restart because another entry could not be sent', async () => {
    cloud.failing.add('saveAsset');
    await sync.saveAsset('image.webp', 'data:image/webp;base64,AAAA', {}, LATER);
    await edit('a', 'mine', 0);
    clearTimeout(sync.state.cloudRetryTimer);
    expect(await readCloudText('a')).toBe('mine');
    expect((await VaultIDBStorage.getPendingWAL()).map(({ type }) => type)).toEqual(['asset']);
  });

  it('sends the text before the details that tell other devices to load it', async () => {
    const textsWhenTold = [];
    await edit('a', 'first', 0);
    listeners.add(async () => { textsWhenTold.push(await readCloudText('a')); });
    await edit('a', 'second', 0);
    expect(textsWhenTold).toEqual(['second']);
  });

  it('sends a changed text also if the note is pinned before it was sent', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'second');
    await sync.updateNoteMetadata('a', { pinned: true }, LATER);
    await sync.flushQueue();
    expect(await readCloudText('a')).toBe('second');
    expect((await readCloudDetails('a')).pinned).toBe(true);
  });

  it('sends a changed text also if the note is saved again unchanged before it was sent', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'second');
    await edit('a', 'second');
    await sync.flushQueue();
    expect(await readCloudText('a')).toBe('second');
  });
});

describe('A note changed on another device', () => {
  it('is shown with its new text, and the board is told', async () => {
    await edit('a', 'first', 0);
    StorageAPI._setNoteCache('notes/a.html', 'first'); // it was open before
    events.length = 0;
    await saveElsewhere('a', 'from elsewhere', { updatedAt: Date.now() + 10 });
    await tellListeners();
    expect(await StorageAPI.readNoteContent('notes/a.html')).toBe('from elsewhere');
    expect(events.map(([name]) => name)).toContain('notes:changed');
  });

  it('is a conflict if this device has an unsent edit, and neither text is lost', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    expect((await sync.getNote('a')).contentHtml).toBe('mine');
    expect(sync.getConflict('a')?.remoteNote.contentHtml).toBe('theirs');
    expect(events.map(([name]) => name)).toContain('sync:conflict');
    await sync.flushQueue();
    expect(await readCloudText('a')).toBe('theirs'); // until the user has chosen
    expect(sync.hasPendingCloudWrites()).toBe(true);
    await sync.resolveConflict('a', 'keep_local');
    expect(await readCloudText('a')).toBe('mine');
    expect(sync.hasPendingCloudWrites()).toBe(false);
  });

  it('is noticed when sending, also if the listener has not told it yet', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await sync.flushQueue();
    expect(await readCloudText('a')).toBe('theirs');
    expect(sync.getConflict('a')?.remoteNote.contentHtml).toBe('theirs');
  });

  it('is still a conflict after a restart', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    sync.lockVault();
    for (const name of ['pendingQueue', 'conflicts', 'localCache', 'manifestCache']) sync.state[name].clear();
    sync._cloudVersions.clear();
    expect(await sync.unlockVault('a-long-passphrase')).toBe(true);
    await settle();
    await sync.flushQueue();
    expect(await readCloudText('a')).toBe('theirs');
    expect(sync.getConflict('a')).toMatchObject({ localNote: { contentHtml: 'mine' }, remoteNote: { contentHtml: 'theirs' } });
  });

  it('sends what was typed after the conflict was found, if the user keeps this text', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 5000 }); // its clock is fast
    const { updatedAt } = vault.notes.a.meta;
    await tellListeners();
    await edit('a', 'mine and more');
    await sync.resolveConflict('a', 'keep_local');
    expect(await readCloudText('a')).toBe('mine and more');
    expect(vault.notes.a.meta.updatedAt).toBeGreaterThan(updatedAt); // or the other device would ignore it
  });

  it.each(['keep_remote', 'keep_both'])('can be resolved with %s', async (choice) => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    const { copyNote } = await sync.resolveConflict('a', choice);
    await StorageAPI.flushPendingSaves();
    await sync.flushQueue();
    expect(sync.hasConflict('a')).toBe(false);
    expect(sync.hasPendingCloudWrites()).toBe(false);
    expect(await readCloudText('a')).toBe(choice === 'keep_both' ? 'mine' : 'theirs');
    if (copyNote) expect(await readCloudText(copyNote.id)).toBe('theirs');
  });

  it.each(['keep_remote', 'keep_local'])('is not asked about again when an own save arrives late (%s)', async (choice) => {
    await edit('a', 'first', 0);
    await settle();
    const ownSave = vault.notes.a;
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    await vi.waitFor(() => expect(sync.hasConflict('a')).toBe(true));
    vault.notes.a = ownSave; // it was on its way while the other device saved
    await sync.resolveConflict('a', choice);
    await StorageAPI.flushPendingSaves();
    await sync.flushQueue();
    expect(sync.hasConflict('a')).toBe(false);
    expect(await readCloudText('a')).toBe(choice === 'keep_remote' ? 'theirs' : 'mine');
  });

  it('is handed to the open editor, and its text stays in the history', async () => {
    await edit('a', 'first', 0);
    currentNote = { id: 'a', path: 'notes/a.html', originalHTML: 'first' };
    const handle = vi.spyOn(window, 'handleSyncMessage').mockResolvedValue();
    const saveSnapshot = vi.spyOn(StorageAPI, 'saveSnapshot').mockResolvedValue(null);
    await saveElsewhere('a', 'from elsewhere', { updatedAt: Date.now() + 10 });
    await tellListeners();
    currentNote = null;
    expect(handle).toHaveBeenCalledWith({ data: { type: 'NOTE_SAVED', noteId: 'a', path: 'notes/a.html' } });
    expect(saveSnapshot).toHaveBeenCalledWith('notes/a.html', 'from elsewhere', 'conflict-declined-remote');
  });

  it('is not a conflict if both have the same text', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'same');
    await saveElsewhere('a', 'same', { updatedAt: Date.now() + 10, tags: ['theirs'] });
    await tellListeners();
    await sync.flushQueue();
    expect(sync.hasConflict('a')).toBe(false);
    expect(sync.hasPendingCloudWrites()).toBe(false);
    expect((await readCloudDetails('a')).tags).toEqual(['theirs']);
  });

  it('keeps the other text if only its details were changed here', async () => {
    await edit('a', 'first', 0);
    await sync.updateNoteMetadata('a', { tags: ['mine'] }, LATER);
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10, tags: ['theirs'] });
    await tellListeners();
    await sync.flushQueue();
    expect(sync.hasConflict('a')).toBe(false);
    expect((await sync.getNote('a')).contentHtml).toBe('theirs');
    expect(await readCloudText('a')).toBe('theirs');
    expect((await readCloudDetails('a')).tags.sort()).toEqual(['mine', 'theirs']);
  });
});

describe('A note that was not opened for long', () => {
  it('is not shown with the older text this device still has', async () => {
    const old = Date.now() - 50 * 24 * 60 * 60 * 1000;
    await sync.queueSyncNote({ id: 'a', title: 'Note', contentHtml: 'first', updatedAt: old }, 0);
    sync.state.localCache.clear();
    StorageAPI.clearNoteCache();
    await saveElsewhere('a', 'from elsewhere', { updatedAt: old + 1000 });
    await tellListeners();
    expect(await StorageAPI.readNoteContent('notes/a.html')).toBe('from elsewhere');
  });
});

describe('A deleted note', () => {
  it('stays if another device edited it after the deletion', async () => {
    await edit('a', 'first', 0);
    await sync.deleteNote('a', LATER);
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    await sync.flushQueue();
    expect(vault.notes.a.meta.deleted).toBe(false);
    expect((await sync.getNote('a')).contentHtml).toBe('theirs');
  });

  it('is sent as newer than its deletion if it is restored at once', async () => {
    await edit('a', 'first', 0);
    const deleteNote = cloud.bridge.deleteNote;
    cloud.bridge.deleteNote = async (...args) => {
      await edit('a', 'first'); // restored while the deletion is on its way
      await deleteNote(...args);
      vault.notes.a.meta.updatedAt = Date.now() + 1000; // the deletion gets the time it arrives
      return true;
    };
    await sync.deleteNote('a', 0);
    const deletedAt = vault.notes.a.meta.updatedAt;
    await sync.flushQueue();
    expect(vault.notes.a.meta).toMatchObject({ deleted: false });
    expect(vault.notes.a.meta.updatedAt).toBeGreaterThan(deletedAt); // or other devices ignore it
    expect(await readCloudText('a')).toBe('first');
  });
});

describe('Edits of a note window that closes before they are sent', () => {
  /** The note window is gone with its memory. The main window has only what it got before. */
  const closeNoteWindow = async (versionsOfMainWindow) => {
    const broadcast = vi.spyOn(SyncBroadcastBus, 'broadcast');
    expect(await saveBeforeWindowCloses()).toBe(true);
    clearTimeout(sync.state.syncTimer);
    for (const queue of ['pendingQueue', 'pendingDocsQueue']) sync.state[queue].clear();
    if (versionsOfMainWindow) sync._cloudVersions = versionsOfMainWindow;
    for (const [type, payload] of broadcast.mock.calls.filter(([name]) => name === 'EDITS_LEFT')) {
      SyncBroadcastBus.handleMessage({ type, ...payload }, sync);
    }
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  };

  it('are sent by the main window', async () => {
    await edit('a', 'first', 0);
    await edit('b', 'gone soon', 0);
    await edit('a', 'typed last');
    await sync.deleteNote('b', LATER);
    await closeNoteWindow();
    expect(await readCloudText('a')).toBe('typed last');
    expect(vault.notes.b.meta.deleted).toBe(true);
    expect(await VaultIDBStorage.getPendingWAL()).toEqual([]);
  });

  it('do not replace a text of another device that only the main window knows', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await closeNoteWindow(new Map([['a', [vault.notes.a.meta.updatedAt]]]));
    expect(await readCloudText('a')).toBe('theirs');
    expect(sync.getConflict('a')?.remoteNote.contentHtml).toBe('theirs');
  });

  it('stay in the journal if the main window is sending an older one', async () => {
    await edit('a', 'first');
    const entry = { id: 'wal_note_a_later', type: 'note', targetId: 'a', payload: {}, timestamp: Date.now() + 5000 };
    await VaultIDBStorage.appendWAL(entry);
    await sync.flushQueue();
    expect((await VaultIDBStorage.getPendingWAL()).map(({ id }) => id)).toEqual(['wal_note_a_later']);
  });
});

describe('A list that another window stored first', () => {
  const block = (id) => ({ id, title: id });

  it('is taken over, so that the next save here does not delete the new entries', async () => {
    const show = vi.spyOn(window, 'scheduleVaultListsReload').mockImplementation(() => {});
    await sync.putDoc('planner', 'events', { events: [block('one')] }, 0);
    const events = [block('one'), block('theirs')];
    const updatedAt = Date.now() + 10;
    await saveListElsewhere('planner', 'events', { events }, updatedAt);
    // The prepared note window listens to the cloud too
    await VaultIDBStorage.putRecord('docs', { id: 'planner__events', kind: 'planner', docId: 'events', data: { events }, updatedAt, deleted: false });
    show.mockClear();
    await tellListeners();
    expect(idsOf((await sync.getDoc('planner', 'events')).events)).toEqual(['one', 'theirs']);
    expect(show).toHaveBeenCalled();
    show.mockClear();
    await tellListeners();
    expect(show).not.toHaveBeenCalled();
  });

  it('gets a new version when it is merged, as another window can send the same edit', async () => {
    await sync.putDoc('planner', 'events', { events: [block('one')] }, 0);
    await sync.putDoc('planner', 'events', { events: [block('one'), block('mine')] }, LATER);
    const own = sync.state.pendingDocsQueue.get('planner__events').updatedAt;
    await saveListElsewhere('planner', 'events', { events: [block('one'), block('theirs')] }, own - 1);
    await sync.flushQueue();
    expect(idsOf((await readCloudList('planner__events')).events)).toEqual(['mine', 'one', 'theirs']);
    expect(vault.docs.planner__events.updatedAt).toBeGreaterThan(own);
  });

  it('is sent from the journal by the main window only', async () => {
    await edit('a', 'unsent');
    const { vaultMeta } = sync.state;
    const unlockAgain = async (isNoteWindow) => {
      sync.lockVault();
      clearTimeout(sync.state.syncTimer);
      sync.state.pendingQueue.clear();
      globalThis.isFocusedNoteWindow = () => isNoteWindow;
      await sync.unlockVault('a-long-passphrase', vaultMeta);
      return [...sync.state.pendingQueue.keys()];
    };
    expect(await unlockAgain(true)).toEqual([]);
    expect(await unlockAgain(false)).toEqual(['a']);
    delete globalThis.isFocusedNoteWindow;
  });
});

describe('Keeping both texts of a conflict', () => {
  it('puts the copy into the list of this window and of the main window', async () => {
    await edit('a', 'first', 0);
    await edit('a', 'mine');
    await saveElsewhere('a', 'theirs', { updatedAt: Date.now() + 10 });
    await tellListeners();
    const tell = vi.spyOn(globalThis, 'broadcastSync').mockImplementation(() => {});
    ConflictResolverController.activeConflict = sync.getConflict('a');
    await ConflictResolverController.resolve('keep_both');
    const copy = sync.getManifest().find(({ id }) => id.startsWith('a-conflict-'));
    expect(tell).toHaveBeenCalledWith({ type: 'NOTE_SAVED', noteId: copy.id, path: copy.path });
    await vi.waitFor(() => expect(manifest.map(({ id }) => id)).toContain(copy.id));
  });
});

describe('A list changed on several devices', () => {
  const task = (id, title = id) => ({ id, title });
  const start = async () => {
    await StorageAPI.writeTodosManifest([task('a'), task('b')]);
    await StorageAPI.flushPendingSaves();
    await sync.flushQueue();
    await settle();
    expect(idsOf(await readCloudList('todos__manifest'))).toEqual(['a', 'b']);
  };

  it.each([['before', -5], ['after', 1000]])('keeps the entries of both if the other one saved %s this one', async (_when, offset) => {
    await start();
    await sync.putDoc('todos', 'manifest', [task('a', 'mine'), task('c')], LATER); // deletes b
    await saveListElsewhere('todos', 'manifest', [task('a'), task('b'), task('d')], Date.now() + offset);
    await tellListeners();
    await sync.flushQueue();
    await settle();
    const result = await readCloudList('todos__manifest');
    expect(idsOf(result)).toEqual(['a', 'c', 'd']);
    expect(result.find(({ id }) => id === 'a').title).toBe('mine');
    expect(await sync.getDoc('todos', 'manifest')).toEqual(result);
    expect(sync.hasPendingCloudWrites()).toBe(false);
  });

  it('keeps the entries of both if the listener has not told the change yet', async () => {
    await start();
    await sync.putDoc('todos', 'manifest', [task('a'), task('b'), task('c')], LATER);
    await saveListElsewhere('todos', 'manifest', [task('a'), task('b'), task('d')], Date.now() + 10);
    await sync.flushQueue();
    expect(idsOf(await readCloudList('todos__manifest'))).toEqual(['a', 'b', 'c', 'd']);
    expect(idsOf(await sync.getDoc('todos', 'manifest'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps the other entries if the app saves the list before it has loaded them', async () => {
    await start();
    const shown = JSON.parse(JSON.stringify(await StorageAPI.readTodosManifest()));
    await saveListElsewhere('todos', 'manifest', [task('a'), task('b'), task('d')], Date.now() + 10);
    await tellListeners();
    await StorageAPI.writeTodosManifest([...shown, task('c')]);
    await StorageAPI.flushPendingSaves();
    await sync.flushQueue();
    expect(idsOf(await readCloudList('todos__manifest'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('is sent without the entries of both getting lost after a restart', async () => {
    await start();
    await sync.putDoc('todos', 'manifest', [task('a'), task('c')], LATER);
    sync.lockVault();
    sync.state.pendingDocsQueue.clear();
    await saveListElsewhereLocked();
    expect(await sync.unlockVault('a-long-passphrase')).toBe(true);
    await settle();
    await sync.flushQueue();
    expect(idsOf(await readCloudList('todos__manifest'))).toEqual(['a', 'c', 'd']);
  });

  let saveListElsewhereLocked;
  beforeEach(() => {
    const unlocked = { ...sync, state: { ...sync.state } };
    saveListElsewhereLocked = async () => {
      const data = [task('a'), task('b'), task('d')];
      const updatedAt = Date.now() + 10;
      vault.docs.todos__manifest = {
        id: 'todos__manifest', kind: 'todos', docId: 'manifest', updatedAt, deleted: false,
        ...await unlocked._seal('doc', 'todos__manifest', { data }, updatedAt),
      };
    };
  });
});
