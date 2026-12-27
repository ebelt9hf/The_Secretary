import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { resetTodoEditorStore, updateTodoEditorState } from '../../src/store/todosOverlaysStore';

/**
 * 4-Point Audit:
 * 1. Protected Behavior: finishing a repeating task, in any place, adds one open task for the next date.
 * 2. Regression Target: the next task was created as already done, only from the edit dialog, and repeating could not be switched off.
 * 3. Coverage Overlap & Redundancy: the existing tests call the engine with an open task and never save.
 * 4. Production Code Footprint: none; only the file access is replaced.
 */
describe('Repeating tasks', () => {
  let disk;
  const repeating = (extra = {}) => ({
    id: 'r1', title: 'Report', priority: 'High', eisenhowerQuadrant: 'Q1', dueDate: '2099-09-14', created: '2099-09-01',
    recurrence: { enabled: true, freq: 'weekly', interval: 1 }, ...extra
  });
  const open = () => globalThis.todosManifest.filter(todo => todo.priority !== 'Done');
  let undo;

  beforeAll(() => {
    globalThis.t = (key) => key;
    globalThis.broadcastSync = () => {};
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-overlay.js', 'js/app-todos-board.js']);
  });

  beforeEach(() => {
    globalThis.toast = vi.fn();
    globalThis.toastAction = vi.fn((message, label, fn) => { undo = fn; });
    globalThis.refreshTodoViews = () => {};
    globalThis.renderTodosBoard = () => {};
    globalThis.StorageAPI = {
      readTodosManifest: async () => JSON.parse(JSON.stringify(disk)),
      writeTodosManifest: async (todos) => { disk = JSON.parse(JSON.stringify(todos)); }
    };
    disk = [repeating()];
    globalThis.todosManifest = JSON.parse(JSON.stringify(disk));
  });

  it('adds an open task for the next date when the task is finished from the board', async () => {
    await setTodoDoneById('r1');
    expect(open()).toHaveLength(1);
    expect(open()[0]).toMatchObject({ title: 'Report', priority: 'High', dueDate: '2099-09-21' });
    expect(disk.find(todo => todo.id === 'r1').priority).toBe('Done');
    expect(disk).toHaveLength(2);
  });

  it('takes the next task back on undo, and adds only one when finished again', async () => {
    await setTodoDoneById('r1');
    await undo();
    expect(disk.map(todo => [todo.id, todo.priority])).toEqual([['r1', 'High']]);
    await setTodoDoneById('r1');
    await reopenTodoById('r1', 'High');
    await setTodoDoneById('r1');
    expect(open()).toHaveLength(1);
  });

  it('adds an open task when finished in the edit dialog, and stops when repeating is switched off', async () => {
    const save = async (status, isRecurrenceEnabled) => {
      resetTodoEditorStore();
      updateTodoEditorState({ title: 'Report', quadrant: 'Q1', isRecurrenceEnabled, recurrenceFreq: 'weekly' });
      globalThis._todoOverlayFile = 'r1';
      onTodoModalQuadrantChanged('Q1');
      setTodoModalStatus(status);
      onTodoDueDateChanged('2099-09-14');
      await saveTodoFromOverlay();
      await saveTodosManifest();
    };
    await save('pending', false);
    expect(disk[0].recurrence?.enabled).toBeFalsy();
    await save('pending', true);
    await save('done', true);
    expect(open()).toHaveLength(1);
    expect(open()[0]).toMatchObject({ dueDate: '2099-09-21', eisenhowerQuadrant: 'Q1' });
    expect(disk[0].eisenhowerQuadrant).toBe('Q1');
  });

  it('keeps a task of the 31st at the end of a shorter month', () => {
    expect(TodoRecurrenceEngine.calculateNextDueDate('2027-01-31', 'monthly')).toBe('2027-02-28');
  });
});
