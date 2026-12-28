import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountPlannerDialogsForTest } from '../helpers/mount-planner-dialogs.tsx';
import { plannerDialogsStoreBridge } from '../../src/store/plannerDialogsStore';
import { collabDataRepository } from '../../src/store/domain/collabDataStore';
import { notesRepository } from '../../src/store/domain/notesStore';
import { plannerDataRepository } from '../../src/store/domain/plannerDataStore';
import { todosRepository } from '../../src/store/domain/todosStore';

/**
 * Adding, replacing and removing entries of the shared lists tells the subscribers of
 * the domain repositories, and leaves exactly the expected entries in the expected order.
 */

const DOMAIN_REPOS = {
  notes: notesRepository,
  todos: todosRepository,
  planner: plannerDataRepository,
  collab: collabDataRepository,
};

const unsubscribers = [];

/** Subscribes and returns the list as it was at each notification. */
function recordChanges(section, name) {
  const seen = [];
  const repository = DOMAIN_REPOS[section];
  unsubscribers.push(repository.subscribe(() => seen.push([...repository.get(name)])));
  return seen;
}

const ids = (list) => list.map((entry) => entry.id);

/** The lists with entries added, removed or moved. An entry that is changed itself is announced too. */
const listSteps = (seen, before) =>
  seen.map(ids).filter((list, i, all) => String(list) !== String(i ? all[i - 1] : before));

beforeAll(() => {
  globalThis.escH = (s) => String(s || '');
  globalThis.escA = (s) => String(s || '');
  globalThis.jq = (s) => JSON.stringify(String(s || ''));
  globalThis.toast = vi.fn();
  globalThis.broadcastSync = vi.fn();
  globalThis.rebuildIndexHTML = vi.fn().mockResolvedValue(true);
  globalThis.populateTagEditor = vi.fn();
  globalThis.readTagEditor = vi.fn().mockReturnValue([]);
  loadScriptsIntoGlobal([
    'js/app-state.js',
    'js/app-fs.js',
    'js/app-idb.js',
    'js/app-crypto.js',
    'js/app-storage.js',
    'js/app-utils.js',
    'js/translations.js',
    'js/app-i18n.js',
    'js/app-notes.js',
    'js/app-planner.js',
    'js/app-board.js',
    'js/app-todos-board.js',
    'js/app-overlay.js',
    'js/app-collab.js',
  ]);
});

beforeEach(() => {
  StorageAPI.clearSyncQueue();
  window.manifest = [];
  window.todosManifest = [];
  window.plannerEvents = [];
  window.decisionsList = [];
  window.pendingDecisionsList = [];
  document.body.innerHTML = '';
});

afterEach(() => {
  unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
  vi.restoreAllMocks();
});

describe('planner events', () => {
  let writePlanner;

  beforeEach(() => {
    writePlanner = vi.spyOn(StorageAPI, 'writePlanner').mockResolvedValue();
  });

  const savedIds = () => ids(writePlanner.mock.lastCall[0].events);

  it('appends a duplicated event, and undo restores the list', () => {
    window.plannerEvents = [
      { id: 'a', type: 'work', title: 'A', date: '2026-09-14', startTime: '09:00', endTime: '10:00' },
      { id: 'b', type: 'work', title: 'B', date: '2026-09-14', startTime: '11:00', endTime: '12:00' },
    ];
    const seen = recordChanges('planner', 'plannerEvents');

    duplicatePlannerEventById('a');

    expect(ids(seen[0])).toEqual(['a', 'b', expect.stringMatching(/^evt-/)]);
    expect(plannerEvents).toHaveLength(3);
    expect(plannerEvents[2]).toMatchObject({ title: 'A', startTime: '10:00', endTime: '11:00' });
    expect(savedIds()).toEqual(ids(plannerEvents));

    undoPlannerAction();
    expect(ids(seen.at(-1))).toEqual(['a', 'b']);
  });

  it('places prep sessions around the occurrences created in the same pass', () => {
    // The daily call at 11:30 and its prep fill the hour before the daily call at 12:00.
    const rule = { interval: 1, unit: 'day' };
    window.plannerEvents = [
      { id: 'one', type: 'call', title: 'One', date: '2099-09-14', startTime: '11:30', endTime: '12:00', recurrenceId: 'r1', recurrenceRule: rule },
      { id: 'one-prep', type: 'prep', title: 'Prep: One', date: '2099-09-14', startTime: '11:00', endTime: '11:30', prepForEventId: 'one' },
      { id: 'two', type: 'call', title: 'Two', date: '2099-09-14', startTime: '12:00', endTime: '12:30', recurrenceId: 'r2', recurrenceRule: rule },
      { id: 'two-prep', type: 'prep', title: 'Prep: Two', date: '2099-09-14', startTime: '10:30', endTime: '11:00', prepForEventId: 'two' },
    ];
    const seen = recordChanges('planner', 'plannerEvents');

    precreateRecurringEventsForWeek(['2099-09-14', '2099-09-15'], { skipSave: true });

    expect(seen).toHaveLength(1);
    const created = plannerEvents.slice(4);
    expect(created.map((e) => [e.title, e.date, e.startTime])).toEqual([
      ['One', '2099-09-15', '11:30'],
      ['Prep: One', '2099-09-15', '11:00'],
      ['Two', '2099-09-15', '12:00'],
      ['Prep: Two', '2099-09-15', '10:30'],
    ]);

    // Nothing is missing the second time, so nothing changes.
    precreateRecurringEventsForWeek(['2099-09-14', '2099-09-15'], { skipSave: true });
    expect(seen).toHaveLength(1);
  });

  describe('in the event dialog', () => {
    let unmountDialogs;

    beforeEach(() => {
      unmountDialogs = mountPlannerDialogsForTest();
    });

    afterEach(() => unmountDialogs());

    const save = () =>
      fireEvent.click(document.querySelector('#planner-dynamic-modal .modal-actions .btn-save'));

    it('keeps an event when the planner file is reloaded while its proposal is being accepted', async () => {
      const other = { id: 'other', type: 'work', title: 'Other', date: '2026-11-11', startTime: '09:00', endTime: '10:00' };
      window.plannerEvents = [other];
      vi.spyOn(globalThis, 'markPlannerProposalAccepted')
        .mockImplementationOnce(async () => { window.plannerEvents = [{ ...other }]; })
        .mockResolvedValue();

      openPlanEventModal({
        title: 'From a proposal',
        date: '2026-11-12',
        startTime: '10:00',
        endTime: '11:00',
        type: 'work',
        _proposalId: 'proposal-1',
      });
      save();
      await vi.waitFor(() => expect(writePlanner).toHaveBeenCalled());

      expect(plannerEvents.map((e) => e.title)).toEqual(['Other', 'From a proposal']);
      expect(plannerEvents[1].proposalId).toBe('proposal-1');
      expect(savedIds()).toEqual(ids(plannerEvents));
    });

    it('moves the primary note of another event although the planner file is reloaded meanwhile', async () => {
      const load = () => [
        { id: 'old', type: 'call', title: 'Old', date: '2026-11-11', startTime: '09:00', endTime: '10:00', noteId: 'n1', linkedNoteIds: ['n1'] },
        { id: 'old-prep', type: 'prep', title: 'Prep: Old', date: '2026-11-11', startTime: '08:30', endTime: '09:00', prepForEventId: 'old', noteId: 'n1', linkedNoteIds: ['n1'] },
      ];
      window.plannerEvents = load();
      vi.spyOn(globalThis, 'showConfirmDialog').mockResolvedValue(true);
      vi.spyOn(globalThis, 'markPlannerProposalAccepted')
        .mockImplementationOnce(async () => { window.plannerEvents = load(); })
        .mockResolvedValue();
      const openEventModal = vi.spyOn(plannerDialogsStoreBridge, 'openEventModal');

      openPlanEventModal({ title: 'New', date: '2026-11-12', startTime: '10:00', endTime: '11:00', type: 'call', _proposalId: 'proposal-1' });
      const dialog = openEventModal.mock.lastCall[0];
      await dialog.onConfirmNoteTransfer({ id: 'n1', ownerEventId: 'old' });
      await dialog.onSave({ ...dialog.initialValues, noteId: 'n1', linkedNoteIds: ['n1'] });

      const saved = writePlanner.mock.lastCall[0].events;
      expect(saved.map((e) => [e.title, e.noteId, e.linkedNoteIds])).toEqual([
        ['Old', '', []],
        ['Prep: Old', '', []],
        ['New', 'n1', ['n1']],
      ]);
    });

    it('saves a new recurring event together with the occurrences created for it', async () => {
      openPlanEventModal({
        title: 'Standup',
        date: '2099-09-14',
        startTime: '10:00',
        endTime: '10:15',
        type: 'work',
      });
      fireEvent.click(document.querySelector('#pe-recurrence-btn'));
      fireEvent.click(document.querySelector('#pe-recurrence-enabled'));
      save();
      await vi.waitFor(() => expect(writePlanner).toHaveBeenCalled());

      const dates = plannerEvents.map((e) => e.date);
      expect(dates[0]).toBe('2099-09-14');
      expect(dates).toContain('2099-09-21');
      expect(new Set(dates).size).toBe(dates.length);
      expect(savedIds()).toEqual(ids(plannerEvents));
    });

    it('deletes a stash item only when the event created from it is saved', async () => {
      window.DailyReviewController = { onRoutingSuccess: vi.fn() };
      const times = { date: '2026-11-12', startTime: '10:00', endTime: '11:00', type: 'work' };

      openPlanEventModal({ title: 'From the stash', ...times, _stashId: 's1' });
      closePlannerDynamicModal();
      openPlanEventModal({ title: 'Another event', ...times });
      save();
      await vi.waitFor(() => expect(document.querySelector('#planner-dynamic-modal')).toBeNull());
      expect(window.DailyReviewController.onRoutingSuccess).not.toHaveBeenCalled();

      openPlanEventModal({ title: 'From the stash', ...times, _stashId: 's1' });
      save();
      await vi.waitFor(() => expect(window.DailyReviewController.onRoutingSuccess).toHaveBeenCalledWith('s1'));
      delete window.DailyReviewController;
    });

    describe('leaving an existing event with Escape or a click outside', () => {
      const dialog = () => document.querySelector('#planner-dynamic-modal');
      const editTitle = () =>
        fireEvent.change(dialog().querySelector('#pe-title'), { target: { value: 'Edited' } });
      const escape = () => fireEvent.keyDown(window, { key: 'Escape' });
      let ask;

      beforeEach(() => {
        ask = vi.spyOn(globalThis, 'showUnsavedChangesDialog').mockResolvedValue('cancel');
        window.plannerEvents = [
          { id: 'a', type: 'work', title: 'A', date: '2026-11-12', startTime: '10:00', endTime: '11:00' },
        ];
        openPlanEventModal(plannerEvents[0]);
      });

      it('closes without asking when nothing was edited', async () => {
        escape();
        await vi.waitFor(() => expect(dialog()).toBeNull());
        expect(ask).not.toHaveBeenCalled();
      });

      it.each([['Escape', escape], ['a click outside', () => fireEvent.click(dialog())]])(
        'asks after %s and keeps the edited event open on cancel',
        async (_name, leave) => {
          editTitle();
          leave();
          await vi.waitFor(() => expect(ask).toHaveBeenCalledOnce());
          await new Promise((r) => setTimeout(r, 0));
          expect(dialog().querySelector('#pe-title').value).toBe('Edited');
        },
      );

      it('discards or saves as chosen', async () => {
        editTitle();
        ask.mockResolvedValue('discard');
        escape();
        await vi.waitFor(() => expect(dialog()).toBeNull());
        expect(plannerEvents[0].title).toBe('A');

        openPlanEventModal(plannerEvents[0]);
        editTitle();
        ask.mockResolvedValue('save');
        escape();
        await vi.waitFor(() => expect(plannerEvents[0].title).toBe('Edited'));
        await vi.waitFor(() => expect(dialog()).toBeNull());
      });
    });

    it('replaces an edited event where it was', async () => {
      window.plannerEvents = ['a', 'b', 'c'].map((id) => ({
        id, type: 'work', title: id, date: '2026-11-12', startTime: '10:00', endTime: '11:00',
      }));
      const seen = recordChanges('planner', 'plannerEvents');

      openPlanEventModal(plannerEvents[1]);
      fireEvent.change(document.querySelector('#planner-dynamic-modal #pe-title'), { target: { value: 'Edited' } });
      save();
      await vi.waitFor(() => expect(writePlanner).toHaveBeenCalled());

      expect(seen.length).toBeGreaterThan(0);
      expect(plannerEvents.map((e) => [e.id, e.title])).toEqual([['a', 'a'], ['b', 'Edited'], ['c', 'c']]);
    });
  });
});

describe('todos', () => {
  let stored;

  beforeEach(() => {
    stored = [];
    vi.spyOn(StorageAPI, 'readTodosManifest').mockImplementation(async () => stored);
    vi.spyOn(StorageAPI, 'writeTodosManifest').mockImplementation(async (todos) => {
      stored = structuredClone(todos);
    });
  });

  it('announces an edited todo as soon as a save is requested', async () => {
    window.todosManifest = [{ id: 'a', title: 'Before', priority: 'High' }];
    const titles = [];
    unsubscribers.push(todosRepository.subscribe(() => titles.push(todosManifest[0].title)));

    todosManifest[0].title = 'After';
    const saving = saveTodosManifest();
    expect(titles).toEqual(['After']);

    await saving;
    expect(stored).toMatchObject([{ id: 'a', title: 'After' }]);
  });

  it.each([
    [0, ['h2', 'h1', 'm1', 'h3']],
    [1, ['h1', 'm1', 'h2', 'h3']],
    [9, ['h1', 'm1', 'h3', 'h2']],
    [undefined, ['h1', 'm1', 'h3', 'h2']],
  ])('moves a todo to position %s of its lane in one step', (position, expected) => {
    window.todosManifest = [
      { id: 'h1', priority: 'High', owner: 'me' },
      { id: 'm1', priority: 'Medium', owner: 'me' },
      { id: 'h2', priority: 'Medium', owner: 'me' },
      { id: 'h3', priority: 'High', owner: 'me' },
    ];
    const before = ids(todosManifest);
    const seen = recordChanges('todos', 'todosManifest');

    changeTodoPriority('h2', 'High', position);

    expect(listSteps(seen, before)).toEqual(String(expected) === String(before) ? [] : [expected]);
    expect(ids(todosManifest)).toEqual(expected);
    expect(todosManifest.find((todo) => todo.id === 'h2').priority).toBe('High');
  });

  it('does not bring a merged todo back when saving, whether the store shares the list or not', async () => {
    vi.spyOn(StorageAPI, 'readNoteContent').mockResolvedValue('');
    for (const sharesList of [true, false]) {
      window.todosManifest = [
        { id: 'keep', title: 'Keep', priority: 'High' },
        { id: 'gone', title: 'Gone', priority: 'High' },
        { id: 'last', title: 'Last', priority: 'Low', depends_on: ['gone'] },
      ];
      stored = sharesList ? todosManifest : structuredClone(todosManifest);
      window._todoOverlayFile = 'keep';
      window._selectedMergeCandidateId = 'gone';
      const seen = recordChanges('todos', 'todosManifest');

      await confirmExecuteTodoMerge();

      expect(listSteps(seen, ['keep', 'gone', 'last'])).toEqual([['keep', 'last']]);
      expect(ids(todosManifest)).toEqual(['keep', 'last']);
      expect(ids(stored)).toEqual(['keep', 'last']);
      expect(stored[1].depends_on).toEqual(['keep']);
    }
  });

  it('creates one todo per marker id when a note repeats a marker', async () => {
    const marker = (id, text) =>
      `<span class="note-todo" data-todo-id="${id}" data-todo-priority="High"><span class="note-todo-text">${text}</span></span>`;
    window.todosManifest = [{ id: 'old', title: 'Old', priority: 'High' }];
    window.currentNote = {
      id: 'n1',
      path: 'notes/n1.html',
      mainHTML: marker('t1', 'First') + marker('t2', 'Second') + marker('t1', 'First again'),
    };
    const seen = recordChanges('todos', 'todosManifest');

    await createMissingTodosForCurrentNote();
    window.currentNote = null;

    expect(listSteps(seen, ['old'])).toEqual([['old', 't1', 't2']]);
    expect(stored.map((todo) => todo.title)).toEqual(['Old', 'First again', 'Second']);
  });

  it('appends the next occurrence of a completed recurring todo', () => {
    window.todosManifest = [
      { id: 'weekly', title: 'Report', dueDate: '2026-09-14', recurrence: { enabled: true, freq: 'weekly', interval: 1 } },
      { id: 'other', title: 'Other' },
    ];
    const seen = recordChanges('todos', 'todosManifest');

    const next = TodoRecurrenceEngine.completeAndSpawnNext('weekly');

    expect(listSteps(seen, ['weekly', 'other'])).toEqual([['weekly', 'other', next.id]]);
    expect(next.dueDate).toBe('2026-09-21');
  });
});

describe('decisions', () => {
  it('moves an accepted proposal to the top of the decisions', async () => {
    window.pendingDecisionsList = [{ id: 'p1', text: 'P1' }, { id: 'p2', text: 'P2', status: 'proposed' }];
    window.decisionsList = [{ id: 'd1', text: 'D1' }];
    const pending = recordChanges('collab', 'pendingDecisionsList');
    const decided = recordChanges('collab', 'decisionsList');

    await promoteProposedDecisionToActive('p2');

    expect(ids(pending.at(-1))).toEqual(['p1']);
    expect(ids(decided.at(-1))).toEqual(['p2', 'd1']);
    expect(decisionsList[0].status).toBe('active');
  });

  it('announces a status change, and lists a changed decision first among the pending ones', () => {
    window.pendingDecisionsList = [{ id: 'p1', text: 'P1', status: 'proposed' }];
    window.decisionsList = [{ id: 'd1', text: 'D1', status: 'active' }];
    const pending = recordChanges('collab', 'pendingDecisionsList');

    updateDecisionStatus('p1', 'active');
    expect(pending).toHaveLength(1);
    expect(pendingDecisionsList[0].status).toBe('active');

    updateDecisionStatus('d1', 'superseded');
    expect(pending[1].map((d) => [d.id, d.status])).toEqual([['d1', 'superseded'], ['p1', 'active']]);
    expect(decisionsList[0].status).toBe('active');
  });

  it('removes a deleted decision from both lists', async () => {
    window.showConfirmDialog = vi.fn().mockResolvedValue(true);
    window.pendingDecisionsList = [{ id: 'x', text: 'X' }, { id: 'p', text: 'P' }];
    window.decisionsList = [{ id: 'd', text: 'D' }, { id: 'x', text: 'X' }];
    const seen = recordChanges('collab', 'decisionsList');

    await deleteDecisionItem({ id: 'x', text: 'X' });

    expect(ids(seen.at(-1))).toEqual(['d']);
    expect(ids(pendingDecisionsList)).toEqual(['p']);
  });

  it('collects the decisions found in notes before announcing them', () => {
    window.manifest = [{ id: 'n1', title: 'Note', path: 'notes/n1.html', date: '2026-09-14' }];
    window.metadataBuffer = [];
    window.collaborativeDataCache = {
      'notes/n1.html': { decisions: [{ text: 'First' }, { text: 'Second' }], mentions: [], delegations: [] },
    };
    const seen = recordChanges('collab', 'decisionsList');

    rebuildCollaborativeAggregates();

    expect(seen[0].map((d) => [d.text, d.noteId])).toEqual([['First', 'n1'], ['Second', 'n1']]);
  });
});

describe('notes', () => {
  beforeEach(() => {
    vi.spyOn(StorageAPI, 'writeNotesManifest').mockResolvedValue();
    vi.spyOn(StorageAPI, 'writeNotesManifestJS').mockResolvedValue();
    window.manifest = ['a', 'b', 'c'].map((id) => ({ id, title: id, path: `notes/${id}.html` }));
  });

  it('appends a new note, and updates a known one where it is', () => {
    const seen = recordChanges('notes', 'manifest');

    upsertManifest({ id: 'd', title: 'D', path: 'notes/d.html' });
    expect(seen.map(ids)).toEqual([['a', 'b', 'c', 'd']]);

    upsertManifest({ id: 'b', title: 'Renamed', path: 'notes/b.html' });
    expect(seen).toHaveLength(2);
    expect(manifest.map((note) => note.title)).toEqual(['a', 'Renamed', 'c', 'D']);
  });

  it('announces an edited entry as soon as a save is requested', async () => {
    const titles = [];
    unsubscribers.push(notesRepository.subscribe(() => titles.push(manifest[0].title)));

    manifest[0].title = 'Edited';
    const saving = saveManifest({ force: true });

    expect(titles[0]).toBe('Edited');
    await saving;
    expect(ids(StorageAPI.writeNotesManifest.mock.lastCall[0])).toEqual(['a', 'b', 'c']);
  });

  it('removes exactly the deleted note', async () => {
    window.showConfirmDialog = vi.fn().mockResolvedValue(true);
    vi.spyOn(StorageAPI, 'moveToTrash').mockResolvedValue();
    vi.spyOn(StorageAPI, '_deleteNoteTier1').mockResolvedValue();
    const seen = recordChanges('notes', 'manifest');

    await deleteNoteFromCard('notes/b.html');

    expect(ids(seen[0])).toEqual(['a', 'c']);
    expect(ids(manifest)).toEqual(['a', 'c']);
    expect(ids(StorageAPI.writeNotesManifest.mock.lastCall[0])).toEqual(['a', 'c']);
  });
});
