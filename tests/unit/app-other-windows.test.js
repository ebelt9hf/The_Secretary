import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/** Stands in for Electron's main process and a note window that has unsaved text. */
let folders;
let currentPath;
let noteWindow;
let calls;
let firstOpening;
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => folders.get(currentPath)?.get(path) ?? null,
  readAsset: async () => null,
  writeFile: async (path, content) => {
    if (!currentPath) throw new Error('No workspace directory active');
    folders.get(currentPath).set(path, content);
    return true;
  },
  deleteFile: async () => true,
  fileExists: async (path) => Boolean(folders.get(currentPath)?.has(path)),
  listFiles: async () => [],
  getWorkspacePath: async () => (currentPath ? { path: currentPath, name: currentPath } : null),
  setWorkspacePath: vi.fn(async (path) => { currentPath = path || ''; return { path: currentPath }; }),
};

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-idb.js',
    'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js', 'js/app-planner.js',
    'js/app-todos-board.js', 'js/app-collab.js', 'js/app-init.js',
  ]);
  window.renderInspectorPanel = vi.fn();
});

beforeEach(async () => {
  localStorage.clear();
  window.toast = vi.fn();
  window.showToast = globalThis.showToast = vi.fn();
  window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => { calls.push('question'); return true; });
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true;
  folders = new Map([['/old', new Map()], ['/new', new Map()]]);
  currentPath = '/old';
  calls = [];
  noteWindow = { canSave: true };
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  window.electronAPI = {
    closeOtherWindows: async () => {
      calls.push('close windows');
      if (!noteWindow.canSave) return false;
      folders.get(currentPath)?.set('notes/open.html', 'typed in the note window');
      return true;
    },
  };
  window.FirebaseSyncService = undefined;
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
  currentNote = null;
  rootHandle = null;
  globalThis._hasOpenedWorkspace = false; // as in a window that has just loaded
  await mountFolder({ name: 'old', path: '/old' });
  await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
  firstOpening = nativeFS.setWorkspacePath.mock.calls.at(-1);
  nativeFS.setWorkspacePath.mockClear();
});

afterEach(() => {
  delete window.electronAPI;
  window.FirebaseSyncService = undefined;
  vi.restoreAllMocks();
});

describe('Other windows of the desktop app', () => {
  it('are not closed when this window opens its first workspace, such as after a reload', () => {
    expect(calls).toEqual([]);
  });

  it('save into the old folder before another one opens', async () => {
    await mountFolder({ name: 'new', path: '/new' });
    expect(folders.get('/old').get('notes/open.html')).toBe('typed in the note window');
    expect(folders.get('/new').has('notes/open.html')).toBe(false);
  });

  it.each(['signup', 'guest'])('save and close before the folder moves into a new vault (%s)', async (mode) => {
    const sync = { state: { isUnlocked: true }, signUpWithEmail: async () => {}, signUpWithVaultCode: async () => {}, savePassphraseLocally: async () => { calls.push('remember'); return true; } };
    window.FirebaseSyncService = sync;
    vi.spyOn(StorageAPI, 'migrateToFirebase').mockImplementation(async () => {
      calls.push(`move ${folders.get('/old').get('notes/open.html')}`);
    });
    nativeFS.setWorkspacePath.mockImplementationOnce(async (path) => { calls.push('open'); return { path }; });
    await submitCloudSyncSetup({
      mode, email: 'anna@example.com', accountPassword: 'secret123', passphrase: 'a-long-passphrase', syncCode: 'SEC-TEST', isRemembered: true,
    });
    expect(calls.filter((call) => call !== 'question').slice(0, 3)).toEqual(['close windows', 'move typed in the note window', 'remember']);
    expect(calls.indexOf('open')).toBeGreaterThan(calls.indexOf('remember')); // note windows prepared from then on need it
  });

  it('keep the workspace open if one of them cannot save', async () => {
    noteWindow.canSave = false;
    await expect(mountFolder({ name: 'new', path: '/new' })).rejects.toThrow(t('common.otherWindowNotSaved'));
    expect([currentPath, rootHandle.path]).toEqual(['/old', '/old']);
    await expect(StorageAPI.pauseListSaves()).rejects.toThrow(t('common.otherWindowNotSaved'));
    expect(StorageAPI.isListSaveBlocked('planner')).toBe(false);
  });

  it('stop the sign-out if one of them cannot save', async () => {
    noteWindow.canSave = false;
    window.FirebaseSyncService = { state: { engine: 'firebase' }, signOut: vi.fn() };
    expect(await confirmStandardSignOutUI()).toBe(false);
    expect(await confirmLogOffWithLocalWipeUI()).toBe(false);
    expect(window.FirebaseSyncService.signOut).not.toHaveBeenCalled();
    expect(window.showToast).toHaveBeenCalledWith(t('common.otherWindowNotSaved'), true);
    expect(rootHandle.path).toBe('/old');
  });

  it('save before the app asks about unsent changes, so that the question counts theirs', async () => {
    vi.spyOn(StorageAPI, 'hasUnsentEdits').mockImplementation(async () => calls.includes('close windows'));
    expect(await confirmLosingUnsentChanges()).toBe(true);
    expect(calls).toEqual(['close windows', 'question']);
  });

  it('do not use the previous folder while a workspace without a folder is open', async () => {
    await mountFolder({ name: 'Firebase Cloud Vault' });
    expect(currentPath).toBe('');
    expect(nativeFS.setWorkspacePath).toHaveBeenLastCalledWith(null, { isTemporary: false, isReopened: true });

    await mountFolder(createDemoVirtualDirectoryHandle());
    expect(nativeFS.setWorkspacePath).toHaveBeenLastCalledWith(null, { isTemporary: true, isReopened: true });
  });

  it('lose access only when this window opens a workspace again, which can be in the same folder', async () => {
    expect(firstOpening).toEqual(['/old', { isTemporary: false, isReopened: false }]);
    await mountFolder({ name: 'old', path: '/old' });
    expect(nativeFS.setWorkspacePath).toHaveBeenLastCalledWith('/old', { isTemporary: false, isReopened: true });
  });

  it('do not make a folder that could not be opened the last folder', async () => {
    vi.spyOn(globalThis, 'showSecretaryFolderPicker').mockResolvedValue({ name: 'new', path: '/new' });
    const remember = vi.spyOn(globalThis, 'saveHandleIDB').mockResolvedValue();
    nativeFS.setWorkspacePath.mockResolvedValueOnce(null);
    await changeFolderFromPrefs();
    expect(window.toast).toHaveBeenCalledWith(t('common.couldNotOpenFolder', { message: '/new' }), true);
    expect(remember).not.toHaveBeenCalled();
    expect([settings.folder.last, settings.folder.path, rememberedFolderHandle.path]).toEqual(['old', '/old', '/old']);
  });
});

describe('A window that is asked to save', () => {
  it('reports whether its text is saved', async () => {
    vi.spyOn(globalThis, 'hasUnsavedNoteOverlayChanges').mockReturnValue(true);
    const save = vi.spyOn(globalThis, 'autoSaveNote').mockResolvedValue(true);
    expect(await saveBeforeWindowCloses()).toBe(true);
    save.mockResolvedValue(false);
    expect(await saveBeforeWindowCloses()).toBe(false);
  });
});

describe('A note window that the user closes', () => {
  let answers;
  let isSaved;
  let isLossAccepted;
  let onRequestSave;

  beforeEach(async () => {
    answers = [];
    isLossAccepted = false;
    window.electronAPI = {
      onRequestSave: (callback) => { onRequestSave = callback; },
      notifySaveComplete: (answer) => answers.push(answer),
      closeWindow: vi.fn(),
    };
    vi.resetModules();
    await import('../../src/modules/appExit'); // it registers itself when it loads
    vi.spyOn(globalThis, 'hasUnsavedNoteOverlayChanges').mockReturnValue(true);
    vi.spyOn(globalThis, 'autoSaveNote').mockImplementation(async () => isSaved);
    window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => isLossAccepted);
  });

  it('closes without a question once the text is saved', async () => {
    isSaved = true;
    await onRequestSave({ isClosedByUser: true });
    expect(answers).toEqual([true]);
    expect(globalThis.showConfirmDialog).not.toHaveBeenCalled();
  });

  it('asks when the text cannot be saved, and closes only if the user accepts the loss', async () => {
    isSaved = false;
    await onRequestSave({ isClosedByUser: true });
    expect(answers).toEqual([false]);
    expect(window.electronAPI.closeWindow).not.toHaveBeenCalled();

    isLossAccepted = true;
    await onRequestSave({ isClosedByUser: true });
    expect(window.electronAPI.closeWindow).toHaveBeenCalledTimes(1);
    await onRequestSave({ isClosedByUser: true }); // the main process asks again
    expect(answers).toEqual([false, false, true]);
  });

  it('does not ask when another window closes it', async () => {
    isSaved = false;
    await onRequestSave({ sendToCloud: true });
    expect(answers).toEqual([false]);
    expect(globalThis.showConfirmDialog).not.toHaveBeenCalled();
  });
});

describe('Messages between windows and tabs', () => {
  it('are ignored if they come from another workspace', async () => {
    settings.username = 'Me';
    const message = { type: 'SETTINGS_UPDATED', senderId: 'other', settings: { username: 'Someone', storageEngine: 'firebase' } };
    await handleSyncMessage({ data: { ...message, workspace: 'folder:/elsewhere' } });
    expect([settings.username, settings.storageEngine]).toEqual(['Me', 'filesystem']);
    await handleSyncMessage({ data: { ...message, settings: { username: 'New name' }, workspace: 'folder:/old' } });
    expect(settings.username).toBe('New name');
  });
});
