import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { collabStoreBridge } from '../../src/store/collabStore';

describe('Changing a task in a workstream is saved', () => {
  let stored;
  let view;

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js',
      'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-todos-board.js', 'js/app-collab.js',
    ]);
    globalThis.broadcastSync = vi.fn();
    globalThis.toast = vi.fn();
    globalThis.toastAction = vi.fn();
  });

  beforeEach(async () => {
    document.body.innerHTML = '<div id="team-panel"></div>';
    stored = [{ id: 'todo-1', title: 'Task', priority: 'High', workstream: 'Alpha', major_topic_tags: ['Alpha', 'Beta'] }];
    vi.spyOn(StorageAPI, 'readTodosManifest').mockImplementation(async () => structuredClone(stored));
    vi.spyOn(StorageAPI, 'writeTodosManifest').mockImplementation(async (todos) => { stored = structuredClone(todos); });
    vi.spyOn(collabStoreBridge, 'syncRegisterView').mockImplementation((state) => { view = state; });
    await loadTodosManifest();
    selectedRegistryProject = 'Alpha';
    view = _buildRegisterViewState(document.getElementById('team-panel'), 0);
  });

  it('when the task is removed from the workstream', async () => {
    view.onDeassociateTask('todo-1');
    await vi.waitFor(() => expect(stored[0].major_topic_tags).toEqual(['Beta']));
    await loadTodosManifest();
    expect(doesItemMatchWorkstream(todosManifest[0], 'Alpha', {})).toBe(false);
  });

  it('when the task is ticked as done, and when it is opened again', async () => {
    view.onToggleTaskCompleted('todo-1', true);
    await vi.waitFor(() => expect(stored[0].priority).toBe('Done'));
    view = _buildRegisterViewState(document.getElementById('team-panel'), 0);
    expect(view.tasks).toMatchObject([{ id: 'todo-1', completed: true }]);

    view.onToggleTaskCompleted('todo-1', false);
    await vi.waitFor(() => expect(stored[0].priority).toBe('High'));
  });
});
