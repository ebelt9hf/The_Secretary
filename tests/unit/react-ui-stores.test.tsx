import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceModals } from '../../src/components/modals/WorkspaceModals';
import { TopbarNav } from '../../src/components/TopbarNav';
import { filterRepository, useActiveFilter } from '../../src/store/filterStore';
import { navigationRepository, useActiveTab, useNotesViewMode } from '../../src/store/navigationStore';
import { getCurrentNote, selectionRepository, useCurrentNote } from '../../src/store/selectionStore';
import { registerMainEditorElement } from '../../src/store/noteEditorHostStore';
import '../helpers/load-app-state.js';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const navigation = navigationRepository;
const filter = filterRepository;
const selection = selectionRepository;

describe('Typed UI stores', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/app-utils.js',
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-notes.js',
      'js/app-board.js',
      'js/app-overlay.js',
      'js/app-init.js',
    ]);
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    navigation.set('activeTab', 'notes');
    navigation.set('notesViewMode', 'map');
    filter.set('activeFilter', null);
    selection.set('currentNote', null);
  });

  afterEach(() => {
    registerMainEditorElement(null);
    cleanup();
    vi.restoreAllMocks();
  });

  it('switchTab and the topbar share one activeTab', async () => {
    window.renderPlanner = vi.fn();
    render(<TopbarNav />);

    await act(async () => window.switchTab?.('planner'));

    expect(navigation.get('activeTab')).toBe('planner');
    expect(document.getElementById('tab-planner')?.classList.contains('active')).toBe(true);
    expect(document.getElementById('tab-notes')?.classList.contains('active')).toBe(false);
  });

  it('shows the state that was set before React mounted', () => {
    navigation.set('activeTab', 'team');
    render(<TopbarNav />);
    expect(document.getElementById('tab-team')?.classList.contains('active')).toBe(true);
  });

  it('re-renders only the components that use the changed simple value', () => {
    const onRender = vi.fn();
    const { result } = renderHook(() => {
      onRender();
      return useActiveTab();
    });
    const viewMode = renderHook(() => useNotesViewMode());

    act(() => navigation.set('notesViewMode', 'reader'));

    expect(viewMode.result.current).toBe('reader');
    expect(result.current).toBe('notes');
    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('follows filters set by the classic board', () => {
    window.renderBoard = vi.fn();
    const { result } = renderHook(() => useActiveFilter());
    act(() => void window.setFilter?.('topic', 'React'));
    expect(result.current).toEqual({ type: 'topic', value: 'React' });
    act(() => void window.clearFilter?.());
    expect(result.current).toBeNull();
  });

  it('follows the open note', () => {
    const note = { id: 'n1', path: 'notes/n1.html', title: 'Open note' };
    const { result } = renderHook(() => useCurrentNote());
    act(() => selection.set('currentNote', note));
    expect(result.current).toBe(note);
    expect(getCurrentNote()).toBe(note);
  });

  it('downloads the Markdown of the note in the share dialog, unsaved changes included', async () => {
    let file: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      file = blob as Blob;
      return 'blob:test';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    selection.set('currentNote', { id: 'n1', path: 'notes/n1.html', title: 'Plan', mainHTML: '<p>Saved</p>' });
    render(<WorkspaceModals />);
    const editor = document.createElement('div');
    editor.id = 'edit-textarea';
    editor.contentEditable = 'true';
    editor.innerHTML = '<p>Saved and typed</p>';
    document.body.appendChild(editor);
    registerMainEditorElement(editor);

    (window as unknown as { openNoteShareModal: () => void }).openNoteShareModal();
    fireEvent.click(document.querySelector('[data-i18n="share.downloadMd"]')!);

    expect(await file?.text()).toBe('# Plan\n\nSaved and typed');
  });
});
