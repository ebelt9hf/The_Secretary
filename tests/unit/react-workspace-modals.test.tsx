import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { WorkspaceModals } from '../../src/components/modals/WorkspaceModals';
import { RefactorModals } from '../../src/components/modals/RefactorModals';
import '../../src/bridge/stateBus';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { collabDialogsStoreBridge, resetCollabOverlaysStore } from '../../src/store/collabOverlaysStore';
import { installModalBackdropListeners, installModalWindowCompat } from '../../src/store/modalStore';
import { resetNoteDialogsStore } from '../../src/store/noteDialogsStore';
import { newNoteDraftRepository } from '../../src/store/ui/newNoteDraftRepository';
import { newTodoDraftRepository } from '../../src/store/ui/newTodoDraftRepository';
import { refactorRepository } from '../../src/store/ui/refactorRepository';
import { shareExportRepository } from '../../src/store/ui/shareExportRepository';
import { templatePickerRepository } from '../../src/store/ui/templatePickerRepository';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - WorkspaceModals portals all 12 workspace/note-action/decision/template/share/history/
 *      workstream/lightbox modals into their host roots, invokes bindNoteEditorDomEvents() on
 *      mount so #nn-content autocomplete/paste listeners attach, keeps imperative hosts childless,
 *      and preserves imperative DOM overrides across React i18n:change re-renders.
 *    - RefactorModals portals #modal-refactor-clarifications and #modal-refactor-proposals with
 *      94vw/90vh boundaries, formatting toolbar actions, and imperative display/class persistence.
 * 2. Regression Target:
 *    - Fails if any modal root fails to portal, imperative display/readOnly/active overrides are
 *      clobbered on i18n:change, bindNoteEditorDomEvents is skipped, or window callbacks break.
 * 3. Coverage Overlap & Redundancy:
 *    - Dedicated happy-dom unit suite for WorkspaceModals and RefactorModals (complemented by
 *      button delegation tests in app-buttons-overlays-and-modals.test.js and live Chromium E2E
 *      in tests/e2e/react-modals.spec.js).
 * 4. Production Code Footprint:
 *    - Zero test-only flags; cleans up React mounts, DOM, and window globals in afterEach.
 */

const MODAL_HOST_IDS = [
  'modal-new-note',
  'modal-label-manager',
  'modal-new-todo',
  'modal-attach-context',
  'modal-collab-details',
  'modal-edit-decision',
  'modal-export-decisions',
  'modal-template-picker',
  'modal-note-share',
  'modal-note-history',
  'modal-delete-workstream',
  'modal-refactor-clarifications',
  'modal-refactor-proposals',
];

const UI_REPOS = {
  newNoteDraft: newNoteDraftRepository,
  newTodoDraft: newTodoDraftRepository,
  shareExport: shareExportRepository,
  templatePicker: templatePickerRepository,
} as const;

function resetRepository(name: keyof typeof UI_REPOS) {
  const defaults: Record<string, Record<string, unknown>> = {
    newNoteDraft: { title: '', date: '', content: '', group: '', major: '', topic: '' },
    newTodoDraft: {
      title: '', text: '', context: '', dueDate: '', priority: '', isPriorityPinned: false,
      schedule: '', owner: '', askedBy: '',
    },
    shareExport: { text: '', emailPreview: '', isCopied: false, isHistoryEmpty: false },
    templatePicker: { lang: '', isMerge: false, isMergeVisible: false },
  };
  for (const [key, value] of Object.entries(defaults[name])) {
    (UI_REPOS[name] as unknown as { set: (k: string, v: unknown) => void }).set(key, value);
  }
}

describe('WorkspaceModals & RefactorModals React Modules', () => {
  beforeAll(() => loadScriptsIntoGlobal(['js/app-state.js']));

  beforeEach(() => {
    resetRepository('newNoteDraft');
    resetRepository('newTodoDraft');
    resetRepository('shareExport');
    resetRepository('templatePicker');
    resetCollabOverlaysStore();
    resetNoteDialogsStore();
    document.body.innerHTML = '';
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.bindNoteEditorDomEvents;
    delete window.closeModal;
    delete window.createNewNote;
    delete window.createNewTodo;
    delete window.updateNewTodoPinColor;
    delete window.closeNoteImageLightbox;
    delete window.RefactorModalController;
    delete window.switchShareTab;
    delete window.copyFormattedShareText;
    delete window.createManualSnapshotFromUI;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('portals all WorkspaceModals, binds note editor DOM events on mount, and preserves imperative state', () => {
    const bindNoteEditorDomEvents = vi.fn();
    const closeModal = vi.fn();
    const createNewNote = vi.fn();
    const createNewTodo = vi.fn();
    const updateNewTodoPinColor = vi.fn();
    const closeNoteImageLightbox = vi.fn();

    window.bindNoteEditorDomEvents = bindNoteEditorDomEvents;
    window.closeModal = closeModal;
    window.createNewNote = createNewNote;
    window.createNewTodo = createNewTodo;
    window.updateNewTodoPinColor = updateNewTodoPinColor;
    window.closeNoteImageLightbox = closeNoteImageLightbox;

    render(<WorkspaceModals />);

    expect(bindNoteEditorDomEvents).toHaveBeenCalledTimes(1);

    for (const id of MODAL_HOST_IDS.slice(0, 11)) {
      expect(document.querySelector(`#${id} [data-react-modal="true"]`)).not.toBeNull();
    }
    expect(document.querySelector('#note-image-lightbox [data-react-modal="true"]')).not.toBeNull();

    // Childless hosts for legacy innerHTML injection
    expect(document.getElementById('label-manager-body')?.children.length).toBe(0);
    expect(document.getElementById('nt-owner-picker')?.children.length).toBe(0);
    expect(document.getElementById('attach-modal-content')).not.toBeNull();
    expect(document.getElementById('attach-modal-search')).not.toBeNull();
    expect(document.getElementById('template-picker-grid')?.children.length).toBe(0);
    expect(document.getElementById('note-history-list')?.children.length).toBe(0);

    // Share dialog state comes from the share tab store and shareExportRepository
    const emailPreview = document.getElementById('share-export-email-preview') as HTMLElement;
    const shareText = document.getElementById('share-export-text') as HTMLTextAreaElement;
    const shareEmailBtn = document.getElementById('share-tab-email-btn') as HTMLElement;
    const shareSlackBtn = document.getElementById('share-tab-slack-btn') as HTMLElement;
    expect(emailPreview.style.display).toBe('none');
    expect(shareText.readOnly).toBe(true);
    expect(shareSlackBtn.classList.contains('active')).toBe(true);

    fireEvent.click(shareEmailBtn);

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'fr' });
    });

    expect(emailPreview.style.display).toBe('block');
    expect(shareText.style.display).toBe('none');
    expect(shareSlackBtn.classList.contains('active')).toBe(false);
    expect(shareEmailBtn.classList.contains('active')).toBe(true);

    // Verify action wiring
    fireEvent.click(document.querySelector('#modal-new-note .btn-save')!);
    fireEvent.change(document.getElementById('nt-priority')!, { target: { value: 'Q1' } });
    fireEvent.click(document.querySelector('#modal-new-todo .btn-save')!);
    fireEvent.click(document.querySelector('#note-image-lightbox .note-image-lightbox-close')!);

    expect(createNewNote).toHaveBeenCalledTimes(1);
    expect(updateNewTodoPinColor).toHaveBeenCalledWith('Q1');
    expect(newTodoDraftRepository.get('priority')).toBe('Q1');
    expect(createNewTodo).toHaveBeenCalledTimes(1);
    expect(closeNoteImageLightbox).toHaveBeenCalledTimes(1);
  });

  it('portals RefactorModals with 94vw/90vh bounds, format toolbar delegation, and tabs rendered from state', () => {
    const formatProposal = vi.fn();
    const switchTab = vi.fn();
    window.RefactorModalController = {
      formatProposal,
      switchTab,
    };

    render(<RefactorModals />);

    const proposalsModal = document.querySelector(
      '#modal-refactor-proposals .refactor-proposals-modal',
    ) as HTMLElement;
    expect(proposalsModal).not.toBeNull();
    expect(proposalsModal.style.maxWidth).toBe('94vw');
    expect(proposalsModal.style.maxHeight).toBe('90vh');

    const tabC = document.getElementById('tab-proposal-c') as HTMLElement;
    const tabB = document.getElementById('tab-proposal-b') as HTMLElement;
    const tabA = document.getElementById('tab-proposal-a') as HTMLElement;
    const scratchpadPane = document.getElementById('refactor-scratchpad-pane') as HTMLElement;

    expect(tabC.style.display).toBe('none');
    expect(scratchpadPane.style.display).toBe('none');
    expect(tabA.classList.contains('active')).toBe(true);

    act(() => {
      refactorRepository.set('isOptionCAvailable', true);
      refactorRepository.set('activeTab', 'B');
    });

    act(() => {
      window.StateBus?.emit?.('i18n:change', { lang: 'de' });
    });

    expect(tabC.style.display).toBe('inline-flex');
    expect(tabA.classList.contains('active')).toBe(false);
    expect(tabB.classList.contains('active')).toBe(true);

    fireEvent.click(document.querySelector('#refactor-modal-format-toolbar .fmt-bold')!);
    fireEvent.click(tabB);

    expect(formatProposal).toHaveBeenCalledWith('bold');
    expect(switchTab).toHaveBeenCalledWith('B');
  });
});

describe('WorkspaceModals renders its dialogs from state', () => {
  beforeAll(() => loadScriptsIntoGlobal(['js/app-state.js']));

  beforeEach(() => {
    resetRepository('newNoteDraft');
    resetRepository('newTodoDraft');
    resetRepository('shareExport');
    resetRepository('templatePicker');
    resetCollabOverlaysStore();
    resetNoteDialogsStore();
    document.body.innerHTML = '';
    window.t = (key: string, fallback?: Record<string, string | number> | string) =>
      typeof fallback === 'string' ? fallback : key;
  });

  afterEach(() => {
    cleanup();
    delete window.t;
    delete window.onTemplatePickerLanguageChange;
    document.body.innerHTML = '';
  });

  const field = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  it('keeps the new note fields and newNoteDraftRepository in step', () => {
    newNoteDraftRepository.set('title', 'Weekly');
    render(<WorkspaceModals />);
    expect(field<HTMLInputElement>('nn-title').value).toBe('Weekly');

    act(() => newNoteDraftRepository.set('content', '# Agenda'));
    expect(field<HTMLTextAreaElement>('nn-content').value).toBe('# Agenda');

    fireEvent.change(field('nn-group'), { target: { value: 'Calls' } });
    expect(newNoteDraftRepository.get('group')).toBe('Calls');

    fireEvent.change(field('nn-date'), { target: { value: '2026-12-21' } });
    expect(newNoteDraftRepository.get('date')).toBe('2026-12-21');
    act(() => newNoteDraftRepository.set('major', 'Strategy'));
    expect(field<HTMLInputElement>('nn-date').value).toBe('2026-12-21');
  });

  it('shows a prefilled draft before openModal() reads the fields for its unsaved-changes check', () => {
    render(<WorkspaceModals />);
    // No act(): the classic scripts read the fields in the same task
    newNoteDraftRepository.set('title', 'Sync Point @Alice');
    templatePickerRepository.set('isMerge', true);
    expect(field<HTMLInputElement>('nn-title').value).toBe('Sync Point @Alice');
    expect(field<HTMLInputElement>('template-picker-merge-checkbox').checked).toBe(true);
  });

  it.each([
    ['modal-new-note', 'newNoteDraft', { content: 'Stashed text', date: '2026-12-21', title: 'Idea' },
      { content: 'nn-content', date: 'nn-date', title: 'nn-title' }],
    ['modal-new-todo', 'newTodoDraft', { text: 'Stashed text', title: 'Idea', priority: 'Q1' },
      { text: 'nt-text', title: 'nt-title', priority: 'nt-priority' }],
  ] as const)('%s shows a draft prefilled before opening, and clears it once closed', async (modalId, name, values, ids) => {
    loadScriptsIntoGlobal(['js/app-utils.js']);
    installModalBackdropListeners();
    installModalWindowCompat();
    document.body.innerHTML = '';
    render(<WorkspaceModals />);
    const draft = UI_REPOS[name] as unknown as {
      get: (k: string) => unknown;
      set: (k: string, v: unknown) => void;
    };
    const legacy = window as unknown as Record<'openModal' | 'closeModal', (id: string) => void>;
    for (const [key, value] of Object.entries(values)) draft.set(key, value);
    legacy.openModal(modalId);
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const [key, id] of Object.entries(ids)) {
      expect(field<HTMLInputElement>(id).value).toBe(values[key as keyof typeof values]);
    }

    legacy.closeModal(modalId);
    await vi.waitFor(() => expect(draft.get('title')).toBe(''));
    for (const key of Object.keys(values)) expect(draft.get(key)).toBe('');
    expect(field<HTMLInputElement>(ids.title).value).toBe('');
  });

  it('keeps the new todo fields and newTodoDraftRepository in step, with Q2 and next-slot by default', () => {
    render(<WorkspaceModals />);
    expect(field<HTMLSelectElement>('nt-priority').value).toBe('Q2');
    expect(field<HTMLSelectElement>('nt-schedule').value).toBe('next-slot');

    fireEvent.change(field('nt-schedule'), { target: { value: 'none' } });
    fireEvent.change(field('nt-due-date'), { target: { value: '2026-12-24' } });
    expect(newTodoDraftRepository.get('schedule')).toBe('none');
    expect(newTodoDraftRepository.get('dueDate')).toBe('2026-12-24');

    fireEvent.change(field('nt-text'), { target: { value: 'From the chat' } });
    expect(newTodoDraftRepository.get('text')).toBe('From the chat');

    act(() => newTodoDraftRepository.set('title', 'Call back'));
    expect(field<HTMLInputElement>('nt-title').value).toBe('Call back');
  });

  it('renders the decision dialog that js/app-collab.js opens through its bridge', () => {
    const notes = [
      { notePath: 'notes/a.html', noteTitle: 'Alpha', date: '2026-12-01' },
      { notePath: 'notes/b.html', noteTitle: 'Beta', date: '2026-12-02' },
    ];
    const onAddNote = vi.fn();
    const onRemoveNote = vi.fn();
    const onOpenNote = vi.fn();
    render(<WorkspaceModals />);

    act(() => {
      collabDialogsStoreBridge.openDecisionEditModal({
        isNew: true,
        decisionId: 'd-1',
        text: 'Use Postgres',
        status: 'active',
        authority: 'manager',
        impact: 'low',
        rationale: 'Cheaper',
        isAboveNoteEditor: true,
        assocNotes: [notes[0]],
        searchNotes: (q) => notes.filter((n) => n.noteTitle.toLowerCase().includes(q.toLowerCase())),
        onAddNote,
        onRemoveNote,
        onOpenNote,
      });
    });

    expect(field('ed-dialog-title').textContent).toBe('Ajouter une décision');
    expect(field('ed-dialog-title').dataset.i18n).toBe('team.addDecisionModalTitle');
    expect(field<HTMLInputElement>('ed-decision-id').value).toBe('d-1');
    expect(field<HTMLInputElement>('ed-text').value).toBe('Use Postgres');
    expect(field<HTMLSelectElement>('ed-authority').value).toBe('manager');
    expect(field<HTMLSelectElement>('ed-impact').value).toBe('low');
    expect(field<HTMLTextAreaElement>('ed-rationale').value).toBe('Cheaper');
    expect(field('modal-edit-decision').style.zIndex).toBe('5000');

    fireEvent.change(field('ed-text'), { target: { value: 'Use SQLite' } });
    fireEvent.change(field('ed-status'), { target: { value: 'superseded' } });
    expect(collabDialogsStoreBridge.getDecisionEditModal()).toMatchObject({
      text: 'Use SQLite',
      status: 'superseded',
    });

    // Linked notes
    const container = field('ed-assoc-notes-container');
    expect(container.querySelectorAll('.assoc-note')).toHaveLength(1);
    fireEvent.click(container.querySelector('.assoc-note')!);
    expect(onOpenNote).toHaveBeenCalledWith('notes/a.html');
    fireEvent.click(container.querySelector('.remove-btn')!);
    expect(onRemoveNote).toHaveBeenCalledWith(0);
    expect(onOpenNote).toHaveBeenCalledTimes(1);

    // Search
    const list = field('ed-linked-notes-list');
    expect(list.style.display).toBe('none');
    fireEvent.change(field('ed-linked-notes-search'), { target: { value: 'bet' } });
    expect(list.style.display).toBe('block');
    expect(list.querySelectorAll('.planner-dropdown-item')).toHaveLength(1);
    fireEvent.click(list.querySelector('.planner-dropdown-item')!);
    expect(onAddNote).toHaveBeenCalledWith(notes[1]);
    expect(list.style.display).toBe('none');
    expect(field<HTMLInputElement>('ed-linked-notes-search').value).toBe('');

    fireEvent.change(field('ed-linked-notes-search'), { target: { value: 'zzz' } });
    expect(list.textContent).toBe('Aucune note trouvée');
    fireEvent.click(document.body);
    expect(list.style.display).toBe('none');

    act(() => collabDialogsStoreBridge.updateDecisionEditModal({ assocNotes: [] }));
    expect(container.querySelectorAll('.assoc-note')).toHaveLength(0);
    expect(container.textContent).toContain('Aucune note associée');

    // Reopened from the registry: edit title, normal stacking, empty search
    act(() => {
      collabDialogsStoreBridge.openDecisionEditModal({
        ...collabDialogsStoreBridge.getDecisionEditModal()!,
        isNew: false,
        isAboveNoteEditor: false,
      });
    });
    expect(field('ed-dialog-title').textContent).toBe('Modifier la décision');
    expect(field('modal-edit-decision').style.zIndex).toBe('');
  });

  it('asks about the workstream chosen by js/app-collab.js and confirms through its callback', () => {
    const onConfirm = vi.fn();
    render(<WorkspaceModals />);
    expect(field('delete-ws-confirm-msg').textContent).toBe('Are you sure you want to delete this workstream?');

    act(() => collabDialogsStoreBridge.openDeleteWorkstreamModal({ topicName: 'Apollo', onConfirm }));
    expect(field('delete-ws-confirm-msg').textContent).toBe('Are you sure you want to delete the workstream "Apollo"?');
    fireEvent.click(field('btn-confirm-delete-ws'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders the share, history and template picker values that js/app-overlay.js writes', () => {
    const onTemplatePickerLanguageChange = vi.fn();
    window.onTemplatePickerLanguageChange = onTemplatePickerLanguageChange;
    render(<WorkspaceModals />);

    act(() => {
      shareExportRepository.set('text', '*Title*');
      shareExportRepository.set('emailPreview', '<h1>Title</h1>');
    });
    expect(field<HTMLTextAreaElement>('share-export-text').value).toBe('*Title*');
    expect(field('share-export-email-preview').innerHTML).toBe('<h1>Title</h1>');

    expect(field('share-copied-hint').style.display).toBe('none');
    act(() => shareExportRepository.set('isCopied', true));
    expect(field('share-copied-hint').style.display).toBe('inline');

    expect(field('note-history-empty-hint').style.display).toBe('none');
    act(() => shareExportRepository.set('isHistoryEmpty', true));
    expect(field('note-history-empty-hint').style.display).toBe('block');

    expect(field('template-picker-merge-container').style.display).toBe('none');
    act(() => {
      templatePickerRepository.set('lang', 'de');
      templatePickerRepository.set('isMerge', true);
      templatePickerRepository.set('isMergeVisible', true);
    });
    expect(field<HTMLSelectElement>('template-picker-lang-select').value).toBe('de');
    expect(field<HTMLInputElement>('template-picker-merge-checkbox').checked).toBe(true);
    expect(field('template-picker-merge-container').style.display).toBe('inline-flex');

    fireEvent.change(field('template-picker-lang-select'), { target: { value: 'fr' } });
    expect(templatePickerRepository.get('lang')).toBe('fr');
    expect(onTemplatePickerLanguageChange).toHaveBeenCalledWith('fr');
    fireEvent.click(field('template-picker-merge-checkbox'));
    expect(templatePickerRepository.get('isMerge')).toBe(false);
  });
});
