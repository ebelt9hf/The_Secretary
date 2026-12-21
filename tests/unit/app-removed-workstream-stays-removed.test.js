import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

describe('A task taken out of the workstream of its note', () => {
  let stored;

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
    document.body.innerHTML = `
      <div id="todo-edit-overlay"></div><input id="todo-edit-title"><select id="todo-edit-workstream"></select>`;
    manifest = [
      { id: 'n1', path: 'notes/n1.html', title: 'Note', workstream: 'Alpha' },
      { id: 'n2', path: 'notes/n2.html', title: 'Other note', workstream: 'Gamma' },
    ];
    vi.spyOn(globalThis, 'updateTodoLinkedNote').mockResolvedValue();
    vi.spyOn(StorageAPI, 'readTodosManifest').mockImplementation(async () => structuredClone(stored));
    vi.spyOn(StorageAPI, 'writeTodosManifest').mockImplementation(async (todos) => { stored = structuredClone(todos); });
    stored = [{ id: 'todo-1', title: 'Task', priority: 'High', noteId: 'n1' }];
    await loadTodosManifest();
    expect(todosManifest[0]).toMatchObject({ workstream: 'Alpha', major_topic_tags: ['Alpha'] });
  });

  async function expectOutsideAfterReload() {
    await saveTodosManifest();
    await loadTodosManifest();
    expect(todosManifest[0].workstream).toBe('');
    expect(doesItemMatchWorkstream(todosManifest[0], 'Alpha', {})).toBe(false);
  }

  it('stays out when it is removed in the workstream view', async () => {
    await deassociateTaskFromWorkstream('Alpha', 'todo-1');
    await expectOutsideAfterReload();
  });

  it('stays out when the workstream is cleared in the task dialog', async () => {
    await openTodoOverlay('todo-1');
    const select = document.getElementById('todo-edit-workstream');
    expect(select.value).toBe('Alpha');
    select.value = '';
    await saveTodoFromOverlay();
    await expectOutsideAfterReload();
  });

  it('leaves the old workstream when another one is chosen in the task dialog', async () => {
    await openTodoOverlay('todo-1');
    const select = document.getElementById('todo-edit-workstream');
    select.insertAdjacentHTML('beforeend', '<option value="Beta">Beta</option>');
    select.value = 'Beta';
    await saveTodoFromOverlay();
    expect(stored[0]).toMatchObject({ workstream: 'Beta', major_topic_tags: ['Beta'] });
  });

  it('stays out when the workstream label is removed everywhere', async () => {
    await syncLabelRemovalAcrossEntities('major', 'Alpha');
    await expectOutsideAfterReload();
  });

  it('leaves only the removed label when the task is in several workstreams', async () => {
    todosManifest[0].workstream = 'Alpha, Beta';
    todosManifest[0].major_topic_tags = ['Alpha', 'Beta'];
    await syncLabelRemovalAcrossEntities('major', 'alpha');
    expect(todosManifest[0]).toMatchObject({ workstream: 'Beta', major_topic_tags: ['Beta'] });
  });

  it('renames only the chosen label when the task is in several workstreams', async () => {
    todosManifest[0].workstream = 'Alpha, Beta';
    todosManifest[0].major_topic_tags = ['Alpha', 'Beta'];
    await syncLabelRenameAcrossEntities('major', 'Alpha', 'Gamma');
    expect(todosManifest[0]).toMatchObject({ workstream: 'Gamma, Beta' });
    await syncLabelSplitAcrossEntities('major', 'Beta', { one: 'Gamma' });
    expect(todosManifest[0].workstream).toBe('Gamma');
  });

  it('stays out when the workstream label becomes a topic', async () => {
    await syncLabelPromotionAcrossEntities('major', 'Alpha', 'topic', 'Alpha');
    expect(todosManifest[0]).toMatchObject({ major_topic_tags: [], topic_tags: ['Alpha'] });
    await expectOutsideAfterReload();
    expect(todosManifest[0].topic_tags).toEqual(['Alpha']);
  });

  it('still takes the workstream of another note it is linked to later', async () => {
    await deassociateTaskFromWorkstream('Alpha', 'todo-1');
    todosManifest[0].noteId = 'n2';
    await saveTodosManifest();
    expect(stored[0]).toMatchObject({ workstream: 'Gamma', major_topic_tags: ['Gamma'] });
  });
});
