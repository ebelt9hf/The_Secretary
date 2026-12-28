import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { collabDialogsStoreBridge } from '../../src/store/collabOverlaysStore';
import { newTodoDraftRepository } from '../../src/store/ui/newTodoDraftRepository';

/**
 * The new todo, decision and workstream deletion dialogs: `src/modules/notes.ts` and `src/modules/collab.ts`
 * read and write their state (newTodoDraftRepository, the collab dialogs bridge), not the DOM.
 * WorkspaceModals renders that state (tests/unit/react-workspace-modals.test.tsx).
 */
describe('Note and todo dialogs state in the classic scripts', () => {
  let decisionModal;
  let deleteModal;

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js',
      'js/app-notes.js', 'js/app-collab.js',
    ]);
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    decisionModal = null;
    deleteModal = null;
    vi.spyOn(collabDialogsStoreBridge, 'openDecisionEditModal').mockImplementation((next) => { decisionModal = { ...next }; });
    vi.spyOn(collabDialogsStoreBridge, 'updateDecisionEditModal').mockImplementation((next) => { decisionModal = { ...decisionModal, ...next }; });
    vi.spyOn(collabDialogsStoreBridge, 'getDecisionEditModal').mockImplementation(() => decisionModal);
    vi.spyOn(collabDialogsStoreBridge, 'openDeleteWorkstreamModal').mockImplementation((next) => { deleteModal = next; });
    globalThis.toast = vi.fn();
    globalThis.openModal = vi.fn();
    globalThis.closeModal = vi.fn();
    document.body.innerHTML = '<div class="modal-overlay" id="modal-delete-workstream"></div>';
    for (const key of ['title', 'text', 'context', 'dueDate', 'priority', 'schedule', 'owner', 'askedBy']) {
      newTodoDraftRepository.set(key, '');
    }
  });

  it('creates the todo from newTodoDraftRepository and clears the draft', async () => {
    globalThis.saveTodosManifest = vi.fn().mockResolvedValue();
    globalThis.handleTodoScheduling = vi.fn().mockResolvedValue();
    todosManifest = [];
    const draft = newTodoDraftRepository;
    draft.set('title', 'Send the minutes');
    draft.set('text', 'To the whole team');
    draft.set('dueDate', '2026-12-24');
    draft.set('priority', 'Q1');
    draft.set('owner', 'alice');

    await createNewTodo();

    expect(todosManifest).toHaveLength(1);
    expect(todosManifest[0]).toMatchObject({
      title: 'Send the minutes',
      priority: 'Q1',
      ownerId: 'alice',
      dueDate: '2026-12-24',
      context: 'To the whole team',
    });
    // Defaults shown by the dialog while the draft has none
    expect(handleTodoScheduling).toHaveBeenCalledWith(todosManifest[0].id, 'Send the minutes', 'next-slot');
    expect(closeModal).toHaveBeenCalledWith('modal-new-todo');
    expect(draft.get('title')).toBe('');
    expect(draft.get('text')).toBe('');
    expect(draft.get('dueDate')).toBe('');
    expect(draft.get('priority')).toBe('Q1');
  });

  it('refuses a todo without title or description', async () => {
    globalThis.saveTodosManifest = vi.fn();
    await createNewTodo();
    expect(saveTodosManifest).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.any(String), true);
  });

  it('opens the decision dialog through the bridge and saves what the user changed', async () => {
    manifest = [
      { path: 'notes/a.html', title: 'Alpha', date: '2026-12-01' },
      { path: 'notes/b.html', title: '', date: '2026-12-02' },
    ];
    pendingDecisionsList = [];
    const dec = { id: 'd-1', text: 'Use Postgres', isNew: true };

    openEditDecisionModal(dec);

    expect(openModal).toHaveBeenCalledWith('modal-edit-decision');
    expect(decisionModal).toMatchObject({
      isNew: true,
      decisionId: 'd-1',
      text: 'Use Postgres',
      status: 'proposed',
      authority: 'team',
      impact: 'high',
      isAboveNoteEditor: false,
      assocNotes: [],
    });
    expect(decisionModal.searchNotes('')).toEqual([
      { notePath: 'notes/a.html', noteTitle: 'Alpha', date: '2026-12-01' },
      { notePath: 'notes/b.html', noteTitle: 'b', date: '2026-12-02' },
    ]);
    expect(decisionModal.searchNotes('alp')).toHaveLength(1);

    decisionModal.onAddNote(decisionModal.searchNotes('alp')[0]);
    expect(decisionModal.assocNotes).toEqual([{ notePath: 'notes/a.html', noteTitle: 'Alpha', date: '2026-12-01' }]);
    expect(decisionModal.searchNotes('')).toHaveLength(1);
    decisionModal.onRemoveNote(0);
    expect(decisionModal.assocNotes).toEqual([]);

    decisionModal = { ...decisionModal, text: '  Use SQLite ', status: 'active', rationale: ' Simpler ' };
    await saveDecisionFromModal();

    expect(pendingDecisionsList[0]).toMatchObject({ id: 'd-1', text: 'Use SQLite', status: 'active', rationale: 'Simpler' });
    expect(closeModal).toHaveBeenCalledWith('modal-edit-decision');
  });

  // Regression: with a list followed by more text the decision was dropped, yet reported as saved
  it.each([
    ['a list followed by text', '<ul><li>One</li></ul><p>After</p>', /<\/ul><p>After<\/p>\s*<p><span[^>]*note-decision-wrapper/],
    ['a list at the end', '<p>Before</p><ul><li>One</li></ul>', /<li>One<\/li><li><span[^>]*note-decision-wrapper[\s\S]*<\/li><\/ul>/],
    ['no list', '<p>Only text</p>', /<p>Only text<\/p>\s*<p><span[^>]*note-decision-wrapper/],
  ])('writes the decision into a linked note with %s', async (_name, main, expected) => {
    manifest = [{ path: 'notes/a.html', title: 'Alpha', date: '2026-12-01' }];
    pendingDecisionsList = [];
    const writeNoteContent = vi.fn().mockResolvedValue(true);
    globalThis.StorageAPI = {
      readNoteContent: vi.fn().mockResolvedValue(`<html><head><title>Alpha</title></head><body><main>${main}</main></body></html>`),
      writeNoteContent,
    };
    openEditDecisionModal({ id: 'd-3', text: 'Pay $1 less', isNew: true });
    decisionModal.onAddNote(decisionModal.searchNotes('')[0]);
    await saveDecisionFromModal();
    const written = writeNoteContent.mock.calls[0][1];
    expect(written).toMatch(expected);
    expect(written).toContain('Pay $1 less');
  });

  it('does not save a decision without a title', async () => {
    pendingDecisionsList = [];
    openEditDecisionModal({ id: 'd-2', text: 'Draft' });
    decisionModal = { ...decisionModal, text: '   ' };
    await saveDecisionFromModal();
    expect(pendingDecisionsList).toHaveLength(0);
    expect(toast).toHaveBeenCalled();
  });

  it('asks about the workstream to delete through the bridge', async () => {
    globalThis.WorkstreamMemoryEngine = { deleteTopicMemory: vi.fn().mockResolvedValue() };
    openDeleteWorkstreamModal('Apollo');
    expect(openModal).toHaveBeenCalledWith('modal-delete-workstream');
    expect(deleteModal.topicName).toBe('Apollo');

    await deleteModal.onConfirm();
    expect(closeModal).toHaveBeenCalledWith('modal-delete-workstream');
    expect(WorkstreamMemoryEngine.deleteTopicMemory).toHaveBeenCalledWith('Apollo');
    delete globalThis.WorkstreamMemoryEngine;
  });
});
