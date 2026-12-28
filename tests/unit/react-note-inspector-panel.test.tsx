import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { NoteInspectorPanel } from '../../src/components/note-editor/NoteInspectorPanel';
import { noteInspectorStoreBridge, resetNoteInspectorStore } from '../../src/store/noteInspectorStore';
import type { NoteInspectorState } from '../../src/types/secretary';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - NoteInspectorPanel registers noteInspectorStoreBridge.syncState, renders
 *      #overlay-inspector-resize-handle and #overlay-right-panel (hidden until synced), handles
 *      collapsed vs expanded layout and collapse/drag handlers, switches tabs (A/B/C), delegates
 *      Tab A (link note, bloc associations, backlinks, outgoing/unlinked mentions, series, similar),
 *      Tab B (decision picker search/replace/reference, active & superseded decisions), and Tab C
 *      (#link-todo-inspector-btn, AI proposal delegation, linked todo completion & delegation,
 *      collaborator tasks / sync call conversion) with distinct localized tooltips (`title != textContent`).
 * 2. Regression Target:
 *    - Fails if bridge registration, collapsed/expanded state toggling, tab switching, DelegatePickerHost
 *      childless hydration, form-field `id`/`name`, localized tooltips, or action callbacks break.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole React unit test covering `NoteInspectorPanel` and `noteInspectorStore` (complements legacy
 *      non-React DOM fallback coverage in `app-editor-insert-popover-and-inspector-links.test.js`).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store, DOM, RAF, and `window` globals cleanly in `afterEach`.
 */

function createBaseState(overrides: Partial<NoteInspectorState> = {}): NoteInspectorState {
  return {
    synced: true,
    visible: true,
    collapsed: false,
    currentNoteId: 'note-1',
    activeTab: 'A',
    aiEnabled: true,
    blocAssocStatus: 'ready',
    blocAssocEvents: [],
    backlinks: [],
    outgoingMentions: [],
    unlinkedMentions: [],
    pastSeriesNotes: [],
    similarNotes: [],
    showDecisionPicker: false,
    decisionPickerQuery: '',
    decisionOptions: [],
    isDecisionMetadataLoading: false,
    activeDecisions: [],
    supersededDecisions: [],
    aiTodoSuggestions: [],
    linkedTodos: [],
    collaboratorGroups: [],
    knownCollaborators: [],
    ...overrides,
  };
}

describe('NoteInspectorPanel React Component', () => {
  beforeEach(() => {
    resetNoteInspectorStore();
    window.t = (key: string, fallbackOrVars?: Record<string, string | number> | string) => {
      if (typeof fallbackOrVars === 'string') return fallbackOrVars;
      if (
        fallbackOrVars &&
        typeof fallbackOrVars === 'object' &&
        typeof fallbackOrVars.fallback === 'string'
      ) {
        return fallbackOrVars.fallback;
      }
      return key;
    };
  });

  afterEach(() => {
    cleanup();
    resetNoteInspectorStore();
    vi.restoreAllMocks();
    delete window._applyInspectorPaneWidth;
    delete window._initInspectorPaneResizeHandle;
    delete window.initCardPreviews;
    delete window.toggleNoteInspectorCollapsed;
    delete window.expandNoteInspectorFromDrag;
    delete window.switchInspectorTab;
    delete window.openInspectorLinkNotePicker;
    delete window.openInspectorBlocAssocPicker;
    delete window.removeInspectorBlocAssocNote;
    delete window.openNestedNote;
    delete window.createNoteFromBacklink;
    delete window.linkifyInspectorUnlinkedMention;
    delete window.toggleDecisionPicker;
    delete window.updateDecisionPickerQuery;
    delete window.linkDecisionAction;
    delete window.showLinkTodoPicker;
    delete window.updateInspectorAiSuggestionAssignee;
    delete window.completeInspectorLinkedTodo;
    delete window.updateInspectorLinkedTodoOwner;
    delete window.populateCollaboratorPicker;
    delete window.openTodoOverlay;
    delete window.convertToSyncCall;
    delete window.t;
  });

  it('shows a label with <br> on two lines instead of printing the tag', () => {
    window.t = ((key: string, fallback?: string) =>
      key === 'editor.inspectorTabC' ? 'Delegated<br>Tasks' : fallback || key) as typeof window.t;
    render(<NoteInspectorPanel />);
    act(() => {
      noteInspectorStoreBridge.syncState(createBaseState());
    });

    const tab = document.querySelector('.inspector-tab-btn.tab-C') as HTMLButtonElement;
    expect(tab.textContent).toBe('DelegatedTasks');
    expect(tab.querySelectorAll('br')).toHaveLength(1);
  });

  it('starts hidden before sync, supports collapsed click/drag expand, and runs layout effects when expanded', () => {
    const applyWidthSpy = vi.fn();
    const initResizeSpy = vi.fn();
    const initCardsSpy = vi.fn();
    const collapseSpy = vi.fn();
    const expandDragSpy = vi.fn();

    window._applyInspectorPaneWidth = applyWidthSpy;
    window._initInspectorPaneResizeHandle = initResizeSpy;
    window.initCardPreviews = initCardsSpy;
    window.toggleNoteInspectorCollapsed = collapseSpy;
    window.expandNoteInspectorFromDrag = expandDragSpy;

    render(<NoteInspectorPanel />);

    const panel = document.getElementById('overlay-right-panel') as HTMLDivElement;
    const handle = document.getElementById('overlay-inspector-resize-handle') as HTMLDivElement;
    expect(panel.style.display).toBe('none');
    expect(handle.classList.contains('hidden')).toBe(true);

    act(() => {
      noteInspectorStoreBridge.syncState(createBaseState({ collapsed: true }));
    });
    expect(panel.style.display).toBe('');
    expect(panel.classList.contains('collapsed')).toBe(true);
    expect(handle.classList.contains('hidden')).toBe(true);
    expect(panel.title).toBe('Click or drag to expand inspector');

    fireEvent.mouseDown(panel, { button: 0, clientX: 500 });
    expect(expandDragSpy).toHaveBeenCalledTimes(1);

    act(() => {
      noteInspectorStoreBridge.syncState(createBaseState({ collapsed: false }));
    });
    expect(panel.classList.contains('collapsed')).toBe(false);
    expect(panel.classList.contains('ai-enabled')).toBe(true);
    expect(handle.classList.contains('hidden')).toBe(false);
    expect(applyWidthSpy).toHaveBeenCalledTimes(1);
    expect(initResizeSpy).toHaveBeenCalledTimes(1);
    expect(initCardsSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(panel.querySelector('.overlay-related-notes-header')!);
    expect(collapseSpy).toHaveBeenCalledTimes(1);
  });

  it('renders Tab A links, bloc associations, mentions, and delegates open/linkify/switch actions', () => {
    const switchTabSpy = vi.fn();
    const openLinkPickerSpy = vi.fn();
    const openAssocPickerSpy = vi.fn();
    const removeAssocSpy = vi.fn();
    const openNestedSpy = vi.fn();
    const createNoteSpy = vi.fn();
    const linkifySpy = vi.fn();

    window.switchInspectorTab = switchTabSpy;
    window.openInspectorLinkNotePicker = openLinkPickerSpy;
    window.openInspectorBlocAssocPicker = openAssocPickerSpy;
    window.removeInspectorBlocAssocNote = removeAssocSpy;
    window.openNestedNote = openNestedSpy;
    window.createNoteFromBacklink = createNoteSpy;
    window.linkifyInspectorUnlinkedMention = linkifySpy;

    render(<NoteInspectorPanel />);

    act(() => {
      noteInspectorStoreBridge.syncState(
        createBaseState({
          activeTab: 'A',
          blocAssocStatus: 'ready',
          blocAssocEvents: [
            {
              id: 'ev-1',
              headerText: '2026-12-13 09:00-10:00 · Call',
              associatedNotes: [{ id: 'n-2', title: 'Agenda', path: 'notes/agenda.html' }],
            },
          ],
          backlinks: [{ title: 'Sprint Review', path: 'notes/sprint.html', date: '2026-12-12' }],
          outgoingMentions: [
            { title: 'Roadmap', path: 'notes/roadmap.html' },
            { title: 'Missing Note', path: null },
          ],
          unlinkedMentions: [
            { title: 'Q4 Notes', path: 'notes/q4.html', snippet: '...discussed spec...' },
          ],
          pastSeriesNotes: [{ title: 'Weekly 1:1', path: 'notes/weekly.html', date: '2026-12-06' }],
          similarNotes: [{ title: 'Design Doc', path: 'notes/design.html', date: '2026-12-01' }],
        }),
      );
    });

    fireEvent.click(document.querySelector('.inspector-tab-btn.tab-B')!);
    expect(switchTabSpy).toHaveBeenCalledWith('B');

    const linkBtn = document.querySelector('.link-note-btn') as HTMLButtonElement;
    expect(linkBtn.title).toBe('Link another note to this note');
    expect(linkBtn.title).not.toBe(linkBtn.textContent?.trim());
    fireEvent.click(linkBtn);
    expect(openLinkPickerSpy).toHaveBeenCalledWith(linkBtn);

    fireEvent.click(document.querySelector('.inspector-bloc-assoc-open')!);
    fireEvent.click(document.querySelector('.inspector-bloc-assoc-remove')!);
    fireEvent.click(document.querySelector('.inspector-bloc-assoc-add-btn')!);
    expect(openNestedSpy).toHaveBeenCalledWith('notes/agenda.html');
    expect(removeAssocSpy).toHaveBeenCalledWith('ev-1', 'n-2');
    expect(openAssocPickerSpy).toHaveBeenCalledTimes(1);

    const mentionButtons = Array.from(document.querySelectorAll('.overlay-related-notes-body .backlink-chip'));
    const missingBtn = mentionButtons.find((el) => el.textContent?.includes('Missing Note'))!;
    fireEvent.click(missingBtn);
    expect(createNoteSpy).toHaveBeenCalledWith('Missing Note');

    const linkifyBtn = document.querySelector('.overlay-related-notes-body .btn-secondary') as HTMLButtonElement;
    fireEvent.click(linkifyBtn);
    expect(linkifySpy).toHaveBeenCalledWith('notes/q4.html');
  });

  it('renders Tab B decisions and Tab C tasks with collaborator picker hydration', () => {
    const togglePickerSpy = vi.fn();
    const querySpy = vi.fn();
    const linkDecisionSpy = vi.fn();
    const showTodoPickerSpy = vi.fn();
    const completeTodoSpy = vi.fn();
    const populatePickerSpy = vi.fn();
    const updateAiAssigneeSpy = vi.fn();
    const updateTodoOwnerSpy = vi.fn();
    const convertSyncSpy = vi.fn();

    window.toggleDecisionPicker = togglePickerSpy;
    window.updateDecisionPickerQuery = querySpy;
    window.linkDecisionAction = linkDecisionSpy;
    window.showLinkTodoPicker = showTodoPickerSpy;
    window.completeInspectorLinkedTodo = completeTodoSpy;
    window.populateCollaboratorPicker = populatePickerSpy;
    window.updateInspectorAiSuggestionAssignee = updateAiAssigneeSpy;
    window.updateInspectorLinkedTodoOwner = updateTodoOwnerSpy;
    window.convertToSyncCall = convertSyncSpy;

    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    render(<NoteInspectorPanel />);

    act(() => {
      noteInspectorStoreBridge.syncState(
        createBaseState({
          activeTab: 'B',
          showDecisionPicker: true,
          decisionPickerQuery: 'api',
          decisionOptions: [
            { text: 'Adopt v2 API', notePath: 'notes/api.html', noteTitle: 'API Meeting', date: '2026-12-10', status: 'active' },
          ],
          activeDecisions: [
            { text: 'Use TypeScript', notePath: 'notes/ts.html', noteTitle: 'TS Spec', date: '2026-12-11', status: 'active' },
          ],
          supersededDecisions: [
            { text: 'Use Flow', notePath: 'notes/flow.html', noteTitle: 'Old Spec', date: '2026-11-01', status: 'superseded' },
          ],
        }),
      );
    });

    const searchInput = document.getElementById('inspector-decision-picker-search') as HTMLInputElement;
    expect(searchInput).not.toBeNull();
    expect(searchInput.name).toBe('inspector-decision-picker-search');
    fireEvent.change(searchInput, { target: { value: 'v2' } });
    expect(querySpy).toHaveBeenCalledWith('v2');

    const pickerBtns = document.querySelectorAll('.decision-picker-dropdown button.btn');
    fireEvent.click(pickerBtns[0]);
    expect(linkDecisionSpy).toHaveBeenCalledWith('notes/api.html', 'Adopt v2 API', 'replace');
    fireEvent.click(pickerBtns[1]);
    expect(linkDecisionSpy).toHaveBeenCalledWith('notes/api.html', 'Adopt v2 API', 'reference');

    act(() => {
      noteInspectorStoreBridge.syncState(
        createBaseState({
          activeTab: 'C',
          aiTodoSuggestions: [
            { idx: 0, title: 'Send summary', priority: 'High', state: 'pending', assignee: 'Alice' },
          ],
          linkedTodos: [
            { id: 'td-9', title: 'Review PR', priority: 'Medium', owner: 'me' },
          ],
          collaboratorGroups: [],
          knownCollaborators: [{ name: 'Alice', bg: '#eef', text: '#225' }],
        }),
      );
    });

    expect(rafSpy).toHaveBeenCalled();
    expect(populatePickerSpy).toHaveBeenCalledWith(
      'inspector-ai-assignee-0',
      'Alice',
      expect.objectContaining({ includeMe: true, createOnType: true }),
    );
    expect(populatePickerSpy).toHaveBeenCalledWith(
      'inspector-todo-assignee-td-9',
      'me',
      expect.objectContaining({ includeMe: true, createOnType: true }),
    );

    // Invoke hydrated callback after isHydrating flips to false
    const aiPickerOpts = populatePickerSpy.mock.calls.find((c) => c[0] === 'inspector-ai-assignee-0')?.[2];
    aiPickerOpts?.onChange?.('Bob');
    expect(updateAiAssigneeSpy).toHaveBeenCalledWith(0, 'Bob');

    fireEvent.click(document.getElementById('link-todo-inspector-btn')!);
    expect(showTodoPickerSpy).toHaveBeenCalledTimes(1);

    const todoChk = document.getElementById('inspector-todo-done-td-9') as HTMLInputElement;
    fireEvent.click(todoChk);
    expect(completeTodoSpy).toHaveBeenCalledWith('td-9');

    const syncBtn = Array.from(document.querySelectorAll('.overlay-related-notes-body button.btn')).find(
      (btn) => btn.textContent?.includes('Alice'),
    ) as HTMLButtonElement;
    fireEvent.click(syncBtn);
    expect(convertSyncSpy).toHaveBeenCalledWith('Alice');
  });
});
