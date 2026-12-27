import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const files = new Map();
const note = (id, title, body) => `<!DOCTYPE html><html><head><title>${title}</title><meta name="note-id" content="${id}">`
  + `<meta name="date" content="2026-05-04"><meta name="topic-tags" content="Budget"></head><body><main>${body}</main></body></html>`;

/** A restored note must be in the list at once, not only after a second confirmation. */
describe('Restoring a note from the trash', () => {
  beforeAll(() => {
    window.AppBridge = { fs: {
      hasNativeFS: () => true,
      readFile: async (path) => {
        if (files.has(path)) return files.get(path);
        throw Object.assign(new Error('File not found'), { name: 'NotFoundError' });
      },
      writeFile: async (path, content) => { files.set(path, String(content)); return true; },
      deleteFile: async (path) => { files.delete(path); return true; },
      fileExists: async (path) => files.has(path),
      listFiles: async () => [],
    } };
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-idb.js',
      'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js',
    ]);
  });

  beforeEach(async () => {
    files.clear();
    StorageAPI.clearNoteCache();
    StorageAPI.setStorageEngine('filesystem');
    rootHandle = { name: 'folder', path: '/folder' };
    globalThis.toast = window.toast = vi.fn();
    globalThis.renderBoard = window.renderBoard = vi.fn();
    globalThis.renderFilterChips = window.renderFilterChips = vi.fn();
    globalThis.broadcastSync = window.broadcastSync = vi.fn();
    vi.spyOn(StorageAPI, 'writeNotesManifest').mockResolvedValue();
    globalThis.rebuildAll = window.rebuildAll = vi.fn();
    manifest = [];
    await StorageAPI.writeNoteContent('notes/note-1.html', note('note-1', 'Trip', '<p>Pack bags</p>'));
    await StorageAPI.moveToTrash('notes/note-1.html', { title: 'Trip' });
  });

  it('puts it into the list with its title, date and tags', async () => {
    await restoreNoteFromTrashUI('note-1.html');
    expect(manifest).toHaveLength(1);
    expect(manifest[0]).toMatchObject({
      id: 'note-1', path: 'notes/note-1.html', title: 'Trip', date: '2026-05-04', topic_tags: ['Budget'], preview: 'Pack bags',
    });
    expect(StorageAPI.writeNotesManifest.mock.calls.at(-1)[0].map((entry) => entry.title)).toEqual(['Trip']);
    expect(rebuildAll).not.toHaveBeenCalled(); // it would ask to confirm every unknown file
  });

  it('leaves it in the trash if its text has not arrived from the other device', async () => {
    const entry = { filename: 'note-1.html', originalPath: 'notes/note-1.html', title: 'Trip' };
    StorageAPI.setStorageEngine('firebase');
    window.FirebaseSyncService = {
      state: { isUnlocked: true }, getDoc: async (_kind, id) => (id === 'manifest' ? [entry] : null), putDoc: vi.fn(), deleteDoc: vi.fn(),
    };
    await restoreNoteFromTrashUI('note-1.html');
    const { putDoc, deleteDoc } = window.FirebaseSyncService;
    window.FirebaseSyncService = undefined;
    expect(toast).toHaveBeenCalledWith(expect.stringContaining(t('common.couldNotReadNote')), true);
    expect([manifest, putDoc.mock.calls, deleteDoc.mock.calls]).toEqual([[], [], []]);
  });

  it('does not replace another note that has its place', async () => {
    await StorageAPI.writeNoteContent('notes/note-1.html', note('note-1', 'Newer', '<p>Other</p>'));
    manifest = [{ id: 'note-1', path: 'notes/note-1.html', title: 'Newer' }];
    await restoreNoteFromTrashUI('note-1.html');
    expect(manifest.map((entry) => entry.title).sort()).toEqual(['Newer', 'Trip']);
    const restored = manifest.find((entry) => entry.title === 'Trip');
    expect(restored.id).not.toBe('note-1');
    expect(parseNoteHTML(files.get(restored.path)).id).toBe(restored.id);
  });
});
