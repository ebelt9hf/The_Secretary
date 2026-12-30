// Opens the large test workspace in the page. Only the test app loads this script.
//   app.html           a folder that is kept in memory: a reload starts again with a fresh one
//   app.html?cloud     a cloud vault, as phones use it. The cloud is a stand-in inside the page. The
//                      first visit fills it, then the page opens it like a new device; the visits
//                      after that find the notes on the device. Needs localhost or https to encrypt.
// `years` and `meetings` (per day) change the size, for example app.html?years=1&meetings=5
import { createFakeCloud } from '../../tests/helpers/fake-cloud.js';
import { generateLargeWorkspace } from './generate.js';

const options = new URLSearchParams(location.search);
const number = (name, fallback) => Number(options.get(name)) || fallback;
const generate = () => generateLargeWorkspace({ years: number('years', 3), meetingsPerDay: number('meetings', 10) });
const PASSPHRASE = 'large-test-workspace';
const CLOUD_KEY = `${number('years', 3)}-${number('meetings', 10)}`;

const isReady = () => ['mountFolder', 'createVirtualDirectoryHandle', 'FirebaseSyncService'].every((name) => window[name]);

/** Keeps what the stand-in for the cloud stores, apart from the data of the app. */
async function cloudStore(mode, action) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('large-test-cloud', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('vaults');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('vaults', mode);
      const request = action(transaction.objectStore('vaults'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

async function fillCloud(sync, cloud, uid) {
  const { files, counts } = generate();
  await sync.setupVault(PASSPHRASE);
  const vault = cloud.vault(uid);
  const seal = async (kind, id, data, updatedAt) => ({ id, updatedAt, ...await sync._seal(kind, id, data, updatedAt) });
  const notes = JSON.parse(files['notes/manifest.json']);
  for (let i = 0; i < notes.length; i += 200) {
    await Promise.all(notes.slice(i, i + 200).map(async ({ id, path, title, date, workstream, modified, group_tags, major_topic_tags, topic_tags }) => {
      const updatedAt = Date.parse(modified);
      const tags = [...new Set([...group_tags, ...major_topic_tags, ...topic_tags])];
      vault.notes[id] = {
        meta: { ...await seal('note-meta', id, { id, path, title, date, tags, workstream, updatedAt }, updatedAt), deleted: false },
        body: await seal('note-body', id, { id, contentHtml: files[path] }, updatedAt),
      };
    }));
  }
  const lists = { todos__manifest: 'todos/manifest.json', planner__events: 'planner.json', colleagues__database: 'colleagues.json' };
  for (const [key, path] of Object.entries(lists)) {
    const [kind, docId] = key.split('__');
    const updatedAt = Date.now();
    vault.docs[key] = { kind, docId, deleted: false, ...await seal('doc', key, { data: JSON.parse(files[path]) }, updatedAt) };
  }
  sync.lockVault();
  await cloudStore('readwrite', (store) => store.put({ vault, counts }, CLOUD_KEY));
}

async function openCloud() {
  // Otherwise the app sees the vault in the settings below and opens it a second time
  await window.checkSavedFolderPromise;
  const sync = window.FirebaseSyncService;
  const cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  const { uid } = await cloud.bridge.signInWithEmail('test@example.com');
  let stored = await cloudStore('readonly', (store) => store.get(CLOUD_KEY));
  if (!stored) {
    await fillCloud(sync, cloud, uid);
    await window.VaultIDBStorage.deleteDatabase();
    localStorage.clear();
    location.reload();
    return;
  }
  cloud.vaults.set(uid, stored.vault);
  const { counts } = stored;
  stored = null;
  window.isNewDevice = !localStorage.getItem('large-workspace-opened');
  localStorage.setItem('large-workspace-opened', 'true');
  performance.measure('test-setup', 'test-setup');
  performance.mark('open-workspace');
  Object.assign(window.settings, { storageEngine: 'firebase', firstRunSetupDone: true, folderInitialized: true });
  window.StorageAPI.setStorageEngine('firebase');
  localStorage.setItem('secretary_folder_init_Firebase Cloud Vault', 'true');
  if (!await sync.unlockVault(PASSPHRASE)) throw new Error('The test vault could not be opened');
  performance.measure('unlock', 'open-workspace');
  await window.mountFolder({ name: 'Firebase Cloud Vault' });
  window.largeWorkspace = { counts };
}

async function openFolder() {
  const { files, counts } = generate();
  localStorage.setItem('secretary_folder_init_Large Test Workspace', 'true');
  const handle = window.createVirtualDirectoryHandle('Large Test Workspace', files);
  performance.measure('test-setup', 'test-setup');
  performance.mark('open-workspace');
  await window.mountFolder(handle, { usesFolderStorage: true });
  window.largeWorkspace = { counts };
}

// Data that the test makes or reads here is not part of the start of the app, so it is timed apart
performance.mark('test-setup');
while (!isReady()) await new Promise((resolve) => setTimeout(resolve, 20));
await (options.has('cloud') ? openCloud() : openFolder());
console.info('Large test workspace', window.largeWorkspace?.counts);
