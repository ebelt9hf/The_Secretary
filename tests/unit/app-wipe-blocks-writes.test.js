import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import {
  registerMainEditorElement,
  registerTitleInputElement,
  resetNoteEditorHostStore,
} from '../../src/store/noteEditorHostStore';

const PATHS = ['planner.json', 'notes/manifest.json', 'notes/note-1.html'];
const unhandled = vi.fn();

/** Stands in for Electron's main process, which keeps its folder after a wipe. */
const disk = new Map();
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => disk.get(path) ?? null,
  readAsset: async () => null,
  writeFile: vi.fn(async (path, content) => { disk.set(path, content); return true; }),
  deleteFile: vi.fn(async (path) => disk.delete(path)),
  fileExists: async (path) => disk.has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => ({ path }),
};

/** The saves that timers may still run in a wiped session. */
async function runLateSaves() {
  plannerEvents.push({ id: 'evt-late', title: 'Late', date: '2026-12-01', startTime: '09:00', endTime: '10:00' });
  await savePlanner();
  document.getElementById('edit-textarea').innerHTML += '<p>More</p>';
  expect(await autoSaveNote({ silent: true })).toBe(true);
  await saveManifest({ force: true });
}

describe('Writes after a workspace wipe', () => {
  beforeAll(() => {
    process.on('unhandledRejection', unhandled);
    window.toast = vi.fn();
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
      'js/app-fs.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js',
      'js/app-planner.js', 'js/app-collab.js', 'js/app-init.js',
    ]);
    window.toast = vi.fn();
    window.broadcastSync = vi.fn();
    window.renderInspectorPanel = vi.fn();
    window._isFocusedMode = true; // mountFolder then loads the data without rendering the whole app
  });

  afterAll(() => {
    resetNoteEditorHostStore();
    process.off('unhandledRejection', unhandled);
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    document.body.innerHTML = '<input id="edit-title" value="Note"><div id="edit-textarea"><p>Text</p></div>';
    registerTitleInputElement(document.getElementById('edit-title'));
    registerMainEditorElement(document.getElementById('edit-textarea'));
    disk.clear();
    window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
    StorageAPI.setStorageEngine('filesystem');
    StorageAPI.clearNoteCache();
    rootHandle = { name: 'Workspace', path: '/workspace' };
    plannerEvents = [];
    currentNote = {
      id: 'note-1', path: 'notes/note-1.html', title: 'Note', mainHTML: '<p>Text</p>',
      originalHTML: '<!DOCTYPE html><html><head><title>Note</title></head><body><main><p>Text</p></main></body></html>',
    };
  });

  it('never reach the folder in the desktop app, and fail quietly', async () => {
    await runLateSaves();
    expect([...disk.keys()]).toEqual(expect.arrayContaining(PATHS)); // these saves do write normally

    await StorageAPI.wipeAllLocalData();
    const before = new Map(disk);
    nativeFS.writeFile.mockClear();
    await runLateSaves();
    await StorageAPI.deleteNoteContent('notes/note-1.html');
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(nativeFS.writeFile).not.toHaveBeenCalled();
    expect(nativeFS.deleteFile).not.toHaveBeenCalled();
    expect(disk).toEqual(before);
    expect(StorageAPI.getSyncQueue()).toEqual([]);
    expect(window.toast).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('drops a save that was queued behind a running one when the wipe started', async () => {
    let finishFirst;
    nativeFS.writeFile.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = () => resolve(true); }));
    const first = writeFile('planner.json', 'first');
    const queued = writeFile('planner.json', 'second').catch((e) => e.message);

    await StorageAPI.wipeAllLocalData();
    finishFirst();
    await first;

    expect(await queued).toContain('No root folder handle loaded');
    expect(nativeFS.writeFile).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a folder', { name: 'Workspace', path: '/workspace' }],
    ['the cloud vault', { name: 'Firebase Cloud Vault' }],
  ])('work again after opening %s', async (_name, handle) => {
    await StorageAPI.wipeAllLocalData();
    await mountFolder(handle);
    await writeFile('planner.json', '{"events":[]}');
    expect(disk.get('planner.json')).toBe('{"events":[]}');
  });

  it('stay in memory in the demo, which must not touch the wiped folder', async () => {
    disk.set('planner.json', 'real data');
    await StorageAPI.wipeAllLocalData();
    await mountFolder(createDemoVirtualDirectoryHandle());
    await writeFile('planner.json', 'demo data');

    expect(await readFile('planner.json')).toBe('demo data');
    expect(nativeFS.writeFile).not.toHaveBeenCalled();
    expect(disk.get('planner.json')).toBe('real data');
  });

  it('never reach the folder in the browser, even with cached directory handles', async () => {
    window.AppBridge = undefined;
    const written = vi.fn();
    const fileHandle = { createWritable: async () => ({ write: written, close: async () => {} }) };
    const directory = {
      name: 'Browser folder',
      getDirectoryHandle: async () => directory,
      getFileHandle: async () => fileHandle,
      removeEntry: vi.fn(),
    };
    rootHandle = directory;
    await writeFile('notes/note-1.html', 'cached'); // fills the directory cache
    expect(written).toHaveBeenCalledTimes(1);

    await StorageAPI.wipeAllLocalData();
    written.mockClear();
    await runLateSaves();
    await StorageAPI.deleteNoteContent('notes/note-1.html');

    expect(written).not.toHaveBeenCalled();
    expect(directory.removeEntry).not.toHaveBeenCalled();
    expect(window.toast).not.toHaveBeenCalled();
  });

  it('are not triggered by calendar polling, including its delayed first sync', async () => {
    settings.calendarSync = { enabled: true, feeds: [{ id: 'feed', enabled: true }] };
    const sync = vi.spyOn(CalendarSyncService, 'syncAllFeeds').mockResolvedValue(null);
    vi.useFakeTimers();
    CalendarSyncService.startAutoSync();
    const wipe = StorageAPI.wipeAllLocalData();
    await vi.advanceTimersByTimeAsync(0);
    await wipe;
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    vi.useRealTimers();
    expect(sync).not.toHaveBeenCalled();
  });
});
